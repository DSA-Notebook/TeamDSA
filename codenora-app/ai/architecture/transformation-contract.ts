/**
 * SMART ZERO — Formal Transformation Operation Contract
 *
 * Defines strict, allowlisted, inspectable transformation operations with:
 * - operationId & contract version
 * - target IDs, preconditions, inputs, expectedOutputs
 * - semanticChanges & relationshipChanges
 * - inverse operation descriptors for deterministic undo/redo & replay
 * - postconditions & recoverable failure reporting
 *
 * No arbitrary JS/eval execution is permitted anywhere in transformation execution.
 */

import { registerCreateHandlers } from "./contract/create-handlers";
import { registerMutationHandlers } from "./contract/mutation-handlers";
import { TransformationOperationRegistry } from "./contract/registry";

registerCreateHandlers(TransformationOperationRegistry);
registerMutationHandlers(TransformationOperationRegistry);

export type {
  FormalExecutionReport,
  FormalOperationExecutor,
  FormalTransformationOperation,
  OperationExecutionState,
  OperationHandlerResult,
  RegisteredOperationContract,
  RelationshipChangeRecord,
  SemanticChangeRecord,
  TransformationCondition,
} from "./contract/types";
export { TransformationOperationRegistry } from "./contract/registry";
export {
  evaluateConditions,
  executeFormalOperation,
  rollbackFormalOperation,
  toFormalTransformationOperation,
} from "./contract/executor";
