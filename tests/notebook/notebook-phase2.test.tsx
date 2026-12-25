import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import {
  buildToolCallForParsedItem,
  detectConvertibleSnippet,
  parseDsaExampleInput,
} from "../../codenora-app/src/notebook/exampleInputParser";
import { buildNotebookTemplate } from "../../codenora-app/src/notebook/notebookTemplates";
import {
  createNotebookBlock,
  searchNotebookAcrossPages,
} from "../../codenora-app/src/notebook/notebookUtils";
import { RichTextRenderer } from "../../codenora-app/src/notebook/RichTextRenderer";
import { NotebookCanvasLayer } from "../../codenora-app/src/notebook/NotebookCanvasLayer";
import { NotebookOutlineSidebar } from "../../codenora-app/src/notebook/NotebookOutlineSidebar";
import type {
  CodeCanvasBlock,
  NotebookBlock,
  ProblemBlock,
  RichTextBlock,
  SectionBlock,
  StickyNoteBlock,
} from "../../codenora-app/src/notebook/notebookTypes";
import { DsaComponentPalette } from "../../codenora-app/src/dsa-mcp/DsaComponentPalette";

describe("Phase 2 Notebook — Example Input Parser", () => {
  it("parses named arrays, variables, linked lists, trees, grids, graphs, and strings", () => {
    const twoSum = parseDsaExampleInput("nums = [2, 7, 11, 15], target = 9");
    expect(twoSum).toHaveLength(2);
    expect(twoSum[0].toolName).toBe("create_array");
    expect(twoSum[0].args.values).toEqual([2, 7, 11, 15]);
    expect(twoSum[1].toolName).toBe("create_variable");
    expect(twoSum[1].args.value).toBe(9);

    // Override array -> linked_list
    const overridden = buildToolCallForParsedItem(twoSum[0], "linked_list");
    expect(overridden.toolName).toBe("create_linked_list");
    expect(overridden.args.values).toEqual([2, 7, 11, 15]);

    const list = parseDsaExampleInput("1 -> 2 -> 3 -> null");
    expect(list[0].targetType).toBe("linked_list");
    expect(list[0].args.values).toEqual([1, 2, 3]);

    const grid = parseDsaExampleInput("grid = [[1,0,1],[0,1,0]]");
    expect(grid[0].targetType).toBe("dp_table");
    expect(grid[0].args.rows).toBe(2);
    expect(grid[0].args.cols).toBe(3);

    const edges = parseDsaExampleInput("edges = [[0,1],[1,2]]");
    expect(edges[0].targetType).toBe("graph");
    expect((edges[0].args.edges as any[]).length).toBe(2);

    const str = parseDsaExampleInput('s = "abc"');
    expect(str[0].targetType).toBe("array");
    expect(str[0].args.values).toEqual(["a", "b", "c"]);

    const bst = parseDsaExampleInput("root = [5,3,6,2,4,null,7]");
    expect(bst[0].targetType).toBe("tree");
    expect(bst[0].args.values).toEqual([5, 3, 6, 2, 4, 7]);

    expect(detectConvertibleSnippet("Try [10, 20, 30] here")).toBe(true);
    expect(detectConvertibleSnippet("Just plain prose")).toBe(false);
  });
});

