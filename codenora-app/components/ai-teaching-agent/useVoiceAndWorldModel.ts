import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type React from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { VoiceExplanationEngine } from "../../ai/voice/voice-explanation-engine";
import { AudioAnalyzer } from "../../ai/voice/audio-analyzer";
import { VoiceListener } from "../../ai/voice/voice-listener";
import { CognoraWorldModel } from "../../ai/intelligence/smart-zero-world-model";
import type { CognoraWorldState } from "../../ai/intelligence/smart-zero-world-model";
import { TeacherBrainOrchestrator } from "../../ai/intelligence/teacher-brain-orchestrator";
import { getAutocompleteSuggestions } from "../../ai/commands";
import type {
  AutocompleteSuggestion,
  CommandContext,
} from "../../ai/commands";
import type { LessonPlaybackController } from "../../ai/lesson-playback-controller";
import type { VoiceState } from "../../ai/voice/voice-contract";
import type { SelectedSemanticElement } from "../../ai/teaching-contract";

import type { VoiceOrbState } from "../SmartZeroVoiceOrb";

import type { ChatMessage, TransformationLesson } from "./types";

export interface UseVoiceAndWorldModelParams {
  excalidrawAPI: ExcalidrawImperativeAPI;
  isLessonPlaying: boolean;
  setIsLessonPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  getOwnerDoc: () => Document;
  getOwnerWindow: () => Window;
  handleSubmitRef: React.MutableRefObject<
    (promptText: string, userAction?: string) => Promise<void>
  >;
  inputValue: string;
  isDeveloperMode: boolean;
  transformationLesson: TransformationLesson | null;
  selectedContext: SelectedSemanticElement[];
  messages: ChatMessage[];
  setAutocompleteSuggestions: React.Dispatch<
    React.SetStateAction<AutocompleteSuggestion[]>
  >;
  setSelectedSuggestionIndex: React.Dispatch<React.SetStateAction<number>>;
  setShowAutocomplete: React.Dispatch<React.SetStateAction<boolean>>;
  playbackTimerRef: React.MutableRefObject<ReturnType<
    typeof setInterval
  > | null>;
  currentAbortControllerRef: React.MutableRefObject<AbortController | null>;
}

