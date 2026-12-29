import type {
  DsaComparison,
  DsaHighlight,
  DsaNotebookState,
  DsaPointer,
  DsaStateEngine,
  DsaStructure,
  DsaVariable,
} from "../dsaStateModel";
import type { LearningSessionState, LearningStepDiffItem } from "./types";

export function cloneDsaState(state: DsaNotebookState): DsaNotebookState {
  return JSON.parse(JSON.stringify(state)) as DsaNotebookState;
}

export function cloneLearningSession(session: LearningSessionState): LearningSessionState {
  return JSON.parse(JSON.stringify(session)) as LearningSessionState;
}

export function formatPrimitive(value: unknown): string {
  if (typeof value === "string") return `"${value}"`;
  if (value === null) return "null";
  return String(value);
}

function summarizeStructure(struct: DsaStructure): string {
  switch (struct.kind) {
    case "array":
      return `Array [${struct.elements.map((el) => formatPrimitive(el.value)).join(", ")}]`;
    case "linked_list": {
      const sep = struct.doubly ? " <-> " : " -> ";
      const chain = struct.nodes.map((n) => formatPrimitive(n.value)).join(sep);
      return `${struct.doubly ? "DoublyLinkedList" : "LinkedList"} ${chain || "empty"}`;
    }
    case "stack": {
      const vals = struct.items.map((it) => formatPrimitive(it.value)).join(", ");
      const top =
        struct.items.length > 0
          ? ` (top: ${formatPrimitive(struct.items[struct.items.length - 1].value)})`
          : " (empty)";
      return `Stack [${vals}]${top}`;
    }
    case "queue": {
      const vals = struct.items.map((it) => formatPrimitive(it.value)).join(", ");
      return `Queue [${vals}]`;
    }
    case "tree": {
      const count = Object.keys(struct.nodes).length;
      const prefix = struct.variant === "bst" ? "BST" : "BinaryTree";
      return `${prefix} (${count} node${count === 1 ? "" : "s"})`;
    }
    case "graph": {
      const v = Object.keys(struct.nodes).length;
      const e = struct.edges.length;
      return `Graph (${v}V, ${e}E)`;
    }
    case "trie": {
      const n = Object.keys(struct.nodes).length;
      return `Trie (${n} node${n === 1 ? "" : "s"})`;
    }
    case "dp_table":
      return `DP Table (${struct.rows}×${struct.cols})`;
    case "hashmap":
      return `${struct.variant === "set" ? "HashSet" : "HashMap"} (${struct.entries.length})`;
    case "call_stack":
      return `Call Stack (${struct.frames.length} frame${struct.frames.length === 1 ? "" : "s"})`;
  }
}

function serializeStructureForDelta(struct: DsaStructure): Record<string, unknown> {
  switch (struct.kind) {
    case "array":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        elements: struct.elements.map((el) => ({
          elementId: el.elementId,
          index: el.index,
          value: el.value,
        })),
      };
    case "linked_list":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        doubly: struct.doubly,
        headId: struct.headId,
        tailId: struct.tailId,
        nodes: struct.nodes.map((n) => ({
          nodeId: n.nodeId,
          value: n.value,
          nextId: n.nextId,
          prevId: n.prevId ?? null,
        })),
      };
    case "stack":
    case "queue":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        capacity: struct.capacity ?? null,
        items: struct.items.map((it) => ({
          elementId: it.elementId,
          index: it.index,
          value: it.value,
        })),
      };
    case "tree":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        variant: struct.variant,
        rootId: struct.rootId,
        nodes: Object.entries(struct.nodes)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([nid, n]) => [
            nid,
            {
              nodeId: n.nodeId,
              value: n.value,
              parentId: n.parentId,
              leftId: n.leftId,
              rightId: n.rightId,
            },
          ]),
      };
    case "graph":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        directed: struct.directed,
        weighted: struct.weighted,
        nodes: Object.entries(struct.nodes)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([nid, n]) => [
            nid,
            {
              nodeId: n.nodeId,
              label: n.label,
              value: n.value ?? null,
            },
          ]),
        edges: struct.edges
          .map((e) => ({
            edgeId: e.edgeId,
            from: e.from,
            to: e.to,
            weight: e.weight ?? null,
            label: e.label ?? null,
            highlight: e.highlight ?? null,
          }))
          .sort((a, b) => a.edgeId.localeCompare(b.edgeId)),
      };
    case "trie":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        rootId: struct.rootId,
        nodes: Object.entries(struct.nodes)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([nid, n]) => [nid, { char: n.char, isEnd: n.isEnd, children: n.children }]),
      };
    case "dp_table":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        rows: struct.rows,
        cols: struct.cols,
        values: struct.cells.map((row) => row.map((c) => c.value)),
      };
    case "hashmap":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        variant: struct.variant,
        entries: struct.entries.map((e) => ({
          entryId: e.entryId,
          key: e.key,
          value: e.value,
        })),
      };
    case "call_stack":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        frames: struct.frames.map((f) => ({
          frameId: f.frameId,
          fnName: f.fnName,
          argsSummary: f.argsSummary,
          returnValue: f.returnValue ?? null,
          status: f.status,
        })),
      };
  }
}