describe("Phase 2 Notebook — Templates & Cross-Page Search", () => {
  it("builds problem_sheet, concept_note, and rough_work starter templates", () => {
    const probSheet = buildNotebookTemplate("problem_sheet", { x: 80, y: 80 });
    expect(probSheet.some((b) => b.kind === "problem")).toBe(true);
    expect(probSheet.some((b) => b.kind === "section" && b.status === "optimal")).toBe(true);
    expect(probSheet.some((b) => b.kind === "section" && b.status === "rough")).toBe(true);
    expect(probSheet.some((b) => b.kind === "sticky" && b.category === "mistake")).toBe(true);
    expect(probSheet.some((b) => b.kind === "code")).toBe(true);

    const concept = buildNotebookTemplate("concept_note");
    expect(concept.some((b) => b.kind === "heading")).toBe(true);

    const rough = buildNotebookTemplate("rough_work");
    expect(rough.some((b) => b.kind === "section" && b.status === "rough")).toBe(true);
  });

  it("searches across multiple pages and filters by mistakes/insights/questions/code", () => {
    const mistake = createNotebookBlock("sticky", { preset: "mistake" }) as StickyNoteBlock;
    mistake.content = "Forgot negative numbers in sliding window";
    const insight = createNotebookBlock("sticky", { preset: "insight" }) as StickyNoteBlock;
    insight.content = "Use prefix sum map";
    const code = createNotebookBlock("code") as CodeCanvasBlock;
    code.title = "prefix.py";

    const pages = [
      {
        id: "p1",
        lessonId: "nb1",
        name: "Sliding Window",
        orderIndex: 0,
        elements: [],
        notebookBlocks: [mistake],
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: "p2",
        lessonId: "nb1",
        name: "Prefix Sum",
        orderIndex: 1,
        elements: [],
        notebookBlocks: [insight, code],
        createdAt: 2,
        updatedAt: 2,
      },
    ];

    const mistakeHits = searchNotebookAcrossPages(pages, "", "mistakes");
    expect(mistakeHits).toHaveLength(1);
    expect(mistakeHits[0].pageId).toBe("p1");

    const insightHits = searchNotebookAcrossPages(pages, "prefix", "insights");
    expect(insightHits).toHaveLength(1);
    expect(insightHits[0].pageId).toBe("p2");

    const codeHits = searchNotebookAcrossPages(pages, "", "code");
    expect(codeHits).toHaveLength(1);
    expect(codeHits[0].label).toBe("prefix.py");
  });
});

