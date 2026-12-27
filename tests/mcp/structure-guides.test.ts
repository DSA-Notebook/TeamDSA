import { describe, expect, it } from "vitest";
import {
  DsaStateEngine,
  executeDsaMutation,
} from "../../server/dsa/dsaStateModel";
import { lostNodes, treeInfo } from "../../server/dsa/structureGuides";
import { renderDsaStateToElements } from "../../codenora-app/src/dsa-mcp/dsaCanvasRenderer";
import { buildLesson } from "../../server/dsa/problemLesson";
import { defaultPreferences } from "../../server/dsa/studentPreferences";

function setup() {
  const engine = new DsaStateEngine("demo", "p");
  const run = (tool: string, args: Record<string, unknown>) =>
    executeDsaMutation(engine, tool, args);
  const els = () => renderDsaStateToElements(engine.getSnapshot());
  const labels = () =>
    els()
      .map((e) => (e.type === "text" ? e.text : ""))
      .join(" ");
  return { engine, run, els, labels };
}
describe("Structure teaching guides", () => {
  it("keeps neighboring cells individually selectable with unique guide keys", () => {
    const { engine: e, run, els } = setup();
    e.createDpTable({ id: "dp", rows: 2, cols: 2 });
    run("dp_explain", {
      structureId: "dp",
      active: { row: 1, col: 1 },
      dependencies: [{ row: 1, col: 0 }],
    });
    const scene = els();
    const cells = scene.filter(
      (el) =>
        el.customData?.dsaSubRole === "rect" &&
        el.customData.dsaKind === "dp_cell",
    );
    expect(cells).toHaveLength(4);
    expect(new Set(cells.flatMap((c) => c.groupIds)).size).toBe(4);
    expect(cells.every((c) => c.customData?.dsaIsAnchor)).toBe(true);
    e.dpResize({ dpId: "dp", rows: 1, cols: 1 });
    expect(e.getSnapshot().structures.dp).toMatchObject({
      guide: { active: null, dependencies: [] },
    });
  });
  it("clears a traversal route and stale parents when a vertex is removed", () => {
    const { engine: e, run } = setup();
    e.createGraph({
      id: "g",
      nodes: ["A", "B"],
      edges: [{ from: "A", to: "B" }],
    });
    run("graph_traversal", {
      structureId: "g",
      vertices: [{ nodeId: "B", state: "processed", parent: "A" }],
      route: ["A", "B"],
    });
    e.graphRemoveNode({ graphId: "g", nodeId: "A" });
    expect(e.getGraph("g").graph.guide).toMatchObject({
      route: [],
      vertices: { B: { parent: null } },
    });
  });
  it("updates sums with pointers and writes, excluding nonnumeric cells", () => {
    const { engine: e, labels } = setup();
    e.createArray({ id: "a", values: [1, 2, 4] });
    e.createPointer({ arrayId: "a", name: "r", index: 1 });
    e.createWindow({ arrayId: "a", rangeKind: "partition", endPointerId: "r" });
    expect(labels()).toContain("partition [0..1] · sum 3");
    e.movePointer({ pointerId: "r", index: 2 });
    expect(labels()).toContain("sum 7");
    e.updateArrayElement({ arrayId: "a", index: 0, value: "?" });
    expect(labels()).toContain("3 items");
    expect(e.getSnapshot().ops).toMatchObject({ writes: 1, pointerMoves: 1 });
  });
  it("follows a reassigned next link and recognizes temporary references", () => {
    const { engine: e, run, labels } = setup();
    const { linkedList: list } = e.createLinkedList({
      id: "l",
      values: [1, 2, 3],
    });
    e.createPointer({ structureId: "l", index: 0, name: "curr" });
    expect(
      run("linked_list_relink", { structureId: "l", fromIndex: 0, toIndex: 2 }),
    ).toMatchObject({ unreachable: [list.nodes[1].nodeId] });
    expect(labels()).toContain("Unreachable");
    expect(
      e.stepPointer({ pointerId: "curr", direction: "next" }).pointer
        .targetIndex,
    ).toBe(2);
    e.createPointer({ structureId: "l", index: 1, name: "temp" });
    expect(labels()).not.toContain("Unreachable");
    run("linked_list_relink", { structureId: "l", fromIndex: 2, toIndex: 0 });
    expect(lostNodes(e.getSnapshot(), e.getLinkedList("l").linkedList)).toEqual(
      [],
    );
  });
  it("warns on free-form nodes that lose their last reference, leaving sketches alone", () => {
    const { engine: e } = setup();
    const {
      nodeIds: [a, b, c],
    } = e.assembleStructure({
      template: "singly_linked_list",
      values: [2, 3, 5],
    });
    e.connectNodes({ fromNodeId: a, toNodeId: c, field: "next" });
    expect(e.getSnapshot().nodes[b].unreachable).toBe(true);
    e.createPointer({ name: "temp", nodeId: b });
    expect(e.getSnapshot().nodes[b].unreachable).toBe(false);
  });
  it("keeps source indices on queue and stack entries across peeks", () => {
    const { engine: e, labels } = setup();
    e.createStack({ id: "s", values: [] });
    e.createQueue({ id: "q", values: [] });
    e.stackPush({ stackId: "s", arrayIndex: 7, value: 73 });
    e.queueEnqueue({ queueId: "q", arrayIndex: 2, value: 4 });
    e.stackPeek({ stackId: "s" });
    e.queuePeek({ queueId: "q" });
    for (const text of [
      "TOP",
      "FRONT / REAR",
      "a[7]",
      "a[2]",
      "Peek · 73",
      "Peek · 4",
    ])
      expect(labels()).toContain(text);
    e.stackPop({ stackId: "s" });
    e.queueDequeue({ queueId: "q" });
    expect(labels()).toContain("Pop · 73");
    expect(labels()).toContain("Dequeue · 4");
  });
  it("detects ancestor violations, reports metrics and highlights descendants", () => {
    const { engine: e, run, labels } = setup();
    const { tree } = e.createTree({
      id: "t",
      variant: "bst",
      values: [8, 4, 12, 6],
    });
    const left = tree.nodes[tree.rootId!].leftId!;
    const id = tree.nodes[left].rightId!;
    expect(
      run("tree_view", {
        structureId: "t",
        showMetrics: true,
        subtreeRoot: left,
      }),
    ).toMatchObject({ height: 2, subtree: [left, id] });
    expect(labels()).toContain("PASS");
    e.treeUpdateNode({ treeId: "t", nodeId: id, value: 10 });
    expect(treeInfo(e.getTree("t").tree).invalid.has(id)).toBe(true);
    expect(labels()).toContain("FAIL");
  });
  it("validates directed paths, cycles and parent references before publishing", () => {
    const { engine: e, run, labels } = setup();
    e.createGraph({
      id: "g",
      directed: true,
      nodes: ["A", "B", "C"],
      edges: [
        { from: "A", to: "B" },
        { from: "B", to: "C" },
        { from: "C", to: "A" },
      ],
    });
    run("graph_traversal", {
      structureId: "g",
      routeKind: "cycle",
      route: ["A", "B", "C", "A"],
      vertices: [
        { nodeId: "B", state: "discovered", distance: 1, parent: "A" },
      ],
    });
    expect(labels()).toContain("discovered");
    const saved = e.getSnapshot();
    expect(() =>
      run("graph_traversal", { structureId: "g", route: ["B", "A"] }),
    ).toThrow();
    expect(() =>
      run("graph_traversal", {
        structureId: "g",
        vertices: [{ nodeId: "B", parent: "Z" }],
      }),
    ).toThrow();
    expect(e.getSnapshot()).toEqual(saved);
  });
  it("renders prerequisite arrows and rejects invalid cells without mutation", () => {
    const { engine: e, run, els } = setup();
    e.createDpTable({ id: "d", rows: 2, cols: 2 });
    const active = { row: 1, col: 1 };
    run("dp_explain", {
      structureId: "d",
      active,
      baseCases: [{ row: 0, col: 0 }],
      dependencies: [
        { row: 0, col: 1 },
        { row: 1, col: 0 },
      ],
    });
    expect(
      els().filter((el) =>
        String(el.customData?.dsaKey).includes("guide:d:dep:"),
      ),
    ).toHaveLength(2);
    const saved = e.getSnapshot();
    expect(() =>
      run("dp_explain", { structureId: "d", active: { row: 2, col: 2 } }),
    ).toThrow();
    expect(e.getSnapshot()).toEqual(saved);
  });
  it("shows hits, misses and overwrite deltas including zero", () => {
    const { engine: e, labels } = setup();
    e.createHashMap({ id: "m", entries: [{ key: "a", value: 0 }] });
    e.hashMapLookup({ mapId: "m", key: "a" });
    expect(labels()).toContain("Found · 0");
    e.hashMapLookup({ mapId: "m", key: "b" });
    expect(labels()).toContain("Miss");
    e.hashMapPut({ mapId: "m", key: "a", increment: true });
    expect(labels()).toContain("0 → 1");
  });
  it("restores recursive returns, repeated and memoized calls in checkpoint snapshots", () => {
    const { engine: e, labels } = setup();
    const args = { stackId: "c", fnName: "fib", argsSummary: "2" };
    const plan = buildLesson(
      { blocks: [], session: null, state: e.getSnapshot() },
      {
        title: "Recursion",
        statement: "Trace the calls.",
        initialStructures: [
          { tool: "create_call_stack", args: { id: "c", frames: [] } },
        ],
        checkpoints: [
          {
            title: "Push",
            explanation: "Start",
            operations: [{ tool: "call_stack_push", args }],
          },
          {
            title: "Reuse",
            explanation: "Cache",
            operations: [
              {
                tool: "call_stack_pop",
                args: { stackId: "c", returnValue: 1 },
              },
              { tool: "call_stack_push", args: { ...args, memoized: true } },
            ],
          },
        ],
      },
      defaultPreferences,
    );
    e.loadSnapshot(plan.session!.steps[1].currentSnapshot);
    expect(labels()).toContain("memoized");
    expect(labels()).toContain("fib(2) → 1");
    e.loadSnapshot(plan.state);
    expect(labels()).not.toContain("memoized");
  });
});
