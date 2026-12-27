import { describe, it, expect } from "vitest";
import {
  DsaStateEngine,
  executeDsaMutation,
  zeroOps,
} from "../../server/dsa/dsaStateModel";
import {
  arrangeWorkspace,
  restoreLayout,
} from "../../server/dsa/workspaceLayout";
import {
  createNotebookBlock,
  getEstimatedBlockHeight,
  isBlockInsideSection,
} from "../../codenora-app/src/notebook/notebookUtils";
import {
  captureInput,
  firstInput,
  resetRegion,
  syncProblem,
} from "../../codenora-app/src/notebook/approaches";
import { createDefaultPage } from "../../codenora-app/src/platform/storage/notebookStore";
import {
  backup,
  readBackup,
} from "../../codenora-app/src/notebook/notebookTransfer";
import type {
  NotebookBlock,
  NotebookBlockKind,
} from "../../server/dsa/notebookBlockModel";

const make = <K extends NotebookBlockKind>(kind: K, x = 0, y = 0) =>
  createNotebookBlock(kind, { x, y }) as Extract<NotebookBlock, { kind: K }>;
function engine() {
  const e = new DsaStateEngine("book", "A");
  e.createArray({ id: "a", values: [2, 5, 9] });
  return e;
}
describe("Workspace tools", () => {
  it("counts successful operations, restores snapshots and resets independently of data", () => {
    const e = engine();
    e.createPointer({ arrayId: "a", name: "i", index: 0 });
    e.createVariable({ name: "best", value: 2 });
    e.movePointer({ pointerId: "i", index: 1 });
    e.compareElements({
      left: { kind: "array_element", arrayId: "a", index: 1 },
      right: { kind: "variable", variableName: "best" },
    });
    e.swapElements({ arrayId: "a", indexA: 0, indexB: 1 });
    expect(() =>
      e.swapElements({ arrayId: "a", indexA: -1, indexB: 1 }),
    ).toThrow();
    e.setVariable({ name: "best", value: 5 });
    e.createHashMap({ id: "seen" });
    e.hashMapLookup({ mapId: "seen", key: "missing" });
    const before = e.getSnapshot();
    expect(before.ops).toEqual({
      comparisons: 1,
      writes: 1,
      swaps: 1,
      extraVariables: 1,
      pointerMoves: 1,
      lookups: 1,
    });
    executeDsaMutation(e, "reset_operations", {});
    expect(e.getSnapshot().ops).toEqual(zeroOps);
    expect(e.getSnapshot().structures).toEqual(before.structures);
    e.loadSnapshot(before);
    e.applyUserCanvasSync({
      variableValueEdits: [{ name: "best", value: "9" }],
    });
    expect(e.getSnapshot().ops?.writes).toBe(2);
  });
  it("duplicates section structures and indexed pointers together or rolls back", () => {
    const e = engine();
    e.createPointer({ arrayId: "a", name: "i", index: 1 });
    const copy = {
      structureId: "a",
      newId: "copy",
      originX: 650,
      originY: 120,
    };
    executeDsaMutation(e, "duplicate_bundle", { copies: [copy] });
    const state = e.getSnapshot();
    expect(state.pointers.copy_i).toMatchObject({
      targetStructureId: "copy",
      targetIndex: 1,
    });
    expect(state.bundleOrigins?.copy.originX).toBe(650);
    expect(() =>
      e.duplicateBundle([
        { ...copy, newId: "more" },
        { ...copy, structureId: "missing" },
      ]),
    ).toThrow();
    expect(e.getSnapshot()).toEqual(state);
  });
  it("uses original input and restores only structures in the selected section", () => {
    const e = engine();
    e.createArray({ id: "outside", values: [1, 2] });
    const initial = e.getSnapshot();
    for (const arrayId of ["outside", "a"])
      e.updateArrayElement({ arrayId, index: 0, value: 11 });
    const latest = e.getSnapshot();
    const input = captureInput(initial, latest);
    const result = resetRegion(latest, initial, make("section"), [
      {
        x: 20,
        y: 50,
        width: 50,
        height: 50,
        customData: { dsaStructureId: "a" },
      },
      {
        x: 850,
        y: 50,
        width: 50,
        height: 50,
        customData: { dsaStructureId: "outside" },
      },
    ])!;
    expect(result.structures.a).toEqual(initial.structures.a);
    expect(result.structures.outside).toEqual(latest.structures.outside);
    const next = firstInput({
      ...createDefaultPage("book"),
      initialInput: input,
      dsaState: latest,
    });
    expect(next?.structures).toEqual(initial.structures);
    expect(next?.ops).toEqual(zeroOps);
  });
  it.each(["grid", "teaching"] as const)(
    "packs %s without collisions, preserves locked notes and restores geometry without losing edits",
    (preset) => {
      const section = make("section", 900, 900);
      const code = make("code", 910, 915);
      const locked = { ...make("sticky", 72, 80), locked: true };
      const heading = make("heading", 0, 1);
      const problem = make("problem", 0, 60);
      const blocks = [
        section,
        code,
        locked,
        heading,
        problem,
        make("comparison"),
      ];
      const arranged = arrangeWorkspace(blocks, preset);
      expect(arranged[2]).toBe(locked);
      expect(
        isBlockInsideSection(arranged[1], arranged[0] as typeof section),
      ).toBe(true);
      expect(arranged[3].x).toBe(arranged[4].x);
      const top = arranged.filter((b) => b.id !== code.id);
      for (const [i, a] of top.entries())
        for (const b of top.slice(i + 1))
          expect(
            a.x + a.width <= b.x ||
              b.x + b.width <= a.x ||
              a.y + getEstimatedBlockHeight(a) <= b.y ||
              b.y + getEstimatedBlockHeight(b) <= a.y,
          ).toBe(true);
      arranged[1] = { ...arranged[1], bookmarked: true };
      expect(restoreLayout(arranged, blocks)).toEqual(
        blocks.map((b) => (b === code ? { ...b, bookmarked: true } : b)),
      );
    },
  );
  it("shares only problem content and keeps comparison links through backup", () => {
    const a = {
      ...createDefaultPage("book"),
      problemGroupId: "group",
      approachLabel: "A",
    };
    const prompt = make("problem");
    const b = {
      ...a,
      id: "second",
      approachLabel: "B",
      notebookBlocks: [{ ...prompt, title: "old", x: 880 }, make("code")],
    };
    const comparison = {
      ...make("comparison"),
      pageIds: [a.id, b.id],
      ideas: { second: "Hash map" },
    };
    const pages = syncProblem(
      [{ ...a, notebookBlocks: [prompt, comparison] }, b],
      a.id,
    );
    expect(pages[1].notebookBlocks?.[0]).toMatchObject({
      title: prompt.title,
      x: 880,
    });
    expect(pages[1].notebookBlocks?.[1].kind).toBe("code");
    const raw = backup({
      id: "book",
      title: "Test",
      ownerType: "guest",
      createdAt: 1,
      updatedAt: 2,
      activePageId: a.id,
      pages,
    });
    expect(readBackup(raw).pages[0].notebookBlocks?.[1]).toMatchObject({
      pageIds: [a.id, b.id],
      ideas: { second: "Hash map" },
    });
  });
});
