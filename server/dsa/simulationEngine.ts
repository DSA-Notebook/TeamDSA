/**
 * DSA Notebook — Unified Simulation Engine
 *
 * Executes data-structure operations directly on free-form `DsaNode` graphs
 * (whether built manually node-by-node or assembled from a template) so
 * linked-list ops, BST ops, and graph BFS/DFS work seamlessly everywhere.
 */

import {
  DsaStateError,
  type DsaNode,
  type DsaNotebookState,
  type DsaPrimitiveValue,
} from "./dsaStateModel";
import { CANVAS_STRUCTURE_ID } from "./pointerEngine";
import {
  connectFreeformNodes,
  createFreeformNode,
  removeFreeformNode,
  type IdSequences,
} from "./structureEngine";

export interface LinkedListChainInfo {
  headId: string;
  tailId: string;
  orderedIds: string[];
  isCircular: boolean;
  doubly: boolean;
}

/**
 * Resolves the connected linked-list chain containing `startNodeId`, safely
 * handling cycles (circular linked lists) and doubly-linked lists.
 */
export function resolveLinkedListChain(
  state: DsaNotebookState,
  startNodeId: string,
): LinkedListChainInfo {
  const nodes = state.nodes ?? {};
  if (!nodes[startNodeId]) {
    throw new DsaStateError(
      "NODE_NOT_FOUND",
      `Node '${startNodeId}' was not found on canvas.`,
    );
  }

  // Prefer a pointer named "head" if it reaches startNodeId
  const incomingNext = new Map<string, string[]>();
  for (const n of Object.values(nodes)) {
    const nextId = n.fields?.next;
    if (nextId && nodes[nextId]) {
      const list = incomingNext.get(nextId) ?? [];
      list.push(n.nodeId);
      incomingNext.set(nextId, list);
    }
  }

  let headId = startNodeId;
  const backVisited = new Set<string>([startNodeId]);
  while (true) {
    const cur = nodes[headId];
    const prevId = cur.fields?.prev && nodes[cur.fields.prev] ? cur.fields.prev : undefined;
    const inId = incomingNext.get(headId)?.[0];
    const candidate = prevId ?? inId;
    if (!candidate || backVisited.has(candidate)) break;
    backVisited.add(candidate);
    headId = candidate;
  }

  const headPtr = Object.values(state.pointers).find(
    (p) =>
      p.name.toLowerCase() === "head" &&
      p.targetElementId &&
      nodes[p.targetElementId],
  );
  if (headPtr?.targetElementId && backVisited.has(headPtr.targetElementId)) {
    headId = headPtr.targetElementId;
  }

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  let cur: string | null = headId;
  let isCircular = false;
  let doubly = false;

  while (cur && nodes[cur]) {
    if (seen.has(cur)) {
      isCircular = cur === headId;
      break;
    }
    seen.add(cur);
    orderedIds.push(cur);
    if (nodes[cur].kind === "doubly_list_node") doubly = true;
    cur = nodes[cur].fields?.next ?? null;
  }

  return {
    headId,
    tailId: orderedIds[orderedIds.length - 1],
    orderedIds,
    isCircular,
    doubly,
  };
}

function updateNamedNodePointer(
  state: DsaNotebookState,
  name: string,
  nodeId: string | null,
): void {
  const ptr = Object.values(state.pointers).find(
    (p) => p.name.toLowerCase() === name.toLowerCase(),
  );
  if (!ptr) return;
  ptr.targetStructureId = CANVAS_STRUCTURE_ID;
  ptr.targetKind = "node";
  ptr.targetElementId = nodeId;
  ptr.detachedReason = nodeId ? undefined : `${name} is null.`;
  ptr.updatedAt = Date.now();
}

export type NodeSimulationOp =
  | "insert_head"
  | "insert_tail"
  | "insert_at"
  | "delete_node"
  | "reverse"
  | "traverse"
  | "bst_insert"
  | "bst_search"
  | "bfs"
  | "dfs";

