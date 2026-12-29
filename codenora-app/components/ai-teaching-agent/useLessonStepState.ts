import { useCallback, useEffect, useMemo, useRef } from "react";
import type React from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { VisualElementRegistry } from "../../ai/visual-elements/element-registry";
import {
  applySpecializedElementEdit,
  getSemanticKey,
  persistActiveLessonSession,
} from "../../ai/canvas-semantic-sync";
import { createSemanticSnapshot } from "../../ai/semantic-canvas";
import type { SemanticElementSnapshot } from "../../ai/semantic-canvas";
import { extractConceptModelFromVisualLesson } from "../../ai/concept-intelligence";
import { ExplanationEngine } from "../../ai/explanation-engine";
import type { VoiceExplanationEngine } from "../../ai/voice/voice-explanation-engine";
import type { VoiceExplanationContext } from "../../ai/voice/voice-contract";
import type { AuthoritativeSemanticModel } from "../../ai/authoritative-model";
import type { SelectedSemanticElement } from "../../ai/teaching-contract";

import type { SpecializedElementEditorData } from "../SpecializedElementEditor";

import type { ChatMessage, TransformationLesson } from "./types";

export interface UseLessonStepStateParams {
  excalidrawAPI: ExcalidrawImperativeAPI;
  getOwnerDoc: () => Document;
  transformationLesson: TransformationLesson | null;
  transformationLessonRef: React.MutableRefObject<TransformationLesson | null>;
  authoritativeModelRef: React.MutableRefObject<AuthoritativeSemanticModel | null>;
  messages: ChatMessage[];
  selectedContext: SelectedSemanticElement[];
  canvasEditRevision: number;
  setCanvasEditRevision: React.Dispatch<React.SetStateAction<number>>;
  previousCanvasElementsRef: React.MutableRefObject<readonly any[]>;
  previousSnapshotRef: React.MutableRefObject<
    Map<string, SemanticElementSnapshot>
  >;
  voiceEngineRef: React.MutableRefObject<VoiceExplanationEngine>;
}

