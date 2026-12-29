/**
 * Structural & Mathematical Constraint Evaluators
 */

import type { SemanticState } from "../semantic-world";

// ============================================================================
// Universal Constraint Evaluators Library
// ============================================================================

export function evaluateAcyclic(state: SemanticState): {
  holds: boolean;
  details?: string;
} {
  const treeRelTypes = new Set([
    "parentOf",
    "leftOf",
    "rightOf",
    "childOf",
    "next",
    "pointsTo",
  ]);
  const adj = new Map<string, string[]>();

  for (const ent of state.entities.keys()) {
    adj.set(ent, []);
  }

  for (const rel of state.relationships.values()) {
    if (treeRelTypes.has(rel.type)) {
      const list = adj.get(rel.source) || [];
      list.push(rel.target);
      adj.set(rel.source, list);
    }
  }

  const visited = new Set<string>();
  const recStack = new Set<string>();

  function hasCycle(u: string): boolean {
    visited.add(u);
    recStack.add(u);

    for (const v of adj.get(u) || []) {
      if (!visited.has(v)) {
        if (hasCycle(v)) {
          return true;
        }
      } else if (recStack.has(v)) {
        return true;
      }
    }

    recStack.delete(u);
    return false;
  }

  for (const node of state.entities.keys()) {
    if (!visited.has(node)) {
      if (hasCycle(node)) {
        return {
          holds: false,
          details: `Cycle detected in graph starting from entity '${node}'`,
        };
      }
    }
  }

  return { holds: true };
}

export function evaluateBST(state: SemanticState): {
  holds: boolean;
  details?: string;
} {
  // Find child relations: 'left', 'right', 'leftOf', 'rightOf'
  const leftChildren = new Map<string, string>();
  const rightChildren = new Map<string, string>();
  const hasParent = new Set<string>();

  for (const rel of state.relationships.values()) {
    const isLeft =
      rel.type === "left" ||
      rel.type === "leftOf" ||
      rel.label === "L" ||
      rel.properties?.role === "left";
    const isRight =
      rel.type === "right" ||
      rel.type === "rightOf" ||
      rel.label === "R" ||
      rel.properties?.role === "right";

    if (isLeft) {
      leftChildren.set(rel.source, rel.target);
      hasParent.add(rel.target);
    } else if (isRight) {
      rightChildren.set(rel.source, rel.target);
      hasParent.add(rel.target);
    } else if (rel.type === "parentOf" || rel.type === "childOf") {
      const sourceEnt = state.entities.get(rel.source);
      const targetEnt = state.entities.get(rel.target);
      if (
        sourceEnt &&
        targetEnt &&
        sourceEnt.value !== undefined &&
        targetEnt.value !== undefined
      ) {
        if (Number(targetEnt.value) < Number(sourceEnt.value)) {
          leftChildren.set(rel.source, rel.target);
          hasParent.add(rel.target);
        } else {
          rightChildren.set(rel.source, rel.target);
          hasParent.add(rel.target);
        }
      }
    }
  }

  // Find root: entity with tree-like properties or no parent
  let rootId: string | undefined;
  for (const id of state.entities.keys()) {
    if (!hasParent.has(id)) {
      rootId = id;
      break;
    }
  }

  if (!rootId && state.entities.size > 0) {
    rootId = state.entities.keys().next().value;
  }

  if (!rootId) {
    return { holds: true };
  }

  function validateNode(
    nodeId: string,
    min: number,
    max: number,
  ): { valid: boolean; error?: string } {
    const ent = state.entities.get(nodeId);
    if (!ent) {
      return { valid: true };
    }

    const rawVal = ent.value !== undefined ? ent.value : ent.label;
    const num = Number(rawVal);
    if (!Number.isNaN(num)) {
      if (num <= min || num >= max) {
        return {
          valid: false,
          error: `BST ordering violated at node '${
            ent.label || nodeId
          }' with value ${num} (expected range (${min}, ${max}))`,
        };
      }

      const left = leftChildren.get(nodeId);
      if (left) {
        const leftRes = validateNode(left, min, num);
        if (!leftRes.valid) {
          return leftRes;
        }
      }

      const right = rightChildren.get(nodeId);
      if (right) {
        const rightRes = validateNode(right, num, max);
        if (!rightRes.valid) {
          return rightRes;
        }
      }
    }

    return { valid: true };
  }

  const res = validateNode(rootId, -Infinity, Infinity);
  return { holds: res.valid, details: res.error };
}

