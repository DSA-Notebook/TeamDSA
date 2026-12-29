import React, { type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { DsaNotebookState } from "../../../../server/dsa/dsaStateModel";
import type { DsaActionResult } from "../../dsa-mcp/useDsaMcpBridge";
import { buildValueRefSuggestions } from "../noteValueRefs";
import {
  PARSED_TYPE_LABELS,
  parseDsaExampleInput,
  type ParsedExampleItem,
  type ParsedExampleTargetType,
} from "../exampleInputParser";
import type {
  CodeCanvasBlock,
  NoteAttachment,
  NotebookBlock,
  RichTextBlock,
  StickyNoteBlock,
} from "../notebookTypes";

export interface NotebookPopoversParams {
  blocks: readonly NotebookBlock[];
  dsaState?: DsaNotebookState | null;
  existingPageNames: string[];
  activeTextareaRef: MutableRefObject<HTMLTextAreaElement | null>;
  lastAnchorsRef: MutableRefObject<Map<string, { x: number; y: number }>>;
  openPopoverId: string | null;
  setOpenPopoverId: Dispatch<SetStateAction<string | null>>;
  setEditingId: Dispatch<SetStateAction<string | null>>;
  textSelection: {
    blockId: string;
    start: number;
    end: number;
    text: string;
  } | null;
  setTextSelection: Dispatch<
    SetStateAction<{
      blockId: string;
      start: number;
      end: number;
      text: string;
    } | null>
  >;
  selectionConvertOpen: boolean;
  setSelectionConvertOpen: Dispatch<SetStateAction<boolean>>;
  valRefQuery: {
    blockId: string;
    query: string;
    startOffset: number;
    endOffset: number;
  } | null;
  setValRefQuery: Dispatch<
    SetStateAction<{
      blockId: string;
      query: string;
      startOffset: number;
      endOffset: number;
    } | null>
  >;
  pageLinkQuery: {
    blockId: string;
    query: string;
    startOffset: number;
    endOffset: number;
  } | null;
  setPageLinkQuery: Dispatch<
    SetStateAction<{
      blockId: string;
      query: string;
      startOffset: number;
      endOffset: number;
    } | null>
  >;
  onExecuteDsaAction?: (
    toolName: string,
    args: Record<string, unknown>,
    dropClientPoint?: { clientX: number; clientY: number },
  ) => DsaActionResult;
  updateBlock: (id: string, patch: Partial<NotebookBlock>) => void;
  applyRichTextFormat: (
    block: RichTextBlock | StickyNoteBlock,
    wrapper: {
      prefix: string;
      suffix?: string;
      linePrefix?: string;
      placeholder?: string;
    },
  ) => void;
  insertDsaItemsBesideBlock: (
    anchorBlock: NotebookBlock,
    items: ParsedExampleItem[],
    overrideType?: ParsedExampleTargetType,
  ) => void;
  getDocWin: () => { doc: Document | undefined; win: Window | undefined };
  resolveAttachmentAnchor: (att: NoteAttachment) => { x: number; y: number } | null;
  formatAttachmentLabel: (att: NoteAttachment) => string;
}

export function createNotebookPopovers({
  blocks,
  dsaState,
  existingPageNames,
  activeTextareaRef,
  lastAnchorsRef,
  openPopoverId,
  setOpenPopoverId,
  setEditingId,
  textSelection,
  setTextSelection,
  selectionConvertOpen,
  setSelectionConvertOpen,
  valRefQuery,
  setValRefQuery,
  pageLinkQuery,
  setPageLinkQuery,
  onExecuteDsaAction,
  updateBlock,
  applyRichTextFormat,
  insertDsaItemsBesideBlock,
  getDocWin,
  resolveAttachmentAnchor,
  formatAttachmentLabel,
}: NotebookPopoversParams) {
  const renderFormatToolbar = (block: RichTextBlock | StickyNoteBlock) => {
    const selForBlock =
      textSelection?.blockId === block.id ? textSelection : null;
    const convertibleItems =
      selForBlock && onExecuteDsaAction
        ? parseDsaExampleInput(selForBlock.text)
        : [];
    const primaryItem = convertibleItems[0] ?? null;

    return (
      <div
        className={`nb-format-toolbar ${
          selForBlock ? "nb-format-toolbar--selection" : ""
        }`}
        data-testid={`nb-format-toolbar-${block.id}`}
        onPointerDown={(e) => e.preventDefault()}
      >
        <button
          type="button"
          className="nb-icon-btn"
          title="Bold"
          onClick={() =>
            applyRichTextFormat(block, { prefix: "**", placeholder: "bold" })
          }
        >
          <strong>B</strong>
        </button>
        <button
          type="button"
          className="nb-icon-btn"
          title="Italic"
          onClick={() =>
            applyRichTextFormat(block, { prefix: "*", placeholder: "italic" })
          }
        >
          <em>I</em>
        </button>
        <button
          type="button"
          className="nb-icon-btn"
          title="Underline"
          onClick={() =>
            applyRichTextFormat(block, { prefix: "__", placeholder: "text" })
          }
        >
          <u>U</u>
        </button>
        <button
          type="button"
          className="nb-icon-btn"
          title="Highlight"
          onClick={() =>
            applyRichTextFormat(block, { prefix: "==", placeholder: "key" })
          }
        >
          <span
            style={{ background: "#fef08a", padding: "0 3px", borderRadius: 2 }}
          >
            H
          </span>
        </button>
        <button
          type="button"
          className="nb-icon-btn"
          title="Inline code"
          onClick={() =>
            applyRichTextFormat(block, { prefix: "`", placeholder: "code" })
          }
        >
          {"</>"}
        </button>
        <button
          type="button"
          className="nb-icon-btn"
          title="Inline math"
          onClick={() =>
            applyRichTextFormat(block, { prefix: "$", placeholder: "O(n)" })
          }
        >
          {"∑"}
        </button>
        <button
          type="button"
          className="nb-icon-btn"
          title="Bullet list"
          onClick={() =>
            applyRichTextFormat(block, { prefix: "", linePrefix: "- " })
          }
        >
          {"•"}
        </button>
        <button
          type="button"
          className="nb-icon-btn"
          title="Numbered list"
          onClick={() =>
            applyRichTextFormat(block, { prefix: "", linePrefix: "1. " })
          }
        >
          {"1."}
        </button>
        <button
          type="button"
          className="nb-icon-btn"
          title="Task item"
          onClick={() =>
            applyRichTextFormat(block, { prefix: "", linePrefix: "- [ ] " })
          }
        >
          {"☐"}
        </button>
        {primaryItem && (
          <div style={{ position: "relative", display: "inline-flex" }}>
            <button
              type="button"
              data-testid="nb-selection-convert-btn"
              className="nb-icon-btn nb-icon-btn--convert"
              title="Convert selected text into an interactive DSA structure"
              onClick={() => setSelectionConvertOpen((o) => !o)}
            >
              Convert to ▾
            </button>
            {selectionConvertOpen && (
              <div
                className="nb-selection-convert-menu"
                data-testid="nb-selection-convert-menu"
                onPointerDown={(e) => e.preventDefault()}
              >
                {convertibleItems.length > 1 ? (
                  <button
                    type="button"
                    className="nb-convert-option"
                    data-testid="nb-selection-convert-all"
                    onClick={() => {
                      insertDsaItemsBesideBlock(block, convertibleItems);
                      setSelectionConvertOpen(false);
                    }}
                  >
                    Insert all ({convertibleItems.length} items)
                  </button>
                ) : (
                  primaryItem.suggestedTypes.map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      data-testid={`nb-selection-convert-${tp}`}
                      className="nb-convert-option"
                      onClick={() => {
                        insertDsaItemsBesideBlock(block, [primaryItem], tp);
                        setSelectionConvertOpen(false);
                      }}
                    >
                      {PARSED_TYPE_LABELS[tp]}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
        <button
          type="button"
          className="nb-icon-btn nb-icon-btn--active"
          onClick={() => {
            setEditingId(null);
            setTextSelection(null);
            setSelectionConvertOpen(false);
          }}
        >
          Done
        </button>
      </div>
    );
  };

  const applyValRefAutocomplete = (
    block: RichTextBlock | StickyNoteBlock,
    token: string,
  ) => {
    if (!valRefQuery) return;
    const next = `${block.content.slice(
      0,
      valRefQuery.startOffset,
    )}${token}${block.content.slice(valRefQuery.endOffset)}`;
    updateBlock(block.id, { content: next });
    setValRefQuery(null);
    const { win } = getDocWin();
    const ta = activeTextareaRef.current;
    win?.requestAnimationFrame(() => {
      ta?.focus();
    });
  };

  const renderValRefAutocomplete = (block: RichTextBlock | StickyNoteBlock) => {
    if (!valRefQuery || valRefQuery.blockId !== block.id) return null;
    const suggestions = buildValueRefSuggestions(dsaState, valRefQuery.query);
    if (suggestions.length === 0) return null;
    return (
      <div
        className="nb-valref-autocomplete"
        data-testid="nb-valref-autocomplete"
        onPointerDown={(e) => e.preventDefault()}
      >
        <div className="nb-valref-header">
          <span>Reference canvas value</span>
          <span style={{ color: "#a1a1aa" }}>
            Live updates · Freeze pins snapshot
          </span>
        </div>
        {suggestions.map((sug) => (
          <div key={sug.key} className="nb-valref-row">
            <div style={{ minWidth: 0, flex: 1 }}>
              <code className="nb-valref-expr">{sug.expr}</code>
              <span className="nb-valref-val">= {sug.formattedValue}</span>
            </div>
            <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
              <button
                type="button"
                data-testid={`nb-valref-live-${sug.expr}`}
                className="nb-valref-btn nb-valref-btn--live"
                title={`Insert live reference ${sug.liveToken}`}
                onClick={() => applyValRefAutocomplete(block, sug.liveToken)}
              >
                Live
              </button>
              <button
                type="button"
                data-testid={`nb-valref-freeze-${sug.expr}`}
                className="nb-valref-btn nb-valref-btn--freeze"
                title={`Insert frozen snapshot ${sug.capturedToken}`}
                onClick={() =>
                  applyValRefAutocomplete(block, sug.capturedToken)
                }
              >
                Freeze
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderAiBadge = (block: NotebookBlock) =>
    block.author === "ai" ? (
      <span
        className="nb-ai-badge"
        data-testid="nb-ai-author-badge"
        title="Created by AI assistant via MCP"
      >
        AI
      </span>
    ) : null;

  const freezeTokenInBlock = (
    block: RichTextBlock | StickyNoteBlock,
    rawToken: string,
    frozenToken: string,
  ) => {
    const idx = block.content.indexOf(rawToken);
    if (idx === -1) return;
    const next =
      block.content.slice(0, idx) +
      frozenToken +
      block.content.slice(idx + rawToken.length);
    updateBlock(block.id, { content: next });
  };

  const applyPageLinkAutocomplete = (
    block: RichTextBlock | StickyNoteBlock,
    pageName: string,
  ) => {
    if (!pageLinkQuery) return;
    const next = `${block.content.slice(
      0,
      pageLinkQuery.startOffset,
    )}[[${pageName}]]${block.content.slice(pageLinkQuery.endOffset)}`;
    updateBlock(block.id, { content: next });
    setPageLinkQuery(null);
    const { win } = getDocWin();
    const ta = activeTextareaRef.current;
    win?.requestAnimationFrame(() => {
      ta?.focus();
    });
  };

  const renderPageLinkAutocomplete = (
    block: RichTextBlock | StickyNoteBlock,
  ) => {
    if (!pageLinkQuery || pageLinkQuery.blockId !== block.id) return null;
    const q = pageLinkQuery.query.trim().toLowerCase();
    const matches = existingPageNames.filter((n) =>
      n.toLowerCase().includes(q),
    );
    if (matches.length === 0 && !q) return null;
    return (
      <div
        className="nb-pagelink-autocomplete"
        data-testid="nb-pagelink-autocomplete"
        onPointerDown={(e) => e.preventDefault()}
      >
        {matches.map((name) => (
          <button
            key={name}
            type="button"
            className="nb-pagelink-option"
            onClick={() => applyPageLinkAutocomplete(block, name)}
          >
            <span>{name}</span>
            <span style={{ fontSize: 10, color: "#71717a" }}>page</span>
          </button>
        ))}
        {q && !matches.some((m) => m.toLowerCase() === q) && (
          <button
            type="button"
            className="nb-pagelink-option"
            onClick={() =>
              applyPageLinkAutocomplete(block, pageLinkQuery.query.trim())
            }
          >
            <span>Create “{pageLinkQuery.query.trim()}”</span>
            <span style={{ fontSize: 10, color: "#6d28d9" }}>new</span>
          </button>
        )}
      </div>
    );
  };

  const renderAttachPopover = (block: StickyNoteBlock | RichTextBlock) => {
    if (openPopoverId !== `attach:${block.id}`) return null;
    const ptrs = Object.values(dsaState?.pointers ?? {});
    const structs = Object.values(dsaState?.structures ?? {});
    const nodes = Object.values(dsaState?.nodes ?? {});
    const codeBlocks = blocks.filter(
      (b): b is CodeCanvasBlock => b.kind === "code",
    );
    const choose = (attachment: NoteAttachment) => {
      const anchor = resolveAttachmentAnchor(attachment);
      if (anchor) lastAnchorsRef.current.set(block.id, anchor);
      updateBlock(block.id, { attachment });
      setOpenPopoverId(null);
    };

    const isEmpty =
      ptrs.length === 0 &&
      structs.length === 0 &&
      nodes.length === 0 &&
      codeBlocks.length === 0;

    return (
      <div
        className="nb-attach-popover"
        data-testid={`nb-attach-popover-${block.id}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        {isEmpty && (
          <div style={{ padding: "8px 6px", fontSize: 11, color: "#71717a" }}>
            Add a DSA structure, pointer, or code block to attach this note.
          </div>
        )}
        {ptrs.length > 0 && (
          <>
            <div className="nb-attach-group-label">Pointers (auto-follow)</div>
            {ptrs.map((p) => (
              <button
                key={p.id}
                type="button"
                data-testid={`nb-attach-ptr-${p.name}`}
                className="nb-attach-option"
                onClick={() =>
                  choose({
                    kind: "pointer",
                    pointerId: p.id,
                    pointerName: p.name,
                  })
                }
              >
                <span>↓ {p.name}</span>
                <span style={{ color: "#71717a", fontSize: 10 }}>
                  {p.targetIndex != null ? `[${p.targetIndex}]` : p.targetKind}
                </span>
              </button>
            ))}
          </>
        )}
        {structs.length > 0 && (
          <>
            <div className="nb-attach-group-label">Structures</div>
            {structs.map((s) => (
              <button
                key={s.id}
                type="button"
                className="nb-attach-option"
                onClick={() =>
                  choose({
                    kind: "structure",
                    structureId: s.id,
                    label: s.label || s.id,
                  })
                }
              >
                <span>{s.label || s.id}</span>
                <span style={{ color: "#71717a", fontSize: 10 }}>{s.kind}</span>
              </button>
            ))}
          </>
        )}
        {nodes.length > 0 && (
          <>
            <div className="nb-attach-group-label">Nodes (auto-follow)</div>
            {nodes.slice(0, 12).map((n) => (
              <button
                key={n.nodeId}
                type="button"
                className="nb-attach-option"
                onClick={() =>
                  choose({
                    kind: "node",
                    nodeId: n.nodeId,
                    label: n.label || String(n.value ?? n.kind),
                  })
                }
              >
                <span>● {n.label || String(n.value ?? n.nodeId)}</span>
                <span style={{ color: "#71717a", fontSize: 10 }}>{n.kind}</span>
              </button>
            ))}
          </>
        )}
        {codeBlocks.length > 0 && (
          <>
            <div className="nb-attach-group-label">Code lines</div>
            {codeBlocks.map((cb) => {
              const line = cb.highlightedLines?.[0] ?? 1;
              return (
                <button
                  key={cb.id}
                  type="button"
                  data-testid={`nb-attach-code-${cb.id}`}
                  className="nb-attach-option"
                  onClick={() =>
                    choose({ kind: "code_line", codeBlockId: cb.id, line })
                  }
                >
                  <span>
                    {"</>"} {cb.title || cb.language}
                  </span>
                  <span style={{ color: "#2563eb", fontSize: 10 }}>
                    L{line}
                  </span>
                </button>
              );
            })}
          </>
        )}
      </div>
    );
  };

  const renderAttachChip = (block: StickyNoteBlock | RichTextBlock) => {
    if (!block.attachment) return null;
    return (
      <div
        className="nb-attach-chip"
        data-testid={`nb-attach-chip-${block.id}`}
      >
        <span>↪ {formatAttachmentLabel(block.attachment)}</span>
        <button
          type="button"
          title="Detach note"
          aria-label="Detach note"
          onClick={(e) => {
            e.stopPropagation();
            lastAnchorsRef.current.delete(block.id);
            updateBlock(block.id, { attachment: undefined });
          }}
        >
          ×
        </button>
      </div>
    );
  };

  return {
    renderFormatToolbar,
    applyValRefAutocomplete,
    renderValRefAutocomplete,
    renderAiBadge,
    freezeTokenInBlock,
    applyPageLinkAutocomplete,
    renderPageLinkAutocomplete,
    renderAttachPopover,
    renderAttachChip,
  };
}