export function useLessonStepState({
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
}: UseLessonStepStateParams) {
const currentTopic = transformationLesson?.topic ?? undefined;

// Step calculations for Timeline and Contextual Panel
const totalStepsCount = transformationLesson?.timeline
  ? transformationLesson.timeline.states.length
  : transformationLesson
  ? transformationLesson.lesson.transformations.length
  : 1;

const currentStepNum = transformationLesson
  ? Math.max(1, transformationLesson.currentTransformationIndex + 1)
  : 1;

const canPrev = currentStepNum > 1;
const canNext = currentStepNum < totalStepsCount;

const currentMoment =
  transformationLesson?.timeline?.moments?.[
    transformationLesson.currentTransformationIndex
  ];

const currentMeta = transformationLesson?.timeline
  ? transformationLesson.timeline.meta[
      transformationLesson.currentTransformationIndex
    ]
  : undefined;

const rawStepTitle =
  currentMoment?.title ||
  currentMeta?.title ||
  (transformationLesson && transformationLesson.currentTransformationIndex > 0
    ? transformationLesson.lesson.transformations[
        transformationLesson.currentTransformationIndex - 1
      ]?.title || ""
    : transformationLesson?.lesson.title || "Initial State");

const currentStepTitle = ExplanationEngine.scrubMetadata(rawStepTitle);

const rawExplanation =
  currentMoment?.explanation ||
  currentMeta?.explanation ||
  (transformationLesson && transformationLesson.currentTransformationIndex > 0
    ? transformationLesson.lesson.transformations[
        transformationLesson.currentTransformationIndex - 1
      ]?.explanation || ""
    : transformationLesson?.lesson.concept
    ? `${transformationLesson.lesson.concept}: Initial state`
    : "Initial state of the verified concept.");

const currentExplanation = ExplanationEngine.scrubMetadata(rawExplanation);

const currentCalculations =
  currentMeta?.calculations ||
  (transformationLesson &&
  transformationLesson.currentTransformationIndex >= 0 &&
  transformationLesson.lesson.transformations[
    transformationLesson.currentTransformationIndex
  ]?.codeContext?.language
    ? `Step ${currentStepNum} of ${totalStepsCount}`
    : undefined);

const currentInsight =
  currentMeta?.insight ||
  (transformationLesson &&
  transformationLesson.currentTransformationIndex >= 0
    ? transformationLesson.lesson.transformations[
        transformationLesson.currentTransformationIndex
      ]?.explanation
    : undefined);

// Authoritative Voice Explanation Context Builder
const buildCurrentVoiceContext =
  useCallback((): VoiceExplanationContext | null => {
    const lastAssistantMsg = [...messages]
      .reverse()
      .find((m) => m.role === "assistant");

    if (!transformationLesson) {
      if (lastAssistantMsg) {
        return {
          lessonId: "chat-answer",
          transformationId: "t-0",
          stepIndex: 0,
          totalSteps: 1,
          title: lastAssistantMsg.topic || "Explanation",
          explanation: lastAssistantMsg.content,
          answerText: lastAssistantMsg.content,
          topic: lastAssistantMsg.topic || "Concept",
          concept: lastAssistantMsg.topic || "Concept",
        };
      }
      return null;
    }

    const trans = transformationLesson.lesson.transformations || [];
    const safeIdx = Math.min(
      Math.max(0, transformationLesson.currentTransformationIndex),
      Math.max(0, trans.length - 1),
    );
    const activeT = trans[safeIdx] || null;

    return {
      lessonId: transformationLesson.lessonId,
      transformationId: activeT?.id || `t-${currentStepNum}`,
      stepIndex: currentStepNum,
      totalSteps: totalStepsCount,
      title: currentStepTitle || activeT?.title || `Step ${currentStepNum}`,
      explanation:
        currentExplanation ||
        (safeIdx === 0
          ? `Here is the initial empty state for ${
              transformationLesson.topic || currentTopic || "the concept"
            }.`
          : ""),
      calculations: currentCalculations,
      insight: currentInsight,
      answerText: lastAssistantMsg?.content,
      topic: transformationLesson.topic || currentTopic,
      concept: transformationLesson.topic || currentTopic,
      semanticFocus: currentTopic,
    };
  }, [
    transformationLesson,
    messages,
    currentStepNum,
    totalStepsCount,
    currentStepTitle,
    currentExplanation,
    currentCalculations,
    currentInsight,
    currentTopic,
  ]);

const specializedEditorData: SpecializedElementEditorData | null = useMemo(() => {
  if (!excalidrawAPI || excalidrawAPI.isDestroyed || selectedContext.length === 0) {
    return null;
  }
  const sceneEls = excalidrawAPI.getSceneElements();
  const appSt = excalidrawAPI.getAppState();
  const selIds = appSt?.selectedElementIds || {};
  const selectedRaw = sceneEls.find((e) => !e.isDeleted && selIds[e.id]);
  if (!selectedRaw) return null;

  const semKey = getSemanticKey(selectedRaw);
  const primary =
    sceneEls.find(
      (e) =>
        !e.isDeleted &&
        getSemanticKey(e) === semKey &&
        e.customData?.subId === "container",
    ) ||
    sceneEls.find(
      (e) =>
        !e.isDeleted &&
        getSemanticKey(e) === semKey &&
        Boolean(e.customData?.visualElementType),
    ) ||
    selectedRaw;

  const elType =
    (primary.customData?.visualElementType as string | undefined) ||
    (primary.customData?.role === "table" && primary.customData?.tableVariant
      ? `table_${String(primary.customData.tableVariant)}`
      : primary.customData?.role === "chart" && primary.customData?.chartType
      ? `chart_${String(primary.customData.chartType)}`
      : undefined);

  if (!elType || !VisualElementRegistry.has(elType)) {
    return null;
  }
  const def = VisualElementRegistry.get(elType)!;
  const props =
    (primary.customData?.visualProps as Record<string, any> | undefined) || {
      title: primary.customData?.tableName,
      tableName: primary.customData?.tableName,
      columns: primary.customData?.columns,
      rows: primary.customData?.rows,
      highlightRowIndex: primary.customData?.highlightRowIndex,
      highlightColIndex: primary.customData?.highlightColIndex,
    };
  return {
    semanticId: semKey,
    elementType: elType,
    displayName: def.displayName,
    props,
  };
}, [excalidrawAPI, selectedContext, canvasEditRevision]);

const handleApplySpecializedEdit = useCallback(
  (semanticId: string, elementType: string, nextProps: Record<string, any>) => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
    const res = applySpecializedElementEdit({
      excalidrawAPI,
      semanticId,
      elementType,
      nextProps,
      timeline: transformationLessonRef.current?.timeline,
      authoritativeModel: authoritativeModelRef.current,
      currentIndex:
        transformationLessonRef.current?.currentTransformationIndex ?? 0,
    });
    if (res.success) {
      previousCanvasElementsRef.current = res.elements;
      previousSnapshotRef.current = createSemanticSnapshot(res.elements);
      setCanvasEditRevision((v) => v + 1);
      persistActiveLessonSession(getOwnerDoc().defaultView, {
        lesson: transformationLessonRef.current?.lesson ?? null,
        currentIndex:
          transformationLessonRef.current?.currentTransformationIndex ?? 0,
        elements: res.elements,
        overrides: transformationLessonRef.current?.timeline?.manualOverrides,
      });
    }
  },
  [excalidrawAPI, getOwnerDoc],
);

