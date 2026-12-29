/**
 * Dynamic Rule, Invariant, and Derived Value System
 *
 * Provides domain-agnostic correctness contracts:
 * - Dynamic Rule Discovery
 * - Dynamic Invariant Validation
 * - Deterministic Derived Value Computation
 */

export type {
  ConstraintCategory,
  DerivedValue,
  DerivedValueDefinition,
  Invariant,
  InvariantSeverity,
  InvariantValidationReport,
  InvariantViolationExplanation,
  Rule,
} from "./rules-invariants/types";

export {
  evaluateAcyclic,
  evaluateAtomicity,
  evaluateAVL,
  evaluateBounds,
  evaluateBST,
  evaluateConservation,
  evaluateMathematicalConstraints,
  evaluateOrdering,
  evaluateProtocolState,
  evaluateRangeValidity,
  evaluateReferenceValidity,
  evaluateTransactionIntegrity,
} from "./rules-invariants/structural-evaluators";

export {
  evaluatePostconditions,
  evaluatePreconditions,
  explainInvariantViolation,
  synthesizeConstraintEvaluator,
} from "./rules-invariants/condition-evaluators";

export { InvariantEngine } from "./rules-invariants/invariant-engine";
