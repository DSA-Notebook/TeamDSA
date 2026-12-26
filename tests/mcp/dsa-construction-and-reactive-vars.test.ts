import { describe, expect, it } from "vitest";

import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import { generateSocraticHint } from "../../server/dsa/socraticHintEngine";

describe("Free-Form Visual Construction & Reactive Variable Engine", () => {
  it("distinguishes fixed windows, shortest runs, and complexity questions", () => {
    const engine = new DsaStateEngine("nb", "p");
    engine.loadPattern({ pattern: "sliding_window" });
    const snapshot = engine.getSnapshot();
    const title = "Minimum Size Subarray Sum";
    const valid = generateSocraticHint(snapshot, undefined, title);
    expect(valid.hint).toContain("sum is 8");
    expect(valid.guidingQuestion).toContain("shorter window");
    expect(generateSocraticHint(snapshot, "How do I move a fixed-size window?").hint).toContain("same length");
    expect(generateSocraticHint(snapshot, "Why two loops?", title).hint).toContain("pointer moves");
    expect(generateSocraticHint(snapshot).hint).not.toContain("only when");
    engine.updateArrayElement({ arrayId: "nums", index: 0, value: -3 });
    expect(generateSocraticHint(engine.getSnapshot(), undefined, title).hint).not.toContain("Positive values");
  });

  it("addresses the actual traversal question in a hint", () => {
    const engine = new DsaStateEngine("nb", "p");
    engine.loadPattern({ pattern: "bfs_graph" });
    expect(generateSocraticHint(engine.getSnapshot(), "Why a queue?").hint).toContain("earliest arrival");
    engine.loadPattern({ pattern: "fast_slow_pointers", clearExisting: true });
    expect(generateSocraticHint(engine.getSnapshot(), "Is there a cycle?").guidingQuestion).toContain("cycle");
  });

  it("protects existing work and respects explicit empty recursion stacks", () => {
    const engine = new DsaStateEngine("nb", "page");
    engine.createCallStack({ id: "calls", frames: [] });
    engine.createVariable({ name: "depth", expression: "calls.depth" });
    const before = engine.getSnapshot();
    expect(before.variables.depth.value).toBe(0);
    expect(engine.callStackPop({ stackId: "calls" }).popped).toBeNull();
    for (const clearExisting of [undefined, false]) {
      expect(() => engine.loadPattern({ pattern: "binary_search", clearExisting })).toThrow(/blank page/);
      expect(engine.getSnapshot()).toEqual(before);
    }
    engine.loadPattern({ pattern: "binary_search", clearExisting: true });
    expect(engine.getSnapshot().variables.found).toMatchObject({ isGoal: true, value: false });
    engine.movePointer({ pointerId: "low", index: 2 });
    expect(engine.getSnapshot().variables.found.value).toBe(true);
  });

  it("dynamically recalculates length = j - i, mid, array reads, and chained formulas when pointers move", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({
      id: "nums",
      label: "nums",
      values: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
    });
    engine.createPointer({ name: "i", structureId: "nums", index: 0 });
    engine.createPointer({ name: "j", structureId: "nums", index: 9 });

    engine.createVariable({ name: "length", expression: "j - i" });
    engine.createVariable({ name: "mid", expression: "floor((i + j) / 2)" });
    engine.createVariable({ name: "spanSum", expression: "nums[i] + nums[j]" });
    engine.createVariable({ name: "doubleLen", expression: "length * 2" });

    let snap = engine.getSnapshot();
    expect(snap.variables.length.value).toBe(9);
    expect(snap.variables.mid.value).toBe(4);
    expect(snap.variables.spanSum.value).toBe(110);
    expect(snap.variables.doubleLen.value).toBe(18);
    expect(snap.pointers.i.color).not.toBe(snap.pointers.j.color);

    // Move i -> 2 => length = 7
    engine.movePointer({ pointerId: "i", index: 2 });
    snap = engine.getSnapshot();
    expect(snap.variables.length.value).toBe(7);
    expect(snap.variables.mid.value).toBe(5);
    expect(snap.variables.spanSum.value).toBe(130);
    expect(snap.variables.doubleLen.value).toBe(14);

    // Move j -> 6 => length = 4
    engine.movePointer({ pointerId: "j", index: 6 });
    snap = engine.getSnapshot();
    expect(snap.variables.length.value).toBe(4);
    expect(snap.variables.mid.value).toBe(4);
    expect(snap.variables.spanSum.value).toBe(100);
    expect(snap.variables.doubleLen.value).toBe(8);

    // Step pointer i forward via stepPointer -> index 3 => length = 3
    engine.stepPointer({ pointerId: "i", direction: "next" });
    snap = engine.getSnapshot();
    expect(snap.pointers.i.targetIndex).toBe(3);
    expect(snap.variables.length.value).toBe(3);
  });

  it("detects circular dependencies safely without throwing or eval", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createVariable({ name: "a", expression: "b + 1" });
    engine.createVariable({ name: "b", expression: "a + 1" });

    const snap = engine.getSnapshot();
    expect(snap.variables.a.value).toBeNull();
    expect(snap.variables.a.evaluationError).toContain("Circular dependency");
    expect(snap.variables.b.evaluationError).toContain("Circular dependency");
  });

  it("builds a linked list manually from individual nodes, links structural fields, attaches head/tail pointers, computes chain indices, and runs unified simulation ops", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    const n1 = engine.createNode({ nodeId: "n1", kind: "list_node", value: 10, x: 100, y: 100 }).node;
    const n2 = engine.createNode({ nodeId: "n2", kind: "list_node", value: 20, x: 240, y: 100 }).node;
    const n3 = engine.createNode({ nodeId: "n3", kind: "list_node", value: 30, x: 380, y: 100 }).node;

    engine.connectNodes({ fromNodeId: n1.nodeId, toNodeId: n2.nodeId, field: "next" });
    engine.connectNodes({ fromNodeId: n2.nodeId, toNodeId: n3.nodeId, field: "next" });
    engine.createPointer({ name: "head", nodeId: n1.nodeId });
    engine.createPointer({ name: "tail", nodeId: n3.nodeId });
    engine.createVariable({ name: "count", expression: "tail.index - head.index" });
    engine.createVariable({ name: "secondVal", expression: "head.next.value" });

    let snap = engine.getSnapshot();
    expect(snap.pointers.head.targetIndex).toBe(0);
    expect(snap.pointers.tail.targetIndex).toBe(2);
    expect(snap.variables.count.value).toBe(2);
    expect(snap.variables.secondVal.value).toBe(20);

    // Unified simulation: insert_head, insert_tail, insert_at, reverse, traverse
    engine.simulateNodeStructure({ startNodeId: n1.nodeId, operation: "insert_head", value: 5 });
    snap = engine.getSnapshot();
    expect(snap.pointers.head.resolvedValue).toBe(5);
    expect(snap.variables.count.value).toBe(3);

    engine.simulateNodeStructure({ startNodeId: n1.nodeId, operation: "insert_tail", value: 40 });
    snap = engine.getSnapshot();
    expect(snap.pointers.tail.resolvedValue).toBe(40);
    expect(snap.variables.count.value).toBe(4);

    engine.simulateNodeStructure({ startNodeId: n1.nodeId, operation: "reverse" });
    snap = engine.getSnapshot();
    expect(snap.pointers.head.resolvedValue).toBe(40);
    expect(snap.pointers.tail.resolvedValue).toBe(5);

    const trav = engine.simulateNodeStructure({ startNodeId: n1.nodeId, operation: "traverse" });
    expect(trav.values).toEqual([40, 30, 20, 10, 5]);
  });

  it("assembles circular linked lists, BSTs, tries, graphs, and DP tables cleanly using shared components", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");

    // Circular linked list is cycle-safe on traverse & reverse
    const circ = engine.assembleStructure({ template: "circular_linked_list", values: [1, 2, 3] });
    expect(circ.nodeIds).toHaveLength(3);
    const circTrav = engine.simulateNodeStructure({
      startNodeId: circ.nodeIds[0],
      operation: "traverse",
    });
    expect(circTrav.isCircular).toBe(true);
    expect(circTrav.values).toEqual([1, 2, 3]);

    // Free-form BST assembled from tree_nodes
    const bst = engine.assembleStructure({ template: "bst", values: [50, 30, 70] });
    engine.simulateNodeStructure({ startNodeId: bst.nodeIds[0], operation: "bst_insert", value: 60 });
    const search = engine.simulateNodeStructure({
      startNodeId: bst.nodeIds[0],
      operation: "bst_search",
      value: 60,
    });
    expect(search.found).toBe(true);

    // Free-form Trie
    const trie = engine.assembleStructure({ template: "trie", words: ["cat", "car"] });
    expect(trie.nodeIds.length).toBeGreaterThanOrEqual(5);

    // Free-form Graph BFS/DFS
    const g = engine.assembleStructure({
      template: "graph",
      nodes: ["A", "B", "C"],
      edges: [
        { from: "A", to: "B", weight: 2 },
        { from: "B", to: "C", weight: 3 },
      ],
    });
    const bfs = engine.simulateNodeStructure({ startNodeId: g.nodeIds[0], operation: "bfs" });
    expect(bfs.labels).toEqual(["A", "B", "C"]);

    // Structured DP table + live expression
    engine.createDpTable({ id: "dp", rows: 3, cols: 3, initialValue: 0 });
    engine.dpSetCell({ dpId: "dp", row: 1, col: 2, value: 42 });
    engine.createVariable({ name: "ans", expression: "dp[1][2] + 8" });
    expect(engine.getSnapshot().variables.ans.value).toBe(50);
  });

  it("supports bulk array update, null pointers, .val aliases, allowNull stepping, and free-form node highlighting", () => {
    const engine = new DsaStateEngine("nb-solve", "page-1");

    // 1. Two Sum II: bulk array replace + reactive sum
    engine.createArray({ id: "nums", values: [1, 2, 3] });
    engine.createPointer({ name: "left", arrayId: "nums", index: 0 });
    engine.createPointer({ name: "right", arrayId: "nums", index: 2 });
    engine.setArrayValues({ arrayId: "nums", values: [2, 5, 7, 11, 15] });
    engine.movePointer({ pointerId: "right", index: 4 });
    engine.createVariable({ name: "sum", expression: "nums[left] + nums[right]" });
    expect(engine.getSnapshot().variables.sum.value).toBe(17);

    // 2. Reverse Linked List: prev = null, curr = head, .val alias, step off tail to null
    const list = engine.assembleStructure({
      template: "singly_linked_list",
      values: [10, 20],
    });
    engine.createPointer({ name: "prev", isNull: true });
    engine.createPointer({ name: "curr", nodeId: list.nodeIds[0] });
    engine.createVariable({ name: "isPrevNull", expression: "prev == null" });
    engine.createVariable({ name: "currVal", expression: "curr.val" });
    expect(engine.getSnapshot().variables.isPrevNull.value).toBe(true);
    expect(engine.getSnapshot().variables.currVal.value).toBe(10);

    // Step curr -> 20 -> null smoothly
    engine.stepPointer({ pointerId: "curr", direction: "next", allowNull: true });
    expect(engine.getSnapshot().variables.currVal.value).toBe(20);
    engine.stepPointer({ pointerId: "curr", direction: "next", allowNull: true });
    expect(engine.getSnapshot().pointers.curr.targetKind).toBe("null");
    expect(engine.getSnapshot().variables.currVal.value).toBe(null);

    // Highlight free-form canvas node & clear single highlight
    engine.highlightElements({
      structureId: "__canvas__",
      nodeIds: [list.nodeIds[0]],
      style: "found",
    });
    expect(engine.getSnapshot().highlights[list.nodeIds[0]]?.style).toBe("found");
    engine.clearHighlights({ elementIds: [list.nodeIds[0]] });
    expect(engine.getSnapshot().highlights[list.nodeIds[0]]).toBeUndefined();
  });

  it("supports HashMap/HashSet, Call Stack, Sliding Windows, subarray aggregates, Patterns, and Socratic Hints", () => {
    const engine = new DsaStateEngine("nb-features", "page-1");

    // 1. Sliding window pattern + live subarray sum(nums, l, r) + window tracking
    engine.loadPattern({ pattern: "sliding_window" });
    expect(engine.getSnapshot().variables.winSum.value).toBe(8); // 2 + 1 + 5
    expect(engine.getSnapshot().variables.winLen.value).toBe(3);
    engine.movePointer({ pointerId: "l", index: 1 });
    engine.movePointer({ pointerId: "r", index: 4 });
    expect(engine.getSnapshot().windows?.win.startIndex).toBe(1);
    expect(engine.getSnapshot().windows?.win.endIndex).toBe(4);
    expect(engine.getSnapshot().variables.winSum.value).toBe(10); // 1 + 5 + 1 + 3

    // 2. HashMap / HashSet + has(seen, key) + indexing
    engine.createHashMap({
      id: "freq",
      label: "freq",
      variant: "map",
      entries: [{ key: "7", value: 2 }],
    });
    engine.hashMapPut({ mapId: "freq", key: "7", increment: true });
    engine.createVariable({ name: "cnt7", expression: "freq[7]" });
    engine.createVariable({ name: "has7", expression: "has(freq, 7)" });
    expect(engine.getSnapshot().variables.cnt7.value).toBe(3);
    expect(engine.getSnapshot().variables.has7.value).toBe(true);

    // 3. Recursion Call Stack
    engine.createCallStack({
      id: "cs",
      frames: [{ fnName: "fib", argsSummary: "3" }],
    });
    engine.callStackPush({ stackId: "cs", fnName: "fib", argsSummary: "2" });
    engine.createVariable({ name: "depth", expression: "cs.depth" });
    expect(engine.getSnapshot().variables.depth.value).toBe(2);
    engine.callStackPop({ stackId: "cs", returnValue: 1 });
    expect(engine.getSnapshot().variables.depth.value).toBe(1);

    // 4. Two Pointers pattern + Live Invariant + Socratic Hint (no spoiler)
    engine.loadPattern({ pattern: "two_pointers", clearExisting: true });
    expect(engine.getSnapshot().variables.found.isGoal).toBe(true);
    expect(engine.getSnapshot().variables.found.value).toBe(false);
    const hint = generateSocraticHint(engine.getSnapshot());
    expect(hint.title).toContain("17");
    expect(hint.guidingQuestion.toLowerCase()).toContain("pointer");
  });
});