function stripTransientFields(state: DsaNotebookState) {
  const sortedStructureEntries = Object.entries(state.structures)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, struct]) => [id, serializeStructureForDelta(struct)]);

  const sortedPointers = Object.entries(state.pointers)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, ptr]) => [
      id,
      {
        id: ptr.id,
        name: ptr.name,
        targetStructureId: ptr.targetStructureId,
        targetElementId: ptr.targetElementId,
        targetIndex: ptr.targetIndex,
        bindingMode: ptr.bindingMode,
        placement: ptr.placement,
        color: ptr.color ?? null,
        detachedReason: ptr.detachedReason ?? null,
      },
    ]);

  const sortedVariables = Object.entries(state.variables)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, variable]) => [
      name,
      {
        id: variable.id,
        name: variable.name,
        value: variable.value,
        expression: variable.expression ?? null,
        evaluationError: variable.evaluationError ?? null,
        label: variable.label ?? null,
        highlight: variable.highlight ?? null,
      },
    ]);

  const sortedNodes = Object.entries(state.nodes ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, n]) => [
      id,
      {
        nodeId: n.nodeId,
        kind: n.kind,
        value: n.value,
        label: n.label ?? null,
        fields: n.fields ?? {},
        meta: n.meta ?? null,
      },
    ]);

  const sortedEdges = Object.entries(state.edges ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, e]) => [
      id,
      {
        edgeId: e.edgeId,
        fromNodeId: e.fromNodeId,
        toNodeId: e.toNodeId,
        directed: e.directed,
        weight: e.weight ?? null,
        label: e.label ?? null,
        highlight: e.highlight ?? null,
      },
    ]);

  const sortedHighlights = Object.entries(state.highlights)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, hl]) => [
      id,
      {
        id: hl.id,
        structureId: hl.structureId,
        elementId: hl.elementId,
        index: hl.index,
        style: hl.style,
        label: hl.label ?? null,
      },
    ]);

  const comparisons = state.comparisons.map((cmp) => ({
    operator: cmp.operator ?? null,
    relation: cmp.relation,
    result: cmp.result ?? null,
    label: cmp.label ?? null,
    summary: cmp.summary,
    left: cmp.left,
    right: cmp.right,
  }));

  return {
    structures: sortedStructureEntries,
    nodes: sortedNodes,
    edges: sortedEdges,
    pointers: sortedPointers,
    variables: sortedVariables,
    highlights: sortedHighlights,
    comparisons,
  };
}

/**
 * Checks whether two snapshots differ semantically in DSA structures, pointers,
 * variables, highlights, or comparisons. Ignores annotations, selection, and timestamps.
 */
export function hasDsaSemanticDelta(
  a: DsaNotebookState | null | undefined,
  b: DsaNotebookState | null | undefined,
): boolean {
  if (!a && !b) return false;
  if (!a || !b) return true;
  return (
    JSON.stringify(stripTransientFields(a)) !==
    JSON.stringify(stripTransientFields(b))
  );
}

/**
 * Computes human-readable semantic diffs between two canonical DSA snapshots.
 */
