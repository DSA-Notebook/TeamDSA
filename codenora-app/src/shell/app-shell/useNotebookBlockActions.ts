import React, { useState, useEffect, useMemo, useRef } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { CaptureUpdateAction } from "@excalidraw/element";
import type { NotebookPageRecord, NotebookRecord } from "../../platform/storage/notebookStore";
import { syncNotebookPages } from "../../platform/storage/notebookStore";
import type { DsaNotebookState } from "../../../../server/dsa/dsaStateModel";
import type { useDsaMcpBridge } from "../../dsa-mcp/useDsaMcpBridge";
import type { StudentPreferences } from "../../../../server/dsa/studentPreferences";
import { useWorkspaceTools } from "../../notebook/useWorkspaceTools";
import { blockBounds, pageBounds, revealNotebookArea } from "../../notebook/notebookLayout";
import type {
  NotebookBlock,
  NotebookBlockKind,
  ProblemBlock,
  SectionBlock,
} from "../../notebook/notebookTypes";
import { createNotebookBlock, isBlockInsideSection } from "../../notebook/notebookUtils";
import {
  buildNotebookTemplate,
  NOTEBOOK_TEMPLATE_LABELS,
  type NotebookTemplateId,
} from "../../notebook/notebookTemplates";
import type { AddPageOptions } from "../../components/whiteboard/WhiteboardPagesBar";
import type { AppExperienceMode } from "../types";

export interface UseNotebookBlockActionsParams {
  mode: AppExperienceMode;
  doc: Document | undefined;
  win: Window | undefined;
  containerRef: React.RefObject<HTMLDivElement | null>;
  standaloneApi: ExcalidrawImperativeAPI | null;
  activeNotebook: NotebookRecord | null;
  activeNotebookRef: React.MutableRefObject<NotebookRecord | null>;
  setActiveNotebook: React.Dispatch<React.SetStateAction<NotebookRecord | null>>;
  currentPage: NotebookPageRecord | undefined;
  activePageId: string;
  preferences: StudentPreferences;
  visitedPage: React.MutableRefObject<string>;
  visitKey: string;
  originalBlocks: NotebookBlock[];
  notebookBlocks: NotebookBlock[];
  persistNotebookBlocks: (nextBlocks: NotebookBlock[]) => void;
  unifiedHistory: {
    recordBlocks: (prevBlocks: NotebookBlock[], nextBlocks: NotebookBlock[]) => void;
  };
  dsaMcpStatus: ReturnType<typeof useDsaMcpBridge>;
  isOutlineOpen: boolean;
  setIsOutlineOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isPaletteOpen: boolean;
  setIsPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isVarPanelOpen: boolean;
  setIsVarPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  pendingFocusBlockIdRef: React.MutableRefObject<string | null>;
  addPageRef: React.RefObject<((input?: DsaNotebookState | AddPageOptions) => void) | null>;
  switchPageRef: React.RefObject<((pageId: string) => void) | null>;
}

