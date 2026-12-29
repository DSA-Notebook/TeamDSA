/**
 * SMART ZERO — Formal Operation Evaluation, Conversion, Execution & Rollback
 */

import { CONTRACT_VERSIONS } from "../versions";
import { checkOperationCapability } from "../capability-manifest";
import {
  sanitizeModelPayload,
  sanitizeUntrustedString,
} from "../security-sanitizer";
import { TransformationOperationRegistry } from "./registry";

import type {
  FormalExecutionReport,
  FormalTransformationOperation,
  OperationExecutionState,
  TransformationCondition,
} from "./types";

/**
 * Evaluates preconditions or postconditions deterministically against current state.
 */
export function evaluateConditions(
  state: OperationExecutionState,
  conditions: TransformationCondition[],
): { satisfied: boolean; failures: string[] } {
  const failures: string[] = [];
  for (const cond of conditions) {
    if (cond.kind === "entity_exists" && cond.targetId) {
      if (!state.entities.has(cond.targetId)) {
        failures.push(
          `Precondition/postcondition failed: entity '${cond.targetId}' must exist (${cond.description})`,
        );
      }
    } else if (cond.kind === "entity_absent" && cond.targetId) {
      if (state.entities.has(cond.targetId)) {
        failures.push(
          `Precondition/postcondition failed: entity '${cond.targetId}' must be absent (${cond.description})`,
        );
      }
    } else if (cond.kind === "relationship_exists" && cond.targetId) {
      if (!state.relationships.has(cond.targetId)) {
        failures.push(
          `Relationship '${cond.targetId}' must exist (${cond.description})`,
        );
      }
    } else if (cond.kind === "relationship_absent" && cond.targetId) {
      if (state.relationships.has(cond.targetId)) {
        failures.push(
          `Relationship '${cond.targetId}' must be absent (${cond.description})`,
        );
      }
    }
  }
  return { satisfied: failures.length === 0, failures };
}

/**
 * Converts a legacy Visual DSL action object into a validated FormalTransformationOperation.
 */
export function toFormalTransformationOperation(
  rawOp: Record<string, unknown>,
  stepId?: string,
): FormalTransformationOperation | null {
  const { value: sanitized } =
    sanitizeModelPayload<Record<string, unknown>>(rawOp);
  const opId = sanitizeUntrustedString(
    String(sanitized.type || sanitized.op || sanitized.operationId || ""),
    100,
  ).value.trim();
  if (!opId) return null;

  const contract = TransformationOperationRegistry.get(opId);
  const targetIds: string[] = [];
  if (typeof sanitized.target === "string" && sanitized.target)
    targetIds.push(sanitized.target);
  if (
    typeof sanitized.id === "string" &&
    sanitized.id &&
    !targetIds.includes(sanitized.id)
  ) {
    targetIds.push(sanitized.id);
  }
  if (Array.isArray(sanitized.targets)) {
    for (const t of sanitized.targets) {
      if (typeof t === "string" && t && !targetIds.includes(t))
        targetIds.push(t);
    }
  }

  const formal: FormalTransformationOperation = {
    operationId: opId,
    operationVersion:
      contract?.version || CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    stepId,
    targetIds,
    inputs: sanitized,
    preconditions: [],
    postconditions: [],
    onFailure: "rollback_operation",
  };
  if (contract) {
    formal.preconditions = contract.defaultPreconditions(formal);
    formal.postconditions = contract.defaultPostconditions(formal);
  }
  return formal;
}

/**
 * Executes a FormalTransformationOperation deterministically with:
 * - Capability manifest allowlist enforcement
 * - Precondition verification
 * - Snapshot & automatic rollback on failure/postcondition violation
 * - Inverse metadata generation for undo/redo & replay
 */
export function executeFormalOperation(
  state: OperationExecutionState,
  operation: FormalTransformationOperation,
): FormalExecutionReport {
  const capCheck = checkOperationCapability(operation.operationId);
  if (!capCheck.supported) {
    return {
      success: false,
      operationId: operation.operationId,
      errors: [
        capCheck.reason || `Unsupported operation '${operation.operationId}'`,
      ],
      semanticChanges: [],
      relationshipChanges: [],
    };
  }

  const contract = TransformationOperationRegistry.get(operation.operationId);
  if (!contract) {
    return {
      success: false,
      operationId: operation.operationId,
      errors: [
        `No deterministic handler registered for '${operation.operationId}'`,
      ],
      semanticChanges: [],
      relationshipChanges: [],
    };
  }

  const preCheck = evaluateConditions(state, operation.preconditions || []);
  if (!preCheck.satisfied) {
    return {
      success: false,
      operationId: operation.operationId,
      errors: preCheck.failures,
      semanticChanges: [],
      relationshipChanges: [],
    };
  }

  // Snapshot affected state for atomic rollback if postconditions fail
  const prevEntities = new Map(state.entities);
  const prevRelationships = new Map(state.relationships);
  const prevGroups = new Map(state.groups);

  const result = contract.execute(state, operation);
  if (!result.success) {
    state.entities = prevEntities;
    state.relationships = prevRelationships;
    state.groups = prevGroups;
    return {
      success: false,
      operationId: operation.operationId,
      errors: [result.error || `Operation '${operation.operationId}' failed`],
      semanticChanges: [],
      relationshipChanges: [],
    };
  }

  const postCheck = evaluateConditions(state, operation.postconditions || []);
  if (!postCheck.satisfied) {
    state.entities = prevEntities;
    state.relationships = prevRelationships;
    state.groups = prevGroups;
    return {
      success: false,
      operationId: operation.operationId,
      errors: postCheck.failures,
      semanticChanges: [],
      relationshipChanges: [],
    };
  }

  return {
    success: true,
    operationId: operation.operationId,
    errors: [],
    semanticChanges: result.semanticChanges,
    relationshipChanges: result.relationshipChanges,
    inverse: result.inverse || operation.inverse,
  };
}

/**
 * Deterministically reverses a previously executed FormalTransformationOperation
 * using its recorded inverse descriptor (supporting undo/redo and step rollback).
 */
export function rollbackFormalOperation(
  state: OperationExecutionState,
  inverse: FormalTransformationOperation["inverse"],
): FormalExecutionReport {
  if (!inverse) {
    return {
      success: false,
      operationId: "rollback",
      errors: ["No inverse operation recorded for rollback"],
      semanticChanges: [],
      relationshipChanges: [],
    };
  }

  // Note: for entity recreation via inverse "update" after delete, ensure placeholder exists
  if (
    inverse.operationId === "update" &&
    inverse.targetIds[0] &&
    !state.entities.has(inverse.targetIds[0])
  ) {
    const id = inverse.targetIds[0];
    state.entities.set(id, {
      id,
      type: String(inverse.inputs.type || "Box"),
      label: String(inverse.inputs.label || ""),
      properties: (inverse.inputs.properties as Record<string, unknown>) || {},
    });
    return {
      success: true,
      operationId: "rollback:restore_entity",
      errors: [],
      semanticChanges: [{ entityId: id, changeType: "create" }],
      relationshipChanges: [],
    };
  }

  const formalInverse: FormalTransformationOperation = {
    operationId: inverse.operationId,
    operationVersion: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    targetIds: inverse.targetIds,
    inputs: inverse.inputs,
    preconditions: [],
    postconditions: [],
    onFailure: "skip_with_warning",
  };
  return executeFormalOperation(state, formalInverse);
}
