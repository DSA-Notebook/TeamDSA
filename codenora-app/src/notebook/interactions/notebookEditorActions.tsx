import React, { type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { DsaNotebookState } from "../../../../server/dsa/dsaStateModel";
import type { DsaActionResult } from "../../dsa-mcp/useDsaMcpBridge";
import {
  detectSlashCommand,
  evaluateWritingShortcut,
  filterSlashCommands,
  type SlashCommandItem,
} from "../slashCommands";
import type {
  ChecklistBlock,
  CodeCanvasBlock,
  CodeLanguage,
  DividerBlock,
  HeadingBlock,
  NotebookBlock,
  RichTextBlock,
  StickyNoteBlock,
} from "../notebookTypes";
import {
  generateNotebookBlockId,
  createNotebookBlock,
  getEstimatedBlockHeight,
} from "../notebookUtils";

export interface NotebookEditorActionsParams {
  preferredLanguage?: CodeLanguage;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  dsaState?: DsaNotebookState | null;
  blocksRef: MutableRefObject<readonly NotebookBlock[]>;
  pendingFocusEditRef: MutableRefObject<string | null>;
  slashQuery: {
    blockId: string;
    query: string;
    startOffset: number;
    endOffset: number;
    activeIndex: number;
  } | null;
  setSlashQuery: Dispatch<
    SetStateAction<{
      blockId: string;
      query: string;
      startOffset: number;
      endOffset: number;
      activeIndex: number;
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
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setEditingId: Dispatch<SetStateAction<string | null>>;
  onChangeBlocks: (next: NotebookBlock[]) => void;
  onExecuteDsaAction?: (
    toolName: string,
    args: Record<string, unknown>,
    dropClientPoint?: { clientX: number; clientY: number },
  ) => DsaActionResult;
  updateBlock: (id: string, patch: Partial<NotebookBlock>) => void;
  getDocWin: () => { doc: Document | undefined; win: Window | undefined };
}

export function createNotebookEditorActions({
  preferredLanguage,
  excalidrawAPI,
  dsaState,
  blocksRef,
  pendingFocusEditRef,
  slashQuery,
  setSlashQuery,
  pageLinkQuery,
  setPageLinkQuery,
  valRefQuery,
  setValRefQuery,
  textSelection,
  setTextSelection,
  selectionConvertOpen,
  setSelectionConvertOpen,
  setSelectedId,
  setEditingId,
  onChangeBlocks,
  onExecuteDsaAction,
  updateBlock,
  getDocWin,
}: NotebookEditorActionsParams) {
  const props = { preferredLanguage };

  const handleTextareaChangeForPageLinks = (
    blockId: string,
    val: string,
    caret: number | null,
  ) => {
    if (caret == null) {
      setPageLinkQuery(null);
      setValRefQuery(null);
      setSlashQuery(null);
      return;
    }
    const before = val.slice(0, caret);

    // 1. Slash command menu (`/`)
    const slash = detectSlashCommand(val, caret);
    if (slash) {
      setSlashQuery({
        blockId,
        query: slash.query,
        startOffset: slash.startOffset,
        endOffset: slash.endOffset,
        activeIndex: 0,
      });
      setPageLinkQuery(null);
      setValRefQuery(null);
      return;
    }
    if (slashQuery?.blockId === blockId) {
      setSlashQuery(null);
    }

    // 2. Internal page link autocomplete (`[[`)
    const match = before.match(/\[\[([^\]\n]*)$/);
    if (match) {
      setPageLinkQuery({
        blockId,
        query: match[1],
        startOffset: caret - match[0].length,
        endOffset: caret,
      });
      setValRefQuery(null);
      return;
    }
    if (pageLinkQuery?.blockId === blockId) {
      setPageLinkQuery(null);
    }

    // 3. Live / captured value reference autocomplete (`@`)
    const refMatch = before.match(/(?:^|[\s(,;:])@([A-Za-z0-9_.\[\]]*)$/);
    if (refMatch && dsaState) {
      const tokenLen = refMatch[1].length + 1;
      setValRefQuery({
        blockId,
        query: refMatch[1],
        startOffset: caret - tokenLen,
        endOffset: caret,
      });
    } else if (valRefQuery?.blockId === blockId) {
      setValRefQuery(null);
    }
  };

  const executeSlashCommand = (
    block: RichTextBlock | StickyNoteBlock,
    cmd: SlashCommandItem,
  ) => {
    const rawCleaned = slashQuery
      ? `${block.content.slice(0, slashQuery.startOffset)}${block.content.slice(
          slashQuery.endOffset,
        )}`
      : block.content;
    const cleaned = rawCleaned.trim() === "" ? "" : rawCleaned.trimEnd();
    setSlashQuery(null);

    if (cmd.action.type === "dsa_tool") {
      if (onExecuteDsaAction) {
        const before = new Set(
          excalidrawAPI?.getSceneElements?.().map((el) => el.id),
        );
        let result;
        const appState = excalidrawAPI?.getAppState?.() as
          | {
              offsetLeft?: number;
              offsetTop?: number;
              scrollX?: number;
              scrollY?: number;
              zoom?: { value?: number };
            }
          | undefined;
        const spawnX = block.x;
        const spawnY = block.y + getEstimatedBlockHeight(block) + 72;
        if (appState) {
          const z = appState.zoom?.value || 1;
          const clientX =
            (spawnX + 120 + (appState.scrollX ?? 0)) * z +
            (appState.offsetLeft ?? 0);
          const clientY =
            (spawnY + 36 + (appState.scrollY ?? 0)) * z +
            (appState.offsetTop ?? 0);
          result = onExecuteDsaAction(cmd.action.toolName, cmd.action.args, {
            clientX,
            clientY,
          });
        } else {
          result = onExecuteDsaAction(cmd.action.toolName, cmd.action.args);
        }
        if (!result.ok) {
          excalidrawAPI?.setToast?.({
            message: result.error || "Could not insert component",
          });
          return;
        }
        if (!cleaned && block.kind === "richtext") {
          onChangeBlocks(blocksRef.current.filter((b) => b.id !== block.id));
          setEditingId(null);
        } else updateBlock(block.id, { content: cleaned });
        const added = excalidrawAPI
          ?.getSceneElements?.()
          .filter((el) => !before.has(el.id));
        if (added?.length) {
          excalidrawAPI?.setViewport?.({
            target: added,
            fit: "scale-down",
            offsets: { top: 100, bottom: 120, left: 32, right: 32 },
          });
        }
      }
      return;
    }

    const canReplaceInPlace =
      block.kind === "richtext" &&
      cleaned.trim() === "" &&
      cmd.action.kind !== "richtext";
    const created = createNotebookBlock(cmd.action.kind, {
      x: canReplaceInPlace ? block.x : block.x,
      y: canReplaceInPlace
        ? block.y
        : block.y + getEstimatedBlockHeight(block) + 28,
      preset: cmd.action.preset,
      language: props.preferredLanguage,
      orderIndex:
        cmd.action.kind === "section"
          ? blocksRef.current.filter((b) => b.kind === "section").length
          : undefined,
    });
    if (cmd.action.kind === "richtext" && cmd.action.preset === "write") {
      (created as RichTextBlock).content = "";
    }
    if (canReplaceInPlace) {
      created.id = block.id;
      const next = blocksRef.current.map((b) =>
        b.id === block.id ? created : b,
      );
      onChangeBlocks(next);
    } else {
      const next = blocksRef.current.map((b) =>
        b.id === block.id
          ? { ...b, content: cleaned, updatedAt: Date.now() }
          : b,
      );
      onChangeBlocks([...next, created]);
    }
    pendingFocusEditRef.current = created.id;
    setSelectedId(created.id);
    setEditingId(created.id);
  };

  const renderSlashMenu = (block: RichTextBlock | StickyNoteBlock) => {
    if (!slashQuery || slashQuery.blockId !== block.id) return null;
    const items = filterSlashCommands(slashQuery.query);
    if (items.length === 0) {
      return (
        <div
          className="nb-slash-menu"
          data-testid="nb-slash-menu"
          onPointerDown={(e) => e.preventDefault()}
        >
          <div className="nb-slash-empty">
            No matching command for “/{slashQuery.query}”
          </div>
        </div>
      );
    }
    const groups: Array<{
      name: string;
      items: Array<{ item: SlashCommandItem; flatIdx: number }>;
    }> = [];
    items.forEach((item, flatIdx) => {
      let g = groups.find((x) => x.name === item.group);
      if (!g) {
        g = { name: item.group, items: [] };
        groups.push(g);
      }
      g.items.push({ item, flatIdx });
    });

    return (
      <div
        className="nb-slash-menu"
        data-testid="nb-slash-menu"
        role="listbox"
        aria-label="Slash commands"
        onPointerDown={(e) => e.preventDefault()}
      >
        <div className="nb-slash-header">
          <span>/{slashQuery.query || "Insert…"}</span>
          <span className="nb-slash-hint">↑↓ · Enter · Esc</span>
        </div>
        {groups.map((g) => (
          <div key={g.name} className="nb-slash-group">
            <div className="nb-slash-group-label">{g.name}</div>
            {g.items.map(({ item, flatIdx }) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={flatIdx === slashQuery.activeIndex}
                data-testid={`nb-slash-item-${item.id}`}
                className={`nb-slash-item ${
                  flatIdx === slashQuery.activeIndex
                    ? "nb-slash-item--active"
                    : ""
                }`}
                onMouseEnter={() =>
                  setSlashQuery((prev) =>
                    prev ? { ...prev, activeIndex: flatIdx } : null,
                  )
                }
                onClick={() => executeSlashCommand(block, item)}
              >
                <span className="nb-slash-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="nb-slash-meta">
                  <span className="nb-slash-label">{item.label}</span>
                  <span className="nb-slash-desc">{item.description}</span>
                </span>
              </button>
            ))}
          </div>
        ))}
      </div>
    );
  };

  const handleNoteKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    block: RichTextBlock | StickyNoteBlock,
  ) => {
    const { win } = getDocWin();

    // 1. Slash command menu keyboard navigation
    if (slashQuery && slashQuery.blockId === block.id) {
      const items = filterSlashCommands(slashQuery.query);
      if (e.key === "ArrowDown" && items.length > 0) {
        e.preventDefault();
        setSlashQuery((prev) =>
          prev
            ? { ...prev, activeIndex: (prev.activeIndex + 1) % items.length }
            : null,
        );
        return;
      }
      if (e.key === "ArrowUp" && items.length > 0) {
        e.preventDefault();
        setSlashQuery((prev) =>
          prev
            ? {
                ...prev,
                activeIndex:
                  (prev.activeIndex - 1 + items.length) % items.length,
              }
            : null,
        );
        return;
      }
      if ((e.key === "Enter" || e.key === "Tab") && items.length > 0) {
        e.preventDefault();
        const chosen =
          items[Math.min(slashQuery.activeIndex, items.length - 1)];
        if (chosen) executeSlashCommand(block, chosen);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setSlashQuery(null);
        return;
      }
    }

    // 2. Escape closes active autocomplete popup first without exiting edit mode
    if (e.key === "Escape") {
      if (pageLinkQuery?.blockId === block.id) {
        e.preventDefault();
        e.stopPropagation();
        setPageLinkQuery(null);
        return;
      }
      if (valRefQuery?.blockId === block.id) {
        e.preventDefault();
        e.stopPropagation();
        setValRefQuery(null);
        return;
      }
      if (selectionConvertOpen) {
        e.preventDefault();
        e.stopPropagation();
        setSelectionConvertOpen(false);
        return;
      }
      setEditingId(null);
      setPageLinkQuery(null);
      setValRefQuery(null);
      setTextSelection(null);
      return;
    }

    // 3. Natural writing shortcuts (`# `, `## `, `### `, `[] `, ```` ``` ````, `---`, `- `, `1. `)
    if (e.key === " " || e.key === "Enter") {
      if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      const ta = e.currentTarget;
      const res = evaluateWritingShortcut(
        block.content,
        ta.selectionStart ?? block.content.length,
        ta.selectionEnd ?? block.content.length,
        e.key,
        block.kind === "richtext",
        props.preferredLanguage,
      );
      if (!res) return;

      e.preventDefault();
      if (res.type === "convert_to_heading") {
        const heading = createNotebookBlock("heading", {
          x: block.x,
          y: block.y,
          preset: res.level === 2 ? "h2" : res.level === 3 ? "h3" : "h1",
        }) as HeadingBlock;
        heading.id = block.id;
        heading.level = res.level;
        heading.text = res.remainingText;
        heading.width = Math.max(block.width, 320);
        onChangeBlocks(
          blocksRef.current.map((b) => (b.id === block.id ? heading : b)),
        );
        pendingFocusEditRef.current = heading.id;
        setSelectedId(heading.id);
        setEditingId(heading.id);
        return;
      }
      if (res.type === "convert_to_checklist") {
        const chk = createNotebookBlock("checklist", {
          x: block.x,
          y: block.y,
        }) as ChecklistBlock;
        chk.id = block.id;
        chk.title = "Checklist";
        chk.items = [
          {
            id: generateNotebookBlockId("ci"),
            text: res.remainingText,
            checked: false,
          },
        ];
        onChangeBlocks(
          blocksRef.current.map((b) => (b.id === block.id ? chk : b)),
        );
        pendingFocusEditRef.current = chk.id;
        setSelectedId(chk.id);
        setEditingId(null);
        return;
      }
      if (res.type === "convert_to_code") {
        const code = createNotebookBlock("code", {
          language: res.language,
          x: block.x,
          y:
            res.mode === "replace"
              ? block.y
              : block.y + getEstimatedBlockHeight(block) + 28,
        }) as CodeCanvasBlock;
        code.code = "";
        if (res.mode === "replace") {
          code.id = block.id;
          onChangeBlocks(
            blocksRef.current.map((b) => (b.id === block.id ? code : b)),
          );
        } else {
          const next = blocksRef.current.map((b) =>
            b.id === block.id
              ? { ...b, content: res.nextContent ?? "", updatedAt: Date.now() }
              : b,
          );
          onChangeBlocks([...next, code]);
        }
        pendingFocusEditRef.current = code.id;
        setSelectedId(code.id);
        setEditingId(code.id);
        return;
      }
      if (res.type === "convert_to_divider") {
        const div = createNotebookBlock("divider", {
          x: block.x,
          y:
            res.mode === "replace"
              ? block.y
              : block.y + getEstimatedBlockHeight(block) + 24,
        }) as DividerBlock;
        if (res.mode === "replace") {
          div.id = block.id;
          onChangeBlocks(
            blocksRef.current.map((b) => (b.id === block.id ? div : b)),
          );
          setEditingId(null);
        } else {
          const next = blocksRef.current.map((b) =>
            b.id === block.id
              ? { ...b, content: res.nextContent ?? "", updatedAt: Date.now() }
              : b,
          );
          onChangeBlocks([...next, div]);
        }
        return;
      }
      if (
        res.type === "insert_inline_task" ||
        res.type === "continue_list" ||
        res.type === "exit_list"
      ) {
        updateBlock(block.id, { content: res.nextContent });
        win?.requestAnimationFrame(() => {
          ta.focus();
          ta.setSelectionRange(res.nextCaret, res.nextCaret);
        });
      }
    }
  };

  const syncTextareaSelection = (blockId: string, ta: HTMLTextAreaElement) => {
    const s = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    if (s !== end) {
      setTextSelection({
        blockId,
        start: s,
        end,
        text: ta.value.slice(s, end),
      });
    } else if (textSelection?.blockId === blockId) {
      setTextSelection(null);
      setSelectionConvertOpen(false);
    }
  };

  return {
    handleTextareaChangeForPageLinks,
    executeSlashCommand,
    renderSlashMenu,
    handleNoteKeyDown,
    syncTextareaSelection,
  };
}
