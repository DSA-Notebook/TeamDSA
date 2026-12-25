/**
 * DSA Notebook — Pure Example Input Parser (Phase 2)
 *
 * Converts written/pasted problem examples (e.g. `nums = [2,7,11,15], target = 9`,
 * `1 -> 2 -> 3 -> null`, `grid = [[1,0],[0,1]]`) into reviewable, interactive
 * DSA tool calls so learners can jump straight to experimenting on the canvas.
 */

export type ParsedExampleTargetType =
  | "array"
  | "linked_list"
  | "stack"
  | "queue"
  | "tree"
  | "dp_table"
  | "graph"
  | "variable";

export const PARSED_TYPE_LABELS: Record<ParsedExampleTargetType, string> = {
  array: "Array",
  linked_list: "Linked List",
  stack: "Stack",
  queue: "Queue",
  tree: "Tree / BST",
  dp_table: "DP Table",
  graph: "Graph",
  variable: "Variable",
};

export interface ParsedExampleItem {
  id: string;
  name: string;
  rawValue: string;
  parsedValue: unknown;
  targetType: ParsedExampleTargetType;
  suggestedTypes: ParsedExampleTargetType[];
  preview: string;
  toolName: string;
  args: Record<string, unknown>;
}

function parseScalarToken(raw: string): string | number | boolean | null {
  const t = raw.trim();
  if (t === "" || t.toLowerCase() === "null" || t.toLowerCase() === "none") {
    return null;
  }
  if (t.toLowerCase() === "true") return true;
  if (t.toLowerCase() === "false") return false;
  if (
    (t.startsWith('"') && t.endsWith('"')) ||
    (t.startsWith("'") && t.endsWith("'"))
  ) {
    return t.slice(1, -1);
  }
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  return t;
}

function parseBracketValue(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    // Allow single-quoted strings and Python-like None/True/False
    const jsonLike = trimmed
      .replace(/\bNone\b/g, "null")
      .replace(/\bTrue\b/g, "true")
      .replace(/\bFalse\b/g, "false")
      .replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, '"$1"');
    return JSON.parse(jsonLike);
  } catch {
    return undefined;
  }
}

