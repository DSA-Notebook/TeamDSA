/**
 * Universal Concept Intelligence Engine (Root Layer)
 *
 * Coordinates the entire domain-agnostic semantic pipeline:
 * QUESTION
 * ↓ UNDERSTAND
 * ↓ FORMALIZE
 * ↓ MODEL
 * ↓ INVARIANTS & RULES
 * ↓ SOLVE
 * ↓ VERIFY (CorrectnessEngine & SemanticRepair)
 * ↓ AUTHORITATIVE SEMANTIC MODEL
 * ↓ EXPLAIN
 * ↓ VISUALIZE (GenericConceptGrammar fallback / VisualLesson)
 * ↓ LOCAL PLAYBACK & ADAPTATION
 */

import { understandQuestion } from "./question-understanding";
import { createConfidence } from "./confidence-model";
import type {
  Entity,
  Relationship,
  SemanticDecision,
  SemanticWorld,
} from "./semantic-world";
import type { Invariant } from "./rules-invariants";
import { CorrectnessEngine } from "./correctness-engine";
import type {
  AuthoritativeSemanticModel,
  JourneyType,
} from "./authoritative-model";
import type { SemanticExplanation } from "./explanation-engine";
import { ExplanationEngine } from "./explanation-engine";
import { SemanticWorldGraph } from "./world-graph";
import type {
  CounterfactualMutation,
  CounterfactualResult,
} from "./counterfactual-engine";
import type { VisualAction, VisualLesson } from "./visual-dsl";
import type { CompiledTimeline } from "./transformation-timeline";
import { compileAuthoritativeTimeline } from "./transformation-timeline";
import { composeConceptVisualization } from "./composition/ai-composition-engine";
import type { CanvasViewportConstraints } from "./layout-engine";
import { ConceptualJourneyOptimizer } from "./conceptual-journey-optimizer";
import { resolveSemanticGrammar } from "./visual-grammar/grammar-resolver";
import { createTeachingBlueprint } from "./teaching-planner";
import { TeachingQualityCritic } from "./quality-validator";
import { TeachingEventGraph } from "./teaching-event-graph";
import { buildPlanningDiagnostics } from "./transformation-diagnostics";
import { OrderedOperationEngine } from "./ordered-operation-engine";
import type { VisualReasoningPlan } from "./visual-reasoning";
import { normalizeUserIntent } from "./intelligence/user-intent-normalizer";
import { AlgorithmExecutorRegistry } from "./executors/algorithm-executor";
import { registerAllDsaExecutors } from "./executors/dsa-executors";
import { cleanInternalIdToHumanLabel } from "./teaching-moment-compiler";
import { verifyTeachingPlanIntegrity } from "./backend/teaching-intent-gate";

import { buildInitialSemanticState } from "./universal-engine/initial-state-builder";
import { computeStateFingerprint } from "./universal-engine/state-helpers";
import { applyOperationsToMaps } from "./universal-engine/op-visual-handlers";
import { deriveStatesFromSteps } from "./universal-engine/step-state-deriver";
import {
  evaluateWhatIf,
  getConceptMisconceptions,
  getPracticeQuiz,
  getStructuredExplanation,
  getWhatChanged,
  getWhy,
  inspectEntity,
  inspectRelationship,
} from "./universal-engine/semantic-inspection";

registerAllDsaExecutors();

export class UniversalConceptIntelligenceEngine {
  /**
   * Universal teach method alias for processQuestion.
   */
  public static async teach(
    prompt: string,
    rawProposal?: Parameters<
      typeof UniversalConceptIntelligenceEngine.processQuestion
    >[1],
  ) {
    return this.processQuestion(prompt, rawProposal);
  }

