/**
 * Conceptual Milestone Construction, Merging, and Quality Scoring
 */

import type { VisualAction } from "../visual-dsl";
import type {
  ConceptualMilestone,
  ConceptualRole,
  GranularityLevel,
  RawProposalStep,
  TransformationQualityMetrics,
} from "./types";

/**
 * Creates an initial milestone from a classified step.
 */
export function createInitialMilestone(stepInfo: {
  raw: RawProposalStep;
  index: number;
  title: string;
  explanation: string;
  role: ConceptualRole;
  affectedEntities: string[];
  primaryEntity?: string;
  createdEntities: string[];
  hasCompositeAction: boolean;
  isHighlightOnly: boolean;
  isPureBookkeeping: boolean;
  causalSource?: string;
  causalTarget?: string;
  isProtocolMessage?: boolean;
}): ConceptualMilestone {
  const learningValueScore = calculateLearningValueScore({
    role: stepInfo.role,
    title: stepInfo.title,
    explanation: stepInfo.explanation,
    affectedEntities: stepInfo.affectedEntities,
    createdEntities: stepInfo.createdEntities,
    operationsCount: (stepInfo.raw.operations || []).length,
    isProtocolMessage: stepInfo.isProtocolMessage,
  });

  return {
    title: stepInfo.title,
    explanation: stepInfo.explanation,
    operations: [...(stepInfo.raw.operations || [])],
    visual_actions: [...(stepInfo.raw.visual_actions || [])],
    calculations: stepInfo.raw.calculations,
    insight: stepInfo.raw.insight,
    conceptualRole: stepInfo.role,
    affectedEntities: [...stepInfo.affectedEntities],
    primaryEntity: stepInfo.primaryEntity,
    createdEntities: [...stepInfo.createdEntities],
    causalSource: stepInfo.causalSource,
    causalTarget: stepInfo.causalTarget,
    isProtocolMessage: stepInfo.isProtocolMessage,
    absorbedStepsCount: 1,
    learningValueScore,
    preconditions: stepInfo.raw.preconditions
      ? [...stepInfo.raw.preconditions]
      : undefined,
    postconditions: stepInfo.raw.postconditions
      ? [...stepInfo.raw.postconditions]
      : undefined,
    decision: stepInfo.raw.decision,
    stateType: stepInfo.raw.stateType,
    persistence: stepInfo.raw.persistence,
    causalRole: stepInfo.raw.causalRole,
    invariants: stepInfo.raw.invariants
      ? [...stepInfo.raw.invariants]
      : undefined,
    failureContext: stepInfo.raw.failureContext,
    recoveryContext: stepInfo.raw.recoveryContext,
    counterfactual: stepInfo.raw.counterfactual,
    codeContext: stepInfo.raw.codeContext,
    codeSnippet: stepInfo.raw.codeSnippet || stepInfo.raw.codeContext?.code,
    codeLanguage:
      stepInfo.raw.codeLanguage || stepInfo.raw.codeContext?.language,
  };
}

/**
 * Merges a step into an existing milestone.
 */
