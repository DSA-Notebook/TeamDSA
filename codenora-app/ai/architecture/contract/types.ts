/**
 * SMART ZERO — Formal Transformation Operation Contract Types
 */

export interface TransformationCondition {
  kind:
    | "entity_exists"
    | "entity_absent"
    | "relationship_exists"
    | "relationship_absent"
    | "non_empty_input"
    | "custom";
  targetId?: string;
  field?: string;
  description: string;
}

export interface SemanticChangeRecord {
  entityId: string;
  changeType:
    | "create"
    | "update"
    | "highlight"
    | "move"
    | "resize"
    | "delete"
    | "group"
    | "ungroup";
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export interface RelationshipChangeRecord {
  relationshipId: string;
  changeType: "create" | "update" | "delete";
  from?: string;
  to?: string;
  relationType?: string;
}

export interface FormalTransformationOperation {
  operationId: string;
  operationVersion: string;
  stepId?: string;
  targetIds: string[];
  inputs: Record<string, unknown>;
  preconditions: TransformationCondition[];
  expectedOutputs?: Record<string, unknown>;
  semanticChanges?: SemanticChangeRecord[];
  relationshipChanges?: RelationshipChangeRecord[];
  inverse?: {
    operationId: string;
    targetIds: string[];
    inputs: Record<string, unknown>;
  };
  postconditions: TransformationCondition[];
  onFailure: "abort_step" | "rollback_operation" | "skip_with_warning";
}

export interface OperationExecutionState {
  entities: Map<string, any>;
  relationships: Map<string, any>;
  groups: Map<string, any>;
}

export interface OperationHandlerResult {
  success: boolean;
  error?: string;
  semanticChanges: SemanticChangeRecord[];
  relationshipChanges: RelationshipChangeRecord[];
  inverse?: {
    operationId: string;
    targetIds: string[];
    inputs: Record<string, unknown>;
  };
}

export type FormalOperationExecutor = (
  state: OperationExecutionState,
  op: FormalTransformationOperation,
) => OperationHandlerResult;

export interface RegisteredOperationContract {
  operationId: string;
  version: string;
  requiredInputs: string[];
  defaultPreconditions: (
    op: FormalTransformationOperation,
  ) => TransformationCondition[];
  defaultPostconditions: (
    op: FormalTransformationOperation,
  ) => TransformationCondition[];
  execute: FormalOperationExecutor;
}

export interface FormalExecutionReport {
  success: boolean;
  operationId: string;
  errors: string[];
  semanticChanges: SemanticChangeRecord[];
  relationshipChanges: RelationshipChangeRecord[];
  inverse?: FormalTransformationOperation["inverse"];
}
