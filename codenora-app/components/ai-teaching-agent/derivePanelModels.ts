import type React from "react";

import {
  deriveWhatChangedExplanation,
  derivePracticeItem,
} from "../../ai/adaptation-engine";
import { recordInteraction } from "../../ai/learner-model";
import type { LearnerSession } from "../../ai/learner-model";
import { UniversalConceptIntelligenceEngine } from "../../ai/universal-engine";
import { CodeArtifactService } from "../../ai/code-generation/code-artifact-service";
import type {
  CodeArtifact,
  SupportedLanguage,
} from "../../ai/code-generation/code-artifact-service";
import type { AuthoritativeSemanticModel } from "../../ai/authoritative-model";
import type { CodeContext } from "../../ai/visual-dsl";

import type { ExplainModel, PracticeModel } from "../SmartZeroContextualPanel";

import type { TransformationLesson } from "./types";

export function deriveWhatChangedText(params: {
  transformationLesson: TransformationLesson | null;
  authoritativeModel: AuthoritativeSemanticModel | null;
  activeIndex: number;
  activeT: any;
}): string | undefined {
  const { transformationLesson, authoritativeModel, activeIndex, activeT } = params;
const fromSceneState =
  activeIndex > 0
    ? transformationLesson?.timeline?.states[activeIndex - 1]
    : undefined;
const toSceneState = transformationLesson?.timeline?.states[activeIndex];

const derivedWhatChanged = authoritativeModel
  ? UniversalConceptIntelligenceEngine.getWhatChanged(
      activeIndex,
      authoritativeModel,
    )?.whatChanged
  : activeT
  ? deriveWhatChangedExplanation(activeT as any, fromSceneState, toSceneState)
  : undefined;
  return derivedWhatChanged;
}

export function deriveExplainModel(params: {
  inspectedActionExplanation: { title: string; content: string } | null;
  currentStepTitle: string;
  currentTopic: string | undefined;
  currentStepNum: number;
  currentExplanation: string;
  currentCalculations: string | undefined;
  currentInsight: string | undefined;
  derivedWhatChanged: string | undefined;
  activeT: any;
}): ExplainModel {
  const {
    inspectedActionExplanation,
    currentStepTitle,
    currentTopic,
    currentStepNum,
    currentExplanation,
    currentCalculations,
    currentInsight,
    derivedWhatChanged,
    activeT,
  } = params;
const explainData: ExplainModel = {
  title:
    inspectedActionExplanation?.title ||
    currentStepTitle ||
    (currentTopic
      ? `${currentTopic} (Step ${currentStepNum})`
      : "Visual Explanation"),
  explanation:
    inspectedActionExplanation?.content ||
    currentExplanation ||
    "Ask any educational question below to start a step-by-step visual lesson.",
  calculations: currentCalculations,
  insight: currentInsight,
  whatChanged: derivedWhatChanged,
  consequence: (activeT as any)?.consequence || (activeT as any)?.effect,
};
  return explainData;
}

export function derivePracticeModel(params: {
  transformationLesson: TransformationLesson | null;
  authoritativeModel: AuthoritativeSemanticModel | null;
  conceptModel: any;
  activeIndex: number;
  selectedPracticeOption: number | null;
  setSelectedPracticeOption: React.Dispatch<React.SetStateAction<number | null>>;
  practiceFeedback: { isCorrect?: boolean; message?: string } | null;
  setPracticeFeedback: React.Dispatch<
    React.SetStateAction<{ isCorrect?: boolean; message?: string } | null>
  >;
  learnerSessionRef: React.MutableRefObject<LearnerSession>;
}): PracticeModel | undefined {
  const {
    transformationLesson,
    authoritativeModel,
    conceptModel,
    activeIndex,
    selectedPracticeOption,
    setSelectedPracticeOption,
    practiceFeedback,
    setPracticeFeedback,
    learnerSessionRef,
  } = params;
if (!transformationLesson) {
  return undefined;
}

if (authoritativeModel) {
  const quiz = UniversalConceptIntelligenceEngine.getPracticeQuiz(
    activeIndex,
    authoritativeModel,
  );
  return {
    question: quiz.question,
    options: quiz.options,
    selectedOption: selectedPracticeOption,
    onSelectOption: (idx: number) => {
      setSelectedPracticeOption(idx);
      setPracticeFeedback(null);
    },
    onCheckAnswer: () => {
      if (selectedPracticeOption === null) {
        return;
      }
      const isCorrect = selectedPracticeOption === quiz.correctIndex;
      setPracticeFeedback({
        isCorrect,
        message: isCorrect
          ? quiz.explanation
          : `Not quite. ${quiz.explanation}`,
      });
      if (learnerSessionRef.current) {
        recordInteraction(learnerSessionRef.current, {
          action: "practice_submit",
          stepIndex: activeIndex,
          details: { isCorrect, selectedOption: selectedPracticeOption },
        });
      }
    },
    feedback: practiceFeedback,
    onGenerateNewPractice: () => {
      setSelectedPracticeOption(null);
      setPracticeFeedback(null);
    },
  };
}

if (!conceptModel) {
  return undefined;
}
const item = derivePracticeItem(conceptModel, activeIndex);

return {
  question: item.question,
  options: item.options,
  selectedOption: selectedPracticeOption,
  onSelectOption: (idx: number) => {
    setSelectedPracticeOption(idx);
    setPracticeFeedback(null);
  },
  onCheckAnswer: () => {
    if (selectedPracticeOption === null) {
      return;
    }
    const isCorrect = selectedPracticeOption === item.correctIndex;
    setPracticeFeedback({
      isCorrect,
      message: isCorrect
        ? `Correct! ${item.explanation}`
        : `Not quite. ${item.explanation}`,
    });
    if (learnerSessionRef.current) {
      recordInteraction(learnerSessionRef.current, {
        action: "practice_submit",
        stepIndex: activeIndex,
        details: { isCorrect, selectedOption: selectedPracticeOption },
      });
    }
  },
  feedback: practiceFeedback,
  onGenerateNewPractice: () => {
    setSelectedPracticeOption(null);
    setPracticeFeedback(null);
  },
};
}