export function mergeStepIntoMilestone(
  milestone: ConceptualMilestone,
  step: {
    raw: RawProposalStep;
    index: number;
    title: string;
    explanation: string;
    role: ConceptualRole;
    affectedEntities: string[];
    primaryEntity?: string;
    createdEntities: string[];
    hasCompositeAction: boolean;
    isHighlightOnly: boolean;
    isPureBookkeeping: boolean;
    causalSource?: string;
    causalTarget?: string;
    isProtocolMessage?: boolean;
  },
): ConceptualMilestone {
  // 1. Combine operations
  const operations = [
    ...(milestone.operations || []),
    ...(step.raw.operations || []),
  ];

  // 2. Combine visual actions
  let visualActions: VisualAction[] = [];
  if (step.hasCompositeAction) {
    const nonCompositeOld = (milestone.visual_actions || []).filter(
      (a) => !(a as any).type?.startsWith("create_tree"),
    );
    visualActions = [...nonCompositeOld, ...(step.raw.visual_actions || [])];
  } else {
    visualActions = [
      ...(milestone.visual_actions || []),
      ...(step.raw.visual_actions || []),
    ];
  }

  // 3. Synthesize Title
  let title = milestone.title;
  if (
    milestone.title.toLowerCase().startsWith("create") ||
    milestone.title.toLowerCase().startsWith("step")
  ) {
    if (
      !step.title.toLowerCase().startsWith("create") &&
      !step.title.toLowerCase().startsWith("step")
    ) {
      title = step.title;
    }
  }

  // 4. Synthesize Explanation
  let explanation = milestone.explanation;
  if (
    step.explanation &&
    !explanation
      .toLowerCase()
      .includes(step.explanation.toLowerCase().slice(0, 20))
  ) {
    explanation = `${explanation} ${step.explanation}`.trim();
  }

  // 5. Combine affected entities & created entities
  const affectedSet = new Set([
    ...milestone.affectedEntities,
    ...step.affectedEntities,
  ]);
  const createdSet = new Set([
    ...milestone.createdEntities,
    ...step.createdEntities,
  ]);

  // 6. Combine calculations and insight
  const calculations =
    step.raw.calculations || milestone.calculations
      ? [milestone.calculations, step.raw.calculations]
          .filter(Boolean)
          .join("; ")
      : undefined;

  const insight = step.raw.insight || milestone.insight;

  // Elevate role if milestone was setup or bookkeeping, or if step is proof
  let conceptualRole = milestone.conceptualRole;
  if (
    milestone.conceptualRole === "setup" ||
    milestone.conceptualRole === "bookkeeping"
  ) {
    conceptualRole = step.role;
  } else if (step.role === "proof") {
    conceptualRole = "proof";
  }

  const learningValueScore = calculateLearningValueScore({
    role: conceptualRole,
    title,
    explanation,
    affectedEntities: Array.from(affectedSet),
    createdEntities: Array.from(createdSet),
    operationsCount: operations.length,
    isProtocolMessage: milestone.isProtocolMessage || step.isProtocolMessage,
  });

  const combinedPre = [
    ...(milestone.preconditions || []),
    ...(step.raw.preconditions || []),
  ];
  const combinedPost = [
    ...(milestone.postconditions || []),
    ...(step.raw.postconditions || []),
  ];

  return {
    title,
    explanation,
    operations,
    visual_actions: visualActions,
    calculations,
    insight,
    conceptualRole,
    affectedEntities: Array.from(affectedSet),
    primaryEntity: milestone.primaryEntity || step.primaryEntity,
    createdEntities: Array.from(createdSet),
    causalSource: milestone.causalSource || step.causalSource,
    causalTarget: step.causalTarget || milestone.causalTarget,
    isProtocolMessage: milestone.isProtocolMessage || step.isProtocolMessage,
    absorbedStepsCount: milestone.absorbedStepsCount + 1,
    learningValueScore,
    preconditions: combinedPre.length > 0 ? combinedPre : undefined,
    postconditions: combinedPost.length > 0 ? combinedPost : undefined,
    decision: step.raw.decision || milestone.decision,
    stateType: step.raw.stateType || milestone.stateType,
    persistence: step.raw.persistence || milestone.persistence,
    causalRole: step.raw.causalRole || milestone.causalRole,
    invariants: step.raw.invariants || milestone.invariants,
    failureContext: step.raw.failureContext || milestone.failureContext,
    recoveryContext: step.raw.recoveryContext || milestone.recoveryContext,
    counterfactual: step.raw.counterfactual || milestone.counterfactual,
    codeContext: step.raw.codeContext || milestone.codeContext,
    codeSnippet:
      step.raw.codeSnippet ||
      milestone.codeSnippet ||
      step.raw.codeContext?.code ||
      milestone.codeContext?.code,
    codeLanguage:
      step.raw.codeLanguage ||
      milestone.codeLanguage ||
      step.raw.codeContext?.language ||
      milestone.codeContext?.language,
  };
}

/**
 * Universal Learning Value Score (0.0 - 1.0)
 * Evaluates the pedagogical contribution of a candidate step or transformation.
 */
