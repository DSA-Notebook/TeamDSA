import React from "react";
import { revealNotebookArea } from "./notebookLayout";
import { buildValueRefSuggestions } from "./noteValueRefs";
import {
  detectSlashCommand,
  evaluateWritingShortcut,
  filterSlashCommands,
  type SlashCommandItem,
} from "./slashCommands";
import {
  buildToolCallForParsedItem,
  PARSED_TYPE_LABELS,
  parseDsaExampleInput,
  type ParsedExampleItem,
  type ParsedExampleTargetType,
} from "./exampleInputParser";
import {
  type ChecklistBlock,
  type CodeCanvasBlock,
  type DividerBlock,
  type HeadingBlock,
  type NoteAttachment,
  type NotebookBlock,
  type RichTextBlock,
  type StickyNoteBlock,
} from "./notebookTypes";
import {
  generateNotebookBlockId,
  createNotebookBlock,
  getEstimatedBlockHeight,
} from "./notebookUtils";
import {
  useNotebookCanvasState,
  type NotebookCanvasLayerProps,
} from "./useNotebookCanvasState";
export type { NotebookCanvasLayerProps } from "./useNotebookCanvasState";
export function useNotebookInteractions(props: NotebookCanvasLayerProps) {
  const {
    excalidrawAPI,
    blocks,
    dsaState,
    learningSession,
    lessonCard,
    onChangeBlocks,
    onExecuteDsaAction,
    onNavigatePageLink,
    onNavigateLearning,
    onRecordCheckpoint,
    onUpdateCheckpointStep,
    onFocusBlock,
    layerRef,
    panRef,
    stageRef,
    blocksRef,
    selectedId,
    setSelectedId,
    editingId,
    setEditingId,
    activeTool,
    openPopoverId,
    setOpenPopoverId,
    copiedCodeId,
    converterState,
    setConverterState,
    pageLinkQuery,
    setPageLinkQuery,
    valRefQuery,
    setValRefQuery,
    editingStepIdx,
    setEditingStepIdx,
    stepDraftTitle,
    setStepDraftTitle,
    stepDraftExplanation,
    setStepDraftExplanation,
    slashQuery,
    setSlashQuery,
    textSelection,
    setTextSelection,
    selectionConvertOpen,
    setSelectionConvertOpen,
    renderedSelection,
    setRenderedSelection,
    multiSelectedIds,
    setMultiSelectedIds,
    excalidrawSelectedIds,
    showCreateSectionPopover,
    setShowCreateSectionPopover,
    sectionDraftTitle,
    setSectionDraftTitle,
    sectionDraftTint,
    setSectionDraftTint,
    dragAttachHint,
    selectedCodeLines,
    setSelectedCodeLines,
    linkTargetStep,
    setLinkTargetStep,
    lastAnchorsRef,
    pendingFocusEditRef,
    selectBlock,
    pendingItem,
    activeTextareaRef,
    existingPageNames,
    getDocWin,
    hiddenByCollapsedSection,
    sectionChildCounts,
    updateBlock,
    deleted,
    restoreDeleted,
    deleteBlock,
    deleteBlocks,
    duplicateBlock,
    handleWheelPassThrough,
    startDrag,
    startResize,
    applyRichTextFormat,
    handleCopyCode,
    resolveAttachmentAnchor,
    formatAttachmentLabel,
  } = useNotebookCanvasState(props);
  const openConverterForRaw = (anchorBlockId: string, raw: string) => {
    const items = parseDsaExampleInput(raw);
    if (items.length === 0) return;
    const overrides: Record<string, ParsedExampleTargetType> = {};
    for (const it of items) overrides[it.id] = it.targetType;
    setConverterState({ anchorBlockId, items, overrides });
  };

  const commitConverter = () => {
    if (!converterState || !onExecuteDsaAction) {
      setConverterState(null);
      return;
    }
    const anchorBlock = blocksRef.current.find(
      (b) => b.id === converterState.anchorBlockId,
    );
    const appState = excalidrawAPI?.getAppState?.() as
      | {
          offsetLeft?: number;
          offsetTop?: number;
          scrollX?: number;
          scrollY?: number;
          zoom?: { value?: number };
        }
      | undefined;

    const estimateItemHeight = (toolName: string) => {
      if (toolName === "create_variable") return 92;
      if (
        toolName === "create_tree" ||
        toolName === "create_graph" ||
        toolName === "create_dp_table"
      ) {
        return 240;
      }
      return 156;
    };

    const calls = converterState.items.map((item) =>
      buildToolCallForParsedItem(
        item,
        converterState.overrides[item.id] ?? item.targetType,
      ),
    );
    const totalBatchHeight = calls.reduce(
      (sum, c) => sum + estimateItemHeight(c.toolName),
      0,
    );

    let batchTopY = anchorBlock
      ? anchorBlock.y + getEstimatedBlockHeight(anchorBlock) + 92
      : 120;
    const batchLeftX = anchorBlock ? anchorBlock.x : 120;
    const batchRightX = batchLeftX + Math.max(anchorBlock?.width ?? 420, 400);

    if (anchorBlock) {
      // Shift below any sibling notebook blocks occupying the drop footprint
      for (let attempt = 0; attempt < 8; attempt++) {
        let maxCollidingBottom = -Infinity;
        for (const other of blocksRef.current) {
          if (other.id === anchorBlock.id) continue;
          const otherRight = other.x + other.width;
          const otherBottom =
            other.y +
            (other.kind === "section"
              ? other.height
              : getEstimatedBlockHeight(other));
          const xOverlap = other.x < batchRightX && otherRight > batchLeftX;
          const yOverlap =
            other.y < batchTopY + totalBatchHeight &&
            otherBottom > batchTopY - 24;
          if (xOverlap && yOverlap) {
            maxCollidingBottom = Math.max(maxCollidingBottom, otherBottom);
          }
        }
        if (maxCollidingBottom === -Infinity) break;
        batchTopY = maxCollidingBottom + 92;
      }
    }

    let inserted = false;
    const errors: string[] = [];
    let cursorY = batchTopY;
    calls.forEach((call) => {
      const isVar = call.toolName === "create_variable";
      const itemHeight = estimateItemHeight(call.toolName);
      let point;
      if (anchorBlock && appState) {
        const z = appState.zoom?.value || 1;
        // Compensate for useDsaMcpBridge dropClientPoint centering offsets
        const sceneX = batchLeftX + (isVar ? 80 : 120);
        const sceneY = cursorY + (isVar ? 24 : 36);
        const clientX =
          (sceneX + (appState.scrollX ?? 0)) * z + (appState.offsetLeft ?? 0);
        const clientY =
          (sceneY + (appState.scrollY ?? 0)) * z + (appState.offsetTop ?? 0);
        point = { clientX, clientY };
      }
      const result = point
        ? onExecuteDsaAction(call.toolName, call.args, point)
        : onExecuteDsaAction(call.toolName, call.args);
      if (result.ok) {
        inserted = true;
        cursorY += itemHeight;
      } else {
        errors.push(result.error || "Could not insert example");
      }
    });
    if (inserted && excalidrawAPI) {
      revealNotebookArea(excalidrawAPI, {
        x: Math.max(40, batchLeftX),
        y: Math.max(80, batchTopY) - 48,
        width: batchRightX - batchLeftX,
        height: cursorY - batchTopY + 48,
      });
    }
    if (errors.length) {
      excalidrawAPI?.setToast({ message: errors.join(" ") });
    }
    setConverterState(null);
  };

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

  const insertDsaItemsBesideBlock = (
    anchorBlock: NotebookBlock,
    items: ParsedExampleItem[],
    overrideType?: ParsedExampleTargetType,
  ) => {
    if (!onExecuteDsaAction || items.length === 0) return;
    const appState = excalidrawAPI?.getAppState?.() as
      | {
          offsetLeft?: number;
          offsetTop?: number;
          scrollX?: number;
          scrollY?: number;
          zoom?: { value?: number };
        }
      | undefined;

    const defaultLabelByType: Partial<Record<ParsedExampleTargetType, string>> =
      {
        linked_list: "head",
        stack: "stack",
        queue: "queue",
        tree: "root",
        dp_table: "grid",
        graph: "graph",
      };

    const startY = anchorBlock.y;
    let cursorY = startY;
    const targetX = anchorBlock.x + anchorBlock.width + 48;
    let anyInserted = false;
    items.forEach((item) => {
      const chosenType = overrideType ?? item.targetType;
      const resolvedName =
        overrideType &&
        item.id.startsWith("ex_array") &&
        defaultLabelByType[overrideType]
          ? defaultLabelByType[overrideType]!
          : item.name;
      const call = buildToolCallForParsedItem(
        { name: resolvedName, parsedValue: item.parsedValue },
        chosenType,
      );
      if (appState) {
        const z = appState.zoom?.value || 1;
        const isVar = call.toolName === "create_variable";
        const sceneX = targetX + (isVar ? 80 : 120);
        const sceneY = cursorY + (isVar ? 24 : 36);
        const clientX =
          (sceneX + (appState.scrollX ?? 0)) * z + (appState.offsetLeft ?? 0);
        const clientY =
          (sceneY + (appState.scrollY ?? 0)) * z + (appState.offsetTop ?? 0);
        if (
          onExecuteDsaAction(call.toolName, call.args, { clientX, clientY }).ok
        ) {
          anyInserted = true;
        }
      } else {
        if (onExecuteDsaAction(call.toolName, call.args).ok) {
          anyInserted = true;
        }
      }
      cursorY += call.toolName === "create_variable" ? 90 : 156;
    });
    if (anyInserted && excalidrawAPI) {
      revealNotebookArea(excalidrawAPI, {
        x: targetX,
        y: Math.max(40, startY - 36),
        width: 420,
        height: Math.max(120, cursorY - startY + 48),
      });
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

  const renderConverterPopover = (anchorBlockId: string) => {
    if (!converterState || converterState.anchorBlockId !== anchorBlockId)
      return null;
    return (
      <div
        className="nb-converter-popover"
        data-testid="nb-example-converter-popover"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <strong style={{ fontSize: 12, color: "var(--studio-text, #09090b)" }}>
            Review & insert on canvas
          </strong>
          <button
            type="button"
            className="nb-icon-btn"
            aria-label="Close converter"
            onClick={() => setConverterState(null)}
          >
            ×
          </button>
        </div>
        {converterState.items.map((item) => (
          <div key={item.id} className="nb-converter-row">
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 600, color: "var(--studio-text, #18181b)" }}>
                {item.name}
              </div>
              <code>{item.preview}</code>
            </div>
            <select
              aria-label={`Structure type for ${item.name}`}
              data-testid={`nb-converter-type-${item.name}`}
              className="nb-converter-select"
              value={converterState.overrides[item.id] ?? item.targetType}
              onChange={(e) =>
                setConverterState((prev) =>
                  prev
                    ? {
                        ...prev,
                        overrides: {
                          ...prev.overrides,
                          [item.id]: e.target.value as ParsedExampleTargetType,
                        },
                      }
                    : null,
                )
              }
            >
              {item.suggestedTypes.map((tp) => (
                <option key={tp} value={tp}>
                  {PARSED_TYPE_LABELS[tp]}
                </option>
              ))}
            </select>
          </div>
        ))}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
          <button
            type="button"
            className="nb-icon-btn"
            onClick={() => setConverterState(null)}
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="nb-converter-insert-btn"
            className="nb-problem-create-btn"
            style={{
              marginTop: 0,
              background: "#2563eb",
              color: "#fff",
              borderColor: "#2563eb",
            }}
            onClick={commitConverter}
          >
            Insert on canvas
          </button>
        </div>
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
    workspace:props.workspace,
    dsaState,
    onExecuteDsaAction,
    onNavigatePageLink,
    selectedId,
    editingId,
    setEditingId,
    multiSelectedIds,
    selectBlock,
    existingPageNames,
    updateBlock,
    deleteBlock,
    deleteBlocks,
    handleWheelPassThrough,
    startDrag,
    startResize,
    openConverterForRaw,
    renderConverterPopover,
    onFocusBlock,
    setSelectedId,
    openPopoverId,
    setOpenPopoverId,
    sectionChildCounts,
    duplicateBlock,
    setPageLinkQuery,
    setValRefQuery,
    setSlashQuery,
    setTextSelection,
    setSelectionConvertOpen,
    activeTextareaRef,
    handleTextareaChangeForPageLinks,
    renderSlashMenu,
    handleNoteKeyDown,
    syncTextareaSelection,
    renderFormatToolbar,
    renderValRefAutocomplete,
    renderAiBadge,
    freezeTokenInBlock,
    renderPageLinkAutocomplete,
    renderAttachPopover,
    renderAttachChip,
    blocks,
    learningSession,
    onNavigateLearning,
    onRecordCheckpoint,
    onUpdateCheckpointStep,
    copiedCodeId,
    selectedCodeLines,
    setSelectedCodeLines,
    linkTargetStep,
    setLinkTargetStep,
    getDocWin,
    handleCopyCode,
    pendingItem,
    blocksRef,
    editingStepIdx,
    setEditingStepIdx,
    stepDraftTitle,
    setStepDraftTitle,
    stepDraftExplanation,
    setStepDraftExplanation,
    excalidrawAPI,
    lessonCard,
    onChangeBlocks,
    layerRef,
    panRef,
    stageRef,
    activeTool,
    renderedSelection,
    setRenderedSelection,
    setMultiSelectedIds,
    excalidrawSelectedIds,
    showCreateSectionPopover,
    setShowCreateSectionPopover,
    sectionDraftTitle,
    setSectionDraftTitle,
    sectionDraftTint,
    setSectionDraftTint,
    dragAttachHint,
    hiddenByCollapsedSection,
    deleted,
    restoreDeleted,
    resolveAttachmentAnchor,
    insertDsaItemsBesideBlock,
  };
}
