import { describe, expect, it } from "vitest";
import {
  DEFAULT_DIAGRAM_ZONE,
  createMcpNotebookBlock,
  estimateNotebookBlockHeight,
  findOpenNotebookPosition,
  type NotebookBlock,
} from "../../server/dsa/notebookBlockModel";
import { placeLesson } from "../src/notebook/lessonLayout";

function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

describe("notebookBlockModel placement & overlap prevention", () => {
  it("estimates larger heights for wrapped content than short content", () => {
    const shortHeading = createMcpNotebookBlock([], {
      kind: "heading",
      level: 1,
      text: "Two Sum",
      width: 480,
      x: -480,
      y: 100,
    });
    const longHeading = createMcpNotebookBlock([], {
      kind: "heading",
      level: 1,
      text: "Daily Temperatures — Finding Next Warmer Day Using a Monotonic Decreasing Stack",
      width: 480,
      x: -480,
      y: 100,
    });
    expect(estimateNotebookBlockHeight(longHeading)).toBeGreaterThan(
      estimateNotebookBlockHeight(shortHeading),
    );
  });

  it("stacks auto-placed AI blocks in the left column and avoids the default diagram zone", () => {
    const heading = createMcpNotebookBlock([], {
      kind: "heading",
      level: 1,
      text: "Daily Temperatures",
      width: 480,
      x: -480,
      y: 100,
    });
    const problem = createMcpNotebookBlock([heading], {
      kind: "problem",
      title: "Daily Temperatures",
      statement:
        "Given an array of daily temperatures, return how many days you must wait for a warmer temperature.",
      examples: [
        { input: "temps = [73, 74, 75]", output: "[1, 1, 0]" },
      ],
      constraints: ["1 <= temps.length <= 10^5"],
      width: 480,
      x: -480,
      y: 168,
    });
    const existing: NotebookBlock[] = [heading, problem];

    const code = createMcpNotebookBlock(
      existing,
      { kind: "code", language: "python", code: "x = 1\ny = 2\nreturn x + y" },
      { reserveDiagramZone: true },
    );
    existing.push(code);

    const sticky = createMcpNotebookBlock(
      existing,
      {
        kind: "sticky",
        category: "insight",
        content: "Keep stack monotonically decreasing.",
      },
      { reserveDiagramZone: true },
    );
    existing.push(sticky);

    const checklist = createMcpNotebookBlock(
      existing,
      {
        kind: "checklist",
        title: "Edge Cases",
        items: [{ text: "Equal temps" }, { text: "Single element" }],
      },
      { reserveDiagramZone: true },
    );

    for (const block of [code, sticky, checklist]) {
      const box = {
        x: block.x,
        y: block.y,
        width: block.width,
        height: estimateNotebookBlockHeight(block),
      };
      expect(overlaps(box, DEFAULT_DIAGRAM_ZONE)).toBe(false);
    }

    expect(code.x).toBe(-480);
    expect(sticky.x).toBe(-480);
    expect(checklist.x).toBe(-480);
    expect(code.y).toBeGreaterThanOrEqual(
      problem.y + estimateNotebookBlockHeight(problem) + 24,
    );
    expect(sticky.y).toBeGreaterThanOrEqual(
      code.y + estimateNotebookBlockHeight(code) + 24,
    );
    expect(checklist.y).toBeGreaterThanOrEqual(
      sticky.y + estimateNotebookBlockHeight(sticky) + 24,
    );
  });

  it("respects measured DOM heights and explicit obstacles", () => {
    const existing = [
      createMcpNotebookBlock([], {
        kind: "richtext",
        content: "Short note",
        x: -480,
        y: 100,
        width: 480,
      }),
    ];
    const pos = findOpenNotebookPosition(existing, 380, 200, undefined, {
      measured: { [existing[0].id]: 320 },
      reserveDiagramZone: true,
    });
    expect(pos.x).toBe(-480);
    expect(pos.y).toBeGreaterThanOrEqual(100 + 320 + 24);
  });

  it("stacks sequential blocks inside a section without overlap", () => {
    const section = createMcpNotebookBlock([], {
      kind: "section",
      title: "Approach 1",
      x: 800,
      y: 100,
      width: 420,
      height: 500,
    });
    const first = createMcpNotebookBlock([section], {
      kind: "sticky",
      sectionId: section.id,
      content: "First note",
    });
    const second = createMcpNotebookBlock([section, first], {
      kind: "sticky",
      sectionId: section.id,
      content: "Second note",
    });
    expect(second.x).toBe(first.x);
    expect(second.y).toBeGreaterThanOrEqual(
      first.y + estimateNotebookBlockHeight(first) + 16,
    );
  });

  it("places lesson card clear of occupied structures and blocks", () => {
    const anchor = { x: 120, y: 205, width: 520, height: 100 };
    const rightObstacle = { x: 676, y: 180, width: 280, height: 420 };
    const layout = placeLesson(anchor, [anchor, rightObstacle], false);
    expect(overlaps(layout, anchor)).toBe(false);
    expect(overlaps(layout, rightObstacle)).toBe(false);
  });
});