export function calculateLearningValueScore(step: {
  role: ConceptualRole;
  title: string;
  explanation: string;
  affectedEntities: string[];
  createdEntities: string[];
  operationsCount: number;
  isProtocolMessage?: boolean;
}): number {
  let newKnowledge = 0.5;
  if (step.createdEntities.length > 0) {
    newKnowledge += 0.3;
  }
  if (step.role === "setup" || step.role === "perturbation") {
    newKnowledge += 0.2;
  }

  let causalImportance = 0.4;
  if (
    step.role === "mechanism" ||
    step.role === "decision" ||
    step.role === "failure" ||
    step.role === "recovery" ||
    step.isProtocolMessage
  ) {
    causalImportance += 0.5;
  }

  let stateImportance = 0.3;
  if (
    step.operationsCount > 0 ||
    step.role === "proof" ||
    step.role === "recovery"
  ) {
    stateImportance += 0.5;
  }

  let misconceptionValue = 0.2;
  if (
    step.role === "failure" ||
    step.role === "recovery" ||
    step.role === "decision"
  ) {
    misconceptionValue += 0.6;
  }

  let goalProgress = 0.4;
  if (
    step.role === "proof" ||
    step.role === "verification" ||
    step.role === "mechanism"
  ) {
    goalProgress += 0.5;
  }

  const redundancyPenalty = step.role === "bookkeeping" ? 0.6 : 0.0;
  const cognitiveLoadPenalty = step.affectedEntities.length > 6 ? 0.2 : 0.0;

  const rawScore =
    newKnowledge * 0.25 +
    causalImportance * 0.25 +
    stateImportance * 0.2 +
    misconceptionValue * 0.15 +
    goalProgress * 0.15 -
    redundancyPenalty -
    cognitiveLoadPenalty;

  return Math.max(0.1, Math.min(1.0, Math.round(rawScore * 100) / 100));
}

/**
 * Universal Multi-Dimensional Transformation Quality Metrics (0.0 - 1.0)
 */
export function calculateQualityMetrics(
  milestone: ConceptualMilestone,
): TransformationQualityMetrics {
  const role = milestone.conceptualRole;
  let semanticSignificance = 0.5;
  if (milestone.createdEntities.length > 0) {
    semanticSignificance += 0.3;
  }
  if (
    (milestone.operations || []).some(
      (op: any) =>
        op.type === "connect" ||
        op.type === "disconnect" ||
        op.type === "delete" ||
        op.type === "remove_entity",
    )
  ) {
    semanticSignificance += 0.2;
  }

  let causalSignificance = 0.4;
  if (
    role === "mechanism" ||
    role === "decision" ||
    role === "failure" ||
    role === "recovery" ||
    milestone.isProtocolMessage
  ) {
    causalSignificance = 0.9;
  } else if (role === "diagnosis") {
    causalSignificance = 0.8;
  }

  let visualObservability = 0.5;
  if (
    (milestone.visual_actions || []).length > 0 ||
    (milestone.operations || []).length > 0
  ) {
    visualObservability = 0.85;
  }

  let invariantRelevance = 0.3;
  if (milestone.invariants && milestone.invariants.length > 0) {
    invariantRelevance = 0.9;
  } else if (
    role === "proof" ||
    role === "verification" ||
    role === "diagnosis"
  ) {
    invariantRelevance = 0.8;
  }

  let comprehensionValue = 0.6;
  if (milestone.insight || milestone.calculations) {
    comprehensionValue += 0.3;
  }

  const overallScore = Math.min(
    1.0,
    Math.max(
      0.1,
      Math.round(
        (semanticSignificance * 0.25 +
          causalSignificance * 0.25 +
          visualObservability * 0.2 +
          invariantRelevance * 0.15 +
          comprehensionValue * 0.15) *
          100,
      ) / 100,
    ),
  );

  return {
    semanticSignificance: Math.min(1.0, semanticSignificance),
    causalSignificance: Math.min(1.0, causalSignificance),
    visualObservability: Math.min(1.0, visualObservability),
    invariantRelevance: Math.min(1.0, invariantRelevance),
    comprehensionValue: Math.min(1.0, comprehensionValue),
    overallScore,
  };
}

/**
 * Dynamic Granularity Level Selector
 */
export function evaluateGranularity(
  milestone: ConceptualMilestone,
  overallScore: number,
): GranularityLevel {
  const role = milestone.conceptualRole;
  if (
    role === "diagnosis" ||
    role === "decision" ||
    role === "failure" ||
    role === "recovery"
  ) {
    return "MICRO";
  }
  if (
    role === "bookkeeping" ||
    (milestone.operations || []).every(
      (op: any) => op.type === "highlight" || op.type === "unhighlight",
    )
  ) {
    return "MACRO";
  }
  return "NORMAL";
}
