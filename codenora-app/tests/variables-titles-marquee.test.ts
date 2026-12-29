import { describe, expect, it } from "vitest";
import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import { createMcpNotebookBlock } from "../../server/dsa/notebookBlockModel";
import {
  detectManualCanvasEdits,
  reconcileDsaCanvas,
  stripStructureTitleSuffix,
  variableLayoutKey,
  type DsaLayoutOverrides,
} from "../src/dsa-mcp/dsaCanvasRenderer";
import { findBlocksInMarquee } from "../src/notebook/useNotebookCanvasState";
import {
  isLikelyFormulaExpression,
  stripLeadingEquals,
} from "../src/dsa-mcp/DsaComponentPalette";
import { buildVariableFormulaPresets } from "../src/dsa-mcp/variableFormulaPresets";

describe("Movable variable blocks (per-variable layoutOverrides)", () => {
  it("persists independent positions for 1st, 2nd, and 3rd variables without snapping back", () => {
    const engine = new DsaStateEngine("nb1", "page1");
    engine.createArray({ id: "nums", label: "nums", values: [10, 25, 7] });
    engine.createVariable({ name: "first", value: 1 });
    engine.createVariable({ name: "second", value: 2 });
    engine.createVariable({ name: "third", value: 3 });

    const state = engine.getSnapshot();
    const layoutOverrides: DsaLayoutOverrides = {};

    const initialElements = reconcileDsaCanvas(state, [], layoutOverrides);

    // Move the 2nd variable card ("second") and 3rd variable card ("third")
    const movedElements = initialElements.map((el) => {
      if (
        el.customData?.dsaKind === "variable" &&
        el.customData?.dsaVariableName === "second"
      ) {
        return { ...el, x: el.x + 220, y: el.y + 140 };
      }
      if (
        el.customData?.dsaKind === "variable" &&
        el.customData?.dsaVariableName === "third"
      ) {
        return { ...el, x: el.x + 410, y: el.y + 90 };
      }
      return el;
    });

    const detection = detectManualCanvasEdits({
      prevElements: initialElements,
      currentElements: movedElements,
      currentState: state,
      layoutOverrides,
    });

    expect(detection.needsLocalReconcile).toBe(true);
    expect(layoutOverrides[variableLayoutKey("second")]).toBeDefined();
    expect(layoutOverrides[variableLayoutKey("third")]).toBeDefined();
    expect(layoutOverrides[variableLayoutKey("first")]).toBeUndefined();

    const expectedSecond = layoutOverrides[variableLayoutKey("second")];
    const expectedThird = layoutOverrides[variableLayoutKey("third")];

    const reconciled = reconcileDsaCanvas(state, movedElements, layoutOverrides);
    const secondRect = reconciled.find(
      (el) =>
        el.customData?.dsaKind === "variable" &&
        el.customData?.dsaSubRole === "rect" &&
        el.customData?.dsaVariableName === "second",
    )!;
    const thirdRect = reconciled.find(
      (el) =>
        el.customData?.dsaKind === "variable" &&
        el.customData?.dsaSubRole === "rect" &&
        el.customData?.dsaVariableName === "third",
    )!;

    expect(Math.round(secondRect.x)).toBe(expectedSecond.originX);
    expect(Math.round(secondRect.y)).toBe(expectedSecond.originY);
    expect(Math.round(thirdRect.x)).toBe(expectedThird.originX);
    expect(Math.round(thirdRect.y)).toBe(expectedThird.originY);
  });

  it("detects in-place Excalidraw element mutations (prev === el) and keeps unpinned siblings stable", () => {
    const engine = new DsaStateEngine("nb1", "page1");
    engine.createArray({ id: "nums", label: "nums", values: [10, 25, 7] });
    engine.createVariable({ name: "largest", value: 10 });
    engine.createVariable({ name: "temp", value: 10 });

    const state = engine.getSnapshot();
    const layoutOverrides: DsaLayoutOverrides = {};
    const els = reconcileDsaCanvas(state, [], layoutOverrides);

    const largestRect = els.find(
      (e) =>
        e.customData?.dsaKind === "variable" &&
        e.customData?.dsaSubRole === "rect" &&
        e.customData?.dsaVariableName === "largest",
    )!;
    const tempRect = els.find(
      (e) =>
        e.customData?.dsaKind === "variable" &&
        e.customData?.dsaSubRole === "rect" &&
        e.customData?.dsaVariableName === "temp",
    )!;
    const tempOrigX = Math.round(tempRect.x);
    const tempOrigY = Math.round(tempRect.y);
    const largestTargetX = Math.round(largestRect.x - 100);
    const largestTargetY = Math.round(largestRect.y + 80);

    // Simulate Excalidraw mutateElement (mutates x/y in place so prev === current)
    (largestRect as { x: number; y: number }).x = largestTargetX;
    (largestRect as { x: number; y: number }).y = largestTargetY;

    const det1 = detectManualCanvasEdits({
      prevElements: els,
      currentElements: els,
      currentState: state,
      layoutOverrides,
    });
    expect(det1.needsLocalReconcile).toBe(true);
    expect(layoutOverrides[variableLayoutKey("largest")]).toEqual({
      originX: largestTargetX,
      originY: largestTargetY,
    });

    const after1 = reconcileDsaCanvas(state, els, layoutOverrides);
    const tempAfter1 = after1.find(
      (e) =>
        e.customData?.dsaKind === "variable" &&
        e.customData?.dsaSubRole === "rect" &&
        e.customData?.dsaVariableName === "temp",
    )!;
    // Unpinned sibling `temp` must stay in its original slot
    expect(Math.round(tempAfter1.x)).toBe(tempOrigX);
    expect(Math.round(tempAfter1.y)).toBe(tempOrigY);

    // Now mutate `temp` in place and reconcile again; `largest` must NOT snap back
    const tempTargetX = tempOrigX + 120;
    const tempTargetY = tempOrigY + 95;
    (tempAfter1 as { x: number; y: number }).x = tempTargetX;
    (tempAfter1 as { x: number; y: number }).y = tempTargetY;

    const det2 = detectManualCanvasEdits({
      prevElements: after1,
      currentElements: after1,
      currentState: state,
      layoutOverrides,
    });
    expect(det2.needsLocalReconcile).toBe(true);

    const after2 = reconcileDsaCanvas(state, after1, layoutOverrides);
    const largestAfter2 = after2.find(
      (e) =>
        e.customData?.dsaKind === "variable" &&
        e.customData?.dsaSubRole === "rect" &&
        e.customData?.dsaVariableName === "largest",
    )!;
    const tempAfter2 = after2.find(
      (e) =>
        e.customData?.dsaKind === "variable" &&
        e.customData?.dsaSubRole === "rect" &&
        e.customData?.dsaVariableName === "temp",
    )!;
    expect(Math.round(largestAfter2.x)).toBe(largestTargetX);
    expect(Math.round(largestAfter2.y)).toBe(largestTargetY);
    expect(Math.round(tempAfter2.x)).toBe(tempTargetX);
    expect(Math.round(tempAfter2.y)).toBe(tempTargetY);
  });

  it("cleans up per-variable layoutOverride when a variable is deleted on canvas", () => {
    const engine = new DsaStateEngine("nb1", "page1");
    engine.createVariable({ name: "temp", value: 99 });
    const state = engine.getSnapshot();
    const layoutOverrides: DsaLayoutOverrides = {
      [variableLayoutKey("temp")]: { originX: 500, originY: 300 },
    };

    const prevElements = reconcileDsaCanvas(state, [], layoutOverrides);
    const afterDelete = prevElements.filter(
      (el) => el.customData?.dsaVariableName !== "temp",
    );

    const detection = detectManualCanvasEdits({
      prevElements,
      currentElements: afterDelete,
      currentState: state,
      layoutOverrides,
    });

    expect(detection.syncPayload.deletedVariableNames).toEqual(["temp"]);
    expect(layoutOverrides[variableLayoutKey("temp")]).toBeUndefined();
  });
});