  /**
   * Main entry point: Processes ANY educational question into an authoritative
   * validated semantic lesson with 100% local playback capabilities.
   */
  public static processQuestion(
    prompt: string,
    rawProposal?: {
      topic?: string;
      entities?: Entity[];
      relationships?: Relationship[];
      visual_actions?: VisualAction[];
      initialScene?: VisualAction[];
      initial_scene?: VisualAction[];
      visualLesson?: VisualLesson;
      visual_lesson?: VisualLesson;
      steps?: Array<{
        title: string;
        explanation: string;
        visual_actions?: VisualAction[];
        operations?: any[];
        calculations?: string;
        insight?: string;
        role?: string;
        conceptualRole?: string;
        [key: string]: any;
      }>;
      transformations?: any[];
      invariants?: Array<{
        statement?: string;
        description?: string;
        rule?: string;
      }>;
      misconceptions?: any[];
    },
    options?: {
      viewport?: CanvasViewportConstraints;
    },
  ): {
    authoritativeModel: AuthoritativeSemanticModel;
    visualLesson: VisualLesson;
    worldGraph: SemanticWorldGraph;
    timeline: CompiledTimeline;
    visualPlan?: VisualReasoningPlan;
    lesson: VisualLesson;
    model: AuthoritativeSemanticModel;
    valid: boolean;
  } {
    // 0. Normalize User Intent & Gate Integrity
    const normalizedIntent = normalizeUserIntent(prompt);
    let effectiveProposal = rawProposal;
    if (rawProposal) {
      const integrityCheck = verifyTeachingPlanIntegrity(
        normalizedIntent,
        rawProposal,
      );
      if (!integrityCheck.valid) {
        console.warn(
          `[COGNORA][INTEGRITY_GATE] Proposal mismatch: ${integrityCheck.mismatchReason}. Authoritative deterministic executor will take over.`,
        );
        effectiveProposal = undefined;
      }
    }
    const executor = AlgorithmExecutorRegistry.findExecutor(normalizedIntent);

    // 1. Understand the Question
    const understanding = understandQuestion(prompt);

    const {
      candidateEntities,
      candidateRelationships,
      initialActions,
      filteredEntities,
      problem,
      state0Entities,
      state0Rels,
      initialSemanticState,
    } = buildInitialSemanticState(
      prompt,
      effectiveProposal,
      understanding,
      normalizedIntent,
      executor,
    );

    // Extract raw steps from proposal
    let rawSteps =
      effectiveProposal?.steps ||
      effectiveProposal?.transformations ||
      (effectiveProposal as any)?.visualLesson?.transformations ||
      (effectiveProposal as any)?.visual_lesson?.transformations ||
      [];

    // Check if ordered operations require un-collapsing/synthesis
    let wasSynthesized = false;
    if (
      OrderedOperationEngine.shouldSynthesize(
        understanding.parsedOperations,
        rawSteps,
        understanding.concept,
        prompt,
      )
    ) {
      console.log(
        `[COGNORA][ORDERED_ENGINE] Un-collapsing plan: synthesizing ${understanding.parsedOperations.length} ordered operations for ${understanding.concept}.`,
      );
      const synthesized = OrderedOperationEngine.synthesizeOrderedSteps(
        understanding.concept,
        understanding.parsedOperations,
        understanding.inputs,
        prompt,
      );
      if (synthesized && synthesized.length > 0) {
        rawSteps = synthesized;
        wasSynthesized = true;
      }
    }

    // Baseline World Isolation: if the synthesized lesson has an explicit isBaseline Step 0,
    // the AI's rawProposal entities (which may carry premature or leaked final values) must NOT
    // seed initialSemanticState. We wipe the state-0 maps so deriveStatesFromSteps starts
    // from a genuinely empty world and rebuilds it step-by-step from the synthesized plan.
    if (wasSynthesized && (rawSteps[0] as any)?.isBaseline) {
      const baselineStep = rawSteps[0];
      console.log(
        `[COGNORA][BASELINE_ISOLATION] Synthesized plan has isBaseline Step 0. Clearing state0Entities/state0Rels and seeding baseline world directly from Step 0 operations.`,
      );
      state0Entities.clear();
      state0Rels.clear();
      candidateEntities.length = 0;
      candidateRelationships.length = 0;

      const baselineOps = [
        ...(baselineStep.operations || []),
        ...(baselineStep.visual_actions || []),
      ];
      if (baselineOps.length > 0) {
        applyOperationsToMaps(baselineOps, state0Entities, state0Rels, [], understanding.concept);
      }

      if (baselineStep.title) {
        (initialSemanticState as any).name = baselineStep.title;
      }
      if (baselineStep.explanation) {
        (initialSemanticState as any).description = baselineStep.explanation;
      }

      for (const ent of state0Entities.values()) {
        if (ent.semanticRole === "root") {
          initialSemanticState.properties.rootEntityId = ent.id;
          break;
        }
      }

      // Consume the baseline step so remaining progressive steps form true transformations t-1, t-2, ...
      rawSteps = rawSteps.slice(1);
    }

    if (
      rawSteps.length === 0 &&
      executor &&
      executor.id !== "dsa:generic" &&
      normalizedIntent.operations.length > 0
    ) {
      rawSteps = normalizedIntent.operations.map((opItem: any, opIdx) => {
        let opType = "update";
        let opVal: any = undefined;
        let opLabel = "";
        if (typeof opItem === "string") {
          const opMatch = opItem.match(/^([a-zA-Z_]+)\((.*)\)$/);
          opType = opMatch ? opMatch[1] : "update";
          const opArg = opMatch ? opMatch[2] : "";
          opVal = !isNaN(Number(opArg)) ? Number(opArg) : opArg;
          opLabel = opItem;
        } else if (opItem && typeof opItem === "object") {
          opType = opItem.type || "update";
          opVal = opItem.value ?? opItem.target;
          opLabel = `${opType}(${opVal !== undefined ? opVal : ""})`;
        }
        return {
          title: `Step ${opIdx + 1}: ${opLabel}`,
          explanation: `Execute ${opType} operation${opVal !== undefined ? ` on ${opVal}` : ""}.`,
          operations: [
            {
              ...(typeof opItem === "object" ? opItem : {}),
              type: opType,
              value: opVal,
              target: opVal,
            },
          ],
        };
      });
    } else if (rawSteps.length === 0 && filteredEntities.length > 0) {
      const ent0 = filteredEntities[0];
      const ent1 = filteredEntities[1] || filteredEntities[0];
      rawSteps = [
        {
          title: `Initiate ${understanding.concept}`,
          explanation: `System transitions into active processing for ${understanding.concept}.`,
          operations: [
            { type: "update_entity", entityId: ent0.id, state: "active" },
          ],
        },
        {
          title: `Execute ${understanding.concept} Mechanism`,
          explanation: `Primary transformation connects and mutates state.`,
          operations: [
            { type: "update_entity", entityId: ent1.id, state: "success" },
          ],
        },
      ];
    }

    // Tier 1: Try optimizing raw steps into conceptual milestones ONLY if not authoritatively synthesized
    // AND not already structured as an explicit multi-step visualLesson (which must maintain 1:1 playback parity).
    let activeSteps: any[] = rawSteps;
    let usedOptimized = false;
    const hasExplicitVisualLessonSteps =
      Boolean((effectiveProposal as any)?.visualLesson?.transformations?.length) ||
      Boolean((effectiveProposal as any)?.visual_lesson?.transformations?.length) ||
      rawSteps.every(
        (s: any) =>
          s &&
          typeof s === "object" &&
          (Array.isArray(s.operations) && s.operations.length > 0),
      );

    if (
      rawSteps.length > 0 &&
      !wasSynthesized &&
      !hasExplicitVisualLessonSteps
    ) {
      try {
        const candidateMilestones = ConceptualJourneyOptimizer.optimize({
          concept: understanding.concept,
          intent: understanding.userIntent || problem.intent,
          targetGoal: problem.objective,
          initialEntities: filteredEntities,
          initialRelationships: candidateRelationships,
          rawSteps,
        });

        const contractValidation =
          ConceptualJourneyOptimizer.validatePlanContract(
            candidateMilestones,
            rawSteps.length,
          );

        if (contractValidation.valid && candidateMilestones.length > 0) {
          activeSteps = candidateMilestones;
          usedOptimized = true;
        } else {
          console.warn(
            `[COGNORA][OPTIMIZER] Discarding invalid optimized plan (${
              contractValidation.reason || "invalid contract"
            }), falling back to raw plan.`,
          );
        }
      } catch (err) {
        console.warn(
          `[COGNORA][OPTIMIZER] Optimizer encountered error (${
            err instanceof Error ? err.message : String(err)
          }), falling back to raw plan.`,
        );
      }
    }

    // Tier 2: Derive states and validate execution
    let derived = deriveStatesFromSteps(activeSteps, {
      initialSemanticState,
      executor,
      normalizedIntent,
      understanding,
    });
    let states = derived.states;
    let rawTransformations = derived.rawTransformations;

    // Check if optimized execution produced identical start and final states
    if (usedOptimized && states.length > 1) {
      const initialFp = computeStateFingerprint(states[0]);
      const finalFp = computeStateFingerprint(states[states.length - 1]);
      if (initialFp === finalFp) {
        const rawDerived = deriveStatesFromSteps(rawSteps, {
          initialSemanticState,
          executor,
          normalizedIntent,
          understanding,
        });
        const rawInitialFp = computeStateFingerprint(rawDerived.states[0]);
        const rawFinalFp = computeStateFingerprint(
          rawDerived.states[rawDerived.states.length - 1],
        );
        // Only discard if the optimizer flattened an actual progression that existed in raw steps
        if (rawInitialFp !== rawFinalFp) {
          console.warn(
            `[COGNORA][OPTIMIZER] Optimized execution produced identical initial and final state. Discarding optimized plan and falling back to raw plan.`,
          );
          usedOptimized = false;
          activeSteps = rawSteps;
          derived = rawDerived;
          states = derived.states;
          rawTransformations = derived.rawTransformations;
        }
      }
    }

    const allWorldEntities = new Map<string, Entity>();
    for (const ent of candidateEntities) {
      allWorldEntities.set(ent.id, ent);
    }
    for (const st of states) {
      for (const ent of st.entities.values()) {
        if (!allWorldEntities.has(ent.id)) {
          allWorldEntities.set(ent.id, ent);
        }
      }
    }

    const allWorldRels = new Map<string, Relationship>();
    for (const rel of candidateRelationships) {
      allWorldRels.set(rel.id, rel);
    }
    for (const st of states) {
      for (const rel of st.relationships.values()) {
        if (!allWorldRels.has(rel.id)) {
          allWorldRels.set(rel.id, rel);
        }
      }
    }

    const world: SemanticWorld = {
      entities: Array.from(allWorldEntities.values()),
      relationships: Array.from(allWorldRels.values()),
      properties: {},
      states,
      rules: [],
      constraints: problem.constraints,
      goals: [
        {
          id: "goal-main",
          description: problem.objective,
          targetCondition: "Final verified state",
        },
      ],
      observations: [],
      derivedValues: [],
      dependencies: [],
      transformations: rawTransformations,
      confidence: understanding.confidence,
    };

    // 4. Invariants
    const customInvariants: Invariant[] = (effectiveProposal?.invariants || []).map(
      (inv, idx) => ({
        id: `inv-custom-${idx + 1}`,
        statement:
          inv.statement || inv.rule || inv.description || "System Invariant",
        scope: "global",
        severity: "critical",
        source: "proposal",
      }),
    );

    const { model: authoritativeModel, report } =
      CorrectnessEngine.validateAndSynthesize(
        problem,
        world,
        rawTransformations,
        [],
        customInvariants,
      );

    const model: AuthoritativeSemanticModel = authoritativeModel ?? {
      id: `unverified-${problem.id}`,
      problem,
      world,
      rules: [],
      invariants: customInvariants,
      states: world.states,
      transformations: rawTransformations,
      derivedValuesByState: {},
      goalSatisfaction: {
        satisfied: false,
        objective: problem.objective,
        verifiedCriteria: [
          {
            criterion: problem.objective,
            passed: false,
            evidence: "Validation failed critical checks",
          },
        ],
        summary: "Validation failed critical checks",
      },
      strategy: problem.intent,
      confidence: createConfidence(
        0.2,
        "UNCERTAIN",
        "Rejected by correctness engine",
      ),
      timestamp: Date.now(),
    };

    // 5.5. Evaluate and auto-repair via TeachingQualityCritic (5.0)
    const criticReport = TeachingQualityCritic.evaluate(model, prompt);
    const activeModel = criticReport.repairedPlan || model;
    activeModel.concept = understanding.concept;
    activeModel.topic = understanding.concept;

    // 6. Build World Graph
    const worldGraph = SemanticWorldGraph.fromAuthoritativeModel(activeModel);

    // 7. Compile into canonical VisualLesson with attached authoritativeModel
    const visualLesson: VisualLesson = {
      id: activeModel.id,
      title: understanding.concept,
      concept: understanding.concept,
      topic: understanding.concept,
      initialScene:
        initialActions.length > 0
          ? initialActions
          : candidateEntities.map((e) => ({
              type: "create_box" as const,
              id: e.id,
              label: e.label,
              role: (e.semanticRole as any) || "component",
            })),
      transformations: activeModel.transformations.map((t, idx) => {
        const matchingStep = activeSteps[idx];
        const rawCodeContext =
          matchingStep?.codeContext || (t as any).codeContext;
        return {
          id: t.id,
          title: cleanInternalIdToHumanLabel(ExplanationEngine.scrubMetadata(t.title)),
          explanation: ExplanationEngine.scrubMetadata(t.explanation),
          visual_actions: matchingStep?.visual_actions,
          operations: matchingStep?.operations || [],
          calculations: t.calculations,
          insight: t.insight,
          highlights: t.affectedEntities,
          codeContext: rawCodeContext,
          codeSnippet: rawCodeContext?.code || t.codeSnippet,
          codeLanguage:
            rawCodeContext?.language || t.codeLanguage || "typescript",
        };
      }),
      capabilities: (() => {
        const resolved = resolveSemanticGrammar(
          world,
          understanding.concept,
          problem.intent,
        );
        const caps: string[] = ["explain", "analyze", "practice"];
        const hasCodeSnippet =
          activeModel.transformations.some((t) => !!t.codeSnippet) ||
          activeSteps.some((s) => !!s?.codeContext || !!s?.codeSnippet);
        if (resolved.isCodeRelevant || hasCodeSnippet) {
          caps.push("code");
        }
        return caps;
      })(),
    };

    (visualLesson as any).authoritativeModel = activeModel;

    // Extract decisions and journey topology
    const allDecisions: SemanticDecision[] = [];
    let hasFailureBranch = false;
    let hasRecoveryBranch = false;
    let hasDecisionBranch = false;

    for (const t of activeModel.transformations) {
      if (t.decision) {
        allDecisions.push(t.decision);
        hasDecisionBranch = true;
      }
      if (t.branchType === "failure" || t.stateType === "failure") {
        hasFailureBranch = true;
      }
      if (t.branchType === "recovery" || t.stateType === "recovery") {
        hasRecoveryBranch = true;
      }
    }

    const journeyType: JourneyType = hasRecoveryBranch
      ? "recovery"
      : hasFailureBranch
      ? "failure"
      : hasDecisionBranch
      ? "branching"
      : "linear";

    activeModel.decisions = allDecisions;
    activeModel.journeyType = journeyType;

    // 8. Synthesize universal TeachingBlueprint (Internal Pedagogical Intelligence)
    const blueprint = createTeachingBlueprint({
      concept: understanding.concept,
      understanding,
      entities: Array.from(allWorldEntities.values()),
      relationships: candidateRelationships,
      states: activeModel.states,
      milestones: activeSteps,
      invariants: activeModel.invariants,
      decisions: allDecisions,
    });
    activeModel.blueprint = blueprint;

    // 8b. Build TeachingEventGraph and evaluate Essential Event Coverage
    const eventGraph = new TeachingEventGraph();
    for (let i = 0; i < states.length - 1; i++) {
      const stepEvents = TeachingEventGraph.extractEventsFromStateTransition(
        states[i],
        states[i + 1],
        i + 1,
      );
      for (const evt of stepEvents) {
        eventGraph.addEvent(evt);
      }
    }

    const coverageReport = eventGraph.evaluateCoverage(activeSteps as any);

    const planningDiagnostics = buildPlanningDiagnostics({
      operationCount: understanding.parsedOperations.length,
      eventCount: eventGraph.getAllEvents().length,
      candidateTransformations: rawSteps.length,
      groupedEvents: coverageReport.groupingSummary.reduce(
        (sum, g) =>
          sum + (g.groupedEventIds.length > 1 ? g.groupedEventIds.length : 0),
        0,
      ),
      splitEvents: 0,
      finalTransformations: rawTransformations.length,
      coverageReport,
    });

    activeModel.diagnostics = planningDiagnostics;

    // 9. Compile authoritative timeline directly from validated semantic model
    const timeline = compileAuthoritativeTimeline(activeModel, {
      prompt,
      milestones: activeSteps,
      viewport: options?.viewport,
    });
    timeline.milestones = activeSteps;

    return {
      authoritativeModel: activeModel,
      visualLesson,
      worldGraph,
      timeline,
      visualPlan: timeline.visualPlan,
      lesson: visualLesson,
      model: activeModel,
      valid:
        activeModel.goalSatisfaction.satisfied ||
        activeModel.transformations.length > 0,
    };
  }