describe("Phase 2 Notebook — Page Links, Problem Block, Attachments & Converter", () => {
  it("renders clickable [[Page Name]] internal links with existing vs new styling", () => {
    const onNavigate = vi.fn();
    render(
      <RichTextRenderer
        content="See [[Prefix Sum]] and [[Missing Page]]."
        existingPageNames={["Prefix Sum"]}
        onNavigatePageLink={onNavigate}
      />,
    );

    const links = screen.getAllByTestId("nb-page-link");
    expect(links).toHaveLength(2);
    expect(links[0]).not.toHaveClass("nb-page-link--new");
    expect(links[1]).toHaveClass("nb-page-link--new");

    fireEvent.click(links[0]);
    expect(onNavigate).toHaveBeenCalledWith("Prefix Sum");
  });

  it("supports ProblemBlock controls, example-to-canvas converter, approach status, and note attachments", () => {
    const dsa = new DsaStateEngine("nb1", "p1");
    dsa.createArray({ id: "nums", values: [2, 7, 11] });
    dsa.createPointer({ id: "ptr-i", name: "i", arrayId: "nums", index: 0 });

    const prob = createNotebookBlock("problem", { x: 40, y: 40 }) as ProblemBlock;
    const sec = createNotebookBlock("section", { x: 500, y: 40 }) as SectionBlock;
    const stk = createNotebookBlock("sticky", { x: 520, y: 100, preset: "insight" }) as StickyNoteBlock;
    const rt = createNotebookBlock("richtext", { x: 40, y: 420 }) as RichTextBlock;
    rt.content = "Example: [10, 20, 30]";

    let current: NotebookBlock[] = [prob, sec, stk, rt];
    const onExecuteDsaAction = vi.fn().mockReturnValue({ ok: true });

    const renderLayer = (rerender?: ReturnType<typeof render>["rerender"]) => {
      const ui = (
        <NotebookCanvasLayer
          excalidrawAPI={null}
          blocks={current}
          dsaState={dsa.getSnapshot()}
          onChangeBlocks={(next) => {
            current = next;
            renderLayer(r.rerender);
          }}
          onExecuteDsaAction={onExecuteDsaAction}
          ownerDocument={document}
          ownerWindow={window}
        />
      );
      if (rerender) rerender(ui);
      return ui;
    };
    const r = render(<div />);
    renderLayer(r.rerender);

    // 1. ProblemBlock difficulty cycle, pin, constraints toggle
    fireEvent.click(screen.getByTestId(`nb-problem-diff-${prob.id}`));
    expect((current.find((b) => b.id === prob.id) as ProblemBlock).difficulty).toBe("hard");
    fireEvent.click(screen.getByTestId(`nb-problem-pin-${prob.id}`));
    expect((current.find((b) => b.id === prob.id) as ProblemBlock).pinned).toBe(true);
    fireEvent.click(screen.getByTestId(`nb-problem-constraints-toggle-${prob.id}`));
    expect((current.find((b) => b.id === prob.id) as ProblemBlock).constraintsCollapsed).toBe(false);

    // 2. Create example on canvas review popover -> inserts Array + Variable
    fireEvent.click(screen.getByTestId(`nb-problem-create-example-${prob.id}-0`));
    expect(screen.getByTestId("nb-example-converter-popover")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("nb-converter-insert-btn"));
    expect(onExecuteDsaAction).toHaveBeenCalledWith("create_array", expect.objectContaining({
      id: "nums",
      values: [2, 7, 11, 15],
    }));
    expect(onExecuteDsaAction).toHaveBeenCalledWith("create_variable", expect.objectContaining({
      name: "target",
      value: 9,
    }));

    // 3. Approach section status + complexity
    fireEvent.click(screen.getByTestId(`nb-section-approach-btn-${sec.id}`));
    fireEvent.click(screen.getByTestId("nb-approach-status-opt-failed"));
    fireEvent.change(screen.getByTestId(`nb-approach-time-${sec.id}`), {
      target: { value: "O(n²)" },
    });
    const updatedSec = current.find((b) => b.id === sec.id) as SectionBlock;
    expect(updatedSec.status).toBe("failed");
    expect(updatedSec.timeComplexity).toBe("O(n²)");
    expect(screen.getByTestId(`nb-section-status-${sec.id}`)).toHaveTextContent("Did not work");

    // 4. Attach sticky note to pointer i
    fireEvent.click(screen.getByTestId(`nb-attach-btn-${stk.id}`));
    fireEvent.click(screen.getByTestId("nb-attach-ptr-i"));
    expect(screen.getByTestId(`nb-attach-chip-${stk.id}`)).toHaveTextContent("ptr: i");
  });

  it("exposes Phase 2 items & starter templates in DsaComponentPalette Notes tab", () => {
    const onInsertNotebookTemplate = vi.fn();
    render(
      <DsaComponentPalette
        isOpen={true}
        onToggleOpen={vi.fn()}
        dsaState={null}
        onExecuteAction={vi.fn().mockReturnValue({ ok: true })}
        onInsertNotebookBlock={vi.fn()}
        onInsertNotebookTemplate={onInsertNotebookTemplate}
        ownerDocument={document}
      />,
    );

    fireEvent.click(screen.getByTestId("palette-tab-notes"));
    expect(screen.getByTestId("palette-note-problem")).toBeInTheDocument();
    expect(screen.getByTestId("palette-note-mistake")).toBeInTheDocument();
    expect(screen.getByTestId("palette-note-observation")).toBeInTheDocument();
    expect(screen.getByTestId("palette-starter-templates")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("palette-template-problem_sheet"));
    expect(onInsertNotebookTemplate).toHaveBeenCalledWith("problem_sheet");
  });

  it("supports cross-page search and Mistake filter in NotebookOutlineSidebar", () => {
    const mistake = createNotebookBlock("sticky", { preset: "mistake" }) as StickyNoteBlock;
    mistake.content = "Off-by-one boundary error";
    const onNavigateToBlock = vi.fn();

    render(
      <NotebookOutlineSidebar
        isOpen={true}
        onToggleOpen={vi.fn()}
        notebookTitle="Interview Prep"
        pages={[
          { id: "p1", lessonId: "nb1", name: "Page 1", orderIndex: 0, elements: [], notebookBlocks: [], createdAt: 1, updatedAt: 1 },
          { id: "p2", lessonId: "nb1", name: "Binary Search", orderIndex: 1, elements: [], notebookBlocks: [mistake], createdAt: 2, updatedAt: 2 },
        ]}
        activePageId="p1"
        blocks={[]}
        onSelectPage={vi.fn()}
        onAddPage={vi.fn()}
        onFocusBlock={vi.fn()}
        onNavigateToBlock={onNavigateToBlock}
        ownerDocument={document}
      />,
    );

    fireEvent.click(screen.getByTestId("outline-filter-mistakes"));
    const hit = screen.getByTestId(`outline-item-${mistake.id}`);
    expect(hit).toHaveTextContent("Binary Search");
    fireEvent.click(hit);
    expect(onNavigateToBlock).toHaveBeenCalledWith("p2", mistake.id);
  });
});
