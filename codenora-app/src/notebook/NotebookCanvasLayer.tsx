/**
 * DSA Notebook — Infinite-Canvas Notebook Blocks Layer (Phase 1)
 *
 * Renders headings, rich text notes (with KaTeX math), categorized sticky notes,
 * syntax-highlighted code blocks, checklists, dividers, and named sections directly
 * on the same Excalidraw infinite canvas in 60fps scroll/zoom lockstep.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import type { DsaNotebookState } from "../../../server/dsa/dsaStateModel";
import type { LearningSessionState } from "../../../server/dsa/learningSessionModel";
import type { NotebookPageRecord } from "../platform/storage/notebookStore";
import type {
  DsaActionResult,
  LearningNavigationAction,
  RecordCheckpointInput,
  UpdateCheckpointStepInput,
} from "../dsa-mcp/useDsaMcpBridge";
import { blockBounds, revealNotebookArea } from "./notebookLayout";
import { RichTextRenderer } from "./RichTextRenderer";
import { CheckpointMiniPreview } from "./CheckpointMiniPreview";
import { buildValueRefSuggestions } from "./noteValueRefs";
import {
  detectSlashCommand,
  evaluateWritingShortcut,
  filterSlashCommands,
  formatCodeLineLabel,
  type SlashCommandItem,
} from "./slashCommands";
import {
  buildSectionAroundRects,
  computeUnionBounds,
  findNearbyAttachSuggestion,
  hitTestExcalidrawElements,
  hitTestNonSectionBlocks,
  type AttachSuggestion,
  type Rect,
} from "./noteInteractions";
import {
  buildToolCallForParsedItem,
  detectConvertibleSnippet,
  PARSED_TYPE_LABELS,
  parseDsaExampleInput,
  type ParsedExampleItem,
  type ParsedExampleTargetType,
} from "./exampleInputParser";
import {
  APPROACH_STATUSES,
  APPROACH_STATUS_META,
  CODE_LANGUAGE_LABELS,
  PROBLEM_DIFFICULTY_META,
  SECTION_TINTS,
  SECTION_TINT_META,
  STICKY_CATEGORIES,
  STICKY_CATEGORY_META,
  type ApproachStatus,
  type CheckpointBlock,
  type ChecklistBlock,
  type CodeCanvasBlock,
  type CodeLanguage,
  type DividerBlock,
  type HeadingBlock,
  type NoteAttachment,
  type NotebookBlock,
  type ProblemBlock,
  type ProblemDifficulty,
  type RichTextBlock,
  type SectionBlock,
  type StickyCategory,
  type StickyNoteBlock,
} from "./notebookTypes";
import {
  generateNotebookBlockId,
  createNotebookBlock,
  getBlocksInsideSection,
  getEstimatedBlockHeight,
  isBlockInsideSection,
  tokenizeCodeLine,
} from "./notebookUtils";
import "./NotebookBlocks.scss";

export interface NotebookCanvasLayerProps {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  blocks: readonly NotebookBlock[];
  dsaState?: DsaNotebookState | null;
  learningSession?: LearningSessionState | null;
  pages?: readonly NotebookPageRecord[];
  writingId?: string;
  lessonCard?: React.ReactNode;
  onChangeBlocks: (next: NotebookBlock[]) => void;
  onExecuteDsaAction?: (
    toolName: string,
    args: Record<string, unknown>,
    dropClientPoint?: { clientX: number; clientY: number },
  ) => DsaActionResult;
  onNavigatePageLink?: (pageName: string) => void;
  onNavigateLearning?: (action: LearningNavigationAction, stepIndex?: number) => void;
  onRecordCheckpoint?: (input?: RecordCheckpointInput) => void;
  onUpdateCheckpointStep?: (input: UpdateCheckpointStepInput) => void;
  onShiftRegion?: (
    bounds: { x: number; y: number; width: number; height: number },
    dx: number,
    dy: number,
  ) => void;
  onFocusBlock?: (block: NotebookBlock) => void;
  onDoubleClickEmptyCanvas?: (scenePoint: { x: number; y: number }) => void;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export const NotebookCanvasLayer: React.FC<NotebookCanvasLayerProps> = ({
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
}) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const blocksRef = useRef<readonly NotebookBlock[]>(blocks);
  blocksRef.current = blocks;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const draftId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!writingId || !blocksRef.current.some(b => b.id === writingId && b.kind === "richtext" && !b.content)) return;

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
    const draft = blocksRef.current.find(b => b.id === id);
    if (draft?.kind === "richtext" && !draft.content.trim()) {
      onChangeBlocks(blocksRef.current.filter(b => b.id !== id));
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
  const [multiSelectedIds, setMultiSelectedIds] = useState<Set<string>>(() => new Set());
  const [excalidrawSelectedIds, setExcalidrawSelectedIds] = useState<string[]>([]);
  const [showCreateSectionPopover, setShowCreateSectionPopover] = useState(false);
  const [sectionDraftTitle, setSectionDraftTitle] = useState("Approach");
  const [sectionDraftTint, setSectionDraftTint] = useState<SectionBlock["tint"]>("blue");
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
  const lastAnchorsRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const pendingFocusEditRef = useRef<string | null>(null);
  const dragAttachHintRef = useRef<{ blockId: string; suggestion: AttachSuggestion } | null>(null);

  const selectBlock = (blockId: string, shiftKey = false) => {
    setSelectedId(blockId);
    if (shiftKey) {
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
    const field = Array.from(layerRef.current?.querySelectorAll<HTMLInputElement>("[data-check-item]") ?? [])
      .find(input => input.dataset.checkItem === pendingItem.current);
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
    const above = (menu.parentElement?.getBoundingClientRect().top ?? rect.top) - bounds.top - 60 - topInset;
    const below = bounds.bottom - rect.top - (bounds.width < 600 ? 114 : 76);
    const flip = below < rect.height && above > below;
    menu.style.maxHeight = Math.min(310, Math.max(110, (flip ? above : below) / z)) + "px";
    const height = menu.getBoundingClientRect().height;
    const dx = Math.max(bounds.left + 10 - rect.left, Math.min(0, bounds.right - 10 - rect.right));
    const dy = flip ? bounds.top + topInset + above - height - rect.top : 0;
    menu.style.transform = `translate(${dx/z}px,${dy/z}px)`;
    const option = menu.querySelector<HTMLElement>('[aria-selected="true"]');
    if (option) {
      const box = option.getBoundingClientRect();
      const list = menu.getBoundingClientRect();
      menu.scrollTop += (Math.min(0, box.top - list.top) + Math.max(0, box.bottom - list.bottom)) / z;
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

  // Sync stage transform in lockstep with Excalidraw pan/zoom via direct DOM mutation
  useEffect(() => {
    if (!excalidrawAPI) return;

    const { win } = getDocWin();
    const cssApi = (win as (Window & typeof globalThis) | undefined)?.CSS;
    const supportsCssZoom =
      typeof cssApi?.supports === "function" && cssApi.supports("zoom", "2");

    const applyTransform = (scrollX: number, scrollY: number, zoom: number) => {
      const z = zoom || 1;
      zoomRef.current = z;
      const panEl = panRef.current;
      const stageEl = stageRef.current;
      if (!stageEl || !panEl) return;

      if (supportsCssZoom) {
        // Native CSS zoom re-rasterizes text, borders, shadows, and KaTeX at
        // full vector resolution instead of bilinearly stretching a 1x GPU layer.
        panEl.style.left = `${scrollX * z}px`;
        panEl.style.top = `${scrollY * z}px`;
        stageEl.style.transform = "";
        (stageEl.style as CSSStyleDeclaration & { zoom?: string }).zoom =
          String(z);
      } else {
        panEl.style.left = "0px";
        panEl.style.top = "0px";
        stageEl.style.transform = `translate(${scrollX * z}px, ${scrollY * z}px) scale(${z})`;
      }
    };

    const appState = excalidrawAPI.getAppState?.();
    if (appState) {
      applyTransform(
        appState.scrollX ?? 0,
        appState.scrollY ?? 0,
        appState.zoom?.value ?? 1,
      );
      if (appState.activeTool?.type) {
        setActiveTool(appState.activeTool.type);
      }
    }

    const unsubScroll = excalidrawAPI.onScrollChange?.((scrollX, scrollY, zoom) => {
      applyTransform(scrollX, scrollY, zoom?.value ?? 1);
    });

    const unsubChange = excalidrawAPI.onChange?.((_els, nextAppState) => {
      if (nextAppState?.activeTool?.type) {
        setActiveTool((prev) =>
          prev === nextAppState.activeTool.type
            ? prev
            : nextAppState.activeTool.type,
        );
      }
      if (nextAppState?.selectedElementIds) {
        const keys = Object.keys(nextAppState.selectedElementIds).filter(
          (k) => Boolean(nextAppState.selectedElementIds[k]),
        );
        setExcalidrawSelectedIds((prev) =>
          prev.length === keys.length && prev.every((v, idx) => v === keys[idx])
            ? prev
            : keys,
        );
      }
      applyTransform(
        nextAppState.scrollX ?? 0,
        nextAppState.scrollY ?? 0,
        nextAppState.zoom?.value ?? 1,
      );
      if (blocksRef.current.some((b) => (b.kind === "sticky" || b.kind === "richtext") && b.attachment)) {
        setSceneTick((t) => (t + 1) % 1000000);
      }
    });

    return () => {
      if (typeof unsubScroll === "function") unsubScroll();
      if (typeof unsubChange === "function") unsubChange();
    };
  }, [excalidrawAPI]);

  // Clear selection/editing when pressing Escape or clicking bare Excalidraw canvas
  useEffect(() => {
    const { doc } = getDocWin();
    if (!doc) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (slashQuery) {
          setSlashQuery(null);
        } else if (valRefQuery) {
          setValRefQuery(null);
        } else if (converterState) {
          setConverterState(null);
        } else if (pageLinkQuery) {
          setPageLinkQuery(null);
        } else if (selectionConvertOpen) {
          setSelectionConvertOpen(false);
        } else if (showCreateSectionPopover) {
          setShowCreateSectionPopover(false);
        } else if (openPopoverId) {
          setOpenPopoverId(null);
        } else if (editingId) {
          setEditingId(null);
          setTextSelection(null);
        } else if (selectedId || multiSelectedIds.size > 0) {
          setSelectedId(null);
          setMultiSelectedIds(new Set());
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && !target.closest(".nb-block, .nb-multi-section-bar, .nb-rendered-convert-pill")) {
        setSelectedId(null);
        setMultiSelectedIds(new Set());
        setEditingId(null);
        setOpenPopoverId(null);
        setConverterState(null);
        setPageLinkQuery(null);
        setValRefQuery(null);
        setSlashQuery(null);
        setTextSelection(null);
        setSelectionConvertOpen(false);
        setShowCreateSectionPopover(false);
        setRenderedSelection(null);
      }
    };

    const onSelectionChange = () => {
      if (editingId) {
        setRenderedSelection(null);
        return;
      }
      const { win } = getDocWin();
      const sel = win?.getSelection?.();
      const raw = sel?.toString()?.trim() ?? "";
      if (!sel || sel.isCollapsed || !raw || raw.length > 240) {
        setRenderedSelection(null);
        return;
      }
      const anchorEl =
        sel.anchorNode?.nodeType === 1
          ? (sel.anchorNode as HTMLElement)
          : sel.anchorNode?.parentElement;
      const blockEl = anchorEl?.closest(
        ".nb-block--richtext, .nb-block--sticky",
      ) as HTMLElement | null;
      const bid = blockEl?.dataset?.notebookBlock;
      if (!bid) {
        setRenderedSelection(null);
        return;
      }
      const items = parseDsaExampleInput(raw);
      if (items.length === 0) {
        setRenderedSelection(null);
        return;
      }
      setRenderedSelection({ blockId: bid, text: raw, items });
    };

    doc.addEventListener("keydown", onKeyDown);
    doc.addEventListener("pointerdown", onPointerDown);
    doc.addEventListener("selectionchange", onSelectionChange);
    return () => {
      doc.removeEventListener("keydown", onKeyDown);
      doc.removeEventListener("pointerdown", onPointerDown);
      doc.removeEventListener("selectionchange", onSelectionChange);
    };
  }, [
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
  ]);

  // P0: Double-click empty canvas space to immediately start writing
  useEffect(() => {
    if (!onDoubleClickEmptyCanvas) return;
    const { doc } = getDocWin();
    if (!doc) return;

    const onDblClick = (e: MouseEvent) => {
      if (activeTool !== "selection") return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest(
          ".nb-block, button, input, textarea, select, [role='dialog'], .nb-multi-section-bar, .nb-rendered-convert-pill, .App-toolbar, .Island, .layer-ui__wrapper__top-right, .layer-ui__wrapper__footer",
        )
      ) {
        return;
      }
      const canvasRoot = target.closest(".shared-whiteboard-canvas-root");
      if (!canvasRoot) return;
      const canvasEl = canvasRoot.querySelector(".excalidraw__canvas") as
        | HTMLCanvasElement
        | null;
      const appState = excalidrawAPI?.getAppState?.() as
        | {
            offsetLeft?: number;
            offsetTop?: number;
            scrollX?: number;
            scrollY?: number;
            zoom?: { value?: number };
          }
        | undefined;
      const rect = canvasEl?.getBoundingClientRect();
      const offsetLeft = appState?.offsetLeft ?? rect?.left ?? 0;
      const offsetTop = appState?.offsetTop ?? rect?.top ?? 0;
      const z = appState?.zoom?.value || 1;
      const scrollX = appState?.scrollX ?? 0;
      const scrollY = appState?.scrollY ?? 0;
      const scenePt = {
        x: Math.round((e.clientX - offsetLeft) / z - scrollX),
        y: Math.round((e.clientY - offsetTop) / z - scrollY),
      };

      const elements = excalidrawAPI?.getSceneElements?.() ?? [];
      if (hitTestExcalidrawElements(scenePt, elements)) return;
      if (hitTestNonSectionBlocks(scenePt, blocksRef.current)) return;

      e.preventDefault();
      e.stopPropagation();
      onDoubleClickEmptyCanvas(scenePt);
    };

    doc.addEventListener("dblclick", onDblClick, true);
    return () => doc.removeEventListener("dblclick", onDblClick, true);
  }, [activeTool, excalidrawAPI, onDoubleClickEmptyCanvas, ownerDocument, ownerWindow]);

  // Compute which blocks are hidden because an enclosing section is collapsed
  const hiddenByCollapsedSection = useMemo(() => {
    const hidden = new Set<string>();
    const collapsedSections = blocks.filter(
      (b): b is SectionBlock => b.kind === "section" && Boolean(b.collapsed),
    );
    for (const sec of collapsedSections) {
      for (const b of blocks) {
        if (isBlockInsideSection(b, sec)) {
          hidden.add(b.id);
        }
      }
    }
    return hidden;
  }, [blocks]);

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

  const [deleted, setDeleted] = useState<{ block: NotebookBlock; index: number } | null>(null);
  useEffect(() => {
    const win = ownerWindow ?? layerRef.current?.ownerDocument.defaultView;
    if (!deleted || !win) return;
    const timer = win.setTimeout(() => setDeleted(null), 10000);
    return () => win.clearTimeout(timer);
  }, [deleted, ownerWindow]);

  const restoreDeleted = () => {
    if (!deleted) return;
    setDeleted(null);
    const next = [...blocksRef.current];
    if (next.some(b => b.id === deleted.block.id)) return;
    next.splice(deleted.index, 0, deleted.block);
    onChangeBlocks(next);
    setSelectedId(deleted.block.id);
  };

  const deleteBlock = (id: string) => {
    const index = blocksRef.current.findIndex(b => b.id === id);
    if (index < 0) return;
    setDeleted({ block: blocksRef.current[index], index });
    onChangeBlocks(blocksRef.current.filter((b) => b.id !== id));
    if (selectedId === id) setSelectedId(null);
    if (editingId === id) setEditingId(null);
  };

  const duplicateBlock = (block: NotebookBlock) => {
    const now = Date.now();
    const current = blocksRef.current;
    const children = block.kind === "section" ? getBlocksInsideSection(current, block.id) : [];
    const originals = [block, ...children];
    const ids = new Map(originals.map(b => [b.id, generateNotebookBlockId(b.kind.slice(0, 3))]));
    // Keep the whole copy outside existing sections. Membership is geometric,
    // so an overlapping copy would also respond to the original's collapse.
    const occupied = [...current, ...(excalidrawAPI?.getSceneElements() ?? [])];
    const right = occupied.reduce((edge, b) => Math.max(edge, b.x + b.width), -Infinity);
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
        copy.orderIndex = current.filter(b => b.kind === "section").length;
      } else if (copy.kind === "checklist") {
        copy.items = copy.items.map(item => ({ ...item, id: generateNotebookBlockId("ci") }));
      } else if (copy.kind === "problem") {
        copy.examples = copy.examples.map(ex => ({ ...ex, id: generateNotebookBlockId("ex") }));
      } else if ((copy.kind === "sticky" || copy.kind === "richtext") &&
                 copy.attachment?.kind === "code_line") {
        const line = copy.attachment;
        copy.attachment = { ...line, codeBlockId: ids.get(line.codeBlockId) ?? line.codeBlockId };
      }
      return copy;
    });
    onChangeBlocks([...current, ...copies]);
    setSelectedId(copies[0].id);
    if (excalidrawAPI) revealNotebookArea(excalidrawAPI, blockBounds(copies[0]));
  };

  // Forward unhandled wheel events to Excalidraw canvas so zoom/pan feels seamless
  const handleWheelPassThrough = (e: React.WheelEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      (target?.closest(".lesson-body,.lesson-track,.lesson-options") && !e.ctrlKey && !e.metaKey) ||
      target?.closest(".nb-code-view") ||
      target?.closest(".nb-sticky-body") ||
      target?.tagName === "TEXTAREA"
    ) {
      return;
    }
    const { doc, win } = getDocWin();
    const canvasEl = doc?.querySelector(".excalidraw__canvas") as
      | HTMLCanvasElement
      | null;
    const winGlobal = win as (Window & typeof globalThis) | undefined;
    if (canvasEl && winGlobal?.WheelEvent) {
      canvasEl.dispatchEvent(
        new winGlobal.WheelEvent("wheel", {
          deltaX: e.deltaX,
          deltaY: e.deltaY,
          deltaMode: e.deltaMode,
          clientX: e.clientX,
          clientY: e.clientY,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          shiftKey: e.shiftKey,
          altKey: e.altKey,
          bubbles: true,
          cancelable: true,
        }),
      );
    }
  };

  // Pointer drag helper (handles both single blocks and Section + contained children + Excalidraw elements)
  const startDrag = (
    e: React.PointerEvent,
    block: NotebookBlock,
  ) => {
    if (block.locked || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, input, select, textarea")) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(block.id);

    const { win } = getDocWin();
    if (!win) return;

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = block.x;
    const origY = block.y;
    const origWidth = block.width;
    const origHeight =
      block.kind === "section" ? block.height : getEstimatedBlockHeight(block);

    const childIds =
      block.kind === "section"
        ? new Set(getBlocksInsideSection(blocksRef.current, block.id).map((c) => c.id))
        : new Set<string>();
    const childOrigins = new Map<string, { x: number; y: number }>();
    for (const b of blocksRef.current) {
      if (childIds.has(b.id)) {
        childOrigins.set(b.id, { x: b.x, y: b.y });
      }
    }

    let lastDx = 0;
    let lastDy = 0;
    const supportsDragAttach = block.kind === "sticky" || block.kind === "richtext";
    dragAttachHintRef.current = null;

    const onMove = (mv: PointerEvent) => {
      const z = zoomRef.current || 1;
      const dx = Math.round((mv.clientX - startClientX) / z);
      const dy = Math.round((mv.clientY - startClientY) / z);
      const stepDx = dx - lastDx;
      const stepDy = dy - lastDy;
      if (stepDx === 0 && stepDy === 0) return;

      const curBounds = {
        x: origX + lastDx,
        y: origY + lastDy,
        width: origWidth,
        height: origHeight,
      };
      const nextBounds = {
        x: origX + dx,
        y: origY + dy,
        width: origWidth,
        height: origHeight,
      };
      lastDx = dx;
      lastDy = dy;

      const now = Date.now();
      const next = blocksRef.current.map((b) => {
        if (b.id === block.id) {
          return { ...b, x: origX + dx, y: origY + dy, updatedAt: now };
        }
        const co = childOrigins.get(b.id);
        if (co) {
          return { ...b, x: co.x + dx, y: co.y + dy, updatedAt: now };
        }
        return b;
      });
      onChangeBlocks(next);

      if (block.kind === "section" && onShiftRegion) {
        onShiftRegion(curBounds, stepDx, stepDy);
      }

      if (supportsDragAttach) {
        const suggestion = findNearbyAttachSuggestion(
          nextBounds,
          block.id,
          next,
          dsaState,
          excalidrawAPI?.getSceneElements?.() ?? [],
          76,
        );
        if (suggestion) {
          const hint = { blockId: block.id, suggestion };
          dragAttachHintRef.current = hint;
          setDragAttachHint(hint);
        } else if (dragAttachHintRef.current) {
          dragAttachHintRef.current = null;
          setDragAttachHint(null);
        }
      }
    };

    const onUp = () => {
      win.removeEventListener("pointermove", onMove);
      win.removeEventListener("pointerup", onUp);
      const hint = dragAttachHintRef.current;
      dragAttachHintRef.current = null;
      setDragAttachHint(null);
      if (hint && hint.blockId === block.id) {
        lastAnchorsRef.current.set(block.id, hint.suggestion.anchor);
        updateBlock(block.id, { attachment: hint.suggestion.attachment });
      }
    };

    win.addEventListener("pointermove", onMove);
    win.addEventListener("pointerup", onUp);
  };

  const startResize = (
    e: React.PointerEvent,
    block: NotebookBlock,
    mode: "width" | "both",
  ) => {
    if (block.locked || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const { win } = getDocWin();
    if (!win) return;

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origW = block.width;
    const origH =
      block.kind === "section"
        ? block.height
        : block.height ?? getEstimatedBlockHeight(block);

    const minW = block.kind === "section" ? 240 : 180;
    const minH = block.kind === "section" ? 140 : 100;

    const onMove = (mv: PointerEvent) => {
      const z = zoomRef.current || 1;
      const nextW = Math.max(minW, Math.round(origW + (mv.clientX - startClientX) / z));
      const patch: Partial<NotebookBlock> = { width: nextW };
      if (mode === "both") {
        patch.height = Math.max(
          minH,
          Math.round(origH + (mv.clientY - startClientY) / z),
        );
      }
      updateBlock(block.id, patch);
    };

    const onUp = () => {
      win.removeEventListener("pointermove", onMove);
      win.removeEventListener("pointerup", onUp);
    };

    win.addEventListener("pointermove", onMove);
    win.addEventListener("pointerup", onUp);
  };

  const applyRichTextFormat = (
    block: RichTextBlock | StickyNoteBlock,
    wrapper: { prefix: string; suffix?: string; linePrefix?: string; placeholder?: string },
  ) => {
    const ta = activeTextareaRef.current;
    const cur = block.content;
    if (!ta) {
      updateBlock(block.id, {
        content: `${cur}${cur ? "\n" : ""}${wrapper.linePrefix ?? wrapper.prefix}${wrapper.placeholder ?? "text"}${wrapper.suffix ?? ""}`,
      });
      return;
    }
    const start = ta.selectionStart ?? cur.length;
    const end = ta.selectionEnd ?? cur.length;
    const selected = cur.slice(start, end);

    let nextContent: string;
    let nextCursorStart: number;
    let nextCursorEnd: number;

    if (wrapper.linePrefix) {
      const lineStart = cur.lastIndexOf("\n", start - 1) + 1;
      const before = cur.slice(0, lineStart);
      const after = cur.slice(lineStart);
      nextContent = `${before}${wrapper.linePrefix}${after}`;
      nextCursorStart = start + wrapper.linePrefix.length;
      nextCursorEnd = end + wrapper.linePrefix.length;
    } else {
      const inner = selected || wrapper.placeholder || "text";
      const suffix = wrapper.suffix ?? wrapper.prefix;
      nextContent = `${cur.slice(0, start)}${wrapper.prefix}${inner}${suffix}${cur.slice(end)}`;
      nextCursorStart = start + wrapper.prefix.length;
      nextCursorEnd = nextCursorStart + inner.length;
    }

    updateBlock(block.id, { content: nextContent });
    const { win } = getDocWin();
    win?.requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(nextCursorStart, nextCursorEnd);
    });
  };

  const handleCopyCode = async (block: CodeCanvasBlock) => {
    const { win } = getDocWin();
    try {
      await win?.navigator?.clipboard?.writeText(block.code);
      setCopiedCodeId(block.id);
      win?.setTimeout(() => setCopiedCodeId((id) => (id === block.id ? null : id)), 1600);
    } catch {
      // Ignore clipboard failures in headless contexts
    }
  };

  // Resolve semantic attachment anchor coordinates in Excalidraw scene space
  const resolveAttachmentAnchor = (
    att: NoteAttachment,
  ): { x: number; y: number } | null => {
    if (att.kind === "code_line") {
      const codeBlock = blocksRef.current.find(
        (b): b is CodeCanvasBlock => b.kind === "code" && b.id === att.codeBlockId,
      );
      if (!codeBlock || codeBlock.collapsed) return null;
      return {
        x: codeBlock.x + codeBlock.width,
        y: codeBlock.y + 42 + (att.line - 0.5) * 18.6,
      };
    }

    const els = excalidrawAPI?.getSceneElements?.() ?? [];
    if (att.kind === "pointer") {
      const ptrEl = els.find(
        (e) =>
          !e.isDeleted &&
          e.customData?.dsaKind === "pointer" &&
          (e.customData?.dsaPointerId === att.pointerId ||
            e.customData?.dsaPointerName === att.pointerName) &&
          e.customData?.dsaSubRole === "badge_rect",
      );
      if (ptrEl) {
        return { x: ptrEl.x + ptrEl.width / 2, y: ptrEl.y };
      }
      return null;
    }

    if (att.kind === "node") {
      const nodeEl = els.find(
        (e) =>
          !e.isDeleted &&
          e.customData?.dsaNodeId === att.nodeId,
      );
      if (nodeEl) {
        return { x: nodeEl.x + nodeEl.width / 2, y: nodeEl.y + nodeEl.height / 2 };
      }
      const dsaNode = dsaState?.nodes?.[att.nodeId];
      if (dsaNode) return { x: dsaNode.x + 32, y: dsaNode.y + 28 };
      return null;
    }

    if (att.kind === "element") {
      const targetEl = els.find(
        (e) =>
          !e.isDeleted &&
          e.customData?.dsaStructureId === att.structureId &&
          ((att.elementId && e.customData?.dsaElementId === att.elementId) ||
            (att.index !== undefined && e.customData?.dsaIndex === att.index)),
      );
      if (targetEl) {
        return { x: targetEl.x + targetEl.width / 2, y: targetEl.y + targetEl.height / 2 };
      }
      return null;
    }

    if (att.kind === "structure") {
      const structEls = els.filter(
        (e) => !e.isDeleted && e.customData?.dsaStructureId === att.structureId,
      );
      if (structEls.length === 0) return null;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      for (const el of structEls) {
        minX = Math.min(minX, el.x);
        minY = Math.min(minY, el.y);
        maxX = Math.max(maxX, el.x + el.width);
      }
      return { x: (minX + maxX) / 2, y: minY };
    }

    return null;
  };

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
        (att.kind === "pointer" || att.kind === "node" || att.kind === "element")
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

  const formatAttachmentLabel = (att: NoteAttachment): string => {
    switch (att.kind) {
      case "pointer":
        return `ptr: ${att.pointerName}`;
      case "structure":
        return att.label || att.structureId;
      case "element":
        return att.label || `${att.structureId}[${att.index ?? 0}]`;
      case "node":
        return att.label || att.nodeId;
      case "code_line": {
        const cb = blocks.find((b) => b.id === att.codeBlockId) as CodeCanvasBlock | undefined;
        return `${cb?.title || "code"}:L${att.line}`;
      }
    }
  };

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
            other.y < batchTopY + totalBatchHeight && otherBottom > batchTopY - 24;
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

    const defaultLabelByType: Partial<Record<ParsedExampleTargetType, string>> = {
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
        if (onExecuteDsaAction(call.toolName, call.args, { clientX, clientY }).ok) {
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
      ? `${block.content.slice(0, slashQuery.startOffset)}${block.content.slice(slashQuery.endOffset)}`
      : block.content;
    const cleaned = rawCleaned.trim() === "" ? "" : rawCleaned.trimEnd();
    setSlashQuery(null);

    if (cmd.action.type === "dsa_tool") {
      if (onExecuteDsaAction) {
        const before = new Set(excalidrawAPI?.getSceneElements?.().map(el => el.id));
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
            (spawnX + 120 + (appState.scrollX ?? 0)) * z + (appState.offsetLeft ?? 0);
          const clientY =
            (spawnY + 36 + (appState.scrollY ?? 0)) * z + (appState.offsetTop ?? 0);
          result = onExecuteDsaAction(cmd.action.toolName, cmd.action.args, {
            clientX,
            clientY,
          });
        } else {
          result = onExecuteDsaAction(cmd.action.toolName, cmd.action.args);
        }
        if (!result.ok) {
          excalidrawAPI?.setToast?.({ message: result.error || "Could not insert component" });
          return;
        }
        if (!cleaned && block.kind === "richtext") {
          onChangeBlocks(blocksRef.current.filter(b => b.id !== block.id));
          setEditingId(null);
        } else updateBlock(block.id, { content: cleaned });
        const added = excalidrawAPI?.getSceneElements?.().filter(el => !before.has(el.id));
        if (added?.length) {
          excalidrawAPI?.setViewport?.({
            target: added, fit: "scale-down",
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
      const next = blocksRef.current.map((b) => (b.id === block.id ? created : b));
      onChangeBlocks(next);
    } else {
      const next = blocksRef.current.map((b) =>
        b.id === block.id ? { ...b, content: cleaned, updatedAt: Date.now() } : b,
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
          <div className="nb-slash-empty">No matching command for “/{slashQuery.query}”</div>
        </div>
      );
    }
    const groups: Array<{ name: string; items: Array<{ item: SlashCommandItem; flatIdx: number }> }> = [];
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
                className={`nb-slash-item ${flatIdx === slashQuery.activeIndex ? "nb-slash-item--active" : ""}`}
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
                activeIndex: (prev.activeIndex - 1 + items.length) % items.length,
              }
            : null,
        );
        return;
      }
      if ((e.key === "Enter" || e.key === "Tab") && items.length > 0) {
        e.preventDefault();
        const chosen = items[Math.min(slashQuery.activeIndex, items.length - 1)];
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
        onChangeBlocks(blocksRef.current.map((b) => (b.id === block.id ? chk : b)));
        pendingFocusEditRef.current = chk.id;
        setSelectedId(chk.id);
        setEditingId(null);
        return;
      }
      if (res.type === "convert_to_code") {
        const code = createNotebookBlock("code", {
          x: block.x,
          y:
            res.mode === "replace"
              ? block.y
              : block.y + getEstimatedBlockHeight(block) + 28,
        }) as CodeCanvasBlock;
        code.language = res.language;
        code.title =
          res.language === "python"
            ? "solution.py"
            : res.language === "javascript"
              ? "solution.js"
              : res.language === "typescript"
                ? "solution.ts"
                : res.language === "cpp"
                  ? "solution.cpp"
                  : res.language === "java"
                    ? "Solution.java"
                    : "pseudocode";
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

  const syncTextareaSelection = (
    blockId: string,
    ta: HTMLTextAreaElement,
  ) => {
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
    const selForBlock = textSelection?.blockId === block.id ? textSelection : null;
    const convertibleItems =
      selForBlock && onExecuteDsaAction
        ? parseDsaExampleInput(selForBlock.text)
        : [];
    const primaryItem = convertibleItems[0] ?? null;

    return (
      <div
        className={`nb-format-toolbar ${selForBlock ? "nb-format-toolbar--selection" : ""}`}
        data-testid={`nb-format-toolbar-${block.id}`}
        onPointerDown={(e) => e.preventDefault()}
      >
        <button type="button" className="nb-icon-btn" title="Bold" onClick={() => applyRichTextFormat(block, { prefix: "**", placeholder: "bold" })}>
          <strong>B</strong>
        </button>
        <button type="button" className="nb-icon-btn" title="Italic" onClick={() => applyRichTextFormat(block, { prefix: "*", placeholder: "italic" })}>
          <em>I</em>
        </button>
        <button type="button" className="nb-icon-btn" title="Underline" onClick={() => applyRichTextFormat(block, { prefix: "__", placeholder: "text" })}>
          <u>U</u>
        </button>
        <button type="button" className="nb-icon-btn" title="Highlight" onClick={() => applyRichTextFormat(block, { prefix: "==", placeholder: "key" })}>
          <span style={{ background: "#fef08a", padding: "0 3px", borderRadius: 2 }}>H</span>
        </button>
        <button type="button" className="nb-icon-btn" title="Inline code" onClick={() => applyRichTextFormat(block, { prefix: "`", placeholder: "code" })}>
          {"</>"}
        </button>
        <button type="button" className="nb-icon-btn" title="Inline math" onClick={() => applyRichTextFormat(block, { prefix: "$", placeholder: "O(n)" })}>
          {"∑"}
        </button>
        <button type="button" className="nb-icon-btn" title="Bullet list" onClick={() => applyRichTextFormat(block, { prefix: "", linePrefix: "- " })}>
          {"•"}
        </button>
        <button type="button" className="nb-icon-btn" title="Numbered list" onClick={() => applyRichTextFormat(block, { prefix: "", linePrefix: "1. " })}>
          {"1."}
        </button>
        <button type="button" className="nb-icon-btn" title="Task item" onClick={() => applyRichTextFormat(block, { prefix: "", linePrefix: "- [ ] " })}>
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
    const next = `${block.content.slice(0, valRefQuery.startOffset)}${token}${block.content.slice(valRefQuery.endOffset)}`;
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
          <span style={{ color: "#a1a1aa" }}>Live updates · Freeze pins snapshot</span>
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
                onClick={() => applyValRefAutocomplete(block, sug.capturedToken)}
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
    const next = `${block.content.slice(0, pageLinkQuery.startOffset)}[[${pageName}]]${block.content.slice(pageLinkQuery.endOffset)}`;
    updateBlock(block.id, { content: next });
    setPageLinkQuery(null);
    const { win } = getDocWin();
    const ta = activeTextareaRef.current;
    win?.requestAnimationFrame(() => {
      ta?.focus();
    });
  };

  const renderPageLinkAutocomplete = (block: RichTextBlock | StickyNoteBlock) => {
    if (!pageLinkQuery || pageLinkQuery.blockId !== block.id) return null;
    const q = pageLinkQuery.query.trim().toLowerCase();
    const matches = existingPageNames.filter((n) => n.toLowerCase().includes(q));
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
            onClick={() => applyPageLinkAutocomplete(block, pageLinkQuery.query.trim())}
          >
            <span>Create “{pageLinkQuery.query.trim()}”</span>
            <span style={{ fontSize: 10, color: "#6d28d9" }}>new</span>
          </button>
        )}
      </div>
    );
  };

  const renderConverterPopover = (anchorBlockId: string) => {
    if (!converterState || converterState.anchorBlockId !== anchorBlockId) return null;
    return (
      <div
        className="nb-converter-popover"
        data-testid="nb-example-converter-popover"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <strong style={{ fontSize: 12, color: "#09090b" }}>Review & insert on canvas</strong>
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
              <div style={{ fontWeight: 600, color: "#18181b" }}>{item.name}</div>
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
            style={{ marginTop: 0, background: "#2563eb", color: "#fff", borderColor: "#2563eb" }}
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
    const codeBlocks = blocks.filter((b): b is CodeCanvasBlock => b.kind === "code");
    const choose = (attachment: NoteAttachment) => {
      const anchor = resolveAttachmentAnchor(attachment);
      if (anchor) lastAnchorsRef.current.set(block.id, anchor);
      updateBlock(block.id, { attachment });
      setOpenPopoverId(null);
    };

    const isEmpty =
      ptrs.length === 0 && structs.length === 0 && nodes.length === 0 && codeBlocks.length === 0;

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
                  choose({ kind: "pointer", pointerId: p.id, pointerName: p.name })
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
                  choose({ kind: "structure", structureId: s.id, label: s.label || s.id })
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
                  <span>{"</>"} {cb.title || cb.language}</span>
                  <span style={{ color: "#2563eb", fontSize: 10 }}>L{line}</span>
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
      <div className="nb-attach-chip" data-testid={`nb-attach-chip-${block.id}`}>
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

  const renderProblem = (block: ProblemBlock) => {
    const diff = PROBLEM_DIFFICULTY_META[block.difficulty] ?? PROBLEM_DIFFICULTY_META.medium;
    const isSelected = selectedId === block.id;
    const isEditing = editingId === block.id;

    const cycleDifficulty = () => {
      const order: ProblemDifficulty[] = ["easy", "medium", "hard"];
      const next = order[(order.indexOf(block.difficulty) + 1) % order.length];
      updateBlock(block.id, { difficulty: next });
    };

    return (
      <div
        key={block.id}
        data-notebook-block={block.id}
        data-testid={`nb-block-problem-${block.id}`}
        className={`nb-block nb-block--problem ${isSelected ? "nb-block--selected" : ""} ${multiSelectedIds.has(block.id) && multiSelectedIds.size > 1 ? "nb-block--multi-selected" : ""} ${block.collapsed ? "nb-block--collapsed" : ""}`}
        style={{ left: block.x, top: block.y, width: block.width }}
        onClick={(e) => {
          e.stopPropagation();
          selectBlock(block.id, e.shiftKey);
        }}
        onWheel={handleWheelPassThrough}
      >
        <div className="nb-problem-header" onPointerDown={(e) => startDrag(e, block)}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, flex: 1 }}>
            <span className="nb-drag-handle" onPointerDown={(e) => startDrag(e, block)}>
              ⋮⋮
            </span>
            {isEditing ? (
              <input
                type="text"
                className="nb-inline-input"
                style={{ fontWeight: 700, fontSize: 13.5 }}
                value={block.title}
                onChange={(e) => updateBlock(block.id, { title: e.target.value })}
              />
            ) : (
              <span className="nb-problem-title">{block.title}</span>
            )}
            <button
              type="button"
              data-testid={`nb-problem-diff-${block.id}`}
              className="nb-difficulty-pill"
              style={{ background: diff.bg, borderColor: diff.border, color: diff.color }}
              title="Click to cycle difficulty"
              onClick={(e) => {
                e.stopPropagation();
                cycleDifficulty();
              }}
            >
              {diff.label}
            </button>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
            <button
              type="button"
              data-testid={`nb-problem-pin-${block.id}`}
              className={`nb-icon-btn ${block.pinned ? "nb-icon-btn--active" : ""}`}
              title={block.pinned ? "Unpin problem bar" : "Pin problem to top"}
              onClick={(e) => {
                e.stopPropagation();
                updateBlock(block.id, { pinned: !block.pinned });
              }}
            >
              {block.pinned ? "Pinned" : "Pin"}
            </button>
            <button
              type="button"
              className={`nb-icon-btn ${isEditing ? "nb-icon-btn--active" : ""}`}
              data-testid={`nb-problem-edit-${block.id}`}
              onClick={(e) => {
                e.stopPropagation();
                setEditingId(isEditing ? null : block.id);
              }}
            >
              {isEditing ? "Done" : "Edit"}
            </button>
            <button
              type="button"
              data-testid={`nb-problem-collapse-${block.id}`}
              className="nb-icon-btn"
              title={block.collapsed ? "Expand problem" : "Collapse problem"}
              onClick={(e) => {
                e.stopPropagation();
                updateBlock(block.id, { collapsed: !block.collapsed });
              }}
            >
              {block.collapsed ? "▸" : "▾"}
            </button>
            <button
              type="button"
              className="nb-icon-btn nb-icon-btn--danger"
              title="Delete problem"
              onClick={(e) => {
                e.stopPropagation();
                deleteBlock(block.id);
              }}
            >
              ×
            </button>
          </div>
        </div>

        {!block.collapsed && (
          <div className="nb-problem-body">
            {isEditing ? (
              <>
                <input
                  type="text"
                  className="nb-approach-complexity-input"
                  style={{ fontFamily: "inherit" }}
                  placeholder="Tags (comma-separated, e.g. Arrays, HashMap)"
                  value={block.tags.join(", ")}
                  onChange={(e) =>
                    updateBlock(block.id, {
                      tags: e.target.value
                        .split(",")
                        .map((t) => t.trim())
                        .filter(Boolean),
                    })
                  }
                />
                <textarea
                  className="nb-textarea"
                  rows={3}
                  style={{ border: "1px solid #e4e4e7", borderRadius: 6, padding: "6px 8px", fontSize: 12.5 }}
                  value={block.statement}
                  onChange={(e) => updateBlock(block.id, { statement: e.target.value })}
                />
                {block.examples.map((ex, idx) => (
                  <div key={ex.id} className="nb-problem-example">
                    <div className="nb-problem-example-label">Example {idx + 1}</div>
                    <input
                      type="text"
                      className="nb-approach-complexity-input"
                      placeholder="Input (e.g. nums = [2,7,11,15], target = 9)"
                      value={ex.input}
                      onChange={(e) =>
                        updateBlock(block.id, {
                          examples: block.examples.map((it) =>
                            it.id === ex.id ? { ...it, input: e.target.value } : it,
                          ),
                        })
                      }
                    />
                    <input
                      type="text"
                      className="nb-approach-complexity-input"
                      placeholder="Output (e.g. [0, 1])"
                      value={ex.output}
                      onChange={(e) =>
                        updateBlock(block.id, {
                          examples: block.examples.map((it) =>
                            it.id === ex.id ? { ...it, output: e.target.value } : it,
                          ),
                        })
                      }
                    />
                  </div>
                ))}
                <textarea
                  className="nb-textarea"
                  rows={2}
                  placeholder="Constraints (one per line)"
                  style={{ border: "1px solid #e4e4e7", borderRadius: 6, padding: "6px 8px", fontSize: 11.5 }}
                  value={block.constraints.join("\n")}
                  onChange={(e) =>
                    updateBlock(block.id, {
                      constraints: e.target.value.split("\n").filter((l) => l.trim().length > 0),
                    })
                  }
                />
              </>
            ) : (
              <>
                {block.tags.length > 0 && (
                  <div className="nb-problem-tags">
                    {block.tags.map((tag) => (
                      <span key={tag} className="nb-problem-tag">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                <RichTextRenderer
                  content={block.statement}
                  compact
                  dsaState={dsaState}
                  onNavigatePageLink={onNavigatePageLink}
                  existingPageNames={existingPageNames}
                />

                {block.examples.map((ex, idx) => (
                  <div key={ex.id} className="nb-problem-example">
                    <div className="nb-problem-example-label">Example {idx + 1}</div>
                    <div className="nb-problem-example-row">
                      <span style={{ color: "#71717a", fontWeight: 600 }}>Input</span>
                      <code>{ex.input}</code>
                    </div>
                    <div className="nb-problem-example-row">
                      <span style={{ color: "#71717a", fontWeight: 600 }}>Output</span>
                      <code>{ex.output}</code>
                    </div>
                    {ex.explanation && (
                      <div style={{ fontSize: 11, color: "#52525b" }}>{ex.explanation}</div>
                    )}
                    {onExecuteDsaAction && parseDsaExampleInput(ex.input).length > 0 && (
                      <button
                        type="button"
                        data-testid={`nb-problem-create-example-${block.id}-${idx}`}
                        className="nb-problem-create-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          openConverterForRaw(block.id, ex.input);
                        }}
                      >
                        Create example on canvas
                      </button>
                    )}
                  </div>
                ))}

                {block.constraints.length > 0 && (
                  <div>
                    <button
                      type="button"
                      data-testid={`nb-problem-constraints-toggle-${block.id}`}
                      className="nb-constraints-toggle"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateBlock(block.id, {
                          constraintsCollapsed: !block.constraintsCollapsed,
                        });
                      }}
                    >
                      <span>{block.constraintsCollapsed ? "▸" : "▾"}</span>
                      <span>Constraints ({block.constraints.length})</span>
                    </button>
                    {!block.constraintsCollapsed && (
                      <ul className="nb-constraints-list">
                        {block.constraints.map((c, ci) => (
                          <li key={ci}>
                            <RichTextRenderer content={c} compact />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {renderConverterPopover(block.id)}

        {isSelected && (
          <div className="nb-resize-r" onPointerDown={(e) => startResize(e, block, "width")} />
        )}
      </div>
    );
  };

  const renderSection = (block: SectionBlock) => {
    const tint = SECTION_TINT_META[block.tint] ?? SECTION_TINT_META.neutral;
    const isSelected = selectedId === block.id;
    const isEditing = editingId === block.id;
    const count = sectionChildCounts.get(block.id) ?? 0;
    const statusMeta =
      block.status && block.status !== "none"
        ? APPROACH_STATUS_META[block.status]
        : null;

    return (
      <div
        key={block.id}
        data-notebook-block={block.id}
        data-testid={`nb-block-section-${block.id}`}
        className={`nb-block nb-block--section ${isSelected ? "nb-block--selected" : ""} ${block.collapsed ? "nb-block--collapsed" : ""}`}
        style={{
          left: block.x,
          top: block.y,
          width: block.width,
          height: block.collapsed ? 36 : block.height,
          backgroundColor: block.collapsed ? tint.headerBg : tint.fill,
          borderColor: isSelected ? "#2563eb" : statusMeta?.dashed ? statusMeta.border : tint.border,
          borderStyle: statusMeta?.dashed ? "dashed" : "solid",
        }}
        onWheel={handleWheelPassThrough}
      >
        <div
          className="nb-section-header"
          style={{ backgroundColor: tint.headerBg, color: tint.titleColor }}
          onPointerDown={(e) => startDrag(e, block)}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedId(block.id);
          }}
        >
          <div className="nb-section-title-group">
            <span className="nb-section-dot" style={{ backgroundColor: tint.dot }} />
            {isEditing ? (
              <input
                type="text"
                autoFocus
                data-testid={`nb-section-title-input-${block.id}`}
                className="nb-inline-input nb-inline-input--section"
                value={block.title}
                onChange={(e) => updateBlock(block.id, { title: e.target.value })}
                onBlur={() => setEditingId(null)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === "Escape") {
                    setEditingId(null);
                  }
                }}
              />
            ) : (
              <span
                className="nb-section-title"
                title="Double-click to rename · Drag header to move section"
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingId(block.id);
                }}
              >
                {block.title}
              </span>
            )}
            {(block.collapsed || count > 0) && (
              <span className="nb-section-count">
                {count} {count === 1 ? "item" : "items"}
              </span>
            )}
            {statusMeta && (
              <span
                data-testid={`nb-section-status-${block.id}`}
                className="nb-section-status"
                style={{
                  background: statusMeta.bg,
                  borderColor: statusMeta.border,
                  color: statusMeta.color,
                }}
              >
                {statusMeta.label}
              </span>
            )}
            {block.timeComplexity && (
              <span className="nb-section-complexity">T {block.timeComplexity}</span>
            )}
            {block.spaceComplexity && (
              <span className="nb-section-complexity">S {block.spaceComplexity}</span>
            )}
          </div>

          <div
            className={`nb-section-actions ${openPopoverId === block.id || openPopoverId === `approach:${block.id}` ? "nb-section-actions--pinned" : ""}`}
          >
            <button
              type="button"
              data-testid={`nb-section-approach-btn-${block.id}`}
              className="nb-icon-btn"
              title="Set approach status & complexity"
              aria-label="Set approach status and complexity"
              onClick={(e) => {
                e.stopPropagation();
                setOpenPopoverId((p) =>
                  p === `approach:${block.id}` ? null : `approach:${block.id}`,
                );
              }}
            >
              O(n)
            </button>
            <button
              type="button"
              className="nb-icon-btn"
              title="Change section color"
              aria-label="Change section color"
              onClick={(e) => {
                e.stopPropagation();
                setOpenPopoverId((p) => (p === block.id ? null : block.id));
              }}
            >
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  background: tint.dot,
                  display: "inline-block",
                }}
              />
            </button>
            {onFocusBlock && (
              <button
                type="button"
                className="nb-icon-btn"
                title="Focus section"
                aria-label="Focus section"
                onClick={(e) => {
                  e.stopPropagation();
                  onFocusBlock(block);
                }}
              >
                ⌖
              </button>
            )}
            <button
              type="button"
              className="nb-icon-btn"
              data-testid={`nb-section-collapse-${block.id}`}
              title={block.collapsed ? "Expand section" : "Collapse section"}
              aria-label={block.collapsed ? "Expand section" : "Collapse section"}
              onClick={(e) => {
                e.stopPropagation();
                updateBlock(block.id, { collapsed: !block.collapsed });
              }}
            >
              {block.collapsed ? "▸" : "▾"}
            </button>
            <button
              type="button"
              className="nb-icon-btn"
              title="Duplicate section"
              aria-label="Duplicate section"
              onClick={(e) => {
                e.stopPropagation();
                duplicateBlock(block);
              }}
            >
              ⧉
            </button>
            <button
              type="button"
              className={`nb-icon-btn ${block.locked ? "nb-icon-btn--active" : ""}`}
              title={block.locked ? "Unlock section" : "Lock section"}
              aria-label={block.locked ? "Unlock section" : "Lock section"}
              onClick={(e) => {
                e.stopPropagation();
                updateBlock(block.id, { locked: !block.locked });
              }}
            >
              {block.locked ? "🔒" : "🔓"}
            </button>
            <button
              type="button"
              className="nb-icon-btn nb-icon-btn--danger"
              title="Delete section"
              aria-label="Delete section"
              onClick={(e) => {
                e.stopPropagation();
                deleteBlock(block.id);
              }}
            >
              ×
            </button>
          </div>
        </div>

        {openPopoverId === `approach:${block.id}` && (
          <div
            className="nb-approach-popover"
            data-testid={`nb-approach-popover-${block.id}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontSize: 10.5, fontWeight: 700, color: "#71717a", textTransform: "uppercase" }}>
              Approach status
            </div>
            <div className="nb-approach-statuses">
              {APPROACH_STATUSES.map((st) => {
                const sm = APPROACH_STATUS_META[st];
                const active = (block.status ?? "none") === st;
                return (
                  <button
                    key={st}
                    type="button"
                    data-testid={`nb-approach-status-opt-${st}`}
                    className="nb-approach-status-btn"
                    style={
                      active
                        ? { background: sm.bg || "#f4f4f5", borderColor: sm.border, color: sm.color }
                        : undefined
                    }
                    onClick={() =>
                      updateBlock(block.id, { status: st as ApproachStatus })
                    }
                  >
                    {sm.label}
                  </button>
                );
              })}
            </div>
            <div className="nb-approach-complexity-row">
              <input
                type="text"
                data-testid={`nb-approach-time-${block.id}`}
                className="nb-approach-complexity-input"
                placeholder="Time O(n)"
                value={block.timeComplexity ?? ""}
                onChange={(e) =>
                  updateBlock(block.id, { timeComplexity: e.target.value })
                }
              />
              <input
                type="text"
                data-testid={`nb-approach-space-${block.id}`}
                className="nb-approach-complexity-input"
                placeholder="Space O(1)"
                value={block.spaceComplexity ?? ""}
                onChange={(e) =>
                  updateBlock(block.id, { spaceComplexity: e.target.value })
                }
              />
            </div>
          </div>
        )}

        {openPopoverId === block.id && (
          <div
            className="nb-tint-popover"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {SECTION_TINTS.map((t) => (
              <button
                key={t}
                type="button"
                className={`nb-tint-swatch ${block.tint === t ? "nb-tint-swatch--active" : ""}`}
                style={{ backgroundColor: SECTION_TINT_META[t].dot }}
                aria-label={`${SECTION_TINT_META[t].label} section tint`}
                onClick={() => {
                  updateBlock(block.id, { tint: t });
                  setOpenPopoverId(null);
                }}
              />
            ))}
          </div>
        )}

        {!block.collapsed && !block.locked && (
          <div
            className="nb-resize-br"
            title="Resize section"
            onPointerDown={(e) => startResize(e, block, "both")}
          />
        )}
      </div>
    );
  };

  const renderHeading = (block: HeadingBlock) => {
    const isSelected = selectedId === block.id;
    const isEditing = editingId === block.id;

    return (
      <div
        key={block.id}
        data-notebook-block={block.id}
        data-testid={`nb-block-heading-${block.id}`}
        className={`nb-block nb-block--heading ${isSelected ? "nb-block--selected" : ""}`}
        style={{ left: block.x, top: block.y, width: block.width }}
        onPointerDown={(e) => {
          if (!isEditing) startDrag(e, block);
        }}
        onClick={(e) => {
          e.stopPropagation();
          selectBlock(block.id, e.shiftKey);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setSelectedId(block.id);
          setEditingId(block.id);
        }}
        onWheel={handleWheelPassThrough}
      >
        {isSelected && !isEditing && (
          <div
            className="nb-mini-toolbar"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span
              className="nb-drag-handle"
              onPointerDown={(e) => startDrag(e, block)}
              title="Drag"
            >
              ⋮⋮
            </span>
            {([1, 2, 3] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                className={`nb-icon-btn ${block.level === lvl ? "nb-icon-btn--active" : ""}`}
                onClick={() => updateBlock(block.id, { level: lvl })}
              >
                H{lvl}
              </button>
            ))}
            <button
              type="button"
              className="nb-icon-btn"
              title="Edit heading"
              onClick={() => setEditingId(block.id)}
            >
              Edit
            </button>
            <button
              type="button"
              className="nb-icon-btn"
              title="Duplicate"
              onClick={() => duplicateBlock(block)}
            >
              ⧉
            </button>
            <button
              type="button"
              className="nb-icon-btn nb-icon-btn--danger"
              title="Delete"
              onClick={() => deleteBlock(block.id)}
            >
              ×
            </button>
          </div>
        )}

        {isEditing ? (
          <input
            type="text"
            autoFocus
            data-testid={`nb-heading-input-${block.id}`}
            className={`nb-inline-input nb-heading-text nb-heading-text--h${block.level}`}
            value={block.text}
            onChange={(e) => updateBlock(block.id, { text: e.target.value })}
            onBlur={() => setEditingId(null)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "Escape") {
                setEditingId(null);
              }
            }}
          />
        ) : (
          <div className={`nb-heading-text nb-heading-text--h${block.level}`}>
            {block.text || "Untitled heading"}
          </div>
        )}

        {isSelected && (
          <div
            className="nb-resize-r"
            title="Adjust width"
            onPointerDown={(e) => startResize(e, block, "width")}
          />
        )}
      </div>
    );
  };

  const renderRichText = (block: RichTextBlock) => {
    const isSelected = selectedId === block.id;
    const isEditing = editingId === block.id;

    return (
      <div
        key={block.id}
        data-notebook-block={block.id}
        data-testid={`nb-block-richtext-${block.id}`}
        className={`nb-block nb-block--richtext ${isSelected ? "nb-block--selected" : ""} ${multiSelectedIds.has(block.id) && multiSelectedIds.size > 1 ? "nb-block--multi-selected" : ""}`}
        style={{ left: block.x, top: block.y, width: block.width }}
        onPointerDown={(e) => {
          if (!isEditing && !e.shiftKey) startDrag(e, block);
        }}
        onClick={(e) => {
          e.stopPropagation();
          selectBlock(block.id, e.shiftKey);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setSelectedId(block.id);
          setEditingId(block.id);
        }}
        onWheel={handleWheelPassThrough}
      >
        {isEditing && renderFormatToolbar(block)}

        {isSelected && !isEditing && (
          <div className="nb-mini-toolbar" onPointerDown={(e) => e.stopPropagation()}>
            <span className="nb-drag-handle" onPointerDown={(e) => startDrag(e, block)}>
              ⋮⋮
            </span>
            {renderAiBadge(block)}
            <button type="button" className="nb-icon-btn" onClick={() => setEditingId(block.id)}>
              Edit
            </button>
            <button
              type="button"
              data-testid={`nb-attach-btn-${block.id}`}
              className={`nb-icon-btn ${block.attachment ? "nb-icon-btn--active" : ""}`}
              title="Attach note to DSA object or code line"
              onClick={() =>
                setOpenPopoverId((p) =>
                  p === `attach:${block.id}` ? null : `attach:${block.id}`,
                )
              }
            >
              Link
            </button>
            {onExecuteDsaAction && detectConvertibleSnippet(block.content) && (
              <button
                type="button"
                data-testid={`nb-convert-to-dsa-${block.id}`}
                className="nb-icon-btn"
                title="Convert written example into interactive DSA structure"
                onClick={() => openConverterForRaw(block.id, block.content)}
              >
                → Canvas
              </button>
            )}
            <button type="button" className="nb-icon-btn" title="Duplicate" onClick={() => duplicateBlock(block)}>
              ⧉
            </button>
            <button type="button" className="nb-icon-btn nb-icon-btn--danger" title="Delete" onClick={() => deleteBlock(block.id)}>
              ×
            </button>
          </div>
        )}

        {renderAttachPopover(block)}
        {renderConverterPopover(block.id)}

        {isEditing ? (
          <div style={{ position: "relative" }}>
            <textarea
              ref={(el) => {
                activeTextareaRef.current = el;
                if (el) {
                  el.style.height = "auto";
                  el.style.height = `${Math.max(76, el.scrollHeight)}px`;
                }
              }}
              autoFocus
              data-testid={`nb-richtext-input-${block.id}`}
              className="nb-textarea"
              value={block.content}
              placeholder="Write notes… Try / for commands, # heading, [] checklist, @var"
              onChange={(e) => {
                e.target.style.height = "auto";
                e.target.style.height = `${Math.max(76, e.target.scrollHeight)}px`;
                updateBlock(block.id, { content: e.target.value });
                handleTextareaChangeForPageLinks(
                  block.id,
                  e.target.value,
                  e.target.selectionStart,
                );
              }}
              onSelect={(e) => syncTextareaSelection(block.id, e.currentTarget)}
              onMouseUp={(e) => syncTextareaSelection(block.id, e.currentTarget)}
              onKeyUp={(e) => syncTextareaSelection(block.id, e.currentTarget)}
              onBlur={() => {
                setEditingId(null);
                setPageLinkQuery(null);
                setValRefQuery(null);
                setSlashQuery(null);
                setTextSelection(null);
                setSelectionConvertOpen(false);
              }}
              onKeyDown={(e) => handleNoteKeyDown(e, block)}
            />
            {renderSlashMenu(block)}
            {renderPageLinkAutocomplete(block)}
            {renderValRefAutocomplete(block)}
          </div>
        ) : (
          <>
            {!isSelected && block.author === "ai" && (
              <div style={{ marginBottom: 4 }}>{renderAiBadge(block)}</div>
            )}
            <RichTextRenderer
              content={block.content}
              dsaState={dsaState}
              onFreezeLiveRef={(raw, frozen) => freezeTokenInBlock(block, raw, frozen)}
              onNavigatePageLink={onNavigatePageLink}
              existingPageNames={existingPageNames}
            />
            {renderAttachChip(block)}
          </>
        )}

        {isSelected && (
          <div
            className="nb-resize-r"
            title="Adjust note width"
            onPointerDown={(e) => startResize(e, block, "width")}
          />
        )}
      </div>
    );
  };

  const renderSticky = (block: StickyNoteBlock) => {
    const meta = STICKY_CATEGORY_META[block.category] ?? STICKY_CATEGORY_META.general;
    const isSelected = selectedId === block.id;
    const isEditing = editingId === block.id;

    return (
      <div
        key={block.id}
        data-notebook-block={block.id}
        data-testid={`nb-block-sticky-${block.id}`}
        className={`nb-block nb-block--sticky ${isSelected ? "nb-block--selected" : ""} ${multiSelectedIds.has(block.id) && multiSelectedIds.size > 1 ? "nb-block--multi-selected" : ""}`}
        style={{
          left: block.x,
          top: block.y,
          width: block.width,
          minHeight: block.height ?? 160,
          backgroundColor: meta.bg,
          borderColor: meta.border,
        }}
        onClick={(e) => {
          e.stopPropagation();
          selectBlock(block.id, e.shiftKey);
        }}
        onWheel={handleWheelPassThrough}
      >
        {isEditing && renderFormatToolbar(block)}
        <div
          className="nb-sticky-header"
          style={{ backgroundColor: meta.headerBg }}
          onPointerDown={(e) => startDrag(e, block)}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}>
          <button
            type="button"
            className="nb-sticky-cat-btn"
            data-testid={`nb-sticky-cat-btn-${block.id}`}
            style={{ color: meta.accent }}
            title="Change sticky note category"
            onClick={(e) => {
              e.stopPropagation();
              setOpenPopoverId((p) => (p === block.id ? null : block.id));
            }}
          >
            {meta.badge ? <span>{meta.badge}</span> : null}
            <span>{meta.label}</span>
            <span style={{ fontSize: 9 }}>▾</span>
          </button>
          {renderAiBadge(block)}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 1 }}>
            <button
              type="button"
              data-testid={`nb-attach-btn-${block.id}`}
              className={`nb-icon-btn ${block.attachment ? "nb-icon-btn--active" : ""}`}
              title="Attach sticky note to DSA pointer, element, or code line"
              onClick={(e) => {
                e.stopPropagation();
                setOpenPopoverId((p) =>
                  p === `attach:${block.id}` ? null : `attach:${block.id}`,
                );
              }}
            >
              Link
            </button>
            {onExecuteDsaAction && detectConvertibleSnippet(block.content) && (
              <button
                type="button"
                data-testid={`nb-convert-to-dsa-${block.id}`}
                className="nb-icon-btn"
                title="Convert written example into interactive DSA structure"
                onClick={(e) => {
                  e.stopPropagation();
                  openConverterForRaw(block.id, block.content);
                }}
              >
                →
              </button>
            )}
            <button
              type="button"
              className="nb-icon-btn"
              title="Duplicate"
              onClick={(e) => {
                e.stopPropagation();
                duplicateBlock(block);
              }}
            >
              ⧉
            </button>
            <button
              type="button"
              className="nb-icon-btn nb-icon-btn--danger"
              title="Delete"
              onClick={(e) => {
                e.stopPropagation();
                deleteBlock(block.id);
              }}
            >
              ×
            </button>
          </div>
        </div>

        {openPopoverId === block.id && (
          <div
            className="nb-cat-popover"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {STICKY_CATEGORIES.map((cat) => {
              const cm = STICKY_CATEGORY_META[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  data-testid={`nb-sticky-cat-opt-${cat}`}
                  className="nb-cat-option"
                  onClick={() => {
                    updateBlock(block.id, { category: cat });
                    setOpenPopoverId(null);
                  }}
                >
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 3,
                      background: cm.headerBg,
                      border: `1px solid ${cm.border}`,
                      flexShrink: 0,
                    }}
                  />
                  <span>{cm.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {renderAttachPopover(block)}
        {renderConverterPopover(block.id)}

        <div
          className="nb-sticky-body"
          onDoubleClick={(e) => {
            e.stopPropagation();
            setSelectedId(block.id);
            setEditingId(block.id);
          }}
        >
          {isEditing ? (
            <div style={{ position: "relative" }}>
              <textarea
                ref={(el) => {
                  activeTextareaRef.current = el;
                  if (el) {
                    el.style.height = "auto";
                    el.style.height = `${Math.max(96, el.scrollHeight)}px`;
                  }
                }}
                autoFocus
                data-testid={`nb-sticky-input-${block.id}`}
                className="nb-textarea"
                style={{ fontSize: 12.5, lineHeight: 1.48 }}
                value={block.content}
                onChange={(e) => {
                  e.target.style.height = "auto";
                  e.target.style.height = `${Math.max(96, e.target.scrollHeight)}px`;
                  updateBlock(block.id, { content: e.target.value });
                  handleTextareaChangeForPageLinks(
                    block.id,
                    e.target.value,
                    e.target.selectionStart,
                  );
                }}
                onSelect={(e) => syncTextareaSelection(block.id, e.currentTarget)}
                onMouseUp={(e) => syncTextareaSelection(block.id, e.currentTarget)}
                onKeyUp={(e) => syncTextareaSelection(block.id, e.currentTarget)}
                onBlur={() => {
                  setEditingId(null);
                  setPageLinkQuery(null);
                  setValRefQuery(null);
                  setSlashQuery(null);
                  setTextSelection(null);
                  setSelectionConvertOpen(false);
                }}
                onKeyDown={(e) => handleNoteKeyDown(e, block)}
              />
            </div>
          ) : (
            <>
              <RichTextRenderer
                content={block.content}
                compact
                dsaState={dsaState}
                onFreezeLiveRef={(raw, frozen) => freezeTokenInBlock(block, raw, frozen)}
                onNavigatePageLink={onNavigatePageLink}
                existingPageNames={existingPageNames}
              />
              {renderAttachChip(block)}
            </>
          )}
        </div>

        {isEditing && renderSlashMenu(block)}
        {isEditing && renderPageLinkAutocomplete(block)}
        {isEditing && renderValRefAutocomplete(block)}

        <div
          className="nb-resize-br"
          title="Resize sticky note"
          onPointerDown={(e) => startResize(e, block, "both")}
        />
      </div>
    );
  };

  const renderCode = (block: CodeCanvasBlock) => {
    const isSelected = selectedId === block.id;
    const isEditing = editingId === block.id;
    const highlighted = new Set(block.highlightedLines ?? []);
    const lines = block.code.split("\n");
    const firstCodeBlockId = blocks.find((b) => b.kind === "code")?.id;
    const isDefaultCodeTarget = block.id === firstCodeBlockId;
    const stepsByLine = new Map<number, number[]>();
    let activeStepLine: number | null = null;
    const activeStepIdx = learningSession?.currentStepIndex ?? -1;

    if (learningSession) {
      learningSession.steps.forEach((step, idx) => {
        const linkedForStep = step.codeLines?.length
          ? step.codeLines
          : step.codeLine != null
            ? [step.codeLine]
            : [];
        if (linkedForStep.length === 0) return;
        const belongsHere =
          step.codeBlockId === block.id ||
          (!step.codeBlockId && isDefaultCodeTarget);
        if (!belongsHere) return;
        linkedForStep.forEach((ln) => {
          const list = stepsByLine.get(ln) ?? [];
          if (!list.includes(idx)) list.push(idx);
          stepsByLine.set(ln, list);
        });
        if (idx === activeStepIdx) {
          activeStepLine = linkedForStep[0];
        }
      });
    }

    const activeStepLinesSet = new Set<number>(
      activeStepIdx >= 0 && learningSession?.steps[activeStepIdx]
        ? (() => {
            const st = learningSession.steps[activeStepIdx];
            const belongsHere =
              st.codeBlockId === block.id ||
              (!st.codeBlockId && isDefaultCodeTarget);
            if (!belongsHere) return [];
            return st.codeLines?.length
              ? st.codeLines
              : st.codeLine != null
                ? [st.codeLine]
                : [];
          })()
        : [],
    );

    const selLinesSet = new Set<number>(
      selectedCodeLines?.blockId === block.id ? selectedCodeLines.lines : [],
    );

    const toggleSelectCodeLine = (ln: number, shiftKey: boolean) => {
      setSelectedCodeLines((prev) => {
        if (prev && prev.blockId === block.id && shiftKey) {
          const low = Math.min(prev.anchorLine, ln);
          const high = Math.max(prev.anchorLine, ln);
          const range: number[] = [];
          for (let k = low; k <= high; k++) range.push(k);
          return { blockId: block.id, lines: range, anchorLine: prev.anchorLine };
        }
        if (prev && prev.blockId === block.id) {
          const next = prev.lines.includes(ln)
            ? prev.lines.filter((x) => x !== ln)
            : [...prev.lines, ln].sort((a, b) => a - b);
          return next.length > 0
            ? { blockId: block.id, lines: next, anchorLine: ln }
            : null;
        }
        return { blockId: block.id, lines: [ln], anchorLine: ln };
      });
    };

    const linkSelectedLinesToCheckpoint = () => {
      if (!selectedCodeLines || selectedCodeLines.blockId !== block.id) return;
      const sorted = [...selectedCodeLines.lines].sort((a, b) => a - b);
      if (sorted.length === 0) return;
      const primary = sorted[0];
      const label = formatCodeLineLabel(primary, sorted) ?? `L${primary}`;
      if (linkTargetStep === "new" || !learningSession || learningSession.steps.length === 0) {
        onRecordCheckpoint?.({
          title: `${block.title || "Code"} · ${label}`,
          codeBlockId: block.id,
          codeLine: primary,
          codeLines: sorted,
        });
      } else {
        const targetIdx =
          linkTargetStep === "active"
            ? Math.max(0, activeStepIdx)
            : Math.min(
                learningSession.steps.length - 1,
                Math.max(0, Number(linkTargetStep) || 0),
              );
        onUpdateCheckpointStep?.({
          stepIndex: targetIdx,
          codeBlockId: block.id,
          codeLine: primary,
          codeLines: sorted,
        });
      }
      setSelectedCodeLines(null);
    };

    const handleLinkLineToStep = (ln: number) => {
      if (learningSession && activeStepIdx >= 0 && onUpdateCheckpointStep) {
        const cur = learningSession.steps[activeStepIdx];
        const alreadyLinkedHere =
          cur.codeLine === ln &&
          (!cur.codeLines || cur.codeLines.length <= 1) &&
          (cur.codeBlockId === block.id || (!cur.codeBlockId && isDefaultCodeTarget));
        onUpdateCheckpointStep({
          stepIndex: activeStepIdx,
          codeBlockId: alreadyLinkedHere ? null : block.id,
          codeLine: alreadyLinkedHere ? null : ln,
          codeLines: alreadyLinkedHere ? null : [ln],
        });
      } else if (onRecordCheckpoint) {
        onRecordCheckpoint({
          title: `${block.title || "Code"} · L${ln}`,
          codeBlockId: block.id,
          codeLine: ln,
          codeLines: [ln],
        });
      }
    };

    const toggleLine = (lineNum: number) => {
      const nextSet = new Set(block.highlightedLines ?? []);
      if (nextSet.has(lineNum)) nextSet.delete(lineNum);
      else nextSet.add(lineNum);
      updateBlock(block.id, {
        highlightedLines: Array.from(nextSet).sort((a, b) => a - b),
      });
    };

    return (
      <div
        key={block.id}
        data-notebook-block={block.id}
        data-testid={`nb-block-code-${block.id}`}
        className={`nb-block nb-block--code ${isSelected ? "nb-block--selected" : ""} ${multiSelectedIds.has(block.id) && multiSelectedIds.size > 1 ? "nb-block--multi-selected" : ""} ${block.collapsed ? "nb-block--collapsed" : ""}`}
        style={{
          left: block.x,
          top: block.y,
          width: block.width,
          height: block.collapsed ? "auto" : block.height ?? undefined,
        }}
        onClick={(e) => {
          e.stopPropagation();
          selectBlock(block.id, e.shiftKey);
        }}
        onWheel={handleWheelPassThrough}
      >
        <div
          className="nb-code-header"
          onPointerDown={(e) => startDrag(e, block)}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, flex: 1 }}>
            <span className="nb-drag-handle" onPointerDown={(e) => startDrag(e, block)}>
              ⋮⋮
            </span>
            <select
              aria-label="Code language"
              data-testid={`nb-code-lang-${block.id}`}
              className="nb-code-lang"
              value={block.language}
              onChange={(e) =>
                updateBlock(block.id, {
                  language: e.target.value as CodeLanguage,
                })
              }
            >
              {(Object.keys(CODE_LANGUAGE_LABELS) as CodeLanguage[]).map((lang) => (
                <option key={lang} value={lang}>
                  {CODE_LANGUAGE_LABELS[lang]}
                </option>
              ))}
            </select>
            <span className="nb-code-title">{block.title || ""}</span>
            {renderAiBadge(block)}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
            <button
              type="button"
              className={`nb-icon-btn ${isEditing ? "nb-icon-btn--active" : ""}`}
              data-testid={`nb-code-edit-${block.id}`}
              onClick={(e) => {
                e.stopPropagation();
                setEditingId(isEditing ? null : block.id);
              }}
            >
              {isEditing ? "Done" : "Edit"}
            </button>
            <button
              type="button"
              className="nb-icon-btn"
              title="Copy code"
              onClick={(e) => {
                e.stopPropagation();
                void handleCopyCode(block);
              }}
            >
              {copiedCodeId === block.id ? "✓" : "Copy"}
            </button>
            <button
              type="button"
              className="nb-icon-btn"
              title={block.collapsed ? "Expand code" : "Collapse code"}
              onClick={(e) => {
                e.stopPropagation();
                updateBlock(block.id, { collapsed: !block.collapsed });
              }}
            >
              {block.collapsed ? "▸" : "▾"}
            </button>
            <button
              type="button"
              className="nb-icon-btn nb-icon-btn--danger"
              title="Delete code block"
              onClick={(e) => {
                e.stopPropagation();
                deleteBlock(block.id);
              }}
            >
              ×
            </button>
          </div>
        </div>

        {!block.collapsed && (
          isEditing ? (
            <textarea
              autoFocus
              data-testid={`nb-code-textarea-${block.id}`}
              className="nb-textarea nb-textarea--code"
              style={{ flex: 1, minHeight: 120 }}
              value={block.code}
              onChange={(e) => updateBlock(block.id, { code: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Tab") {
                  e.preventDefault();
                  const el = e.currentTarget;
                  const s = el.selectionStart;
                  const end = el.selectionEnd;
                  const next = `${block.code.slice(0, s)}  ${block.code.slice(end)}`;
                  updateBlock(block.id, { code: next });
                  const { win } = getDocWin();
                  win?.requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
                } else if (e.key === "Escape") {
                  setEditingId(null);
                }
              }}
            />
          ) : (
            <>
              {selectedCodeLines?.blockId === block.id && selectedCodeLines.lines.length > 0 && (
                <div
                  className="nb-code-selection-bar"
                  data-testid="nb-code-selection-bar"
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <span className="nb-code-sel-label">
                    {formatCodeLineLabel(
                      selectedCodeLines.lines[0],
                      selectedCodeLines.lines,
                    )}{" "}
                    selected
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <select
                      aria-label="Target checkpoint step"
                      className="nb-code-sel-select"
                      value={linkTargetStep}
                      onChange={(e) => setLinkTargetStep(e.target.value)}
                    >
                      {learningSession && learningSession.steps.length > 0 && (
                        <>
                          <option value="active">
                            Active (Step {Math.max(1, activeStepIdx + 1)})
                          </option>
                          {learningSession.steps.map((s, sIdx) => (
                            <option key={s.id} value={String(sIdx)}>
                              Step {sIdx + 1}: {s.title.slice(0, 18)}
                            </option>
                          ))}
                        </>
                      )}
                      <option value="new">+ New checkpoint</option>
                    </select>
                    <button
                      type="button"
                      data-testid="nb-code-selection-link-btn"
                      className="nb-code-sel-link-btn"
                      onClick={linkSelectedLinesToCheckpoint}
                    >
                      Link
                    </button>
                    <button
                      type="button"
                      className="nb-icon-btn"
                      onClick={() => setSelectedCodeLines(null)}
                    >
                      ×
                    </button>
                  </div>
                </div>
              )}
              <div className="nb-code-view">
              {lines.map((line, idx) => {
                const ln = idx + 1;
                const isHl = highlighted.has(ln);
                const isActiveStepLine =
                  activeStepLinesSet.has(ln) || activeStepLine === ln;
                const isSelectedLine = selLinesSet.has(ln);
                const linkedSteps = stepsByLine.get(ln) ?? [];
                const tokens = tokenizeCodeLine(line, block.language);
                return (
                  <div
                    key={ln}
                    data-testid={`nb-code-line-${block.id}-${ln}`}
                    className={`nb-code-line ${isHl ? "nb-code-line--highlighted" : ""} ${isActiveStepLine ? "nb-code-line--active-step" : ""} ${isSelectedLine ? "nb-code-line--selected" : ""}`}
                    title="Click line to highlight · Click number or Shift+click to select range for checkpoint"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (e.shiftKey) {
                        toggleSelectCodeLine(ln, true);
                      } else {
                        toggleLine(ln);
                      }
                    }}
                  >
                    <span
                      className="nb-code-ln"
                      data-testid={`nb-code-ln-${block.id}-${ln}`}
                      title="Click to select line(s) for checkpoint linking"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelectCodeLine(ln, e.shiftKey);
                      }}
                    >
                      {isActiveStepLine ? "▶" : ln}
                    </span>
                    <span className="nb-code-text">
                      {tokens.map((tok, ti) => (
                        <span key={ti} className={`nb-tok-${tok.type}`}>
                          {tok.text}
                        </span>
                      ))}
                      {line === "" ? " " : null}
                    </span>
                    <span
                      className="nb-code-line-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {linkedSteps.length > 1 ? (
                        <select
                          className={`nb-code-step-select ${isActiveStepLine ? "nb-code-step-pill--active" : ""}`}
                          title={`Jump to one of ${linkedSteps.length} linked steps`}
                          aria-label={`Steps linked to line ${ln}`}
                          value={linkedSteps.includes(activeStepIdx) ? activeStepIdx : ""}
                          onChange={(event) => onNavigateLearning?.("goto", Number(event.target.value))}
                        >
                          <option value="" disabled>×{linkedSteps.length}</option>
                          {linkedSteps.map(sIdx => (
                            <option key={sIdx} value={sIdx}>
                              {sIdx === activeStepIdx ? `S${sIdx + 1}` : `${sIdx + 1} · ${learningSession?.steps[sIdx]?.title}`}
                            </option>
                          ))}
                        </select>
                      ) : linkedSteps.map((sIdx) => (
                        <button
                          key={sIdx}
                          type="button"
                          data-testid={`nb-code-step-pill-${block.id}-${ln}-${sIdx}`}
                          className={`nb-code-step-pill ${sIdx === activeStepIdx ? "nb-code-step-pill--active" : ""}`}
                          title={`Jump to Step ${sIdx + 1}`}
                          onClick={() => onNavigateLearning?.("goto", sIdx)}
                        >
                          S{sIdx + 1}
                        </button>
                      ))}
                      {(onUpdateCheckpointStep || onRecordCheckpoint) && (
                        <button
                          type="button"
                          data-testid={`nb-code-link-step-${block.id}-${ln}`}
                          className={`nb-code-link-btn ${linkedSteps.includes(activeStepIdx) ? "nb-code-link-btn--linked" : ""}`}
                          title={
                            learningSession && activeStepIdx >= 0
                              ? linkedSteps.includes(activeStepIdx)
                                ? `Unlink Step ${activeStepIdx + 1} from line ${ln}`
                                : `Link Step ${activeStepIdx + 1} to line ${ln}`
                              : `Record Step 1 linked to line ${ln}`
                          }
                          onClick={() => handleLinkLineToStep(ln)}
                        >
                          ◉
                        </button>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
            </>
          )
        )}

        {!block.collapsed && (
          <div
            className="nb-resize-br"
            title="Resize code block"
            onPointerDown={(e) => startResize(e, block, "both")}
          />
        )}
      </div>
    );
  };

  const renderChecklist = (block: ChecklistBlock) => {
    const isSelected = selectedId === block.id;
    const doneCount = block.items.filter((i) => i.checked).length;

    const updateItem = (itemId: string, patch: Partial<ChecklistBlock["items"][number]>) => {
      updateBlock(block.id, {
        items: block.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
      });
    };

    const addItem = () => {
      const nextItem = { id: generateNotebookBlockId("ci"), text: "", checked: false };
      pendingItem.current = nextItem.id;
      updateBlock(block.id, { items: [...block.items, nextItem] });
    };

    const removeItem = (itemId: string) => {
      updateBlock(block.id, { items: block.items.filter((it) => it.id !== itemId) });
    };

    return (
      <div
        key={block.id}
        data-notebook-block={block.id}
        data-testid={`nb-block-checklist-${block.id}`}
        className={`nb-block nb-block--checklist ${isSelected ? "nb-block--selected" : ""} ${multiSelectedIds.has(block.id) && multiSelectedIds.size > 1 ? "nb-block--multi-selected" : ""}`}
        style={{ left: block.x, top: block.y, width: block.width }}
        onClick={(e) => {
          e.stopPropagation();
          selectBlock(block.id, e.shiftKey);
        }}
        onWheel={handleWheelPassThrough}
      >
        <div
          className="nb-checklist-header"
          onPointerDown={(e) => startDrag(e, block)}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, flex: 1 }}>
            <span className="nb-drag-handle" onPointerDown={(e) => startDrag(e, block)}>
              ⋮⋮
            </span>
            <input
              type="text"
              className="nb-inline-input"
              style={{ fontWeight: 600, fontSize: 12.5 }}
              value={block.title}
              aria-label="Checklist title"
              onChange={(e) => updateBlock(block.id, { title: e.target.value })}
            />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span className="nb-checklist-progress">
              {doneCount}/{block.items.length}
            </span>
            <button
              type="button"
              className="nb-icon-btn nb-icon-btn--danger"
              title="Delete checklist"
              onClick={(e) => {
                e.stopPropagation();
                deleteBlock(block.id);
              }}
            >
              ×
            </button>
          </div>
        </div>

        <div className="nb-checklist-items">
          {block.items.map((item) => (
            <div key={item.id} className="nb-checklist-row">
              <input
                type="checkbox"
                data-testid={`nb-chk-box-${item.id}`}
                checked={item.checked}
                onChange={(e) => updateItem(item.id, { checked: e.target.checked })}
                style={{ accentColor: "#059669", cursor: "pointer" }}
              />
              <input
                type="text"
                className={`nb-checklist-input ${item.checked ? "nb-checklist-input--done" : ""}`}
                value={item.text}
                data-check-item={item.id}
                placeholder="Edge case or item…"
                onChange={(e) => updateItem(item.id, { text: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addItem();
                  } else if (e.key === "Backspace" && !item.text && block.items.length > 1) {
                    e.preventDefault();
                    pendingItem.current = block.items[block.items.indexOf(item) - 1]?.id ?? block.items[1]?.id;
                    removeItem(item.id);
                  }
                }}
              />
              <button
                type="button"
                className="nb-icon-btn nb-icon-btn--danger"
                style={{ fontSize: 10, minWidth: 18, height: 18 }}
                aria-label="Remove item"
                onClick={() => removeItem(item.id)}
              >
                ×
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          className="nb-checklist-add"
          data-testid={`nb-chk-add-${block.id}`}
          onClick={addItem}
        >
          + Add item
        </button>

        {isSelected && (
          <div
            className="nb-resize-r"
            title="Adjust width"
            onPointerDown={(e) => startResize(e, block, "width")}
          />
        )}
      </div>
    );
  };

  const renderCheckpoint = (block: CheckpointBlock) => {
    const isSelected = selectedId === block.id;
    const steps = learningSession?.steps ?? [];
    const activeIdx = learningSession?.currentStepIndex ?? -1;
    const layout = block.layout === "horizontal" ? "horizontal" : "vertical";

    const focusLinkedCode = (codeBlockId?: string | null, codeLine?: number | null) => {
      const target =
        (codeBlockId && blocksRef.current.find((b) => b.id === codeBlockId)) ||
        blocksRef.current.find((b) => b.kind === "code");
      if (target) {
        setSelectedId(target.id);
        onFocusBlock?.(target);
      }
      if (codeLine != null) {
        // Keep focus target selected cleanly
      }
    };

    const startEditStep = (idx: number) => {
      const step = steps[idx];
      if (!step) return;
      setEditingStepIdx(idx);
      setStepDraftTitle(step.title);
      setStepDraftExplanation(step.explanation);
    };

    const saveEditStep = () => {
      if (editingStepIdx === null) return;
      onUpdateCheckpointStep?.({
        stepIndex: editingStepIdx,
        title: stepDraftTitle.trim() || undefined,
        explanation: stepDraftExplanation.trim() || undefined,
      });
      setEditingStepIdx(null);
    };

    return (
      <div
        key={block.id}
        data-notebook-block={block.id}
        data-testid={`nb-block-checkpoint-${block.id}`}
        className={`nb-block nb-block--checkpoint ${isSelected ? "nb-block--selected" : ""} ${multiSelectedIds.has(block.id) && multiSelectedIds.size > 1 ? "nb-block--multi-selected" : ""} ${block.collapsed ? "nb-block--collapsed" : ""}`}
        style={{
          left: block.x,
          top: block.y,
          width: block.width,
        }}
        onClick={(e) => {
          e.stopPropagation();
          selectBlock(block.id, e.shiftKey);
        }}
        onWheel={handleWheelPassThrough}
      >
        <div
          className="nb-checkpoint-header"
          onPointerDown={(e) => startDrag(e, block)}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, flex: 1 }}>
            <span className="nb-drag-handle" onPointerDown={(e) => startDrag(e, block)}>
              ⋮⋮
            </span>
            <span className="nb-checkpoint-dot" aria-hidden="true">◉</span>
            <span className="nb-checkpoint-title">
              {block.title || learningSession?.title || "Step-by-Step Checkpoints"}
            </span>
            <span className="nb-checkpoint-count">
              {steps.length} {steps.length === 1 ? "step" : "steps"}
            </span>
            {renderAiBadge(block)}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 3, flexShrink: 0 }}>
            <button
              type="button"
              data-testid={`nb-checkpoint-layout-toggle-${block.id}`}
              className="nb-icon-btn"
              title={`Switch to ${layout === "vertical" ? "horizontal" : "vertical"} layout`}
              onClick={(e) => {
                e.stopPropagation();
                updateBlock(block.id, {
                  layout: layout === "vertical" ? "horizontal" : "vertical",
                  width: layout === "vertical" ? Math.max(block.width, 720) : Math.min(block.width, 580),
                });
              }}
            >
              {layout === "vertical" ? "Horizontal" : "Vertical"}
            </button>
            {onRecordCheckpoint && (
              <button
                type="button"
                data-testid={`nb-checkpoint-record-${block.id}`}
                className="nb-icon-btn nb-icon-btn--active"
                title="Capture current canvas state as next step"
                onClick={(e) => {
                  e.stopPropagation();
                  onRecordCheckpoint({});
                }}
              >
                + Step
              </button>
            )}
            <button
              type="button"
              className="nb-icon-btn"
              title={block.collapsed ? "Expand checkpoints" : "Collapse checkpoints"}
              onClick={(e) => {
                e.stopPropagation();
                updateBlock(block.id, { collapsed: !block.collapsed });
              }}
            >
              {block.collapsed ? "▸" : "▾"}
            </button>
            <button
              type="button"
              className="nb-icon-btn nb-icon-btn--danger"
              title="Delete checkpoint block"
              onClick={(e) => {
                e.stopPropagation();
                deleteBlock(block.id);
              }}
            >
              ×
            </button>
          </div>
        </div>

        {!block.collapsed && (
          <div className="nb-checkpoint-body">
            {steps.length === 0 ? (
              <div className="nb-checkpoint-empty">
                <div style={{ fontWeight: 600, color: "#18181b" }}>
                  No checkpoints captured yet
                </div>
                <div style={{ fontSize: 11.5, color: "#71717a" }}>
                  Save key moments with explanations, code lines, and live interactive snapshots.
                </div>
                {onRecordCheckpoint && (
                  <button
                    type="button"
                    className="nb-problem-create-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRecordCheckpoint({ title: "Step 1: Initial state" });
                    }}
                  >
                    Capture Step 1
                  </button>
                )}
              </div>
            ) : (
              <div
                className={`nb-checkpoint-list nb-checkpoint-list--${layout}`}
                data-testid={`nb-checkpoint-list-${layout}`}
              >
                {steps.map((step, idx) => {
                  const isActive = idx === activeIdx;
                  const isEditingThis = editingStepIdx === idx;
                  return (
                    <div
                      key={step.id}
                      data-testid={`nb-checkpoint-card-${idx}`}
                      className={`nb-checkpoint-card ${isActive ? "nb-checkpoint-card--active" : ""}`}
                    >
                      <div className="nb-checkpoint-card-head">
                        <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0, flex: 1 }}>
                          <span className="nb-checkpoint-step-num">Step {idx + 1}</span>
                          <span className="nb-checkpoint-step-title">{step.title}</span>
                          <span
                            className={`nb-checkpoint-source ${step.source === "user" ? "nb-checkpoint-source--user" : "nb-checkpoint-source--ai"}`}
                          >
                            {step.source === "user" ? "Manual" : "AI"}
                          </span>
                          {(step.codeLine != null || (step.codeLines?.length ?? 0) > 0) && (
                            <button
                              type="button"
                              className="nb-checkpoint-code-chip"
                              title="Jump to linked code line(s)"
                              onClick={(e) => {
                                e.stopPropagation();
                                focusLinkedCode(step.codeBlockId, step.codeLine);
                              }}
                            >
                              {formatCodeLineLabel(step.codeLine, step.codeLines)}
                            </button>
                          )}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 3, flexShrink: 0 }}>
                          {onUpdateCheckpointStep && !isEditingThis && (
                            <button
                              type="button"
                              className="nb-icon-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                startEditStep(idx);
                              }}
                            >
                              Edit
                            </button>
                          )}
                          {onNavigateLearning && (
                            <button
                              type="button"
                              data-testid={`nb-checkpoint-load-${idx}`}
                              className={`nb-icon-btn ${isActive ? "nb-icon-btn--active" : ""}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onNavigateLearning("goto", idx);
                              }}
                            >
                              {isActive ? "Active" : "Load"}
                            </button>
                          )}
                        </div>
                      </div>

                      {isEditingThis ? (
                        <div
                          className="nb-checkpoint-edit-form"
                          onPointerDown={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            className="nb-inline-input"
                            style={{ fontSize: 12, fontWeight: 600 }}
                            value={stepDraftTitle}
                            onChange={(e) => setStepDraftTitle(e.target.value)}
                          />
                          <textarea
                            className="nb-textarea"
                            style={{ fontSize: 12, minHeight: 54 }}
                            value={stepDraftExplanation}
                            onChange={(e) => setStepDraftExplanation(e.target.value)}
                          />
                          <div style={{ display: "flex", justifyContent: "flex-end", gap: 4 }}>
                            <button
                              type="button"
                              className="nb-icon-btn"
                              onClick={() => setEditingStepIdx(null)}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              className="nb-icon-btn nb-icon-btn--active"
                              onClick={saveEditStep}
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="nb-checkpoint-explanation">
                          <RichTextRenderer
                            content={step.explanation}
                            compact
                            dsaState={step.currentSnapshot}
                            onNavigatePageLink={onNavigatePageLink}
                            existingPageNames={existingPageNames}
                          />
                        </div>
                      )}

                      <CheckpointMiniPreview state={step.currentSnapshot} />

                      {block.showDiffs !== false && step.diffs.length > 0 && (
                        <div className="nb-checkpoint-diffs">
                          {step.diffs.slice(0, 4).map((d) => (
                            <span key={d.id} className="nb-checkpoint-diff-pill" title={d.detail}>
                              {d.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {!block.collapsed && (
          <div
            className="nb-resize-r"
            title="Adjust width"
            onPointerDown={(e) => startResize(e, block, "width")}
          />
        )}
      </div>
    );
  };

  const renderDivider = (block: DividerBlock) => {
    const isSelected = selectedId === block.id;
    const isEditing = editingId === block.id;

    return (
      <div
        key={block.id}
        data-notebook-block={block.id}
        data-testid={`nb-block-divider-${block.id}`}
        className={`nb-block nb-block--divider ${isSelected ? "nb-block--selected" : ""} ${multiSelectedIds.has(block.id) && multiSelectedIds.size > 1 ? "nb-block--multi-selected" : ""}`}
        style={{ left: block.x, top: block.y, width: block.width }}
        onPointerDown={(e) => {
          if (!isEditing && !e.shiftKey) startDrag(e, block);
        }}
        onClick={(e) => {
          e.stopPropagation();
          selectBlock(block.id, e.shiftKey);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setEditingId(block.id);
        }}
      >
        <div className="nb-divider-line" />
        {isEditing ? (
          <input
            type="text"
            autoFocus
            className="nb-inline-input"
            style={{ width: 120, textAlign: "center", fontSize: 11, fontWeight: 600 }}
            value={block.label || ""}
            placeholder="Label"
            onChange={(e) => updateBlock(block.id, { label: e.target.value })}
            onBlur={() => setEditingId(null)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "Escape") setEditingId(null);
            }}
          />
        ) : block.label ? (
          <span className="nb-divider-label">{block.label}</span>
        ) : null}
        <div className="nb-divider-line" />

        {isSelected && !isEditing && (
          <div className="nb-mini-toolbar" style={{ right: 0, left: "auto" }} onPointerDown={(e) => e.stopPropagation()}>
            <button type="button" className="nb-icon-btn" onClick={() => setEditingId(block.id)}>
              Label
            </button>
            <button type="button" className="nb-icon-btn nb-icon-btn--danger" onClick={() => deleteBlock(block.id)}>
              ×
            </button>
          </div>
        )}
        {isSelected && (
          <div className="nb-resize-r" onPointerDown={(e) => startResize(e, block, "width")} />
        )}
      </div>
    );
  };

  // Compute multi-object selection summary (non-section notebook blocks + distinct Excalidraw objects)
  const multiSelectionInfo = useMemo(() => {
    const rects: Rect[] = [];
    const seenGroups = new Set<string>();
    let count = 0;

    for (const id of multiSelectedIds) {
      const b = blocks.find((blk) => blk.id === id && blk.kind !== "section");
      if (!b) continue;
      count += 1;
      rects.push({ x: b.x, y: b.y, width: b.width, height: getEstimatedBlockHeight(b) });
    }

    if (excalidrawSelectedIds.length > 0 && excalidrawAPI) {
      const selSet = new Set(excalidrawSelectedIds);
      for (const el of excalidrawAPI.getSceneElements()) {
        if (el.isDeleted || !selSet.has(el.id)) continue;
        rects.push({ x: el.x, y: el.y, width: el.width, height: el.height });
        const groupKey = el.customData?.dsaStructureId
          ? `s:${el.customData.dsaStructureId}`
          : el.customData?.dsaNodeId
            ? `n:${el.customData.dsaNodeId}`
            : el.customData?.dsaPointerId
              ? `p:${el.customData.dsaPointerId}`
              : `e:${el.id}`;
        if (!seenGroups.has(groupKey)) {
          seenGroups.add(groupKey);
          count += 1;
        }
      }
    }

    return { count, rects, union: computeUnionBounds(rects) };
  }, [multiSelectedIds, excalidrawSelectedIds, blocks, excalidrawAPI]);

  const handleCreateSectionFromSelection = () => {
    const section = buildSectionAroundRects(
      multiSelectionInfo.rects,
      blocksRef.current,
      sectionDraftTitle,
      sectionDraftTint,
      generateNotebookBlockId,
    );
    if (!section) return;
    onChangeBlocks([section, ...blocksRef.current]);
    setSelectedId(section.id);
    setMultiSelectedIds(new Set([section.id]));
    setShowCreateSectionPopover(false);
    setSectionDraftTitle("Approach");
    try {
      excalidrawAPI?.updateScene({
        appState: { selectedElementIds: {} } as any,
      });
    } catch {}
  };

  const lesson = lessonCard && <div onWheel={handleWheelPassThrough}>{lessonCard}</div>;
  if (blocks.length === 0 && !deleted) {
    return (
      <div
        ref={layerRef}
        data-testid="notebook-canvas-layer"
        className="nb-layer"
      >
        <div ref={panRef} className="nb-pan">
          <div ref={stageRef} className="nb-stage">{lesson}</div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={layerRef}
      data-testid="notebook-canvas-layer"
      className={`nb-layer ${activeTool !== "selection" ? "nb-layer--passthrough" : ""}`}
    >
      {deleted && (
        <div className="nb-delete-notice" role="status">
          {deleted.block.kind === "section" ? "Section removed" : "Block deleted"}
          <button type="button" onClick={restoreDeleted} data-testid="nb-undo-delete">
            Undo
          </button>
        </div>
      )}
      {multiSelectionInfo.count >= 2 && (
        <div
          className="nb-multi-section-bar"
          data-testid="nb-create-section-bar"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {showCreateSectionPopover ? (
            <div className="nb-multi-section-form">
              <input
                type="text"
                autoFocus
                data-testid="nb-create-section-input"
                className="nb-inline-input"
                style={{ width: 150, fontSize: 12, fontWeight: 600, padding: "2px 6px" }}
                value={sectionDraftTitle}
                placeholder="Section name"
                onChange={(e) => setSectionDraftTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleCreateSectionFromSelection();
                  if (e.key === "Escape") setShowCreateSectionPopover(false);
                }}
              />
              <div style={{ display: "flex", gap: 3 }}>
                {SECTION_TINTS.slice(0, 5).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-label={`${SECTION_TINT_META[t].label} tint`}
                    className={`nb-tint-swatch ${sectionDraftTint === t ? "nb-tint-swatch--active" : ""}`}
                    style={{ width: 14, height: 14, backgroundColor: SECTION_TINT_META[t].dot }}
                    onClick={() => setSectionDraftTint(t)}
                  />
                ))}
              </div>
              <button
                type="button"
                data-testid="nb-create-section-confirm"
                className="nb-icon-btn nb-icon-btn--active"
                onClick={handleCreateSectionFromSelection}
              >
                Create
              </button>
              <button
                type="button"
                className="nb-icon-btn"
                onClick={() => setShowCreateSectionPopover(false)}
              >
                ×
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="nb-create-section-pill"
              className="nb-multi-section-btn"
              onClick={() => setShowCreateSectionPopover(true)}
            >
              <span>◇ Create Section</span>
              <span className="nb-multi-section-count">{multiSelectionInfo.count} selected</span>
            </button>
          )}
        </div>
      )}
      {renderedSelection && !editingId && onExecuteDsaAction && (
        <div
          className="nb-rendered-convert-pill"
          data-testid="nb-rendered-convert-pill"
          onPointerDown={(e) => e.preventDefault()}
        >
          <span className="nb-rendered-convert-label">Convert to:</span>
          {renderedSelection.items[0]?.suggestedTypes.slice(0, 4).map((tp) => (
            <button
              key={tp}
              type="button"
              data-testid={`nb-rendered-convert-${tp}`}
              className="nb-icon-btn nb-icon-btn--convert"
              onClick={() => {
                const anchor = blocksRef.current.find(
                  (b) => b.id === renderedSelection.blockId,
                );
                if (anchor) {
                  insertDsaItemsBesideBlock(anchor, [renderedSelection.items[0]], tp);
                }
                setRenderedSelection(null);
              }}
            >
              {PARSED_TYPE_LABELS[tp]}
            </button>
          ))}
        </div>
      )}
      <div ref={panRef} className="nb-pan">
      <div ref={stageRef} className="nb-stage">
        {lesson}
        <svg className="nb-attachments-svg" aria-hidden="true">
          {blocks.map((block) => {
            if (block.kind !== "sticky" && block.kind !== "richtext") return null;
            if (!block.attachment || hiddenByCollapsedSection.has(block.id)) return null;
            const anchor = resolveAttachmentAnchor(block.attachment);
            if (!anchor) return null;
            const bh = getEstimatedBlockHeight(block);
            const bx = block.x + block.width / 2;
            const by = block.y + bh / 2;
            const startX =
              anchor.x > block.x + block.width
                ? block.x + block.width
                : anchor.x < block.x
                  ? block.x
                  : bx;
            const startY =
              anchor.y < block.y
                ? block.y
                : anchor.y > block.y + bh
                  ? block.y + bh
                  : by;
            const mx = (startX + anchor.x) / 2;
            return (
              <g key={`att-${block.id}`}>
                <path
                  d={`M ${startX} ${startY} C ${mx} ${startY}, ${mx} ${anchor.y}, ${anchor.x} ${anchor.y}`}
                  fill="none"
                  stroke="#7c3aed"
                  strokeWidth={1.75}
                  strokeDasharray="5 4"
                  opacity={0.78}
                />
                <circle cx={anchor.x} cy={anchor.y} r={4} fill="#7c3aed" opacity={0.9} />
              </g>
            );
          })}
          {dragAttachHint && (() => {
            const db = blocks.find((b) => b.id === dragAttachHint.blockId);
            if (!db) return null;
            const { anchor } = dragAttachHint.suggestion;
            const bh = getEstimatedBlockHeight(db);
            const sx = anchor.x > db.x + db.width ? db.x + db.width : anchor.x < db.x ? db.x : db.x + db.width / 2;
            const sy = anchor.y < db.y ? db.y : anchor.y > db.y + bh ? db.y + bh : db.y + bh / 2;
            const mx = (sx + anchor.x) / 2;
            return (
              <g data-testid="nb-drag-attach-preview">
                <path
                  d={`M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${anchor.y}, ${anchor.x} ${anchor.y}`}
                  fill="none"
                  stroke="#7c3aed"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                />
                <circle cx={anchor.x} cy={anchor.y} r={6} fill="#7c3aed" opacity={0.95} />
              </g>
            );
          })()}
        </svg>
        {dragAttachHint && (
          <div
            className="nb-drag-attach-badge"
            data-testid="nb-drag-attach-badge"
            style={{
              left: dragAttachHint.suggestion.anchor.x + 10,
              top: dragAttachHint.suggestion.anchor.y - 26,
            }}
          >
            Attach → {dragAttachHint.suggestion.label}
          </div>
        )}
        {blocks.map((block) => {
          if (block.kind === "section") return renderSection(block);
          if (hiddenByCollapsedSection.has(block.id)) return null;
          switch (block.kind) {
            case "heading":
              return renderHeading(block);
            case "richtext":
              return renderRichText(block);
            case "sticky":
              return renderSticky(block);
            case "code":
              return renderCode(block);
            case "checklist":
              return renderChecklist(block);
            case "divider":
              return renderDivider(block);
            case "problem":
              return renderProblem(block);
            case "checkpoint":
              return renderCheckpoint(block);
          }
        })}
      </div>
      </div>
    </div>
  );
};