  /**
   * Local Semantic Entity Inspection (0 AI calls)
   */
  public static inspectEntity(
    entityId: string,
    model: AuthoritativeSemanticModel,
    stepIndex: number = 0,
  ) {
    return inspectEntity(entityId, model, stepIndex);
  }

  /**
   * Local Semantic Relationship Inspection (0 AI calls)
   */
  public static inspectRelationship(
    relationshipId: string,
    model: AuthoritativeSemanticModel,
    stepIndex: number = 0,
  ) {
    return inspectRelationship(relationshipId, model, stepIndex);
  }

  /**
   * Local "What Changed?" explanation derived from semantic diffs (0 AI calls)
   */
  public static getWhatChanged(
    stepIndex: number,
    model: AuthoritativeSemanticModel,
  ): SemanticExplanation | null {
    return getWhatChanged(stepIndex, model);
  }

  /**
   * Local "Why?" causal path tracing (0 AI calls)
   */
  public static getWhy(stepIndex: number, model: AuthoritativeSemanticModel) {
    return getWhy(stepIndex, model);
  }

  /**
   * Local Counterfactual "What If?" evaluation (0 AI calls)
   */
  public static evaluateWhatIf(
    mutation: CounterfactualMutation,
    stepIndex: number,
    model: AuthoritativeSemanticModel,
  ): CounterfactualResult {
    return evaluateWhatIf(mutation, stepIndex, model);
  }

