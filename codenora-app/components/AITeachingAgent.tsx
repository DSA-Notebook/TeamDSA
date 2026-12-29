/**
 * AI Teaching Agent Component
 *
 * Cognora AI-Native Visual Learning Workspace.
 * Integrates the Stage design layout:
 *   - Top CognoraHeader (Logo, dynamic topic, modes, auto-align, undo/redo, share, avatar)
 *   - Left CognoraDrawingToolbar (Active canvas tools selector)
 *   - Bottom-Center CognoraTimeline (Scrub slider, Prev/Play/Next/Replay, speed, step title)
 *   - Bottom-Center CognoraAIComposer (Pill composer dock with slash autocomplete and selection context)
 *   - Right CognoraContextualPanel (Analyze, Explain, Code, Practice tabs with live line highlights)
 *   - Bottom-Left CognoraLegend (Semantic node and edge status indicators)
 *   - Bottom-Left CognoraZoomControls (Zoom level, -, +, fullscreen)
 *   - CognoraToolsPalette (Modal disclosing all DSA concepts and canvas actions)
 *
 * Canvas is the HERO. All timeline steps and code navigation execute 100% locally.
 */

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from "react";

import { clearSavedLessonSession } from "../ai/canvas-semantic-sync";
import {
  applyZoomToFit,
  applyZoomToSelection,
} from "../ai/canvas-performance/viewport-and-scalability";
import { getMockTeachingResponse } from "../ai/ai-service";
import type {
  GenerationProgressEvent,
  GenerationSessionState,
  ProgressiveGenerationOrchestrator,
} from "../ai/progressive";
import type {
  CanvasInteractionDelta,
  SemanticElementSnapshot,
} from "../ai/semantic-canvas";
import type { AutocompleteSuggestion } from "../ai/commands";
import {
  createLearnerSession,
  recordInteraction,
} from "../ai/learner-model";
import type { LearnerSession } from "../ai/learner-model";
import { isVisualDebugEnabled } from "../ai/visual-reasoning/debug-diagnostics";
import type { SupportedLanguage } from "../ai/code-generation/code-artifact-service";
import type { AuthoritativeSemanticModel } from "../ai/authoritative-model";
import type { SelectedSemanticElement } from "../ai/teaching-contract";

import { CognoraErrorBoundary } from "./SmartZeroErrorBoundary";
import { CognoraCommandPreview } from "./SmartZeroCommandPreview";
import { SemanticTeachingCallout } from "./SemanticTeachingCallout";
import type { TeachingRequestState } from "./SmartZeroConversation";
import { CognoraZoomControls } from "./SmartZeroZoomControls";
import { SmartZeroToolsPalette } from "./SmartZeroToolsPalette";
import {
  CognoraContextualPanel,
  DEFAULT_PANEL_CAPABILITIES,
} from "./SmartZeroContextualPanel";
import type { PanelTabType } from "./SmartZeroContextualPanel";
import { CognoraDrawingToolbar } from "./SmartZeroDrawingToolbar";
import { CognoraCustomizerPanel } from "./SmartZeroCustomizerPanel";
import { CognoraHeader } from "./SmartZeroHeader";

import { buildCommandContextValue } from "./ai-teaching-agent/commandContextBuilder";
import { StageBottomControls } from "./ai-teaching-agent/StageBottomControls";
import { StageVoicePresence } from "./ai-teaching-agent/StageVoicePresence";
import { deriveAnalyzeModel } from "./ai-teaching-agent/deriveAnalyzeModel";
import { computeOverlayPlacement } from "./ai-teaching-agent/deriveOverlayPlacement";
import {
  deriveActiveCodeArtifact,
  deriveCurrentCodeContext,
  deriveExplainModel,
  derivePracticeModel,
  deriveWhatChangedText,
} from "./ai-teaching-agent/derivePanelModels";
import { executeSubmitFlow } from "./ai-teaching-agent/submitHandler";
import { useCanvasSyncAndViewport } from "./ai-teaching-agent/useCanvasSyncAndViewport";
import type { CommandPreviewState } from "./ai-teaching-agent/useCanvasSyncAndViewport";
import { useCanvasTools } from "./ai-teaching-agent/useCanvasTools";
import { useLessonLifecycle } from "./ai-teaching-agent/useLessonLifecycle";
import { useLessonStepState } from "./ai-teaching-agent/useLessonStepState";
import { useVoiceAndWorldModel } from "./ai-teaching-agent/useVoiceAndWorldModel";
import type {
  AITeachingAgentProps,
  ChatMessage,
  TransformationLesson,
} from "./ai-teaching-agent/types";

