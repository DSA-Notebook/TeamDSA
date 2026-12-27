/**
 * DSA Notebook — Pointer Engine
 *
 * Manages pointer colors, live target/index/value synchronization across both
 * structured containers and free-form canvas nodes, chain index computation,
 * and directional stepping (next/prev/left/right/parent).
 */

import {
  DsaStateError,
  type DsaNode,
  type DsaNotebookState,
  type DsaPointer,
  type DsaPrimitiveValue,
} from "./dsaStateModel";

export const POINTER_COLORS = [
  "#7c3aed", // violet
  "#2563eb", // blue
  "#059669", // emerald
  "#d97706", // amber
  "#e11d48", // rose
  "#0891b2", // cyan
] as const;

export const CANVAS_STRUCTURE_ID = "__canvas__";

export function pickNextPointerColor(state: DsaNotebookState): string {
  const used = new Set(
    Object.values(state.pointers)
      .map((p) => p.color?.toLowerCase())
      .filter(Boolean) as string[],
  );
  for (const color of POINTER_COLORS) {
    if (!used.has(color.toLowerCase())) {
      return color;
    }
  }
  const idx = Object.keys(state.pointers).length % POINTER_COLORS.length;
  return POINTER_COLORS[idx];
}

/**
 * Walks incoming `next`/`prev` links on free-form nodes to determine a node's
 * zero-based position in a linked list chain. Cycle-safe; prefers a pointer
 * named `head` in the same connected component as index 0.
 */
export function computeFreeformNodeChainIndex(
  state: DsaNotebookState,
  nodeId: string,
): number | null {
  const nodes = state.nodes ?? {};
  const target = nodes[nodeId];
  if (!target) return null;
  if (
    target.kind !== "list_node" &&
    target.kind !== "doubly_list_node"
  ) {
    return null;
  }

  // Build incoming next-pointer map (reverse of fields.next)
  const incoming = new Map<string, string[]>();
  for (const n of Object.values(nodes)) {
    const nextId = n.fields?.next;
    if (nextId && nodes[nextId]) {
      const list = incoming.get(nextId) ?? [];
      list.push(n.nodeId);
      incoming.set(nextId, list);
    }
  }

  // Check if any pointer named "head" points into the same component
  const headPtr = Object.values(state.pointers).find(
    (p) =>
      p.name.toLowerCase() === "head" &&
      p.targetElementId &&
      nodes[p.targetElementId],
  );

  const walkForward = (startId: string): number | null => {
    const visited = new Set<string>();
    let cur: string | null = startId;
    let idx = 0;
    while (cur && nodes[cur] && !visited.has(cur)) {
      if (cur === nodeId) return idx;
      visited.add(cur);
      cur = nodes[cur].fields?.next ?? null;
      idx += 1;
    }
    return null;
  };

  if (headPtr?.targetElementId) {
    const fromHead = walkForward(headPtr.targetElementId);
    if (fromHead !== null) return fromHead;
  }

  // Otherwise walk backward to find an unreferenced head (or stop at cycle)
  let headCandidate = nodeId;
  const seenBack = new Set<string>([nodeId]);
  while (true) {
    const curNode = nodes[headCandidate];
    const prevByField = curNode?.fields?.prev;
    const prevByIncoming = incoming.get(headCandidate)?.[0];
    const candidate =
      (prevByField && nodes[prevByField] ? prevByField : undefined) ??
      prevByIncoming;
    if (!candidate || seenBack.has(candidate)) break;
    seenBack.add(candidate);
    headCandidate = candidate;
  }

  return walkForward(headCandidate);
}

/**
 * Resolves the live target value of a free-form node or structured element.
 */
