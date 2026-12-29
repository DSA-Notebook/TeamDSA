import React from "react";

import { clearSavedLessonSession } from "../../ai/canvas-semantic-sync";
import type {
  AutocompleteSuggestion,
  CommandContext,
} from "../../ai/commands";
import type { CognoraWorldState } from "../../ai/intelligence/smart-zero-world-model";
import type { LessonPlaybackController } from "../../ai/lesson-playback-controller";
import type {
  GenerationProgressEvent,
  GenerationSessionState,
} from "../../ai/progressive";
import type { CanvasInteractionDelta } from "../../ai/semantic-canvas";
import type { SelectedSemanticElement } from "../../ai/teaching-contract";
import type { VoiceExplanationEngine } from "../../ai/voice/voice-explanation-engine";
import type { VoiceState } from "../../ai/voice/voice-contract";

import { CognoraAIComposer } from "../SmartZeroAIComposer";
import { CognoraConversation } from "../SmartZeroConversation";
import type { TeachingRequestState } from "../SmartZeroConversation";
import { CognoraErrorBoundary } from "../SmartZeroErrorBoundary";
import { CognoraTimeline } from "../SmartZeroTimeline";

import type { ChatMessage, TransformationLesson } from "./types";

export interface StageBottomControlsProps {
  isContextualPanelOpen: boolean;
  isCanvasStudioOpen: boolean;
  transformationLesson: TransformationLesson | null;
  currentStepNum: number;
  totalStepsCount: number;
  isLessonPlaying: boolean;
  playbackSpeed: number;
  canPrev: boolean;
  canNext: boolean;
  handlePreviousTransformation: () => void;
  handleNextTransformation: () => void;
  stopLessonPlayback: () => void;
  playTransformationLesson: () => void;
  playbackControllerRef: React.MutableRefObject<LessonPlaybackController | null>;
  handleCycleSpeed: () => void;
  handleJumpTransformation: (stepIndex: number) => void;
  setTransformationLesson: React.Dispatch<
    React.SetStateAction<TransformationLesson | null>
  >;
  getOwnerDoc: () => Document;
  voiceEngineRef: React.MutableRefObject<VoiceExplanationEngine>;
  voiceState: VoiceState;
  isVoiceEnabled: boolean;
  handleToggleVoice: () => void;
  worldState: CognoraWorldState;
  handleSubmit: (promptText: string, userAction?: string) => Promise<void>;
  inputValue: string;
  setInputValue: React.Dispatch<React.SetStateAction<string>>;
  isTeachingRequestActive: boolean;
  isVoiceListening: boolean;
  handleToggleVoiceListening: () => Promise<void>;
  selectedContext: SelectedSemanticElement[];
  setSelectedContext: React.Dispatch<
    React.SetStateAction<SelectedSemanticElement[]>
  >;
  pendingInteraction: CanvasInteractionDelta | null;
  setPendingInteraction: React.Dispatch<
    React.SetStateAction<CanvasInteractionDelta | null>
  >;
  showAutocomplete: boolean;
  setShowAutocomplete: React.Dispatch<React.SetStateAction<boolean>>;
  autocompleteSuggestions: AutocompleteSuggestion[];
  selectedSuggestionIndex: number;
  setSelectedSuggestionIndex: React.Dispatch<React.SetStateAction<number>>;
  commandContext: CommandContext;
  messages: ChatMessage[];
  requestState: TeachingRequestState;
  errorMessage: string | null;
  errorCode: string | null;
  handleRetry: () => void;
  generationProgress: GenerationProgressEvent | null;
  resumableSession: GenerationSessionState | null;
  handleCancelGeneration: () => void;
  handleResumeGeneration: () => void;
  handleDiscardResumableSession: () => void;
  handleRetryFailedUnit: (unitId: string) => void;
  isConversationMinimized: boolean;
  setIsConversationMinimized: React.Dispatch<React.SetStateAction<boolean>>;
  handlePlayVoice: () => void;
  handlePauseVoice: () => void;
  handleResumeVoice: () => void;
  handleStopVoice: () => void;
  handleReplayVoice: () => void;
}

