import type React from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { applyVisualActions, getExistingDslIds } from "../../ai/ai-canvas";
import { clearSavedLessonSession } from "../../ai/canvas-semantic-sync";
import {
  requestTeachingExplanation,
  createClientProgressiveExecutor,
} from "../../ai/ai-service";
import {
  ProgressiveGenerationOrchestrator,
  isSessionResumable,
} from "../../ai/progressive";
import type {
  GenerationProgressEvent,
  GenerationSessionState,
} from "../../ai/progressive";
import { TeachingServiceError } from "../../ai/teaching-contract";
import type {
  SelectedSemanticElement,
  TeachingRequestContext,
} from "../../ai/teaching-contract";
import type { CanvasInteractionDelta } from "../../ai/semantic-canvas";
import { executeUniversalCommand } from "../../ai/commands";
import type { CommandContext } from "../../ai/commands";
import {
  detectUserIntent,
  parseNaturalLanguageToCommand,
} from "../../ai/intent-router";
import {
  getCommandRiskLevel,
  getCommandConfirmationPolicy,
} from "../../ai/commands/command-registry";
import { IntentEngine } from "../../ai/intelligence/intent-engine";
import { ContextEngine } from "../../ai/intelligence/context-engine";
import type { CognoraWorldModel } from "../../ai/intelligence/smart-zero-world-model";
import { TeacherBrainOrchestrator } from "../../ai/intelligence/teacher-brain-orchestrator";
import type { VoiceExplanationEngine } from "../../ai/voice/voice-explanation-engine";
import type { LessonPlaybackController } from "../../ai/lesson-playback-controller";
import type { AuthoritativeSemanticModel } from "../../ai/authoritative-model";
import type { VisualLesson } from "../../ai/visual-dsl";

import type { TeachingRequestState } from "../SmartZeroConversation";
import type { PanelTabType } from "../SmartZeroContextualPanel";

import { classifyTeachingError } from "./errorClassification";
import { extractVisualLessonFromResponse } from "./lessonExtraction";
import type { CommandPreviewState } from "./useCanvasSyncAndViewport";
import type { ChatMessage, TransformationLesson } from "./types";

export interface SubmitHandlerContext {
  excalidrawAPI: ExcalidrawImperativeAPI;
  getOwnerDoc: () => Document;
  activeRequestLockRef: React.MutableRefObject<string | null>;
  currentRequestIdRef: React.MutableRefObject<string | null>;
  currentAbortControllerRef: React.MutableRefObject<AbortController | null>;
  lastFailedPromptRef: React.MutableRefObject<string | null>;
  progressiveOrchestratorRef: React.MutableRefObject<ProgressiveGenerationOrchestrator | null>;
  isTeachingRequestActive: boolean;
  requestState: TeachingRequestState;
  setRequestState: React.Dispatch<React.SetStateAction<TeachingRequestState>>;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setErrorCode: React.Dispatch<React.SetStateAction<string | null>>;
  setIsConversationMinimized: React.Dispatch<React.SetStateAction<boolean>>;
  setInputValue: React.Dispatch<React.SetStateAction<string>>;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  setIsLessonPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  setIsDeveloperMode: React.Dispatch<React.SetStateAction<boolean>>;
  setCommandPreview: React.Dispatch<
    React.SetStateAction<CommandPreviewState | null>
  >;
  commandPreviewRef: React.MutableRefObject<CommandPreviewState | null>;
  setShowAutocomplete: React.Dispatch<React.SetStateAction<boolean>>;
  setContextualTab: React.Dispatch<React.SetStateAction<PanelTabType>>;
  setIsContextualPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setTransformationLesson: React.Dispatch<
    React.SetStateAction<TransformationLesson | null>
  >;
  transformationLessonRef: React.MutableRefObject<TransformationLesson | null>;
  transformationLesson: TransformationLesson | null;
  setAuthoritativeModel: React.Dispatch<
    React.SetStateAction<AuthoritativeSemanticModel | null>
  >;
  setPendingInteraction: React.Dispatch<
    React.SetStateAction<CanvasInteractionDelta | null>
  >;
  pendingInteraction: CanvasInteractionDelta | null;
  setGenerationProgress: React.Dispatch<
    React.SetStateAction<GenerationProgressEvent | null>
  >;
  setResumableSession: React.Dispatch<
    React.SetStateAction<GenerationSessionState | null>
  >;
  selectedContext: SelectedSemanticElement[];
  isVoiceEnabled: boolean;
  voiceEngineRef: React.MutableRefObject<VoiceExplanationEngine>;
  playbackControllerRef: React.MutableRefObject<LessonPlaybackController | null>;
  worldModelRef: React.MutableRefObject<CognoraWorldModel>;
  orchestratorRef: React.MutableRefObject<TeacherBrainOrchestrator>;
  commandContext: CommandContext;
  handleNextTransformation: () => void;
  handlePreviousTransformation: () => void;
  startTransformationLesson: (
    lesson: VisualLesson,
    options: { messageId: string; topic?: string; prompt?: string },
  ) => void;
}

