/**
 * Non-Destructive Step-to-State Derivation Engine
 */

import type {
  Entity,
  Relationship,
  SemanticDecision,
  SemanticState,
  SemanticStateType,
  StatePersistence,
} from "../semantic-world";
import { createSemanticState } from "../semantic-world";
import type { AuthoritativeTransformation } from "../authoritative-model";
import type { QuestionUnderstandingResult } from "../question-understanding";
import type { AlgorithmExecutor } from "../executors/algorithm-executor";
import type { NormalizedUserIntent } from "../intelligence/user-intent-normalizer";
import { applyOperationsToMaps } from "./op-visual-handlers";

// Non-destructive step-to-state derivation engine
export const deriveStatesFromSteps = (
  stepsToExecute: any[],
  context: {
    initialSemanticState: SemanticState;
    executor: AlgorithmExecutor | undefined;
    normalizedIntent: NormalizedUserIntent;
    understanding: QuestionUnderstandingResult;
  },
): {
  states: SemanticState[];
  rawTransformations: AuthoritativeTransformation[];
} => {
  const { initialSemanticState, executor, normalizedIntent, understanding } = context;
  const derivedStates: SemanticState[] = [initialSemanticState];
  const derivedTransformations: AuthoritativeTransformation[] = [];
  let currentState = initialSemanticState;

  for (let i = 0; i < stepsToExecute.length; i++) {
    const s = stepsToExecute[i];
    const nextIndex = i + 1;

    // Mutate state for step
    const nextEntities = new Map<string, Entity>();
    for (const [id, e] of currentState.entities.entries()) {
      nextEntities.set(id, { ...e, properties: { ...e.properties } });
    }
    const nextRels = new Map<string, Relationship>();
    for (const [id, r] of currentState.relationships.entries()) {
      nextRels.set(id, {
        ...r,
        properties: r.properties ? { ...r.properties } : undefined,
      });
    }

    // Mark affected entities from operations and visual actions
    const affectedEntities: string[] = [];

    // Combine operations and visual actions into a unified operational stream
    const allOperations = [
      ...(s.operations || []),
      ...(s.visual_actions || []),
    ];

    // If a deterministic algorithm executor exists and operations are symbolic (not pre-built create_* snapshots),
    // run deterministic evolution before applying map operations.
    const isDeclarativeSnapshot =
      allOperations.length > 0 &&
      allOperations.every((opItem: any) =>
        String(opItem?.type || "").startsWith("create_") ||
        String(opItem?.type || "") === "annotate_pointer",
      );
    if (executor && executor.id !== "dsa:generic" && !isDeclarativeSnapshot) {
      const primaryOp = allOperations[0] || { type: s.type || "update" };
      try {
        const execResult = executor.execute(currentState, primaryOp, {
          intent: normalizedIntent,
          stepNumber: nextIndex,
          aiNarrative: {
            title: s.title,
            explanation: s.explanation,
            calculations: s.calculations,
            insight: s.insight,
          },
        });
        if (execResult && execResult.nextState) {
          for (const [id, ent] of execResult.nextState.entities.entries()) {
            nextEntities.set(id, { ...ent });
          }
          for (const [id, rel] of execResult.nextState.relationships.entries()) {
            nextRels.set(id, { ...rel });
          }
          affectedEntities.push(...(execResult.affectedEntities || []));
          if (execResult.calculations && !s.calculations) {
            s.calculations = execResult.calculations;
          }
          if (execResult.insight && !s.insight) {
            s.insight = execResult.insight;
          }
          if (execResult.codeContext && !s.codeContext) {
            s.codeContext = execResult.codeContext;
          }
        }
      } catch (execErr) {
        console.warn("[COGNORA][EXECUTOR] Step execution notice:", execErr);
      }
    }

    applyOperationsToMaps(
      allOperations,
      nextEntities,
      nextRels,
      affectedEntities,
      understanding.concept,
    );

    let stepRootId: string | undefined;
    for (const ent of nextEntities.values()) {
      if (ent.semanticRole === "root") {
        stepRootId = ent.id;
        break;
      }
    }

    const sCorpus = `${s.title || ""} ${s.explanation || ""}`.toLowerCase();
    let stepStateType: SemanticStateType = s.stateType || "normal";
    if (
      s.conceptualRole === "decision" ||
      s.role === "decision" ||
      s.decision ||
      /\bdecision\b/i.test(s.title || "")
    ) {
      stepStateType = "decision";
    } else if (
      s.conceptualRole === "failure" ||
      /\b(fail|failed|failure|error|loss)\b/i.test(sCorpus)
    ) {
      stepStateType = "failure";
    } else if (
      s.conceptualRole === "recovery" ||
      /\b(rollback|rolled back|retry|retransmit|rebalance|compensat|restor)\b/i.test(
        sCorpus,
      )
    ) {
      stepStateType = "recovery";
    } else if (/\b(decision|condition|branch|whether)\b/i.test(sCorpus)) {
      stepStateType = "decision";
    } else if (nextIndex === stepsToExecute.length) {
      stepStateType = "terminal";
    } else {
      stepStateType = "intermediate";
    }

    let stepDecision: SemanticDecision | undefined = s.decision;
    if (!stepDecision && stepStateType === "decision") {
      stepDecision = {
        id: `dec-${nextIndex}`,
        title: s.title,
        condition: s.title || `Decision at step ${nextIndex}`,
        possibleOutcomes: [
          {
            id: "outcome-success",
            label: "Success Path",
            consequences: ["Normal progression commits"],
          },
          {
            id: "outcome-failure",
            label: "Alternative / Failure Path",
            consequences: ["Alternative branch or rollback recovery"],
          },
        ],
        selectedOutcomeId: "outcome-success",
        consequences: [s.explanation || "Condition evaluated"],
      };
    }

    const persistence: StatePersistence =
      s.persistence ||
      (stepStateType === "failure"
        ? "temporary"
        : stepStateType === "recovery"
        ? "restored"
        : nextIndex === stepsToExecute.length
        ? "permanent"
        : "temporary");

    let causalRole:
      | "causes"
      | "enables"
      | "requires"
      | "prevents"
      | "restores" = "causes";
    if (stepStateType === "recovery") {
      causalRole = "restores";
    } else if (/\benables?\b/i.test(sCorpus)) {
      causalRole = "enables";
    } else if (/\brequires?\b/i.test(sCorpus)) {
      causalRole = "requires";
    } else if (/\bprevents?\b/i.test(sCorpus)) {
      causalRole = "prevents";
    }

    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: s.title || `Step ${nextIndex}`,
      description: s.explanation,
      entities: nextEntities,
      relationships: nextRels,
      properties: { step: nextIndex, rootEntityId: stepRootId },
      stateType: stepStateType,
      activeDecision: stepDecision,
      decisionOutcome: stepDecision?.selectedOutcomeId,
      persistence,
      isIntermediate:
        stepStateType === "intermediate" || stepStateType === "failure",
    });

    derivedStates.push(nextState);

    derivedTransformations.push({
      id: s.id || `t-${nextIndex}`,
      stepNumber: nextIndex,
      title: s.title || `Transition ${nextIndex}`,
      purpose: s.explanation || `Advance ${understanding.concept}`,
      cause: `Algorithmic rule execution in step ${nextIndex}`,
      action: s.explanation || s.title || "State mutation",
      preconditions: s.preconditions || [`State ${i} completed`],
      postconditions: s.postconditions || (s.title ? [s.title] : undefined),
      affectedEntities,
      affectedRelationships: [],
      fromStateIndex: i,
      toStateIndex: nextIndex,
      whatChanged: (() => {
        if (s.whatChanged) {
          return s.whatChanged;
        }
        const humanLabels = affectedEntities
          .map((id) => nextEntities.get(id)?.label || id)
          .filter(Boolean);
        const distinctHumanLabels = Array.from(new Set(humanLabels));
        if (distinctHumanLabels.length > 0) {
          return `Entities updated: ${distinctHumanLabels.join(", ")}`;
        }
        return s.title || `State transition to step ${nextIndex}`;
      })(),
      whyChanged:
        s.whyChanged || s.explanation || "State transition required",
      learnerObservation:
        s.learnerObservation ||
        `Observe the transition to step ${nextIndex}`,
      consequence: "Preserves invariant integrity",
      invariantEffects: [],
      explanation: s.explanation || s.title,
      calculations: s.calculations,
      insight: s.insight,
      decision: stepDecision,
      selectedOutcome: stepDecision?.selectedOutcomeId,
      alternativeOutcomes: stepDecision?.possibleOutcomes.filter(
        (o) => o.id !== stepDecision.selectedOutcomeId,
      ),
      branchType:
        s.branchType ||
        (stepStateType === "failure"
          ? "failure"
          : stepStateType === "recovery"
          ? "recovery"
          : "primary"),
      stateType: stepStateType,
      persistence,
      causalRole,
      codeContext: s.codeContext,
      codeSnippet: s.codeSnippet || s.codeContext?.code,
      codeLanguage: s.codeLanguage || s.codeContext?.language,
      operations: allOperations,
    });

    currentState = nextState;
  }

  return {
    states: derivedStates,
    rawTransformations: derivedTransformations,
  };
};
