/**
 * SMART ZERO — Transformation Operation Registry & State Helpers
 */

import type {
  FormalTransformationOperation,
  OperationExecutionState,
  OperationHandlerResult,
  RegisteredOperationContract,
  SemanticChangeRecord,
} from "./types";

export function cloneEntitySnapshot(
  entity: any,
): Record<string, unknown> | undefined {
  if (!entity || typeof entity !== "object") return undefined;
  return JSON.parse(JSON.stringify(entity));
}

export function ensureTargetId(
  op: FormalTransformationOperation,
  prefix: string,
): string {
  if (op.targetIds.length > 0 && op.targetIds[0]) {
    return op.targetIds[0];
  }
  const inputId =
    typeof op.inputs.id === "string" && op.inputs.id ? op.inputs.id : undefined;
  if (inputId) return inputId;
  const targetId =
    typeof op.inputs.target === "string" && op.inputs.target
      ? op.inputs.target
      : undefined;
  if (targetId) return targetId;
  return `${prefix}-${Date.now().toString(36)}`;
}

export function upsertSemanticEntity(
  state: OperationExecutionState,
  id: string,
  entity: Record<string, unknown>,
  changeType: SemanticChangeRecord["changeType"],
): OperationHandlerResult {
  const existing = state.entities.get(id);
  const before = cloneEntitySnapshot(existing);
  const nextEntity = existing
    ? {
        ...existing,
        ...entity,
        id,
        properties: {
          ...(existing.properties || {}),
          ...((entity.properties as Record<string, unknown>) || {}),
        },
      }
    : { ...entity, id };

  state.entities.set(id, nextEntity);

  return {
    success: true,
    semanticChanges: [
      {
        entityId: id,
        changeType: existing ? "update" : changeType,
        before,
        after: cloneEntitySnapshot(nextEntity),
      },
    ],
    relationshipChanges: [],
    inverse: existing
      ? {
          operationId: "update",
          targetIds: [id],
          inputs: { target: id, ...(before || {}) },
        }
      : {
          operationId: "delete",
          targetIds: [id],
          inputs: { target: id },
        },
  };
}

class TransformationOperationRegistryImpl {
  private readonly contracts = new Map<string, RegisteredOperationContract>();

  register(contract: RegisteredOperationContract): void {
    this.contracts.set(contract.operationId, contract);
  }

  get(operationId: string): RegisteredOperationContract | undefined {
    return this.contracts.get(operationId);
  }

  has(operationId: string): boolean {
    return this.contracts.has(operationId);
  }

  listIds(): string[] {
    return Array.from(this.contracts.keys());
  }
}

export const TransformationOperationRegistry =
  new TransformationOperationRegistryImpl();
