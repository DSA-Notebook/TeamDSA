import { describe, expect, it, vi } from "vitest";
import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import { createMcpNotebookBlock } from "../../server/dsa/notebookBlockModel";
import { UnifiedHistoryManager } from "../src/notebook/useUnifiedHistory";

function makeDsaState(value: number) {
  const engine = new DsaStateEngine("nb1", "page1");
  engine.createArray({ id: "nums", values: [value] });
  return engine.getSnapshot();
}

describe("UnifiedHistoryManager", () => {
  it("undoes and redoes canvas, block, and DSA actions in strict chronological order", () => {
    const events: string[] = [];
    let currentTime = 1000;

    const canvasUndo = vi.fn(() => {
      events.push("canvas:undo");
      return true;
    });
    const canvasRedo = vi.fn(() => {
      events.push("canvas:redo");
      return true;
    });
    const applyDsa = vi.fn((s) => {
      const arr = s.structures.nums;
      const v = arr?.kind === "array" ? arr.elements[0]?.value : null;
      events.push(`dsa:${v}`);
    });
    const applyBlocks = vi.fn((blocks) => {
      events.push(`blocks:${blocks.length}`);
    });

    const manager = new UnifiedHistoryManager({
      undoCanvas: canvasUndo,
      redoCanvas: canvasRedo,
      applyDsa,
      applyBlocks,
      now: () => currentTime,
    });

    const block1 = createMcpNotebookBlock([], {
      kind: "sticky",
      content: "note 1",
    });

    // 1. Canvas draw
    manager.recordCanvas(true);
    currentTime += 1000;
    // 2. Add notebook block
    manager.recordBlocks([], [block1]);
    currentTime += 1000;
    // 3. DSA mutation
    manager.recordDsa({
      before: makeDsaState(1),
      after: makeDsaState(2),
      beforeLayout: {},
      afterLayout: {},
    });

    expect(manager.canUndo).toBe(true);
    expect(manager.canRedo).toBe(false);

    // Undo in reverse order: DSA -> blocks -> canvas
    expect(manager.undo()).toBe(true);
    expect(manager.undo()).toBe(true);
    expect(manager.undo()).toBe(true);
    expect(manager.undo()).toBe(false);
    expect(events).toEqual(["dsa:1", "blocks:0", "canvas:undo"]);

    // Redo in forward order: canvas -> blocks -> DSA
    expect(manager.canRedo).toBe(true);
    expect(manager.redo()).toBe(true);
    expect(manager.redo()).toBe(true);
    expect(manager.redo()).toBe(true);
    expect(manager.redo()).toBe(false);
    expect(events).toEqual([
      "dsa:1",
      "blocks:0",
      "canvas:undo",
      "canvas:redo",
      "blocks:1",
      "dsa:2",
    ]);
  });

  it("coalesces continuous block drags within 600ms into a single undo entry", () => {
    let currentTime = 1000;
    const applied: number[] = [];
    const manager = new UnifiedHistoryManager({
      undoCanvas: () => false,
      redoCanvas: () => false,
      applyDsa: () => {},
      applyBlocks: (blocks) => applied.push(blocks[0]?.x ?? -1),
      now: () => currentTime,
    });

    const b0 = createMcpNotebookBlock([], {
      kind: "sticky",
      content: "drag me",
      x: 100,
      y: 100,
    });
    const b1 = { ...b0, x: 120 };
    const b2 = { ...b0, x: 160 };

    manager.recordBlocks([b0], [b1]);
    currentTime += 200;
    manager.recordBlocks([b1], [b2]);

    expect(manager.undoCount).toBe(1);
    expect(manager.undo()).toBe(true);
    expect(applied).toEqual([100]);
    expect(manager.redo()).toBe(true);
    expect(applied).toEqual([100, 160]);
  });

  it("deduplicates a canvas delta paired with a manual DSA drag within 300ms", () => {
    let currentTime = 1000;
    const canvasUndo = vi.fn(() => true);
    const applyDsa = vi.fn();
    const manager = new UnifiedHistoryManager({
      undoCanvas: canvasUndo,
      redoCanvas: () => true,
      applyDsa,
      applyBlocks: () => {},
      now: () => currentTime,
    });

    manager.recordCanvas(true);
    currentTime += 50;
    manager.recordDsa({
      before: makeDsaState(10),
      after: makeDsaState(20),
      beforeLayout: { nums: { originX: 120, originY: 205 } },
      afterLayout: { nums: { originX: 240, originY: 205 } },
      fromCanvasDrag: true,
    });

    expect(manager.undoCount).toBe(1);
    expect(manager.undo()).toBe(true);
    expect(canvasUndo).not.toHaveBeenCalled();
    expect(applyDsa).toHaveBeenCalledTimes(1);
  });

  it("clears redo stack on new action after undo and clears both stacks on clear()", () => {
    const manager = new UnifiedHistoryManager({
      undoCanvas: () => true,
      redoCanvas: () => true,
      applyDsa: () => {},
      applyBlocks: () => {},
    });

    manager.recordCanvas(true);
    manager.undo();
    expect(manager.canRedo).toBe(true);

    manager.recordCanvas(true);
    expect(manager.canRedo).toBe(false);

    manager.clear();
    expect(manager.canUndo).toBe(false);
    expect(manager.canRedo).toBe(false);
  });

  it("DsaStateEngine.insertElement avoids colliding with existing element IDs after loadSnapshot", () => {
    const seeded = new DsaStateEngine("nb1", "page1");
    seeded.createArray({ id: "nums", values: [2, 7, 11, 15] });
    const snap = seeded.getSnapshot();

    // Fresh engine (elementSeq starts at 0) loading persisted snapshot
    const reloaded = new DsaStateEngine("nb1", "page1");
    reloaded.loadSnapshot(snap);
    reloaded.insertElement({ arrayId: "nums", index: 3, value: 0 });
    const arr = reloaded.getSnapshot().structures.nums;
    expect(arr?.kind).toBe("array");
    if (arr?.kind === "array") {
      const ids = arr.elements.map((el) => el.elementId);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length).toBe(5);
    }
  });
});
