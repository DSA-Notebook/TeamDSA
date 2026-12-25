/**
 * DSA Notebook — Free-Form Structure & Template Assembly Engine
 *
 * Manages atomic building-block nodes (`DsaNode`), structural pointer fields
 * (`next`, `prev`, `left`, `right`, `parent`, `child:<ch>`), and custom edges
 * (`DsaEdge`), plus one-click templates assembled out of those exact same
 * underlying components.
 */

import {
  DsaStateError,
  type DsaEdge,
  type DsaHighlightStyle,
  type DsaNode,
  type DsaNodeKind,
  type DsaNotebookState,
  type DsaPointer,
  type DsaPrimitiveValue,
} from "./dsaStateModel";
import { CANVAS_STRUCTURE_ID, pickNextPointerColor } from "./pointerEngine";

export interface IdSequences {
  nextNodeId: (prefix?: string) => string;
  nextEdgeId: (prefix?: string) => string;
}

export type AssembleTemplateKind =
  | "singly_linked_list"
  | "doubly_linked_list"
  | "circular_linked_list"
  | "binary_tree"
  | "bst"
  | "trie"
  | "graph";

function defaultFieldsForKind(kind: DsaNodeKind): Record<string, string | null> {
  switch (kind) {
    case "list_node":
      return { next: null };
    case "doubly_list_node":
      return { prev: null, next: null };
    case "tree_node":
      return { left: null, right: null };
    case "trie_node":
    case "graph_vertex":
    case "array_cell":
    case "stack_slot":
    case "queue_slot":
    case "dp_cell":
    case "null_node":
      return {};
  }
}

function computeSafeCanvasOrigin(state: DsaNotebookState): {
  originX: number;
  originY: number;
} {
  const structCount = Object.keys(state.structures ?? {}).length;
  const existingNodes = Object.values(state.nodes ?? {});

  let maxBottomY = 0;
  if (structCount > 0) {
    // Each structure occupies roughly 210px vertically starting near y=185
    maxBottomY = Math.max(maxBottomY, 185 + structCount * 210);
  }
  for (const n of existingNodes) {
    maxBottomY = Math.max(maxBottomY, n.y + 150);
  }

  return {
    originX: 120,
    originY: maxBottomY > 0 ? maxBottomY + 20 : 195,
  };
}

function defaultNodePosition(state: DsaNotebookState, kind: DsaNodeKind): { x: number; y: number } {
  const existing = Object.values(state.nodes ?? {});
  const col = existing.length % 4;
  const row = Math.floor(existing.length / 4);
  const structCount = Object.keys(state.structures ?? {}).length;
  const baseX = kind === "list_node" || kind === "doubly_list_node" ? 120 : 140;
  const baseY = structCount > 0 ? 185 + structCount * 210 + 20 : 195;
  return {
    x: baseX + col * 136,
    y: baseY + row * 120,
  };
}

function ensureNodeMaps(state: DsaNotebookState): {
  nodes: Record<string, DsaNode>;
  edges: Record<string, DsaEdge>;
} {
  if (!state.nodes) state.nodes = {};
  if (!state.edges) state.edges = {};
  return { nodes: state.nodes, edges: state.edges };
}

export function createFreeformNode(
  state: DsaNotebookState,
  seqs: IdSequences,
  input: {
    nodeId?: string;
    kind: DsaNodeKind;
    value?: DsaPrimitiveValue;
    label?: string;
    x?: number;
    y?: number;
    meta?: Record<string, unknown>;
  },
): { node: DsaNode } {
  const { nodes } = ensureNodeMaps(state);
  const id = input.nodeId?.trim() || seqs.nextNodeId(input.kind);
  if (nodes[id]) {
    throw new DsaStateError(
      "NODE_ALREADY_EXISTS",
      `Canvas node '${id}' already exists.`,
      { nodeId: id },
    );
  }
  const pos =
    input.x !== undefined && input.y !== undefined
      ? { x: Math.round(input.x), y: Math.round(input.y) }
      : defaultNodePosition(state, input.kind);

  const defaultValue: DsaPrimitiveValue =
    input.value !== undefined
      ? input.value
      : input.kind === "null_node"
        ? null
        : input.kind === "trie_node"
          ? ""
          : input.kind === "graph_vertex"
            ? input.label ?? "A"
            : 10;

  const now = Date.now();
  const node: DsaNode = {
    nodeId: id,
    kind: input.kind,
    value: defaultValue,
    ...(input.label !== undefined ? { label: input.label } : {}),
    x: pos.x,
    y: pos.y,
    fields: defaultFieldsForKind(input.kind),
    meta: input.meta ? { ...input.meta } : undefined,
    createdAt: now,
    updatedAt: now,
  };
  nodes[id] = node;
  return { node };
}

