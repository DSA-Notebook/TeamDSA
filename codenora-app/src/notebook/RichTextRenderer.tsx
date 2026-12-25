/**
 * DSA Notebook — Safe Rich Text & KaTeX Math Renderer
 *
 * Renders multi-paragraph notes, headings, lists, checklists, inline formatting
 * (bold, italic, underline, highlight, inline code, safe links), and inline /
 * display math via KaTeX without injecting arbitrary user HTML.
 */

import React from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import type { DsaNotebookState } from "../../../server/dsa/dsaStateModel";
import {
  makeCapturedRefToken,
  parseCapturedValueRef,
  resolveLiveValueRef,
} from "./noteValueRefs";

function renderKatexHtml(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: "ignore",
      trust: false,
    });
  } catch {
    return expr;
  }
}

function isSafeUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

const INLINE_SOURCE =
  "(\\$\\$(?:[^$]|\\\\\\$)+\\$\\$|\\$(?!\\s)(?:[^$\\n]|\\\\\\$)+(?<!\\s)\\$|`[^`\\n]+`|\\*\\*[^*\\n]+\\*\\*|__[^_\\n]+__|==[^=\\n]+==|\\*[^*\\n]+\\*|\\[\\[[^\\]\\n]+\\]\\]|\\[[^\\]\\n]+\\]\\(https?:\\/\\/[^)\\s]+\\)|@\\[[^\\]\\n]+=[^\\]\\n]+\\]|@\\{[^}\\n]+\\}|@[A-Za-z_][A-Za-z0-9_]*(?:\\[[^\\]\\n]+\\]|\\.[A-Za-z_][A-Za-z0-9_]*)?)";

export interface InlineFormatOptions {
  onNavigatePageLink?: (pageName: string) => void;
  existingPageNames?: readonly string[];
  dsaState?: DsaNotebookState | null;
  onFreezeLiveRef?: (rawToken: string, frozenToken: string) => void;
}

