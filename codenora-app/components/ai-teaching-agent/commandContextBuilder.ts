import type React from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { clearSavedLessonSession } from "../../ai/canvas-semantic-sync";
import { computeCanvasPlacement } from "../../ai/commands";
import type { CommandContext } from "../../ai/commands";
import type { LessonPlaybackController } from "../../ai/lesson-playback-controller";
import type { SelectedSemanticElement } from "../../ai/teaching-contract";
import type { VisualLesson } from "../../ai/visual-dsl";

import type { PanelTabType } from "../SmartZeroContextualPanel";

import type { ChatMessage, TransformationLesson } from "./types";

export interface BuildCommandContextParams {
  excalidrawAPI: ExcalidrawImperativeAPI;
  transformationLesson: TransformationLesson | null;
  playbackControllerRef: React.MutableRefObject<LessonPlaybackController | null>;
  selectedContext: SelectedSemanticElement[];
  messages: ChatMessage[];
  isDeveloperMode: boolean;
  isLessonPlaying: boolean;
  startTransformationLesson: (
    lesson: VisualLesson,
    options: { messageId: string; topic?: string; prompt?: string },
  ) => void;
  handleSubmitRef: React.MutableRefObject<
    (promptText: string, userAction?: string) => Promise<void>
  >;
  handleNextTransformation: () => void;
  handlePreviousTransformation: () => void;
  handleJumpTransformation: (step: number) => void;
  handleUndo: () => void;
  handleRedo: () => void;
  setTransformationLesson: React.Dispatch<
    React.SetStateAction<TransformationLesson | null>
  >;
  getOwnerDoc: () => Document;
  setContextualTab: React.Dispatch<React.SetStateAction<PanelTabType>>;
  setIsContextualPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setShowAutocomplete: React.Dispatch<React.SetStateAction<boolean>>;
}

export function buildCommandContextValue(
  params: BuildCommandContextParams,
): CommandContext {
  const {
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
  } = params;

  return {
    excalidrawAPI,
    sceneElements: excalidrawAPI?.getSceneElements?.() || [],
    activeModel: (transformationLesson as any)?.model || null,
    timeline: transformationLesson?.timeline || null,
    playbackController: playbackControllerRef.current,
    currentTransformationIndex:
      transformationLesson?.currentTransformationIndex ?? 0,
    activeStructure: null,
    selectedEntities: selectedContext.map((s) => s.dslId),
    focusedEntityId: selectedContext[0]?.dslId || null,
    history: messages.map((m) => m.content),
    isDeveloperMode,
    applySemanticLesson: async (lesson, topic) => {
      await startTransformationLesson(lesson, {
        messageId: `cmd-${Date.now()}`,
        topic: topic || lesson.concept || lesson.title,
        prompt: topic || lesson.title,
      });
    },
    invokeTeaching: async (teachPrompt) => {
      await handleSubmitRef.current(teachPrompt, "command_teach");
    },
    navigatePlayback: (action, step) => {
      if (action === "next") {
        handleNextTransformation();
      } else if (action === "previous") {
        handlePreviousTransformation();
      } else if (action === "play" || action === "pause") {
        if (isLessonPlaying) {
          playbackControllerRef.current?.pause();
        } else {
          playbackControllerRef.current?.play();
        }
      } else if (action === "step" && step !== undefined) {
        handleJumpTransformation(step);
      } else if (action === "replay") {
        playbackControllerRef.current?.seek(0, true);
      }
    },
    setFocus: (target) => {
      const el = excalidrawAPI
        ?.getSceneElements?.()
        .find(
          (e: any) =>
            e.id === String(target) || e.customData?.dslId === String(target),
        );
      if (el) {
        (excalidrawAPI as any)?.scrollToContent?.([el], {
          animate: true,
          fitToViewport: false,
        });
      }
    },
    undo: handleUndo,
    redo: handleRedo,
    reset: () => {
      playbackControllerRef.current?.destroy();
      playbackControllerRef.current = null;
      setTransformationLesson(null);
      clearSavedLessonSession(getOwnerDoc().defaultView);
    },
    clear: () => {
      excalidrawAPI?.updateScene({ elements: [] });
      setTransformationLesson(null);
      clearSavedLessonSession(getOwnerDoc().defaultView);
    },
    openInspectorTab: (tab) => {
      setContextualTab(tab as any);
      setIsContextualPanelOpen(true);
    },
    togglePalette: (open) => {
      setShowAutocomplete(open !== undefined ? open : (prev) => !prev);
    },
    origin: computeCanvasPlacement(excalidrawAPI?.getSceneElements?.() || []),
  };
}
