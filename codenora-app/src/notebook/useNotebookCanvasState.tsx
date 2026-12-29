import React, { useEffect, useMemo, useRef, useState } from "react";
import { inside } from "../../../server/dsa/workspaceLayout";
import { blockBounds, revealNotebookArea } from "./notebookLayout";
import type { AttachSuggestion } from "./noteInteractions";
import type {
  ParsedExampleItem,
  ParsedExampleTargetType,
} from "./exampleInputParser";
import type {
  NotebookBlock,
  RichTextBlock,
  SectionBlock,
  StickyNoteBlock,
} from "./notebookTypes";
import {
  generateNotebookBlockId,
  getBlocksInsideSection,
} from "./notebookUtils";
import {
  computeHiddenByCollapsedSection,
  findBlocksInMarquee,
  type MarqueeRect,
  type NotebookCanvasLayerProps,
} from "./canvas-state/canvasHelpers";
import {
  useCanvasGlobalListeners,
  useDoubleClickEmptyCanvas,
  useExcalidrawViewportSync,
  type BlockDeleteActionsBox,
} from "./canvas-state/useCanvasSyncEffects";
import { createCanvasPointerActions } from "./canvas-state/canvasPointerActions";

export type { NotebookCanvasLayerProps, MarqueeRect };
export { findBlocksInMarquee };

