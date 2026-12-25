/**
 * DSA Notebook — Live & Captured (Historical) Value References in Notes
 *
 * Evaluates live `@symbol` / `@{expr}` expressions against the canonical
 * DsaNotebookState using the safe recursive-descent `variableEngine` (never eval),
 * and parses frozen historical `@[expr=value]` references that preserve exact
 * values from when the note was written.
 */

import type {
  DsaNotebookState,
  DsaPrimitiveValue,
} from "../../../server/dsa/dsaStateModel";
import { evaluateExpression } from "../../../server/dsa/variableEngine";

export interface LiveValueRefResult {
  ok: boolean;
  valueText: string;
  isKnownSymbol: boolean;
  rawValue?: DsaPrimitiveValue;
}

export interface CapturedValueRef {
  expr: string;
  capturedValue: string;
  label?: string;
}

export interface ValueRefSuggestion {
  key: string;
  expr: string;
  label: string;
  kind: "variable" | "pointer" | "element" | "property";
  formattedValue: string;
  liveToken: string;
  capturedToken: string;
}

export function formatRefValue(val: DsaPrimitiveValue | undefined): string {
  if (val === undefined) return "?";
  if (val === null) return "null";
  if (typeof val === "string") return val.length > 20 ? `"${val.slice(0, 17)}..."` : `"${val}"`;
  return String(val);
}

function getKnownRootSymbols(dsaState: DsaNotebookState | null | undefined): Set<string> {
  const roots = new Set<string>();
  if (!dsaState) return roots;
  for (const name of Object.keys(dsaState.variables ?? {})) {
    roots.add(name);
  }
  for (const p of Object.values(dsaState.pointers ?? {})) {
    roots.add(p.name);
  }
  for (const s of Object.values(dsaState.structures ?? {})) {
    roots.add(s.id);
    if (s.label && /^[A-Za-z_][A-Za-z0-9_]*$/.test(s.label.trim())) {
      roots.add(s.label.trim());
    }
  }
  return roots;
}

export function resolveLiveValueRef(
  rawExpr: string,
  dsaState: DsaNotebookState | null | undefined,
): LiveValueRefResult {
  const expr = rawExpr.trim();
  if (!expr || !dsaState) {
    return { ok: false, valueText: "?", isKnownSymbol: false };
  }

  // Exact pointer lookup (`@left` -> current index or "null")
  const matchingPtr = Object.values(dsaState.pointers ?? {}).find(
    (p) => p.name === expr,
  );
  if (matchingPtr) {
    if (matchingPtr.targetKind === "null") {
      return { ok: true, valueText: "null", isKnownSymbol: true, rawValue: null };
    }
    if (matchingPtr.targetIndex !== null && matchingPtr.targetIndex !== undefined) {
      return {
        ok: true,
        valueText: String(matchingPtr.targetIndex),
        isKnownSymbol: true,
        rawValue: matchingPtr.targetIndex,
      };
    }
    return {
      ok: true,
      valueText: formatRefValue(matchingPtr.resolvedValue),
      isKnownSymbol: true,
      rawValue: matchingPtr.resolvedValue ?? null,
    };
  }

  // Exact variable lookup
  const matchingVar = dsaState.variables?.[expr];
  if (matchingVar) {
    if (matchingVar.evaluationError) {
      return { ok: false, valueText: "ERR", isKnownSymbol: true };
    }
    return {
      ok: true,
      valueText: formatRefValue(matchingVar.value),
      isKnownSymbol: true,
      rawValue: matchingVar.value,
    };
  }

  // Check if root identifier is known before evaluating bare expressions
  const rootIdent = expr.match(/^([A-Za-z_][A-Za-z0-9_]*)/)?.[1];
  const knownRoots = getKnownRootSymbols(dsaState);
  const isKnownSymbol = Boolean(rootIdent && knownRoots.has(rootIdent));

  // Support `structureLabel.length` or `structureId.length`
  const lenMatch = expr.match(/^([A-Za-z_][A-Za-z0-9_]*)\.(length|size)$/);
  if (lenMatch) {
    const targetName = lenMatch[1];
    const struct = Object.values(dsaState.structures ?? {}).find(
      (s) => s.id === targetName || s.label?.trim() === targetName,
    );
    if (struct) {
      let size = 0;
      if (struct.kind === "array") size = struct.elements.length;
      else if (struct.kind === "linked_list") size = struct.nodes.length;
      else if (struct.kind === "stack" || struct.kind === "queue") size = struct.items.length;
      else if (struct.kind === "hashmap") size = struct.entries.length;
      else if (struct.kind === "call_stack") size = struct.frames.length;
      else if (struct.kind === "tree" || struct.kind === "graph" || struct.kind === "trie") {
        size = Object.keys(struct.nodes).length;
      } else if (struct.kind === "dp_table") size = struct.rows * struct.cols;
      return { ok: true, valueText: String(size), isKnownSymbol: true, rawValue: size };
    }
  }

  // Fallback to variableEngine safe recursive-descent evaluator
  const evalResult = evaluateExpression(expr, dsaState);
  if (!evalResult.error) {
    return {
      ok: true,
      valueText: formatRefValue(evalResult.value),
      isKnownSymbol: true,
      rawValue: evalResult.value,
    };
  }

  return { ok: false, valueText: "?", isKnownSymbol };
}