const handlePlayVoice = useCallback(() => {
  const context = buildCurrentVoiceContext();
  if (!context) {
    return;
  }
  voiceEngineRef.current.play(context);
}, [buildCurrentVoiceContext]);

const handlePauseVoice = useCallback(() => {
  voiceEngineRef.current.pause();
}, []);

const handleResumeVoice = useCallback(() => {
  voiceEngineRef.current.resume();
}, []);

const handleStopVoice = useCallback(() => {
  voiceEngineRef.current.stop();
}, []);

const handleReplayVoice = useCallback(() => {
  const context = buildCurrentVoiceContext();
  if (context) {
    voiceEngineRef.current.replay();
  }
}, [buildCurrentVoiceContext]);

const buildCurrentVoiceContextRef = useRef(buildCurrentVoiceContext);
buildCurrentVoiceContextRef.current = buildCurrentVoiceContext;

// Synchronize voice with transformation steps: invalidate speech when step changes
useEffect(() => {
  if (transformationLesson) {
    const context = buildCurrentVoiceContextRef.current();
    voiceEngineRef.current.onTransformationChange(context);
  }
}, [
  transformationLesson?.lessonId,
  transformationLesson?.currentTransformationIndex,
]);

// Stepper steps for AnalyzeModel
const stepperSteps = transformationLesson?.timeline
  ? transformationLesson.timeline.meta.map((m, idx) => ({
      stepNumber: idx + 1,
      title: m.title,
      isCompleted: transformationLesson.currentTransformationIndex > idx,
      isActive: transformationLesson.currentTransformationIndex === idx,
      isPending: transformationLesson.currentTransformationIndex < idx,
    }))
  : transformationLesson
  ? transformationLesson.lesson.transformations.map((t, idx) => ({
      stepNumber: idx + 1,
      title: t.title,
      isCompleted: transformationLesson.currentTransformationIndex > idx,
      isActive: transformationLesson.currentTransformationIndex === idx,
      isPending: transformationLesson.currentTransformationIndex < idx,
    }))
  : [];

const conceptModel = useMemo(() => {
  if (!transformationLesson) {
    return null;
  }
  return extractConceptModelFromVisualLesson(transformationLesson.lesson);
}, [transformationLesson]);

  return {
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
  };
}
