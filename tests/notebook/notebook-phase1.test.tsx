import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import {
  buildPageOutline,
  createNotebookBlock,
  getBlocksInsideSection,
  isBlockInsideSection,
  tokenizeCodeLine,
} from "../../codenora-app/src/notebook/notebookUtils";
import { RichTextRenderer } from "../../codenora-app/src/notebook/RichTextRenderer";
import { NotebookCanvasLayer } from "../../codenora-app/src/notebook/NotebookCanvasLayer";
import { NotebookOutlineSidebar } from "../../codenora-app/src/notebook/NotebookOutlineSidebar";
import type {
  ChecklistBlock,
  CodeCanvasBlock,
  HeadingBlock,
  NotebookBlock,
  RichTextBlock,
  SectionBlock,
  StickyNoteBlock,
} from "../../codenora-app/src/notebook/notebookTypes";
import { DsaComponentPalette } from "../../codenora-app/src/dsa-mcp/DsaComponentPalette";
import {
  createNotebook,
  getNotebookById,
  syncNotebookPages,
} from "../../codenora-app/src/platform/storage/notebookStore";

describe("Phase 1 Notebook — model & utilities", () => {
  it("computes section containment and builds hierarchical page outline", () => {
    const sec1 = createNotebookBlock("section", { x: 100, y: 100, orderIndex: 0 }) as SectionBlock;
    sec1.title = "HashMap Approach";
    const hInside = createNotebookBlock("heading", { x: 130, y: 150 }) as HeadingBlock;
    hInside.text = "Core intuition";
    const stkMistake = createNotebookBlock("sticky", { x: 140, y: 220, preset: "mistake" }) as StickyNoteBlock;
    const hOutside = createNotebookBlock("heading", { x: 900, y: 100 }) as HeadingBlock;
    hOutside.text = "Problem Statement";
    const code = createNotebookBlock("code", { x: 900, y: 200 }) as CodeCanvasBlock;

    const blocks: NotebookBlock[] = [sec1, hInside, stkMistake, hOutside, code];

    expect(isBlockInsideSection(hInside, sec1)).toBe(true);
    expect(isBlockInsideSection(hOutside, sec1)).toBe(false);
    expect(getBlocksInsideSection(blocks, sec1.id).map((b) => b.id)).toEqual([
      hInside.id,
      stkMistake.id,
    ]);

    const outline = buildPageOutline(blocks);
    expect(outline.sections).toHaveLength(1);
    expect(outline.sections[0].itemCount).toBe(2);
    expect(outline.sections[0].mistakeCount).toBe(1);
    expect(outline.sections[0].headings.map((h) => h.text)).toEqual(["Core intuition"]);
    expect(outline.standaloneHeadings.map((h) => h.text)).toEqual(["Problem Statement"]);
    expect(outline.notableBlocks).toHaveLength(2);
  });

  it("tokenizes Python code lines into semantic syntax tokens", () => {
    const tokens = tokenizeCodeLine('def solve(nums): # O(n) "ok" 42', "python");
    expect(tokens.some((t) => t.type === "keyword" && t.text === "def")).toBe(true);
    expect(tokens.some((t) => t.type === "comment" && t.text.includes("# O(n)"))).toBe(true);
    expect(tokens.some((t) => t.type === "string" && t.text === '"ok"')).toBe(false); // inside comment!

    const codeTokens = tokenizeCodeLine('return "ok" + 42', "python");
    expect(codeTokens.some((t) => t.type === "keyword" && t.text === "return")).toBe(true);
    expect(codeTokens.some((t) => t.type === "string" && t.text === '"ok"')).toBe(true);
    expect(codeTokens.some((t) => t.type === "number" && t.text === "42")).toBe(true);
  });

  it("persists notebookBlocks across notebookStore save/load round-trip", () => {
    window.localStorage.clear();
    const nb = createNotebook({ title: "Interview Prep" }, window);
    const heading = createNotebookBlock("heading", { x: 40, y: 40 }) as HeadingBlock;
    heading.text = "Two Sum";

    syncNotebookPages(
      nb.id,
      nb.pages.map((p, idx) =>
        idx === 0 ? { ...p, notebookBlocks: [heading] } : p,
      ),
      nb.activePageId,
      window,
    );

    const reloaded = getNotebookById(nb.id, window);
    expect(reloaded?.pages[0].notebookBlocks).toHaveLength(1);
    expect((reloaded?.pages[0].notebookBlocks?.[0] as HeadingBlock).text).toBe("Two Sum");
  });
});

