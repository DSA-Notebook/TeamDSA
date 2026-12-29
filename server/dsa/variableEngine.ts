/**
 * DSA Notebook — Reactive Variable & Expression Engine
 *
 * Security guarantee: NEVER uses eval() or new Function().
 */

import type {
  DsaNotebookState,
  DsaPrimitiveValue,
} from "./dsaStateModel";
import type { ExprNode } from "./variable-engine/ast";
import { collectDependencies, evalNode, toPrimitive } from "./variable-engine/evaluator";
import { ExpressionParser } from "./variable-engine/parser";
import { normalizeVariableExpression, tokenize } from "./variable-engine/tokenizer";

export { normalizeVariableExpression };

// Public API
// ============================================================================

export function extractExpressionDependencies(expr: string): string[] {
  const tokens = tokenize(normalizeVariableExpression(expr));
  const ast = new ExpressionParser(tokens).parse();
  const deps = new Set<string>();
  collectDependencies(ast, deps);
  return Array.from(deps);
}

export function evaluateExpression(
  expr: string,
  state: DsaNotebookState,
  computedValues: Record<string, DsaPrimitiveValue> = {},
): {
  value: DsaPrimitiveValue;
  dependencies: string[];
  error?: string;
} {
  const trimmed = normalizeVariableExpression(expr);
  if (!trimmed) {
    return { value: null, dependencies: [], error: "Expression cannot be empty." };
  }
  let ast: ExprNode;
  try {
    ast = new ExpressionParser(tokenize(trimmed)).parse();
  } catch (err) {
    return {
      value: null,
      dependencies: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }

  const deps = new Set<string>();
  collectDependencies(ast, deps);
  const dependencies = Array.from(deps);

  try {
    const ref = evalNode(ast, state, computedValues);
    const val = toPrimitive(ref, state);
    return { value: val, dependencies };
  } catch (err) {
    return {
      value: null,
      dependencies,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Re-evaluates all reactive variables in topological dependency order using
 * Kahn's algorithm, detecting circular dependencies safely.
 */
export function recalculateAllVariables(state: DsaNotebookState): {
  updatedNames: string[];
} {
  const computedEntries = Object.values(state.variables).filter(
    (v) => typeof v.expression === "string" && v.expression.trim().length > 0,
  );
  if (computedEntries.length === 0) {
    return { updatedNames: [] };
  }

  const computedNames = new Set(computedEntries.map((v) => v.name));
  const depsMap = new Map<string, string[]>();
  const dependentsMap = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const v of computedEntries) {
    inDegree.set(v.name, 0);
    dependentsMap.set(v.name, []);
  }

  for (const v of computedEntries) {
    let rawDeps: string[] = [];
    try {
      rawDeps = extractExpressionDependencies(v.expression!);
    } catch {
      rawDeps = [];
    }
    v.dependencies = rawDeps;
    const varDeps = rawDeps.filter((d) => computedNames.has(d));
    depsMap.set(v.name, varDeps);
    inDegree.set(v.name, varDeps.length);
    for (const dep of varDeps) {
      dependentsMap.get(dep)!.push(v.name);
    }
  }

  const queue: string[] = [];
  for (const [name, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(name);
  }

  const sorted: string[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    sorted.push(cur);
    for (const nxt of dependentsMap.get(cur) ?? []) {
      const nextDeg = (inDegree.get(nxt) ?? 1) - 1;
      inDegree.set(nxt, nextDeg);
      if (nextDeg === 0) queue.push(nxt);
    }
  }

  const computedValues: Record<string, DsaPrimitiveValue> = {};
  const updatedNames: string[] = [];
  const now = Date.now();

  for (const name of sorted) {
    const v = state.variables[name];
    const res = evaluateExpression(v.expression!, state, computedValues);
    const prevVal = v.value;
    const prevErr = v.evaluationError;
    v.dependencies = res.dependencies;
    if (res.error) {
      v.value = null;
      v.evaluationError = res.error;
    } else {
      v.value = res.value;
      delete v.evaluationError;
      computedValues[name] = res.value;
    }
    if (v.value !== prevVal || v.evaluationError !== prevErr) {
      v.updatedAt = now;
      updatedNames.push(name);
    }
  }

  // Remaining nodes are part of or depend on a cycle
  if (sorted.length < computedEntries.length) {
    const sortedSet = new Set(sorted);
    for (const v of computedEntries) {
      if (sortedSet.has(v.name)) continue;
      if (v.value !== null || v.evaluationError !== "Circular dependency detected") {
        v.value = null;
        v.evaluationError = "Circular dependency detected";
        v.updatedAt = now;
        updatedNames.push(v.name);
      }
    }
  }

  return { updatedNames };
}
