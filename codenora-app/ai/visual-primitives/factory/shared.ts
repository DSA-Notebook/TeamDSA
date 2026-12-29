import type { ExcalidrawElement } from "@excalidraw/element/types";

export interface RenderedPrimitive {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
}

/**
 * Strips internal prefixes (e.g. container prefixes or machine IDs) and formats clean human-facing labels.
 */
export function sanitizeDisplayLabel(
  rawVal: unknown,
  fallbackLabel?: string,
  rawId?: string,
): string {
  // If rawVal is a valid number or non-empty string, prioritize it
  if (
    typeof rawVal === "number" ||
    (typeof rawVal === "string" && rawVal.trim().length > 0)
  ) {
    const s = String(rawVal).trim();
    // If it's a numeric string (e.g. "10", "0", "-5", "42"), always return it directly
    if (!isNaN(Number(s)) && s !== "") {
      return s;
    }
    // If it's a clean semantic label that isn't an internal machine ID
    const isMachineId = (str: string) =>
      str.startsWith("Component ") ||
      /^(?:(?:dijkstra|avl[-_]tree|binary[-_]tree|tree|graph|array|arr|list|stack|queue|dll|sll|tcp|server|client|ent|elem|item|node|dist[-_]table|pq|invariant|ptr)[-_]|t\d+[-_]op\d+|n\d+|pointer)/i.test(
        str,
      );

    if (!isMachineId(s)) {
      return s;
    }
  }

  // Next check fallbackLabel
  if (fallbackLabel && typeof fallbackLabel === "string") {
    const fl = fallbackLabel.trim();
    if (!isNaN(Number(fl)) && fl !== "") {
      return fl;
    }
    const isMachineId = (str: string) =>
      str.startsWith("Component ") ||
      /^(?:(?:dijkstra|avl[-_]tree|binary[-_]tree|tree|graph|array|arr|list|stack|queue|dll|sll|tcp|server|client|ent|elem|item|node|dist[-_]table|pq|invariant|ptr)[-_]|t\d+[-_]op\d+|n\d+|pointer)/i.test(
        str,
      );

    if (fl.length > 0 && !isMachineId(fl)) {
      return fl;
    }
  }

  const candidate = (fallbackLabel || rawId || "").trim();
  if (!candidate) {
    return "";
  }

  // Sanitization for known domain artifacts
  if (/^dist[-_]table/i.test(candidate)) {
    return "Distance Table";
  }
  if (/^pq(?:[-_](?:before|after))?$/i.test(candidate)) {
    return "Priority Queue";
  }
  if (/^invariant[-_]text$/i.test(candidate)) {
    return "Algorithm Invariant";
  }
  if (/^pointer$/i.test(candidate)) {
    return "Pointer";
  }
  const graphNodeMatch = candidate.match(
    /^(?:dijkstra[-_]graph|graph[-_]main)[-_]([A-Za-z0-9]+)$/i,
  );
  if (graphNodeMatch) {
    return graphNodeMatch[1];
  }

  // Check for common machine patterns:
  // dll-e1, dll-0, dll-node-1 -> "1"
  const dllMatch = candidate.match(/^dll[-_](?:e|node[-_]?)?(\d+)$/i);
  if (dllMatch) {
    return dllMatch[1];
  }

  // Client/Server
  if (/^(?:tcp[-_]|network[-_]|app[-_])?client(?:[-_]\w+)?$/i.test(candidate)) {
    return "Client";
  }
  if (/^(?:tcp[-_]|network[-_]|app[-_])?server(?:[-_]\w+)?$/i.test(candidate)) {
    return "Server";
  }

  // Single capital letter like 'A', 'B', 'C'
  const letterMatch = candidate.match(/^(?:[a-zA-Z0-9_-]+[-_])([A-Z])$/);
  if (letterMatch && letterMatch[1]) {
    return letterMatch[1];
  }

  // tree-n30, avl-tree-n20, node-30, n30 -> "30"
  const nodeMatch = candidate.match(/^(?:[a-zA-Z0-9_-]+[-_])?n?(\d+)$/);
  if (nodeMatch && nodeMatch[1]) {
    return nodeMatch[1];
  }

  // Strip leading container/machine names
  const clean = candidate.replace(
    /^(?:avl[-_]tree|binary[-_]tree|tree|graph|array|arr|list|stack|queue|dll|sll|table|db|entity|item|elem|node)[-_]/i,
    "",
  );
  if (clean && !clean.startsWith("Component ")) {
    return clean.replace(/^n(?=\d+)/, "");
  }

  return candidate;
}
