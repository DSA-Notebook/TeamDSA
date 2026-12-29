import type { DsaNotebookState } from "../dsaStateModel";

export type InteractionStyle = "teach" | "practice" | "collaborate";
export type LearningStepSource = "ai" | "user";

export interface LearningStepOperation {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  summary: string;
  timestamp: number;
}

export interface LearningStepDiffItem {
  id: string;
  kind: "structure" | "pointer" | "variable" | "highlight" | "comparison";
  action: "created" | "updated" | "moved" | "removed" | "highlighted" | "compared";
  label: string;
  detail: string;
}

export interface LearningStep {
  id: string;
  index: number;
  title: string;
  explanation: string;
  source?: LearningStepSource;
  codeBlockId?: string | null;
  codeLine?: number | null;
  codeLines?: number[] | null;
  code?: string;
  codePreset?: string;
  operations: LearningStepOperation[];
  initialSnapshot: DsaNotebookState;
  currentSnapshot: DsaNotebookState;
  modifiedByUser: boolean;
  diffs: LearningStepDiffItem[];
  createdAt: number;
  updatedAt: number;
}

export interface LearningSessionState {
  id: string;
  title: string;
  topic?: string;
  mode: InteractionStyle;
  currentStepIndex: number;
  isPaused: boolean;
  steps: LearningStep[];
  createdAt: number;
  updatedAt: number;
}

export interface LearningProgressSummary {
  hasActiveSession: boolean;
  sessionId: string | null;
  title: string | null;
  mode: InteractionStyle;
  currentStepIndex: number;
  currentStepNumber: number;
  totalSteps: number;
  percentComplete: number;
  canGoPrevious: boolean;
  canGoNext: boolean;
  isPaused: boolean;
  currentStepModifiedByUser: boolean;
}