export function resolvePointerTargetInfo(
  state: DsaNotebookState,
  ptr: DsaPointer,
): {
  found: boolean;
  targetIndex: number | null;
  resolvedValue: DsaPrimitiveValue;
  targetKind: "structure" | "node" | "null";
} {
  const nodes = state.nodes ?? {};

  // Intentional null pointer (e.g. prev = null while tracing a linked list)
  if (ptr.targetKind === "null") {
    return {
      found: true,
      targetIndex: null,
      resolvedValue: null,
      targetKind: "null",
    };
  }

  // Free-form canvas node pointer
  if (ptr.targetKind === "node" || ptr.targetStructureId === CANVAS_STRUCTURE_ID) {
    const node: DsaNode | undefined = ptr.targetElementId
      ? nodes[ptr.targetElementId]
      : undefined;
    if (!node) {
      return {
        found: false,
        targetIndex: null,
        resolvedValue: null,
        targetKind: "node",
      };
    }
    const chainIdx = computeFreeformNodeChainIndex(state, node.nodeId);
    return {
      found: true,
      targetIndex: chainIdx,
      resolvedValue: node.value,
      targetKind: "node",
    };
  }

  // Structured container pointer
  const struct = state.structures[ptr.targetStructureId];
  if (!struct) {
    return {
      found: false,
      targetIndex: null,
      resolvedValue: null,
      targetKind: "structure",
    };
  }

  switch (struct.kind) {
    case "array": {
      if (ptr.targetElementId) {
        const idx = struct.elements.findIndex(
          (e) => e.elementId === ptr.targetElementId,
        );
        if (idx !== -1) {
          return {
            found: true,
            targetIndex: idx,
            resolvedValue: struct.elements[idx].value,
            targetKind: "structure",
          };
        }
      }
      if (
        ptr.targetIndex !== null &&
        ptr.targetIndex >= 0 &&
        ptr.targetIndex < struct.elements.length
      ) {
        return {
          found: true,
          targetIndex: ptr.targetIndex,
          resolvedValue: struct.elements[ptr.targetIndex].value,
          targetKind: "structure",
        };
      }
      return { found: false, targetIndex: null, resolvedValue: null, targetKind: "structure" };
    }
    case "linked_list": {
      if (ptr.targetElementId) {
        const idx = struct.nodes.findIndex(
          (n) => n.nodeId === ptr.targetElementId,
        );
        if (idx !== -1) {
          return {
            found: true,
            targetIndex: idx,
            resolvedValue: struct.nodes[idx].value,
            targetKind: "structure",
          };
        }
      }
      if (
        ptr.targetIndex !== null &&
        ptr.targetIndex >= 0 &&
        ptr.targetIndex < struct.nodes.length
      ) {
        return {
          found: true,
          targetIndex: ptr.targetIndex,
          resolvedValue: struct.nodes[ptr.targetIndex].value,
          targetKind: "structure",
        };
      }
      return { found: false, targetIndex: null, resolvedValue: null, targetKind: "structure" };
    }
    case "stack":
    case "queue": {
      if (ptr.targetElementId) {
        const idx = struct.items.findIndex(
          (it) => it.elementId === ptr.targetElementId,
        );
        if (idx !== -1) {
          return {
            found: true,
            targetIndex: idx,
            resolvedValue: struct.items[idx].value,
            targetKind: "structure",
          };
        }
      }
      if (
        ptr.targetIndex !== null &&
        ptr.targetIndex >= 0 &&
        ptr.targetIndex < struct.items.length
      ) {
        return {
          found: true,
          targetIndex: ptr.targetIndex,
          resolvedValue: struct.items[ptr.targetIndex].value,
          targetKind: "structure",
        };
      }
      return { found: false, targetIndex: null, resolvedValue: null, targetKind: "structure" };
    }
    case "tree": {
      const node = ptr.targetElementId ? struct.nodes[ptr.targetElementId] : undefined;
      if (!node) {
        return { found: false, targetIndex: null, resolvedValue: null, targetKind: "structure" };
      }
      return { found: true, targetIndex: null, resolvedValue: node.value, targetKind: "structure" };
    }
    case "trie": {
      const node = ptr.targetElementId ? struct.nodes[ptr.targetElementId] : undefined;
      if (!node) {
        return { found: false, targetIndex: null, resolvedValue: null, targetKind: "structure" };
      }
      return { found: true, targetIndex: null, resolvedValue: node.char || "root", targetKind: "structure" };
    }
    case "dp_table": {
      if (!ptr.targetElementId) {
        return { found: false, targetIndex: null, resolvedValue: null, targetKind: "structure" };
      }
      for (const row of struct.cells) {
        for (const cell of row) {
          if (cell.elementId === ptr.targetElementId) {
            return {
              found: true,
              targetIndex: cell.row * struct.cols + cell.col,
              resolvedValue: cell.value,
              targetKind: "structure",
            };
          }
        }
      }
      return { found: false, targetIndex: null, resolvedValue: null, targetKind: "structure" };
    }
    case "graph": {
      const node = ptr.targetElementId ? struct.nodes[ptr.targetElementId] : undefined;
      if (!node) {
        return { found: false, targetIndex: null, resolvedValue: null, targetKind: "structure" };
      }
      return {
        found: true,
        targetIndex: null,
        resolvedValue: node.value !== undefined ? node.value : node.label,
        targetKind: "structure",
      };
    }
    case "hashmap": {
      const entry = ptr.targetElementId
        ? struct.entries.find((e) => e.entryId === ptr.targetElementId)
        : ptr.targetIndex !== null
          ? struct.entries[ptr.targetIndex]
          : undefined;
      if (!entry) {
        return { found: false, targetIndex: null, resolvedValue: null, targetKind: "structure" };
      }
      const idx = struct.entries.indexOf(entry);
      return {
        found: true,
        targetIndex: idx,
        resolvedValue: struct.variant === "set" ? entry.key : entry.value,
        targetKind: "structure",
      };
    }
    case "call_stack": {
      const frame = ptr.targetElementId
        ? struct.frames.find((f) => f.frameId === ptr.targetElementId)
        : ptr.targetIndex !== null
          ? struct.frames[ptr.targetIndex]
          : undefined;
      if (!frame) {
        return { found: false, targetIndex: null, resolvedValue: null, targetKind: "structure" };
      }
      const idx = struct.frames.indexOf(frame);
      return {
        found: true,
        targetIndex: idx,
        resolvedValue: `${frame.fnName}(${frame.argsSummary})`,
        targetKind: "structure",
      };
    }
  }
}

