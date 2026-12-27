import type {
  DsaNotebookState as State,
  TreeStructure,
  LinkedListStructure,
  DsaPrimitiveValue,
  CallStackFrame,
  CallStackStructure,
  GraphStructure,
  DpTableStructure,
} from "./dsaStateModel";

export type CellRef = { row: number; col: number };
export type DpGuide = {
  meaning?: string;
  recurrence?: string;
  baseCases?: CellRef[];
  active?: CellRef | null;
  dependencies?: CellRef[];
};
export type VertexVisit = {
  state: "unvisited" | "discovered" | "processed";
  distance?: number | null;
  parent?: string | null;
};
export type GraphGuide = {
  vertices: Record<string, VertexVisit>;
  showTable: boolean;
  route: string[];
  routeKind: "path" | "cycle";
};
export type CallRecord = CallStackFrame & {
  depth: number;
  duplicate?: boolean;
  memoized?: boolean;
};
export type RangeKind = "sorted" | "unsorted" | "window" | "partition";
export const rangeColors = {
  sorted: "#047857",
  unsorted: "#b45309",
  partition: "#7c3aed",
  window: "#2563eb",
};

export function treeInfo(tree: TreeStructure) {
  const depths = new Map<string, number>(),
    heights = new Map<string, number>(),
    invalid = new Set<string>(),
    subtree = new Set<string>();
  function walk(
    id: string | null,
    depth: number,
    low?: DsaPrimitiveValue,
    high?: DsaPrimitiveValue,
    selected = false,
  ): number {
    if (!id) return -1;
    if (!tree.nodes[id] || depths.has(id)) {
      invalid.add(id);
      return -1;
    }
    const n = tree.nodes[id];
    depths.set(id, depth);
    if (
      tree.variant === "bst" &&
      ((low !== undefined && comparePrimitiveValues(n.value, low) === "<") ||
        (high !== undefined && comparePrimitiveValues(n.value, high) !== "<"))
    )
      invalid.add(id);
    selected = selected || tree.subtreeRoot === id;
    if (selected) subtree.add(id);
    const h =
      1 +
      Math.max(
        walk(n.leftId, depth + 1, low, n.value, selected),
        walk(n.rightId, depth + 1, n.value, high, selected),
      );
    heights.set(id, h);
    return h;
  }
  const height = walk(tree.rootId, 0);
  for (const id of Object.keys(tree.nodes))
    if (!depths.has(id)) invalid.add(id);
  return { height, depths, heights, invalid, subtree };
}

function reachable(
  roots: (string | null)[],
  next: (id: string) => string | null | undefined,
) {
  const visited = new Set<string>();
  for (let id of roots)
    while (id && !visited.has(id)) {
      visited.add(id);
      id = next(id) ?? null;
    }
  return visited;
}
export function lostNodes(state: State, list: LinkedListStructure) {
  const nodes = new Map(list.nodes.map((n) => [n.nodeId, n]));
  const roots = [
    list.headId,
    ...Object.values(state.pointers)
      .filter((p) => p.targetStructureId === list.id && !p.detachedReason)
      .map((p) => p.targetElementId),
  ];
  const seen = reachable(roots, (id) => nodes.get(id)?.nextId);
  return list.nodes.filter((n) => !seen.has(n.nodeId)).map((n) => n.nodeId);
}
// Track only nodes previously reachable from a real pointer. Loose sketches are valid.
export function trackListRoots(state: State) {
  const roots = Object.values(state.pointers)
    .filter((p) => p.targetKind === "node" && !p.detachedReason)
    .map((p) => p.targetElementId);
  const seen = reachable(roots, (id) => state.nodes[id]?.fields.next);
  for (const n of Object.values(state.nodes)) {
    if (n.kind !== "list_node" && n.kind !== "doubly_list_node") continue;
    if (seen.has(n.nodeId)) n.wasReferenced = true;
    if (n.wasReferenced) n.unreachable = !seen.has(n.nodeId);
  }
}
export function recordCall(
  stack: CallStackStructure,
  frame: CallStackFrame,
  memoized = false,
) {
  const history = (stack.calls ??= []);
  const depth = stack.frames.length - 1;
  const duplicate = history.some(
    (f) => f.fnName === frame.fnName && f.argsSummary === frame.argsSummary,
  );
  history.push({ ...frame, depth, duplicate, memoized });
}
export function syncCalls(cs: CallStackStructure) {
  const live = new Map(cs.frames.map((f) => [f.frameId, f]));
  for (const call of cs.calls ?? []) {
    const frame = live.get(call.frameId);
    if (frame) call.status = frame.status;
  }
}
export function routeEdges(g: GraphStructure, route: string[]) {
  return route
    .slice(1)
    .map(
      (to, i) =>
        g.edges.find(
          (e) =>
            (e.from === route[i] && e.to === to) ||
            (!g.directed && e.to === route[i] && e.from === to),
        )?.edgeId,
    );
}

// Only remove annotations whose targets were deleted by a structural edit.
export function pruneGuide(s: GraphStructure | DpTableStructure) {
  if (s.kind === "graph") {
    const g = s.guide;
    if (!g) return;
    for (const [id, v] of Object.entries(g.vertices)) {
      if (!s.nodes[id]) delete g.vertices[id];
      else if (v.parent && !s.nodes[v.parent]) v.parent = null;
    }
    if (routeEdges(s, g.route).some((id) => !id)) g.route = [];
  } else if (s.guide) {
    const has = (c: CellRef) => Boolean(s.cells[c.row]?.[c.col]);
    const g = s.guide;
    g.baseCases = g.baseCases?.filter(has);
    if (g.active && !has(g.active)) g.active = null;
    g.dependencies = g.active ? g.dependencies?.filter(has) : [];
  }
}