  /**
   * Local Interactive Practice Quiz derived from model invariants (0 AI calls)
   */
  public static getPracticeQuiz(
    stepIndex: number,
    model: AuthoritativeSemanticModel,
  ) {
    return getPracticeQuiz(stepIndex, model);
  }

  /**
   * Universal 6-Question Pedagogical Explanation
   * Answers What changed? Why? How? What caused it? What must now be true? What happens next?
   */
  public static getStructuredExplanation(
    stepIndex: number,
    model: AuthoritativeSemanticModel,
  ): {
    whatChanged: string;
    whyChanged: string;
    howItHappened: string;
    whatCausedIt: string;
    whatMustNowBeTrue: string;
    whatHappensNext: string;
  } | null {
    return getStructuredExplanation(stepIndex, model);
  }

  /**
   * Dynamic Misconception Intelligence
   * Derives universal misconception patterns from model state persistence and decision topology.
   */
  public static getConceptMisconceptions(
    model: AuthoritativeSemanticModel,
  ): Array<{
    misconception: string;
    correction: string;
    whyConfusing: string;
  }> {
    return getConceptMisconceptions(model);
  }

  /**
   * Phase IV AI-Native Visual Composition entry point:
   * Dynamically decomposes an arbitrary question, selects appropriate visual
   * elements from VisualElementRegistry, grounds deterministic algorithms,
   * validates, and returns a synchronized VisualLesson + CompiledTimeline.
   */
  public static composeVisualization(
    question: string,
    depth?: "brief" | "standard" | "deep",
  ) {
    return composeConceptVisualization({
      question,
      depth,
      deterministicSolver: (q: string) => {
        try {
          const result = UniversalConceptIntelligenceEngine.processQuestion(q);
          return (
            (result as any)?.visualLesson ?? (result as any)?.lesson ?? null
          );
        } catch {
          return null;
        }
      },
    });
  }
}
