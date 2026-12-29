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
import { inside } from "../../../server/dsa/workspaceLayout";
import { blockBounds, revealNotebookArea } from "./notebookLayout";
import {
  findNearbyAttachSuggestion,
  hitTestExcalidrawElements,
  hitTestNonSectionBlocks,
  type AttachSuggestion,
} from "./noteInteractions";
import {
  parseDsaExampleInput,
  type ParsedExampleItem,
  type ParsedExampleTargetType,
} from "./exampleInputParser";
import {
  type CodeCanvasBlock,
  type NoteAttachment,
  type NotebookBlock,
  type RichTextBlock,
  type SectionBlock,
  type StickyNoteBlock,
} from "./notebookTypes";
import {
  generateNotebookBlockId,
  getBlocksInsideSection,
  getEstimatedBlockHeight,
  isBlockInsideSection,
} from "./notebookUtils";
export interface NotebookCanvasLayerProps {
  workspace?:ReturnType<typeof import("./useWorkspaceTools").useWorkspaceTools>;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  blocks: readonly NotebookBlock[];
  dsaState?: DsaNotebookState | null;
  preferredLanguage?: import("./notebookTypes").CodeLanguage;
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
  onNavigateLearning?: (
    action: LearningNavigationAction,
    stepIndex?: number,
  ) => void;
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

export interface MarqueeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Pure helper returning IDs of visible non-section notebook blocks intersecting
 * a marquee selection rect (handles negative width/height drags).
 */
export function findBlocksInMarquee(
  blocks: readonly NotebookBlock[],
  rect: MarqueeRect,
  hiddenIds: ReadonlySet<string>,
  measureHeight?: (block: NotebookBlock) => number,
): string[] {
  const mx1 = Math.min(rect.x, rect.x + rect.width);
  const my1 = Math.min(rect.y, rect.y + rect.height);
  const mx2 = Math.max(rect.x, rect.x + rect.width);
  const my2 = Math.max(rect.y, rect.y + rect.height);
  if (mx2 - mx1 <= 4 && my2 - my1 <= 4) return [];

  const matched: string[] = [];
  for (const b of blocks) {
    if (b.kind === "section" || hiddenIds.has(b.id)) continue;
    const h = measureHeight ? measureHeight(b) : getEstimatedBlockHeight(b);
    const bx1 = b.x;
    const by1 = b.y;
    const bx2 = b.x + b.width;
    const by2 = b.y + h;
    if (bx1 < mx2 && bx2 > mx1 && by1 < my2 && by2 > my1) {
      matched.push(b.id);
    }
  }
  return matched;
}

function computeHiddenByCollapsedSection(
  blocks: readonly NotebookBlock[],
): Set<string> {
  const hidden = new Set<string>();
  for (const sec of blocks) {
    if (sec.kind !== "section" || !(sec.collapsed || sec.solutionHidden)) {
      continue;
    }
    for (const b of blocks) {
      if (
        !(sec.solutionHidden && b.kind === "problem") &&
        isBlockInsideSection(b, sec)
      ) {
        hidden.add(b.id);
      }
    }
  }
  return hidden;
}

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
        stageEl.style.transform = `translate(${scrollX * z}px, ${
          scrollY * z
        }px) scale(${z})`;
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

    const unsubScroll = excalidrawAPI.onScrollChange?.(
      (scrollX, scrollY, zoom) => {
        applyTransform(scrollX, scrollY, zoom?.value ?? 1);
      },
    );

