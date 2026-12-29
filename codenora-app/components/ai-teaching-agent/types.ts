import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import type { CompiledTimeline } from "../../ai/transformation-timeline";
import type { TeachingStep, VisualAction, VisualLesson } from "../../ai/visual-dsl";

export interface AITeachingAgentProps {
  excalidrawAPI: ExcalidrawImperativeAPI;
  hideHeader?: boolean;
}

export interface TransformationLesson {
  messageId: string;
  lessonId: string;
  topic?: string;
  lesson: VisualLesson;
  timeline?: CompiledTimeline;
  currentTransformationIndex: number;
  playbackSpeed: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  hasVisuals?: boolean;
  visualStatus?: "idle" | "drawing" | "success" | "failed";
  visualActions?: VisualAction[];
  visualError?: string;
  topic?: string;
  explanationSteps?: string[];
  steps?: TeachingStep[];
  visualLesson?: VisualLesson;
  codeSolution?: {
    language?: string;
    code?: string;
    problem_summary?: string;
  };
}