/**
 * Synchronizes sliding-window range brackets bound to start/end pointers.
 */
export function syncAllWindows(state: DsaNotebookState): void {
  if (!state.windows) return;
  for (const [wid, win] of Object.entries(state.windows)) {
    const s = state.structures[win.structureId];
    if (!s || s.kind !== "array" || s.elements.length === 0) {
      delete state.windows[wid];
      continue;
    }
    const maxIdx = s.elements.length - 1;
    if (win.startPointerId) {
      const p =
        state.pointers[win.startPointerId] ??
        Object.values(state.pointers).find((pt) => pt.name === win.startPointerId);
      if (p && p.targetStructureId===win.structureId && p.targetIndex !== null) {
        win.startIndex = p.targetIndex;
      }
    }
    if (win.endPointerId) {
      const p =
        state.pointers[win.endPointerId] ??
        Object.values(state.pointers).find((pt) => pt.name === win.endPointerId);
      if (p && p.targetStructureId===win.structureId && p.targetIndex !== null) {
        win.endIndex = p.targetIndex;
      }
    }
    win.startIndex = Math.max(0, Math.min(win.startIndex, maxIdx));
    win.endIndex = Math.max(0, Math.min(win.endIndex, maxIdx));
  }
}

/**
 * Keeps every pointer's `targetIndex`, `targetKind`, and `resolvedValue` fresh
 * after any state mutation.
 */
