import { describe, it, expect } from "vitest";

import {
  examples,
  binarySearch,
  sorted,
} from "../../codenora-app/src/shell/homepage/data/algorithmExamples";
import {
  seedNotebook,
  templates,
} from "../../codenora-app/src/shell/homepage/data/notebookStarters";
import { createDefaultPage } from "../../codenora-app/src/platform/storage/notebookStore";
import { entryMode } from "../../codenora-app/src/shell/homepage/landingRoutes";

describe("DSA landing", () => {
  it("routes first visits, past work, and links independently", () => {
    expect(entryMode("/", "", undefined, false)).toBe("home");
    expect(entryMode("/", "", undefined, true)).toBe("whiteboard");
    expect(entryMode("/", "", "teacher", true)).toBe("teacher");
    expect(entryMode("/", "?code=ABC123", "teacher", true)).toBe("student");
    expect(entryMode("/whiteboard", "?notebook=x", "teacher", true)).toBe(
      "whiteboard",
    );
    for (const path of [
      "/classroom",
      "/playground",
      "/library",
      "/templates",
      "/features",
    ]) {
      expect(entryMode(path, "", undefined, true)).toBe("home");
    }
  });
  it("finishes every offered search at its target", () => {
    for (const target of sorted) {
      const { frames } = binarySearch(target);
      expect(sorted[frames[frames.length - 1].active[0]]).toBe(target);
    }
  });
  for (const example of examples) {
    it(`seeds each ${example.title} frame with editable data, canvas elements, code and notes`, () => {
      example.frames.forEach((frame, step) => {
        const page = createDefaultPage("test", "Page", 0);
        seedNotebook({ example, step }, "test", page);
        expect(page.dsaState?.pageId).toBe(page.id);
        expect(page.dsaState?.notebookId).toBe("test");
        expect(page.learningSession?.currentStepIndex).toBe(step);
        expect(page.learningSession?.steps).toHaveLength(example.frames.length);
        expect(page.learningSession?.steps[step]).toMatchObject({
          explanation: frame.note,
          codeLine: frame.line,
          codeBlockId: page.notebookBlocks?.find((b) => b.kind === "code")?.id,
          currentSnapshot: page.dsaState,
        });
        expect(page.elements.length).toBeGreaterThan(0);
        expect(
          page.notebookBlocks?.find((b) => b.kind === "code"),
        ).toMatchObject({
          code: example.code,
          highlightedLines: [frame.line],
        });
        expect(
          page.notebookBlocks?.some(
            (b) => b.kind === "richtext" && b.content.includes(frame.note),
          ),
        ).toBe(true);
      });
    });
  }
  it("creates six independent template choices", () => {
    for (const [template] of templates) {
      const page = createDefaultPage("test", "Page", 0);
      seedNotebook({ template }, "test", page);
      expect(!!page.notebookBlocks?.length).toBe(template !== "blank");
      if (template === "dp") {
        expect(page.elements.length).toBeGreaterThan(0);
      }
    }
  });
});