export function updateFreeformNode(
  state: DsaNotebookState,
  input: {
    nodeId: string;
    value?: DsaPrimitiveValue;
    label?: string;
    meta?: Record<string, unknown>;
  },
): { node: DsaNode } {
  const { nodes } = ensureNodeMaps(state);
  const node = nodes[input.nodeId];
  if (!node) {
    throw new DsaStateError(
      "NODE_NOT_FOUND",
      `Canvas node '${input.nodeId}' was not found.`,
      { nodeId: input.nodeId },
    );
  }
  if (input.value !== undefined) node.value = input.value;
  if (input.label !== undefined) node.label = input.label;
  if (input.meta !== undefined) {
    node.meta = { ...(node.meta ?? {}), ...input.meta };
  }
  node.updatedAt = Date.now();
  return { node };
}

export function moveFreeformNode(
  state: DsaNotebookState,
  input: { nodeId: string; x: number; y: number },
): { node: DsaNode } {
  const { nodes } = ensureNodeMaps(state);
  const node = nodes[input.nodeId];
  if (!node) {
    throw new DsaStateError(
      "NODE_NOT_FOUND",
      `Canvas node '${input.nodeId}' was not found.`,
      { nodeId: input.nodeId },
    );
  }
  node.x = Math.round(input.x);
  node.y = Math.round(input.y);
  node.updatedAt = Date.now();
  return { node };
}

export function duplicateFreeformNode(
  state: DsaNotebookState,
  seqs: IdSequences,
  input: { nodeId: string; newNodeId?: string },
): { node: DsaNode } {
  const { nodes } = ensureNodeMaps(state);
  const source = nodes[input.nodeId];
  if (!source) {
    throw new DsaStateError(
      "NODE_NOT_FOUND",
      `Canvas node '${input.nodeId}' was not found.`,
      { nodeId: input.nodeId },
    );
  }
  return createFreeformNode(state, seqs, {
    nodeId: input.newNodeId,
    kind: source.kind,
    value: source.value,
    label: source.label,
    x: source.x + 120,
    y: source.y + 40,
    meta: source.meta ? { ...source.meta } : undefined,
  });
}

export function removeFreeformNode(
  state: DsaNotebookState,
  input: { nodeId: string },
): {
  removedNodeId: string;
  removedEdgeIds: string[];
} {
  const { nodes, edges } = ensureNodeMaps(state);
  const target = nodes[input.nodeId];
  if (!target) {
    throw new DsaStateError(
      "NODE_NOT_FOUND",
      `Canvas node '${input.nodeId}' was not found.`,
      { nodeId: input.nodeId },
    );
  }

  delete nodes[input.nodeId];

  // Clear incoming structural pointer fields
  for (const n of Object.values(nodes)) {
    for (const [field, val] of Object.entries(n.fields ?? {})) {
      if (val === input.nodeId) {
        n.fields[field] = null;
      }
    }
    if (n.meta?.parentId === input.nodeId) {
      n.meta.parentId = null;
    }
  }

  // Delete incident graph/custom edges
  const removedEdgeIds: string[] = [];
  for (const [eid, edge] of Object.entries(edges)) {
    if (edge.fromNodeId === input.nodeId || edge.toNodeId === input.nodeId) {
      removedEdgeIds.push(eid);
      delete edges[eid];
    }
  }

  // Clear highlights
  delete state.highlights[input.nodeId];

  // Detach pointers pointing to this node
  for (const ptr of Object.values(state.pointers)) {
    if (ptr.targetElementId === input.nodeId) {
      ptr.targetElementId = null;
      ptr.targetIndex = null;
      ptr.resolvedValue = null;
      ptr.detachedReason = `Node '${input.nodeId}' was removed.`;
    }
  }

  return { removedNodeId: input.nodeId, removedEdgeIds };
}