describe("Phase 1 Notebook — RichTextRenderer with KaTeX", () => {
  it("renders headings, formatting, lists, inline code, links, and inline/display KaTeX math", () => {
    const content = [
      "# Overview",
      "Use **bold**, *italic*, __underline__, ==key==, `nums[i]`, and [docs](https://example.com).",
      "",
      "$$T(n) = 2T(n/2) + n$$",
      "",
      "Complexity is $O(n \\log n)$.",
      "- First bullet",
      "- [x] Done edge case",
      "1. Step one",
    ].join("\n");

    const { container } = render(<RichTextRenderer content={content} />);
    expect(screen.getByText("Overview")).toBeInTheDocument();
    expect(screen.getByText("bold").tagName).toBe("STRONG");
    expect(screen.getByText("italic").tagName).toBe("EM");
    expect(screen.getByText("underline").tagName).toBe("U");
    expect(screen.getByText("key").tagName).toBe("MARK");
    expect(screen.getByText("nums[i]").tagName).toBe("CODE");
    expect(screen.getByRole("link", { name: "docs" })).toHaveAttribute(
      "href",
      "https://example.com",
    );
    expect(container.querySelectorAll(".katex").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("First bullet")).toBeInTheDocument();
    expect(screen.getByText("Done edge case")).toBeInTheDocument();
    expect(screen.getByText("Step one")).toBeInTheDocument();
  });
});