export function configureGuide(
  state: State,
  tool: string,
  args: Record<string, unknown>,
) {
  const id = String(args.structureId);
  const s = state.structures[id];
  if (!s) throw Error("Unknown structure " + id);
  if (tool === "tree_view" && s.kind === "tree") {
    const root = args.subtreeRoot as string | null | undefined;
    if (root != null && !Object.hasOwn(s.nodes, root))
      throw Error("Unknown subtree root");
    if (root !== undefined) s.subtreeRoot = root;
    if (typeof args.showMetrics === "boolean") s.showMetrics = args.showMetrics;
    const info = treeInfo(s);
    return {
      height: info.height,
      invalidNodes: [...info.invalid],
      subtree: [...info.subtree],
    };
  }
  if (tool === "graph_traversal" && s.kind === "graph") {
    const guide = s.guide;
    const vertices = { ...guide?.vertices };
    for (const v of (args.vertices ?? []) as (VertexVisit & {
      nodeId: string;
    })[]) {
      if (
        !Object.hasOwn(s.nodes, v.nodeId) ||
        (v.parent != null && !Object.hasOwn(s.nodes, v.parent))
      )
        throw Error("Unknown graph vertex or parent");
      vertices[v.nodeId] = {
        state: v.state,
        distance:
          v.distance === undefined && v.state !== "unvisited"
            ? vertices[v.nodeId]?.distance
            : v.distance,
        parent:
          v.parent === undefined && v.state !== "unvisited"
            ? vertices[v.nodeId]?.parent
            : v.parent,
      };
    }
    const route = (args.route ?? guide?.route ?? []) as string[];
    const routeKind = (args.routeKind ??
      guide?.routeKind ??
      "path") as GraphGuide["routeKind"];
    if (
      route.length &&
      (route.length < 2 ||
        routeEdges(s, route).some((e) => !e) ||
        (routeKind === "cycle" && route[0] !== route[route.length - 1]))
    )
      throw Error(
        "Use adjacent vertices and repeat the start at the end of a cycle",
      );
    s.guide = {
      vertices,
      route,
      routeKind,
      showTable: Boolean(args.showTable ?? guide?.showTable ?? true),
    };
    return { guide: s.guide };
  }
  if (tool === "dp_explain" && s.kind === "dp_table") {
    const { meaning, recurrence, baseCases, active, dependencies } =
      args as DpGuide;
    const next = { ...s.guide };
    if (meaning !== undefined) next.meaning = meaning;
    if (recurrence !== undefined) next.recurrence = recurrence;
    if (baseCases !== undefined) next.baseCases = baseCases;
    if (active !== undefined) {
      next.active = active;
      next.dependencies = [];
    }
    if (dependencies !== undefined) next.dependencies = dependencies;
    for (const c of [
      ...(next.baseCases ?? []),
      ...(next.dependencies ?? []),
      ...(next.active ? [next.active] : []),
    ])
      if (!s.cells[c.row]?.[c.col]) throw Error("DP cell outside the table");
    if (
      next.dependencies?.some(
        (c) =>
          !next.active ||
          (c.row === next.active.row && c.col === next.active.col),
      )
    )
      throw Error("Dependencies need a distinct active cell");
    s.guide = next;
    return { guide: next };
  }
  if (tool === "linked_list_relink" && s.kind === "linked_list") {
    if (s.doubly)
      throw Error("Use a singly linked list to practice next reassignment");
    const from = s.nodes[Number(args.fromIndex)],
      to = args.toIndex === null ? null : s.nodes[Number(args.toIndex)];
    if (!from || to === undefined) throw Error("Unknown list index");
    const before = s.nodes.findIndex((n) => n.nodeId === from.nextId);
    from.nextId = to?.nodeId ?? null;
    s.relink = {
      index: Number(args.fromIndex),
      before: before < 0 ? null : before,
      after: args.toIndex as number | null,
    };
    const nodes = new Map(s.nodes.map((n) => [n.nodeId, n]));
    const seen = reachable([s.headId], (id) => nodes.get(id)?.nextId);
    s.tailId =
      s.nodes.find((n) => seen.has(n.nodeId) && !n.nextId)?.nodeId ?? null;
    return { relink: s.relink, unreachable: lostNodes(state, s) };
  }
  if (tool === "recursion_view" && s.kind === "call_stack") {
    s.showTree = Boolean(args.showTree);
    return { showTree: s.showTree };
  }
  throw Error("This operation cannot be applied to " + s.kind);
}

export function comparePrimitiveValues(
  a: DsaPrimitiveValue,
  b: DsaPrimitiveValue,
): "<" | ">" | "==" {
  const aNum =
    typeof a === "number"
      ? a
      : typeof a === "string" && a.trim() !== "" && !Number.isNaN(Number(a))
      ? Number(a)
      : null;
  const bNum =
    typeof b === "number"
      ? b
      : typeof b === "string" && b.trim() !== "" && !Number.isNaN(Number(b))
      ? Number(b)
      : null;

  if (aNum !== null && bNum !== null) {
    if (aNum < bNum) return "<";
    if (aNum > bNum) return ">";
    return "==";
  }

  const aStr = String(a);
  const bStr = String(b);
  if (aStr < bStr) return "<";
  if (aStr > bStr) return ">";
  return "==";
}