    const unsubChange = excalidrawAPI.onChange?.((_els, nextAppState) => {
      if (nextAppState?.activeTool?.type) {
        setActiveTool((prev) =>
          prev === nextAppState.activeTool.type
            ? prev
            : nextAppState.activeTool.type,
        );
      }
      if (nextAppState?.selectedElementIds) {
        const keys = Object.keys(nextAppState.selectedElementIds).filter((k) =>
          Boolean(nextAppState.selectedElementIds[k]),
        );
        setExcalidrawSelectedIds((prev) =>
          prev.length === keys.length && prev.every((v, idx) => v === keys[idx])
            ? prev
            : keys,
        );
      }
      const selEl = (
        nextAppState as {
          selectionElement?: {
            x: number;
            y: number;
            width: number;
            height: number;
          } | null;
        }
      )?.selectionElement;
      if (selEl) {
        const w = Math.abs(selEl.width);
        const h = Math.abs(selEl.height);
        if (w > 4 || h > 4) {
          marqueeActiveRef.current = true;
          const curBlocks = blocksRef.current;
          const hidden = computeHiddenByCollapsedSection(curBlocks);
          const matched = findBlocksInMarquee(curBlocks, selEl, hidden, (b) => {
            const domEl = layerRef.current?.querySelector<HTMLElement>(
              `[data-notebook-block="${b.id}"]`,
            );
            return domEl?.offsetHeight || getEstimatedBlockHeight(b);
          });
          const prevSet = marqueeIdsRef.current;
          const changed =
            matched.length !== prevSet.size ||
            matched.some((id) => !prevSet.has(id));
          if (changed) {
            const nextSet = new Set(matched);
            marqueeIdsRef.current = nextSet;
            multiSelectedIdsRef.current = nextSet;
            setMultiSelectedIds(nextSet);
            setSelectedId(matched[0] ?? null);
          }
        }
      } else if (marqueeActiveRef.current) {
        marqueeActiveRef.current = false;
        const finalIds = Array.from(marqueeIdsRef.current);
        marqueeIdsRef.current = new Set();
        if (finalIds.length > 0) {
          const finalSet = new Set(finalIds);
          multiSelectedIdsRef.current = finalSet;
          setMultiSelectedIds(finalSet);
          setSelectedId(finalIds[0]);
          justFinishedMarqueeRef.current = true;
          win?.setTimeout(() => {
            justFinishedMarqueeRef.current = false;
          }, 0);
        }
      }
      applyTransform(
        nextAppState.scrollX ?? 0,
        nextAppState.scrollY ?? 0,
        nextAppState.zoom?.value ?? 1,
      );
      if (
        blocksRef.current.some(
          (b) => (b.kind === "sticky" || b.kind === "richtext") && b.attachment,
        )
      ) {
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
        return;
      }

      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.isComposing
      ) {
        if (editingId) return;
        const target = e.target as HTMLElement | null;
        if (
          target?.closest?.(
            "input, textarea, select, [contenteditable='true'], [role='dialog']",
          )
        ) {
          return;
        }
        if (multiSelectedIds.size > 1) {
          const deletableIds = Array.from(multiSelectedIds).filter((id) => {
            const blk = blocksRef.current.find((b) => b.id === id);
            return blk && !blk.locked;
          });
          if (deletableIds.length > 0) {
            e.preventDefault();
            e.stopPropagation();
            deleteBlocks(deletableIds);
          }
          return;
        }
        if (selectedId) {
          const blk = blocksRef.current.find((b) => b.id === selectedId);
          if (blk && !blk.locked) {
            e.preventDefault();
            e.stopPropagation();
            deleteBlock(selectedId);
          }
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (justFinishedMarqueeRef.current) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        !target.closest(
          ".nb-block, .nb-multi-section-bar, .nb-rendered-convert-pill",
        )
      ) {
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

    doc.addEventListener("keydown", onKeyDown, true);
    doc.addEventListener("pointerdown", onPointerDown);
    doc.addEventListener("selectionchange", onSelectionChange);
    return () => {
      doc.removeEventListener("keydown", onKeyDown, true);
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
      const canvasEl = canvasRoot.querySelector(
        ".excalidraw__canvas",
      ) as HTMLCanvasElement | null;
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
  }, [
    activeTool,
    excalidrawAPI,
    onDoubleClickEmptyCanvas,
    ownerDocument,
    ownerWindow,
  ]);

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

  // Forward unhandled wheel events to Excalidraw canvas so zoom/pan feels seamless
  const handleWheelPassThrough = (e: React.WheelEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      (target?.closest(".lesson-body,.lesson-track,.lesson-options") &&
        !e.ctrlKey &&
        !e.metaKey) ||
      target?.closest(".nb-code-view") ||
      target?.closest(".nb-sticky-body") ||
      target?.tagName === "TEXTAREA"
    ) {
      return;
    }
    const { doc, win } = getDocWin();
    const canvasEl = doc?.querySelector(
      ".excalidraw__canvas",
    ) as HTMLCanvasElement | null;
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
  const startDrag = (e: React.PointerEvent, block: NotebookBlock) => {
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

    const isPartOfMultiDrag =
      block.kind !== "section" &&
      !e.shiftKey &&
      multiSelectedIdsRef.current.size > 1 &&
      multiSelectedIdsRef.current.has(block.id);

    const childIds =
      block.kind === "section"
        ? new Set(
            getBlocksInsideSection(blocksRef.current, block.id).map(
              (c) => c.id,
            ),
          )
        : isPartOfMultiDrag
        ? new Set(
            Array.from(multiSelectedIdsRef.current).filter((id) => {
              if (id === block.id) return false;
              const blk = blocksRef.current.find((b) => b.id === id);
              return Boolean(blk && !blk.locked && blk.kind !== "section");
            }),
          )
        : new Set<string>();
    const childOrigins = new Map<string, { x: number; y: number }>();
    for (const b of blocksRef.current) {
      if (childIds.has(b.id)) {
        childOrigins.set(b.id, { x: b.x, y: b.y });
      }
    }

    let lastDx = 0;
    let lastDy = 0;
    let didMove = false;
    const supportsDragAttach =
      !isPartOfMultiDrag &&
      (block.kind === "sticky" || block.kind === "richtext");
    dragAttachHintRef.current = null;

    const onMove = (mv: PointerEvent) => {
      const z = zoomRef.current || 1;
      const dx = Math.round((mv.clientX - startClientX) / z);
      const dy = Math.round((mv.clientY - startClientY) / z);
      const stepDx = dx - lastDx;
      const stepDy = dy - lastDy;
      if (stepDx === 0 && stepDy === 0) return;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) didMove = true;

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
      } else if (isPartOfMultiDrag && !didMove) {
        setMultiSelectedIds(new Set([block.id]));
        setSelectedId(block.id);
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
      const nextW = Math.max(
        minW,
        Math.round(origW + (mv.clientX - startClientX) / z),
      );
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
    wrapper: {
      prefix: string;
      suffix?: string;
      linePrefix?: string;
      placeholder?: string;
    },
  ) => {
    const ta = activeTextareaRef.current;
    const cur = block.content;
    if (!ta) {
      updateBlock(block.id, {
        content: `${cur}${cur ? "\n" : ""}${
          wrapper.linePrefix ?? wrapper.prefix
        }${wrapper.placeholder ?? "text"}${wrapper.suffix ?? ""}`,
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
      nextContent = `${cur.slice(0, start)}${
        wrapper.prefix
      }${inner}${suffix}${cur.slice(end)}`;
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
      win?.setTimeout(
        () => setCopiedCodeId((id) => (id === block.id ? null : id)),
        1600,
      );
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
        (b): b is CodeCanvasBlock =>
          b.kind === "code" && b.id === att.codeBlockId,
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
        (e) => !e.isDeleted && e.customData?.dsaNodeId === att.nodeId,
      );
      if (nodeEl) {
        return {
          x: nodeEl.x + nodeEl.width / 2,
          y: nodeEl.y + nodeEl.height / 2,
        };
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
        return {
          x: targetEl.x + targetEl.width / 2,
          y: targetEl.y + targetEl.height / 2,
        };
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
        const cb = blocks.find((b) => b.id === att.codeBlockId) as
          | CodeCanvasBlock
          | undefined;
        return `${cb?.title || "code"}:L${att.line}`;
      }
    }
  };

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