describe("Phase 1 Notebook — Palette Notes tab, Canvas Layer & Outline Sidebar", () => {
  it("exposes all 8 notebook blocks in DsaComponentPalette Notes tab and triggers insertion", () => {
    const onInsertNotebookBlock = vi.fn();
    render(
      <DsaComponentPalette
        isOpen={true}
        onToggleOpen={vi.fn()}
        dsaState={null}
        onExecuteAction={vi.fn().mockReturnValue({ ok: true })}
        onInsertNotebookBlock={onInsertNotebookBlock}
        ownerDocument={document}
      />,
    );

    fireEvent.click(screen.getByTestId("palette-tab-notes"));
    expect(screen.getByTestId("palette-notes")).toBeInTheDocument();
    for (const id of [
      "palette-note-heading",
      "palette-note-richtext",
      "palette-note-sticky",
      "palette-note-code",
      "palette-note-checklist",
      "palette-note-section",
      "palette-note-math",
      "palette-note-divider",
    ]) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }

    fireEvent.click(screen.getByTestId("palette-note-section"));
    expect(onInsertNotebookBlock).toHaveBeenCalledWith("section", {
      preset: undefined,
    });

    fireEvent.click(screen.getByTestId("palette-note-math"));
    expect(onInsertNotebookBlock).toHaveBeenCalledWith("richtext", {
      preset: "math",
    });
  });

  it("supports editing sticky category, highlighting code lines, toggling checklists, and collapsing sections", () => {
    const sec = createNotebookBlock("section", { x: 0, y: 0 }) as SectionBlock;
    const h = createNotebookBlock("heading", { x: 20, y: 50 }) as HeadingBlock;
    h.text = "Nested title";
    const rt = createNotebookBlock("richtext", { x: 20, y: 120 }) as RichTextBlock;
    const stk = createNotebookBlock("sticky", { x: 280, y: 60 }) as StickyNoteBlock;
    const code = createNotebookBlock("code", { x: 280, y: 240 }) as CodeCanvasBlock;
    const chk = createNotebookBlock("checklist", { x: 20, y: 240 }) as ChecklistBlock;

    let current: NotebookBlock[] = [sec, h, rt, stk, code, chk];
    const renderLayer = (rerender?: ReturnType<typeof render>["rerender"]) => {
      const ui = (
        <NotebookCanvasLayer
          excalidrawAPI={null}
          blocks={current}
          onChangeBlocks={(next) => {
            current = next;
            renderLayer(r.rerender);
          }}
          ownerDocument={document}
          ownerWindow={window}
        />
      );
      if (rerender) rerender(ui);
      return ui;
    };

    const r = render(<div />);
    renderLayer(r.rerender);

    // Sticky category switch -> Mistake
    fireEvent.click(screen.getByTestId(`nb-sticky-cat-btn-${stk.id}`));
    fireEvent.click(screen.getByTestId("nb-sticky-cat-opt-mistake"));
    expect(
      (current.find((b) => b.id === stk.id) as StickyNoteBlock).category,
    ).toBe("mistake");

    // Code line highlight toggle
    fireEvent.click(screen.getByTestId(`nb-code-line-${code.id}-2`));
    expect(
      (current.find((b) => b.id === code.id) as CodeCanvasBlock).highlightedLines,
    ).toEqual([2]);

    // Checklist toggle + add item
    const firstItemId = chk.items[0].id;
    fireEvent.click(screen.getByTestId(`nb-chk-box-${firstItemId}`));
    fireEvent.click(screen.getByTestId(`nb-chk-add-${chk.id}`));
    const updatedChk = current.find((b) => b.id === chk.id) as ChecklistBlock;
    expect(updatedChk.items[0].checked).toBe(true);
    expect(updatedChk.items).toHaveLength(chk.items.length + 1);

    // Collapse section -> hides nested heading
    expect(screen.getByTestId(`nb-block-heading-${h.id}`)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId(`nb-section-collapse-${sec.id}`));
    expect(screen.queryByTestId(`nb-block-heading-${h.id}`)).toBeNull();
  });

  it("renders NotebookOutlineSidebar with pages, search filtering, and focus callback", () => {
    const sec = createNotebookBlock("section", { x: 10, y: 10 }) as SectionBlock;
    sec.title = "Sliding Window";
    const h = createNotebookBlock("heading", { x: 30, y: 60 }) as HeadingBlock;
    h.text = "Pointer invariants";
    const onFocusBlock = vi.fn();
    const onSelectPage = vi.fn();
    const onAddPage = vi.fn();

    render(
      <NotebookOutlineSidebar
        isOpen={true}
        onToggleOpen={vi.fn()}
        notebookTitle="DSA Study"
        pages={[
          {
            id: "p1",
            lessonId: "nb1",
            name: "Page 1",
            orderIndex: 0,
            elements: [],
            createdAt: 1,
            updatedAt: 1,
          },
          {
            id: "p2",
            lessonId: "nb1",
            name: "Binary Search",
            orderIndex: 1,
            elements: [],
            createdAt: 1,
            updatedAt: 1,
          },
        ]}
        activePageId="p1"
        blocks={[sec, h]}
        onSelectPage={onSelectPage}
        onAddPage={onAddPage}
        onFocusBlock={onFocusBlock}
        ownerDocument={document}
      />,
    );

    fireEvent.click(screen.getByTestId(`outline-item-${sec.id}`));
    expect(onFocusBlock).toHaveBeenCalledWith(expect.objectContaining({ id: sec.id }));

    fireEvent.change(screen.getByTestId("notebook-outline-search"), {
      target: { value: "invariant" },
    });
    expect(screen.getByTestId(`outline-item-${h.id}`)).toBeInTheDocument();
    expect(screen.queryByText("No matching pages")).toBeNull();

    fireEvent.change(screen.getByTestId("notebook-outline-search"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByTestId("outline-add-page-btn"));
    expect(onAddPage).toHaveBeenCalledTimes(1);
  });
});