export function useNotebookCanvasState({
  excalidrawAPI,
  blocks,
  dsaState,
  learningSession,
  pages,
  writingId,
  lessonCard,
  onChangeBlocks,
  onExecuteDsaAction,
  onNavigatePageLink,
  onNavigateLearning,
  onRecordCheckpoint,
  onUpdateCheckpointStep,
  onShiftRegion,
  onFocusBlock,
  onDoubleClickEmptyCanvas,
  ownerDocument,
  ownerWindow,
}: NotebookCanvasLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const blocksRef = useRef<readonly NotebookBlock[]>(blocks);
  blocksRef.current = blocks;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const draftId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (
      !writingId ||
      !blocksRef.current.some(
        (b) => b.id === writingId && b.kind === "richtext" && !b.content,
      )
    )
      return;

    setSelectedId(writingId);
    setEditingId(writingId);
  }, [writingId]);
  useEffect(() => {
    if (editingId && editingId === writingId) {
      draftId.current = editingId;
      return;
    }
    const id = draftId.current;
    if (!id || editingId === id) return;
    draftId.current = undefined;
    const draft = blocksRef.current.find((b) => b.id === id);
    if (draft?.kind === "richtext" && !draft.content.trim()) {
      onChangeBlocks(blocksRef.current.filter((b) => b.id !== id));
    }
  }, [editingId, writingId, onChangeBlocks]);
  const [activeTool, setActiveTool] = useState<string>("selection");
  const [openPopoverId, setOpenPopoverId] = useState<string | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [sceneTick, setSceneTick] = useState<number>(0);
  const [converterState, setConverterState] = useState<{
    anchorBlockId: string;
    items: ParsedExampleItem[];
    overrides: Record<string, ParsedExampleTargetType>;
  } | null>(null);
  const [pageLinkQuery, setPageLinkQuery] = useState<{
    blockId: string;
    query: string;
    startOffset: number;
    endOffset: number;
  } | null>(null);
  const [valRefQuery, setValRefQuery] = useState<{
    blockId: string;
    query: string;
    startOffset: number;
    endOffset: number;
  } | null>(null);
  const [editingStepIdx, setEditingStepIdx] = useState<number | null>(null);
  const [stepDraftTitle, setStepDraftTitle] = useState("");
  const [stepDraftExplanation, setStepDraftExplanation] = useState("");
  // Section 16 — Slash menu, contextual selection conversion, multi-select section, drag-to-attach, multi-line code linking
  const [slashQuery, setSlashQuery] = useState<{
    blockId: string;
    query: string;
    startOffset: number;
    endOffset: number;
    activeIndex: number;
  } | null>(null);
  const [textSelection, setTextSelection] = useState<{
    blockId: string;
    start: number;
    end: number;
    text: string;
  } | null>(null);
  const [selectionConvertOpen, setSelectionConvertOpen] = useState(false);
  const [renderedSelection, setRenderedSelection] = useState<{
    blockId: string;
    text: string;
    items: ParsedExampleItem[];
  } | null>(null);
  const [multiSelectedIds, setMultiSelectedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const multiSelectedIdsRef = useRef<Set<string>>(new Set());
  multiSelectedIdsRef.current = multiSelectedIds;
  const marqueeActiveRef = useRef(false);
  const marqueeIdsRef = useRef<Set<string>>(new Set());
  const justFinishedMarqueeRef = useRef(false);
  const [excalidrawSelectedIds, setExcalidrawSelectedIds] = useState<string[]>(
    [],
  );
  const [showCreateSectionPopover, setShowCreateSectionPopover] =
    useState(false);
  const [sectionDraftTitle, setSectionDraftTitle] = useState("Approach");
  const [sectionDraftTint, setSectionDraftTint] =
    useState<SectionBlock["tint"]>("blue");
  const [dragAttachHint, setDragAttachHint] = useState<{
    blockId: string;
    suggestion: AttachSuggestion;
  } | null>(null);
  const [selectedCodeLines, setSelectedCodeLines] = useState<{
    blockId: string;
    lines: number[];
    anchorLine: number;
  } | null>(null);
  const [linkTargetStep, setLinkTargetStep] = useState<string>("active");
  const lastAnchorsRef = useRef<Map<string, { x: number; y: number }>>(
    new Map(),
  );
  const pendingFocusEditRef = useRef<string | null>(null);
  const dragAttachHintRef = useRef<{
    blockId: string;
    suggestion: AttachSuggestion;
  } | null>(null);

  const selectBlock = (blockId: string, shiftKey = false) => {
    setSelectedId(blockId);
    if (!shiftKey && excalidrawAPI && !excalidrawAPI.isDestroyed) {
      const appState = excalidrawAPI.getAppState?.();
      const hasSelectedEls =
        appState?.selectedElementIds &&
        Object.values(appState.selectedElementIds).some(Boolean);
      const hasSelectedGroups =
        appState?.selectedGroupIds &&
        Object.values(appState.selectedGroupIds).some(Boolean);
      if (hasSelectedEls || hasSelectedGroups) {
        excalidrawAPI.updateScene({
          appState: {
            selectedElementIds: {},
            selectedGroupIds: {},
          } as any,
        });
      }
    }
    if (shiftKey) {
      getDocWin().win?.getSelection?.()?.removeAllRanges();
      setMultiSelectedIds((prev) => {
        const next = new Set(prev);
        if (selectedId && selectedId !== blockId && !next.has(selectedId)) {
          next.add(selectedId);
        }
        if (next.has(blockId)) {
          next.delete(blockId);
        } else {
          next.add(blockId);
        }
        return next;
      });
    } else {
      if (
        multiSelectedIdsRef.current.size > 1 &&
        multiSelectedIdsRef.current.has(blockId)
      ) {
        setShowCreateSectionPopover(false);
        return;
      }
      setMultiSelectedIds(new Set([blockId]));
      setShowCreateSectionPopover(false);
    }
  };

  useEffect(() => {
    const pid = pendingFocusEditRef.current;
    if (!pid) return;
    const found = blocks.find((b) => b.id === pid);
    if (found) {
      pendingFocusEditRef.current = null;
      setSelectedId(found.id);
      if (found.kind === "checklist") {
        pendingItem.current = found.items[0]?.id;
        setEditingId(null);
      } else setEditingId(found.id);
    }
  }, [blocks]);
  const zoomRef = useRef<number>(1);
  const pendingItem = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!pendingItem.current) return;
    const field = Array.from(
      layerRef.current?.querySelectorAll<HTMLInputElement>(
        "[data-check-item]",
      ) ?? [],
    ).find((input) => input.dataset.checkItem === pendingItem.current);
    pendingItem.current = undefined;
    field?.focus();
    field?.select();
  }, [blocks]);

  // Keep the command list inside the clipped canvas, including at non-unit zoom.
  React.useLayoutEffect(() => {
    if (!slashQuery) return;
    const layer = layerRef.current;
    const menu = layer?.querySelector<HTMLElement>(".nb-slash-menu");
    if (!layer || !menu) return;
    const bounds = layer.getBoundingClientRect();
    const z = zoomRef.current;
    menu.style.transform = "";
    menu.style.maxHeight = "";
    menu.style.width = Math.min(286, (bounds.width - 24) / z) + "px";
    const rect = menu.getBoundingClientRect();
    const topInset = bounds.width < 600 ? 10 : 76;
    const above =
      (menu.parentElement?.getBoundingClientRect().top ?? rect.top) -
      bounds.top -
      60 -
      topInset;
    const below = bounds.bottom - rect.top - (bounds.width < 600 ? 114 : 76);
    const flip = below < rect.height && above > below;
    menu.style.maxHeight =
      Math.min(310, Math.max(110, (flip ? above : below) / z)) + "px";
    const height = menu.getBoundingClientRect().height;
    const dx = Math.max(
      bounds.left + 10 - rect.left,
      Math.min(0, bounds.right - 10 - rect.right),
    );
    const dy = flip ? bounds.top + topInset + above - height - rect.top : 0;
    menu.style.transform = `translate(${dx / z}px,${dy / z}px)`;
    const option = menu.querySelector<HTMLElement>('[aria-selected="true"]');
    if (option) {
      const box = option.getBoundingClientRect();
      const list = menu.getBoundingClientRect();
      menu.scrollTop +=
        (Math.min(0, box.top - list.top) +
          Math.max(0, box.bottom - list.bottom)) /
        z;
    }
  }, [slashQuery]);
  const activeTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const existingPageNames = useMemo(
    () => (pages ?? []).map((p) => p.name),
    [pages],
  );

  const getDocWin = () => {
    const doc = ownerDocument ?? layerRef.current?.ownerDocument;
    const win = ownerWindow ?? doc?.defaultView ?? undefined;
    return { doc, win };
  };

  const blockActions: BlockDeleteActionsBox = {};

  useExcalidrawViewportSync({
    excalidrawAPI,
    getDocWin,
    zoomRef,
    panRef,
    stageRef,
    layerRef,
    blocksRef,
    marqueeActiveRef,
    marqueeIdsRef,
    multiSelectedIdsRef,
    justFinishedMarqueeRef,
    setActiveTool,
    setExcalidrawSelectedIds,
    setMultiSelectedIds,
    setSelectedId,
    setSceneTick,
  });

  useCanvasGlobalListeners({
    getDocWin,
    blocksRef,
    justFinishedMarqueeRef,
    blockActions,
    selectedId,
    multiSelectedIds,
    editingId,
    openPopoverId,
    converterState,
    pageLinkQuery,
    valRefQuery,
    slashQuery,
    selectionConvertOpen,
    showCreateSectionPopover,
    ownerDocument,
    ownerWindow,
    setSlashQuery,
    setValRefQuery,
    setConverterState,
    setPageLinkQuery,
    setSelectionConvertOpen,
    setShowCreateSectionPopover,
    setOpenPopoverId,
    setEditingId,
    setTextSelection,
    setSelectedId,
    setMultiSelectedIds,
    setRenderedSelection,
  });

  useDoubleClickEmptyCanvas({
    onDoubleClickEmptyCanvas,
    getDocWin,
    activeTool,
    excalidrawAPI,
    blocksRef,
    ownerDocument,
    ownerWindow,
  });

  // Compute which blocks are hidden because an enclosing section is collapsed
  const hiddenByCollapsedSection = useMemo(
    () => computeHiddenByCollapsedSection(blocks),
    [blocks],
  );

  const sectionChildCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of blocks) {
      if (b.kind === "section") {
        counts.set(b.id, getBlocksInsideSection(blocks, b.id).length);
      }
    }
    return counts;
  }, [blocks]);

  const updateBlock = (id: string, patch: Partial<NotebookBlock>) => {
    const now = Date.now();
    const next = blocksRef.current.map((b) =>
      b.id === id ? ({ ...b, ...patch, updatedAt: now } as NotebookBlock) : b,
    );
    onChangeBlocks(next);
  };

  const [deleted, setDeleted] = useState<{
    items: Array<{ block: NotebookBlock; index: number }>;
  } | null>(null);
  useEffect(() => {
    const win = ownerWindow ?? layerRef.current?.ownerDocument.defaultView;
    if (!deleted || !win) return;
    const timer = win.setTimeout(() => setDeleted(null), 10000);
    return () => win.clearTimeout(timer);
  }, [deleted, ownerWindow]);

  const restoreDeleted = () => {
    if (!deleted || deleted.items.length === 0) return;
    const items = [...deleted.items].sort((a, b) => a.index - b.index);
    setDeleted(null);
    const next = [...blocksRef.current];
    for (const item of items) {
      if (next.some((b) => b.id === item.block.id)) continue;
      next.splice(Math.min(item.index, next.length), 0, item.block);
    }
    onChangeBlocks(next);
    setSelectedId(items[0].block.id);
    setMultiSelectedIds(new Set(items.map((it) => it.block.id)));
  };

  const deleteBlocks = (ids: readonly string[]) => {
    const idSet = new Set(ids);
    const items: Array<{ block: NotebookBlock; index: number }> = [];
    blocksRef.current.forEach((block, index) => {
      if (idSet.has(block.id) && !block.locked) {
        items.push({ block, index });
      }
    });
    if (items.length === 0) return;
    setDeleted({ items });
    const removedSet = new Set(items.map((it) => it.block.id));
    onChangeBlocks(blocksRef.current.filter((b) => !removedSet.has(b.id)));
    if (selectedId && removedSet.has(selectedId)) setSelectedId(null);
    if (editingId && removedSet.has(editingId)) setEditingId(null);
    setMultiSelectedIds((prev) => {
      const next = new Set(prev);
      removedSet.forEach((rid) => next.delete(rid));
      return next;
    });
    setShowCreateSectionPopover(false);
  };

  const deleteBlock = (id: string) => {
    deleteBlocks([id]);
  };

  const duplicateBlock = (block: NotebookBlock) => {
    const now = Date.now();
    const current = blocksRef.current;
    const children =
      block.kind === "section" ? getBlocksInsideSection(current, block.id) : [];
    const originals = [block, ...children];
    const ids = new Map(
      originals.map((b) => [b.id, generateNotebookBlockId(b.kind.slice(0, 3))]),
    );
    // Keep the whole copy outside existing sections. Membership is geometric,
    // so an overlapping copy would also respond to the original's collapse.
    const occupied = [...current, ...(excalidrawAPI?.getSceneElements() ?? [])];
    const right = occupied.reduce(
      (edge, b) => Math.max(edge, b.x + b.width),
      -Infinity,
    );
    const left = originals.reduce((edge, b) => Math.min(edge, b.x), block.x);
    const dx = right + 32 - left;
    const copies = originals.map((source): NotebookBlock => {
      const copy: NotebookBlock = {
        ...source,
        id: ids.get(source.id)!,
        x: source.x + dx,
        author: "user",
        createdAt: now,
        updatedAt: now,
      };
      if (copy.kind === "section") {
        copy.title += " (Copy)";
        copy.orderIndex = current.filter((b) => b.kind === "section").length;
      } else if (copy.kind === "checklist") {
        copy.items = copy.items.map((item) => ({
          ...item,
          id: generateNotebookBlockId("ci"),
        }));
      } else if (copy.kind === "problem") {
        copy.examples = copy.examples.map((ex) => ({
          ...ex,
          id: generateNotebookBlockId("ex"),
        }));
      } else if (
        (copy.kind === "sticky" || copy.kind === "richtext") &&
        copy.attachment?.kind === "code_line"
      ) {
        const line = copy.attachment;
        copy.attachment = {
          ...line,
          codeBlockId: ids.get(line.codeBlockId) ?? line.codeBlockId,
        };
      }
      return copy;
    });
    if (block.kind === "section" && excalidrawAPI && onExecuteDsaAction) {
      const structures = new Set<string>();
      for (const el of excalidrawAPI.getSceneElements()) {
        const id = el.customData?.dsaStructureId;
        if (typeof id === "string" && dsaState?.structures[id] && inside(el, block)) {
          structures.add(id);
        }
      }
      if (structures.size) {
        const result = onExecuteDsaAction("duplicate_bundle", {
          dx,
          copies: Array.from(structures, structureId => ({
            structureId,
            newId: generateNotebookBlockId("copy"),
          })),
        });
        if (!result.ok) return;
      }
    }
    onChangeBlocks([...current, ...copies]);
    setSelectedId(copies[0].id);
    if (excalidrawAPI)
      revealNotebookArea(excalidrawAPI, blockBounds(copies[0]));
  };

  blockActions.deleteBlock = deleteBlock;
  blockActions.deleteBlocks = deleteBlocks;

  const {
    handleWheelPassThrough,
    startDrag,
    startResize,
    applyRichTextFormat,
    handleCopyCode,
    resolveAttachmentAnchor,
    formatAttachmentLabel,
  } = createCanvasPointerActions({
    blocks,
    blocksRef,
    dsaState,
    excalidrawAPI,
    getDocWin,
    zoomRef,
    multiSelectedIdsRef,
    dragAttachHintRef,
    lastAnchorsRef,
    activeTextareaRef,
    onChangeBlocks,
    onShiftRegion,
    updateBlock,
    setSelectedId,
    setMultiSelectedIds,
    setDragAttachHint,
    setCopiedCodeId,
  });

  // Auto-follow attached notes when a pointer or node moves (single-pass delta guard)
  useEffect(() => {
    const attached = blocks.filter(
      (b): b is StickyNoteBlock | RichTextBlock =>
        (b.kind === "sticky" || b.kind === "richtext") && Boolean(b.attachment),
    );
    if (attached.length === 0) {
      lastAnchorsRef.current.clear();
      return;
    }

    const deltas = new Map<string, { dx: number; dy: number }>();
    const activeIds = new Set<string>();
    for (const b of attached) {
      activeIds.add(b.id);
      const att = b.attachment!;
      const anchor = resolveAttachmentAnchor(att);
      if (!anchor) continue;
      const prev = lastAnchorsRef.current.get(b.id);
      lastAnchorsRef.current.set(b.id, anchor);
      if (
        prev &&
        (att.kind === "pointer" ||
          att.kind === "node" ||
          att.kind === "element")
      ) {
        const dx = Math.round(anchor.x - prev.x);
        const dy = Math.round(anchor.y - prev.y);
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          deltas.set(b.id, { dx, dy });
        }
      }
    }
    for (const k of Array.from(lastAnchorsRef.current.keys())) {
      if (!activeIds.has(k)) lastAnchorsRef.current.delete(k);
    }

    if (deltas.size > 0) {
      const now = Date.now();
      onChangeBlocks(
        blocksRef.current.map((b) => {
          const d = deltas.get(b.id);
          return d ? { ...b, x: b.x + d.dx, y: b.y + d.dy, updatedAt: now } : b;
        }),
      );
    }
  }, [dsaState, sceneTick, blocks.length]);

  return {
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
  };
}