describe("Inline structure title renaming", () => {
  it("strips auto-rendered metadata suffixes from structure titles", () => {
    expect(stripStructureTitleSuffix("prices  [5]")).toBe("prices");
    expect(stripStructureTitleSuffix("myList  (Singly linked, 4)")).toBe("myList");
    expect(stripStructureTitleSuffix("stk  (Stack, 3)")).toBe("stk");
    expect(stripStructureTitleSuffix("q  (Queue 2/5)")).toBe("q");
    expect(stripStructureTitleSuffix("freq  (Map, 2)")).toBe("freq");
    expect(stripStructureTitleSuffix("visited  (Set, 3)")).toBe("visited");
    expect(stripStructureTitleSuffix("calls  (depth 2)")).toBe("calls");
    expect(stripStructureTitleSuffix("plainName")).toBe("plainName");
  });

  it("detects title text edits across structures and updates labels in DsaStateEngine", () => {
    const engine = new DsaStateEngine("nb1", "page1");
    engine.createArray({ id: "arr_1", label: "nums", values: [1, 2, 3] });
    engine.createHashMap({ id: "hm_1", label: "freq", variant: "map", entries: [{ key: "a", value: 1 }] });

    const state = engine.getSnapshot();
    const layoutOverrides: DsaLayoutOverrides = {};
    const prevElements = reconcileDsaCanvas(state, [], layoutOverrides);

    const editedElements = prevElements.map((el) => {
      if (el.customData?.dsaSubRole === "title" && el.customData?.dsaStructureId === "arr_1") {
        return { ...el, text: "prices  [3]" };
      }
      if (el.customData?.dsaSubRole === "title" && el.customData?.dsaStructureId === "hm_1") {
        return { ...el, text: "counts  (Map, 1)" };
      }
      return el;
    });

    const detection = detectManualCanvasEdits({
      prevElements,
      currentElements: editedElements,
      currentState: state,
      layoutOverrides,
    });

    expect(detection.hasSemanticUpdates).toBe(true);
    expect(detection.syncPayload.structureLabelEdits).toEqual([
      { structureId: "arr_1", label: "prices" },
      { structureId: "hm_1", label: "counts" },
    ]);

    const res = engine.applyUserCanvasSync(detection.syncPayload);
    expect(res.semanticChanged).toBe(true);
    expect(res.state.structures.arr_1.label).toBe("prices");
    expect(res.state.structures.hm_1.label).toBe("counts");
  });
});

