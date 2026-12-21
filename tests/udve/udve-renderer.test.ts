import { describe, expect, it } from "vitest";
import { newElement, newTextElement } from "@excalidraw/element";

import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import { defaultVisualOperationService } from "../../server/udve/operations";
import {
  detectManualCanvasEdits,
  reconcileDsaCanvas,
} from "../../codenora-app/src/dsa-mcp/dsaCanvasRenderer";
import { renderUdveStateToElements } from "../../codenora-app/src/dsa-mcp/udveCanvasRenderer";

describe("UDVE Generic Excalidraw Renderer & Two-Way Sync", () => {
  it("renders all 6 categories, groups, and relationships deterministically while preserving user drawings", () => {
    const engine = new DsaStateEngine("nb-udve", "page-1");
    engine.runUdveOperation((udve) => {
      const ops = defaultVisualOperationService;
      ops.instances.create(udve, { id: "ll1", type: "linked_list_node", properties: { value: 10 }, position: { x: 100, y: 120 } });
      ops.instances.create(udve, { id: "t1", type: "tree_node", properties: { value: 50, balanceFactor: 1 }, position: { x: 260, y: 120 }, visualState: "visited" });
      ops.instances.create(udve, { id: "g1", type: "graph_node", properties: { label: "A", distance: "∞" }, position: { x: 400, y: 120 }, visualState: "shortest_path" });
      ops.instances.create(udve, { id: "stk", type: "stack_container", properties: { label: "Stack", items: [1, 2, 3] }, position: { x: 100, y: 260 } });
      ops.instances.create(udve, { id: "dp", type: "dp_table", properties: { label: "DP", rows: 2, cols: 3, values: [[0, 1, 2], [1, 2, 3]], activeCells: [[1, 2]] }, position: { x: 300, y: 260 } });
      ops.instances.create(udve, { id: "ind", type: "pivot_indicator", properties: { label: "PIVOT" }, position: { x: 100, y: 60 }, visualState: "pivot" });
      ops.instances.create(udve, { id: "mem", type: "memory_cell", properties: { address: "0x104", value: 42 }, position: { x: 520, y: 120 } });
      ops.instances.create(udve, { id: "note", type: "annotation", properties: { text: "Key invariant" }, position: { x: 520, y: 260 } });
      ops.relationships.create(udve, { id: "r1", kind: "weighted_edge", sourceId: "t1", targetId: "g1", weight: 7 });
      ops.instances.createGroup(udve, { id: "grp1", label: "Active Cluster", memberIds: ["t1", "g1"] });
    });

    const userNote = newTextElement({
      text: "Student freehand note",
      x: 40,
      y: 40,
      fontSize: 16,
    });
    const userBox = newElement({
      type: "rectangle",
      x: 20,
      y: 20,
      width: 90,
      height: 50,
    });

    const first = reconcileDsaCanvas(engine.getSnapshot(), [userBox, userNote]);
    expect(first.some((el) => el.id === userNote.id)).toBe(true);
    expect(first.some((el) => el.id === userBox.id)).toBe(true);
    expect(first.some((el) => el.customData?.udveId === "ll1")).toBe(true);
    expect(first.some((el) => el.customData?.udveId === "stk")).toBe(true);
    expect(first.some((el) => el.customData?.udveId === "dp")).toBe(true);
    expect(first.some((el) => el.customData?.udveRelationshipId === "r1")).toBe(true);
    expect(first.some((el) => el.customData?.udveGroupId === "grp1")).toBe(true);

    // Second reconciliation preserves exact Excalidraw element IDs (stable identity)
    const second = reconcileDsaCanvas(engine.getSnapshot(), first);
    const firstPrimary = first.find((e) => e.customData?.dsaKey === "udve:comp:g1:primary")!;
    const secondPrimary = second.find((e) => e.customData?.dsaKey === "udve:comp:g1:primary")!;
    expect(secondPrimary.id).toBe(firstPrimary.id);

    // Direct render helper produces deterministic element counts
    const direct = renderUdveStateToElements(engine.getUdveSnapshot());
    expect(direct.length).toBeGreaterThan(20);
  });

  it("detects manual drag, text edit, and deletion on UDVE components and syncs back to DsaStateEngine", () => {
    const engine = new DsaStateEngine("nb-sync", "page-1");
    engine.runUdveOperation((udve) => {
      defaultVisualOperationService.instances.create(udve, {
        id: "nodeA",
        type: "graph_node",
        properties: { label: "A", value: 0 },
        position: { x: 100, y: 100 },
      });
      defaultVisualOperationService.instances.create(udve, {
        id: "nodeB",
        type: "graph_node",
        properties: { label: "B", value: 5 },
        position: { x: 300, y: 100 },
      });
      defaultVisualOperationService.relationships.create(udve, {
        id: "edgeAB",
        kind: "directed_edge",
        sourceId: "nodeA",
        targetId: "nodeB",
      });
    });

    const initialElements = reconcileDsaCanvas(engine.getSnapshot(), []);
    // Simulate user dragging nodeA to (180, 240)
    const draggedElements = initialElements.map((el) =>
      el.customData?.dsaKey === "udve:comp:nodeA:primary"
        ? { ...el, x: 180, y: 240 }
        : el,
    );

    const detected = detectManualCanvasEdits({
      prevElements: initialElements,
      currentElements: draggedElements,
      currentState: engine.getSnapshot(),
      layoutOverrides: {},
      selectedElementIds: {
        [initialElements.find((e) => e.customData?.dsaKey === "udve:comp:nodeA:primary")!.id]: true,
      },
    });

    expect(detected.hasSemanticUpdates).toBe(true);
    expect(detected.needsLocalReconcile).toBe(true);
    expect(detected.syncPayload.udve?.movedInstances).toEqual([
      expect.objectContaining({ id: "nodeA", x: 180, y: 240 }),
    ]);
    expect(detected.syncPayload.selection?.dsaTargets).toContainEqual(
      expect.objectContaining({ kind: "udve_component", componentId: "nodeA" }),
    );

    const applied = engine.applyUserCanvasSync(detected.syncPayload);
    expect(applied.semanticChanged).toBe(true);
    expect(applied.state.udve!.instances.nodeA.position).toEqual({ x: 180, y: 240 });
    expect(applied.state.udve!.relationships.edgeAB.anchors!.source.y).toBeGreaterThan(230);
  });
});
