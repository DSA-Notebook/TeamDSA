import { describe, expect, it } from "vitest";
import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import { buildLesson, validateLesson } from "../../server/dsa/problemLesson";
import { defaultPreferences } from "../../server/dsa/studentPreferences";
import { createMcpNotebookBlock } from "../../server/dsa/notebookBlockModel";

function empty() {
  return {
    state: new DsaStateEngine("test", "primary").getSnapshot(),
    blocks: [],
    session: null,
  };
}
const plan = {
  title: "Find a pair",
  statement: "Find a pair adding up to nine.",
  initialStructures: [
    { tool: "create_array", args: { id: "nums", values: [2, 7] } },
    { tool: "create_pointer", args: { arrayId: "nums", index: 0, name: "i" } },
    { tool: "create_variable", args: { name: "best", value: 2 } },
  ],
  approaches: [
    { title: "Pairs", code: "for x in nums: pass" },
    { title: "Hash map", code: "seen = {}" },
  ],
  checkpoints: [
    {
      title: "Start",
      explanation: "Start with an empty map.",
      approachIndex: 1,
      codeLine: 1,
    },
  ],
};
describe("Atomic notebook lessons", () => {
  it("only adds requested content to a short concept and avoids existing notes and drawings", () => {
    const page = empty();
    const block = createMcpNotebookBlock([], {
      kind: "sticky",
      x: -420,
      y: 80,
    });
    const result = buildLesson(
      { ...page, blocks: [block] },
      {
        title: "Stack",
        statement: "Last in, first out.",
        teachingStyle: "concept",
      },
      defaultPreferences,
      {
        obstacles: [{ x: -400, y: 300, width: 200, height: 100 }],
        measured: {},
      },
    );
    expect(result.blocks.map((b) => b.kind)).toEqual([
      "sticky",
      "heading",
      "richtext",
    ]);
    expect(result.blocks[1].y).toBeGreaterThan(400);
    expect(result.session).toBeNull();
  });
  it("links the requested approach and honors language preferences", () => {
    const result = buildLesson(empty(), plan, {
      ...defaultPreferences,
      preferredLanguage: "javascript",
    });
    const codes = result.blocks.filter((b) => b.kind === "code");
    expect(codes[1]).toMatchObject({
      language: "javascript",
      id: result.session?.steps[0].codeBlockId,
    });
    expect(validateLesson(result)).toMatchObject({
      ok: true,
      errors: [],
      warnings: [],
    });
    expect(() => buildLesson(result, plan, defaultPreferences)).toThrow(
      /timeline/,
    );
  });
  it("diagnoses broken references, pointer bounds, formulas, code, entry and overlaps", () => {
    const page = buildLesson(empty(), plan, defaultPreferences);
    const step = page.session!.steps[0];
    page.session!.currentStepIndex = 20;
    step.codeBlockId = "missing";
    delete step.currentSnapshot.structures.nums;
    page.state.pointers.i.targetIndex = 9;
    page.state.variables.best.evaluationError = "Unknown input";
    page.blocks.push({ ...page.blocks[0], id: "collision" });
    const result = validateLesson(page);
    expect(result.ok).toBe(false);
    expect(new Set(result.errors.map((e) => e.check))).toEqual(
      new Set([
        "pointerBounds",
        "structureReferences",
        "formulas",
        "codeLinks",
        "initialStep",
      ]),
    );
    expect(result.warnings.some((e) => e.check === "overlaps")).toBe(true);
  });
  it("discards a partially executed trace when a later operation fails", () => {
    const page = empty();
    expect(() =>
      buildLesson(
        page,
        {
          ...plan,
          checkpoints: [
            ...plan.checkpoints,
            {
              title: "Bad",
              explanation: "Fails",
              operations: [
                {
                  tool: "move_pointer",
                  args: { pointerId: "missing", index: 1 },
                },
              ],
            },
          ],
        },
        defaultPreferences,
      ),
    ).toThrow();
    expect(page.state.structures).toEqual({});
    expect(page.blocks).toEqual([]);
  });
});
