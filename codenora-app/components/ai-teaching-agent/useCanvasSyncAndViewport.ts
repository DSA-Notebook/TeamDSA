import { useCallback, useEffect, useRef } from "react";
import type React from "react";

import { CaptureUpdateAction } from "@excalidraw/element";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  syncCanvasChangesToSemanticModel,
  persistActiveLessonSession,
} from "../../ai/canvas-semantic-sync";
import {
  createSemanticSnapshot,
  detectSemanticCanvasChanges,
} from "../../ai/semantic-canvas";
import type {
  CanvasInteractionDelta,
  SemanticElementSnapshot,
} from "../../ai/semantic-canvas";
import { extractSelectedElementsContext } from "../../ai/selection-context";
import { detectHandwritingCommand } from "../../ai/commands/handwriting-command-detector";
import { getCommandRiskLevel } from "../../ai/commands/command-registry";
import type { CommandRiskLevel } from "../../ai/commands/command-types";
import type { AuthoritativeSemanticModel } from "../../ai/authoritative-model";
import type { LessonPlaybackController } from "../../ai/lesson-playback-controller";
import type { SelectedSemanticElement } from "../../ai/teaching-contract";

import type { TransformationLesson } from "./types";

export interface CommandPreviewState {
  isOpen: boolean;
  command: string;
  riskLevel: CommandRiskLevel;
  targetDescription?: string;
  semanticEffect?: string;
  didYouMean?: string;
  candidateTargets?: Array<{ id: string; label: string; type: string }>;
  selectedTargetId?: string;
  position?: { x: number; y: number };
  onConfirm: () => void;
}

export interface UseCanvasSyncAndViewportParams {
  excalidrawAPI: ExcalidrawImperativeAPI;
  rootContainerRef: React.RefObject<HTMLDivElement | null>;
  getOwnerDoc: () => Document;
  isCanvasStudioOpen: boolean;
  isContextualPanelOpen: boolean;
  setViewportVersion: React.Dispatch<React.SetStateAction<number>>;
  setZoomValue: React.Dispatch<React.SetStateAction<number>>;
  setCanvasEditRevision: React.Dispatch<React.SetStateAction<number>>;
  setActiveCanvasTool: React.Dispatch<React.SetStateAction<string>>;
  setSelectedContext: React.Dispatch<
    React.SetStateAction<SelectedSemanticElement[]>
  >;
  setPendingInteraction: React.Dispatch<
    React.SetStateAction<CanvasInteractionDelta | null>
  >;
  setCommandPreview: React.Dispatch<
    React.SetStateAction<CommandPreviewState | null>
  >;
  prevViewportRef: React.MutableRefObject<{
    scrollX: number;
    scrollY: number;
    zoom: number;
  }>;
  previousSnapshotRef: React.MutableRefObject<
    Map<string, SemanticElementSnapshot>
  >;
  previousCanvasElementsRef: React.MutableRefObject<readonly any[]>;
  isApplyingVisualsRef: React.MutableRefObject<boolean>;
  isSyncingCanvasRef: React.MutableRefObject<boolean>;
  playbackControllerRef: React.MutableRefObject<LessonPlaybackController | null>;
  transformationLessonRef: React.MutableRefObject<TransformationLesson | null>;
  authoritativeModelRef: React.MutableRefObject<AuthoritativeSemanticModel | null>;
  selectedContextRef: React.MutableRefObject<SelectedSemanticElement[]>;
  commandPreviewRef: React.MutableRefObject<CommandPreviewState | null>;
  lastDetectedHandwritingRef: React.MutableRefObject<string | null>;
  handleSubmitRef: React.MutableRefObject<
    (promptText: string, userAction?: string) => Promise<void>
  >;
}