export function deriveActiveCodeArtifact(params: {
  transformationLesson: TransformationLesson | null;
  authoritativeModel: AuthoritativeSemanticModel | null;
  selectedCodeLanguage: SupportedLanguage;
  currentTopic: string | undefined;
}): CodeArtifact | null {
  const {
    transformationLesson,
    authoritativeModel,
    selectedCodeLanguage,
    currentTopic,
  } = params;
if (!transformationLesson) {
  return null;
}
const lesson = transformationLesson.lesson;
const trans = lesson.transformations || [];
const activeStepIdx = Math.max(
  0,
  Math.min(
    transformationLesson.currentTransformationIndex,
    Math.max(0, trans.length - 1),
  ),
);

// Derive concept & operation
const concept =
  authoritativeModel?.concept ||
  lesson.concept ||
  lesson.title ||
  "Algorithm";
const operation =
  trans[activeStepIdx]?.title ||
  trans[activeStepIdx]?.operations?.[0]?.type ||
  "Execution Step";

// Extract user inputs if available
const entities = authoritativeModel?.world?.entities;
const inputValues = entities
  ? Array.from(entities.values())
      .map((e) => (e as any).value ?? (e as any).label)
      .filter((v) => v !== undefined)
  : undefined;

return CodeArtifactService.getOrGenerateArtifact({
  lessonId: lesson.id || "current-lesson",
  concept,
  operation,
  language: selectedCodeLanguage,
  rawPrompt: currentTopic || lesson.title,
  inputValues,
  stepsCount: trans.length,
  stepTitles: trans.map((t) => t.title),
  stepExplanations: trans.map((t) => t.explanation),
  activeStepIndex: activeStepIdx,
});
}

export function deriveCurrentCodeContext(params: {
  activeCodeArtifact: CodeArtifact | null;
  transformationLesson: TransformationLesson | null;
}): CodeContext | undefined {
  const { activeCodeArtifact, transformationLesson } = params;
if (activeCodeArtifact) {
  const activeStep =
    activeCodeArtifact.stepContexts[activeCodeArtifact.activeStepIndex];
  return {
    language: activeCodeArtifact.language,
    code: activeCodeArtifact.fullSource,
    highlightLines: activeStep?.highlightLines || [],
    explanation: activeStep?.explanation,
  };
}
if (transformationLesson) {
  const trans = transformationLesson.lesson.transformations || [];
  const safeIdx = Math.min(
    Math.max(0, transformationLesson.currentTransformationIndex),
    Math.max(0, trans.length - 1),
  );
  const activeT = trans[safeIdx] || null;
  if (activeT?.codeContext) {
    return activeT.codeContext;
  }
  if (transformationLesson.lesson.codeContexts) {
    if (Array.isArray(transformationLesson.lesson.codeContexts)) {
      return transformationLesson.lesson.codeContexts[0];
    }
    const firstKey = Object.keys(
      transformationLesson.lesson.codeContexts,
    )[0];
    return firstKey
      ? transformationLesson.lesson.codeContexts[firstKey]
      : undefined;
  }
}
return undefined;
}
