import type { CodeContext } from "../../ai/visual-dsl";
import type {
  CodeArtifact,
  SupportedLanguage,
} from "../../ai/code-generation/code-artifact-service";
import type { SpecializedElementEditorData } from "../SpecializedElementEditor";

export type PanelTabType = "analyze" | "explain" | "code" | "practice";

export interface StepperStep {
  stepNumber: number;
  title: string;
  isCompleted: boolean;
  isActive: boolean;
  isPending: boolean;
}

export interface ContextMetric {
  label: string;
  value: string | number;
  badgeColor?: string;
}

export interface ContextProperty {
  label: string;
  value: string | number;
}

export interface ContextAction {
  id: string;
  label: string;
  description?: string;
  enabled?: boolean;
  onExecute: () => void;
}

export interface SelectedEntityQuickAction {
  id: string;
  label: string;
  description?: string;
  onClick: () => void;
}

export interface SelectedEntityIntelligence {
  id: string;
  label: string;
  type?: string;
  role?: string;
  meaning?: string;
  learningInsights?: string[];
  relationships?: Array<{
    id: string;
    label: string;
    direction: "incoming" | "outgoing" | "group" | "parent";
    relation: string;
    onNavigate?: () => void;
  }>;
  quickActions?: SelectedEntityQuickAction[];
}

export interface AnalyzeModel {
  title?: string;
  subtitle?: string;
  conceptType?: string;
  operation?: string;
  statusBadge?: string;
  metrics?: ContextMetric[];
  properties?: ContextProperty[];
  resultSummary?: string;
  contextAction?: ContextAction;
  selectedEntity?: SelectedEntityIntelligence;

  // Generic Interactive Parameter Controls
  hasInteractiveControls?: boolean;
  startParamLabel?: string;
  destParamLabel?: string;
  resultCardTitle?: string;
  // Backward compatibility
  isDijkstra?: boolean;
  startNodes?: string[];
  destNodes?: string[];
  selectedStart?: string;
  selectedDest?: string;
  onStartChange?: (val: string) => void;
  onDestChange?: (val: string) => void;
  onRunAction?: () => void;
  actionLabel?: string;
  resultPath?: string;
  resultDistance?: string | number;
  resultEdges?: number;

  stepperSteps?: StepperStep[];
  onSelectStep?: (idx: number) => void;
}

export interface ExplainModel {
  title?: string;
  explanation?: string;
  calculations?: string;
  insight?: string;
  whatChanged?: string;
  consequence?: string;
  onExplainDifferently?: (style: string) => void;
}

export interface PracticeModel {
  question?: string;
  options?: string[];
  selectedOption?: number | null;
  onSelectOption?: (idx: number) => void;
  onCheckAnswer?: () => void;
  feedback?: {
    isCorrect?: boolean;
    message?: string;
  } | null;
  onGenerateNewPractice?: () => void;
}

export interface OverlayDirectionalControls {
  canMove: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onResetAuto?: () => void;
  isOverridden?: boolean;
}

export interface SmartZeroContextualPanelProps {
  activeTab: PanelTabType;
  onTabChange: (tab: PanelTabType) => void;
  onClose: () => void;
  analyzeData?: AnalyzeModel;
  explainData?: ExplainModel;
  codeContext?: CodeContext;
  codeSolution?: {
    language?: string;
    code?: string;
    problem_summary?: string;
  };
  codeArtifact?: CodeArtifact | null;
  selectedLanguage?: SupportedLanguage;
  onSelectLanguage?: (lang: SupportedLanguage) => void;
  practiceData?: PracticeModel;
  capabilities?: readonly string[] | string[];
  overlayControls?: OverlayDirectionalControls;
  specializedEditor?: SpecializedElementEditorData | null;
  onApplySpecializedEdit?: (
    semanticId: string,
    elementType: string,
    nextProps: Record<string, any>,
  ) => void;
}

export type CognoraContextualPanelProps = SmartZeroContextualPanelProps;

export const DEFAULT_PANEL_CAPABILITIES: readonly PanelTabType[] = [
  "explain",
  "code",
  "analyze",
  "practice",
] as const;
