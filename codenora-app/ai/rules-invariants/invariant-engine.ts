/**
 * Invariant & Derived Value Engine
 */

import type { Entity, SemanticState } from "../semantic-world";
import { CONFIDENCE_DERIVED, CONFIDENCE_KNOWN } from "../confidence-model";
import type {
  DerivedValue,
  DerivedValueDefinition,
  Invariant,
  InvariantValidationReport,
  Rule,
} from "./types";
import { evaluateAVL, evaluateBST } from "./structural-evaluators";
import {
  explainInvariantViolation,
  synthesizeConstraintEvaluator,
} from "./condition-evaluators";

// ============================================================================
// Invariant & Derived Value Engine
// ============================================================================

export class InvariantEngine {
  /**
   * Dynamically discovers universal invariants for a given problem and concept.
   */
  public static discoverInvariants(
    concept: string,
    constraints: Array<{ statement: string }>,
    entities: Entity[],
    rules: Rule[] = [],
  ): Invariant[] {
    const invariants: Invariant[] = [];
    const text = concept.toLowerCase();

    // 1. Universal Identity & Conservation Invariant (applies to ALL concepts)
    invariants.push({
      id: "inv-identity-preservation",
      statement:
        "Entities must maintain persistent semantic identity across all state transitions.",
      category: "conservation",
      scope: "global",
      severity: "critical",
      source: "universal-core",
      predicate: (state: SemanticState) => {
        for (const [id, ent] of state.entities.entries()) {
          if (!id || !ent.label) {
            return false;
          }
        }
        return true;
      },
      evaluator: (state: SemanticState) => {
        for (const [id, ent] of state.entities.entries()) {
          if (!id || !ent.label) {
            return {
              holds: false,
              details: `Missing entity ID or label in state ${state.index}`,
            };
          }
        }
        return { holds: true };
      },
    });

    // 2. Relationship Integrity Invariant
    invariants.push({
      id: "inv-relationship-integrity",
      statement:
        "All relationship endpoints must reference valid, existing entities.",
      category: "relational",
      scope: "global",
      severity: "critical",
      source: "universal-core",
      predicate: (state: SemanticState) => {
        for (const rel of state.relationships.values()) {
          if (
            !state.entities.has(rel.source) ||
            !state.entities.has(rel.target)
          ) {
            return false;
          }
        }
        return true;
      },
      evaluator: (state: SemanticState) => {
        for (const rel of state.relationships.values()) {
          if (
            !state.entities.has(rel.source) ||
            !state.entities.has(rel.target)
          ) {
            return {
              holds: false,
              details: `Dangling relationship '${rel.id}' references missing entity`,
            };
          }
        }
        return { holds: true };
      },
    });

    // 3. Concept-specific structural invariants
    if (text.includes("avl")) {
      invariants.push({
        id: "inv-avl-balance-rule",
        statement:
          "AVL Tree Balance: For every node N, |height(L) - height(R)| <= 1",
        category: "algebraic",
        scope: "terminal",
        severity: "critical",
        source: "domain:avl",
        evaluator: (state) => evaluateAVL(state),
      });
      invariants.push({
        id: "inv-bst-order-rule",
        statement:
          "Binary Search Tree Order: left children < node < right children",
        category: "algebraic",
        scope: "global",
        severity: "critical",
        source: "domain:bst",
        evaluator: (state) => evaluateBST(state),
      });
    } else if (text.includes("bst") || text.includes("binary search tree")) {
      invariants.push({
        id: "inv-bst-order-rule",
        statement:
          "Binary Search Tree Order: left children < node < right children",
        category: "algebraic",
        scope: "global",
        severity: "critical",
        source: "domain:bst",
        evaluator: (state) => evaluateBST(state),
      });
    }

    // 4. Dynamic constraints mapped to executable invariants
    for (let i = 0; i < constraints.length; i++) {
      const c = constraints[i];
      const cLower = c.statement.toLowerCase();
      const isTerminal =
        cLower.includes("balance") ||
        cLower.includes("equilibrium") ||
        cLower.includes("terminal") ||
        cLower.includes("final");
      invariants.push({
        id: `inv-constraint-${i + 1}`,
        statement: c.statement,
        category: "structural",
        scope: isTerminal ? "terminal" : "global",
        severity: "critical",
        source: "problem-constraints",
        evaluator: synthesizeConstraintEvaluator(c.statement),
      });
    }

    // 5. Invariants derived from rules
    for (const rule of rules) {
      if (rule.validationMethod) {
        invariants.push({
          id: `inv-rule-${rule.id}`,
          statement: `Rule: ${rule.description}`,
          scope: rule.scope,
          severity: rule.priority > 5 ? "critical" : "warning",
          source: `rule:${rule.id}`,
          predicate: rule.validationMethod,
          evaluator: (state) => ({
            holds: Boolean(rule.validationMethod?.(state)),
          }),
        });
      }
    }

    return invariants;
  }