export function useVoiceAndWorldModel({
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
}: UseVoiceAndWorldModelParams) {
const [voiceState, setVoiceState] = useState<VoiceState>("idle");
const [isVoiceEnabled, setIsVoiceEnabled] = useState<boolean>(true);
const isVoiceEnabledRef = useRef(isVoiceEnabled);
isVoiceEnabledRef.current = isVoiceEnabled;
const voiceEngineRef = useRef<VoiceExplanationEngine>(
  VoiceExplanationEngine.getInstance(),
);
const playbackControllerRef = useRef<LessonPlaybackController | null>(null);

// Cognora World Model (Authoritative Runtime Truth)
const worldModelRef = useRef<CognoraWorldModel>(new CognoraWorldModel());
const orchestratorRef = useRef<TeacherBrainOrchestrator>(
  new TeacherBrainOrchestrator(worldModelRef.current),
);
const [worldState, setWorldState] = useState<CognoraWorldState>(() =>
  worldModelRef.current.getState(),
);

useEffect(() => {
  return worldModelRef.current.subscribe(setWorldState);
}, []);

useEffect(() => {
  const win = getOwnerWindow();
  if (win) {
    voiceEngineRef.current.setOwnerWindow(win);
  }
}, [getOwnerWindow]);

// Voice 2: Live Listener with VAD & Streaming Interruption
const voiceListenerRef = useRef<VoiceListener | null>(null);
const [isVoiceListening, setIsVoiceListening] = useState<boolean>(false);

const handleToggleVoiceListening = useCallback(async () => {
  if (isVoiceListening) {
    voiceListenerRef.current?.stop();
    setIsVoiceListening(false);
    worldModelRef.current.setOrbState(isLessonPlaying ? "SPEAKING" : "IDLE");
    return;
  }

  if (!voiceListenerRef.current) {
    voiceListenerRef.current = new VoiceListener(
      {
        onStateChange: (state) => {
          if (state === "LISTENING") {
            setIsVoiceListening(true);
            worldModelRef.current.setOrbState("LISTENING");
          } else if (state === "INTERRUPTED") {
            worldModelRef.current.setOrbState("INTERRUPTED");
          } else if (state === "IDLE") {
            setIsVoiceListening(false);
          }
        },
        onSpeechStart: () => {
          console.log(
            "[COGNORA][INTERRUPT] User speech detected! Halting audio immediately.",
          );
          voiceEngineRef.current.stop();
          if (playbackControllerRef.current?.getStatus() === "PLAYING") {
            playbackControllerRef.current.pause();
            setIsLessonPlaying(false);
          }
          worldModelRef.current.setOrbState("INTERRUPTED");
          setTimeout(() => {
            worldModelRef.current.setOrbState("LISTENING");
          }, 120);
        },
        onInterimTranscript: (_text) => {},
        onFinalTranscript: (text) => {
          console.log(`[COGNORA][VOICE_INPUT] Spoken turn: "${text}"`);
          handleSubmitRef.current(text, "voice_speech_turn");
        },
        onError: (err) => {
          console.warn("[COGNORA][VOICE_LISTENER_ERR]", err);
          setIsVoiceListening(false);
        },
      },
      getOwnerDoc().defaultView,
    );
  }

  const started = await voiceListenerRef.current.start();
  if (started) {
    setIsVoiceListening(true);
    worldModelRef.current.setOrbState("LISTENING");
  }
}, [isVoiceListening, isLessonPlaying, getOwnerDoc]);

useEffect(() => {
  return () => {
    voiceListenerRef.current?.destroy();
    voiceListenerRef.current = null;
  };
}, []);

const handleToggleVoice = useCallback(() => {
  setIsVoiceEnabled((prev) => {
    const next = !prev;
    playbackControllerRef.current?.setVoiceEnabled(next);
    return next;
  });
}, []);

const audioAnalyzerRef = useRef<AudioAnalyzer | null>(null);
if (!audioAnalyzerRef.current && typeof window !== "undefined") {
  audioAnalyzerRef.current = new AudioAnalyzer();
}

useEffect(() => {
  return () => {
    audioAnalyzerRef.current?.destroy();
    audioAnalyzerRef.current = null;
  };
}, []);

const voiceOrbState: VoiceOrbState = useMemo(() => {
  if (worldState.orbState === "LISTENING") {
    return "LISTENING";
  }
  if (worldState.orbState === "INTERRUPTED") {
    return "INTERRUPTED";
  }
  if (
    voiceState === "error" ||
    voiceState === "FAILED" ||
    voiceState === "TIMEOUT" ||
    voiceState === "DEGRADED" ||
    voiceState === "UNAVAILABLE"
  ) {
    // Calm degraded state: voice latency/failure does NOT trigger red alarm state on the ORB
    return "IDLE";
  }
  if (voiceState === "speaking" || voiceState === "PLAYING") {
    return "SPEAKING";
  }
  if (
    voiceState === "preparing" ||
    voiceState === "QUEUED" ||
    voiceState === "SYNTHESIZING"
  ) {
    return "THINKING";
  }
  const controllerState = playbackControllerRef.current?.getState();
  if (controllerState?.status === "PAUSED") {
    return "PAUSED";
  }
  if (
    controllerState &&
    controllerState.currentIndex >= controllerState.totalSteps - 1 &&
    controllerState.status !== "PLAYING"
  ) {
    return "COMPLETED";
  }
  return "IDLE";
}, [voiceState, isLessonPlaying, worldState.orbState]);

useEffect(() => {
  const engine = voiceEngineRef.current;
  const unsubscribe = engine.subscribe((state) => {
    setVoiceState(state);
    worldModelRef.current.setVoiceState(state);
  });
  return () => {
    unsubscribe();
  };
}, []);

// Autocomplete updates
useEffect(() => {
  if (inputValue.startsWith("/")) {
    const activeElements = excalidrawAPI?.getSceneElements?.() || [];
    const suggestions = getAutocompleteSuggestions(inputValue, {
      isDeveloperMode,
      sceneElements: activeElements,
      activeModel: (transformationLesson as any)?.model || null,
      timeline: transformationLesson?.timeline || null,
      playbackController: playbackControllerRef.current,
      currentTransformationIndex:
        transformationLesson?.currentTransformationIndex ?? 0,
      selectedEntities: selectedContext.map((s) => s.dslId),
      focusedEntityId: selectedContext[0]?.dslId || null,
      history: messages.map((m) => m.content),
    } as CommandContext);
    setAutocompleteSuggestions(suggestions);
    setSelectedSuggestionIndex(0);
    setShowAutocomplete(suggestions.length > 0);
  } else {
    setShowAutocomplete((prev) => (prev ? false : prev));
    setAutocompleteSuggestions((prev) => (prev.length > 0 ? [] : prev));
  }
}, [
  inputValue,
  isDeveloperMode,
  excalidrawAPI,
  transformationLesson,
  selectedContext,
  messages,
]);

// Cleanup playback and in-flight requests on unmount
useEffect(() => {
  return () => {
    if (playbackControllerRef.current) {
      playbackControllerRef.current.destroy();
      playbackControllerRef.current = null;
    }
    if (playbackTimerRef.current) {
      clearInterval(playbackTimerRef.current);
    }
    if (currentAbortControllerRef.current) {
      currentAbortControllerRef.current.abort();
    }
  };
}, []);

  return {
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
  };
}
