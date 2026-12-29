export type SupportedLanguage = "python" | "javascript" | "java" | "cpp";

export interface StepCodeContext {
  stepIndex: number; // 0-based
  title: string;
  explanation?: string;
  highlightLines: number[]; // 1-based line numbers in fullSource
  snippet: string; // Focused snippet for active step
  variables?: Record<string, string | number>;
  operationType?: string;
}

export interface CodeArtifact {
  lessonId: string;
  generationId?: string;
  concept: string;
  operation: string;
  language: SupportedLanguage;
  fullSource: string;
  stepContexts: StepCodeContext[];
  activeStepIndex: number;
  status: "READY" | "GENERATING" | "ERROR" | "UNAVAILABLE";
  error?: string;
  inputContext?: {
    prompt?: string;
    values?: any[];
    target?: any;
  };
  generatedAt: number;
}

export interface CodeGenerationInput {
  lessonId: string;
  concept: string;
  operation?: string;
  language?: SupportedLanguage;
  rawPrompt?: string;
  inputValues?: any[];
  targetValue?: any;
  stepsCount?: number;
  stepTitles?: string[];
  stepExplanations?: string[];
  activeStepIndex?: number;
}