export const StageBottomControls: React.FC<StageBottomControlsProps> = ({
  isContextualPanelOpen,
  isCanvasStudioOpen,
  transformationLesson,
  currentStepNum,
  totalStepsCount,
  isLessonPlaying,
  playbackSpeed,
  canPrev,
  canNext,
  handlePreviousTransformation,
  handleNextTransformation,
  stopLessonPlayback,
  playTransformationLesson,
  playbackControllerRef,
  handleCycleSpeed,
  handleJumpTransformation,
  setTransformationLesson,
  getOwnerDoc,
  voiceEngineRef,
  voiceState,
  isVoiceEnabled,
  handleToggleVoice,
  worldState,
  handleSubmit,
  inputValue,
  setInputValue,
  isTeachingRequestActive,
  isVoiceListening,
  handleToggleVoiceListening,
  selectedContext,
  setSelectedContext,
  pendingInteraction,
  setPendingInteraction,
  showAutocomplete,
  setShowAutocomplete,
  autocompleteSuggestions,
  selectedSuggestionIndex,
  setSelectedSuggestionIndex,
  commandContext,
  messages,
  requestState,
  errorMessage,
  errorCode,
  handleRetry,
  generationProgress,
  resumableSession,
  handleCancelGeneration,
  handleResumeGeneration,
  handleDiscardResumableSession,
  handleRetryFailedUnit,
  isConversationMinimized,
  setIsConversationMinimized,
  handlePlayVoice,
  handlePauseVoice,
  handleResumeVoice,
  handleStopVoice,
  handleReplayVoice,
}) => {
  return (
  <div
    className={`cognora-bottom-control-region ${
      isContextualPanelOpen
        ? "cognora-bottom-control-region--panel-open"
        : ""
    } ${
      isCanvasStudioOpen
        ? "cognora-bottom-control-region--studio-open"
        : ""
    }`}
    data-purpose="bottom-floating-controls"
  >
    {/* 5. Timeline Playback HUD (Positioned independently above Composer) */}
    {transformationLesson && (
      <CognoraErrorBoundary componentName="CognoraTimeline">
        <CognoraTimeline
          currentStep={currentStepNum}
          totalSteps={totalStepsCount}
          isPlaying={isLessonPlaying}
          speed={playbackSpeed}
          canPrev={canPrev}
          canNext={canNext}
          onPrev={handlePreviousTransformation}
          onNext={handleNextTransformation}
          onTogglePlay={() => {
            if (isLessonPlaying) {
              stopLessonPlayback();
            } else {
              playTransformationLesson();
            }
          }}
          onReplay={() => {
            playbackControllerRef.current?.replay();
          }}
          onCycleSpeed={handleCycleSpeed}
          onSeek={(stepIndex) => {
            handleJumpTransformation(stepIndex);
          }}
          onCloseLesson={() => {
            playbackControllerRef.current?.destroy();
            playbackControllerRef.current = null;
            setTransformationLesson(null);
            clearSavedLessonSession(getOwnerDoc().defaultView);
            voiceEngineRef.current.stop();
          }}
          voiceState={voiceState}
          voiceEnabled={isVoiceEnabled}
          onToggleVoice={handleToggleVoice}
        />
      </CognoraErrorBoundary>
    )}

    {/* 5b. What-If Counterfactual Branch Banner */}
    {worldState.activeBranch && (
      <div
        className="cognora-whatif-banner sz-glass-floating"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          padding: "8px 16px",
          margin: "0 auto 8px auto",
          maxWidth: "520px",
          border: "1px solid rgba(37, 99, 235, 0.35)",
          borderRadius: "16px",
          boxShadow: "0 8px 32px rgba(37, 99, 235, 0.14)",
          fontSize: "13px",
          color: "#1e293b",
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="6" y1="3" x2="6" y2="15" />
            <circle cx="18" cy="6" r="3" />
            <circle cx="6" cy="18" r="3" />
            <path d="M18 9a9 9 0 0 1-9 9" />
          </svg>
          <span>
            <strong>What-If Branch:</strong>{" "}
            {worldState.activeBranch.description}
          </span>
        </span>
        <button
          type="button"
          onClick={() => handleSubmit("go back", "branch_return_click")}
          style={{
            padding: "4px 12px",
            fontSize: "12px",
            fontWeight: 600,
            color: "#ffffff",
            background: "#2563eb",
            border: "none",
            borderRadius: "10px",
            cursor: "pointer",
          }}
        >
          Return to Lesson
        </button>
      </div>
    )}

    {/* 6. AI Composer Dock with Integrated Conversation Thread */}
    <CognoraErrorBoundary componentName="CognoraAIComposer">
      <CognoraAIComposer
        inputValue={inputValue}
        onInputChange={setInputValue}
        onSubmit={(prompt) => handleSubmit(prompt, "composer_submit")}
        isLoading={isTeachingRequestActive}
        isListening={isVoiceListening}
        onToggleVoiceListening={handleToggleVoiceListening}
        isPanelOpen={isContextualPanelOpen}
        selectedContext={selectedContext}
        onClearSelectedContext={() => setSelectedContext([])}
        pendingInteraction={pendingInteraction}
        onClearPendingInteraction={() => setPendingInteraction(null)}
        showAutocomplete={showAutocomplete}
        autocompleteSuggestions={autocompleteSuggestions}
        selectedSuggestionIndex={selectedSuggestionIndex}
        commandContext={commandContext}
        onSelectSuggestion={(sug) => {
          setInputValue(`/${sug.name} `);
          setShowAutocomplete(false);
        }}
        onSuggestionHover={setSelectedSuggestionIndex}
        suggestions={
          transformationLesson
            ? [
                "Explain this step in detail",
                "Why did this transition happen?",
                "What changed from previous step?",
                "What are the key invariants?",
                "Test my understanding with a quiz",
              ]
            : [
                "Explain Binary Search step by step",
                "Explain TCP Three-Way Handshake",
                "Explain Database ACID Transactions",
                "Explain How a Refrigerator Works",
                "Explain Photosynthesis",
                "Explain Transformer Self-Attention",
              ]
        }
        onSuggestionClick={(s) => handleSubmit(s, "suggestion_pill_click")}
      >
        <CognoraConversation
          messages={messages}
          requestState={requestState}
          errorMessage={errorMessage}
          errorCode={errorCode}
          onRetry={handleRetry}
          isTeachingRequestActive={isTeachingRequestActive}
          generationProgress={generationProgress}
          resumableSession={resumableSession}
          onCancelGeneration={handleCancelGeneration}
          onResumeGeneration={handleResumeGeneration}
          onDiscardResumableSession={handleDiscardResumableSession}
          onRetryFailedUnit={handleRetryFailedUnit}
          isMinimized={isConversationMinimized}
          hideMinimizedPill={Boolean(transformationLesson)}
          onToggleMinimize={() =>
            setIsConversationMinimized((prev) => !prev)
          }
          voiceState={voiceState}
          onPlayVoice={handlePlayVoice}
          onPauseVoice={handlePauseVoice}
          onResumeVoice={handleResumeVoice}
          onStopVoice={handleStopVoice}
          onReplayVoice={handleReplayVoice}
        />
      </CognoraAIComposer>
    </CognoraErrorBoundary>
  </div>
  );
};