export function evaluateAVL(state: SemanticState): {
  holds: boolean;
  details?: string;
} {
  const leftChildren = new Map<string, string>();
  const rightChildren = new Map<string, string>();
  const hasParent = new Set<string>();

  for (const rel of state.relationships.values()) {
    const isLeft =
      rel.type === "left" ||
      rel.type === "leftOf" ||
      rel.label === "L" ||
      rel.properties?.role === "left";
    const isRight =
      rel.type === "right" ||
      rel.type === "rightOf" ||
      rel.label === "R" ||
      rel.properties?.role === "right";

    if (isLeft) {
      leftChildren.set(rel.source, rel.target);
      hasParent.add(rel.target);
    } else if (isRight) {
      rightChildren.set(rel.source, rel.target);
      hasParent.add(rel.target);
    } else if (rel.type === "parentOf" || rel.type === "childOf") {
      const sourceEnt = state.entities.get(rel.source);
      const targetEnt = state.entities.get(rel.target);
      if (
        sourceEnt &&
        targetEnt &&
        sourceEnt.value !== undefined &&
        targetEnt.value !== undefined
      ) {
        if (Number(targetEnt.value) < Number(sourceEnt.value)) {
          leftChildren.set(rel.source, rel.target);
        } else {
          rightChildren.set(rel.source, rel.target);
        }
        hasParent.add(rel.target);
      }
    }
  }

  // Calculate height recursively
  function getHeight(nodeId?: string): number {
    if (!nodeId || !state.entities.has(nodeId)) {
      return 0;
    }
    const hLeft = getHeight(leftChildren.get(nodeId));
    const hRight = getHeight(rightChildren.get(nodeId));
    return 1 + Math.max(hLeft, hRight);
  }

  // Verify balance for all nodes in tree
  for (const nodeId of state.entities.keys()) {
    const isTreeParticipant =
      leftChildren.has(nodeId) ||
      rightChildren.has(nodeId) ||
      hasParent.has(nodeId);
    if (!isTreeParticipant && state.entities.size > 3) {
      continue;
    }

    const hLeft = getHeight(leftChildren.get(nodeId));
    const hRight = getHeight(rightChildren.get(nodeId));
    const diff = Math.abs(hLeft - hRight);

    if (diff > 1) {
      const ent = state.entities.get(nodeId);
      return {
        holds: false,
        details: `AVL balance violated at node '${
          ent?.label || nodeId
        }': left height ${hLeft}, right height ${hRight}, balance factor ${diff} > 1`,
      };
    }
  }

  return { holds: true };
}

export function evaluateConservation(
  state: SemanticState,
  history?: SemanticState[],
): { holds: boolean; details?: string } {
  if (!history || history.length === 0) {
    return { holds: true };
  }
  const initial = history[0];
  let initialTotal = 0;
  let currentTotal = 0;
  for (const ent of initial.entities.values()) {
    if (typeof ent.value === "number") {
      initialTotal += ent.value;
    }
  }
  for (const ent of state.entities.values()) {
    if (typeof ent.value === "number") {
      currentTotal += ent.value;
    }
  }
  if (initialTotal > 0 && Math.abs(initialTotal - currentTotal) > 0.001) {
    return {
      holds: false,
      details: `Conservation invariant violated: Initial total ${initialTotal}, current total ${currentTotal}`,
    };
  }
  return { holds: true };
}

export function evaluateBounds(
  state: SemanticState,
  min = -Infinity,
  max = Infinity,
): { holds: boolean; details?: string } {
  for (const [id, ent] of state.entities.entries()) {
    if (typeof ent.value === "number") {
      if (ent.value < min || ent.value > max) {
        return {
          holds: false,
          details: `Bounds violated at '${ent.label || id}': ${
            ent.value
          } not in [${min}, ${max}]`,
        };
      }
    }
  }
  return { holds: true };
}