export function connectFreeformNodes(
  state: DsaNotebookState,
  seqs: IdSequences,
  input: {
    fromNodeId: string;
    toNodeId: string | null;
    field?: string;
    directed?: boolean;
    weight?: number;
    label?: string;
    highlight?: DsaHighlightStyle;
  },
): {
  mode: "field" | "edge";
  fromNode: DsaNode;
  field?: string;
  edge?: DsaEdge;
} {
  const { nodes, edges } = ensureNodeMaps(state);
  const from = nodes[input.fromNodeId];
  if (!from) {
    throw new DsaStateError(
      "NODE_NOT_FOUND",
      `Source node '${input.fromNodeId}' was not found.`,
      { nodeId: input.fromNodeId },
    );
  }
  if (input.toNodeId !== null && !nodes[input.toNodeId]) {
    throw new DsaStateError(
      "NODE_NOT_FOUND",
      `Target node '${input.toNodeId}' was not found.`,
      { nodeId: input.toNodeId },
    );
  }

  const inferredField =
    input.field ??
    (from.kind === "list_node" || from.kind === "doubly_list_node"
      ? "next"
      : from.kind === "tree_node"
        ? from.fields.left
          ? "right"
          : "left"
        : from.kind === "graph_vertex"
          ? "edge"
          : "next");

  if (inferredField !== "edge") {
    from.fields[inferredField] = input.toNodeId;
    from.updatedAt = Date.now();
    // Maintain parentId metadata on tree nodes
    if (
      from.kind === "tree_node" &&
      (inferredField === "left" || inferredField === "right") &&
      input.toNodeId
    ) {
      const child = nodes[input.toNodeId];
      child.meta = { ...(child.meta ?? {}), parentId: from.nodeId };
    }
    return { mode: "field", fromNode: from, field: inferredField };
  }

  if (input.toNodeId === null) {
    throw new DsaStateError(
      "INVALID_INPUT",
      "Connecting an edge requires a non-null 'toNodeId'.",
    );
  }

  const directed = input.directed ?? true;
  // Deduplicate existing matching edge
  const existing = Object.values(edges).find((e) =>
    directed
      ? e.fromNodeId === input.fromNodeId && e.toNodeId === input.toNodeId
      : (e.fromNodeId === input.fromNodeId && e.toNodeId === input.toNodeId) ||
        (e.fromNodeId === input.toNodeId && e.toNodeId === input.fromNodeId),
  );
  if (existing) {
    if (input.weight !== undefined) existing.weight = input.weight;
    if (input.label !== undefined) existing.label = input.label;
    if (input.highlight !== undefined) existing.highlight = input.highlight;
    return { mode: "edge", fromNode: from, edge: existing };
  }

  const edgeId = seqs.nextEdgeId("edge");
  const edge: DsaEdge = {
    edgeId,
    fromNodeId: input.fromNodeId,
    toNodeId: input.toNodeId,
    directed,
    ...(input.weight !== undefined ? { weight: input.weight } : {}),
    ...(input.label !== undefined ? { label: input.label } : {}),
    ...(input.highlight !== undefined ? { highlight: input.highlight } : {}),
  };
  edges[edgeId] = edge;
  return { mode: "edge", fromNode: from, edge };
}

