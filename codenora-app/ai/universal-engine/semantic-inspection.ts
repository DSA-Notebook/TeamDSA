/**
 * Local Semantic Inspection, Explanation, Quiz, and Misconception Helpers (0 AI calls)
 */

import type { AuthoritativeSemanticModel } from "../authoritative-model";
import type { SemanticExplanation } from "../explanation-engine";
import { ExplanationEngine } from "../explanation-engine";
import { WhyEngine } from "../world-graph";
import type {
  CounterfactualMutation,
  CounterfactualResult,
} from "../counterfactual-engine";
import { CounterfactualEngine } from "../counterfactual-engine";

/**
 * Local Semantic Entity Inspection (0 AI calls)
 */
export function inspectEntity(
  entityId: string,
  model: AuthoritativeSemanticModel,
  stepIndex: number = 0,
) {
  const ent = model.world.entities.find((e) => e.id === entityId);
  if (!ent) {
    return null;
  }

  const currentState = model.states[stepIndex] || model.states[0];
  const stateEnt = currentState?.entities.get(entityId) || ent;

  // Outgoing & incoming connections
  const incoming = model.world.relationships.filter(
    (r) => r.target === entityId,
  );
  const outgoing = model.world.relationships.filter(
    (r) => r.source === entityId,
  );

  const relevantInvariants = model.invariants.filter(
    (inv) => inv.scope === "global" || inv.scope === entityId,
  );

  // Causal influences
  const currentTrans =
    stepIndex > 0 ? model.transformations[stepIndex - 1] : undefined;

  const causes = outgoing.map(
    (r) =>
      r.causalMeaning ||
      `${r.type} targeting ${
        model.world.entities.find((e) => e.id === r.target)?.label || r.target
      }`,
  );
  const effects = incoming.map(
    (r) =>
      r.causalMeaning ||
      `${r.type} initiated by ${
        model.world.entities.find((e) => e.id === r.source)?.label || r.source
      }`,
  );

  return {
    id: ent.id,
    label: ent.label,
    type: ent.type,
    role: ent.semanticRole,
    value: stateEnt.value,
    state: stateEnt.state,
    properties: stateEnt.properties,
    stateType: currentState.stateType || stateEnt.state || "normal",
    persistence: currentState.persistence || "permanent",
    currentTransformation: currentTrans?.title,
    causes,
    effects,
    incomingConnections: incoming.map((r) => ({
      from: r.source,
      fromLabel:
        model.world.entities.find((e) => e.id === r.source)?.label ||
        r.source,
      type: r.type,
      category: r.category,
    })),
    outgoingConnections: outgoing.map((r) => ({
      to: r.target,
      toLabel:
        model.world.entities.find((e) => e.id === r.target)?.label ||
        r.target,
      type: r.type,
      category: r.category,
    })),
    invariants: relevantInvariants.map((i) => i.statement),
  };
}

/**
 * Local Semantic Relationship Inspection (0 AI calls)
 */
export function inspectRelationship(
  relationshipId: string,
  model: AuthoritativeSemanticModel,
  stepIndex: number = 0,
) {
  const rel = model.world.relationships.find((r) => r.id === relationshipId);
  if (!rel) {
    return null;
  }

  const currentState = model.states[stepIndex] || model.states[0];
  const isActive = currentState?.relationships.has(relationshipId) ?? false;
  const sourceEnt = model.world.entities.find((e) => e.id === rel.source);
  const targetEnt = model.world.entities.find((e) => e.id === rel.target);

  const causalMeaning =
    rel.causalMeaning ||
    `${rel.type} relationship: '${sourceEnt?.label || rel.source}' -> '${
      targetEnt?.label || rel.target
    }'`;

  const whyExists = `Preserves semantic connectivity and data/control flow from '${
    sourceEnt?.label || rel.source
  }' to '${targetEnt?.label || rel.target}'.`;

  return {
    id: rel.id,
    source: rel.source,
    target: rel.target,
    sourceLabel: sourceEnt?.label || rel.source,
    targetLabel: targetEnt?.label || rel.target,
    type: rel.type,
    category: rel.category || "connected_to",
    causalMeaning,
    whyExists,
    isActive,
    properties: rel.properties || {},
  };
}

/**
 * Local "What Changed?" explanation derived from semantic diffs (0 AI calls)
 */
export function getWhatChanged(
  stepIndex: number,
  model: AuthoritativeSemanticModel,
): SemanticExplanation | null {
  if (stepIndex <= 0 || stepIndex > model.transformations.length) {
    return null;
  }
  const t = model.transformations[stepIndex - 1];
  const fromState = model.states[t.fromStateIndex];
  const toState = model.states[t.toStateIndex];

  return ExplanationEngine.deriveExplanation(
    t,
    fromState,
    toState,
    model.invariants,
  );
}

/**
 * Local "Why?" causal path tracing (0 AI calls)
 */
export function getWhy(stepIndex: number, model: AuthoritativeSemanticModel) {
  if (stepIndex <= 0 || stepIndex > model.transformations.length) {
    return null;
  }
  const t = model.transformations[stepIndex - 1];
  return WhyEngine.traceCausalReasoning(t, model);
}

/**
 * Local Counterfactual "What If?" evaluation (0 AI calls)
 */