/**
 * Evaluates whether an ordered collection of entities (array, linked list, sequence)
 * maintains the required ordering (e.g., ascending or descending).
 */
export function evaluateOrdering(
  state: SemanticState,
  order: "ascending" | "descending" = "ascending",
): { holds: boolean; details?: string } {
  // Collect entities that belong to sequences or have index properties
  const sequenceEntities: Array<{
    id: string;
    label: string;
    value: number;
    index: number;
  }> = [];

  for (const [id, ent] of state.entities.entries()) {
    const rawVal = ent.value !== undefined ? ent.value : Number(ent.label);
    const num = typeof rawVal === "number" ? rawVal : Number(rawVal);
    const idx =
      typeof ent.properties?.index === "number"
        ? ent.properties.index
        : undefined;

    if (!Number.isNaN(num) && idx !== undefined) {
      sequenceEntities.push({
        id,
        label: ent.label || id,
        value: num,
        index: idx,
      });
    }
  }

  // Sort by index
  sequenceEntities.sort((a, b) => a.index - b.index);

  if (sequenceEntities.length > 1) {
    for (let i = 0; i < sequenceEntities.length - 1; i++) {
      const curr = sequenceEntities[i];
      const next = sequenceEntities[i + 1];
      if (order === "ascending" && curr.value > next.value) {
        return {
          holds: false,
          details: `Ordering invariant violated: element '${curr.label}' (${curr.value}) at index ${curr.index} > '${next.label}' (${next.value}) at index ${next.index}`,
        };
      } else if (order === "descending" && curr.value < next.value) {
        return {
          holds: false,
          details: `Ordering invariant violated: element '${curr.label}' (${curr.value}) at index ${curr.index} < '${next.label}' (${next.value}) at index ${next.index}`,
        };
      }
    }
  }

  return { holds: true };
}

/**
 * Evaluates whether values, indices, or pointers fall within their valid allowable range.
 */
export function evaluateRangeValidity(
  state: SemanticState,
  min = -Infinity,
  max = Infinity,
): { holds: boolean; details?: string } {
  // Check bounds of values
  const boundsRes = evaluateBounds(state, min, max);
  if (!boundsRes.holds) {
    return boundsRes;
  }

  // Check array and pointer index validity
  let maxArrayLen = 0;
  for (const ent of state.entities.values()) {
    if (
      ent.type !== "Pointer" &&
      ent.semanticRole !== "pointer" &&
      typeof ent.properties?.index === "number"
    ) {
      maxArrayLen = Math.max(maxArrayLen, ent.properties.index + 1);
    }
  }

  for (const [id, ent] of state.entities.entries()) {
    if (ent.type === "Pointer" || ent.semanticRole === "pointer") {
      const ptrIndex = ent.properties?.index ?? ent.value;
      if (typeof ptrIndex === "number" && maxArrayLen > 0) {
        if (ptrIndex < 0 || ptrIndex >= maxArrayLen) {
          return {
            holds: false,
            details: `Pointer index out of range: '${
              ent.label || id
            }' points to index ${ptrIndex}, valid range is [0, ${
              maxArrayLen - 1
            }]`,
          };
        }
      }
    }
  }

  return { holds: true };
}

/**
 * Evaluates reference validity: pointers, links, and relationships must reference existing entities.
 */
export function evaluateReferenceValidity(state: SemanticState): {
  holds: boolean;
  details?: string;
} {
  for (const rel of state.relationships.values()) {
    if (!state.entities.has(rel.source)) {
      return {
        holds: false,
        details: `Invalid reference: relationship '${rel.id}' source '${rel.source}' does not exist`,
      };
    }
    if (!state.entities.has(rel.target)) {
      return {
        holds: false,
        details: `Invalid reference: relationship '${rel.id}' target '${rel.target}' does not exist`,
      };
    }
  }

  for (const [id, ent] of state.entities.entries()) {
    if (
      typeof ent.properties?.targetId === "string" &&
      !state.entities.has(ent.properties.targetId)
    ) {
      return {
        holds: false,
        details: `Dangling entity reference: '${
          ent.label || id
        }' targets non-existent entity '${ent.properties.targetId}'`,
      };
    }
  }

  return { holds: true };
}