export function disconnectFreeformNodes(
  state: DsaNotebookState,
  input: {
    fromNodeId?: string;
    field?: string;
    toNodeId?: string;
    edgeId?: string;
  },
): {
  removedEdgeIds: string[];
  clearedFields: Array<{ nodeId: string; field: string }>;
} {
  const { nodes, edges } = ensureNodeMaps(state);
  const removedEdgeIds: string[] = [];
  const clearedFields: Array<{ nodeId: string; field: string }> = [];

  if (input.edgeId) {
    if (edges[input.edgeId]) {
      delete edges[input.edgeId];
      removedEdgeIds.push(input.edgeId);
    }
    return { removedEdgeIds, clearedFields };
  }

  if (input.fromNodeId && input.field) {
    const node = nodes[input.fromNodeId];
    if (node && node.fields[input.field] !== undefined) {
      node.fields[input.field] = null;
      node.updatedAt = Date.now();
      clearedFields.push({ nodeId: node.nodeId, field: input.field });
    }
  } else if (input.fromNodeId && input.toNodeId) {
    const node = nodes[input.fromNodeId];
    if (node) {
      for (const [f, v] of Object.entries(node.fields)) {
        if (v === input.toNodeId) {
          node.fields[f] = null;
          clearedFields.push({ nodeId: node.nodeId, field: f });
        }
      }
    }
    for (const [eid, e] of Object.entries(edges)) {
      if (
        (e.fromNodeId === input.fromNodeId && e.toNodeId === input.toNodeId) ||
        (!e.directed && e.fromNodeId === input.toNodeId && e.toNodeId === input.fromNodeId)
      ) {
        delete edges[eid];
        removedEdgeIds.push(eid);
      }
    }
  }

  return { removedEdgeIds, clearedFields };
}

function upsertNodePointer(
  state: DsaNotebookState,
  name: string,
  nodeId: string,
  placement: "above" | "below" = "above",
): DsaPointer {
  const existing = Object.values(state.pointers).find((p) => p.name === name);
  const id = existing?.id ?? name.toLowerCase().replace(/[^a-z0-9_-]+/g, "_");
  const node = state.nodes[nodeId];
  const ptr: DsaPointer = {
    id,
    name,
    targetStructureId: CANVAS_STRUCTURE_ID,
    targetKind: "node",
    targetElementId: nodeId,
    targetIndex: null,
    resolvedValue: node?.value ?? null,
    bindingMode: "element",
    placement,
    color: existing?.color ?? pickNextPointerColor(state),
    updatedAt: Date.now(),
  };
  state.pointers[id] = ptr;
  return ptr;
}

/**
 * Builds complete interactive data structures out of the EXACT same atomic
 * `DsaNode`s, structural pointer `fields`, `DsaEdge`s, and `DsaPointer`s that
 * users place manually.
 */