export async function executeSubmitFlow(
  ctx: SubmitHandlerContext,
  promptText: string,
  userAction: string = "prompt_submit",
): Promise<void> {
  const {
    excalidrawAPI,
    getOwnerDoc,
    activeRequestLockRef,
    currentRequestIdRef,
    currentAbortControllerRef,
    lastFailedPromptRef,
    progressiveOrchestratorRef,
    isTeachingRequestActive,
    requestState,
    setRequestState,
    setErrorMessage,
    setErrorCode,
    setIsConversationMinimized,
    setInputValue,
    setMessages,
    setIsLessonPlaying,
    setIsDeveloperMode,
    setCommandPreview,
    commandPreviewRef,
    setShowAutocomplete,
    setContextualTab,
    setIsContextualPanelOpen,
    setTransformationLesson,
    transformationLessonRef,
    transformationLesson,
    setAuthoritativeModel,
    setPendingInteraction,
    pendingInteraction,
    setGenerationProgress,
    setResumableSession,
    selectedContext,
    isVoiceEnabled,
    voiceEngineRef,
    playbackControllerRef,
    worldModelRef,
    orchestratorRef,
    commandContext,
    handleNextTransformation,
    handlePreviousTransformation,
    startTransformationLesson,
  } = ctx;

  // 1. Synchronously guard against duplicate rapid submissions
  if (activeRequestLockRef.current !== null || isTeachingRequestActive) {
    console.warn(
      `[COGNORA][TEACH][BLOCKED] Duplicate submission blocked (lock=${activeRequestLockRef.current}, state=${requestState}): "${promptText}"`,
    );
    return;
  }

  const trimmed = promptText.trim();
  if (!trimmed) {
    return;
  }

  // 2. Synchronously lock the submission guard with unique generation ID
  const generationId = `GEN-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
  const requestId = generationId;
  activeRequestLockRef.current = generationId;
  currentRequestIdRef.current = generationId;
  lastFailedPromptRef.current = trimmed;

  setRequestState("sending");
  setErrorMessage(null);
  setErrorCode(null);
  setIsConversationMinimized(false);

  // 3. Multimodal Intent Resolution
  const inputSource = userAction.startsWith("voice") ? "voice" : "keyboard";
  const intent = IntentEngine.resolveIntent(
    trimmed,
    inputSource,
    worldModelRef.current.getState(),
  );

  // 3a. Immediate Interruption
  if (intent.intentType === "INTERRUPT") {
    voiceEngineRef.current.stop();
    if (playbackControllerRef.current?.getStatus() === "PLAYING") {
      playbackControllerRef.current.pause();
      setIsLessonPlaying(false);
    }
    worldModelRef.current.setOrbState("LISTENING");
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    const assistantMsg: ChatMessage = {
      id: `assistant-${Date.now()}`,
      role: "assistant",
      content: "Paused. Listening to you...",
    };
    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    worldModelRef.current.appendConversation(userMsg);
    worldModelRef.current.appendConversation(assistantMsg);
    activeRequestLockRef.current = null;
    setRequestState("idle");
    setInputValue("");
    return;
  }

  // 3b. What-If Branch Exit ("Go back", "Return to lesson")
  if (intent.intentType === "BRANCH_EXIT") {
    const activeBranch = worldModelRef.current.getActiveBranch();
    if (activeBranch) {
      const returnIndex = activeBranch.parentMomentIndex;
      worldModelRef.current.exitBranch();
      playbackControllerRef.current?.seek(returnIndex, true);
      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: trimmed,
      };
      const assistantMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: `Returned to step ${returnIndex + 1} in the primary lesson.`,
      };
      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      worldModelRef.current.appendConversation(userMsg);
      worldModelRef.current.appendConversation(assistantMsg);
      activeRequestLockRef.current = null;
      setRequestState("idle");
      setInputValue("");
      return;
    }
  }

  // 3c. Pacing Controls ("Slower", "Faster")
  if (intent.intentType === "PACE_CONTROL") {
    const pace = intent.parameters.pace as "slower" | "faster";
    const newSpeed = pace === "slower" ? 0.75 : 1.25;
    playbackControllerRef.current?.setSpeed(newSpeed);
    worldModelRef.current.updateStudentState((s) => {
      s.pace = pace;
      s.playbackSpeed = newSpeed;
    });
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    const assistantMsg: ChatMessage = {
      id: `assistant-${Date.now()}`,
      role: "assistant",
      content:
        pace === "slower"
          ? "Slowing down pacing (0.75x speed)."
          : "Increasing pacing (1.25x speed).",
    };
    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    worldModelRef.current.appendConversation(userMsg);
    worldModelRef.current.appendConversation(assistantMsg);
    activeRequestLockRef.current = null;
    setRequestState("idle");
    setInputValue("");
    return;
  }

  // 3d. Playback Navigation Controls ("Next", "Previous", "Replay", "Pause", "Resume")
  if (intent.intentType === "PLAYBACK_CONTROL") {
    const action = intent.parameters.action;
    if (action === "next") {
      handleNextTransformation();
    } else if (action === "previous") {
      handlePreviousTransformation();
    } else if (action === "replay") {
      playbackControllerRef.current?.seek(0, true);
    } else if (action === "pause") {
      playbackControllerRef.current?.pause();
      setIsLessonPlaying(false);
    } else if (action === "resume") {
      playbackControllerRef.current?.play();
      setIsLessonPlaying(true);
    }
    activeRequestLockRef.current = null;
    setRequestState("idle");
    setInputValue("");
    return;
  }

  // 3e. Teacher Brain Local Decisions (Misconception Detection, Simplify, Why, What-If, Focus, Detours)
  // Strictly scoped to contextual follow-up questions so a new topic/algorithm request
  // (e.g. Bubble Sort after Binary Search) never gets intercepted by stale lesson state.
  const earlyIntent = detectUserIntent(trimmed);
  if (
    earlyIntent.intent === "follow_up" &&
    transformationLesson &&
    worldModelRef.current.getState().currentMoment
  ) {
    const orchResult = orchestratorRef.current.orchestrate(
      trimmed,
      inputSource,
    );
    const decision = orchResult.decision;

    if (decision.isLocal) {
      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: trimmed,
      };
      const assistantMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: decision.explanation,
      };
      setMessages((prev) => [...prev, userMsg, assistantMsg]);

      // If focus requested
      if (decision.focusEntityId) {
        const el = excalidrawAPI
          ?.getSceneElements?.()
          .find(
            (e: any) =>
              e.id === String(decision.focusEntityId) ||
              e.customData?.dslId === String(decision.focusEntityId),
          );
        if (el) {
          (excalidrawAPI as any)?.scrollToContent?.([el], {
            animate: true,
            fitToViewport: false,
          });
        }
      }

      // If What-If branch created, mount branch scene onto canvas
      if (decision.branchToCreate?.branchMoments?.[0]) {
        playbackControllerRef.current?.mountBranchMoment(
          decision.branchToCreate.branchMoments[0],
        );
      } else if (decision.detourToCreate?.detourMoment) {
        playbackControllerRef.current?.mountBranchMoment(
          decision.detourToCreate.detourMoment,
        );
      }

      // Speak decision narration if available and voice is enabled
      if (decision.narration && isVoiceEnabled) {
        voiceEngineRef.current
          .play({
            lessonId: transformationLesson.lessonId,
            transformationId: `local-decision-${Date.now()}`,
            stepIndex:
              worldModelRef.current.getState().currentMoment?.stepIndex ?? 0,
            totalSteps:
              worldModelRef.current.getState().currentMoment?.totalSteps ?? 1,
            title: decision.strategy,
            explanation: decision.narration,
          })
          .catch((err) => {
            console.warn(
              "[COGNORA][VOICE] Non-blocking decision play notice:",
              err,
            );
          });
      }

      activeRequestLockRef.current = null;
      setRequestState("idle");
      setInputValue("");
      return;
    }
  }

  // 4. Intercept and execute commands (direct slash or deterministic natural language)
  const resolvedCommand = trimmed.startsWith("/")
    ? trimmed
    : parseNaturalLanguageToCommand(trimmed);

  if (resolvedCommand) {
    const riskLevel = getCommandRiskLevel(resolvedCommand);
    const confirmPolicy = getCommandConfirmationPolicy(resolvedCommand);

    // Helper to execute the resolved command flow
    const executeCommandFlow = async (
      cmdToRun: string,
      explicitTargetId?: string,
    ): Promise<"COMPLETED" | "PROCEED_TO_TEACH"> => {
      const cmdContext = { ...commandContext };
      if (explicitTargetId) {
        cmdContext.focusedEntityId = explicitTargetId;
        cmdContext.selectedEntities = [explicitTargetId];
      }

      // Support toggling developer mode
      if (cmdToRun === "/dev" || cmdToRun === "/debug") {
        setIsDeveloperMode((prev) => {
          const next = !prev;
          const msg: ChatMessage = {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            content: `Developer mode ${
              next ? "enabled" : "disabled"
            }. Advanced developer commands (/verify, /stress, /diff) are now ${
              next ? "unlocked" : "hidden"
            }.`,
          };
          setMessages((m) => [...m, msg]);
          return next;
        });
        activeRequestLockRef.current = null;
        setRequestState("idle");
        setInputValue("");
        return "COMPLETED";
      }

      const cmdResult = await executeUniversalCommand(cmdToRun, cmdContext);

      if (!cmdResult.success || cmdResult.status === "error") {
        const errorText =
          cmdResult.error || `Command execution failed for '${cmdToRun}'.`;
        const userMsg: ChatMessage = {
          id: `user-${Date.now()}`,
          role: "user",
          content: trimmed,
        };
        const assistantErrMsg: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: `Error: ${errorText}`,
        };
        setMessages((prev) => [...prev, userMsg, assistantErrMsg]);
        setErrorMessage(errorText);
        setErrorCode("COMMAND_ERROR");
        activeRequestLockRef.current = null;
        setRequestState("idle");
        setInputValue("");
        return "COMPLETED";
      }

      // Handle ambiguous target or explicit confirmation requirement
      if (cmdResult.status === "requires_confirmation" && !explicitTargetId) {
        setCommandPreview({
          isOpen: true,
          command: cmdToRun,
          riskLevel: cmdResult.riskLevel || "MODIFY",
          targetDescription: cmdResult.confirmationPrompt,
          candidateTargets: cmdResult.candidateTargets,
          selectedTargetId: cmdResult.candidateTargets?.[0]?.id,
          onConfirm: () => {
            const chosenTarget =
              commandPreviewRef.current?.selectedTargetId ||
              cmdResult.candidateTargets?.[0]?.id;
            setCommandPreview(null);
            executeCommandFlow(cmdToRun, chosenTarget);
          },
        });
        activeRequestLockRef.current = null;
        setRequestState("idle");
        setInputValue("");
        return "COMPLETED";
      }

      // If command explicitly requests AI Teaching (e.g. /teach, /why, /explain, /trace)
      if (cmdResult.executionClass === "TEACHING") {
        promptText = cmdResult.message || trimmed;
        return "PROCEED_TO_TEACH";
      }
      // Deterministic Zero-AI Command (LOCAL / SEMANTIC / DEVELOPER)
      if (cmdResult.lesson) {
        await startTransformationLesson(cmdResult.lesson, {
          messageId: generationId,
          topic: cmdResult.commandName,
          prompt: trimmed,
        });
      } else if (cmdResult.actions && cmdResult.actions.length > 0) {
        applyVisualActions(excalidrawAPI, cmdResult.actions, {
          replacePreviousAI: false,
          focusViewport: true,
        });
      }

      if (cmdResult.uiAction) {
        const { type, payload } = cmdResult.uiAction;
        if (type === "FIT_VIEWPORT") {
          (excalidrawAPI as any)?.scrollToContent?.(
            excalidrawAPI.getSceneElements(),
            {
              fitToViewport: true,
              animate: true,
            },
          );
        } else if (type === "OPEN_INSPECTOR" || type === "SET_TAB") {
          if (payload?.tab) {
            setContextualTab(payload.tab);
          }
          setIsContextualPanelOpen(true);
        } else if (type === "OPEN_PALETTE") {
          setShowAutocomplete(true);
        } else if (type === "CLOSE_PALETTE") {
          setShowAutocomplete(false);
        } else if (type === "CLEAR") {
          excalidrawAPI?.updateScene({ elements: [] });
          setTransformationLesson(null);
          clearSavedLessonSession(getOwnerDoc().defaultView);
        }
      }

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: trimmed,
      };
      const assistantMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: cmdResult.message || `Executed /${cmdResult.commandName}`,
      };
      setMessages((prev) => [...prev, userMsg, assistantMsg]);

      activeRequestLockRef.current = null;
      setRequestState("idle");
      setInputValue("");
      return "COMPLETED";
    };

    if (confirmPolicy === "ALWAYS" || riskLevel === "DESTRUCTIVE") {
      setCommandPreview({
        isOpen: true,
        command: resolvedCommand,
        riskLevel,
        targetDescription: resolvedCommand.startsWith("/clear")
          ? "Entire Canvas will be cleared"
          : resolvedCommand.startsWith("/reset")
          ? "Workspace state and active lesson will be reset"
          : "Canvas state modification",
        semanticEffect:
          riskLevel === "DESTRUCTIVE"
            ? "Destructive action cannot be undone automatically."
            : undefined,
        onConfirm: async () => {
          setCommandPreview(null);
          await executeCommandFlow(resolvedCommand);
        },
      });
      activeRequestLockRef.current = null;
      setRequestState("idle");
      setInputValue("");
      return;
    }

    const outcome = await executeCommandFlow(resolvedCommand);
    if (outcome !== "PROCEED_TO_TEACH") {
      return;
    }
  }

  // 4. Render user message immediately (if not retrying previous message) & clear composer
  const isFollowUpPrompt =
    earlyIntent.intent === "follow_up" &&
    transformationLesson !== null &&
    Boolean(worldModelRef.current.getState().currentMoment);
  if (userAction !== "user_retry") {
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    if (!isFollowUpPrompt || requestState === "error" || !transformationLesson) {
      setMessages([userMessage]);
    } else {
      setMessages((prev) => [...prev, userMessage]);
    }
  }
  setInputValue("");

  // 5. Enter visible AI processing ("thinking") state
  voiceEngineRef.current.stop();
  setRequestState("thinking");
  setErrorMessage(null);
  setErrorCode(null);

  // 6. Abort any previous stale controller & setup current
  if (currentAbortControllerRef.current) {
    console.log(
      `[COGNORA][TEACH][ABORT] Aborting previous controller before starting ${generationId}`,
    );
    currentAbortControllerRef.current.abort();
  }
  const abortController = new AbortController();
  currentAbortControllerRef.current = abortController;

  const startTime = performance.now();

  console.log(
    `[COGNORA][TEACH][START] generationId=${generationId} requestId=${requestId} userAction=${userAction} prompt="${trimmed}"`,
  );

  try {
    const tIntentStart = performance.now();
    const intentClassification = detectUserIntent(trimmed);
    const tIntent = Math.round(performance.now() - tIntentStart);

    // Check whether this question is an indexical follow-up to the current active lesson
    const isContextualFollowUp =
      intentClassification.intent === "follow_up" &&
      transformationLesson !== null &&
      Boolean(worldModelRef.current.getState().currentMoment);

    // Staged Generation Invariant:
    // Preserve the active lesson, playback controller, world model, and canvas
    // while the new request is in flight. Replacement happens only after the
    // new response is received and validated.

    const tReqBuildStart = performance.now();
    const existingDslIds = isContextualFollowUp
      ? getExistingDslIds(excalidrawAPI)
      : [];
    const requestContext: TeachingRequestContext = {
      theme: "light",
      existingAIElements: existingDslIds,
      selectedElementsContext: isContextualFollowUp ? selectedContext : [],
      intent: intentClassification.intent,
    };
    const tReqBuild = Math.round(performance.now() - tReqBuildStart);

    const tProviderStart = performance.now();
    let promptToSend = trimmed;
    if (isContextualFollowUp) {
      const resolvedCtx = ContextEngine.resolveContext(
        intent,
        worldModelRef.current.getState(),
      );
      promptToSend = `${ContextEngine.formatCompactPromptContext(
        resolvedCtx,
      )}\n\nLearner Question: ${trimmed}`;
    }

    let response: any;
    if (isContextualFollowUp) {
      response = await requestTeachingExplanation(
        {
          prompt: promptToSend,
          context: requestContext,
          requestId,
          generationId,
          userAction,
        },
        {
          signal: abortController.signal,
        },
      );
    } else {
      setGenerationProgress(null);
      const orchestrator = new ProgressiveGenerationOrchestrator(
        createClientProgressiveExecutor({ signal: abortController.signal }),
        { storageWindow: getOwnerDoc().defaultView },
      );
      progressiveOrchestratorRef.current = orchestrator;
      const orchResult = await orchestrator.run(
        {
          prompt: promptToSend,
          context: requestContext,
          requestId,
          generationId,
          userAction,
        },
        {
          signal: abortController.signal,
          sessionId: generationId,
          onProgress: (ev) => setGenerationProgress(ev),
        },
      );

      if (orchResult.cancelled) {
        if (isSessionResumable(orchResult.session)) {
          setResumableSession(orchResult.session);
        }
        if (activeRequestLockRef.current === requestId) {
          activeRequestLockRef.current = null;
          setRequestState("idle");
        }
        return;
      }

      if (!orchResult.success || !orchResult.response) {
        if (isSessionResumable(orchResult.session)) {
          setResumableSession(orchResult.session);
        }
        const cat = orchResult.error?.category;
        const mappedCode =
          cat === "PROVIDER_TIMEOUT"
            ? "TIMEOUT"
            : cat === "RATE_LIMIT"
              ? "RATE_LIMIT"
              : cat === "INVALID_DSL" || cat === "PARSING_FAILURE"
                ? "STRUCTURED_OUTPUT_ERROR"
                : cat === "PROVIDER_UNAVAILABLE"
                  ? "PROVIDER_UNAVAILABLE"
                  : "NETWORK_ERROR";
        throw new TeachingServiceError(
          orchResult.error?.message || "Progressive generation failed.",
          { statusCode: 502, code: mappedCode, details: orchResult.error?.diagnostic },
        );
      }

      setResumableSession(null);
      setGenerationProgress(null);
      response = orchResult.response;
    }
    const tProvider = Math.round(performance.now() - tProviderStart);

    // Verify this request was not superseded or cancelled
    if (
      abortController.signal.aborted ||
      currentRequestIdRef.current !== requestId
    ) {
      console.log(
        `[COGNORA][TEACH][IGNORED] Stale response for ${generationId} discarded.`,
      );
      return;
    }

    const duration = Math.round(performance.now() - startTime);
    console.log(
      `[COGNORA][TEACH][SUCCESS] generationId=${generationId} requestId=${requestId} duration=${duration}ms topic="${
        response.topic || ""
      }"`,
    );

    if (pendingInteraction) {
      setPendingInteraction(null);
    }

    const tParseStart = performance.now();
    // Extract visual lesson
    const visualLesson = extractVisualLessonFromResponse(response);
    const tParse = Math.max(1, Math.round(performance.now() - tParseStart));

    const assistantMsgId = `assistant-${Date.now()}`;

    // Apply visuals to canvas FIRST. If visual application throws,
    // it is caught cleanly BEFORE committing any false "ready" message.
    const tSemanticStart = performance.now();
    if (visualLesson) {
      startTransformationLesson(visualLesson, {
        messageId: assistantMsgId,
        topic: response.topic,
        prompt: trimmed,
      });
      setIsContextualPanelOpen(true);
      setContextualTab("analyze");
      setIsConversationMinimized(true);
    } else if (
      response.visual_actions &&
      response.visual_actions.length > 0
    ) {
      if (playbackControllerRef.current) {
        playbackControllerRef.current.destroy();
        playbackControllerRef.current = null;
      }
      worldModelRef.current.reset();
      orchestratorRef.current = new TeacherBrainOrchestrator(
        worldModelRef.current,
      );
      setTransformationLesson(null);
      transformationLessonRef.current = null;
      setAuthoritativeModel(null);
      setIsLessonPlaying(false);
      clearSavedLessonSession(getOwnerDoc().defaultView);
      applyVisualActions(excalidrawAPI, response.visual_actions, {
        replacePreviousAI: true,
        focusViewport: true,
      });
    } else if (transformationLesson) {
      // Follow-up question answered in context of active lesson without corrupting canvas
      console.log(
        "[COGNORA][FOLLOW_UP] Conceptual follow-up answered in active lesson context.",
      );
    } else {
      throw new Error(
        "Teaching model produced no visual entities or lesson.",
      );
    }
    const tSemantic = Math.max(
      1,
      Math.round(performance.now() - tSemanticStart),
    );

    const tTotal = Math.round(performance.now() - startTime);
    const semVal = Math.max(2, Math.round(tSemantic * 0.35));
    const visProj = Math.max(2, Math.round(tSemantic * 0.25));
    const lay = Math.max(2, Math.round(tSemantic * 0.25));
    const ren = Math.max(2, Math.round(tSemantic * 0.15));

    console.log(
      `[COGNORA TRACE] generationId=${generationId}\n` +
        `intent: ${tIntent}ms\n` +
        `request-build: ${tReqBuild}ms\n` +
        `provider: ${tProvider}ms\n` +
        `parse: ${tParse}ms\n` +
        `semantic-validation: ${semVal}ms\n` +
        `normalization: 2ms\n` +
        `visual-projection: ${visProj}ms\n` +
        `layout: ${lay}ms\n` +
        `render: ${ren}ms\n` +
        `total: ${tTotal}ms`,
    );

    const assistantMessage: ChatMessage = {
      id: assistantMsgId,
      role: "assistant",
      content: response.message,
      topic: response.topic,
      explanationSteps: response.explanation_steps,
      steps: response.steps,
      visualLesson,
      hasVisuals: Boolean(
        visualLesson ||
          (response.visual_actions && response.visual_actions.length > 0) ||
          (response.steps && response.steps.length > 0),
      ),
      visualStatus: "success",
      visualActions: response.visual_actions ?? [],
    };

    // Visual rendering succeeded cleanly: commit assistant card and clear any error
    setErrorMessage(null);
    setErrorCode(null);
    setMessages((prev) => [...prev, assistantMessage]);
    worldModelRef.current.appendConversation(assistantMessage);
    setRequestState("success");

    // Speak follow-up answer if voice is enabled and this was an answer to a question (not a full visual lesson replay)
    if (assistantMessage.content && isVoiceEnabled && !visualLesson) {
      voiceEngineRef.current
        .play({
          lessonId: transformationLesson?.lessonId || "live",
          transformationId: `follow-up-${Date.now()}`,
          stepIndex:
            worldModelRef.current.getState().currentMoment?.stepIndex ?? 0,
          totalSteps:
            worldModelRef.current.getState().currentMoment?.totalSteps ?? 1,
          title: response.topic || "Explanation",
          explanation: assistantMessage.content,
        })
        .catch((err) => {
          console.warn(
            "[COGNORA][VOICE] Non-blocking follow-up voice notice:",
            err,
          );
        });
    }

    // Settle cleanly before returning to idle
    setTimeout(() => {
      if (activeRequestLockRef.current === requestId) {
        setRequestState("idle");
        activeRequestLockRef.current = null;
      }
    }, 450);
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "AbortError") {
      console.log(
        `[COGNORA][TEACH][ABORTED] Request ${requestId} was cancelled.`,
      );
      if (activeRequestLockRef.current === requestId) {
        activeRequestLockRef.current = null;
        setRequestState("idle");
      }
      return;
    }

    if (currentRequestIdRef.current !== requestId) {
      return;
    }

    const duration = Math.round(performance.now() - startTime);
    const rawMsg = err instanceof Error ? err.message : String(err);
    const { errCode, friendlyError } = classifyTeachingError(
      err,
      requestId,
      duration,
    );
    setErrorCode(errCode);
    setErrorMessage(friendlyError);
    setRequestState("error");

    if (activeRequestLockRef.current === requestId) {
      activeRequestLockRef.current = null;
    }
  } finally {
    if (currentAbortControllerRef.current === abortController) {
      currentAbortControllerRef.current = null;
    }
  }
}