export function computeDsaStateDiff(
  prev: DsaNotebookState | null | undefined,
  next: DsaNotebookState,
): LearningStepDiffItem[] {
  const diffs: LearningStepDiffItem[] = [];
  const prevStructures = prev?.structures ?? {};
  const prevPointers = prev?.pointers ?? {};
  const prevVariables = prev?.variables ?? {};
  const prevHighlights = prev?.highlights ?? {};
  const prevComparisons = prev?.comparisons ?? [];

  // Structures (all 6 kinds)
  for (const [id, nextStruct] of Object.entries(next.structures)) {
    const prevStruct = prevStructures[id];
    const displayName = nextStruct.label || nextStruct.id;
    const nextSummary = summarizeStructure(nextStruct);
    if (!prevStruct) {
      diffs.push({
        id: `diff-struct-add-${id}`,
        kind: "structure",
        action: "created",
        label: `${displayName} created`,
        detail: `${displayName}: ${nextSummary}`,
      });
    } else if (
      JSON.stringify(serializeStructureForDelta(prevStruct)) !==
      JSON.stringify(serializeStructureForDelta(nextStruct))
    ) {
      const prevSummary = summarizeStructure(prevStruct);
      diffs.push({
        id: `diff-struct-upd-${id}`,
        kind: "structure",
        action: "updated",
        label: `${displayName} updated`,
        detail: `${prevSummary} → ${nextSummary}`,
      });
    }
  }
  for (const [id, prevStruct] of Object.entries(prevStructures)) {
    if (!next.structures[id]) {
      const displayName = prevStruct.label || prevStruct.id;
      diffs.push({
        id: `diff-struct-rem-${id}`,
        kind: "structure",
        action: "removed",
        label: `${displayName} removed`,
        detail: `Removed ${prevStruct.kind} ${displayName}`,
      });
    }
  }

  // Pointers
  const formatPointerTarget = (ptr: DsaPointer) =>
    ptr.targetIndex !== null
      ? `${ptr.targetIndex}`
      : ptr.targetElementId
        ? ptr.targetElementId
        : "detached";
  const formatPointerTargetDetail = (ptr: DsaPointer) =>
    ptr.targetIndex !== null
      ? `index ${ptr.targetIndex}`
      : ptr.targetElementId
        ? `node ${ptr.targetElementId}`
        : "detached";

  for (const [id, nextPtr] of Object.entries(next.pointers)) {
    const prevPtr = prevPointers[id] as DsaPointer | undefined;
    if (!prevPtr) {
      diffs.push({
        id: `diff-ptr-add-${id}`,
        kind: "pointer",
        action: "created",
        label: `Pointer ${nextPtr.name} → ${formatPointerTarget(nextPtr)}`,
        detail: `Created pointer ${nextPtr.name} at ${formatPointerTargetDetail(nextPtr)}`,
      });
    } else if (
      prevPtr.targetIndex !== nextPtr.targetIndex ||
      prevPtr.targetElementId !== nextPtr.targetElementId ||
      prevPtr.targetStructureId !== nextPtr.targetStructureId
    ) {
      diffs.push({
        id: `diff-ptr-move-${id}`,
        kind: "pointer",
        action: "moved",
        label: `${nextPtr.name}: ${formatPointerTarget(prevPtr)} → ${formatPointerTarget(nextPtr)}`,
        detail: `Moved pointer ${nextPtr.name} from ${formatPointerTargetDetail(prevPtr)} to ${formatPointerTargetDetail(nextPtr)}`,
      });
    }
  }
  for (const [id, prevPtr] of Object.entries(prevPointers)) {
    if (!next.pointers[id]) {
      diffs.push({
        id: `diff-ptr-rem-${id}`,
        kind: "pointer",
        action: "removed",
        label: `Pointer ${prevPtr.name} removed`,
        detail: `Removed pointer ${prevPtr.name}`,
      });
    }
  }

  // Variables
  for (const [name, nextVar] of Object.entries(next.variables)) {
    const prevVar = prevVariables[name] as DsaVariable | undefined;
    if (!prevVar) {
      diffs.push({
        id: `diff-var-add-${name}`,
        kind: "variable",
        action: "created",
        label: `${name} = ${formatPrimitive(nextVar.value)}`,
        detail: nextVar.expression
          ? `Initialized reactive variable ${name} = ${nextVar.expression} (${formatPrimitive(nextVar.value)})`
          : `Initialized variable ${name} = ${formatPrimitive(nextVar.value)}`,
      });
    } else if (
      prevVar.value !== nextVar.value ||
      prevVar.expression !== nextVar.expression
    ) {
      diffs.push({
        id: `diff-var-upd-${name}`,
        kind: "variable",
        action: "updated",
        label: `${name}: ${formatPrimitive(prevVar.value)} → ${formatPrimitive(nextVar.value)}`,
        detail: nextVar.expression
          ? `Updated ${name} (${nextVar.expression}): ${formatPrimitive(prevVar.value)} → ${formatPrimitive(nextVar.value)}`
          : `Updated ${name} from ${formatPrimitive(prevVar.value)} to ${formatPrimitive(nextVar.value)}`,
      });
    }
  }
  for (const name of Object.keys(prevVariables)) {
    if (!next.variables[name]) {
      diffs.push({
        id: `diff-var-rem-${name}`,
        kind: "variable",
        action: "removed",
        label: `${name} removed`,
        detail: `Removed variable ${name}`,
      });
    }
  }

  // Highlights
  const nextHighlightList = Object.values(next.highlights) as DsaHighlight[];
  const highlightKey = (h: DsaHighlight) =>
    `${h.structureId}:${h.index ?? h.elementId}:${h.style}:${h.label ?? ""}`;
  const prevHighlightKeys = new Set(
    (Object.values(prevHighlights) as DsaHighlight[]).map(highlightKey),
  );
  const newHighlights = nextHighlightList.filter(
    (h) => !prevHighlightKeys.has(highlightKey(h)),
  );
  if (newHighlights.length > 0) {
    const idxSummary = newHighlights
      .map((h) => `[${h.index !== null ? h.index : h.elementId}] (${h.style})`)
      .join(", ");
    diffs.push({
      id: `diff-hl-${next.version}`,
      kind: "highlight",
      action: "highlighted",
      label: `Highlight ${idxSummary}`,
      detail: `Highlighted ${idxSummary}`,
    });
  } else if (
    Object.keys(prevHighlights).length > 0 &&
    nextHighlightList.length === 0
  ) {
    diffs.push({
      id: `diff-hl-clear-${next.version}`,
      kind: "highlight",
      action: "removed",
      label: "Highlights cleared",
      detail: "Cleared element highlights",
    });
  }

  // Comparisons
  if (next.comparisons.length > 0) {
    const latestCmp = next.comparisons[next.comparisons.length - 1] as DsaComparison;
    const prevLatest = prevComparisons[prevComparisons.length - 1] as
      | DsaComparison
      | undefined;
    const changed =
      !prevLatest ||
      prevLatest.summary !== latestCmp.summary ||
      prevComparisons.length !== next.comparisons.length;
    if (changed) {
      diffs.push({
        id: `diff-cmp-${latestCmp.id}`,
        kind: "comparison",
        action: "compared",
        label: latestCmp.summary,
        detail: latestCmp.label
          ? `${latestCmp.label}: ${latestCmp.summary}`
          : latestCmp.summary,
      });
    }
  }

  return diffs;
}

/**
 * Applies a step snapshot onto a DsaStateEngine while preserving the active
 * whiteboard's freehand userAnnotations and current selection.
 */
export function mergeSnapshotPreservingAnnotations(
  dsaEngine: DsaStateEngine,
  snapshot: DsaNotebookState,
): DsaNotebookState {
  const liveState = dsaEngine.getSnapshot();
  const merged = cloneDsaState(snapshot);
  merged.notebookId = liveState.notebookId;
  merged.pageId = liveState.pageId;
  merged.version = liveState.version + 1;
  merged.updatedAt = Date.now();
  merged.userAnnotations = JSON.parse(
    JSON.stringify(liveState.userAnnotations),
  ) as DsaNotebookState["userAnnotations"];
  merged.selection = JSON.parse(
    JSON.stringify(liveState.selection),
  ) as DsaNotebookState["selection"];
  dsaEngine.loadSnapshot(merged);
  return dsaEngine.getSnapshot();
}

