import type React from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { countAuthoritativeVisibleEntities } from "../../ai/scene-state";
import { isInternalIdentifierText } from "../../ai/visual-reasoning/text-sanitizer";
import {
  inspectCanvasSelection,
  navigateToRelatedElement,
} from "../../ai/inspector/contextual-inspector-engine";
import { resolveDomainModule } from "../../ai/domain-knowledge";
import { inspectSelectedEntity } from "../../ai/adaptation-engine";
import { UniversalConceptIntelligenceEngine } from "../../ai/universal-engine";
import type { AuthoritativeSemanticModel } from "../../ai/authoritative-model";
import type { LessonPlaybackController } from "../../ai/lesson-playback-controller";
import type { SelectedSemanticElement } from "../../ai/teaching-contract";

import type { AnalyzeModel, PanelTabType } from "../SmartZeroContextualPanel";

import type { TransformationLesson } from "./types";

export interface DeriveAnalyzeModelParams {
  excalidrawAPI: ExcalidrawImperativeAPI;
  transformationLesson: TransformationLesson | null;
  authoritativeModel: AuthoritativeSemanticModel | null;
  selectedContext: SelectedSemanticElement[];
  conceptModel: any;
  activeIndex: number;
  activeT: any;
  currentTopic: string | undefined;
  currentStepNum: number;
  totalStepsCount: number;
  currentMoment: any;
  currentMeta: any;
  derivedWhatChanged: string | undefined;
  stepperSteps: any[];
  selectedStartNode: string;
  selectedDestNode: string;
  setSelectedStartNode: React.Dispatch<React.SetStateAction<string>>;
  setSelectedDestNode: React.Dispatch<React.SetStateAction<string>>;
  setInspectedActionExplanation: React.Dispatch<
    React.SetStateAction<{ title: string; content: string } | null>
  >;
  setContextualTab: React.Dispatch<React.SetStateAction<PanelTabType>>;
  setIsContextualPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  playbackControllerRef: React.MutableRefObject<LessonPlaybackController | null>;
}

