import React from "react";

import type { AudioAnalyzer } from "../../ai/voice/audio-analyzer";
import type { VoiceExplanationEngine } from "../../ai/voice/voice-explanation-engine";
import type { LessonPlaybackController } from "../../ai/lesson-playback-controller";

import { CognoraErrorBoundary } from "../SmartZeroErrorBoundary";
import { CognoraVoiceOrb } from "../SmartZeroVoiceOrb";
import type { VoiceOrbState } from "../SmartZeroVoiceOrb";

import type { TransformationLesson } from "./types";

export interface StageVoicePresenceProps {
  isVoiceEnabled: boolean;
  voiceOrbState: VoiceOrbState;
  currentMoment: any;
  currentExplanation: string;
  currentStepTitle: string;
  transformationLesson: TransformationLesson | null;
  isLessonPlaying: boolean;
  audioAnalyzerRef: React.MutableRefObject<AudioAnalyzer | null>;
  voiceEngineRef: React.MutableRefObject<VoiceExplanationEngine>;
  isContextualPanelOpen: boolean;
  overlayPlacement: {
    x: number;
    y: number;
    cardWidth: number;
    cardHeight: number;
  } | null;
  onVoiceToggle: () => void;
  playbackControllerRef: React.MutableRefObject<LessonPlaybackController | null>;
}

export const StageVoicePresence: React.FC<StageVoicePresenceProps> = ({
  isVoiceEnabled,
  voiceOrbState,
  currentMoment,
  currentExplanation,
  currentStepTitle,
  transformationLesson,
  isLessonPlaying,
  audioAnalyzerRef,
  voiceEngineRef,
  isContextualPanelOpen,
  overlayPlacement,
  onVoiceToggle: handleToggleVoice,
  playbackControllerRef,
}) => {
  return (
<CognoraErrorBoundary componentName="CognoraVoiceOrb">
  <CognoraVoiceOrb
    state={!isVoiceEnabled ? "VOICE_OFF" : voiceOrbState}
    caption={
      currentMoment?.narration || currentExplanation || currentStepTitle
    }
    showCaption={Boolean(
      transformationLesson &&
        (isLessonPlaying || voiceOrbState === "SPEAKING"),
    )}
    analyzer={audioAnalyzerRef.current}
    audioElement={voiceEngineRef.current.getAudioElement()}
    teachingIntensity={
      currentMoment?.importance === "CRITICAL"
        ? 1.0
        : currentMoment?.importance === "HIGH"
        ? 0.75
        : currentMoment?.importance === "NORMAL"
        ? 0.5
        : transformationLesson
        ? 0.35
        : 0.0
    }
    semanticFocusLabel={
      currentMoment?.semanticFocus?.label ||
      currentMoment?.semanticFocus?.entityIds?.[0]
    }
    obstacles={[
      {
        id: "navbar",
        name: "Navbar",
        bounds: {
          left: 0,
          top: 0,
          right: typeof window !== "undefined" ? window.innerWidth : 1200,
          bottom: 60,
        },
        priority: "critical",
      },
      ...(isContextualPanelOpen
        ? [
            {
              id: "contextual-panel",
              name: "Inspector",
              bounds: {
                left:
                  (typeof window !== "undefined"
                    ? window.innerWidth
                    : 1200) - 400,
                top: 60,
                right:
                  typeof window !== "undefined"
                    ? window.innerWidth
                    : 1200,
                bottom:
                  typeof window !== "undefined"
                    ? window.innerHeight
                    : 800,
              },
              priority: "high" as const,
            },
          ]
        : []),
      {
        id: "bottom-controls",
        name: "Bottom Controls",
        bounds: {
          left:
            (typeof window !== "undefined" ? window.innerWidth : 1200) *
            0.2,
          top:
            (typeof window !== "undefined" ? window.innerHeight : 800) -
            140,
          right:
            (typeof window !== "undefined" ? window.innerWidth : 1200) *
            0.8,
          bottom:
            typeof window !== "undefined" ? window.innerHeight : 800,
        },
        priority: "critical",
      },
      ...(overlayPlacement
        ? [
            {
              id: "callout",
              name: "Callout",
              bounds: {
                left: overlayPlacement.x,
                top: overlayPlacement.y,
                right: overlayPlacement.x + overlayPlacement.cardWidth,
                bottom: overlayPlacement.y + overlayPlacement.cardHeight,
              },
              priority: "medium" as const,
            },
          ]
        : []),
    ]}
    isVoiceEnabled={isVoiceEnabled}
    onVoiceToggle={handleToggleVoice}
    onPause={() => playbackControllerRef.current?.pause()}
    onResume={() => playbackControllerRef.current?.resume()}
    onReplay={() => playbackControllerRef.current?.replay()}
  />
</CognoraErrorBoundary>
  );
};