export function syncAllPointers(state: DsaNotebookState): void {
  for (const ptr of Object.values(state.pointers)) {
    if (ptr.targetKind === "null") {
      ptr.targetElementId = null;
      ptr.targetIndex = null;
      ptr.resolvedValue = null;
      ptr.detachedReason = undefined;
      continue;
    }
    if (!ptr.targetElementId && ptr.targetIndex === null) {
      ptr.resolvedValue = null;
      continue;
    }
    const info = resolvePointerTargetInfo(state, ptr);
    ptr.targetKind = info.targetKind;
    if (info.found) {
      ptr.targetIndex = info.targetIndex;
      ptr.resolvedValue = info.resolvedValue;
      if (!ptr.targetElementId && ptr.targetKind === "structure") {
        // Fill elementId from index if needed
        const s = state.structures[ptr.targetStructureId];
        if (s?.kind === "array" && ptr.targetIndex !== null) {
          ptr.targetElementId = s.elements[ptr.targetIndex]?.elementId ?? null;
        } else if (s?.kind === "linked_list" && ptr.targetIndex !== null) {
          ptr.targetElementId = s.nodes[ptr.targetIndex]?.nodeId ?? null;
        } else if (
          (s?.kind === "stack" || s?.kind === "queue") &&
          ptr.targetIndex !== null
        ) {
          ptr.targetElementId = s.items[ptr.targetIndex]?.elementId ?? null;
        }
      }
      ptr.detachedReason = undefined;
    } else if (!ptr.detachedReason) {
      ptr.targetElementId = null;
      ptr.targetIndex = null;
      ptr.resolvedValue = null;
      ptr.detachedReason = "Target element or node no longer exists.";
    }
  }
}

export type PointerStepDirection = "next" | "prev" | "left" | "right" | "parent";

/**
 * Moves a pointer one step in the requested direction across either a structured
 * container or a free-form node graph.
 */
