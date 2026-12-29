import { useCallback, useEffect } from "react";
import type React from "react";

import { CaptureUpdateAction } from "@excalidraw/element";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { applyVisualActions } from "../../ai/ai-canvas";
import {
  persistActiveLessonSession,
  loadSavedLessonSession,
  applyManualOverridesToTimelineAndModel,
} from "../../ai/canvas-semantic-sync";
import type { ManualCanvasOverrides } from "../../ai/canvas-semantic-sync";
import { createClientProgressiveExecutor } from "../../ai/ai-service";
import {
  ProgressiveGenerationOrchestrator,
  loadGenerationSession,
  clearGenerationSession,
  isSessionResumable,
} from "../../ai/progressive";
import type {
  GenerationProgressEvent,
  GenerationSessionState,
} from "../../ai/progressive";
import { createSemanticSnapshot } from "../../ai/semantic-canvas";
import type { SemanticElementSnapshot } from "../../ai/semantic-canvas";
import { validateTransformationTimeline } from "../../ai/transformation-validator";
import { LessonPlaybackController } from "../../ai/lesson-playback-controller";
import {
  getBinarySearchVisualLesson,
  getDijkstraVisualLesson,
} from "../../ai/backend/mock-lessons";
import { recordInteraction } from "../../ai/learner-model";
import type { LearnerSession } from "../../ai/learner-model";
import { UniversalConceptIntelligenceEngine } from "../../ai/universal-engine";
import { CognoraDiagnostics } from "../../ai/transformation-diagnostics";
import type { CognoraWorldModel } from "../../ai/intelligence/smart-zero-world-model";
import { TeacherBrainOrchestrator } from "../../ai/intelligence/teacher-brain-orchestrator";
import type { VoiceExplanationEngine } from "../../ai/voice/voice-explanation-engine";
import { CodeArtifactService } from "../../ai/code-generation/code-artifact-service";
import type { AuthoritativeSemanticModel } from "../../ai/authoritative-model";
import type { VisualLesson } from "../../ai/visual-dsl";

import type { TeachingRequestState } from "../SmartZeroConversation";

import type { TransformationLesson } from "./types";

export interface UseLessonLifecycleParams {
  excalidrawAPI: ExcalidrawImperativeAPI;
  getOwnerDoc: () => Document;
  getCanvasViewportConstraints: () => {
    viewportWidth: number;
    viewportHeight: number;
    topInset: number;
    bottomInset: number;
    leftInset: number;
    rightInset: number;
  };
  isContextualPanelOpen: boolean;
  setIsContextualPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsToolsPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isLessonPlaying: boolean;
  setIsLessonPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  playbackSpeed: number;
  setPlaybackSpeed: React.Dispatch<React.SetStateAction<number>>;
  transformationLesson: TransformationLesson | null;
  setTransformationLesson: React.Dispatch<
    React.SetStateAction<TransformationLesson | null>
  >;
  transformationLessonRef: React.MutableRefObject<TransformationLesson | null>;
  setAuthoritativeModel: React.Dispatch<
    React.SetStateAction<AuthoritativeSemanticModel | null>
  >;
  setInspectedActionExplanation: React.Dispatch<
    React.SetStateAction<{ title: string; content: string } | null>
  >;
  setManualOverlayOffset: React.Dispatch<
    React.SetStateAction<{ x: number; y: number } | null>
  >;
  setSelectedPracticeOption: React.Dispatch<React.SetStateAction<number | null>>;
  setPracticeFeedback: React.Dispatch<
    React.SetStateAction<{ isCorrect?: boolean; message?: string } | null>
  >;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setErrorCode: React.Dispatch<React.SetStateAction<string | null>>;
  setRequestState: React.Dispatch<React.SetStateAction<TeachingRequestState>>;
  setGenerationProgress: React.Dispatch<
    React.SetStateAction<GenerationProgressEvent | null>
  >;
  resumableSession: GenerationSessionState | null;
  setResumableSession: React.Dispatch<
    React.SetStateAction<GenerationSessionState | null>
  >;
  isTeachingRequestActive: boolean;
  isApplyingVisualsRef: React.MutableRefObject<boolean>;
  isSyncingCanvasRef: React.MutableRefObject<boolean>;
  hasAttemptedSessionRestoreRef: React.MutableRefObject<boolean>;
  hasCheckedResumableSessionRef: React.MutableRefObject<boolean>;
  activeRequestLockRef: React.MutableRefObject<string | null>;
  currentRequestIdRef: React.MutableRefObject<string | null>;
  currentAbortControllerRef: React.MutableRefObject<AbortController | null>;
  progressiveOrchestratorRef: React.MutableRefObject<ProgressiveGenerationOrchestrator | null>;
  lastViewportRef: React.MutableRefObject<{
    width: number;
    height: number;
    panelOpen: boolean;
  } | null>;
  lastKnownGoodElementsRef: React.MutableRefObject<readonly any[]>;
  previousCanvasElementsRef: React.MutableRefObject<readonly any[]>;
  previousSnapshotRef: React.MutableRefObject<
    Map<string, SemanticElementSnapshot>
  >;
  previousOverlayPositionRef: React.MutableRefObject<{
    x: number;
    y: number;
  } | null>;
  playbackControllerRef: React.MutableRefObject<LessonPlaybackController | null>;
  worldModelRef: React.MutableRefObject<CognoraWorldModel>;
  orchestratorRef: React.MutableRefObject<TeacherBrainOrchestrator>;
  voiceEngineRef: React.MutableRefObject<VoiceExplanationEngine>;
  isVoiceEnabledRef: React.MutableRefObject<boolean>;
  learnerSessionRef: React.MutableRefObject<LearnerSession>;
  handleAutoAlignRef: React.MutableRefObject<() => void>;
}

