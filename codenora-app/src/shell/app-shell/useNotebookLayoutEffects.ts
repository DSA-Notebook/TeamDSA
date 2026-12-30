import React, { useEffect, useRef } from "react";
import type { AppState, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { NotebookPageRecord, NotebookRecord } from "../../platform/storage/notebookStore";
import { syncNotebookPages } from "../../platform/storage/notebookStore";
import { DsaStateEngine, type DsaNotebookState, type DsaPatternId } from "../../../../server/dsa/dsaStateModel";
import type { useDsaMcpBridge } from "../../dsa-mcp/useDsaMcpBridge";
import { lessonArea, type LessonLayout } from "../../notebook/lessonLayout";
import { pageBounds, revealNotebookArea } from "../../notebook/notebookLayout";
import { captureInput } from "../../notebook/approaches";
import type { NotebookBlock } from "../../notebook/notebookTypes";
import type { AddPageOptions } from "../../components/whiteboard/WhiteboardPagesBar";
import type { AppExperienceMode } from "../types";

export interface UseNotebookLayoutEffectsParams {
  mode: AppExperienceMode;
  doc: Document | undefined;
  win: Window | undefined;
  standaloneApi: ExcalidrawImperativeAPI | null;
  activeNotebook: NotebookRecord | null;
  activeNotebookRef: React.MutableRefObject<NotebookRecord | null>;
  setActiveNotebook: React.Dispatch<React.SetStateAction<NotebookRecord | null>>;
  currentPage: NotebookPageRecord | undefined;
  activePageId: string;
  notebookBlocks: NotebookBlock[];
  dsaMcpStatus: ReturnType<typeof useDsaMcpBridge>;
  addPageRef: React.RefObject<((input?: DsaNotebookState | AddPageOptions) => void) | null>;
  isLessonDismissed: boolean;
  setIsLessonDismissed: React.Dispatch<React.SetStateAction<boolean>>;
  lastLessonSigRef: React.MutableRefObject<string | null>;
  unifiedHistory: {
    canUndo: boolean;
    canRedo: boolean;
    undo: () => void;
    redo: () => void;
  };
}

export function useNotebookLayoutEffects({
  mode,
  doc,
  win,
  standaloneApi,
  activeNotebook,
  activeNotebookRef,
  setActiveNotebook,
  currentPage,
  activePageId,
  notebookBlocks,
  dsaMcpStatus,
  addPageRef,
  isLessonDismissed,
  setIsLessonDismissed,
  lastLessonSigRef,
  unifiedHistory,
}: UseNotebookLayoutEffectsParams) {
  const notice = dsaMcpStatus.batchNotice;
  const undoView = useRef<{
    id: string;
    view: Pick<AppState, "scrollX" | "scrollY" | "zoom">;
    input?: NotebookPageRecord["initialInput"];
    layout?: LessonLayout;
  } | null>(null);
  useEffect(() => {
    if (!notice || !standaloneApi || !win) return;
    if (notice.error || notice.tool === "undo_ai_batch") {
      const previous = undoView.current;
      if (!notice.error && previous?.id === notice.id) {
        standaloneApi.setViewport(null);
        standaloneApi.updateScene({ appState: previous.view });
        const current = activeNotebookRef.current;
        if (current) {
          const pages = current.pages.map((page) =>
            page.id === activePageId
              ? {
                  ...page,
                  initialInput: previous.input,
                  lessonLayout: previous.layout,
                }
              : page,
          );
          activeNotebookRef.current = { ...current, pages };
          setActiveNotebook(activeNotebookRef.current);
          syncNotebookPages(current.id, pages, activePageId, win);
        }
      }
      const timer = win.setTimeout(
        dsaMcpStatus.dismissBatch,
        notice.error ? 5000 : 2200,
      );
      return () => win.clearTimeout(timer);
    }
    const { scrollX, scrollY, zoom } = standaloneApi.getAppState();
    undoView.current = {
      id: notice.id,
      view: { scrollX, scrollY, zoom },
      input: currentPage?.initialInput,
      layout: currentPage?.lessonLayout,
    };
    if (
      notebookBlocks.length &&
      (notice.tool === "organize_workspace" || !dsaMcpStatus.learningSession)
    ) {
      const start =
        notice.tool === "organize_workspace"
          ? 0
          : notebookBlocks.map((b) => b.kind).lastIndexOf("heading");
      revealNotebookArea(
        standaloneApi,
        pageBounds(
          notebookBlocks.slice(Math.max(0, start)),
          standaloneApi.getAppState().width,
        ),
        { force: true },
      );
    }
  }, [notice, standaloneApi, win]);

  const insertComponent: typeof dsaMcpStatus.executeDsaAction = (tool, args, point) => {
    // Clear any raw Excalidraw shape selection so UnifiedShapeStyleBar dismisses immediately
    if (standaloneApi && !standaloneApi.isDestroyed) {
      const sel = standaloneApi.getAppState?.()?.selectedElementIds;
      if (sel && Object.values(sel).some(Boolean)) {
        standaloneApi.updateScene({ appState: { selectedElementIds: {} } });
      }
    }
    if (tool === "load_pattern" && activeNotebook && addPageRef.current &&
        (notebookBlocks.length || standaloneApi?.getSceneElements().length || (dsaMcpStatus.dsaState?.version ?? 1) > 1)) {
      try {
        const starter = new DsaStateEngine(activeNotebook.id, activePageId);
        starter.loadPattern({ pattern: args.pattern as DsaPatternId });
        addPageRef.current(starter.getSnapshot());
        return { ok: true };
      } catch (err) {
        return { ok: false, error: String(err) };
      }
    }
    return dsaMcpStatus.executeDsaAction(tool, args, point);
  };

  useEffect(() => {
    const state = dsaMcpStatus.dsaState;
    const current = activeNotebookRef.current;
    if (!state || !current || state.notebookId !== current.id ||
        state.pageId !== current.activePageId) return;
    const pages = current.pages.map((page) => page.id === state.pageId
      ? { ...page, dsaState: state,initialInput:page.problemGroupId&&page.initialInput?page.initialInput:captureInput(page.initialInput,state) } : page);
    activeNotebookRef.current = { ...current, pages };
    syncNotebookPages(current.id, pages, current.activePageId, win);
  }, [dsaMcpStatus.dsaState, win]);

  // Persist unified checkpoint timeline (learningSession) per page across reloads
  useEffect(() => {
    const current = activeNotebookRef.current;
    if (!current) return;
    const targetPageId = current.activePageId || current.pages[0]?.id;
    const sess = dsaMcpStatus.learningSession;
    if (dsaMcpStatus.dsaState?.pageId !== targetPageId || dsaMcpStatus.dsaState.notebookId !== current.id) return;
    const existing = current.pages.find((p) => p.id === targetPageId);
    if (!existing) return;
    if (existing.learningSession === sess) return;
    if (!sess && !existing.learningSession) return;
    const pages = current.pages.map((page) =>
      page.id === targetPageId
        ? { ...page, learningSession: sess, updatedAt: Date.now() }
        : page,
    );
    activeNotebookRef.current = { ...current, pages };
    syncNotebookPages(current.id, pages, targetPageId, win);
  }, [dsaMcpStatus.learningSession, activePageId, win]);

  const layout = currentPage?.lessonLayout;
  const attached = layout?.placement === "attached" && !layout.minimized;
  const showOnCanvas = !layout || attached;
  const saveLessonLayout = React.useCallback((next: LessonLayout) => {
    const current = activeNotebookRef.current;
    if (!current || current.activePageId !== activePageId) return;
    const pages = current.pages.map(page => page.id === activePageId
      ? { ...page, lessonLayout: next, updatedAt: Date.now() } : page);
    activeNotebookRef.current = { ...current, pages };
    setActiveNotebook(activeNotebookRef.current);
    syncNotebookPages(current.id, pages, activePageId, win);
  }, [activePageId, win]);

  // An explicit MCP jump can also re-open an existing lesson at its current step.
  // Keep ordinary Next/Back navigation and manual canvas pans independent.
  const lastJump = useRef<number | null>(null);
  const toolEvent = dsaMcpStatus.lastToolEvent;
  useEffect(() => {
    if (toolEvent?.tool !== "go_to_learning_step" ||
        lastJump.current === toolEvent.timestamp || !dsaMcpStatus.learningSession) return;
    lastJump.current = toolEvent.timestamp;
    setIsLessonDismissed(false);
    if (layout?.minimized) saveLessonLayout({ ...layout, minimized: false });
    else if (attached && standaloneApi) revealNotebookArea(standaloneApi, layout);
  }, [toolEvent, dsaMcpStatus.learningSession, layout, attached, standaloneApi, saveLessonLayout]);

  // Frame a lesson on entry or reattachment.
  // Playground sessions use compact playback instead of an attached lesson card.
  const sessionId = dsaMcpStatus.learningSession?.id;
  const walkthroughId = sessionId?.startsWith("playground-") ? undefined : sessionId;
  useEffect(() => {
    if (!win || !standaloneApi || !walkthroughId || isLessonDismissed ||
        !showOnCanvas) return;
    let narrow = standaloneApi.getAppState().width < 760;
    let frame = 0;
    const frameLesson = () => {
      win.cancelAnimationFrame(frame);
      frame = win.requestAnimationFrame(() => {
        const current = activeNotebookRef.current;
        const page = current?.pages.find(p => p.id === activePageId);
        if (!page || current?.activePageId !== activePageId || standaloneApi.isDestroyed) return;
        const area = lessonArea(standaloneApi, page.notebookBlocks ?? [], page.lessonLayout);
        if (page.lessonLayout !== area.layout) saveLessonLayout(area.layout);
        revealNotebookArea(standaloneApi, area.target, {approaches:page.notebookBlocks?.some(b=>b.kind==="problem")});
      });
    };
    frameLesson();
    const onResize = () => {
      const next = win.innerWidth < 760;
      if (next !== narrow) {
        narrow = next;
        frameLesson();
      }
    };
    win.addEventListener("resize", onResize);
    return () => {
      win.cancelAnimationFrame(frame);
      win.removeEventListener("resize", onResize);
    };
  }, [win, standaloneApi, walkthroughId, activePageId, showOnCanvas, isLessonDismissed, saveLessonLayout]);

  // Frame a new problem once, even when its notes arrive before the timeline.
  const lastNoteUpdate = useRef<number | null>(null);
  useEffect(() => {
    if (!standaloneApi || !toolEvent || lastNoteUpdate.current === toolEvent.timestamp ||
        (toolEvent.tool !== "create_problem_note" && toolEvent.tool !== "create_notebook_block")) return;
    const pair = notebookBlocks.slice(-2);
    const newProblem = toolEvent.tool === "create_problem_note";
    if (newProblem && (pair[0]?.kind !== "heading" || pair[1]?.kind !== "problem")) return;
    lastNoteUpdate.current = toolEvent.timestamp;
    if (walkthroughId && attached && layout?.automaticFor && !isLessonDismissed) {
      const area = lessonArea(standaloneApi, notebookBlocks, layout);
      if (layout.x !== area.layout.x || layout.y !== area.layout.y) {
        saveLessonLayout(area.layout);
        revealNotebookArea(standaloneApi, area.target);
        return;
      }
      if (newProblem && standaloneApi.getAppState().width > 980) {
        revealNotebookArea(standaloneApi, area.target);
        return;
      }
    }
    if (newProblem) {
      revealNotebookArea(standaloneApi, pageBounds(pair, standaloneApi.getAppState().width));
    }
  }, [standaloneApi, walkthroughId, attached, layout, isLessonDismissed, toolEvent, notebookBlocks, saveLessonLayout]);

  // Auto-surface LearningSessionCard when a new lesson starts or a new AI step is added via MCP.
  // Manual "+ Step" checkpoints should not force-reopen a card the user explicitly dismissed.
  useEffect(() => {
    const sess = dsaMcpStatus.learningSession;
    if (!sess) {
      lastLessonSigRef.current = null;
      setIsLessonDismissed(false);
      return;
    }
    const lastStep = sess.steps[sess.steps.length - 1];
    const sig = `${sess.id}:${sess.steps.length}:${lastStep?.source ?? "ai"}`;
    const prevSig = lastLessonSigRef.current;
    const prevSessionId = prevSig ? prevSig.split(":")[0] : null;
    if (prevSig !== sig) {
      lastLessonSigRef.current = sig;
      if (prevSessionId !== sess.id || lastStep?.source !== "user") {
        setIsLessonDismissed(false);
      }
    }
  }, [
    dsaMcpStatus.learningSession?.id,
    dsaMcpStatus.learningSession?.steps.length,
    dsaMcpStatus.learningSession?.steps[
      Math.max(0, (dsaMcpStatus.learningSession?.steps.length ?? 1) - 1)
    ]?.source,
  ]);

  // Global unified Undo / Redo shortcuts (capture phase prevents double-undo with Excalidraw)
  useEffect(() => {
    if (mode !== "whiteboard" || !doc) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.altKey) return;
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest?.(
          "input, textarea, select, [contenteditable='true'], [role='dialog']",
        )
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        if (unifiedHistory.canUndo) {
          e.preventDefault();
          e.stopPropagation();
          unifiedHistory.undo();
        }
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        if (unifiedHistory.canRedo) {
          e.preventDefault();
          e.stopPropagation();
          unifiedHistory.redo();
        }
      }
    };
    doc.addEventListener("keydown", handleKeyDown, true);
    return () => doc.removeEventListener("keydown", handleKeyDown, true);
  }, [
    mode,
    doc,
    unifiedHistory.canUndo,
    unifiedHistory.canRedo,
    unifiedHistory.undo,
    unifiedHistory.redo,
  ]);

  return {
    notice,
    insertComponent,
    layout,
    attached,
    saveLessonLayout,
  };
}
