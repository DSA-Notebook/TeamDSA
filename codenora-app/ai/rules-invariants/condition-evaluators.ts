/**
 * Pre/Postcondition Evaluators, Violation Explanations, and Dynamic Constraint Synthesizer
 */

import type { SemanticState } from "../semantic-world";
import type {
  ConstraintCategory,
  InvariantSeverity,
  InvariantViolationExplanation,
} from "./types";
import {
  evaluateAcyclic,
  evaluateAVL,
  evaluateBST,
  evaluateConservation,
  evaluateMathematicalConstraints,
  evaluateOrdering,
  evaluateRangeValidity,
  evaluateReferenceValidity,
  evaluateTransactionIntegrity,
} from "./structural-evaluators";

export function evaluatePreconditions(
  preconditions: string[],
  state: SemanticState,
): { satisfied: boolean; failures: string[] } {
  if (!preconditions || preconditions.length === 0) {
    return { satisfied: true, failures: [] };
  }
  const failures: string[] = [];
  for (const p of preconditions) {
    // 1. Entity existence check
    const entityMatch = p.match(
      /(?:entity\s+|node\s+|component\s+)?['"]?([a-zA-Z0-9_-]+)['"]?\s+(?:must\s+)?(?:exists?|is\s+present|ready)/i,
    );
    if (entityMatch && entityMatch[1]) {
      const entName = entityMatch[1];
      const hasEnt = Array.from(state.entities.values()).some(
        (e) =>
          e.id === entName || e.label.toLowerCase() === entName.toLowerCase(),
      );
      if (!hasEnt) {
        failures.push(
          `Precondition failed: required entity '${entName}' is not present in state ${state.index}`,
        );
        continue;
      }
    }

    // 2. Status check
    const statusMatch = p.match(
      /['"]?([a-zA-Z0-9_-]+)['"]?\s+(?:is\s+in\s+state|status\s+is|is)\s+['"]?([a-zA-Z0-9_-]+)['"]?/i,
    );
    if (statusMatch && statusMatch[1] && statusMatch[2]) {
      const entName = statusMatch[1];
      const expectedState = statusMatch[2].toLowerCase();
      const ent = Array.from(state.entities.values()).find(
        (e) =>
          e.id === entName || e.label.toLowerCase() === entName.toLowerCase(),
      );
      if (
        ent &&
        ent.state &&
        ent.state.toLowerCase() !== expectedState &&
        !["completed", "active", "ready", "normal"].includes(expectedState)
      ) {
        failures.push(
          `Precondition failed: entity '${ent.label}' state '${ent.state}' != expected '${expectedState}'`,
        );
        continue;
      }
    }
  }

  return {
    satisfied: failures.length === 0,
    failures,
  };
}

export function evaluatePostconditions(
  postconditions: string[],
  state: SemanticState,
): { satisfied: boolean; failures: string[] } {
  if (!postconditions || postconditions.length === 0) {
    return { satisfied: true, failures: [] };
  }
  const failures: string[] = [];
  for (const p of postconditions) {
    // Value constraint matching
    const assignMatch = p.match(
      /['"]?([a-zA-Z0-9_-]+)['"]?\s*(?:=|is|becomes|reaches)\s*([₹$]?\d+(?:\.\d+)?|[a-zA-Z0-9_-]+)/i,
    );
    if (assignMatch && assignMatch[1] && assignMatch[2]) {
      const entName = assignMatch[1];
      const rawExpected = assignMatch[2].replace(/[₹$,]/g, "");
      const numExpected = Number(rawExpected);
      const ent = Array.from(state.entities.values()).find(
        (e) =>
          e.id === entName || e.label.toLowerCase() === entName.toLowerCase(),
      );
      if (ent && ent.value !== undefined) {
        const rawVal = String(ent.value).replace(/[₹$,]/g, "");
        const numVal = Number(rawVal);
        if (!Number.isNaN(numExpected) && !Number.isNaN(numVal)) {
          if (Math.abs(numVal - numExpected) > 0.001) {
            failures.push(
              `Postcondition failed: '${ent.label}' value ${ent.value} does not match expected ${assignMatch[2]}`,
            );
            continue;
          }
        } else if (rawVal.toLowerCase() !== rawExpected.toLowerCase()) {
          failures.push(
            `Postcondition failed: '${ent.label}' value '${ent.value}' does not match expected '${assignMatch[2]}'`,
          );
          continue;
        }
      }
    }
  }

  return {
    satisfied: failures.length === 0,
    failures,
  };
}

export function explainInvariantViolation(
  violation: {
    invariantId: string;
    statement: string;
    severity: InvariantSeverity;
    stateIndex: number;
    details?: string;
  },
  state: SemanticState,
): InvariantViolationExplanation {
  const details = violation.details || violation.statement;
  const whatBecameInvalid = details;
  const whichInvariant = violation.statement;
  let whyInvalid = `The system entered state ${state.index} (${
    state.name || state.id
  }) which violates constraint "${violation.statement}".`;
  let consequence =
    "The system cannot commit or consider this state valid without restorative intervention.";
  let restorationAction =
    "Apply a compensating transformation, rollback, or rebalancing operation to restore invariant validity.";

  const text = `${violation.statement} ${details}`.toLowerCase();
  if (text.includes("balance") || text.includes("avl")) {
    whyInvalid =
      "The height differential between left and right subtrees exceeds the allowable balance threshold factor of 1.";
    consequence =
      "Search and insertion operations degrade from logarithmic O(log N) toward linear O(N) complexity.";
    restorationAction =
      "Perform tree rotation (LL, RR, LR, or RL) on the critical unbalance pivot node.";
  } else if (text.includes("bst") || text.includes("binary search tree")) {
    whyInvalid =
      "A node key violates the Binary Search Tree ordering property (left < root < right).";
    consequence =
      "Binary search lookups will fail to find existing keys or branch into wrong subtrees.";
    restorationAction =
      "Relocate the misplaced node to its correct BST position or adjust parent pointers.";
  } else if (
    text.includes("order") ||
    text.includes("sorted") ||
    text.includes("monotonic")
  ) {
    whyInvalid =
      "The sequential ordering constraint is violated between adjacent elements in the sequence.";
    consequence =
      "Sorted sequence guarantees, binary search, or priority scheduling are invalidated.";
    restorationAction =
      "Reorder or swap the misordered elements to restore valid monotonic sequence order.";
  } else if (
    text.includes("range") ||
    text.includes("boundary") ||
    text.includes("pointer index")
  ) {
    whyInvalid =
      "An entity value or pointer index exceeded its allowable domain boundary.";
    consequence =
      "Out-of-bounds access, illegal memory reference, or unnormalized value occurs.";
    restorationAction =
      "Clamp value to boundary limits or validate pointer termination bounds.";
  } else if (
    text.includes("reference") ||
    text.includes("pointer") ||
    text.includes("dangling") ||
    text.includes("relationship")
  ) {
    whyInvalid =
      "A connector or pointer references an entity ID that does not exist in the active semantic world.";
    consequence =
      "Graph traversal, message routing, or pointer dereference reaches undefined endpoints.";
    restorationAction =
      "Re-anchor the connector to a valid entity ID or prune obsolete disconnected relationships.";
  } else if (
    text.includes("conservation") ||
    text.includes("atomicity") ||
    text.includes("total") ||
    text.includes("money") ||
    text.includes("energy")
  ) {
    whyInvalid =
      "Total conserved value (energy, balance, mass, or resource count) changed without an external input/output conduit.";
    consequence =
      "Conservation integrity broken; resources were created or destroyed illegally.";
    restorationAction =
      "Execute rollback operation to restore the last verified checkpoint state or apply inverse compensating transaction.";
  } else if (
    text.includes("equation") ||
    text.includes("math") ||
    text.includes("probability")
  ) {
    whyInvalid =
      "Mathematical constraint, non-negativity rule, or probability normalization condition was violated.";
    consequence =
      "System model yields physically impossible or mathematically non-convergent results.";
    restorationAction =
      "Re-evaluate governing equation steps or normalize parameter values.";
  }

  return {
    invariantId: violation.invariantId,
    statement: violation.statement,
    severity: violation.severity,
    stateIndex: violation.stateIndex,
    whatBecameInvalid,
    whyInvalid,
    whichInvariant,
    consequence,
    restorationAction,
    details,
  };
}

export function synthesizeConstraintEvaluator(
  statement: string,
  category?: ConstraintCategory,
): (
  state: SemanticState,
  history?: SemanticState[],
) => { holds: boolean; details?: string } {
  const text = statement.toLowerCase();

  if (
    text.includes("bst") ||
    text.includes("binary search tree") ||
    text.includes("search tree order")
  ) {
    return (state) => evaluateBST(state);
  }

  if (
    text.includes("avl") ||
    text.includes("balance") ||
    text.includes("balanced factor")
  ) {
    return (state) => evaluateAVL(state);
  }

  if (
    text.includes("acyclic") ||
    text.includes("no cycle") ||
    text.includes("cycle-free")
  ) {
    return (state) => evaluateAcyclic(state);
  }

  if (
    text.includes("order") ||
    text.includes("sorted") ||
    text.includes("monotonic")
  ) {
    const isDesc = text.includes("descend");
    return (state) =>
      evaluateOrdering(state, isDesc ? "descending" : "ascending");
  }

  if (
    text.includes("range") ||
    text.includes("boundary") ||
    text.includes("bounds") ||
    text.includes("within")
  ) {
    return (state) => evaluateRangeValidity(state);
  }

  if (
    text.includes("reference") ||
    text.includes("pointer") ||
    text.includes("valid pointer") ||
    text.includes("not null")
  ) {
    return (state) => evaluateReferenceValidity(state);
  }

  if (
    text.includes("equation") ||
    text.includes("formula") ||
    text.includes("probability") ||
    text.includes("equilibrium")
  ) {
    return (state, history) => evaluateMathematicalConstraints(state, history);
  }

  if (
    text.includes("conservation") ||
    text.includes("conserve") ||
    text.includes("constant total")
  ) {
    return (state, history) => evaluateConservation(state, history);
  }

  if (
    text.includes("transaction") ||
    text.includes("acid") ||
    text.includes("commit") ||
    text.includes("rollback")
  ) {
    return (state) => evaluateTransactionIntegrity(state);
  }

  if (text.includes("unique") || text.includes("distinct")) {
    return (state) => {
      const seen = new Set<string>();
      for (const ent of state.entities.values()) {
        const val = String(ent.value ?? ent.label);
        if (seen.has(val)) {
          return {
            holds: false,
            details: `Uniqueness violated: duplicate value '${val}'`,
          };
        }
        seen.add(val);
      }
      return { holds: true };
    };
  }

  // Universal structural integrity evaluator
  return (state) => {
    for (const [id, ent] of state.entities.entries()) {
      if (!id || !ent.label) {
        return {
          holds: false,
          details: `Entity integrity violated: missing ID or label in state ${state.index}`,
        };
      }
    }
    for (const rel of state.relationships.values()) {
      if (!state.entities.has(rel.source) || !state.entities.has(rel.target)) {
        return {
          holds: false,
          details: `Dangling relationship '${rel.id}': (${rel.source} -> ${rel.target})`,
        };
      }
    }
    return { holds: true };
  };
}