export function useNotebookBlockActions({
  mode,
  doc,
  win,
  containerRef,
  standaloneApi,
  activeNotebook,
  activeNotebookRef,
  setActiveNotebook,
  currentPage,
  activePageId,
  preferences,
  visitedPage,
  visitKey,
  originalBlocks,
  notebookBlocks,
  persistNotebookBlocks,
  unifiedHistory,
  dsaMcpStatus,
  isOutlineOpen,
  setIsOutlineOpen,
  isPaletteOpen,
  setIsPaletteOpen,
  isVarPanelOpen,
  setIsVarPanelOpen,
  pendingFocusBlockIdRef,
  addPageRef,
  switchPageRef,
}: UseNotebookBlockActionsParams) {
  const handleChangeNotebookBlocks = React.useCallback(
    (nextBlocks: NotebookBlock[]) => {
      const current = activeNotebookRef.current;
      const targetPageId = current?.activePageId || current?.pages[0]?.id;
      const prevBlocks =
        current?.pages.find((p) => p.id === targetPageId)?.notebookBlocks ?? [];
      unifiedHistory.recordBlocks(prevBlocks, nextBlocks);
      persistNotebookBlocks(nextBlocks);
      dsaMcpStatus.syncNotebookBlocks(nextBlocks);
    },
    [persistNotebookBlocks, dsaMcpStatus.syncNotebookBlocks, unifiedHistory.recordBlocks],
  );

  useEffect(() => {
    if (visitedPage.current === visitKey) return;
    visitedPage.current = visitKey;
    if (notebookBlocks !== originalBlocks) {
      persistNotebookBlocks(notebookBlocks);
      dsaMcpStatus.syncNotebookBlocks(notebookBlocks);
    }
  }, [visitKey, notebookBlocks, originalBlocks, persistNotebookBlocks, dsaMcpStatus.syncNotebookBlocks]);

  const [writingId, setWritingId] = useState<string>();
  useEffect(() => setWritingId(undefined), [activePageId, activeNotebook?.id]);

  const handleInsertNotebookBlock = React.useCallback(
    (
      kind: NotebookBlockKind,
      opts?: { preset?: string; dropClientPoint?: { clientX: number; clientY: number } },
    ) => {
      const current = activeNotebookRef.current;
      const page =
        current?.pages.find((p) => p.id === current.activePageId) ??
        current?.pages[0];
      const existingBlocks = page?.notebookBlocks ?? [];

      const created = createNotebookBlock(kind, {
        language: current?.preferences?.preferredLanguage,
        x: 160,
        y: 140,
        preset: opts?.preset,
        orderIndex: kind === "section"
          ? existingBlocks.filter((b) => b.kind === "section").length
          : undefined,
      });
      const writing = opts?.preset === "write";
      if (writing && created.kind === "richtext") {
        created.content = "";
        setWritingId(created.id);
        standaloneApi?.setActiveTool({ type: "selection" });
      }
      if (opts?.dropClientPoint) {
        const pt = dsaMcpStatus.convertClientToScenePoint(
          opts.dropClientPoint.clientX,
          opts.dropClientPoint.clientY,
        );
        if (pt) {
          created.x = pt.x - (kind === "section" ? 160 : 80);
          created.y = pt.y - 24;
        }
      } else if (standaloneApi) {
        const view = standaloneApi.getAppState();
        const z = view.zoom.value;
        const { width, height } = blockBounds(created);
        // Wrapped paragraphs can be much taller than their line count suggests.
        const heights = new Map<string, number>();
        containerRef.current?.querySelectorAll<HTMLElement>("[data-notebook-block]").forEach(node => {
          if (node.dataset.notebookBlock) heights.set(node.dataset.notebookBlock, node.offsetHeight);
        });
        const occupied = [
          ...existingBlocks.map(b => ({
            ...blockBounds(b),
            height: heights.get(b.id) || blockBounds(b).height,
          })),
          ...standaloneApi.getSceneElements(),
        ];
        created.x = Math.round(view.width / (2 * z) - view.scrollX - width / 2);
        created.y = Math.round(view.height / (2 * z) - view.scrollY - height / 2);
        if (kind === "section" && occupied.length) {
          created.x = occupied.reduce((x, b) => Math.max(x, b.x + b.width), -Infinity) + 48;
          created.y = Math.min(created.y, 120);
        } else {
          const bottom = occupied.reduce((y, b) =>
            b.x < created.x + width && b.x + b.width > created.x
              ? Math.max(y, b.y + b.height)
              : y, -Infinity);
          if (Number.isFinite(bottom)) created.y = bottom + 24;
        }
        const minVisibleTopY = Math.round(88 / z - view.scrollY);
        created.y = Math.max(created.y, minVisibleTopY);
      }
      handleChangeNotebookBlocks([...existingBlocks, created]);
      if (standaloneApi && !opts?.dropClientPoint) {
        revealNotebookArea(standaloneApi, writing
          ? { ...blockBounds(created), y: created.y - 50, height: 164 }
          : blockBounds(created), { outline: isOutlineOpen, force: writing });
      }
    },
    [dsaMcpStatus, standaloneApi, handleChangeNotebookBlocks, isOutlineOpen],
  );

  const startWriting = React.useCallback(() => {
    setIsVarPanelOpen(false);
    setIsPaletteOpen(false);
    if ((win?.innerWidth ?? 1280) <= 980) setIsOutlineOpen(false);
    handleInsertNotebookBlock("richtext", {preset: "write"});
  }, [handleInsertNotebookBlock, win]);

  useEffect(() => {
    if (!doc || mode !== "whiteboard" || !standaloneApi) return;
    const writeShortcut = (e: KeyboardEvent) => {
      if (e.code !== "KeyN" || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
          e.repeat || e.isComposing || e.defaultPrevented ||
          (e.target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable=true], [role=dialog]') ||
          doc.querySelector('[role=dialog][aria-modal=true]')) return;
      e.preventDefault();
      e.stopPropagation();
      startWriting();
    };
    doc.addEventListener("keydown", writeShortcut, true);
    return () => doc.removeEventListener("keydown", writeShortcut, true);
  }, [doc, mode, standaloneApi, startWriting]);

  const handleFocusNotebookBlock = React.useCallback(
    (block: NotebookBlock, area = blockBounds(block)) => {
      if (!standaloneApi) return;
      if (standaloneApi.getAppState().width <= 980) setIsOutlineOpen(false);
      const blocks = activeNotebookRef.current?.pages.find(p => p.id === activePageId)?.notebookBlocks;
      if (blocks) {
        const expanded = blocks.map(b =>
          b.kind === "section" && b.collapsed && isBlockInsideSection(block, b)
            ? { ...b, collapsed: false }
            : b);
        if (expanded.some((b, i) => b !== blocks[i])) handleChangeNotebookBlocks(expanded);
      }
      revealNotebookArea(standaloneApi, area, {
        force: true, outline: isOutlineOpen, panel: isPaletteOpen || isVarPanelOpen,
      });
    },
    [standaloneApi, activePageId, handleChangeNotebookBlocks, isOutlineOpen, isPaletteOpen, isVarPanelOpen],
  );

  const handleReorderSection = React.useCallback(
    (sectionId: string, direction: -1 | 1) => {
      const current = activeNotebookRef.current;
      const page =
        current?.pages.find((p) => p.id === current.activePageId) ??
        current?.pages[0];
      const existing = page?.notebookBlocks ?? [];
      const sections = existing
        .filter((b): b is SectionBlock => b.kind === "section")
        .sort((a, b) => {
          const oa = a.orderIndex ?? Number.POSITIVE_INFINITY;
          const ob = b.orderIndex ?? Number.POSITIVE_INFINITY;
          if (oa !== ob) return oa - ob;
          return a.y !== b.y ? a.y - b.y : a.x - b.x;
        });
      const idx = sections.findIndex((s) => s.id === sectionId);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= sections.length) return;
      const reordered = [...sections];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(targetIdx, 0, moved);
      const orderMap = new Map(reordered.map((s, i) => [s.id, i]));
      handleChangeNotebookBlocks(
        existing.map((b) =>
          b.kind === "section" && orderMap.has(b.id)
            ? { ...b, orderIndex: orderMap.get(b.id), updatedAt: Date.now() }
            : b,
        ),
      );
    },
    [handleChangeNotebookBlocks],
  );

  const handleShiftSectionRegion = React.useCallback(
    (
      bounds: { x: number; y: number; width: number; height: number },
      dx: number,
      dy: number,
    ) => {
      if (dx === 0 && dy === 0) return;
      if (standaloneApi && !standaloneApi.isDestroyed) {
        const els = standaloneApi.getSceneElementsIncludingDeleted();
        let changed = false;
        const shifted = els.map((el) => {
          if (el.isDeleted || el.customData?.isDsaMcp) return el;
          const cx = el.x + el.width / 2;
          const cy = el.y + el.height / 2;
          if (
            cx >= bounds.x &&
            cx <= bounds.x + bounds.width &&
            cy >= bounds.y &&
            cy <= bounds.y + bounds.height
          ) {
            changed = true;
            return { ...el, x: el.x + dx, y: el.y + dy };
          }
          return el;
        });
        if (changed) {
          standaloneApi.updateScene({
            elements: shifted as any,
            captureUpdate: CaptureUpdateAction.NEVER,
          });
        }
      }
      dsaMcpStatus.shiftRegionDsa(bounds, dx, dy);
    },
    [standaloneApi, dsaMcpStatus],
  );

  const workspace=useWorkspaceTools({
    page:currentPage && {...currentPage,initialInput:activeNotebookRef.current?.pages.find(p=>p.id===activePageId)?.initialInput??currentPage.initialInput,
     dsaState:dsaMcpStatus.dsaState?.pageId===activePageId?dsaMcpStatus.dsaState:currentPage.dsaState,learningSession:dsaMcpStatus.learningSession},
    pages:activeNotebook?.pages??[],blocks:notebookBlocks,api:standaloneApi,doc,
    reducedMotion:preferences.reducedMotion,restore:dsaMcpStatus.restoreDsaSnapshot,
    closePanels:()=>{setIsOutlineOpen(false);setIsPaletteOpen(false);setIsVarPanelOpen(false)},
    change:handleChangeNotebookBlocks,add:opts=>addPageRef.current?.(opts),
    go:id=>{
      if(id!==activePageId)switchPageRef.current?.(id);
      else {
        const destination=notebookBlocks.find(b=>b.kind==="section"&&b.groupRole==="approach")??
          notebookBlocks.find(b=>b.kind==="section")??notebookBlocks.find(b=>b.kind==="problem");
        if(destination)handleFocusNotebookBlock(destination);
      }
    },
    update:meta=>{
      const book=activeNotebookRef.current;
      if(!book)return;
      const pages=book.pages.map(p=>p.id===activePageId?{...p,...meta,updatedAt:Date.now()}:p);
      activeNotebookRef.current={...book,pages};
      setActiveNotebook(activeNotebookRef.current);
      syncNotebookPages(book.id,pages,activePageId,win);
    }
  });

  const pinnedProblem = useMemo(
    () =>
      notebookBlocks.find(
        (b): b is ProblemBlock => b.kind === "problem" && Boolean(b.pinned),
      ) ?? null,
    [notebookBlocks],
  );

  // The bridge restores the page scene in a microtask. Frame notes only after
  // that restore, respecting saved views and explicit search destinations.
  const openedPage = useRef<{ api: ExcalidrawImperativeAPI; id: string } | null>(null);
  useEffect(() => {
    if (!standaloneApi || !currentPage) return;
    if (openedPage.current?.api === standaloneApi && openedPage.current.id === activePageId) return;
    openedPage.current = { api: standaloneApi, id: activePageId };
    if (pendingFocusBlockIdRef.current || currentPage.appState?.zoom ||
        (!currentPage.starterView && currentPage.elements?.some(e => !e.isDeleted)) || !notebookBlocks.length) return;
    // Wait until Excalidraw has measured the mounted canvas after import.
    const framePage = () => {
      if (openedPage.current?.id !== activePageId || openedPage.current.api !== standaloneApi ||
          standaloneApi.isDestroyed || pendingFocusBlockIdRef.current) return;
      revealNotebookArea(standaloneApi,
        currentPage.starterView ?? pageBounds(notebookBlocks, standaloneApi.getAppState().width), { force: true, guided: currentPage.learningSession?.id.startsWith("playground-") });
    };
    if (win?.requestAnimationFrame) win.requestAnimationFrame(framePage);
    else queueMicrotask(framePage);
  }, [activePageId, currentPage, notebookBlocks, standaloneApi,win]);

  // After switching pages from a cross-page search/outline jump, focus the target block
  useEffect(() => {
    const targetId = pendingFocusBlockIdRef.current;
    if (!targetId) return;
    const found = notebookBlocks.find((b) => b.id === targetId);
    if (found) {
      pendingFocusBlockIdRef.current = null;
      queueMicrotask(() => {
        if (activeNotebookRef.current?.activePageId === activePageId) handleFocusNotebookBlock(found);
      });
    }
  }, [activePageId, notebookBlocks, handleFocusNotebookBlock]);

  const handleNavigatePageLink = React.useCallback(
    (pageName: string) => {
      const current = activeNotebookRef.current;
      const trimmed = pageName.trim();
      if (!current || !trimmed) return;
      const match = current.pages.find(
        (p) => p.name.trim().toLowerCase() === trimmed.toLowerCase(),
      );
      if (match) {
        switchPageRef.current?.(match.id);
      } else {
        addPageRef.current?.({ name: trimmed });
      }
    },
    [],
  );

  const handleNavigateToBlock = React.useCallback(
    (pageId: string, blockId: string) => {
      if (pageId === activePageId) {
        const found = notebookBlocks.find((b) => b.id === blockId);
        if (found) handleFocusNotebookBlock(found);
        return;
      }
      pendingFocusBlockIdRef.current = blockId;
      switchPageRef.current?.(pageId);
    },
    [activePageId, notebookBlocks, handleFocusNotebookBlock],
  );

  const handleInsertNotebookTemplate = React.useCallback(
    (templateId: NotebookTemplateId) => {
      const blocks = buildNotebookTemplate(templateId, { x: 80, y: 80 });
      const current = activeNotebookRef.current;
      const page =
        current?.pages.find((p) => p.id === current.activePageId) ??
        current?.pages[0];
      const existingEls = standaloneApi?.getSceneElements().length ?? 0;
      const pageHasContent =
        existingEls > 0 ||
        (page?.notebookBlocks?.length ?? 0) > 0 ||
        (dsaMcpStatus.dsaState?.version ?? 1) > 1;

      if (pageHasContent) {
        addPageRef.current?.({
          name: NOTEBOOK_TEMPLATE_LABELS[templateId],
          notebookBlocks: blocks,
        });
      } else {
        handleChangeNotebookBlocks(blocks);
      }

      if (standaloneApi && win) {
        win.requestAnimationFrame(() => {
          const { width } = standaloneApi.getAppState();
          revealNotebookArea(standaloneApi, pageBounds(blocks, width), {
            force: true, outline: isOutlineOpen,
          });
        });
      }
    },
    [standaloneApi, dsaMcpStatus.dsaState, handleChangeNotebookBlocks, win, isOutlineOpen],
  );

  const hasCanvasContent = useMemo(() => {
    const pageHasElements = Boolean(
      currentPage?.elements?.some((e) => !e?.isDeleted),
    );
    const hasBlocks = (currentPage?.notebookBlocks?.length ?? 0) > 0;
    const dsa = dsaMcpStatus.dsaState;
    const dsaHasContent = Boolean(
      dsa &&
        (Object.keys(dsa.structures).length > 0 ||
          Object.keys(dsa.nodes ?? {}).length > 0 ||
          Object.keys(dsa.pointers).length > 0 ||
          Object.keys(dsa.variables).length > 0 ||
          dsa.userAnnotations.length > 0),
    );
    return pageHasElements || hasBlocks || dsaHasContent;
  }, [currentPage, dsaMcpStatus.dsaState]);

  const handleNotebookPagesChange = React.useCallback(
    (pages: NotebookRecord["pages"], activePageId: string) => {
      const current = activeNotebookRef.current;
      if (!current || pages[0]?.lessonId !== current.id) return;
      pages = pages.map((page) => {
        const saved = current.pages.find((p) => p.id === page.id);
        return saved ? { ...page, problemGroupId:saved.problemGroupId,sharedProblemId:saved.sharedProblemId,approachLabel:page.approachLabel??saved.approachLabel,initialInput:saved.initialInput, files: saved.files, lessonLayout: saved.lessonLayout, dsaState: saved.dsaState ?? page.dsaState,
          learningSession:
            saved.learningSession !== undefined
              ? saved.learningSession
              : page.learningSession,
          notebookBlocks: saved.notebookBlocks ?? page.notebookBlocks,
          elements: page.id === current.activePageId && page.id === activePageId
            ? saved.elements : page.elements } : page;
      });
      activeNotebookRef.current = { ...current, pages, activePageId };
      setActiveNotebook(activeNotebookRef.current);
      syncNotebookPages(current.id, pages, activePageId, win);
    },
    [win],
  );

  useEffect(() => {
    if (!standaloneApi || standaloneApi.isDestroyed || !activeNotebook) return;
    const files = activeNotebook.pages.flatMap(p => Object.values(p.files ?? {}));
    if (files.length) standaloneApi.addFiles(files);
  }, [standaloneApi, activeNotebook?.id]);

  const lastScene = useRef("");
  const handleWhiteboardSceneChange = React.useCallback(
    (elements: readonly any[]) => {
      const current = activeNotebookRef.current;
      if (!current) return;
      const targetPageId = current.activePageId || current.pages[0]?.id;
      const files = standaloneApi?.getFiles?.();
      const signature = [current.id,targetPageId,Object.keys(files ?? {}).join(","),
        ...elements.map(e => e.id + ":" + e.version + ":" + e.versionNonce + ":" + e.isDeleted)].join("|");
      if (signature === lastScene.current) return;
      lastScene.current = signature;
      const updatedPages = current.pages.map((p) =>
        p.id === targetPageId
          ? { ...p, elements, files: files ?? p.files, updatedAt: Date.now() }
          : p,
      );
      activeNotebookRef.current = {
        ...current,
        pages: updatedPages,
        updatedAt: Date.now(),
      };
      syncNotebookPages(current.id, updatedPages, targetPageId, win);
    },
    [win, standaloneApi],
  );

  return {
    writingId,
    setWritingId,
    handleChangeNotebookBlocks,
    handleInsertNotebookBlock,
    startWriting,
    handleFocusNotebookBlock,
    handleReorderSection,
    handleShiftSectionRegion,
    workspace,
    pinnedProblem,
    handleNavigatePageLink,
    handleNavigateToBlock,
    handleInsertNotebookTemplate,
    hasCanvasContent,
    handleNotebookPagesChange,
    handleWhiteboardSceneChange,
  };
}