export function assembleTemplateFromComponents(
  state: DsaNotebookState,
  seqs: IdSequences,
  input: {
    template: AssembleTemplateKind;
    values?: DsaPrimitiveValue[];
    words?: string[];
    nodes?: string[];
    edges?: Array<{ from: string; to: string; weight?: number; label?: string }>;
    directed?: boolean;
    originX?: number;
    originY?: number;
  },
): {
  template: AssembleTemplateKind;
  nodeIds: string[];
  edgeIds: string[];
  pointerIds: string[];
} {
  ensureNodeMaps(state);
  const safeOrigin = computeSafeCanvasOrigin(state);
  const originX = input.originX ?? safeOrigin.originX;
  const originY = input.originY ?? safeOrigin.originY;
  const nodeIds: string[] = [];
  const edgeIds: string[] = [];
  const pointerIds: string[] = [];

  if (
    input.template === "singly_linked_list" ||
    input.template === "doubly_linked_list" ||
    input.template === "circular_linked_list"
  ) {
    const vals = input.values && input.values.length > 0 ? input.values : [10, 20, 30, 40];
    const isDoubly = input.template === "doubly_linked_list";
    const isCircular = input.template === "circular_linked_list";
    const kind: DsaNodeKind = isDoubly ? "doubly_list_node" : "list_node";
    const gap = isDoubly ? 158 : 136;

    vals.forEach((v, i) => {
      const { node } = createFreeformNode(state, seqs, {
        kind,
        value: v,
        x: originX + i * gap,
        y: originY,
      });
      nodeIds.push(node.nodeId);
    });

    for (let i = 0; i < nodeIds.length - 1; i++) {
      connectFreeformNodes(state, seqs, {
        fromNodeId: nodeIds[i],
        toNodeId: nodeIds[i + 1],
        field: "next",
      });
      if (isDoubly) {
        connectFreeformNodes(state, seqs, {
          fromNodeId: nodeIds[i + 1],
          toNodeId: nodeIds[i],
          field: "prev",
        });
      }
    }
    if (isCircular && nodeIds.length > 0) {
      connectFreeformNodes(state, seqs, {
        fromNodeId: nodeIds[nodeIds.length - 1],
        toNodeId: nodeIds[0],
        field: "next",
      });
    }

    if (nodeIds.length > 0) {
      const headPtr = upsertNodePointer(state, "head", nodeIds[0], "above");
      pointerIds.push(headPtr.id);
      if (isDoubly) {
        const tailPtr = upsertNodePointer(
          state,
          "tail",
          nodeIds[nodeIds.length - 1],
          "below",
        );
        pointerIds.push(tailPtr.id);
      }
    }
    return { template: input.template, nodeIds, edgeIds, pointerIds };
  }

  if (input.template === "binary_tree" || input.template === "bst") {
    const vals =
      input.values && input.values.length > 0
        ? input.values
        : [50, 30, 70, 20, 40, 60, 80];

    const created: DsaNode[] = [];
    if (input.template === "bst") {
      const numCmp = (a: DsaPrimitiveValue, b: DsaPrimitiveValue) =>
        typeof a === "number" && typeof b === "number"
          ? a - b
          : String(a).localeCompare(String(b));

      let rootId: string | null = null;
      for (const v of vals) {
        if (v === null) continue;
        const { node } = createFreeformNode(state, seqs, {
          kind: "tree_node",
          value: v,
          x: originX,
          y: originY,
          meta: { parentId: null, variant: "bst" },
        });
        created.push(node);
        nodeIds.push(node.nodeId);
        if (!rootId) {
          rootId = node.nodeId;
        } else {
          let cur = state.nodes[rootId];
          while (cur) {
            if (numCmp(v, cur.value) < 0) {
              if (!cur.fields.left) {
                connectFreeformNodes(state, seqs, {
                  fromNodeId: cur.nodeId,
                  toNodeId: node.nodeId,
                  field: "left",
                });
                break;
              }
              cur = state.nodes[cur.fields.left];
            } else {
              if (!cur.fields.right) {
                connectFreeformNodes(state, seqs, {
                  fromNodeId: cur.nodeId,
                  toNodeId: node.nodeId,
                  field: "right",
                });
                break;
              }
              cur = state.nodes[cur.fields.right];
            }
          }
        }
      }
      if (rootId) {
        // Assign tidy inorder coordinates
        let col = 0;
        const assign = (nid: string | null, depth: number) => {
          if (!nid || !state.nodes[nid]) return;
          const n = state.nodes[nid];
          assign(n.fields.left ?? null, depth + 1);
          n.x = originX + col * 84;
          n.y = originY + depth * 96;
          col += 1;
          assign(n.fields.right ?? null, depth + 1);
        };
        assign(rootId, 0);
        const rootPtr = upsertNodePointer(state, "root", rootId, "above");
        pointerIds.push(rootPtr.id);
      }
    } else {
      // Binary tree level-order
      const slots: Array<DsaNode | null> = [];
      for (let i = 0; i < vals.length; i++) {
        const v = vals[i];
        if (v === null) {
          slots.push(null);
          continue;
        }
        const { node } = createFreeformNode(state, seqs, {
          kind: "tree_node",
          value: v,
          x: originX,
          y: originY,
          meta: { parentId: null, variant: "binary" },
        });
        slots.push(node);
        nodeIds.push(node.nodeId);
        if (i > 0) {
          const parent = slots[Math.floor((i - 1) / 2)];
          if (parent) {
            connectFreeformNodes(state, seqs, {
              fromNodeId: parent.nodeId,
              toNodeId: node.nodeId,
              field: i % 2 === 1 ? "left" : "right",
            });
          }
        }
      }
      const rootNode = slots[0];
      if (rootNode) {
        let col = 0;
        const assign = (nid: string | null, depth: number) => {
          if (!nid || !state.nodes[nid]) return;
          const n = state.nodes[nid];
          assign(n.fields.left ?? null, depth + 1);
          n.x = originX + col * 84;
          n.y = originY + depth * 96;
          col += 1;
          assign(n.fields.right ?? null, depth + 1);
        };
        assign(rootNode.nodeId, 0);
        const rootPtr = upsertNodePointer(state, "root", rootNode.nodeId, "above");
        pointerIds.push(rootPtr.id);
      }
    }
    return { template: input.template, nodeIds, edgeIds, pointerIds };
  }

  if (input.template === "trie") {
    const words = input.words && input.words.length > 0 ? input.words : ["cat", "car", "dog"];
    const { node: root } = createFreeformNode(state, seqs, {
      kind: "trie_node",
      value: "root",
      label: "root",
      x: originX + 120,
      y: originY,
      meta: { isEnd: false },
    });
    nodeIds.push(root.nodeId);

    for (const rawWord of words) {
      const word = rawWord.trim().toLowerCase();
      if (!word) continue;
      let cur = root;
      for (const ch of word) {
        const field = `child:${ch}`;
        const existingChildId = cur.fields[field];
        if (existingChildId && state.nodes[existingChildId]) {
          cur = state.nodes[existingChildId];
        } else {
          const { node: child } = createFreeformNode(state, seqs, {
            kind: "trie_node",
            value: ch,
            label: ch,
            x: originX,
            y: originY,
            meta: { isEnd: false, char: ch },
          });
          nodeIds.push(child.nodeId);
          connectFreeformNodes(state, seqs, {
            fromNodeId: cur.nodeId,
            toNodeId: child.nodeId,
            field,
          });
          cur = child;
        }
      }
      cur.meta = { ...(cur.meta ?? {}), isEnd: true };
    }

    // Tidy tree layout for trie nodes
    let leafCol = 0;
    const layout = (nid: string, depth: number): number => {
      const n = state.nodes[nid];
      const childIds = Object.entries(n.fields)
        .filter(([k, v]) => k.startsWith("child:") && v && state.nodes[v])
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, v]) => v!);
      n.y = originY + depth * 92;
      if (childIds.length === 0) {
        const x = originX + leafCol * 84;
        leafCol += 1;
        n.x = x;
        return x;
      }
      const xs = childIds.map((cid) => layout(cid, depth + 1));
      const mid = (xs[0] + xs[xs.length - 1]) / 2;
      n.x = Math.round(mid);
      return n.x;
    };
    layout(root.nodeId, 0);

    const rootPtr = upsertNodePointer(state, "root", root.nodeId, "above");
    pointerIds.push(rootPtr.id);
    return { template: input.template, nodeIds, edgeIds, pointerIds };
  }

  // Graph template
  const labels = input.nodes && input.nodes.length > 0 ? input.nodes : ["A", "B", "C", "D"];
  const edgeSpecs =
    input.edges && input.edges.length > 0
      ? input.edges
      : [
          { from: labels[0], to: labels[1] ?? labels[0], weight: 4 },
          { from: labels[0], to: labels[2] ?? labels[0], weight: 2 },
          { from: labels[1] ?? labels[0], to: labels[3] ?? labels[0], weight: 5 },
          { from: labels[2] ?? labels[0], to: labels[3] ?? labels[0], weight: 1 },
        ];
  const radius = Math.max(110, labels.length * 32);
  const cx = originX + radius + 40;
  const cy = originY + radius + 20;
  const labelToId = new Map<string, string>();

  labels.forEach((lbl, idx) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / labels.length;
    const { node } = createFreeformNode(state, seqs, {
      kind: "graph_vertex",
      value: lbl,
      label: lbl,
      x: Math.round(cx + Math.cos(angle) * radius),
      y: Math.round(cy + Math.sin(angle) * radius),
    });
    labelToId.set(lbl, node.nodeId);
    nodeIds.push(node.nodeId);
  });

  for (const spec of edgeSpecs) {
    const fromId = labelToId.get(spec.from);
    const toId = labelToId.get(spec.to);
    if (!fromId || !toId) continue;
    const res = connectFreeformNodes(state, seqs, {
      fromNodeId: fromId,
      toNodeId: toId,
      field: "edge",
      directed: input.directed ?? false,
      weight: spec.weight,
      label: spec.label,
    });
    if (res.edge) edgeIds.push(res.edge.edgeId);
  }

  return { template: input.template, nodeIds, edgeIds, pointerIds };
}