describe("Reactive variable formula assignment", () => {
  it("supports leading '=', Math.*, and common aliases in set_variable / create_variable", () => {
    const engine = new DsaStateEngine("nb1", "page1");
    engine.createArray({ id: "nums", label: "nums", values: [10, 20, 30, 40] });
    engine.createVariable({ name: "a", expression: "= sum(nums)" });
    engine.createVariable({ name: "b", expression: "Math.max(nums)" });
    engine.createVariable({ name: "c", expression: "length(nums)" });
    engine.createVariable({ name: "d", expression: "average(nums)" });
    engine.createVariable({ name: "e", expression: "SUM(nums)" });

    const snap = engine.getSnapshot();
    expect(snap.variables.a.value).toBe(100);
    expect(snap.variables.a.expression).toBe("sum(nums)");
    expect(snap.variables.b.value).toBe(40);
    expect(snap.variables.c.value).toBe(4);
    expect(snap.variables.d.value).toBe(25);
    expect(snap.variables.e.value).toBe(100);
    expect(snap.variables.a.evaluationError).toBeUndefined();
    expect(snap.variables.b.evaluationError).toBeUndefined();
  });

  it("treats canvas variableValueEdits containing formulas or leading '=' as reactive expressions", () => {
    const engine = new DsaStateEngine("nb1", "page1");
    engine.createArray({ id: "nums", label: "nums", values: [5, 15, 25] });
    engine.createVariable({ name: "largest", value: 10 });

    const res1 = engine.applyUserCanvasSync({
      variableValueEdits: [{ name: "largest", value: "max(nums)" }],
    });
    expect(res1.state.variables.largest.expression).toBe("max(nums)");
    expect(res1.state.variables.largest.value).toBe(25);

    const res2 = engine.applyUserCanvasSync({
      variableValueEdits: [{ name: "largest", value: "= sum(nums)" }],
    });
    expect(res2.state.variables.largest.expression).toBe("sum(nums)");
    expect(res2.state.variables.largest.value).toBe(45);

    // Reverting to a literal clears the expression
    const res3 = engine.applyUserCanvasSync({
      variableValueEdits: [{ name: "largest", value: "7" }],
    });
    expect(res3.state.variables.largest.expression).toBeUndefined();
    expect(res3.state.variables.largest.value).toBe(7);
  });

  it("detects '='-prefixed formulas and builds contextual presets", () => {
    expect(isLikelyFormulaExpression("= sum(nums)")).toBe(true);
    expect(stripLeadingEquals("= sum(nums)")).toBe("sum(nums)");
    expect(stripLeadingEquals("== 5")).toBe("== 5");

    const engine = new DsaStateEngine("nb1", "page1");
    engine.createArray({ id: "nums", label: "prices", values: [1, 2, 3] });
    engine.createPointer({ name: "i", structureId: "nums", index: 0 });
    engine.createPointer({ name: "j", structureId: "nums", index: 2 });

    const presets = buildVariableFormulaPresets(engine.getSnapshot());
    const exprs = presets.map((p) => p.expression);
    expect(exprs).toContain("sum(prices)");
    expect(exprs).toContain("max(prices)");
    expect(exprs).toContain("prices[i]");
    expect(exprs).toContain("sum(prices, i, j)");
    expect(exprs).toContain("j - i + 1");
  });
});