function splitTopLevelAssignments(raw: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (quote) {
      if (ch === "\\" && i + 1 < raw.length) {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "[" || ch === "(" || ch === "{") depth += 1;
    else if (ch === "]" || ch === ")" || ch === "}") depth = Math.max(0, depth - 1);
    else if ((ch === "," || ch === ";" || ch === "\n") && depth === 0) {
      const seg = raw.slice(start, i).trim();
      if (seg) parts.push(seg);
      start = i + 1;
    }
  }
  const tail = raw.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function is2DMatrix(val: unknown): val is Array<Array<string | number | boolean | null>> {
  return (
    Array.isArray(val) &&
    val.length > 0 &&
    val.every((row) => Array.isArray(row) && row.length > 0)
  );
}

function isEdgePairList(
  val: unknown,
): val is Array<[string | number, string | number, number?]> {
  return (
    is2DMatrix(val) &&
    val.every((row) => row.length === 2 || row.length === 3) &&
    val.every(
      (row) =>
        (typeof row[0] === "number" || typeof row[0] === "string") &&
        (typeof row[1] === "number" || typeof row[1] === "string"),
    )
  );
}

function inferTypeForNamedArray(
  name: string,
  val: unknown[],
): { targetType: ParsedExampleTargetType; suggestedTypes: ParsedExampleTargetType[] } {
  const lower = name.toLowerCase();
  if (is2DMatrix(val)) {
    if (lower.includes("edge") && isEdgePairList(val)) {
      return {
        targetType: "graph",
        suggestedTypes: ["graph", "dp_table"],
      };
    }
    return {
      targetType: "dp_table",
      suggestedTypes: isEdgePairList(val)
        ? ["dp_table", "graph"]
        : ["dp_table"],
    };
  }

  const linearOptions: ParsedExampleTargetType[] = [
    "array",
    "linked_list",
    "stack",
    "queue",
    "tree",
  ];
  if (/^(head|list|linked|l1|l2|ll)/.test(lower)) {
    return { targetType: "linked_list", suggestedTypes: linearOptions };
  }
  if (/^(root|tree|bst)/.test(lower)) {
    return { targetType: "tree", suggestedTypes: linearOptions };
  }
  if (/^(stack|st|stk)/.test(lower)) {
    return { targetType: "stack", suggestedTypes: linearOptions };
  }
  if (/^(queue|que|q\d*)$/.test(lower)) {
    return { targetType: "queue", suggestedTypes: linearOptions };
  }
  return { targetType: "array", suggestedTypes: linearOptions };
}

export function buildToolCallForParsedItem(
  item: Pick<ParsedExampleItem, "name" | "parsedValue">,
  targetType: ParsedExampleTargetType,
): { toolName: string; args: Record<string, unknown> } {
  const id = item.name.replace(/[^a-zA-Z0-9_]/g, "_") || "item";
  const val = item.parsedValue;

  switch (targetType) {
    case "variable":
      return {
        toolName: "create_variable",
        args: {
          name: id,
          value: Array.isArray(val) ? JSON.stringify(val) : (val as string | number | boolean | null),
          overwrite: true,
        },
      };
    case "linked_list": {
      const values = Array.isArray(val)
        ? val.filter((v) => v !== null && v !== undefined)
        : [val];
      return {
        toolName: "create_linked_list",
        args: { id, label: item.name, values, overwrite: true },
      };
    }
    case "stack": {
      const values = Array.isArray(val) ? val : [val];
      return {
        toolName: "create_stack",
        args: { id, label: item.name, values, overwrite: true },
      };
    }
    case "queue": {
      const values = Array.isArray(val) ? val : [val];
      return {
        toolName: "create_queue",
        args: { id, label: item.name, values, overwrite: true },
      };
    }
    case "tree": {
      const values = Array.isArray(val)
        ? val.filter((v) => v !== null && v !== undefined)
        : [val];
      return {
        toolName: "create_tree",
        args: { id, label: item.name, variant: "bst", values, overwrite: true },
      };
    }
    case "dp_table": {
      const matrix = is2DMatrix(val) ? val : [[val as any]];
      const rows = matrix.length;
      const cols = Math.max(...matrix.map((r) => r.length));
      return {
        toolName: "create_dp_table",
        args: {
          id,
          label: item.name,
          rows,
          cols,
          values: matrix,
          overwrite: true,
        },
      };
    }
    case "graph": {
      if (isEdgePairList(val)) {
        const nodeSet = new Set<string>();
        const edges = val.map((pair) => {
          const from = String(pair[0]);
          const to = String(pair[1]);
          nodeSet.add(from);
          nodeSet.add(to);
          return {
            from,
            to,
            ...(pair.length === 3 && typeof pair[2] === "number"
              ? { weight: pair[2] }
              : {}),
          };
        });
        return {
          toolName: "create_graph",
          args: {
            id,
            label: item.name,
            directed: true,
            nodes: Array.from(nodeSet),
            edges,
            overwrite: true,
          },
        };
      }
      const nodes = Array.isArray(val) ? val.map((x) => String(x)) : ["A"];
      return {
        toolName: "create_graph",
        args: { id, label: item.name, nodes, edges: [], overwrite: true },
      };
    }
    case "array":
    default: {
      const values = Array.isArray(val)
        ? val
        : typeof val === "string"
          ? val.split("")
          : [val];
      return {
        toolName: "create_array",
        args: { id, label: item.name, values, overwrite: true },
      };
    }
  }
}

export function parseDsaExampleInput(raw: string): ParsedExampleItem[] {
  const results: ParsedExampleItem[] = [];
  const trimmed = raw.trim();
  if (!trimmed) return results;

  // 1. Named assignments like `nums = [2,7,11,15], target = 9`
  const segments = splitTopLevelAssignments(trimmed);
  let matchedAssignment = false;

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const eqMatch = seg.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*([\s\S]+)$/);
    if (!eqMatch) continue;
    matchedAssignment = true;
    const name = eqMatch[1];
    const rhs = eqMatch[2].trim();

    if (rhs.startsWith("[")) {
      const parsed = parseBracketValue(rhs);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const { targetType, suggestedTypes } = inferTypeForNamedArray(name, parsed);
        const call = buildToolCallForParsedItem({ name, parsedValue: parsed }, targetType);
        results.push({
          id: `ex_${i}_${name}`,
          name,
          rawValue: rhs,
          parsedValue: parsed,
          targetType,
          suggestedTypes,
          preview: rhs,
          ...call,
        });
        continue;
      }
    }

    // Quoted string for `s = "abcabcbb"` -> offer character array or variable
    if (
      (rhs.startsWith('"') && rhs.endsWith('"')) ||
      (rhs.startsWith("'") && rhs.endsWith("'"))
    ) {
      const strVal = rhs.slice(1, -1);
      const isCharStr =
        strVal.length > 1 && /^(s|str|word|text|pattern|t|s1|s2)$/i.test(name);
      const targetType: ParsedExampleTargetType = isCharStr ? "array" : "variable";
      const parsedValue = isCharStr ? strVal.split("") : strVal;
      const call = buildToolCallForParsedItem({ name, parsedValue }, targetType);
      results.push({
        id: `ex_${i}_${name}`,
        name,
        rawValue: rhs,
        parsedValue,
        targetType,
        suggestedTypes: ["array", "variable"],
        preview: rhs,
        ...call,
      });
      continue;
    }

    const scalar = parseScalarToken(rhs);
    const call = buildToolCallForParsedItem({ name, parsedValue: scalar }, "variable");
    results.push({
      id: `ex_${i}_${name}`,
      name,
      rawValue: rhs,
      parsedValue: scalar,
      targetType: "variable",
      suggestedTypes: ["variable"],
      preview: String(scalar),
      ...call,
    });
  }

  if (matchedAssignment && results.length > 0) {
    return results;
  }

  // 2. Standalone arrow linked list: `1 -> 2 -> 3 -> null` or `1 → 2 → 3 → null`
  const listMatch = trimmed.match(
    /(?:[a-zA-Z0-9_-]+\s*(?:->|→)\s*)+(?:[a-zA-Z0-9_-]+|null|None)/,
  );
  if (listMatch) {
    const tokens = listMatch[0]
      .split(/\s*(?:->|→)\s*/)
      .map((t) => parseScalarToken(t))
      .filter((t) => t !== null);
    if (tokens.length >= 2) {
      const call = buildToolCallForParsedItem(
        { name: "head", parsedValue: tokens },
        "linked_list",
      );
      results.push({
        id: "ex_arrow_list",
        name: "head",
        rawValue: listMatch[0],
        parsedValue: tokens,
        targetType: "linked_list",
        suggestedTypes: ["linked_list", "array", "stack", "queue"],
        preview: `${tokens.join(" → ")} → null`,
        ...call,
      });
      return results;
    }
  }

  // 3. Standalone 2D matrix: `[[1,0,1],[0,1,0]]`
  const matrixMatch = trimmed.match(/\[\s*\[[\s\S]*?\]\s*\]/);
  if (matrixMatch) {
    const parsed = parseBracketValue(matrixMatch[0]);
    if (is2DMatrix(parsed)) {
      const call = buildToolCallForParsedItem(
        { name: "grid", parsedValue: parsed },
        "dp_table",
      );
      results.push({
        id: "ex_matrix",
        name: "grid",
        rawValue: matrixMatch[0],
        parsedValue: parsed,
        targetType: "dp_table",
        suggestedTypes: isEdgePairList(parsed)
          ? ["dp_table", "graph"]
          : ["dp_table"],
        preview: `${parsed.length}×${parsed[0].length} matrix`,
        ...call,
      });
      return results;
    }
  }

  // 4. Standalone 1D array: `[10, 20, 30, 40]`
  const arrMatch = trimmed.match(/\[[^\[\]\n]+\]/);
  if (arrMatch) {
    const parsed = parseBracketValue(arrMatch[0]);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const call = buildToolCallForParsedItem(
        { name: "nums", parsedValue: parsed },
        "array",
      );
      results.push({
        id: "ex_array",
        name: "nums",
        rawValue: arrMatch[0],
        parsedValue: parsed,
        targetType: "array",
        suggestedTypes: ["array", "linked_list", "stack", "queue", "tree"],
        preview: arrMatch[0],
        ...call,
      });
    }
  }

  return results;
}

export function detectConvertibleSnippet(text: string): boolean {
  if (!text) return false;
  return (
    /(?:^|[\s,(])[a-zA-Z_][a-zA-Z0-9_]*\s*=\s*(?:\[|-?\d|"|')/.test(text) ||
    /(?:[a-zA-Z0-9_-]+\s*(?:->|→)\s*)+[a-zA-Z0-9_-]+/.test(text) ||
    /\[[^\[\]\n]{1,120}\]/.test(text)
  );
}