export function renderInlineFormatting(
  text: string,
  keyPrefix: string,
  options?: InlineFormatOptions,
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = new RegExp(INLINE_SOURCE, "g");
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;
  const existingSet = options?.existingPageNames
    ? new Set(options.existingPageNames.map((n) => n.trim().toLowerCase()))
    : null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const k = `${keyPrefix}-${idx++}`;

    if (token.startsWith("$$") && token.endsWith("$$")) {
      const expr = token.slice(2, -2);
      nodes.push(
        <span
          key={k}
          className="nb-math-inline"
          dangerouslySetInnerHTML={{ __html: renderKatexHtml(expr, false) }}
        />,
      );
    } else if (token.startsWith("$") && token.endsWith("$")) {
      const expr = token.slice(1, -1);
      nodes.push(
        <span
          key={k}
          className="nb-math-inline"
          dangerouslySetInnerHTML={{ __html: renderKatexHtml(expr, false) }}
        />,
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code key={k} className="nb-inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={k}>
          {renderInlineFormatting(token.slice(2, -2), k, options)}
        </strong>,
      );
    } else if (token.startsWith("__") && token.endsWith("__")) {
      nodes.push(
        <u key={k}>{renderInlineFormatting(token.slice(2, -2), k, options)}</u>,
      );
    } else if (token.startsWith("==") && token.endsWith("==")) {
      nodes.push(
        <mark key={k} className="nb-highlight">
          {renderInlineFormatting(token.slice(2, -2), k, options)}
        </mark>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={k}>{renderInlineFormatting(token.slice(1, -1), k, options)}</em>,
      );
    } else if (token.startsWith("[[") && token.endsWith("]]")) {
      const pageName = token.slice(2, -2).trim();
      const exists = existingSet ? existingSet.has(pageName.toLowerCase()) : true;
      nodes.push(
        <button
          key={k}
          type="button"
          data-testid="nb-page-link"
          className={exists ? "nb-page-link" : "nb-page-link nb-page-link--new"}
          title={
            exists
              ? `Open page "${pageName}"`
              : `Create & open page "${pageName}"`
          }
          onClick={(e) => {
            e.stopPropagation();
            options?.onNavigatePageLink?.(pageName);
          }}
        >
          <span aria-hidden="true" className="nb-page-link__icon">
            ↗
          </span>
          <span>{pageName}</span>
        </button>,
      );
    } else if (token.startsWith("[")) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
      if (linkMatch && isSafeUrl(linkMatch[2])) {
        nodes.push(
          <a
            key={k}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="nb-link"
            onClick={(e) => e.stopPropagation()}
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith("@[") && token.endsWith("]")) {
      const parsed = parseCapturedValueRef(token.slice(2, -1));
      if (parsed) {
        nodes.push(
          <span
            key={k}
            data-testid="nb-captured-ref"
            className="nb-val-ref nb-val-ref--captured"
            title="Captured snapshot value (frozen at time of writing)"
          >
            <span aria-hidden="true" className="nb-val-ref__icon">
              ⌖
            </span>
            <span className="nb-val-ref__expr">{parsed.label ?? parsed.expr}</span>
            <span className="nb-val-ref__eq">=</span>
            <strong className="nb-val-ref__val">{parsed.capturedValue}</strong>
          </span>,
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith("@{") && token.endsWith("}")) {
      const expr = token.slice(2, -1).trim();
      const resolved = resolveLiveValueRef(expr, options?.dsaState);
      const frozen = makeCapturedRefToken(expr, resolved.valueText);
      nodes.push(
        <button
          key={k}
          type="button"
          data-testid="nb-live-ref"
          className={`nb-val-ref nb-val-ref--live ${resolved.ok ? "" : "nb-val-ref--stale"}`}
          title={
            options?.onFreezeLiveRef
              ? `Live value (${expr} = ${resolved.valueText}) · Click to freeze snapshot`
              : `Live value (${expr} = ${resolved.valueText})`
          }
          onClick={(e) => {
            e.stopPropagation();
            options?.onFreezeLiveRef?.(token, frozen);
          }}
        >
          <span aria-hidden="true" className="nb-val-ref__dot" />
          <span className="nb-val-ref__expr">{expr}</span>
          <span className="nb-val-ref__eq">=</span>
          <strong className="nb-val-ref__val">{resolved.valueText}</strong>
        </button>,
      );
    } else if (token.startsWith("@")) {
      const prevChar = match.index > 0 ? text[match.index - 1] : "";
      const isWordPrefixed = prevChar !== "" && /[A-Za-z0-9_.]/.test(prevChar);
      const expr = token.slice(1);
      const resolved =
        !isWordPrefixed && options?.dsaState
          ? resolveLiveValueRef(expr, options.dsaState)
          : null;
      if (resolved?.isKnownSymbol) {
        const frozen = makeCapturedRefToken(expr, resolved.valueText);
        nodes.push(
          <button
            key={k}
            type="button"
            data-testid="nb-live-ref"
            className={`nb-val-ref nb-val-ref--live ${resolved.ok ? "" : "nb-val-ref--stale"}`}
            title={
              options?.onFreezeLiveRef
                ? `Live value (${expr} = ${resolved.valueText}) · Click to freeze snapshot`
                : `Live value (${expr} = ${resolved.valueText})`
            }
            onClick={(e) => {
              e.stopPropagation();
              options?.onFreezeLiveRef?.(token, frozen);
            }}
          >
            <span aria-hidden="true" className="nb-val-ref__dot" />
            <span className="nb-val-ref__expr">{expr}</span>
            <span className="nb-val-ref__eq">=</span>
            <strong className="nb-val-ref__val">{resolved.valueText}</strong>
          </button>,
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export interface RichTextRendererProps {
  content: string;
  compact?: boolean;
  onNavigatePageLink?: (pageName: string) => void;
  existingPageNames?: readonly string[];
  dsaState?: DsaNotebookState | null;
  onFreezeLiveRef?: (rawToken: string, frozenToken: string) => void;
}

export const RichTextRenderer: React.FC<RichTextRendererProps> = ({
  content,
  compact = false,
  onNavigatePageLink,
  existingPageNames,
  dsaState,
  onFreezeLiveRef,
}) => {
  const inlineOpts: InlineFormatOptions = {
    onNavigatePageLink,
    existingPageNames,
    dsaState,
    onFreezeLiveRef,
  };
  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];

  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Multi-line or single-line display math $$ ... $$
    if (trimmed.startsWith("$$")) {
      let expr = "";
      if (trimmed.endsWith("$$") && trimmed.length > 4) {
        expr = trimmed.slice(2, -2);
        i += 1;
      } else {
        const buffer: string[] = [];
        const firstRest = trimmed.slice(2);
        if (firstRest) buffer.push(firstRest);
        i += 1;
        while (i < lines.length) {
          const cur = lines[i].trim();
          if (cur.endsWith("$$")) {
            const before = cur.slice(0, -2);
            if (before) buffer.push(before);
            i += 1;
            break;
          }
          buffer.push(lines[i]);
          i += 1;
        }
        expr = buffer.join("\n");
      }
      elements.push(
        <div
          key={`m-${blockKey++}`}
          className="nb-math-display"
          dangerouslySetInnerHTML={{ __html: renderKatexHtml(expr, true) }}
        />,
      );
      continue;
    }

    // Headings inside rich note
    const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const cls = `nb-rt-h${level}`;
      elements.push(
        <div key={`h-${blockKey++}`} className={cls}>
          {renderInlineFormatting(headingMatch[2], `h-${blockKey}`, inlineOpts)}
        </div>,
      );
      i += 1;
      continue;
    }

    // Inline task checklist item
    if (/^\s*[-*]\s+\[( |x|X)\]\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)[-*]\s+\[( |x|X)\]\s+(.*)$/);
        if (!m) break;
        const indent = Math.min(3, Math.floor(m[1].length / 2));
        const checked = m[2].toLowerCase() === "x";
        items.push(
          <li
            key={`t-${blockKey++}`}
            className={checked ? "nb-rt-task nb-rt-task--done" : "nb-rt-task"}
            style={{ marginLeft: indent * 14 }}
          >
            <span className="nb-rt-checkbox" aria-hidden="true">
              {checked ? "☑" : "☐"}
            </span>
            <span>{renderInlineFormatting(m[3], `t-${blockKey}`, inlineOpts)}</span>
          </li>,
        );
        i += 1;
      }
      elements.push(
        <ul key={`tl-${blockKey++}`} className="nb-rt-task-list">
          {items}
        </ul>,
      );
      continue;
    }

    // Bullet list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)[-*]\s+(.*)$/);
        if (!m || /^\[( |x|X)\]\s+/.test(m[2])) break;
        const indent = Math.min(3, Math.floor(m[1].length / 2));
        items.push(
          <li key={`b-${blockKey++}`} style={{ marginLeft: indent * 14 }}>
            {renderInlineFormatting(m[2], `b-${blockKey}`, inlineOpts)}
          </li>,
        );
        i += 1;
      }
      elements.push(
        <ul key={`ul-${blockKey++}`} className="nb-rt-list">
          {items}
        </ul>,
      );
      continue;
    }

    // Numbered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)\d+\.\s+(.*)$/);
        if (!m) break;
        const indent = Math.min(3, Math.floor(m[1].length / 2));
        items.push(
          <li key={`n-${blockKey++}`} style={{ marginLeft: indent * 14 }}>
            {renderInlineFormatting(m[2], `n-${blockKey}`, inlineOpts)}
          </li>,
        );
        i += 1;
      }
      elements.push(
        <ol key={`ol-${blockKey++}`} className="nb-rt-olist">
          {items}
        </ol>,
      );
      continue;
    }

    // Regular paragraph (preserve soft line breaks inside consecutive text lines)
    const paraLines: string[] = [line];
    i += 1;
    while (i < lines.length) {
      const nxt = lines[i];
      if (
        !nxt.trim() ||
        nxt.trim().startsWith("$$") ||
        /^(#{1,3})\s+/.test(nxt) ||
        /^\s*[-*]\s+/.test(nxt) ||
        /^\s*\d+\.\s+/.test(nxt)
      ) {
        break;
      }
      paraLines.push(nxt);
      i += 1;
    }
    elements.push(
      <p key={`p-${blockKey++}`} className="nb-rt-p">
        {paraLines.map((pl, pIdx) => (
          <React.Fragment key={`pl-${pIdx}`}>
            {pIdx > 0 && <br />}
            {renderInlineFormatting(pl, `p-${blockKey}-${pIdx}`, inlineOpts)}
          </React.Fragment>
        ))}
      </p>,
    );
  }

  if (elements.length === 0) {
    return <span className="nb-rt-placeholder">Double-click to write…</span>;
  }

  return (
    <div className={compact ? "nb-rt-root nb-rt-root--compact" : "nb-rt-root"}>
      {elements}
    </div>
  );
};
