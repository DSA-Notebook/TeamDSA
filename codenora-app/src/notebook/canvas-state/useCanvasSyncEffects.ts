import { useEffect, type Dispatch, type MutableRefObject, type RefObject, type SetStateAction } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import {
  hitTestExcalidrawElements,
  hitTestNonSectionBlocks,
} from "../noteInteractions";
import {
  parseDsaExampleInput,
  type ParsedExampleItem,
} from "../exampleInputParser";
import type { NotebookBlock } from "../notebookTypes";
import { getEstimatedBlockHeight } from "../notebookUtils";
import {
  computeHiddenByCollapsedSection,
  findBlocksInMarquee,
} from "./canvasHelpers";

export interface BlockDeleteActionsBox {
  deleteBlock?: (id: string) => void;
  deleteBlocks?: (ids: readonly string[]) => void;
}

export interface ExcalidrawViewportSyncParams {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  getDocWin: () => { doc: Document | undefined; win: Window | undefined };
  zoomRef: MutableRefObject<number>;
  panRef: RefObject<HTMLDivElement | null>;
  stageRef: RefObject<HTMLDivElement | null>;
  layerRef: RefObject<HTMLDivElement | null>;
  blocksRef: MutableRefObject<readonly NotebookBlock[]>;
  marqueeActiveRef: MutableRefObject<boolean>;
  marqueeIdsRef: MutableRefObject<Set<string>>;
  multiSelectedIdsRef: MutableRefObject<Set<string>>;
  justFinishedMarqueeRef: MutableRefObject<boolean>;
  setActiveTool: Dispatch<SetStateAction<string>>;
  setExcalidrawSelectedIds: Dispatch<SetStateAction<string[]>>;
  setMultiSelectedIds: Dispatch<SetStateAction<Set<string>>>;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setSceneTick: Dispatch<SetStateAction<number>>;
}

export function useExcalidrawViewportSync({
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
}: ExcalidrawViewportSyncParams): void {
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
}

export interface CanvasGlobalListenersParams {
  getDocWin: () => { doc: Document | undefined; win: Window | undefined };
  blocksRef: MutableRefObject<readonly NotebookBlock[]>;
  justFinishedMarqueeRef: MutableRefObject<boolean>;
  blockActions: BlockDeleteActionsBox;
  selectedId: string | null;
  multiSelectedIds: Set<string>;
  editingId: string | null;
  openPopoverId: string | null;
  converterState: unknown;
  pageLinkQuery: unknown;
  valRefQuery: unknown;
  slashQuery: unknown;
  selectionConvertOpen: boolean;
  showCreateSectionPopover: boolean;
  ownerDocument?: Document;
  ownerWindow?: Window;
  setSlashQuery: Dispatch<SetStateAction<any>>;
  setValRefQuery: Dispatch<SetStateAction<any>>;
  setConverterState: Dispatch<SetStateAction<any>>;
  setPageLinkQuery: Dispatch<SetStateAction<any>>;
  setSelectionConvertOpen: Dispatch<SetStateAction<boolean>>;
  setShowCreateSectionPopover: Dispatch<SetStateAction<boolean>>;
  setOpenPopoverId: Dispatch<SetStateAction<string | null>>;
  setEditingId: Dispatch<SetStateAction<string | null>>;
  setTextSelection: Dispatch<SetStateAction<any>>;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setMultiSelectedIds: Dispatch<SetStateAction<Set<string>>>;
  setRenderedSelection: Dispatch<
    SetStateAction<{
      blockId: string;
      text: string;
      items: ParsedExampleItem[];
    } | null>
  >;
}

export function useCanvasGlobalListeners({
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
}: CanvasGlobalListenersParams): void {
  const deleteBlocks = (ids: readonly string[]) => {
    blockActions.deleteBlocks?.(ids);
  };
  const deleteBlock = (id: string) => {
    blockActions.deleteBlock?.(id);
  };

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
}

export interface DoubleClickEmptyCanvasParams {
  onDoubleClickEmptyCanvas?: (scenePoint: { x: number; y: number }) => void;
  getDocWin: () => { doc: Document | undefined; win: Window | undefined };
  activeTool: string;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  blocksRef: MutableRefObject<readonly NotebookBlock[]>;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export function useDoubleClickEmptyCanvas({
  onDoubleClickEmptyCanvas,
  getDocWin,
  activeTool,
  excalidrawAPI,
  blocksRef,
  ownerDocument,
  ownerWindow,
}: DoubleClickEmptyCanvasParams): void {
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
}