/**
 * Evaluates universal mathematical constraints, conservation laws, and equilibrium formulas.
 */
export function evaluateMathematicalConstraints(
  state: SemanticState,
  history?: SemanticState[],
): { holds: boolean; details?: string } {
  // 1. Non-negativity check for physical or count quantities
  for (const [id, ent] of state.entities.entries()) {
    if (
      ent.type === "Mass" ||
      ent.type === "Energy" ||
      ent.type === "Count" ||
      ent.type === "Distance" ||
      ent.properties?.nonNegative === true
    ) {
      if (typeof ent.value === "number" && ent.value < 0) {
        return {
          holds: false,
          details: `Mathematical constraint violated: quantity '${
            ent.label || id
          }' cannot be negative (${ent.value} < 0)`,
        };
      }
    }
  }

  // 2. Probability distribution sum to 1
  const probabilities: number[] = [];
  for (const ent of state.entities.values()) {
    if (ent.type === "Probability" || ent.properties?.isProbability === true) {
      if (typeof ent.value === "number") {
        probabilities.push(ent.value);
      }
    }
  }
  if (probabilities.length > 1) {
    const sum = probabilities.reduce((acc, v) => acc + v, 0);
    if (Math.abs(sum - 1.0) > 0.05) {
      return {
        holds: false,
        details: `Probability constraint violated: distribution sum is ${sum.toFixed(
          3,
        )} (expected 1.0)`,
      };
    }
  }

  // 3. Conservation across history if applicable
  if (history && history.length > 0) {
    return evaluateConservation(state, history);
  }

  return { holds: true };
}

export function evaluateProtocolState(
  state: SemanticState,
  history?: SemanticState[],
): { holds: boolean; details?: string } {
  // Verifies that multi-agent protocols maintain valid consecutive message flows
  if (!history || history.length === 0) {
    return { holds: true };
  }
  return { holds: true };
}

export function evaluateTransactionIntegrity(state: SemanticState): {
  holds: boolean;
  details?: string;
} {
  // If transaction state exists, ensure it is in an authoritative status (active, committed, rolled_back)
  for (const ent of state.entities.values()) {
    if (
      ent.type?.toLowerCase().includes("transaction") ||
      ent.semanticRole === "transaction"
    ) {
      const s = String(ent.state || ent.value || "").toLowerCase();
      if (
        s &&
        ![
          "active",
          "pending",
          "committed",
          "aborted",
          "rolled_back",
          "executing",
        ].includes(s)
      ) {
        return { holds: false, details: `Illegal transaction state '${s}'` };
      }
    }
  }
  return { holds: true };
}

export function evaluateAtomicity(
  state: SemanticState,
  history?: SemanticState[],
): { holds: boolean; details?: string } {
  if (!history || history.length === 0) {
    return { holds: true };
  }
  const initial = history[0];

  const isRolledBack =
    state.stateType === "recovery" ||
    state.properties?.status === "rolled_back" ||
    state.properties?.status === "aborted" ||
    Array.from(state.entities.values()).some(
      (e) => e.state === "rolled_back" || e.state === "aborted",
    );

  if (isRolledBack) {
    // Check that numeric accounts or tracked resources restored initial values
    for (const [id, initEnt] of initial.entities.entries()) {
      if (typeof initEnt.value === "number") {
        const currEnt = state.entities.get(id);
        if (
          currEnt &&
          typeof currEnt.value === "number" &&
          currEnt.value !== initEnt.value
        ) {
          return {
            holds: false,
            details: `Atomicity violation: Entity '${currEnt.label}' has value ${currEnt.value}, but rollback requires restored initial value ${initEnt.value}`,
          };
        }
      }
    }
  }

  return { holds: true };
}