export function parseCapturedValueRef(rawInside: string): CapturedValueRef | null {
  const eqIdx = rawInside.indexOf("=");
  if (eqIdx <= 0) return null;
  const expr = rawInside.slice(0, eqIdx).trim();
  const rest = rawInside.slice(eqIdx + 1);
  if (!expr) return null;
  const pipeIdx = rest.indexOf("|");
  if (pipeIdx >= 0) {
    const capturedValue = rest.slice(0, pipeIdx).trim();
    const label = rest.slice(pipeIdx + 1).trim();
    return capturedValue ? { expr, capturedValue, label: label || undefined } : null;
  }
  const capturedValue = rest.trim();
  return capturedValue ? { expr, capturedValue } : null;
}

export function makeLiveRefToken(expr: string): string {
  const clean = expr.trim();
  if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(clean)) {
    return `@${clean}`;
  }
  return `@{${clean}}`;
}

export function makeCapturedRefToken(expr: string, formattedValue: string): string {
  const safeVal = formattedValue.replace(/[\]|]/g, "").trim() || "?";
  return `@[${expr.trim()}=${safeVal}]`;
}

export function buildValueRefSuggestions(
  dsaState: DsaNotebookState | null | undefined,
  query: string,
): ValueRefSuggestion[] {
  if (!dsaState) return [];
  const q = query.trim().toLowerCase();
  const suggestions: ValueRefSuggestion[] = [];
  const seen = new Set<string>();

  const pushItem = (item: Omit<ValueRefSuggestion, "liveToken" | "capturedToken">) => {
    if (seen.has(item.key)) return;
    if (q && !item.expr.toLowerCase().includes(q) && !item.label.toLowerCase().includes(q)) {
      return;
    }
    seen.add(item.key);
    suggestions.push({
      ...item,
      liveToken: makeLiveRefToken(item.expr),
      capturedToken: makeCapturedRefToken(item.expr, item.formattedValue),
    });
  };

  for (const v of Object.values(dsaState.variables ?? {})) {
    pushItem({
      key: `var:${v.name}`,
      expr: v.name,
      label: v.expression ? `${v.name} (${v.expression})` : v.name,
      kind: "variable",
      formattedValue: v.evaluationError ? "ERR" : formatRefValue(v.value),
    });
  }

  for (const p of Object.values(dsaState.pointers ?? {})) {
    const val =
      p.targetKind === "null"
        ? "null"
        : p.targetIndex !== null && p.targetIndex !== undefined
          ? String(p.targetIndex)
          : formatRefValue(p.resolvedValue);
    pushItem({
      key: `ptr:${p.id}`,
      expr: p.name,
      label: `pointer ${p.name}`,
      kind: "pointer",
      formattedValue: val,
    });

    const struct = p.targetStructureId
      ? dsaState.structures?.[p.targetStructureId]
      : undefined;
    if (struct && struct.kind === "array") {
      const refName =
        struct.label && /^[A-Za-z_][A-Za-z0-9_]*$/.test(struct.label.trim())
          ? struct.label.trim()
          : struct.id;
      const expr = `${refName}[${p.name}]`;
      const resolved = resolveLiveValueRef(expr, dsaState);
      if (resolved.ok) {
        pushItem({
          key: `el:${struct.id}:${p.name}`,
          expr,
          label: `${expr} (element)`,
          kind: "element",
          formattedValue: resolved.valueText,
        });
      }
    }
  }

  for (const s of Object.values(dsaState.structures ?? {})) {
    const refName =
      s.label && /^[A-Za-z_][A-Za-z0-9_]*$/.test(s.label.trim())
        ? s.label.trim()
        : s.id;
    const lenExpr = `${refName}.length`;
    const resolved = resolveLiveValueRef(lenExpr, dsaState);
    if (resolved.ok) {
      pushItem({
        key: `len:${s.id}`,
        expr: lenExpr,
        label: `${refName} size`,
        kind: "property",
        formattedValue: resolved.valueText,
      });
    }
  }

  return suggestions.slice(0, 10);
}