export function stepPointerTarget(
  state: DsaNotebookState,
  pointerIdOrName: string,
  direction: PointerStepDirection,
  options?: { allowNull?: boolean },
): DsaPointer {
  const ptr =
    state.pointers[pointerIdOrName] ??
    Object.values(state.pointers).find((p) => p.name === pointerIdOrName);
  if (!ptr) {
    throw new DsaStateError(
      "POINTER_NOT_FOUND",
      `Pointer '${pointerIdOrName}' was not found.`,
    );
  }
  if (!ptr.targetElementId) {
    if (ptr.targetKind === "null") {
      throw new DsaStateError(
        "POINTER_NULL",
        `Pointer '${ptr.name}' currently points to null. Pick a target node or drag it onto a node.`,
      );
    }
    throw new DsaStateError(
      "POINTER_DETACHED",
      `Pointer '${ptr.name}' is detached and cannot step ${direction}.`,
    );
  }

  const now = Date.now();
  const nodes = state.nodes ?? {};

  // Free-form canvas node stepping
  if (ptr.targetKind === "node" || ptr.targetStructureId === CANVAS_STRUCTURE_ID) {
    const node = nodes[ptr.targetElementId];
    if (!node) {
      throw new DsaStateError(
        "NODE_NOT_FOUND",
        `Pointer '${ptr.name}' target node '${ptr.targetElementId}' was not found.`,
      );
    }

    let nextNodeId: string | null | undefined = null;
    if (direction === "next" || direction === "prev" || direction === "left" || direction === "right" || direction === "parent") {
      nextNodeId = node.fields?.[direction] ?? null;
    }
    if (!nextNodeId && direction === "parent" && typeof node.meta?.parentId === "string") {
      nextNodeId = node.meta.parentId;
    }
    // For singly linked list nodes, allow "prev" by scanning for predecessor
    if (!nextNodeId && direction === "prev") {
      const pred = Object.values(nodes).find(
        (candidate) => candidate.fields?.next === node.nodeId,
      );
      if (pred) nextNodeId = pred.nodeId;
    }

    if (!nextNodeId || !nodes[nextNodeId]) {
      if (options?.allowNull && (direction === "next" || direction === "prev")) {
        ptr.targetStructureId = CANVAS_STRUCTURE_ID;
        ptr.targetKind = "null";
        ptr.targetElementId = null;
        ptr.targetIndex = null;
        ptr.resolvedValue = null;
        ptr.detachedReason = undefined;
        ptr.updatedAt = now;
        return ptr;
      }
      throw new DsaStateError(
        "STEP_OUT_OF_BOUNDS",
        `Cannot step pointer '${ptr.name}' ${direction} from node '${node.nodeId}'.`,
      );
    }

    ptr.targetElementId = nextNodeId;
    ptr.targetIndex = computeFreeformNodeChainIndex(state, nextNodeId);
    ptr.resolvedValue = nodes[nextNodeId].value;
    ptr.detachedReason = undefined;
    ptr.updatedAt = now;
    return ptr;
  }

  // Structured container stepping
  const struct = state.structures[ptr.targetStructureId];
  if (!struct) {
    throw new DsaStateError(
      "STRUCTURE_NOT_FOUND",
      `Structure '${ptr.targetStructureId}' was not found.`,
    );
  }

  if (struct.kind === "array") {
    const cur = ptr.targetIndex ?? 0;
    const nextIdx =
      direction === "next" || direction === "right"
        ? cur + 1
        : direction === "prev" || direction === "left"
          ? cur - 1
          : cur;
    if (nextIdx < 0 || nextIdx >= struct.elements.length) {
      throw new DsaStateError(
        "INDEX_OUT_OF_BOUNDS",
        `Cannot step pointer '${ptr.name}' ${direction} from index ${cur}.`,
      );
    }
    ptr.targetIndex = nextIdx;
    ptr.targetElementId = struct.elements[nextIdx].elementId;
    ptr.resolvedValue = struct.elements[nextIdx].value;
  } else if (struct.kind === "linked_list") {
    const cur = ptr.targetIndex ?? 0;
    const current = struct.nodes[cur];
    const nextIdx =
      direction === "next" || direction === "right"
        ? struct.nodes.findIndex((n) => n.nodeId === current?.nextId)
        : direction === "prev" || direction === "left"
        ? struct.nodes.findIndex((n) => n.nextId === current?.nodeId)
        : cur;
    if (nextIdx < 0 || nextIdx >= struct.nodes.length) {
      throw new DsaStateError(
        "INDEX_OUT_OF_BOUNDS",
        `Cannot step pointer '${ptr.name}' ${direction} from index ${cur}.`,
      );
    }
    ptr.targetIndex = nextIdx;
    ptr.targetElementId = struct.nodes[nextIdx].nodeId;
    ptr.resolvedValue = struct.nodes[nextIdx].value;
  } else if (struct.kind === "stack" || struct.kind === "queue") {
    const cur = ptr.targetIndex ?? 0;
    const nextIdx =
      direction === "next" || direction === "right"
        ? cur + 1
        : direction === "prev" || direction === "left"
          ? cur - 1
          : cur;
    if (nextIdx < 0 || nextIdx >= struct.items.length) {
      throw new DsaStateError(
        "INDEX_OUT_OF_BOUNDS",
        `Cannot step pointer '${ptr.name}' ${direction} from index ${cur}.`,
      );
    }
    ptr.targetIndex = nextIdx;
    ptr.targetElementId = struct.items[nextIdx].elementId;
    ptr.resolvedValue = struct.items[nextIdx].value;
  } else if (struct.kind === "tree") {
    const node = struct.nodes[ptr.targetElementId];
    if (!node) {
      throw new DsaStateError("NODE_NOT_FOUND", `Node '${ptr.targetElementId}' not found.`);
    }
    const targetId =
      direction === "left"
        ? node.leftId
        : direction === "right"
          ? node.rightId
          : direction === "parent"
            ? node.parentId
            : null;
    if (!targetId || !struct.nodes[targetId]) {
      throw new DsaStateError(
        "STEP_OUT_OF_BOUNDS",
        `Tree node '${node.nodeId}' has no ${direction} node.`,
      );
    }
    ptr.targetElementId = targetId;
    ptr.targetIndex = null;
    ptr.resolvedValue = struct.nodes[targetId].value;
  } else {
    throw new DsaStateError(
      "UNSUPPORTED_OPERATION",
      `Stepping is not supported for structure kind '${struct.kind}'.`,
    );
  }

  ptr.detachedReason = undefined;
  ptr.updatedAt = now;
  return ptr;
}