export function evaluateWhatIf(
  mutation: CounterfactualMutation,
  stepIndex: number,
  model: AuthoritativeSemanticModel,
): CounterfactualResult {
  const currentState = model.states[stepIndex] || model.states[0];
  return CounterfactualEngine.evaluateWhatIf(mutation, currentState, model);
}

/**
 * Local Interactive Practice Quiz derived from model invariants (0 AI calls)
 */
export function getPracticeQuiz(
  stepIndex: number,
  model: AuthoritativeSemanticModel,
) {
  const inv = model.invariants[0];
  const rawObjective = model.problem.objective || model.problem.question || "this concept";
  const shortTopic =
    rawObjective.length > 64
      ? `${rawObjective.slice(0, 64).replace(/\s+\S*$/, "")}`
      : rawObjective;
  const isAlgorithmic =
    /\b(array|tree|bst|avl|heap|graph|sort|search|stack|queue|linked\s*list|hash|pointer|recursion|dp|dijkstra|bfs|dfs|hanoi)\b/i.test(
      `${model.concept || ""} ${rawObjective}`,
    );

  const question = `Which core principle must remain true during "${shortTopic}"?`;
  const correctAnswer = inv
    ? inv.statement
    : isAlgorithmic
    ? "Every consecutive state transition must preserve structural invariants and entity identity."
    : "Each stage follows a directional cause-and-effect pathway connecting inputs to outputs.";

  const options = isAlgorithmic
    ? [
        correctAnswer,
        "Nodes must never change their states",
        "Pointers must always point in reverse order",
        "Operations must execute without checking constraints",
      ]
    : [
        correctAnswer,
        "Stages occur in an arbitrary order with no directional flow",
        "Components operate in isolation without exchanging matter, energy, or signals",
        "Outputs bypass intermediate stages and return unchanged",
      ];

  return {
    question,
    options,
    correctIndex: 0,
    explanation: `Correct: "${correctAnswer}" is an essential correctness principle of this concept.`,
  };
}

/**
 * Universal 6-Question Pedagogical Explanation
 * Answers What changed? Why? How? What caused it? What must now be true? What happens next?
 */
export function getStructuredExplanation(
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
  if (stepIndex <= 0 || stepIndex > model.transformations.length) {
    return null;
  }
  const t = model.transformations[stepIndex - 1];
  const isFinal = stepIndex === model.transformations.length;
  const nextTrans = !isFinal ? model.transformations[stepIndex] : undefined;

  return {
    whatChanged: t.whatChanged || t.title,
    whyChanged:
      t.whyChanged ||
      t.purpose ||
      "Preserve system invariant and advance learning goal.",
    howItHappened: t.action || t.explanation,
    whatCausedIt:
      t.cause ||
      (t.causalRole
        ? `Causal role: ${t.causalRole}`
        : "Deterministic progression event"),
    whatMustNowBeTrue:
      t.postconditions && t.postconditions.length > 0
        ? t.postconditions.join("; ")
        : `State index ${stepIndex} invariants and consistency criteria hold.`,
    whatHappensNext: nextTrans
      ? `Transitions to "${nextTrans.title}": ${nextTrans.purpose}`
      : "Final verified state reached. All invariants and objectives are satisfied.",
  };
}

/**
 * Dynamic Misconception Intelligence
 * Derives universal misconception patterns from model state persistence and decision topology.
 */
export function getConceptMisconceptions(
  model: AuthoritativeSemanticModel,
): Array<{
  misconception: string;
  correction: string;
  whyConfusing: string;
}> {
  const list: Array<{
    misconception: string;
    correction: string;
    whyConfusing: string;
  }> = [];

  // 1. Temporary vs permanent state
  const hasIntermediate = model.states.some(
    (s) => s.isIntermediate || s.persistence === "temporary",
  );
  if (hasIntermediate) {
    list.push({
      misconception:
        "Assuming in-flight or intermediate modifications are already permanent.",
      correction:
        "Intermediate states are uncommitted and subject to validation, compensation, or rollback.",
      whyConfusing:
        "Visual changes appear immediately on canvas, so learners often assume they are already permanently committed.",
    });
  }

  // 2. Decision and failure branch
  const hasDecisionsOrBranches =
    (model.decisions && model.decisions.length > 0) ||
    model.transformations.some(
      (t) =>
        t.decision !== undefined ||
        t.stateType === "decision" ||
        t.branchType === "failure" ||
        t.branchType === "recovery",
    ) ||
    model.states.some(
      (s) =>
        s.activeDecision !== undefined ||
        s.stateType === "decision" ||
        s.stateType === "failure",
    );
  if (hasDecisionsOrBranches) {
    list.push({
      misconception: "Assuming a process always succeeds unconditionally.",
      correction:
        "Condition evaluation determines discrete alternative outcomes including failure and recovery branches.",
      whyConfusing:
        "Happy-path bias leads learners to overlook preconditions and error handling branches.",
    });
  }

  // 3. Causality vs correlation
  list.push({
    misconception:
      "Assuming simultaneous visual movements mean independent uncaused actions.",
    correction:
      "Every state transition is causally driven by explicit triggers, message transmissions, or invariant enforcement.",
    whyConfusing:
      "Composite animations can obscure the underlying directional causal dependencies.",
  });

  return list;
}