  /**
   * Validates all active invariants against a specific semantic state.
   * NEVER silently skips an invariant: if an invariant lacks an evaluator,
   * an evaluator is synthesized or a violation is recorded.
   */
  public static validateStateInvariants(
    state: SemanticState,
    invariants: Invariant[],
    history?: SemanticState[],
  ): InvariantValidationReport {
    const violations: InvariantValidationReport["violations"] = [];

    for (const inv of invariants) {
      try {
        if (inv.evaluator) {
          const res = inv.evaluator(state, history);
          if (!res.holds) {
            violations.push({
              invariantId: inv.id,
              statement: inv.statement,
              severity: inv.severity,
              stateIndex: state.index,
              details:
                res.details ||
                `Invariant '${inv.statement}' failed in state ${state.index}`,
            });
          }
        } else if (inv.predicate) {
          const holds = inv.predicate(state);
          if (!holds) {
            violations.push({
              invariantId: inv.id,
              statement: inv.statement,
              severity: inv.severity,
              stateIndex: state.index,
              details: `Invariant '${inv.statement}' failed in state ${state.index}`,
            });
          }
        } else {
          // Synthesize fallback evaluator so no invariant is skipped
          const fallback = synthesizeConstraintEvaluator(
            inv.statement,
            inv.category,
          );
          const res = fallback(state, history);
          if (!res.holds) {
            violations.push({
              invariantId: inv.id,
              statement: inv.statement,
              severity: inv.severity,
              stateIndex: state.index,
              details:
                res.details || `Invariant '${inv.statement}' failed validation`,
            });
          }
        }
      } catch (err: unknown) {
        violations.push({
          invariantId: inv.id,
          statement: inv.statement,
          severity: inv.severity,
          stateIndex: state.index,
          details: `Evaluation error: ${
            err instanceof Error ? err.message : String(err)
          }`,
        });
      }
    }

    const explanations = violations.map((v) =>
      explainInvariantViolation(v, state),
    );

    return {
      valid: violations.filter((v) => v.severity === "critical").length === 0,
      violations,
      explanations,
    };
  }

  /**
   * Deterministically computes all derivable values for a given state.
   */
  public static computeDerivedValues(
    state: SemanticState,
    definitions: DerivedValueDefinition[] = [],
  ): Record<string, DerivedValue> {
    const results: Record<string, DerivedValue> = {};

    // Standard universal derived values
    const entityCount = state.entities.size;
    const relationshipCount = state.relationships.size;

    results.entityCount = {
      id: "entityCount",
      label: "Active Entities",
      value: entityCount,
      dependencies: [],
      source: "deterministic",
      confidence: CONFIDENCE_KNOWN,
    };

    results.relationshipCount = {
      id: "relationshipCount",
      label: "Active Connections",
      value: relationshipCount,
      dependencies: [],
      source: "deterministic",
      confidence: CONFIDENCE_KNOWN,
    };

    // Calculate custom definitions
    for (const def of definitions) {
      if (def.calculate) {
        try {
          const val = def.calculate(state);
          results[def.id] = {
            id: def.id,
            label: def.label,
            value: val,
            formula: def.formula,
            dependencies: def.dependencies,
            source: def.source,
            confidence: CONFIDENCE_DERIVED,
          };
        } catch {
          // If calculation fails, do not invent values
        }
      }
    }

    return results;
  }
}