export function useCanvasSyncAndViewport({
  excalidrawAPI,
  rootContainerRef,
  getOwnerDoc,
  isCanvasStudioOpen,
  isContextualPanelOpen,
  setViewportVersion,
  setZoomValue,
  setCanvasEditRevision,
  setActiveCanvasTool,
  setSelectedContext,
  setPendingInteraction,
  setCommandPreview,
  prevViewportRef,
  previousSnapshotRef,
  previousCanvasElementsRef,
  isApplyingVisualsRef,
  isSyncingCanvasRef,
  playbackControllerRef,
  transformationLessonRef,
  authoritativeModelRef,
  selectedContextRef,
  commandPreviewRef,
  lastDetectedHandwritingRef,
  handleSubmitRef,
}: UseCanvasSyncAndViewportParams) {
const lastViewportRef = useRef<{ width: number; height: number; panelOpen: boolean } | null>(null);

const getCanvasViewportConstraints = useCallback(() => {
  const doc = getOwnerDoc();
  const win = doc.defaultView;
  const rect = rootContainerRef.current?.getBoundingClientRect();
  const appState = excalidrawAPI?.getAppState?.();
  const viewportWidth =
    (rect && rect.width > 0 ? rect.width : 0) ||
    appState?.width ||
    win?.innerWidth ||
    1280;
  const viewportHeight =
    (rect && rect.height > 0 ? rect.height : 0) ||
    appState?.height ||
    win?.innerHeight ||
    800;

  return {
    viewportWidth,
    viewportHeight,
    topInset: Math.min(120, Math.round(viewportHeight * 0.14)),
    bottomInset: Math.min(220, Math.round(viewportHeight * 0.24)),
    leftInset: isCanvasStudioOpen
      ? Math.min(340, Math.round(viewportWidth * 0.26))
      : 72,
    rightInset: isContextualPanelOpen
      ? Math.min(360, Math.round(viewportWidth * 0.28))
      : 24,
  };
}, [getOwnerDoc, excalidrawAPI, isCanvasStudioOpen, isContextualPanelOpen]);

// Recompute overlay tracking & adapt active timeline layout on container or window resize
useEffect(() => {
  const win = getOwnerDoc().defaultView || window;
  let resizeTimer: number | null = null;

  const triggerResponsiveReflow = () => {
    setViewportVersion((v) => v + 1);
    if (resizeTimer !== null) {
      win.clearTimeout(resizeTimer);
    }
    resizeTimer = win.setTimeout(() => {
      const ctrl = playbackControllerRef.current;
      if (!ctrl || ctrl.getStatus() === "PLAYING" || ctrl.getStatus() === "TRANSITIONING") {
        return;
      }
      const vp = getCanvasViewportConstraints();
      const prev = lastViewportRef.current;
      const dw = prev ? Math.abs(vp.viewportWidth - prev.width) : 999;
      const dh = prev ? Math.abs(vp.viewportHeight - prev.height) : 999;
      const panelChanged = prev ? prev.panelOpen !== isContextualPanelOpen : true;
      if (dw >= 48 || dh >= 48 || panelChanged) {
        lastViewportRef.current = {
          width: vp.viewportWidth,
          height: vp.viewportHeight,
          panelOpen: isContextualPanelOpen,
        };
        ctrl.updateViewportConstraints(vp);
      }
    }, 180);
  };

  win.addEventListener("resize", triggerResponsiveReflow);

  let observer: ResizeObserver | null = null;
  if (typeof ResizeObserver !== "undefined" && rootContainerRef.current) {
    observer = new ResizeObserver(triggerResponsiveReflow);
    observer.observe(rootContainerRef.current);
  }

  return () => {
    win.removeEventListener("resize", triggerResponsiveReflow);
    observer?.disconnect();
    if (resizeTimer !== null) {
      win.clearTimeout(resizeTimer);
    }
  };
}, [getOwnerDoc, getCanvasViewportConstraints, isContextualPanelOpen]);

// Sync canvas zoom and active tool
useEffect(() => {
  if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
    return;
  }

  try {
    const initialElements = excalidrawAPI.getSceneElements();
    previousSnapshotRef.current = createSemanticSnapshot(initialElements);
    previousCanvasElementsRef.current = initialElements;
    const appState = excalidrawAPI.getAppState();
    if (appState?.zoom?.value) {
      setZoomValue(appState.zoom.value);
    }
  } catch {
    // API not ready
  }

  const unsubscribe = excalidrawAPI.onChange((elements, appState) => {
    // ── VIEWPORT TRACKING ──────────────────────────────────────────────────────
    // Must happen BEFORE the playback early-return so that pan/zoom during playback
    // still triggers a re-render and the semantic focus overlay follows the canvas.
    if (appState) {
      const prev = prevViewportRef.current;
      const newScrollX = appState.scrollX ?? prev.scrollX;
      const newScrollY = appState.scrollY ?? prev.scrollY;
      const newZoom = appState.zoom?.value ?? prev.zoom;
      if (
        newScrollX !== prev.scrollX ||
        newScrollY !== prev.scrollY ||
        newZoom !== prev.zoom
      ) {
        prevViewportRef.current = {
          scrollX: newScrollX,
          scrollY: newScrollY,
          zoom: newZoom,
        };
        setViewportVersion((v) => v + 1);
      }
      // Also keep zoomValue in sync for the zoom controls display
      if (newZoom !== prev.zoom) {
        setZoomValue(newZoom);
      }
    }
    // ── END VIEWPORT TRACKING ──────────────────────────────────────────────────

    const playbackStatus = playbackControllerRef.current?.getStatus();
    if (
      isApplyingVisualsRef.current ||
      isSyncingCanvasRef.current ||
      playbackStatus === "TRANSITIONING" ||
      playbackStatus === "PLAYING"
    ) {
      if (elements && elements.length > 0) {
        previousSnapshotRef.current = createSemanticSnapshot(elements);
        previousCanvasElementsRef.current = elements;
      }
      return;
    }

    // Two-Way Synchronization: sync manual canvas edits (move, resize, text, style,
    // delete, add, connector bindings, specialized visualProps, and undo/redo)
    // back into the authoritative semantic state & manualOverrides ledger.
    if (elements) {
      const syncRes = syncCanvasChangesToSemanticModel({
        currentElements: elements,
        previousElements: previousCanvasElementsRef.current,
        timeline: transformationLessonRef.current?.timeline,
        authoritativeModel: authoritativeModelRef.current,
        currentIndex:
          transformationLessonRef.current?.currentTransformationIndex ?? 0,
      });
      if (syncRes.stampedElements) {
        isSyncingCanvasRef.current = true;
        try {
          excalidrawAPI.updateScene({
            elements: syncRes.stampedElements as any,
            captureUpdate: CaptureUpdateAction.NEVER,
          });
          previousCanvasElementsRef.current = syncRes.stampedElements;
        } finally {
          isSyncingCanvasRef.current = false;
        }
      } else {
        previousCanvasElementsRef.current = elements;
      }
      if (syncRes.changed) {
        setCanvasEditRevision((v) => v + 1);
        persistActiveLessonSession(getOwnerDoc().defaultView, {
          lesson: transformationLessonRef.current?.lesson ?? null,
          currentIndex:
            transformationLessonRef.current?.currentTransformationIndex ?? 0,
          elements: syncRes.stampedElements || elements,
          overrides: syncRes.overrides,
        });
      }
    }

    // Non-playback zoom sync is now handled in the viewport tracking block above

    // Sync active tool
    const currentTool = appState?.activeTool?.type;
    if (currentTool) {
      if (currentTool === "freedraw") {
        setActiveCanvasTool("freedraw");
      } else {
        setActiveCanvasTool(currentTool);
      }
    }

    // Track selected elements context
    if (elements && elements.length > 0 && appState?.selectedElementIds) {
      const extracted = extractSelectedElementsContext(
        elements,
        appState.selectedElementIds,
      );
      const prev = selectedContextRef.current;
      if (prev.length === 0 && extracted.length === 0) {
        // Both empty, no change
      } else if (
        prev.length === extracted.length &&
        prev.every(
          (p, idx) =>
            p.dslId === extracted[idx].dslId &&
            p.type === extracted[idx].type &&
            p.label === extracted[idx].label,
        )
      ) {
        // Identical selection, no change
      } else {
        selectedContextRef.current = extracted;
        setSelectedContext(extracted);
      }
    } else if (selectedContextRef.current.length > 0) {
      selectedContextRef.current = [];
      setSelectedContext([]);
    }

    // Detect user manual canvas edits
    if (elements && elements.length > 0) {
      const deltas = detectSemanticCanvasChanges(
        elements,
        previousSnapshotRef.current,
      );
      if (deltas.length > 0) {
        // If a lesson is active, ignore deletions and internal connector updates
        const activeLesson = transformationLessonRef.current;
        const userDeltas = deltas.filter((d) => {
          if (activeLesson && d.type === "element_deleted") {
            return false;
          }
          if (
            d.targetDslId.startsWith("edge-") ||
            d.targetDslId.startsWith("conn-") ||
            d.targetDslId.startsWith("rel-")
          ) {
            return false;
          }
          return true;
        });
        if (userDeltas.length > 0) {
          setPendingInteraction((prev) => {
            if (
              prev &&
              prev.type === userDeltas[0].type &&
              prev.targetDslId === userDeltas[0].targetDslId &&
              prev.description === userDeltas[0].description
            ) {
              return prev;
            }
            return userDeltas[0];
          });
        }
      }
      previousSnapshotRef.current = createSemanticSnapshot(elements);

      // Detect handwriting command on completed text or stroke interaction
      if (
        !appState?.editingTextElement &&
        !commandPreviewRef.current?.isOpen
      ) {
        const candidate = detectHandwritingCommand(elements);
        if (candidate && candidate.confidence !== "LOW") {
          const key = `${
            candidate.normalizedCommand
          }-${candidate.elementIds.join(",")}`;
          if (lastDetectedHandwritingRef.current !== key) {
            lastDetectedHandwritingRef.current = key;
            const riskLevel = getCommandRiskLevel(
              candidate.normalizedCommand,
            );
            setCommandPreview({
              isOpen: true,
              command: candidate.normalizedCommand,
              riskLevel,
              didYouMean: candidate.didYouMean,
              targetDescription: `Handwritten command detected on canvas`,
              position: {
                x: candidate.bounds.x + candidate.bounds.width / 2,
                y: candidate.bounds.y + candidate.bounds.height + 20,
              },
              onConfirm: async () => {
                setCommandPreview(null);
                await handleSubmitRef.current(
                  candidate.normalizedCommand,
                  "handwriting_command",
                );
              },
            });
          }
        }
      }
    }
  });

  return () => {
    if (typeof unsubscribe === "function") {
      unsubscribe();
    }
  };
}, [excalidrawAPI]);

  return {
    lastViewportRef,
    getCanvasViewportConstraints,
  };
}
