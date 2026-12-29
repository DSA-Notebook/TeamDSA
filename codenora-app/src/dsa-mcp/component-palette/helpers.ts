import type {
  DsaNotebookState,
  DsaPrimitiveValue,
} from "../../../../server/dsa/dsaStateModel";

export function parsePrimitiveInput(raw: string): DsaPrimitiveValue {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed.toLowerCase() === "null") return null;
  if (trimmed.toLowerCase() === "true") return true;
  if (trimmed.toLowerCase() === "false") return false;
  if (!Number.isNaN(Number(trimmed))) {
    return Number(trimmed);
  }
  return trimmed;
}

export function stripLeadingEquals(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("=") && !trimmed.startsWith("==")) {
    return trimmed.slice(1).trim();
  }
  return trimmed;
}

export function isLikelyFormulaExpression(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("=") && !trimmed.startsWith("==")) {
    return trimmed.slice(1).trim().length > 0;
  }
  const lower = trimmed.toLowerCase();
  if (lower === "null" || lower === "true" || lower === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return false;
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return false;
  }
  // Operators, calls, indexing, member access, or bare identifiers referencing pointers/variables
  if (/[+\-*/%<>!=&|?:()[\].]/.test(trimmed)) return true;
  if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(trimmed)) return true;
  return false;
}

export function nextPointerName(dsaState: DsaNotebookState | null): string {
  const existing = new Set(
    Object.values(dsaState?.pointers ?? {}).map((p) => p.name),
  );
  for (const candidate of ["i", "j", "k", "low", "mid", "high"]) {
    if (!existing.has(candidate)) return candidate;
  }
  let idx = existing.size + 1;
  while (existing.has(`p${idx}`)) idx += 1;
  return `p${idx}`;
}

export function nextVariableName(dsaState: DsaNotebookState | null): string {
  const existing = new Set(Object.keys(dsaState?.variables ?? {}));
  for (const candidate of ["largest", "temp", "count", "sum", "ans"]) {
    if (!existing.has(candidate)) return candidate;
  }
  let idx = existing.size + 1;
  while (existing.has(`var${idx}`)) idx += 1;
  return `var${idx}`;
}