import "./AITeachingAgent.scss";

export { getMockTeachingResponse };
export type { AITeachingAgentProps, TransformationLesson, ChatMessage };

export const AITeachingAgent: React.FC<AITeachingAgentProps> = ({
  excalidrawAPI,
  hideHeader = false,
}) => {
  const rootContainerRef = useRef<HTMLDivElement>(null);

  // App Modes: visualize, explore, practice, understand
  const [activeMode, setActiveMode] = useState<
    "visualize" | "explore" | "practice" | "understand"
  >("visualize");

  // Active Canvas Tool for Drawing Toolbar
  const [activeCanvasTool, setActiveCanvasTool] = useState<string>("selection");

  // UI Panels state
  const [isContextualPanelOpen, setIsContextualPanelOpen] = useState(false);
  const [contextualTab, setContextualTab] = useState<PanelTabType>("analyze");
  const [isToolsPaletteOpen, setIsToolsPaletteOpen] = useState(false);
  const [palettePresentationMode, setPalettePresentationMode] = useState<"bottom-drawer" | "centered">("bottom-drawer");
  const [isCanvasStudioOpen, setIsCanvasStudioOpen] = useState(false);
  const [selectedCodeLanguage, setSelectedCodeLanguage] =
    useState<SupportedLanguage>("python");

  // Zoom & Viewport state (fraction: 1 = 100%)
  const [zoomValue, setZoomValue] = useState(1);

  // Viewport version counter: increments on ANY scroll/zoom change (including during playback).
  const [viewportVersion, setViewportVersion] = useState(0);
  const prevViewportRef = useRef({ scrollX: 0, scrollY: 0, zoom: 1 });

  // Lessons State
  const [transformationLesson, setTransformationLesson] =
    useState<TransformationLesson | null>(null);
  const transformationLessonRef = useRef<TransformationLesson | null>(
    transformationLesson,
  );
  transformationLessonRef.current = transformationLesson;
  const [authoritativeModel, setAuthoritativeModel] =
    useState<AuthoritativeSemanticModel | null>(null);
  const authoritativeModelRef = useRef<AuthoritativeSemanticModel | null>(
    authoritativeModel,
  );
  authoritativeModelRef.current = authoritativeModel;
  const previousCanvasElementsRef = useRef<readonly any[]>([]);
  const isSyncingCanvasRef = useRef(false);
  const hasAttemptedSessionRestoreRef = useRef(false);
  const [canvasEditRevision, setCanvasEditRevision] = useState(0);
  const [isLessonPlaying, setIsLessonPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  const panelCapabilities = useMemo(() => {
    return (
      (transformationLesson?.lesson.capabilities as PanelTabType[]) ||
      DEFAULT_PANEL_CAPABILITIES
    );
  }, [transformationLesson?.lesson.capabilities]);

  // Synchronize active tab with available capabilities
  useEffect(() => {
    const caps = panelCapabilities;
    if (caps && caps.length > 0 && !caps.includes(contextualTab)) {
      setContextualTab(caps[0]);
    }
  }, [panelCapabilities, contextualTab]);

  // AI & Chat request state machine
  const [inputValue, setInputValue] = useState("");
  const [requestState, setRequestState] =
    useState<TeachingRequestState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isConversationMinimized, setIsConversationMinimized] = useState(false);

  // Synchronous guard and request tracking refs
  const activeRequestLockRef = useRef<string | null>(null);
  const currentAbortControllerRef = useRef<AbortController | null>(null);
  const currentRequestIdRef = useRef<string | null>(null);
  const lastFailedPromptRef = useRef<string | null>(null);
  const [generationProgress, setGenerationProgress] =
    useState<GenerationProgressEvent | null>(null);
  const [resumableSession, setResumableSession] =
    useState<GenerationSessionState | null>(null);
  const progressiveOrchestratorRef =
    useRef<ProgressiveGenerationOrchestrator | null>(null);
  const hasCheckedResumableSessionRef = useRef(false);
  const handleSubmitRef = useRef<
    (promptText: string, userAction?: string) => Promise<void>
  >(async () => {});

  const isTeachingRequestActive =
    requestState === "sending" ||
    requestState === "thinking" ||
    requestState === "success";

  // Autocomplete state
  const [autocompleteSuggestions, setAutocompleteSuggestions] = useState<
    AutocompleteSuggestion[]
  >([]);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(0);
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [isDeveloperMode, setIsDeveloperMode] = useState(false);

  // Selected elements & pending interactions on canvas
  const [selectedContext, setSelectedContext] = useState<
    SelectedSemanticElement[]
  >([]);
  const selectedContextRef = useRef<SelectedSemanticElement[]>(selectedContext);
  selectedContextRef.current = selectedContext;
  const [inspectedActionExplanation, setInspectedActionExplanation] = useState<{
    title: string;
    content: string;
  } | null>(null);
  const [pendingInteraction, setPendingInteraction] =
    useState<CanvasInteractionDelta | null>(null);
  const [selectedStartNode, setSelectedStartNode] = useState<string>("A");
  const [selectedDestNode, setSelectedDestNode] = useState<string>("P");
  const [selectedPracticeOption, setSelectedPracticeOption] = useState<
    number | null
  >(null);
  const [practiceFeedback, setPracticeFeedback] = useState<{
    isCorrect?: boolean;
    message?: string;
  } | null>(null);
  const learnerSessionRef = useRef<LearnerSession>(createLearnerSession());

  // Last-Known-Good scene reference to guarantee canvas is never left blank or corrupted
  const lastKnownGoodElementsRef = useRef<readonly any[]>([]);

  // Liquid Glass Command Preview state
  const [commandPreview, setCommandPreview] =
    useState<CommandPreviewState | null>(null);
  const commandPreviewRef = useRef(commandPreview);
  commandPreviewRef.current = commandPreview;
  const lastDetectedHandwritingRef = useRef<string | null>(null);

  // Manual directional repositioning offset for contextual explanation overlay
  const [manualOverlayOffset, setManualOverlayOffset] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const previousOverlayPositionRef = useRef<{ x: number; y: number } | null>(
    null,
  );

  // Reset manual offset override when lesson or transformation index changes
  useEffect(() => {
    setManualOverlayOffset(null);
  }, [
    transformationLesson?.lessonId,
    transformationLesson?.currentTransformationIndex,
  ]);

  // Reset previous position when lesson changes
  useEffect(() => {
    previousOverlayPositionRef.current = null;
  }, [transformationLesson?.lessonId]);

  const handleMoveOverlayUp = useCallback(() => {
    setManualOverlayOffset((prev) => ({
      x: prev?.x ?? 0,
      y: (prev?.y ?? 0) - 32,
    }));
  }, []);

  const handleMoveOverlayDown = useCallback(() => {
    setManualOverlayOffset((prev) => ({
      x: prev?.x ?? 0,
      y: (prev?.y ?? 0) + 32,
    }));
  }, []);

  const handleMoveOverlayLeft = useCallback(() => {
    setManualOverlayOffset((prev) => ({
      x: (prev?.x ?? 0) - 32,
      y: prev?.y ?? 0,
    }));
  }, []);

  const handleMoveOverlayRight = useCallback(() => {
    setManualOverlayOffset((prev) => ({
      x: (prev?.x ?? 0) + 32,
      y: prev?.y ?? 0,
    }));
  }, []);

  const handleResetOverlay = useCallback(() => {
    setManualOverlayOffset(null);
  }, []);

  const handleTabChange = useCallback((tab: PanelTabType) => {
    setContextualTab(tab);
    if (learnerSessionRef.current) {
      recordInteraction(learnerSessionRef.current, {
        action: "open_tab",
        tab,
      });
    }
  }, []);

  const playbackTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const previousSnapshotRef = useRef<Map<string, SemanticElementSnapshot>>(
    new Map(),
  );
  const isApplyingVisualsRef = useRef(false);

  // Derive ownerDocument & ownerWindow from rootContainerRef per user guidelines
  const getOwnerDoc = useCallback((): Document => {
    return rootContainerRef.current?.ownerDocument || document;
  }, []);

  const getOwnerWindow = useCallback((): Window => {
    return (
      (excalidrawAPI as any)?.app?.ownerWindow ||
      rootContainerRef.current?.ownerDocument?.defaultView ||
      window
    );
  }, [excalidrawAPI]);

  const {
    voiceState,
    isVoiceEnabled,
    isVoiceEnabledRef,
    voiceEngineRef,
    playbackControllerRef,
    worldModelRef,
    orchestratorRef,
    worldState,
    isVoiceListening,
    handleToggleVoiceListening,
    handleToggleVoice,
    audioAnalyzerRef,
    voiceOrbState,
  } = useVoiceAndWorldModel({
    excalidrawAPI,
    isLessonPlaying,
    setIsLessonPlaying,
    getOwnerDoc,
    getOwnerWindow,
    handleSubmitRef,
    inputValue,
    isDeveloperMode,
    transformationLesson,
    selectedContext,
    messages,
    setAutocompleteSuggestions,
    setSelectedSuggestionIndex,
    setShowAutocomplete,
    playbackTimerRef,
    currentAbortControllerRef,
  });

  const { lastViewportRef, getCanvasViewportConstraints } =
    useCanvasSyncAndViewport({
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
    });

  const handleAutoAlignRef = useRef<() => void>(() => {});

  const {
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
  } = useLessonLifecycle({
    excalidrawAPI,
    getOwnerDoc,
    getCanvasViewportConstraints,
    isContextualPanelOpen,
    setIsContextualPanelOpen,
    setIsToolsPaletteOpen,
    isLessonPlaying,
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
  });

  const {
    handleSelectTool,
    handlePaletteSelectCanvasTool,
    handleInsertVisualElement,
    handleAutoAlign,
    handleUndo,
    handleRedo,
    handleCanvasManipulation,
    handleZoomIn,
    handleZoomOut,
    handleResetZoom,
    handleToggleFullscreen,
  } = useCanvasTools({
    excalidrawAPI,
    rootContainerRef,
    getOwnerDoc,
    setActiveCanvasTool,
    setIsToolsPaletteOpen,
    setPalettePresentationMode,
    setViewportVersion,
    setZoomValue,
  });
  handleAutoAlignRef.current = handleAutoAlign;

  // Universal Command Context & AI Prompt Submission
  const commandContext = useMemo(
    () =>
      buildCommandContextValue({
        excalidrawAPI,
        transformationLesson,
        playbackControllerRef,
        selectedContext,
        messages,
        isDeveloperMode,
        isLessonPlaying,
        startTransformationLesson,
        handleSubmitRef,
        handleNextTransformation,
        handlePreviousTransformation,
        handleJumpTransformation,
        handleUndo,
        handleRedo,
        setTransformationLesson,
        getOwnerDoc,
        setContextualTab,
        setIsContextualPanelOpen,
        setShowAutocomplete,
      }),
    [
      excalidrawAPI,
      transformationLesson,
      selectedContext,
      messages,
      isDeveloperMode,
      isLessonPlaying,
    ],
  );

  const handleSubmit = async (
    promptText: string,
    userAction: string = "prompt_submit",
  ) => {
    await executeSubmitFlow(
      {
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
      },
      promptText,
      userAction,
    );
  };
  handleSubmitRef.current = handleSubmit;

  const handleRetry = () => {
    if (
      lastFailedPromptRef.current &&
      activeRequestLockRef.current === null &&
      !isTeachingRequestActive
    ) {
      console.log(
        `[COGNORA][TEACH][RETRY] Retrying failed prompt: "${lastFailedPromptRef.current}"`,
      );
      handleSubmit(lastFailedPromptRef.current, "user_retry");
    }
  };

  const {
    currentTopic,
    totalStepsCount,
    currentStepNum,
    canPrev,
    canNext,
    currentMoment,
    currentMeta,
    currentStepTitle,
    currentExplanation,
    currentCalculations,
    currentInsight,
    specializedEditorData,
    handleApplySpecializedEdit,
    handlePlayVoice,
    handlePauseVoice,
    handleResumeVoice,
    handleStopVoice,
    handleReplayVoice,
    stepperSteps,
    conceptModel,
  } = useLessonStepState({
    excalidrawAPI,
    getOwnerDoc,
    transformationLesson,
    transformationLessonRef,
    authoritativeModelRef,
    messages,
    selectedContext,
    canvasEditRevision,
    setCanvasEditRevision,
    previousCanvasElementsRef,
    previousSnapshotRef,
    voiceEngineRef,
  });

  const activeIndex = Math.max(
    0,
    transformationLesson?.currentTransformationIndex ?? 0,
  );
  const transformations = transformationLesson?.lesson.transformations || [];
  const activeT =
    activeIndex > 0 && activeIndex - 1 < transformations.length
      ? transformations[activeIndex - 1]
      : undefined;

  const derivedWhatChanged = deriveWhatChangedText({
    transformationLesson,
    authoritativeModel,
    activeIndex,
    activeT,
  });

  const analyzeData = deriveAnalyzeModel({
    excalidrawAPI,
    transformationLesson,
    authoritativeModel,
    selectedContext,
    conceptModel,
    activeIndex,
    activeT,
    currentTopic,
    currentStepNum,
    totalStepsCount,
    currentMoment,
    currentMeta,
    derivedWhatChanged,
    stepperSteps,
    selectedStartNode,
    selectedDestNode,
    setSelectedStartNode,
    setSelectedDestNode,
    setInspectedActionExplanation,
    setContextualTab,
    setIsContextualPanelOpen,
    playbackControllerRef,
  });

  const explainData = deriveExplainModel({
    inspectedActionExplanation,
    currentStepTitle,
    currentTopic,
    currentStepNum,
    currentExplanation,
    currentCalculations,
    currentInsight,
    derivedWhatChanged,
    activeT,
  });

  const practiceData = derivePracticeModel({
    transformationLesson,
    authoritativeModel,
    conceptModel,
    activeIndex,
    selectedPracticeOption,
    setSelectedPracticeOption,
    practiceFeedback,
    setPracticeFeedback,
    learnerSessionRef,
  });

  const activeCodeArtifact = deriveActiveCodeArtifact({
    transformationLesson,
    authoritativeModel,
    selectedCodeLanguage,
    currentTopic,
  });

  const currentCodeContext = deriveCurrentCodeContext({
    activeCodeArtifact,
    transformationLesson,
  });

  const overlayPlacement = computeOverlayPlacement({
    viewportVersion,
    transformationLesson,
    excalidrawAPI,
    currentStepTitle,
    currentExplanation,
    derivedWhatChanged,
    currentTopic,
    rootContainerRef,
    selectedContext,
    isContextualPanelOpen,
    isCanvasStudioOpen,
    manualOverlayOffset,
    previousOverlayPositionRef,
  });

  return (
    <div
      ref={rootContainerRef}
      className="cognora-workspace-root"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("application/x-smartzero-element")) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
        }
      }}
      onDrop={(e) => {
        const elementType = e.dataTransfer.getData("application/x-smartzero-element");
        if (elementType && excalidrawAPI && !excalidrawAPI.isDestroyed) {
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const appState = excalidrawAPI.getAppState?.() || {};
          const zoom = typeof appState.zoom?.value === "number" ? appState.zoom.value : 1;
          const scrollX = typeof appState.scrollX === "number" ? appState.scrollX : 0;
          const scrollY = typeof appState.scrollY === "number" ? appState.scrollY : 0;
          const canvasX = Math.round((e.clientX - rect.left) / zoom - scrollX);
          const canvasY = Math.round((e.clientY - rect.top) / zoom - scrollY);
          handleInsertVisualElement(elementType, { x: canvasX, y: canvasY });
        }
      }}
    >
      {/* 1. Header (Sticky Top Bar) */}
      {!hideHeader && (
        <CognoraErrorBoundary componentName="CognoraHeader">
          <CognoraHeader
            lessonTitle={currentTopic}
            activeMode={activeMode}
            onModeSelect={setActiveMode}
            onAutoAlign={handleAutoAlign}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onToggleMore={() => setIsToolsPaletteOpen((prev) => !prev)}
            isMoreOpen={isToolsPaletteOpen}
            onToggleContextualPanel={() =>
              setIsContextualPanelOpen((prev) => !prev)
            }
            isContextualPanelOpen={isContextualPanelOpen}
            hasActiveLesson={Boolean(transformationLesson)}
          />
        </CognoraErrorBoundary>
      )}

      {/* 2. Drawing Toolbar (Floating Left) */}
      <CognoraErrorBoundary componentName="CognoraDrawingToolbar">
        <CognoraDrawingToolbar
          activeTool={activeCanvasTool}
          onSelectTool={handleSelectTool}
          onOpenMoreTools={() => setIsToolsPaletteOpen(true)}
          excalidrawAPI={excalidrawAPI}
          isCustomizerOpen={isCanvasStudioOpen}
          onToggleCustomizer={() => setIsCanvasStudioOpen((prev) => !prev)}
          onCloseCustomizer={() => setIsCanvasStudioOpen(false)}
        />
      </CognoraErrorBoundary>

      {/* Canvas Studio (Customizer Panel) - Mounted at Stage Root (Layer 5.5) */}
      {isCanvasStudioOpen && (
        <CognoraErrorBoundary componentName="CognoraCustomizerPanel">
          <CognoraCustomizerPanel
            excalidrawAPI={excalidrawAPI}
            activeTool={activeCanvasTool}
            onSelectTool={handleSelectTool}
            onClose={() => setIsCanvasStudioOpen(false)}
          />
        </CognoraErrorBoundary>
      )}

      {/* 4. Zoom Controls (Bottom Left) */}
      <CognoraErrorBoundary componentName="CognoraZoomControls">
        <CognoraZoomControls
          zoomValue={zoomValue}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onResetZoom={handleResetZoom}
          onZoomToFit={() => applyZoomToFit(excalidrawAPI)}
          onZoomToSelection={() => applyZoomToSelection(excalidrawAPI)}
          onToggleFullscreen={handleToggleFullscreen}
        />
      </CognoraErrorBoundary>

      {/* Dynamic Semantic Teaching Callout with Focus Anchors & Leader Line */}
      {overlayPlacement && (
        <CognoraErrorBoundary componentName="SemanticTeachingCallout">
          <SemanticTeachingCallout
            title={overlayPlacement.title}
            glimpse={overlayPlacement.glimpse}
            placement={overlayPlacement.placement}
            x={overlayPlacement.x}
            y={overlayPlacement.y}
            cardWidth={overlayPlacement.cardWidth}
            cardHeight={overlayPlacement.cardHeight}
            targetRect={overlayPlacement.targetRect}
            secondaryTargetRects={overlayPlacement.secondaryTargetRects}
            showSecondaryAnchors={isVisualDebugEnabled()}
            leaderLine={overlayPlacement.leaderLine}
            onOpenInspector={() => {
              setContextualTab("explain");
              setIsContextualPanelOpen(true);
            }}
            isInspectorOpen={isContextualPanelOpen}
          />
        </CognoraErrorBoundary>
      )}

      {/* 4. Cognora Procedural 3D Liquid Glass Voice Presence */}
      <StageVoicePresence
        isVoiceEnabled={isVoiceEnabled}
        voiceOrbState={voiceOrbState}
        currentMoment={currentMoment}
        currentExplanation={currentExplanation}
        currentStepTitle={currentStepTitle}
        transformationLesson={transformationLesson}
        isLessonPlaying={isLessonPlaying}
        audioAnalyzerRef={audioAnalyzerRef}
        voiceEngineRef={voiceEngineRef}
        isContextualPanelOpen={isContextualPanelOpen}
        overlayPlacement={overlayPlacement}
        onVoiceToggle={handleToggleVoice}
        playbackControllerRef={playbackControllerRef}
      />

      <StageBottomControls
        isContextualPanelOpen={isContextualPanelOpen}
        isCanvasStudioOpen={isCanvasStudioOpen}
        transformationLesson={transformationLesson}
        currentStepNum={currentStepNum}
        totalStepsCount={totalStepsCount}
        isLessonPlaying={isLessonPlaying}
        playbackSpeed={playbackSpeed}
        canPrev={canPrev}
        canNext={canNext}
        handlePreviousTransformation={handlePreviousTransformation}
        handleNextTransformation={handleNextTransformation}
        stopLessonPlayback={stopLessonPlayback}
        playTransformationLesson={playTransformationLesson}
        playbackControllerRef={playbackControllerRef}
        handleCycleSpeed={handleCycleSpeed}
        handleJumpTransformation={handleJumpTransformation}
        setTransformationLesson={setTransformationLesson}
        getOwnerDoc={getOwnerDoc}
        voiceEngineRef={voiceEngineRef}
        voiceState={voiceState}
        isVoiceEnabled={isVoiceEnabled}
        handleToggleVoice={handleToggleVoice}
        worldState={worldState}
        handleSubmit={handleSubmit}
        inputValue={inputValue}
        setInputValue={setInputValue}
        isTeachingRequestActive={isTeachingRequestActive}
        isVoiceListening={isVoiceListening}
        handleToggleVoiceListening={handleToggleVoiceListening}
        selectedContext={selectedContext}
        setSelectedContext={setSelectedContext}
        pendingInteraction={pendingInteraction}
        setPendingInteraction={setPendingInteraction}
        showAutocomplete={showAutocomplete}
        setShowAutocomplete={setShowAutocomplete}
        autocompleteSuggestions={autocompleteSuggestions}
        selectedSuggestionIndex={selectedSuggestionIndex}
        setSelectedSuggestionIndex={setSelectedSuggestionIndex}
        commandContext={commandContext}
        messages={messages}
        requestState={requestState}
        errorMessage={errorMessage}
        errorCode={errorCode}
        handleRetry={handleRetry}
        generationProgress={generationProgress}
        resumableSession={resumableSession}
        handleCancelGeneration={handleCancelGeneration}
        handleResumeGeneration={handleResumeGeneration}
        handleDiscardResumableSession={handleDiscardResumableSession}
        handleRetryFailedUnit={handleRetryFailedUnit}
        isConversationMinimized={isConversationMinimized}
        setIsConversationMinimized={setIsConversationMinimized}
        handlePlayVoice={handlePlayVoice}
        handlePauseVoice={handlePauseVoice}
        handleResumeVoice={handleResumeVoice}
        handleStopVoice={handleStopVoice}
        handleReplayVoice={handleReplayVoice}
      />

      {/* 7. Right Contextual Panel (Analyze, Explain, Code, Practice) */}
      {isContextualPanelOpen && (
        <CognoraErrorBoundary componentName="CognoraContextualPanel">
          <CognoraContextualPanel
            activeTab={contextualTab}
            onTabChange={handleTabChange}
            onClose={() => setIsContextualPanelOpen(false)}
            analyzeData={analyzeData}
            explainData={explainData}
            codeContext={currentCodeContext}
            codeArtifact={activeCodeArtifact}
            selectedLanguage={selectedCodeLanguage}
            onSelectLanguage={(lang) => setSelectedCodeLanguage(lang)}
            practiceData={practiceData}
            capabilities={panelCapabilities}
            specializedEditor={specializedEditorData}
            onApplySpecializedEdit={handleApplySpecializedEdit}
            overlayControls={
              overlayPlacement
                ? {
                    canMove: true,
                    onMoveUp: handleMoveOverlayUp,
                    onMoveDown: handleMoveOverlayDown,
                    onMoveLeft: handleMoveOverlayLeft,
                    onMoveRight: handleMoveOverlayRight,
                    onResetAuto: handleResetOverlay,
                    isOverridden: Boolean(manualOverlayOffset),
                  }
                : undefined
            }
          />
        </CognoraErrorBoundary>
      )}

      {/* 8. Bottom-Right Tools Button */}
      <button
        type="button"
        className={`cognora-tools-button ${
          isContextualPanelOpen ? "cognora-tools-button--panel-open" : ""
        }`}
        onClick={() => {
          setPalettePresentationMode("bottom-drawer");
          setIsToolsPaletteOpen((prev) => !prev);
        }}
        title="Tools Palette"
        aria-label="Tools Palette"
      >
        <svg
          style={{ width: "16px", height: "16px" }}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            d="M4 6h16M4 12h16m-7 6h7"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
        <span>Tools</span>
        <svg
          style={{ width: "14px", height: "14px" }}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            d="M5 15l7-7 7 7"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      </button>

      {/* 9. Tools Palette Modal (Discloses All Capabilities) */}
      <CognoraErrorBoundary componentName="CognoraToolsPalette">
        <SmartZeroToolsPalette
          isOpen={isToolsPaletteOpen}
          presentationMode={palettePresentationMode}
          onClose={() => setIsToolsPaletteOpen(false)}
          onSelectCanvasTool={handlePaletteSelectCanvasTool}
          onManipulationAction={handleCanvasManipulation}
          onAutoAlign={handleAutoAlign}
          onClearCanvas={() => {
            excalidrawAPI.updateScene({ elements: [] });
            setTransformationLesson(null);
            clearSavedLessonSession(getOwnerDoc().defaultView);
          }}
        />
      </CognoraErrorBoundary>

      {/* 10. Liquid Glass Command Confirmation & Handwriting Preview */}
      {commandPreview?.isOpen && (
        <CognoraCommandPreview
          isOpen={commandPreview.isOpen}
          command={commandPreview.command}
          riskLevel={commandPreview.riskLevel}
          targetDescription={commandPreview.targetDescription}
          semanticEffect={commandPreview.semanticEffect}
          didYouMean={commandPreview.didYouMean}
          candidateTargets={commandPreview.candidateTargets}
          selectedTargetId={commandPreview.selectedTargetId}
          onSelectTarget={(id) => {
            setCommandPreview((prev) =>
              prev ? { ...prev, selectedTargetId: id } : null,
            );
          }}
          position={commandPreview.position}
          onConfirm={commandPreview.onConfirm}
          onCancel={() => setCommandPreview(null)}
        />
      )}
    </div>
  );
};
