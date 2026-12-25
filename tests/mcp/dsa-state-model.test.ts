import { describe, expect, it } from "vitest";
import {
  DsaStateEngine,
  DsaStateError,
} from "../../server/dsa/dsaStateModel";

describe("DsaStateEngine (Canonical Stateful DSA Model)", () => {
  it("creates, inspects, updates, and swaps array elements while preserving element identity", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");

    const { array } = engine.createArray({
      id: "nums",
      label: "nums",
      values: [10, 25, 7, 42, 18],
    });

    expect(array.id).toBe("nums");
    expect(array.elements.map((e) => e.value)).toEqual([10, 25, 7, 42, 18]);

    const firstId = array.elements[0].elementId;
    const updated = engine.updateArrayElement({
      arrayId: "nums",
      index: 0,
      value: 12,
    });
    expect(updated.updatedElement.elementId).toBe(firstId);
    expect(updated.updatedElement.value).toBe(12);

    const swapped = engine.swapElements({
      arrayId: "nums",
      indexA: 1,
      indexB: 3,
    });
    expect(swapped.array.elements.map((e) => e.value)).toEqual([
      12, 42, 7, 25, 18,
    ]);
  });

  it("maintains element-bound pointers across insert and remove operations", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", values: [10, 25, 7, 42] });

    // Element-bound pointer to value 7 (index 2)
    engine.createPointer({
      name: "targetPtr",
      arrayId: "nums",
      index: 2,
      bindingMode: "element",
    });

    // Index-pinned pointer to index 2
    engine.createPointer({
      name: "idxPtr",
      arrayId: "nums",
      index: 2,
      bindingMode: "index",
    });

    // Insert 99 at index 1 -> value 7 shifts from index 2 to index 3
    const afterInsert = engine.insertElement({
      arrayId: "nums",
      index: 1,
      value: 99,
    });
    expect(afterInsert.array.elements.map((e) => e.value)).toEqual([
      10, 99, 25, 7, 42,
    ]);

    const stateAfterInsert = engine.getCanvasState();
    expect(stateAfterInsert.pointers.targetptr.targetIndex).toBe(3);
    expect(stateAfterInsert.pointers.idxptr.targetIndex).toBe(2);
    expect(
      stateAfterInsert.structures.nums.elements[
        stateAfterInsert.pointers.targetptr.targetIndex!
      ].value,
    ).toBe(7);
    expect(
      stateAfterInsert.structures.nums.elements[
        stateAfterInsert.pointers.idxptr.targetIndex!
      ].value,
    ).toBe(25);

    // Removing index 3 (element 7) detaches targetPtr cleanly while idxPtr stays at index 2
    engine.removeElement({ arrayId: "nums", index: 3 });
    const stateAfterRemove = engine.getCanvasState();
    expect(stateAfterRemove.pointers.targetptr.targetIndex).toBeNull();
    expect(stateAfterRemove.pointers.targetptr.targetElementId).toBeNull();
    expect(stateAfterRemove.pointers.targetptr.detachedReason).toBeTruthy();
    expect(stateAfterRemove.pointers.idxptr.targetIndex).toBe(2);
  });

  it("handles variables, comparisons, highlights, and clear_highlights", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", values: [10, 25, 7] });
    engine.createVariable({ name: "largest", value: 10 });

    const cmp = engine.compareElements({
      left: { kind: "array_element", arrayId: "nums", index: 1 },
      right: { kind: "variable", variableName: "largest" },
      operator: ">",
      label: "Check new maximum",
    });

    expect(cmp.comparison.relation).toBe(">");
    expect(cmp.comparison.result).toBe(true);

    engine.setVariable({ name: "largest", value: 25 });
    engine.highlightElements({
      arrayId: "nums",
      indices: [1],
      style: "found",
      replace: true,
    });

    let snap = engine.getCanvasState();
    expect(snap.variables.largest.value).toBe(25);
    expect(Object.values(snap.highlights)[0].style).toBe("found");

    engine.clearHighlights({ arrayId: "nums" });
    snap = engine.getCanvasState();
    expect(Object.keys(snap.highlights)).toHaveLength(0);
    expect(snap.comparisons).toHaveLength(0);
  });

  it("applies manual user canvas edits and projects to SemanticState", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    const { array } = engine.createArray({ id: "arr", values: [5, 10] });
    engine.createPointer({ name: "i", arrayId: "arr", index: 0 });
    engine.createVariable({ name: "sum", value: 15 });

    const syncRes = engine.applyUserCanvasSync({
      elementValueEdits: [
        {
          arrayId: "arr",
          elementId: array.elements[1].elementId,
          index: 1,
          value: "42",
        },
      ],
      variableValueEdits: [{ name: "sum", value: "47" }],
      userAnnotations: [
        { id: "note-1", type: "text", text: "Check edge case", x: 50, y: 20, width: 120, height: 24 },
      ],
      selection: {
        elementIds: ["el-rect-1"],
        dsaTargets: [
          {
            kind: "array_element",
            structureId: "arr",
            elementId: array.elements[1].elementId,
            index: 1,
          },
        ],
      },
    });

    expect(syncRes.semanticChanged).toBe(true);
    expect(syncRes.state.structures.arr.elements[1].value).toBe(42);
    expect(syncRes.state.variables.sum.value).toBe(47);
    expect(syncRes.state.userAnnotations).toHaveLength(1);
    expect(syncRes.state.selection.dsaTargets[0].index).toBe(1);

    const semantic = engine.projectToSemanticState();
    expect(semantic.entities.has("arr")).toBe(true);
    expect(semantic.entities.has(array.elements[1].elementId)).toBe(true);
    expect(semantic.relationships.size).toBeGreaterThanOrEqual(3);
  });

  it("throws structured DsaStateError on invalid inputs", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "arr", values: [1, 2] });

    expect(() =>
      engine.insertElement({ arrayId: "arr", index: 5, value: 9 }),
    ).toThrow(DsaStateError);

    expect(() =>
      engine.setVariable({ name: "missingVar", value: 1 }),
    ).toThrow(DsaStateError);

    expect(() => engine.getArray("unknown")).toThrow(DsaStateError);
  });

  it("supports contextual CRUD operations (rename/duplicate/remove array, updatePointer, rename/remove variable)", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", label: "nums", values: [10, 25, 7] });
    engine.createPointer({ id: "ptr-i", name: "i", arrayId: "nums", index: 1 });
    engine.createVariable({ name: "max", value: 25 });

    // Rename & duplicate array
    const renamed = engine.renameArray({ arrayId: "nums", label: "scores" });
    expect(renamed.array.label).toBe("scores");

    const duplicated = engine.duplicateArray({ arrayId: "nums", newId: "nums_copy" });
    expect(duplicated.array.id).toBe("nums_copy");
    expect(duplicated.array.elements.map((e) => e.value)).toEqual([10, 25, 7]);

    // Update pointer (rename, switch target array, index, binding mode)
    const updatedPtr = engine.updatePointer({
      pointerId: "ptr-i",
      name: "j",
      arrayId: "nums_copy",
      index: 2,
      bindingMode: "index",
    });
    expect(updatedPtr.pointer.name).toBe("j");
    expect(updatedPtr.pointer.targetStructureId).toBe("nums_copy");
    expect(updatedPtr.pointer.targetIndex).toBe(2);
    expect(updatedPtr.pointer.bindingMode).toBe("index");

    // Remove source array without removing pointer bound to copy
    engine.removeArray({ arrayId: "nums" });
    expect(engine.getSnapshot().structures.nums).toBeUndefined();
    expect(engine.getSnapshot().pointers["ptr-i"]).toBeDefined();

    // Rename and remove variable
    const renamedVar = engine.renameVariable({ oldName: "max", newName: "best" });
    expect(renamedVar.variable.name).toBe("best");
    expect(engine.getSnapshot().variables.max).toBeUndefined();
    expect(engine.getSnapshot().variables.best.value).toBe(25);

    engine.removeVariable({ name: "best" });
    expect(engine.getSnapshot().variables.best).toBeUndefined();
  });

  it("supports linked lists (singly/doubly insert, remove, update, reverse, pointer sync)", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    const { linkedList } = engine.createLinkedList({
      id: "ll",
      label: "list",
      values: [10, 20, 30],
      doubly: true,
    });
    expect(linkedList.nodes).toHaveLength(3);
    expect(linkedList.nodes[0].prevId).toBeNull();
    expect(linkedList.nodes[1].prevId).toBe(linkedList.nodes[0].nodeId);
    expect(linkedList.nodes[0].nextId).toBe(linkedList.nodes[1].nodeId);

    const midNodeId = linkedList.nodes[1].nodeId;
    engine.createPointer({ name: "curr", structureId: "ll", nodeId: midNodeId });

    const afterHead = engine.linkedListInsert({ listId: "ll", value: 5, position: "head" });
    expect(afterHead.linkedList.nodes.map((n) => n.value)).toEqual([5, 10, 20, 30]);
    expect(engine.getCanvasState().pointers.curr.targetIndex).toBe(2);

    const afterRev = engine.linkedListReverse({ listId: "ll" });
    expect(afterRev.linkedList.nodes.map((n) => n.value)).toEqual([30, 20, 10, 5]);
    expect(engine.getCanvasState().pointers.curr.targetIndex).toBe(1);
    expect(afterRev.linkedList.nodes[0].prevId).toBeNull();
    expect(afterRev.linkedList.nodes[3].nextId).toBeNull();

    engine.linkedListUpdateNode({ listId: "ll", nodeId: midNodeId, value: 99 });
    expect(engine.getLinkedList("ll").linkedList.nodes[1].value).toBe(99);

    const afterRem = engine.linkedListRemove({ listId: "ll", nodeId: midNodeId });
    expect(afterRem.linkedList.nodes.map((n) => n.value)).toEqual([30, 10, 5]);
    expect(engine.getCanvasState().pointers.curr.detachedReason).toBeTruthy();

    // Generic rename / duplicate / remove
    engine.renameStructure({ structureId: "ll", label: "mylist" });
    expect(engine.getLinkedList("ll").linkedList.label).toBe("mylist");
    const dup = engine.duplicateStructure({ structureId: "ll", newId: "ll_copy" });
    expect(dup.structure.kind).toBe("linked_list");
    engine.removeStructure({ structureId: "ll_copy" });
    expect(engine.getSnapshot().structures.ll_copy).toBeUndefined();
  });

  it("supports stacks and queues with overflow/underflow guards, peek highlights, and pointer sync", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createStack({ id: "st", values: [1, 2], capacity: 3 });
    expect(engine.stackPush({ stackId: "st", value: 3 }).stack.items).toHaveLength(3);
    expect(() => engine.stackPush({ stackId: "st", value: 4 })).toThrow(DsaStateError);

    const peekSt = engine.stackPeek({ stackId: "st" });
    expect(peekSt.top.value).toBe(3);
    expect(engine.getSnapshot().highlights[peekSt.top.elementId].style).toBe("current");

    const popRes = engine.stackPop({ stackId: "st" });
    expect(popRes.poppedItem.value).toBe(3);
    engine.stackPop({ stackId: "st" });
    engine.stackPop({ stackId: "st" });
    expect(() => engine.stackPop({ stackId: "st" })).toThrow(DsaStateError);

    engine.createQueue({ id: "q", values: ["a", "b"], capacity: 3 });
    engine.queueEnqueue({ queueId: "q", value: "c" });
    expect(() => engine.queueEnqueue({ queueId: "q", value: "d" })).toThrow(DsaStateError);

    engine.createPointer({ name: "target", structureId: "q", index: 1 });
    const peekQ = engine.queuePeek({ queueId: "q" });
    expect(peekQ.front.value).toBe("a");
    expect(peekQ.rear.value).toBe("c");

    const deq = engine.queueDequeue({ queueId: "q" });
    expect(deq.dequeuedItem.value).toBe("a");
    expect(engine.getSnapshot().pointers.target.targetIndex).toBe(0);
    engine.queueDequeue({ queueId: "q" });
    engine.queueDequeue({ queueId: "q" });
    expect(() => engine.queueDequeue({ queueId: "q" })).toThrow(DsaStateError);
  });

  it("supports BST insert, traversals, search with highlights, and 0/1/2-child deletion", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    const { tree } = engine.createTree({
      id: "bst",
      variant: "bst",
      values: [50, 30, 70, 20, 40, 60, 80],
    });
    expect(engine.getTree("bst").traversals.inorder).toEqual([20, 30, 40, 50, 60, 70, 80]);

    const searchRes = engine.treeSearch({ treeId: "bst", value: 40 });
    expect(searchRes.found).toBe(true);
    expect(searchRes.pathNodeIds).toHaveLength(3);
    expect(engine.getSnapshot().highlights[searchRes.nodeId!].style).toBe("found");

    // 2-child delete on root (50) -> replaced by inorder successor 60
    const rootId = tree.rootId!;
    engine.treeRemoveNode({ treeId: "bst", nodeId: rootId, mode: "bst" });
    const afterRootDel = engine.getTree("bst");
    expect(afterRootDel.tree.nodes[rootId].value).toBe(60);
    expect(afterRootDel.traversals.inorder).toEqual([20, 30, 40, 60, 70, 80]);

    // Compare tree node against variable
    engine.createVariable({ name: "threshold", value: 55 });
    const cmp = engine.compareElements({
      left: { kind: "structure_node", structureId: "bst", nodeId: rootId },
      right: { kind: "variable", variableName: "threshold" },
      operator: ">",
    });
    expect(cmp.comparison.result).toBe(true);

    const sem = engine.projectToSemanticState();
    expect(sem.entities.has("bst")).toBe(true);
    expect(sem.entities.has(rootId)).toBe(true);
  });

  it("supports directed/undirected weighted graphs, edge highlights, and cascading node removal", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createGraph({
      id: "g",
      directed: false,
      weighted: true,
      nodes: ["A", "B", "C"],
      edges: [
        { from: "A", to: "B", weight: 4 },
        { from: "B", to: "C", weight: 2 },
      ],
    });
    expect(engine.getGraph("g").adjacencyList.A).toHaveLength(1);
    expect(engine.getGraph("g").adjacencyList.B).toHaveLength(2);

    // Duplicate undirected edge rejected without overwrite
    expect(() =>
      engine.graphAddEdge({ graphId: "g", from: "B", to: "A", weight: 9 }),
    ).toThrow(DsaStateError);

    engine.graphAddNode({ graphId: "g", label: "D", value: 0 });
    engine.graphAddEdge({ graphId: "g", from: "C", to: "D", weight: 5 });
    engine.graphHighlightEdge({ graphId: "g", from: "A", to: "B", style: "found" });
    expect(engine.getGraph("g").graph.edges[0].highlight).toBe("found");

    engine.createPointer({ name: "v", structureId: "g", nodeId: "B" });
    const rem = engine.graphRemoveNode({ graphId: "g", nodeId: "B" });
    expect(rem.removedEdgeIds).toHaveLength(2);
    expect(engine.getSnapshot().pointers.v.detachedReason).toBeTruthy();

    engine.clearHighlights({ structureId: "g" });
    const sem = engine.projectToSemanticState();
    expect(sem.entities.has("g")).toBe(true);
    expect(sem.entities.has("D")).toBe(true);
  });
});
