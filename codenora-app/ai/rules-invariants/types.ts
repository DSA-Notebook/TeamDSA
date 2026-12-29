/**
 * Dynamic Rule, Invariant, and Derived Value Types
 */

import type { SemanticState } from "../semantic-world";
import type { Confidence } from "../confidence-model";

// ============================================================================
// Dynamic Rule System
// ============================================================================

export interface Rule {
  id: string;
  description: string;
  scope: string; // 'global' | entityId | relationshipType
  conditions: string[];
  consequences: string[];
  validationMethod?: (state: SemanticState) => boolean;
  priority: number;
  source: "ai" | "domain" | "deterministic" | "user";
}

// ============================================================================
// Dynamic Invariant System
// ============================================================================

export type InvariantSeverity = "critical" | "warning" | "advisory";

export type ConstraintCategory =
  | "relational"
  | "algebraic"
  | "structural"
  | "temporal"
  | "sequential"
  | "topological"
  | "range"
  | "type"
  | "conservation"
  | "dependency"
  | "causal";

export interface Invariant {
  id: string;
  statement: string;
  category?: ConstraintCategory;
  scope: string; // 'global' | entityId | 'timeline'
  predicate?: (state: SemanticState) => boolean;
  evaluator?: (
    state: SemanticState,
    history?: SemanticState[],
  ) => { holds: boolean; details?: string };
  severity: InvariantSeverity;
  source: string;
  description?: string;
}

export interface InvariantViolationExplanation {
  invariantId: string;
  statement: string;
  severity: InvariantSeverity;
  stateIndex: number;
  whatBecameInvalid: string;
  whyInvalid: string;
  whichInvariant: string;
  consequence: string;
  restorationAction: string;
  details?: string;
}

export interface InvariantValidationReport {
  valid: boolean;
  violations: Array<{
    invariantId: string;
    statement: string;
    severity: InvariantSeverity;
    stateIndex: number;
    details?: string;
  }>;
  explanations?: InvariantViolationExplanation[];
}

// ============================================================================
// Dynamic Derived Values
// ============================================================================

export interface DerivedValueDefinition {
  id: string;
  label: string;
  formula?: string;
  dependencies: string[];
  calculate?: (state: SemanticState) => unknown;
  source: "deterministic" | "inferred";
  validation?: (val: unknown) => boolean;
}

export interface DerivedValue {
  id: string;
  label: string;
  value: unknown;
  formula?: string;
  dependencies: string[];
  source: string;
  confidence: Confidence;
}
