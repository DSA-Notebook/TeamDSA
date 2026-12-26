import { describe, expect, it } from "vitest";
import { newElement, newElementWith, newTextElement } from "@excalidraw/element";
import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import {
  ARRAY_START_X,
  ARRAY_START_Y,
  detectManualCanvasEdits,
  reconcileDsaCanvas,
  renderDsaStateToElements,
  type DsaLayoutOverrides,
} from "../../codenora-app/src/dsa-mcp/dsaCanvasRenderer";

describe("DSA Canvas Renderer & Bidirectional Sync", () => {
  it("leaves separate lanes for the lower pointer and sliding window label", () => {
    const engine = new DsaStateEngine("window", "p");
    engine.loadPattern({ pattern: "sliding_window" });
    engine.movePointer({ pointerId: "r", index: 0, placement: "below" });
    const elements = renderDsaStateToElements(engine.getSnapshot());
    const badge = elements.find(el => el.customData?.dsaKey === "pointer:r:badge_rect")!;
    const windowLabel = elements.find(el => el.customData?.dsaKey === "window:win:pill")!;
    expect(windowLabel.y).toBeGreaterThan(badge.y + badge.height);
  });

  it("places new structures clear of an assembled list", () => {
    const engine = new DsaStateEngine("mixed", "one");
    engine.createArray({ id: "nums", values: [1, 2, 3] });
    engine.assembleStructure({ template: "singly_linked_list", values: [1, 2, 3] });
    engine.createStack({ id: "stack", values: [1, 2, 3] });
    const scene = renderDsaStateToElements(engine.getSnapshot());
    const nodes = scene.filter(e => e.customData?.dsaKind === "canvas_node");
    const stack = scene.filter(e => e.customData?.dsaStructureId === "stack");
    expect(nodes.length).toBeGreaterThan(0);
    expect(stack.length).toBeGreaterThan(0);
    expect(Math.min(...stack.map(e => e.y))).toBeGreaterThan(
      Math.max(...nodes.map(e => e.y + e.height)) + 60,
    );
  });

  it("renders arrays, stacked pointers, variables, and comparisons while preserving user annotations", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", label: "nums", values: [10, 25, 7] });
    engine.createPointer({ name: "low", arrayId: "nums", index: 0 });
    engine.createPointer({ name: "mid", arrayId: "nums", index: 0 });
    engine.createVariable({ name: "largest", value: 10 });
    engine.compareElements({
      left: { kind: "array_element", arrayId: "nums", index: 1 },
      right: { kind: "variable", variableName: "largest" },
      operator: ">",
    });

    const userNote = newTextElement({
      text: "My handwritten note",
      x: 40,
      y: 20,
    });
    const userBox = newElement({
      type: "rectangle",
      x: 500,
      y: 50,
      width: 120,
      height: 80,
    });

    const state = engine.getCanvasState();
    const rendered = renderDsaStateToElements(state);
    expect(rendered.length).toBeGreaterThan(10);

    // Multiple pointers on same index should have distinct X anchors
    const ptrArrows = rendered.filter(
      (e) =>
        e.customData?.dsaKind === "pointer" &&
        e.customData?.dsaSubRole === "arrow",
    );
    expect(ptrArrows).toHaveLength(2);
    expect(ptrArrows[0].x).not.toBe(ptrArrows[1].x);

    // Reconcile onto a canvas containing user elements
    const reconciled = reconcileDsaCanvas(state, [userNote, userBox]);
    expect(reconciled.some((e) => e.id === userNote.id)).toBe(true);
    expect(reconciled.some((e) => e.id === userBox.id)).toBe(true);
    expect(reconciled.some((e) => e.customData?.isDsaMcp)).toBe(true);
  });

  it("re-anchors bound pointers when user drags an array and detects manual cell edits", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", values: [10, 20, 30] });
    engine.createPointer({ name: "i", arrayId: "nums", index: 1 });

    const layoutOverrides: DsaLayoutOverrides = {};
    const state = engine.getCanvasState();
    const initial = reconcileDsaCanvas(state, [], layoutOverrides);

    const ptrArrowBefore = initial.find(
      (e) =>
        e.customData?.dsaKind === "pointer" &&
        e.customData?.dsaSubRole === "arrow",
    )!;

    // Simulate dragging all array elements by (+100, +80) and editing cell 1 text from "20" to "99"
    const draggedAndEdited = initial.map((el) => {
      if (el.customData?.dsaKind === "array_cell") {
        if (el.customData.dsaSubRole === "value" && el.customData.dsaIndex === 1) {
          return newElementWith(el, {
            x: el.x + 100,
            y: el.y + 80,
            text: "99",
            originalText: "99",
          } as any);
        }
        return newElementWith(el, {
          x: el.x + 100,
          y: el.y + 80,
        });
      }
      return el;
    });

    const userNote = newTextElement({
      text: "Check index 1",
      x: 10,
      y: 10,
    });
    const withNote = [...draggedAndEdited, userNote];

    const firstCellRect = withNote.find(
      (e) =>
        e.customData?.dsaKind === "array_cell" &&
        e.customData?.dsaSubRole === "rect",
    )!;
    const detected = detectManualCanvasEdits({
      prevElements: initial,
      currentElements: withNote,
      selectedElementIds: { [firstCellRect.id]: true },
      currentState: state,
      layoutOverrides,
    });

    expect(detected.needsLocalReconcile).toBe(true);
    expect(detected.hasSemanticUpdates).toBe(true);
    expect(layoutOverrides.nums).toEqual({
      originX: ARRAY_START_X + 100,
      originY: ARRAY_START_Y + 80,
    });
    expect(detected.syncPayload.elementValueEdits).toHaveLength(1);
    expect(detected.syncPayload.elementValueEdits![0].value).toBe("99");
    expect(detected.syncPayload.userAnnotations).toHaveLength(1);
    expect(detected.syncPayload.selection?.dsaTargets[0].kind).toBe("array_element");

    // Reconciling after drag moves pointer arrow along with the array
    const afterReconcile = reconcileDsaCanvas(state, withNote, layoutOverrides);
    const ptrArrowAfter = afterReconcile.find(
      (e) =>
        e.customData?.dsaKind === "pointer" &&
        e.customData?.dsaSubRole === "arrow",
    )!;
    expect(ptrArrowAfter.x - ptrArrowBefore.x).toBe(100);
    expect(ptrArrowAfter.y - ptrArrowBefore.y).toBe(80);
  });

  it("avoids overlap between pointer at index 0 and title, sizes comparison badges to fit text, and avoids user annotations for detached badges", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", label: "nums", values: [10, 25, 7] });
    engine.createPointer({ name: "i", arrayId: "nums", index: 0 });
    engine.createVariable({ name: "largest", value: 10 });
    engine.compareElements({
      left: { kind: "array_element", arrayId: "nums", index: 1 },
      right: { kind: "variable", variableName: "largest" },
      operator: ">",
      label: "Check nums[1] > largest",
    });

    const rendered = renderDsaStateToElements(engine.getCanvasState());
    const titleEl = rendered.find((e) => e.customData?.dsaKind === "array_title")!;
    const ptrBadge = rendered.find(
      (e) =>
        e.customData?.dsaKind === "pointer" &&
        e.customData?.dsaSubRole === "badge_rect",
    )!;
    expect(titleEl.y + 22).toBeLessThan(ptrBadge.y);

    const cmpRect = rendered.find(
      (e) =>
        e.customData?.dsaKind === "comparison" &&
        e.customData?.dsaSubRole === "rect",
    )!;
    const cmpLabel = rendered.find(
      (e) =>
        e.customData?.dsaKind === "comparison" &&
        e.customData?.dsaSubRole === "label",
    )!;
    expect(cmpRect.width).toBeGreaterThanOrEqual(cmpLabel.width);
    expect(cmpLabel.x).toBeGreaterThanOrEqual(cmpRect.x);

    // Now remove element 0 so pointer 'i' detaches, with a user note right beside the array
    engine.removeElement({ arrayId: "nums", index: 0 });
    const blockingNote = newTextElement({
      text: "User note: check max",
      x: ARRAY_START_X + 200,
      y: ARRAY_START_Y,
    });
    const reconciled = reconcileDsaCanvas(engine.getCanvasState(), [blockingNote]);
    const detachedRect = reconciled.find(
      (e) =>
        e.customData?.dsaKind === "pointer" &&
        e.customData?.dsaSubRole === "detached_rect",
    )!;
    const overlapsHorizontally =
      detachedRect.x < blockingNote.x + Math.max(blockingNote.width, 160) &&
      detachedRect.x + detachedRect.width > blockingNote.x;
    const overlapsVertically =
      detachedRect.y < blockingNote.y + Math.max(blockingNote.height, 24) &&
      detachedRect.y + detachedRect.height > blockingNote.y;
    expect(overlapsHorizontally && overlapsVertically).toBe(false);
  });

  it("renders linked lists, stacks, queues, BSTs, and graphs including empty states and pointers on tree/graph nodes", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createLinkedList({ id: "ll", label: "list", values: [10, 20], doubly: true });
    engine.createStack({ id: "st", label: "stack", values: [1, 2] });
    engine.createQueue({ id: "q", label: "queue", values: [5] }); // single item -> FRONT / REAR merged
    const { tree } = engine.createTree({
      id: "bst",
      label: "bst",
      variant: "bst",
      values: [50, 30, 70, 20, 40],
    });
    engine.createPointer({ name: "root", structureId: "bst", nodeId: tree.rootId! });
    engine.createGraph({
      id: "g",
      label: "graph",
      directed: true,
      weighted: true,
      nodes: ["A", "B", "C"],
      edges: [
        { from: "A", to: "B", weight: 3 },
        { from: "B", to: "A", weight: 5 }, // bidirectional offset
        { from: "C", to: "C", weight: 1 }, // self-loop
      ],
    });
    engine.createPointer({ name: "cur", structureId: "g", nodeId: "A" });

    const els = renderDsaStateToElements(engine.getCanvasState());

    expect(els.some((e) => e.customData?.dsaKind === "linked_list_node")).toBe(true);
    expect(els.some((e) => e.customData?.dsaKind === "stack_item")).toBe(true);
    expect(els.some((e) => e.customData?.dsaKind === "queue_item")).toBe(true);
    expect(
      els.some(
        (e) =>
          e.type === "text" &&
          (e as any).text === "FRONT / REAR",
      ),
    ).toBe(true);
    expect(els.some((e) => e.customData?.dsaKind === "tree_node")).toBe(true);
    expect(els.some((e) => e.customData?.dsaKind === "graph_node")).toBe(true);
    expect(els.some((e) => e.customData?.dsaKind === "graph_edge")).toBe(true);

    // Tree and graph node pointers must render bound (arrow present, not detached)
    const rootPtrArrow = els.find(
      (e) =>
        e.customData?.dsaKind === "pointer" &&
        e.customData?.dsaPointerName === "root" &&
        e.customData?.dsaSubRole === "arrow",
    );
    const curPtrArrow = els.find(
      (e) =>
        e.customData?.dsaKind === "pointer" &&
        e.customData?.dsaPointerName === "cur" &&
        e.customData?.dsaSubRole === "arrow",
    );
    expect(rootPtrArrow).toBeDefined();
    expect(curPtrArrow).toBeDefined();

    // Verify tree nodes have distinct non-overlapping centers
    const treeCircles = els.filter(
      (e) => e.customData?.dsaKind === "tree_node" && e.customData?.dsaSubRole === "rect",
    );
    for (let i = 0; i < treeCircles.length; i++) {
      for (let j = i + 1; j < treeCircles.length; j++) {
        const a = treeCircles[i];
        const b = treeCircles[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        expect(dist).toBeGreaterThanOrEqual(56);
      }
    }

    // Empty states render cleanly
    const emptyEngine = new DsaStateEngine("nb-empty", "page-1");
    emptyEngine.createLinkedList({ id: "ll0", values: [] });
    emptyEngine.createStack({ id: "st0", values: [] });
    emptyEngine.createQueue({ id: "q0", values: [] });
    emptyEngine.createTree({ id: "t0", values: [] });
    emptyEngine.createGraph({ id: "g0", nodes: [], edges: [] });
    const emptyEls = renderDsaStateToElements(emptyEngine.getCanvasState());
    expect(emptyEls.some((e) => e.type === "text" && (e as any).text === "(empty)")).toBe(true);
    expect(emptyEls.some((e) => e.type === "text" && (e as any).text === "(empty tree)")).toBe(true);
    expect(emptyEls.some((e) => e.type === "text" && (e as any).text === "(empty graph)")).toBe(true);
  });

  it("detects inline edits, dragging, deletion, and selection targets for non-array structures", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createLinkedList({ id: "ll", values: [10, 20] });
    engine.createGraph({
      id: "g",
      nodes: ["A", "B"],
      edges: [{ from: "A", to: "B", weight: 2 }],
    });

    const layoutOverrides: DsaLayoutOverrides = {};
    const state = engine.getCanvasState();
    const initial = reconcileDsaCanvas(state, [], layoutOverrides);

    const llNodeVal = initial.find(
      (e) =>
        e.type === "text" &&
        e.customData?.dsaKind === "linked_list_node" &&
        e.customData?.dsaSubRole === "value" &&
        e.customData?.dsaIndex === 0,
    )!;
    const llAnchor = initial.find(
      (e) =>
        e.customData?.dsaKind === "linked_list_node" &&
        e.customData?.dsaIsAnchor === true,
    )!;
    const graphEdge = initial.find(
      (e) => e.customData?.dsaKind === "graph_edge" && e.customData?.dsaSubRole === "arrow",
    )!;

    const modified = initial.map((el) => {
      if (el.id === llNodeVal.id) {
        return newElementWith(el, { text: "99", originalText: "99" } as any);
      }
      if (el.id === llAnchor.id) {
        return newElementWith(el, { x: el.x + 50, y: el.y + 40 });
      }
      return el;
    });

    const detected = detectManualCanvasEdits({
      prevElements: initial,
      currentElements: modified,
      selectedElementIds: { [graphEdge.id]: true },
      currentState: state,
      layoutOverrides,
    });
    expect(detected.needsLocalReconcile).toBe(true);
    expect(layoutOverrides.ll).toBeDefined();
    expect(detected.syncPayload.elementValueEdits?.[0].value).toBe("99");
    expect(detected.syncPayload.selection?.dsaTargets[0].kind).toBe("graph_edge");
  });

  it("renders free-form nodes, structural links, edges, trie, DP table, reactive formula cards, and detects per-node drags/edits", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    const n1 = engine.createNode({ nodeId: "n1", kind: "list_node", value: 10, x: 100, y: 120 }).node;
    const n2 = engine.createNode({ nodeId: "n2", kind: "doubly_list_node", value: 20, x: 260, y: 120 }).node;
    engine.connectNodes({ fromNodeId: n1.nodeId, toNodeId: n2.nodeId, field: "next" });
    engine.connectNodes({ fromNodeId: n2.nodeId, toNodeId: n1.nodeId, field: "prev" });
    engine.createNode({ nodeId: "nl", kind: "null_node", value: null, x: 430, y: 130 });
    engine.createPointer({ name: "head", nodeId: n1.nodeId });
    engine.createVariable({ name: "doubleHead", expression: "head.value * 2" });
    engine.createTrie({ id: "tr", words: ["cat", "car"] });
    engine.createDpTable({ id: "dp", rows: 2, cols: 3, initialValue: 0 });

    const state = engine.getCanvasState();
    const initial = renderDsaStateToElements(state);
    expect(initial.some((e) => e.customData?.dsaKind === "canvas_node")).toBe(true);
    expect(initial.some((e) => e.customData?.dsaKind === "canvas_edge")).toBe(true);
    expect(initial.some((e) => e.customData?.dsaKind === "trie_node")).toBe(true);
    expect(initial.some((e) => e.customData?.dsaKind === "dp_cell")).toBe(true);
    expect(
      initial.some(
        (e) => e.type === "text" && (e as any).text === "doubleHead = head.value * 2",
      ),
    ).toBe(true);

    // Drag free-form node n1 and edit its value inline
    const n1Shape = initial.find(
      (e) =>
        e.customData?.dsaKind === "canvas_node" &&
        e.customData?.dsaNodeId === "n1" &&
        e.customData?.dsaSubRole === "rect",
    )!;
    const n1Val = initial.find(
      (e) =>
        e.customData?.dsaKind === "canvas_node" &&
        e.customData?.dsaNodeId === "n1" &&
        e.customData?.dsaSubRole === "value",
    )!;
    const moved = initial.map((el) => {
      if (el.id === n1Shape.id) return newElementWith(el, { x: el.x + 60, y: el.y + 30 });
      if (el.id === n1Val.id) return newElementWith(el, { text: "99", originalText: "99" } as any);
      return el;
    });
    const detected = detectManualCanvasEdits({
      prevElements: initial,
      currentElements: moved,
      selectedElementIds: { [n1Shape.id]: true },
      currentState: state,
      layoutOverrides: {},
    });
    expect(detected.syncPayload.nodePositionEdits?.[0]).toEqual({
      nodeId: "n1",
      x: 160,
      y: 150,
    });
    expect(detected.syncPayload.nodeValueEdits?.[0]).toEqual({
      nodeId: "n1",
      value: "99",
    });
    expect(detected.syncPayload.selection?.dsaTargets[0].kind).toBe("canvas_node");
  });
});