describe("Marquee selection of notebook blocks", () => {
  it("selects visible non-section blocks intersecting a marquee box (including negative width/height)", () => {
    const section = createMcpNotebookBlock([], {
      kind: "section",
      title: "Group",
      x: 50,
      y: 50,
      width: 500,
      height: 400,
    });
    const sticky = createMcpNotebookBlock([section], {
      kind: "sticky",
      content: "Mistake note",
      x: 100,
      y: 100,
      width: 200,
      height: 120,
    });
    const code = createMcpNotebookBlock([section, sticky], {
      kind: "code",
      content: "return 0;",
      x: 340,
      y: 140,
      width: 260,
      height: 180,
    });
    const hiddenBlock = createMcpNotebookBlock([section, sticky, code], {
      kind: "richtext",
      content: "Inside collapsed section",
      x: 120,
      y: 120,
      width: 200,
      height: 100,
    });
    const farAway = createMcpNotebookBlock([section, sticky, code, hiddenBlock], {
      kind: "sticky",
      content: "Outside",
      x: 1000,
      y: 1000,
      width: 200,
      height: 120,
    });

    const blocks = [section, sticky, code, hiddenBlock, farAway];
    const hiddenIds = new Set([hiddenBlock.id]);

    // Drag bottom-right -> top-left (negative width & height)
    const matched = findBlocksInMarquee(
      blocks,
      { x: 400, y: 260, width: -320, height: -180 },
      hiddenIds,
    );

    expect(matched).toContain(sticky.id);
    expect(matched).toContain(code.id);
    expect(matched).not.toContain(section.id);
    expect(matched).not.toContain(hiddenBlock.id);
    expect(matched).not.toContain(farAway.id);
  });
});