export function deriveAnalyzeModel({
  excalidrawAPI,
  transformationLesson,
  authoritativeModel,
  selectedContext,
  conceptModel,
  activeIndex,
  activeT,
  currentTopic,
  currentStepNum,
  totalStepsCount,
  currentMoment,
  currentMeta,
  derivedWhatChanged,
  stepperSteps,
  selectedStartNode,
  selectedDestNode,
  setSelectedStartNode,
  setSelectedDestNode,
  setInspectedActionExplanation,
  setContextualTab,
  setIsContextualPanelOpen,
  playbackControllerRef,
}: DeriveAnalyzeModelParams): AnalyzeModel | undefined {
  if (!transformationLesson) {
  if (selectedContext.length > 0 && excalidrawAPI && !excalidrawAPI.isDestroyed) {
    const sceneEls = excalidrawAPI.getSceneElements();
    const appSt = excalidrawAPI.getAppState();
    const selIds = appSt?.selectedElementIds || {};
    const selectedRaw = sceneEls.find((e) => !e.isDeleted && selIds[e.id]);
    if (selectedRaw) {
      const ctxInspect = inspectCanvasSelection(selectedRaw, sceneEls);
      return {
        title: `Selected: ${ctxInspect.displayName}`,
        subtitle: `${ctxInspect.registryDefinition?.displayName || ctxInspect.elementType}`,
        conceptType: ctxInspect.categoryLabel,
        operation: ctxInspect.purpose,
        statusBadge: "Canvas Selection",
        metrics: [
          { label: "Relationships", value: ctxInspect.relationships.length },
          { label: "Insights", value: ctxInspect.learningInsights.length },
        ],
        properties: ctxInspect.properties,
        resultSummary: ctxInspect.meaning,
        selectedEntity: {
          id: ctxInspect.elementId,
          label: ctxInspect.displayName,
          type: ctxInspect.elementType,
          role: ctxInspect.role,
          meaning: ctxInspect.meaning,
          learningInsights: ctxInspect.learningInsights,
          relationships: ctxInspect.relationships.map((r) => ({
            ...r,
            onNavigate: () => navigateToRelatedElement(excalidrawAPI, r.id),
          })),
          quickActions: ctxInspect.followUpPrompts.map((fp) => ({
            id: fp.id,
            label: fp.label,
            description: fp.question,
            onClick: () => {
              setInspectedActionExplanation({
                title: fp.label,
                content: `${ctxInspect.meaning} ${ctxInspect.purpose} ${ctxInspect.learningInsights.join(" ")}`,
              });
              setContextualTab("explain");
              setIsContextualPanelOpen(true);
            },
          })),
        },
      };
    }
  }
  return undefined;
}

const topic =
  currentTopic ||
  transformationLesson.lesson.topic ||
  transformationLesson.lesson.concept ||
  transformationLesson.lesson.title ||
  "Technical Concept";

const domainModule = resolveDomainModule(topic);

// Semantic Object Intelligence: Check if user has selected whiteboard elements
if (selectedContext.length > 0) {
  const first = selectedContext[0];
  const targetId = first.dslId || first.label;

  if (authoritativeModel && targetId) {
    const inspected = UniversalConceptIntelligenceEngine.inspectEntity(
      targetId,
      authoritativeModel,
      activeIndex,
    );
    if (inspected) {
      return {
        title: `Selected: ${inspected.label}`,
        subtitle: `${inspected.type}${
          inspected.role ? ` (${inspected.role})` : ""
        }`,
        conceptType: domainModule.domain,
        operation: `Step ${currentStepNum} semantic state inspection`,
        statusBadge: inspected.state
          ? `State: ${inspected.state}`
          : `Entity: ${inspected.label || inspected.id}`,
        metrics: [
          ...(inspected.value !== undefined
            ? [{ label: "Value", value: String(inspected.value) }]
            : []),
          {
            label: "Inbound Links",
            value: inspected.incomingConnections.length,
          },
          {
            label: "Outbound Links",
            value: inspected.outgoingConnections.length,
          },
        ],
        properties: [
          ...inspected.incomingConnections.map((c, i) => ({
            label: `Inbound ${i + 1}`,
            value: `${(c as any).fromLabel || c.from} (${c.type})`,
          })),
          ...inspected.outgoingConnections.map((c, i) => ({
            label: `Outbound ${i + 1}`,
            value: `${(c as any).toLabel || c.to} (${c.type})`,
          })),
          ...inspected.invariants.map((inv, i) => ({
            label: `Invariant ${i + 1}`,
            value: inv,
          })),
        ],
        resultSummary: `Preserves semantic invariants for ${inspected.label}`,
        selectedEntity: {
          id: inspected.id,
          label: inspected.label,
          type: inspected.type,
          role: inspected.role,
          quickActions: [
            {
              id: "why",
              label: "Why is this here?",
              description: `Explain why ${inspected.label} is positioned here in Step ${currentStepNum}`,
              onClick: () => {
                const whyResult = UniversalConceptIntelligenceEngine.getWhy(
                  activeIndex,
                  authoritativeModel,
                );
                const text = whyResult
                  ? `${whyResult.primaryCause}. Goal: ${whyResult.goalAdvanced}. ${whyResult.causalChainSummary}`
                  : `${inspected.label} serves as an authoritative ${
                      inspected.role || inspected.type
                    } in step "${
                      activeT?.title || `Step ${currentStepNum}`
                    }".`;
                setInspectedActionExplanation({
                  title: `Why is ${inspected.label} here?`,
                  content: text,
                });
                setContextualTab("explain");
                setIsContextualPanelOpen(true);
              },
            },
            {
              id: "what-does-it-do",
              label: "What does this do?",
              description: `Understand the semantic role of ${inspected.label}`,
              onClick: () => {
                const text = `${inspected.label} acts as ${
                  inspected.role || inspected.type
                }. Connected to ${
                  inspected.incomingConnections.length
                } inbound and ${
                  inspected.outgoingConnections.length
                } outbound elements. State: ${
                  inspected.state || "active"
                }.`;
                setInspectedActionExplanation({
                  title: `Role of ${inspected.label}`,
                  content: text,
                });
                setContextualTab("explain");
                setIsContextualPanelOpen(true);
              },
            },
            {
              id: "what-changed",
              label: "What changed?",
              description: `Inspect what changed in Step ${currentStepNum}`,
              onClick: () => {
                const diffExp =
                  UniversalConceptIntelligenceEngine.getWhatChanged(
                    activeIndex,
                    authoritativeModel,
                  );
                const text = diffExp
                  ? `${diffExp.whatChanged}. Why: ${diffExp.whyChanged}`
                  : derivedWhatChanged ||
                    `Step ${currentStepNum} transitioned the concept.`;
                setInspectedActionExplanation({
                  title: `What changed in Step ${currentStepNum}?`,
                  content: text,
                });
                setContextualTab("explain");
                setIsContextualPanelOpen(true);
              },
            },
            {
              id: "what-if-remove",
              label: "What if I remove it?",
              description: `Simulate what happens if ${inspected.label} is altered or removed`,
              onClick: () => {
                const result =
                  UniversalConceptIntelligenceEngine.evaluateWhatIf(
                    {
                      targetEntityId: inspected.id,
                      propertyKey: "state",
                      hypotheticalValue: "eliminated",
                      description: `Remove ${inspected.label}`,
                    },
                    activeIndex,
                    authoritativeModel,
                  );
                const consequences =
                  result.consequences.length > 0
                    ? result.consequences.join(". ")
                    : `Altering ${inspected.label} disrupts downstream dependencies.`;
                const violations =
                  result.invariantViolations.length > 0
                    ? ` Violated invariants: ${result.invariantViolations
                        .map((v) => v.statement)
                        .join("; ")}.`
                    : "";
                setInspectedActionExplanation({
                  title: `What if ${inspected.label} is removed?`,
                  content: `${consequences}${violations}`,
                });
                setContextualTab("explain");
                setIsContextualPanelOpen(true);
              },
            },
          ],
        },
        stepperSteps,
        onSelectStep: (idx) => {
          playbackControllerRef.current?.seek(idx, true);
        },
      };
    }
  }

  if (selectedContext.length > 0 && excalidrawAPI && !excalidrawAPI.isDestroyed) {
    const sceneEls = excalidrawAPI.getSceneElements();
    const appSt = excalidrawAPI.getAppState();
    const selIds = appSt?.selectedElementIds || {};
    const selectedRaw = sceneEls.find((e) => !e.isDeleted && selIds[e.id]);
    if (selectedRaw) {
      const ctxInspect = inspectCanvasSelection(selectedRaw, sceneEls, {
        stepIndex: activeIndex,
        stepTitle: activeT?.title,
        stepExplanation: activeT?.explanation,
      });
      return {
        title: `Selected: ${ctxInspect.displayName}`,
        subtitle: `${ctxInspect.registryDefinition?.displayName || ctxInspect.elementType}`,
        conceptType: ctxInspect.categoryLabel,
        operation: ctxInspect.purpose,
        statusBadge: `Step ${currentStepNum} of ${totalStepsCount}`,
        metrics: [
          { label: "Relationships", value: ctxInspect.relationships.length },
          { label: "Insights", value: ctxInspect.learningInsights.length },
        ],
        properties: ctxInspect.properties,
        resultSummary: ctxInspect.meaning,
        selectedEntity: {
          id: ctxInspect.elementId,
          label: ctxInspect.displayName,
          type: ctxInspect.elementType,
          role: ctxInspect.role,
          meaning: ctxInspect.meaning,
          learningInsights: ctxInspect.learningInsights,
          relationships: ctxInspect.relationships.map((r) => ({
            ...r,
            onNavigate: () => navigateToRelatedElement(excalidrawAPI, r.id),
          })),
          quickActions: ctxInspect.followUpPrompts.map((fp) => ({
            id: fp.id,
            label: fp.label,
            description: fp.question,
            onClick: () => {
              setInspectedActionExplanation({
                title: fp.label,
                content: `${ctxInspect.purpose} ${ctxInspect.learningInsights.join(" ")}`,
              });
              setContextualTab("explain");
              setIsContextualPanelOpen(true);
            },
          })),
        },
      };
    }
  }

  if (conceptModel && targetId) {
    const inspected = inspectSelectedEntity(
      targetId,
      conceptModel,
      activeIndex,
    );
    if (inspected) {
      return {
        title: `Selected: ${inspected.label}`,
        subtitle: `${inspected.type}${
          inspected.role ? ` (${inspected.role})` : ""
        }`,
        conceptType: domainModule.domain,
        operation: inspected.purposeInCurrentStep,
        statusBadge: inspected.state
          ? `State: ${inspected.state}`
          : `Entity: ${inspected.id}`,
        metrics: [
          ...(inspected.value !== undefined
            ? [{ label: "Value", value: String(inspected.value) }]
            : []),
          {
            label: "Inbound Links",
            value: inspected.incomingConnections.length,
          },
          {
            label: "Outbound Links",
            value: inspected.outgoingConnections.length,
          },
        ],
        properties: [
          ...inspected.incomingConnections.map((c, i) => ({
            label: `Inbound ${i + 1}`,
            value: `${c.fromId} (${c.type})`,
          })),
          ...inspected.outgoingConnections.map((c, i) => ({
            label: `Outbound ${i + 1}`,
            value: `${c.toId} (${c.type})`,
          })),
        ],
        resultSummary:
          inspected.nextChangeSummary ||
          "Entity remains stable in subsequent transformations.",
        selectedEntity: {
          id: inspected.id,
          label: inspected.label,
          type: inspected.type,
          role: inspected.role,
          quickActions: [
            {
              id: "why",
              label: "Why is this here?",
              description: `Why ${inspected.label} is in step ${currentStepNum}`,
              onClick: () => {
                setInspectedActionExplanation({
                  title: `Why is ${inspected.label} here?`,
                  content: inspected.purposeInCurrentStep,
                });
                setContextualTab("explain");
                setIsContextualPanelOpen(true);
              },
            },
            {
              id: "what-does-it-do",
              label: "What does this do?",
              description: `Role of ${inspected.label}`,
              onClick: () => {
                setInspectedActionExplanation({
                  title: `Role of ${inspected.label}`,
                  content: `${inspected.label} is a ${
                    inspected.role || inspected.type
                  }. State: ${inspected.state || "active"}.`,
                });
                setContextualTab("explain");
                setIsContextualPanelOpen(true);
              },
            },
            {
              id: "what-changed",
              label: "What changed?",
              description: `What changed in this step`,
              onClick: () => {
                setInspectedActionExplanation({
                  title: `What changed?`,
                  content:
                    derivedWhatChanged || inspected.purposeInCurrentStep,
                });
                setContextualTab("explain");
                setIsContextualPanelOpen(true);
              },
            },
            {
              id: "what-if-remove",
              label: "What if I remove it?",
              description: `What if ${inspected.label} is removed`,
              onClick: () => {
                setInspectedActionExplanation({
                  title: `What if ${inspected.label} is removed?`,
                  content: `Removing ${inspected.label} invalidates current step transformations and breaks reference integrity.`,
                });
                setContextualTab("explain");
                setIsContextualPanelOpen(true);
              },
            },
          ],
        },
        stepperSteps,
        onSelectStep: (idx) => {
          playbackControllerRef.current?.seek(idx, true);
        },
      };
    }
  }
}

// Read attached inspectorData if provided
const explicitInspector = (activeT as any)?.inspectorData;

// Build or infer current concept state
const baseState = transformationLesson.timeline?.states[activeIndex] || {
  stateIndex: activeIndex,
  name: activeT?.title || `State ${currentStepNum}`,
  activeEntityIds: [],
  activeRelationshipIds: [],
};
const momentFocusIds =
  (currentMoment?.semanticFocus as any)?.entityIds ??
  (currentMoment as any)?.focusEntityIds;
const highlightIds =
  Array.isArray(momentFocusIds) && momentFocusIds.length > 0
    ? momentFocusIds
    : Array.isArray((activeT as any)?.highlights) &&
        (activeT as any).highlights.length > 0
      ? (activeT as any).highlights
      : undefined;
const liveElements =
  excalidrawAPI && typeof excalidrawAPI.getSceneElements === "function"
    ? excalidrawAPI.getSceneElements()
    : undefined;
const currentState = {
  ...(baseState as any),
  stateIndex: activeIndex,
  ...(liveElements ? { liveElements } : {}),
  ...(highlightIds ? { activeEntityIds: highlightIds } : {}),
};

// Extract dynamic inspector metrics via Domain Knowledge or fallback
const extracted =
  explicitInspector ||
  domainModule.extractInspectorData(currentState as any, activeT as any);

const authoritativeVisibleCount = countAuthoritativeVisibleEntities(
  transformationLesson.timeline?.states[activeIndex],
  liveElements,
);
const normalizedMetrics = (extracted.metrics || []).map((m: any) => {
  if (
    m?.label === "Visible Elements" &&
    authoritativeVisibleCount > 0 &&
    Number(m.value) !== authoritativeVisibleCount
  ) {
    return { ...m, value: authoritativeVisibleCount };
  }
  if (
    m?.label === "Current Focus" &&
    typeof m.value === "string" &&
    isInternalIdentifierText(m.value)
  ) {
    return {
      ...m,
      value: currentMoment?.title || activeT?.title || "Active Element",
    };
  }
  return m;
});

const cleanNodeLabels = (
  authoritativeModel
    ? authoritativeModel.world.entities.map((e) => e.label || e.id)
    : Array.from(
        transformationLesson?.timeline?.states[
          activeIndex
        ]?.graph.entities.values() || [],
      ).map((e) => e.label || e.id)
).filter((lbl) => !isInternalIdentifierText(lbl));

return {
  title: transformationLesson.lesson.title || "Lesson Analysis",
  subtitle:
    transformationLesson.lesson.concept ||
    `${domainModule.name} — Step-by-step state inspection`,
  conceptType: domainModule.domain,
  operation:
    currentMoment?.title ||
    currentMeta?.title ||
    extracted.operation ||
    activeT?.title ||
    `Step ${currentStepNum}: Overview`,
  statusBadge: `Step ${currentStepNum} of ${totalStepsCount}`,
  metrics: normalizedMetrics,
  properties: extracted.properties || [],
  resultSummary: extracted.resultSummary || activeT?.explanation,
  hasInteractiveControls:
    extracted.hasInteractiveControls ||
    Boolean((activeT as any)?.interactiveControls),
  contextAction: extracted.contextAction,
  startNodes: cleanNodeLabels,
  destNodes: cleanNodeLabels.slice().reverse(),
  selectedStart: selectedStartNode,
  selectedDest: selectedDestNode,
  onStartChange: setSelectedStartNode,
  onDestChange: setSelectedDestNode,
  onRunAction: () => {
    playbackControllerRef.current?.seek(totalStepsCount - 1, true);
  },
  actionLabel: "Execute Transformation",
  stepperSteps,
  onSelectStep: (idx) => {
    playbackControllerRef.current?.seek(idx, true);
  },
};
}