export function simulateNodeStructure(
  state: DsaNotebookState,
  seqs: IdSequences,
  input: {
    startNodeId: string;
    operation: NodeSimulationOp;
    value?: DsaPrimitiveValue;
    index?: number;
    traversalOrder?: "inorder" | "preorder" | "postorder" | "levelOrder";
  },
): Record<string, unknown> {
  const nodes = state.nodes ?? {};
  const startNode = nodes[input.startNodeId];
  if (!startNode) {
    throw new DsaStateError(
      "NODE_NOT_FOUND",
      `Start node '${input.startNodeId}' was not found on canvas.`,
      { nodeId: input.startNodeId },
    );
  }

  // Linked list operations
  if (
    input.operation === "insert_head" ||
    input.operation === "insert_tail" ||
    input.operation === "insert_at" ||
    input.operation === "delete_node" ||
    input.operation === "reverse" ||
    (input.operation === "traverse" &&
      (startNode.kind === "list_node" || startNode.kind === "doubly_list_node"))
  ) {
    const chain = resolveLinkedListChain(state, input.startNodeId);
    const listKind = chain.doubly ? "doubly_list_node" : "list_node";
    const gap = chain.doubly ? 158 : 136;

    if (input.operation === "traverse") {
      for (const nid of chain.orderedIds) {
        state.highlights[nid] = {
          id: nid,
          structureId: CANVAS_STRUCTURE_ID,
          elementId: nid,
          index: null,
          style: "visited",
        };
      }
      return {
        operation: "traverse",
        visitedNodeIds: chain.orderedIds,
        values: chain.orderedIds.map((id) => nodes[id].value),
        isCircular: chain.isCircular,
      };
    }

    if (input.operation === "insert_head") {
      const headNode = nodes[chain.headId];
      const { node: created } = createFreeformNode(state, seqs, {
        kind: listKind,
        value: input.value ?? 0,
        x: headNode.x - gap,
        y: headNode.y,
      });
      connectFreeformNodes(state, seqs, {
        fromNodeId: created.nodeId,
        toNodeId: chain.headId,
        field: "next",
      });
      if (chain.doubly) {
        connectFreeformNodes(state, seqs, {
          fromNodeId: chain.headId,
          toNodeId: created.nodeId,
          field: "prev",
        });
      }
      if (chain.isCircular) {
        connectFreeformNodes(state, seqs, {
          fromNodeId: chain.tailId,
          toNodeId: created.nodeId,
          field: "next",
        });
      }
      updateNamedNodePointer(state, "head", created.nodeId);
      return {
        operation: "insert_head",
        insertedNode: created,
        newHeadId: created.nodeId,
        values: [created.value, ...chain.orderedIds.map((id) => nodes[id].value)],
      };
    }

    if (input.operation === "insert_tail") {
      const tailNode = nodes[chain.tailId];
      const { node: created } = createFreeformNode(state, seqs, {
        kind: listKind,
        value: input.value ?? 0,
        x: tailNode.x + gap,
        y: tailNode.y,
      });
      connectFreeformNodes(state, seqs, {
        fromNodeId: chain.tailId,
        toNodeId: created.nodeId,
        field: "next",
      });
      if (chain.doubly) {
        connectFreeformNodes(state, seqs, {
          fromNodeId: created.nodeId,
          toNodeId: chain.tailId,
          field: "prev",
        });
      }
      if (chain.isCircular) {
        connectFreeformNodes(state, seqs, {
          fromNodeId: created.nodeId,
          toNodeId: chain.headId,
          field: "next",
        });
      }
      updateNamedNodePointer(state, "tail", created.nodeId);
      return {
        operation: "insert_tail",
        insertedNode: created,
        newTailId: created.nodeId,
        values: [...chain.orderedIds.map((id) => nodes[id].value), created.value],
      };
    }

    if (input.operation === "insert_at") {
      const idx = input.index ?? 0;
      if (idx <= 0) {
        return simulateNodeStructure(state, seqs, {
          ...input,
          operation: "insert_head",
        });
      }
      if (idx >= chain.orderedIds.length) {
        return simulateNodeStructure(state, seqs, {
          ...input,
          operation: "insert_tail",
        });
      }
      const prevId = chain.orderedIds[idx - 1];
      const afterId = chain.orderedIds[idx];
      const prevNode = nodes[prevId];
      const { node: created } = createFreeformNode(state, seqs, {
        kind: listKind,
        value: input.value ?? 0,
        x: Math.round((prevNode.x + nodes[afterId].x) / 2),
        y: prevNode.y + 84,
      });
      connectFreeformNodes(state, seqs, {
        fromNodeId: prevId,
        toNodeId: created.nodeId,
        field: "next",
      });
      connectFreeformNodes(state, seqs, {
        fromNodeId: created.nodeId,
        toNodeId: afterId,
        field: "next",
      });
      if (chain.doubly) {
        connectFreeformNodes(state, seqs, {
          fromNodeId: created.nodeId,
          toNodeId: prevId,
          field: "prev",
        });
        connectFreeformNodes(state, seqs, {
          fromNodeId: afterId,
          toNodeId: created.nodeId,
          field: "prev",
        });
      }
      return {
        operation: "insert_at",
        index: idx,
        insertedNode: created,
      };
    }

    if (input.operation === "delete_node") {
      const targetId =
        input.index !== undefined
          ? chain.orderedIds[input.index]
          : input.startNodeId;
      if (!targetId || !nodes[targetId]) {
        throw new DsaStateError("NODE_NOT_FOUND", `Target node not found for delete.`);
      }
      const pos = chain.orderedIds.indexOf(targetId);
      const prevId =
        pos > 0
          ? chain.orderedIds[pos - 1]
          : chain.isCircular && chain.orderedIds.length > 1
            ? chain.tailId
            : null;
      const nextId =
        pos < chain.orderedIds.length - 1
          ? chain.orderedIds[pos + 1]
          : chain.isCircular && chain.orderedIds.length > 1
            ? chain.headId
            : null;

      removeFreeformNode(state, { nodeId: targetId });
      if (prevId && nodes[prevId]) {
        connectFreeformNodes(state, seqs, {
          fromNodeId: prevId,
          toNodeId: nextId,
          field: "next",
        });
      }
      if (chain.doubly && nextId && nodes[nextId]) {
        connectFreeformNodes(state, seqs, {
          fromNodeId: nextId,
          toNodeId: prevId,
          field: "prev",
        });
      }
      if (targetId === chain.headId) {
        updateNamedNodePointer(state, "head", nextId);
      }
      if (targetId === chain.tailId) {
        updateNamedNodePointer(state, "tail", prevId);
      }
      return {
        operation: "delete_node",
        removedNodeId: targetId,
      };
    }

    if (input.operation === "reverse") {
      const ids = chain.orderedIds;
      for (let i = 0; i < ids.length; i++) {
        const cur = nodes[ids[i]];
        const newNext = i > 0 ? ids[i - 1] : chain.isCircular ? ids[ids.length - 1] : null;
        cur.fields.next = newNext;
        if (chain.doubly) {
          cur.fields.prev = i < ids.length - 1 ? ids[i + 1] : null;
        }
      }
      updateNamedNodePointer(state, "head", ids[ids.length - 1]);
      updateNamedNodePointer(state, "tail", ids[0]);
      const reversedIds = [...ids].reverse();
      return {
        operation: "reverse",
        orderedIds: reversedIds,
        values: reversedIds.map((id) => nodes[id].value),
        isCircular: chain.isCircular,
      };
    }
  }

  // Tree / BST operations on free-form tree_node graphs
  if (
    input.operation === "bst_insert" ||
    input.operation === "bst_search" ||
    (input.operation === "traverse" && startNode.kind === "tree_node")
  ) {
    // Walk up to root via meta.parentId if available
    let rootId = input.startNodeId;
    const seenUp = new Set<string>([rootId]);
    while (true) {
      const p = nodes[rootId]?.meta?.parentId;
      if (typeof p === "string" && nodes[p] && !seenUp.has(p)) {
        seenUp.add(p);
        rootId = p;
      } else {
        break;
      }
    }

    const cmp = (a: DsaPrimitiveValue, b: DsaPrimitiveValue) =>
      typeof a === "number" && typeof b === "number"
        ? a - b
        : String(a).localeCompare(String(b));

    if (input.operation === "bst_insert") {
      const value = input.value ?? 0;
      let cur = nodes[rootId];
      while (cur) {
        if (cmp(value, cur.value) < 0) {
          if (!cur.fields.left || !nodes[cur.fields.left]) {
            const { node: created } = createFreeformNode(state, seqs, {
              kind: "tree_node",
              value,
              x: cur.x - 84,
              y: cur.y + 96,
              meta: { parentId: cur.nodeId, variant: "bst" },
            });
            connectFreeformNodes(state, seqs, {
              fromNodeId: cur.nodeId,
              toNodeId: created.nodeId,
              field: "left",
            });
            return { operation: "bst_insert", insertedNode: created };
          }
          cur = nodes[cur.fields.left];
        } else {
          if (!cur.fields.right || !nodes[cur.fields.right]) {
            const { node: created } = createFreeformNode(state, seqs, {
              kind: "tree_node",
              value,
              x: cur.x + 84,
              y: cur.y + 96,
              meta: { parentId: cur.nodeId, variant: "bst" },
            });
            connectFreeformNodes(state, seqs, {
              fromNodeId: cur.nodeId,
              toNodeId: created.nodeId,
              field: "right",
            });
            return { operation: "bst_insert", insertedNode: created };
          }
          cur = nodes[cur.fields.right];
        }
      }
    }

    if (input.operation === "bst_search") {
      const value = input.value ?? 0;
      const pathNodeIds: string[] = [];
      let foundNodeId: string | null = null;
      let cur: DsaNode | undefined = nodes[rootId];
      const guard = new Set<string>();
      while (cur && !guard.has(cur.nodeId)) {
        guard.add(cur.nodeId);
        pathNodeIds.push(cur.nodeId);
        const c = cmp(value, cur.value);
        if (c === 0) {
          foundNodeId = cur.nodeId;
          break;
        }
        const nextId: string | null | undefined =
          c < 0 ? cur.fields.left : cur.fields.right;
        cur = nextId ? nodes[nextId] : undefined;
      }
      for (const nid of pathNodeIds) {
        state.highlights[nid] = {
          id: nid,
          structureId: CANVAS_STRUCTURE_ID,
          elementId: nid,
          index: null,
          style: nid === foundNodeId ? "found" : "visited",
        };
      }
      return {
        operation: "bst_search",
        found: foundNodeId !== null,
        nodeId: foundNodeId,
        pathNodeIds,
      };
    }

    // Tree traverse
    const order = input.traversalOrder ?? "inorder";
    const visitedIds: string[] = [];
    const seen = new Set<string>();
    const dfs = (nid: string | null) => {
      if (!nid || !nodes[nid] || seen.has(nid)) return;
      seen.add(nid);
      if (order === "preorder") visitedIds.push(nid);
      dfs(nodes[nid].fields.left ?? null);
      if (order === "inorder") visitedIds.push(nid);
      dfs(nodes[nid].fields.right ?? null);
      if (order === "postorder") visitedIds.push(nid);
    };
    if (order === "levelOrder") {
      const q = [rootId];
      while (q.length > 0) {
        const cid = q.shift()!;
        if (!nodes[cid] || seen.has(cid)) continue;
        seen.add(cid);
        visitedIds.push(cid);
        if (nodes[cid].fields.left) q.push(nodes[cid].fields.left!);
        if (nodes[cid].fields.right) q.push(nodes[cid].fields.right!);
      }
    } else {
      dfs(rootId);
    }
    for (const nid of visitedIds) {
      state.highlights[nid] = {
        id: nid,
        structureId: CANVAS_STRUCTURE_ID,
        elementId: nid,
        index: null,
        style: "visited",
      };
    }
    return {
      operation: "traverse",
      order,
      visitedNodeIds: visitedIds,
      values: visitedIds.map((id) => nodes[id].value),
    };
  }

  // Graph BFS / DFS over state.edges
  if (input.operation === "bfs" || input.operation === "dfs") {
    const edges = Object.values(state.edges ?? {});
    const adj = new Map<string, Array<{ to: string; edgeId: string }>>();
    for (const nid of Object.keys(nodes)) adj.set(nid, []);
    for (const e of edges) {
      adj.get(e.fromNodeId)?.push({ to: e.toNodeId, edgeId: e.edgeId });
      if (!e.directed && e.fromNodeId !== e.toNodeId) {
        adj.get(e.toNodeId)?.push({ to: e.fromNodeId, edgeId: e.edgeId });
      }
    }

    const visitedIds: string[] = [];
    const visitedEdgeIds: string[] = [];
    const seen = new Set<string>();

    if (input.operation === "bfs") {
      const q: Array<{ id: string; viaEdge?: string }> = [{ id: input.startNodeId }];
      while (q.length > 0) {
        const item = q.shift()!;
        if (seen.has(item.id) || !nodes[item.id]) continue;
        seen.add(item.id);
        visitedIds.push(item.id);
        if (item.viaEdge) visitedEdgeIds.push(item.viaEdge);
        for (const nb of adj.get(item.id) ?? []) {
          if (!seen.has(nb.to)) {
            q.push({ id: nb.to, viaEdge: nb.edgeId });
          }
        }
      }
    } else {
      const visit = (id: string, viaEdge?: string) => {
        if (seen.has(id) || !nodes[id]) return;
        seen.add(id);
        visitedIds.push(id);
        if (viaEdge) visitedEdgeIds.push(viaEdge);
        for (const nb of adj.get(id) ?? []) {
          if (!seen.has(nb.to)) visit(nb.to, nb.edgeId);
        }
      };
      visit(input.startNodeId);
    }

    for (const nid of visitedIds) {
      state.highlights[nid] = {
        id: nid,
        structureId: CANVAS_STRUCTURE_ID,
        elementId: nid,
        index: null,
        style: nid === input.startNodeId ? "current" : "visited",
      };
    }
    for (const eid of visitedEdgeIds) {
      if (state.edges[eid]) state.edges[eid].highlight = "visited";
    }

    return {
      operation: input.operation,
      visitedNodeIds: visitedIds,
      visitedEdgeIds,
      labels: visitedIds.map((id) => nodes[id].label ?? String(nodes[id].value)),
    };
  }

  throw new DsaStateError(
    "UNSUPPORTED_OPERATION",
    `Operation '${input.operation}' is not supported for node kind '${startNode.kind}'.`,
  );
}
