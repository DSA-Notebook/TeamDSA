/**
 * Universal Conceptual Journey Optimizer
 *
 * Transforms raw implementation-level AI teaching plans into meaningful
 * conceptual teaching milestones.
 *
 * Guarantees:
 * 1. NO TOPIC-SPECIFIC LOGIC: Operates purely on semantic structure, causality,
 *    entity deltas, invariant state transitions, and pedagogical intent.
 * 2. NO HARDCODED STEP COUNTS: The count is dynamic and determined by semantic necessity.
 * 3. ZERO ADDITIONAL AI CALLS: 100% deterministic local TypeScript execution.
 * 4. CAUSAL PRESERVATION: Never merges across causal boundaries, diagnostic states,
 *    or final proof states.
 * 5. 1-to-1 SYNCHRONIZATION: 1 Milestone = 1 Semantic State = 1 Visual State = 1 Explanation.
 */

import type {
  ConceptualMilestone,
  ConceptualRole,
  GranularityLevel,
  JourneyOptimizationContext,
  RawProposalStep,
  TransformationQualityMetrics,
} from "./conceptual-journey/types";
import {
  analyzeStep,
  canSafelyMerge,
  decomposeOpaqueSteps,
} from "./conceptual-journey/step-analyzer";
import {
  calculateLearningValueScore,
  calculateQualityMetrics,
  createInitialMilestone,
  evaluateGranularity,
  mergeStepIntoMilestone,
} from "./conceptual-journey/milestone-builder";
import {
  postProcessMilestones,
  validatePlanContract,
} from "./conceptual-journey/milestone-postprocessor";

export type {
  ConceptualMilestone,
  ConceptualRole,
  GranularityLevel,
  JourneyOptimizationContext,
  RawProposalStep,
  TransformationQualityMetrics,
};

export class ConceptualJourneyOptimizer {
  /**
   * Validates that an optimized plan satisfies the teaching response contract:
   * 1. Non-empty milestones list when raw steps were provided.
   * 2. Every milestone has a non-empty stable ID, valid title, explanation, and operations array.
   * 3. No duplicate IDs.
   * 4. Operations have valid array format.
   */
  public static validatePlanContract(
    milestones: ConceptualMilestone[],
    rawStepsCount: number = 0,
  ): { valid: boolean; reason?: string } {
    return validatePlanContract(milestones, rawStepsCount);
  }

  /**
   * Main entry point: Optimizes raw proposal steps into conceptual milestones.
   */
  public static optimize(
    context: JourneyOptimizationContext,
  ): ConceptualMilestone[] {
    const rawSteps = context.rawSteps;
    if (!rawSteps || rawSteps.length === 0) {
      return [];
    }

    // Step 0: Decompose opaque compound steps (e.g. imbalance diagnosis bundled with rotation)
    const expandedSteps = this.decomposeOpaqueSteps(rawSteps);

    // Step 1: Analyze and classify each raw step
    const classifiedSteps = expandedSteps.map((step, index) => {
      const prevStep = index > 0 ? expandedSteps[index - 1] : undefined;
      return analyzeStep(step, prevStep, index, expandedSteps.length);
    });

    // Step 2: Safe incremental clustering into conceptual milestones
    const milestones: ConceptualMilestone[] = [];
    let currentMilestone: ConceptualMilestone | null = null;

    for (let i = 0; i < classifiedSteps.length; i++) {
      const stepInfo = classifiedSteps[i];

      if (!currentMilestone) {
        currentMilestone = createInitialMilestone(stepInfo);
        continue;
      }

      // Check if candidate step can be safely merged into current milestone
      const canMerge = canSafelyMerge(
        currentMilestone,
        stepInfo,
        context.intent,
      );

      if (canMerge) {
        // Absorb step into current milestone
        currentMilestone = mergeStepIntoMilestone(currentMilestone, stepInfo);
      } else {
        // Finalize current milestone and start a new one
        milestones.push(currentMilestone);
        currentMilestone = createInitialMilestone(stepInfo);
      }
    }

    if (currentMilestone) {
      milestones.push(currentMilestone);
    }

    // Step 3: Verify and post-process milestones for pedagogical integrity
    return postProcessMilestones(milestones, context);
  }

  /**
   * Universal Learning Value Score (0.0 - 1.0)
   * Evaluates the pedagogical contribution of a candidate step or transformation.
   */
  public static calculateLearningValueScore(step: {
    role: ConceptualRole;
    title: string;
    explanation: string;
    affectedEntities: string[];
    createdEntities: string[];
    operationsCount: number;
    isProtocolMessage?: boolean;
  }): number {
    return calculateLearningValueScore(step);
  }

  /**
   * Decomposes compound multi-action steps that combine diagnosis (e.g. imbalance detection)
   * with structural mechanism (e.g. tree rotation) so the learner clearly observes cause before effect.
   */
  public static decomposeOpaqueSteps(
    rawSteps: RawProposalStep[],
  ): RawProposalStep[] {
    return decomposeOpaqueSteps(rawSteps);
  }

  /**
   * Universal Multi-Dimensional Transformation Quality Metrics (0.0 - 1.0)
   */
  public static calculateQualityMetrics(
    milestone: ConceptualMilestone,
  ): TransformationQualityMetrics {
    return calculateQualityMetrics(milestone);
  }

  /**
   * Dynamic Granularity Level Selector
   */
  public static evaluateGranularity(
    milestone: ConceptualMilestone,
    overallScore: number,
  ): GranularityLevel {
    return evaluateGranularity(milestone, overallScore);
  }
}
