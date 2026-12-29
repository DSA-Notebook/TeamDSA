import type { ComparisonOperator, DsaPrimitiveValue } from "./types";

// Helpers
// ============================================================================

export function cloneValue<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

export function slugifyId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function parseEditedPrimitive(
  rawText: string,
  previousValue: DsaPrimitiveValue,
): DsaPrimitiveValue {
  const trimmed = rawText.replace(/\r?\n/g, "").trim();
  if (trimmed === "null") {
    return null;
  }
  if (trimmed === "true") {
    return true;
  }
  if (trimmed === "false") {
    return false;
  }
  if (trimmed !== "" && !Number.isNaN(Number(trimmed))) {
    // Preserve numeric type when edited text is numeric
    if (typeof previousValue === "number" || /^-?\d+(\.\d+)?$/.test(trimmed)) {
      return Number(trimmed);
    }
  }
  return rawText;
}

export function evaluateOperator(
  relation: "<" | ">" | "==",
  operator: ComparisonOperator,
): boolean {
  switch (operator) {
    case "<":
      return relation === "<";
    case "<=":
      return relation === "<" || relation === "==";
    case ">":
      return relation === ">";
    case ">=":
      return relation === ">" || relation === "==";
    case "==":
      return relation === "==";
    case "!=":
      return relation !== "==";
  }
}

// ============================================================================