export function useLessonLifecycle({
  excalidrawAPI,
  getOwnerDoc,
  getCanvasViewportConstraints,
  isContextualPanelOpen,
  setIsContextualPanelOpen,
  setIsToolsPaletteOpen,
  isLessonPlaying: _isLessonPlaying,
  setIsLessonPlaying,
  playbackSpeed,
  setPlaybackSpeed,
  transformationLesson,
  setTransformationLesson,
  transformationLessonRef,
  setAuthoritativeModel,
  setInspectedActionExplanation,
  setManualOverlayOffset,
  setSelectedPracticeOption,
  setPracticeFeedback,
  setErrorMessage,
  setErrorCode,
  setRequestState,
  setGenerationProgress,
  resumableSession,
  setResumableSession,
  isTeachingRequestActive,
  isApplyingVisualsRef,
  isSyncingCanvasRef,
  hasAttemptedSessionRestoreRef,
  hasCheckedResumableSessionRef,
  activeRequestLockRef,
  currentRequestIdRef,
  currentAbortControllerRef,
  progressiveOrchestratorRef,
  lastViewportRef,
  lastKnownGoodElementsRef,
  previousCanvasElementsRef,
  previousSnapshotRef,
  previousOverlayPositionRef,
  playbackControllerRef,
  worldModelRef,
  orchestratorRef,
  voiceEngineRef,
  isVoiceEnabledRef,
  learnerSessionRef,
  handleAutoAlignRef,
}: UseLessonLifecycleParams) {
const stopLessonPlayback = () => {
  playbackControllerRef.current?.pause();
  setIsLessonPlaying(false);
};

const startTransformationLesson = (
  lesson: VisualLesson,
  options: { messageId: string; topic?: string; prompt?: string },
  initialIndex = 0,
  restoredOverrides?: ManualCanvasOverrides,
) => {
  isApplyingVisualsRef.current = true;
  try {
    // 1. Stage & validate the new lesson BEFORE touching the existing canvas or playback controller
    const activeViewport = getCanvasViewportConstraints();
    lastViewportRef.current = {
      width: activeViewport.viewportWidth,
      height: activeViewport.viewportHeight,
      panelOpen: isContextualPanelOpen,
    };
    const processed = UniversalConceptIntelligenceEngine.processQuestion(
      options.prompt || options.topic || lesson.title,
      lesson as any,
      { viewport: activeViewport },
    );

    const model = processed.authoritativeModel;

    // 2. Validate and use the pruned/repaired timeline (never play unvalidated timeline)
    const validation = validateTransformationTimeline(processed.timeline, {
      prompt: options.prompt || options.topic || lesson.title,
      concept: lesson.concept,
    });
    const timeline = validation.timeline;

    console.log(
      `[COGNORA][LESSON] lessonId=${timeline.lessonId} concept=${timeline.topic} valid=${validation.valid} states=${timeline.states.length} repaired=${validation.repaired} goalSatisfied=${model.goalSatisfaction.satisfied}`,
    );

    const hasAnyEntities = timeline.states?.some(
      (s) => s.graph && s.graph.entities.size > 0,
    );
    if (
      !validation.valid ||
      !timeline.states ||
      timeline.states.length === 0 ||
      (!hasAnyEntities &&
        (!lesson.transformations || lesson.transformations.length === 0))
    ) {
      throw new Error(
        validation.errors.length > 0
          ? validation.errors.join("; ")
          : "Lesson validation failed: Scene contains zero semantic entities across all states.",
      );
    }

    if (validation.warnings.length > 0) {
      console.warn(
        `[COGNORA][LESSON][VALIDATION] Notices: ${validation.warnings.join(
          "; ",
        )}`,
      );
    }

    const safeInitialIndex = Math.max(
      0,
      Math.min(initialIndex, Math.max(0, timeline.states.length - 1)),
    );
    if (restoredOverrides) {
      applyManualOverridesToTimelineAndModel(
        timeline,
        model,
        restoredOverrides,
        safeInitialIndex,
      );
    }

    setAuthoritativeModel(model);

    // 2b. Validation succeeded — now safely tear down previous playback controller & world state
    const currentCanvas = excalidrawAPI.getSceneElements();
    if (currentCanvas && currentCanvas.length > 0) {
      lastKnownGoodElementsRef.current = currentCanvas;
    }
    if (playbackControllerRef.current) {
      playbackControllerRef.current.destroy();
      playbackControllerRef.current = null;
    }
    worldModelRef.current.reset();
    CodeArtifactService.clearCache();
    setInspectedActionExplanation(null);
    setManualOverlayOffset(null);
    previousOverlayPositionRef.current = null;
    setIsLessonPlaying(false);

    // 3. Create single authoritative LessonPlaybackController
    const controller = new LessonPlaybackController(
      excalidrawAPI,
      timeline,
      safeInitialIndex,
      voiceEngineRef.current,
      getCanvasViewportConstraints(),
    );
    controller.setVoiceEnabled(isVoiceEnabledRef.current);
    playbackControllerRef.current = controller;
    (window as any).__cognoraPlaybackController = controller;
    (window as any).__cognoraVoiceDiagnostics = () =>
      voiceEngineRef.current.getDiagnostics();
    (window as any).__cognoraWorldModel = worldModelRef.current;
    (window as any).__cognoraAuthoritativeWorld = () =>
      worldModelRef.current.getAuthoritativeWorld();
    // Clear any cached code artifacts to guarantee strict lesson isolation
    CodeArtifactService.clearCache();

    worldModelRef.current.setLesson(
      processed.visualLesson || lesson,
      timeline,
      {
        generationId: options.messageId,
        worldVersion: 1,
        branchId: "MAIN",
      },
    );
    orchestratorRef.current = new TeacherBrainOrchestrator(
      worldModelRef.current,
    );

    // Pre-synthesize and cache speech asynchronously in background immediately upon lesson load (non-blocking)
    voiceEngineRef.current.prepareLessonAudio(timeline).catch((err) => {
      console.warn(
        "[COGNORA][VOICE] Non-blocking prepareLessonAudio notice:",
        err,
      );
    });

    // 4. Render initial scene state immediately
    controller.renderInitial(true);

    // Verify canvas elements were rendered (Minimum Validity Invariant)
    // If State 0 is genuinely an empty baseline (e.g. empty heap before insert 1), allow 0 rendered elements
    const isInitialEmptyBaseline =
      timeline.states[0]?.graph.entities.size === 0 &&
      timeline.states.length > 1;

    let renderedElements = excalidrawAPI.getSceneElements();
    if (
      !isInitialEmptyBaseline &&
      (!renderedElements || renderedElements.length === 0)
    ) {
      // Fallback: apply initialScene directly if controller render was deferred
      if (lesson.initialScene && lesson.initialScene.length > 0) {
        applyVisualActions(excalidrawAPI, lesson.initialScene, {
          replacePreviousAI: true,
          focusViewport: true,
        });
        renderedElements = excalidrawAPI.getSceneElements();
      }
    }
    if (
      !isInitialEmptyBaseline &&
      (!renderedElements || renderedElements.length === 0)
    ) {
      throw new Error(
        "Render invariant failed: Scene contains 0 rendered elements.",
      );
    }

    if (renderedElements && renderedElements.length > 0) {
      lastKnownGoodElementsRef.current = renderedElements;
      previousCanvasElementsRef.current = renderedElements;
    }

    // 5. Subscribe to state transitions
    controller.subscribe((state) => {
      worldModelRef.current.setCurrentMoment(state.currentIndex);
      worldModelRef.current.updatePlaybackState(state);
      const liveElements = excalidrawAPI.getSceneElements();
      previousSnapshotRef.current = createSemanticSnapshot(liveElements);
      previousCanvasElementsRef.current = liveElements;
      if (liveElements && liveElements.length > 0) {
        lastKnownGoodElementsRef.current = liveElements;
      }
      persistActiveLessonSession(getOwnerDoc().defaultView, {
        lesson: processed.visualLesson || lesson,
        currentIndex: state.currentIndex,
        elements: liveElements,
        overrides: timeline.manualOverrides,
      });
      setIsLessonPlaying(state.status === "PLAYING");
      setPlaybackSpeed(state.speed);
      setTransformationLesson((prev) => {
        if (!prev || prev.lessonId !== timeline.lessonId) {
          return {
            messageId: options.messageId,
            lessonId: timeline.lessonId,
            topic: options.topic,
            lesson: processed.visualLesson || lesson,
            timeline,
            currentTransformationIndex: state.currentIndex,
            playbackSpeed: state.speed,
          };
        }
        if (
          prev.currentTransformationIndex === state.currentIndex &&
          prev.playbackSpeed === state.speed &&
          prev.timeline === timeline
        ) {
          return prev;
        }
        return {
          ...prev,
          timeline,
          currentTransformationIndex: state.currentIndex,
          playbackSpeed: state.speed,
        };
      });
    });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    CognoraDiagnostics.error(
      "RENDER",
      `Failed to start transformation lesson: ${errMsg}`,
      undefined,
      err,
    );
    // Fallback: restore last-known-good canvas elements if current canvas was emptied or broken
    const current = excalidrawAPI.getSceneElements();
    if (
      (!current || current.length === 0) &&
      lastKnownGoodElementsRef.current.length > 0
    ) {
      excalidrawAPI.updateScene({
        elements: lastKnownGoodElementsRef.current as any,
      });
    }
    setErrorMessage(
      `Visual lesson could not be safely initialized (${errMsg}). Previous scene retained.`,
    );
    setErrorCode("RENDER_ERROR");
  } finally {
    isApplyingVisualsRef.current = false;
  }
};

useEffect(() => {
  if (typeof window !== "undefined") {
    (window as any).__excalidrawAPI = excalidrawAPI;
    (window as any).__cognoraStartSampleLesson = (type = "binarySearch") => {
      const lesson =
        type === "dijkstra"
          ? getDijkstraVisualLesson()
          : getBinarySearchVisualLesson();
      startTransformationLesson(lesson, {
        messageId: `sample-${Date.now()}`,
        topic: lesson.concept || lesson.title,
        prompt: lesson.title,
      });
    };
    (window as any).__cognoraStartLessonDirectly = (lesson: any) => {
      startTransformationLesson(lesson, {
        messageId: `direct-${Date.now()}`,
        topic: lesson.concept || lesson.title,
        prompt: lesson.title,
      });
    };
    (window as any).__cognoraToggleInspector = () => {
      setIsContextualPanelOpen((prev) => !prev);
    };
    (window as any).__cognoraAutoAlign = () => {
      handleAutoAlignRef.current();
    };
    (window as any).__cognoraToggleTools = () => {
      setIsToolsPaletteOpen((prev) => !prev);
    };
    (window as any).__cognoraPlaybackNext = () => {
      playbackControllerRef.current?.next(true);
    };
    (window as any).__cognoraPlaybackPrev = () => {
      playbackControllerRef.current?.prev(true);
    };
  }
}, [excalidrawAPI]);

// Automatic Session Re-hydration on mount/reload
useEffect(() => {
  if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
  if (hasAttemptedSessionRestoreRef.current) return;
  hasAttemptedSessionRestoreRef.current = true;

  // Never overwrite an active lesson or in-flight request
  if (
    transformationLessonRef.current !== null ||
    activeRequestLockRef.current !== null ||
    currentRequestIdRef.current !== null
  ) {
    return;
  }

  const win = getOwnerDoc().defaultView;
  const restored = loadSavedLessonSession(win);
  if (!restored || !restored.valid) {
    return;
  }

  if (restored.lesson) {
    startTransformationLesson(
      restored.lesson,
      {
        messageId: `restored-${Date.now()}`,
        topic: restored.lesson.concept || restored.lesson.title,
        prompt: restored.lesson.title,
      },
      restored.currentIndex,
      restored.manualOverrides,
    );
    setIsContextualPanelOpen(true);
    return;
  }

  if (restored.elements && restored.elements.length > 0) {
    const currentElements = excalidrawAPI.getSceneElements();
    if (!currentElements || currentElements.length === 0) {
      isSyncingCanvasRef.current = true;
      try {
        excalidrawAPI.updateScene({
          elements: restored.elements as any,
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        previousCanvasElementsRef.current = restored.elements;
        previousSnapshotRef.current = createSemanticSnapshot(restored.elements);
        lastKnownGoodElementsRef.current = restored.elements;
      } finally {
        isSyncingCanvasRef.current = false;
      }
    }
  }
}, [excalidrawAPI, getOwnerDoc]);

// Check for interrupted progressive generation session without auto-dispatching requests
useEffect(() => {
  if (hasCheckedResumableSessionRef.current) return;
  hasCheckedResumableSessionRef.current = true;
  const win = getOwnerDoc().defaultView;
  const loaded = loadGenerationSession(win);
  if (loaded?.valid && loaded.session && isSessionResumable(loaded.session)) {
    setResumableSession(loaded.session);
  }
}, [getOwnerDoc]);

const handleCancelGeneration = useCallback(() => {
  progressiveOrchestratorRef.current?.cancel();
  if (currentAbortControllerRef.current) {
    currentAbortControllerRef.current.abort();
    currentAbortControllerRef.current = null;
  }
  activeRequestLockRef.current = null;
  setRequestState("idle");
}, []);

const handleDiscardResumableSession = useCallback(() => {
  clearGenerationSession(getOwnerDoc().defaultView);
  setResumableSession(null);
}, [getOwnerDoc]);

const runProgressiveResume = useCallback(
  async (sessionToResume: GenerationSessionState, failedUnitId?: string) => {
    if (activeRequestLockRef.current !== null || isTeachingRequestActive) {
      return;
    }
    const reqId = `resume-${Date.now()}`;
    activeRequestLockRef.current = reqId;
    currentRequestIdRef.current = reqId;
    setRequestState("thinking");
    setErrorMessage(null);
    setErrorCode(null);

    const abortController = new AbortController();
    currentAbortControllerRef.current = abortController;
    const win = getOwnerDoc().defaultView;
    const orchestrator = new ProgressiveGenerationOrchestrator(
      createClientProgressiveExecutor({ signal: abortController.signal }),
      { storageWindow: win },
    );
    progressiveOrchestratorRef.current = orchestrator;

    try {
      const result = failedUnitId
        ? await orchestrator.retryFailedUnit(sessionToResume, failedUnitId, {
            signal: abortController.signal,
            onProgress: (ev) => setGenerationProgress(ev),
          })
        : await orchestrator.resume(sessionToResume, undefined, {
            signal: abortController.signal,
            onProgress: (ev) => setGenerationProgress(ev),
          });

      if (result.cancelled) {
        if (isSessionResumable(result.session)) {
          setResumableSession(result.session);
        }
        setRequestState("idle");
        activeRequestLockRef.current = null;
        return;
      }

      if (!result.success || !result.response) {
        if (isSessionResumable(result.session)) {
          setResumableSession(result.session);
        }
        setErrorMessage(result.error?.message || "Failed to resume generation.");
        setErrorCode(
          result.error?.category === "PROVIDER_TIMEOUT" ? "TIMEOUT" : "NETWORK_ERROR",
        );
        setRequestState("error");
        activeRequestLockRef.current = null;
        return;
      }

      setResumableSession(null);
      setGenerationProgress(null);
      const lesson = result.response.visualLesson as VisualLesson | undefined;
      if (lesson) {
        startTransformationLesson(lesson, {
          messageId: `resumed-${Date.now()}`,
          topic: result.response.topic,
          prompt: sessionToResume.originalPrompt,
        });
      }
      setRequestState("idle");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setRequestState("error");
    } finally {
      if (activeRequestLockRef.current === reqId) {
        activeRequestLockRef.current = null;
      }
    }
  },
  [getOwnerDoc, isTeachingRequestActive],
);

const handleResumeGeneration = useCallback(() => {
  if (resumableSession) {
    runProgressiveResume(resumableSession);
  }
}, [resumableSession, runProgressiveResume]);

const handleRetryFailedUnit = useCallback(
  (unitId: string) => {
    if (resumableSession) {
      runProgressiveResume(resumableSession, unitId);
    }
  },
  [resumableSession, runProgressiveResume],
);

const handleNextTransformation = () => {
  setSelectedPracticeOption(null);
  setPracticeFeedback(null);
  setInspectedActionExplanation(null);
  if (learnerSessionRef.current) {
    recordInteraction(learnerSessionRef.current, {
      action: "next",
      stepIndex: (transformationLesson?.currentTransformationIndex ?? 0) + 1,
    });
  }
  playbackControllerRef.current?.next(true);
};

const handlePreviousTransformation = () => {
  setSelectedPracticeOption(null);
  setPracticeFeedback(null);
  setInspectedActionExplanation(null);
  if (learnerSessionRef.current) {
    recordInteraction(learnerSessionRef.current, {
      action: "prev",
      stepIndex: Math.max(
        0,
        (transformationLesson?.currentTransformationIndex ?? 0) - 1,
      ),
    });
  }
  playbackControllerRef.current?.prev(true);
};

const handleJumpTransformation = (targetIndex: number) => {
  setSelectedPracticeOption(null);
  setPracticeFeedback(null);
  setInspectedActionExplanation(null);
  if (learnerSessionRef.current) {
    recordInteraction(learnerSessionRef.current, {
      action: "seek",
      stepIndex: targetIndex,
    });
  }
  playbackControllerRef.current?.seek(targetIndex, true);
};

const playTransformationLesson = () => {
  playbackControllerRef.current?.play();
};

const handleCycleSpeed = () => {
  if (playbackControllerRef.current) {
    playbackControllerRef.current.cycleSpeed();
  } else {
    const nextSpeed =
      playbackSpeed === 1
        ? 1.5
        : playbackSpeed === 1.5
        ? 2
        : playbackSpeed === 2
        ? 0.5
        : 1;
    setPlaybackSpeed(nextSpeed);
  }
};

  return {
    stopLessonPlayback,
    startTransformationLesson,
    handleCancelGeneration,
    handleDiscardResumableSession,
    handleResumeGeneration,
    handleRetryFailedUnit,
    handleNextTransformation,
    handlePreviousTransformation,
    handleJumpTransformation,
    playTransformationLesson,
    handleCycleSpeed,
  };
}
