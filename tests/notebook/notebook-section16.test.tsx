import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import {
  detectSlashCommand,
  evaluateWritingShortcut,
  filterSlashCommands,
  formatCodeLineLabel,
} from "../../codenora-app/src/notebook/slashCommands";
import {
  buildSectionAroundRects,
  findNearbyAttachSuggestion,
  hitTestExcalidrawElements,
  hitTestNonSectionBlocks,
} from "../../codenora-app/src/notebook/noteInteractions";
import { NotebookCanvasLayer } from "../../codenora-app/src/notebook/NotebookCanvasLayer";
import { createNotebookBlock } from "../../codenora-app/src/notebook/notebookUtils";
import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import { LearningSessionEngine } from "../../server/dsa/learningSessionModel";
import type {
  CodeCanvasBlock,
  HeadingBlock,
  NotebookBlock,
  RichTextBlock,
  SectionBlock,
  StickyNoteBlock,
} from "../../codenora-app/src/notebook/notebookTypes";

describe("Section 16 — Slash commands & natural writing shortcuts", () => {
  it("detects slash commands cleanly and ignores code spans / URLs", () => {
    expect(detectSlashCommand("/", 1)).toEqual({
      query: "",
      startOffset: 0,
      endOffset: 1,
    });
    expect(detectSlashCommand("hello /arr", 10)).toEqual({
      query: "arr",
      startOffset: 6,
      endOffset: 10,
    });
    // Inside inline backticks -> ignored
    expect(detectSlashCommand("`a / b", 6)).toBeNull();
    // Inside fenced code block -> ignored
    expect(detectSlashCommand("```python\n/array", 16)).toBeNull();
    // Path / URL -> ignored
    expect(detectSlashCommand("https://example.com", 19)).toBeNull();

    expect(filterSlashCommands("array").some((c) => c.id === "array")).toBe(true);
    expect(filterSlashCommands("mistake").some((c) => c.id === "mistake")).toBe(true);
    expect(filterSlashCommands("tree").some((c) => c.id === "tree")).toBe(true);
  });

  it("evaluates markdown writing shortcuts (#, ##, [], ```, ---, lists)", () => {
    expect(evaluateWritingShortcut("#", 1, 1, " ", true)).toEqual({
      type: "convert_to_heading",
      level: 1,
      remainingText: "",
    });
    expect(evaluateWritingShortcut("##", 2, 2, " ", true)).toEqual({
      type: "convert_to_heading",
      level: 2,
      remainingText: "",
    });
    expect(evaluateWritingShortcut("[]", 2, 2, " ", true)).toEqual({
      type: "convert_to_checklist",
      remainingText: "",
    });
    expect(evaluateWritingShortcut("intro\n[]", 8, 8, " ", true)?.type).toBe(
      "insert_inline_task",
    );
    expect(evaluateWritingShortcut("```python", 9, 9, "Enter", true)).toEqual({
      type: "convert_to_code",
      language: "python",
      mode: "replace",
    });
    expect(evaluateWritingShortcut("note\n```js", 10, 10, "Enter", true)).toMatchObject({
      type: "convert_to_code",
      language: "javascript",
      mode: "spawn_below",
    });
    expect(evaluateWritingShortcut("---", 3, 3, "Enter", true)).toEqual({
      type: "convert_to_divider",
      mode: "replace",
    });
    expect(evaluateWritingShortcut("- item", 6, 6, "Enter", true)).toMatchObject({
      type: "continue_list",
      nextContent: "- item\n- ",
    });
    expect(evaluateWritingShortcut("- ", 2, 2, "Enter", true)).toMatchObject({
      type: "exit_list",
      nextContent: "",
    });
    expect(evaluateWritingShortcut("1. first", 8, 8, "Enter", true)).toMatchObject({
      type: "continue_list",
      nextContent: "1. first\n2. ",
    });
    expect(formatCodeLineLabel(4, [4, 5, 6])).toBe("L4–L6");
    expect(formatCodeLineLabel(2, [2, 5])).toBe("L2,5");
    expect(formatCodeLineLabel(3, null)).toBe("L3");
  });

  it("opens slash menu in RichText note and converts empty note to Array / Heading", () => {
    const note = createNotebookBlock("richtext", { x: 80, y: 80 }) as RichTextBlock;
    note.content = "";
    let current: NotebookBlock[] = [note];
    const onExecuteDsaAction = vi.fn().mockReturnValue({ ok: true });

    const r = render(<div />);
    const renderLayer = () =>
      r.rerender(
        <NotebookCanvasLayer
          excalidrawAPI={null}
          blocks={current}
          onChangeBlocks={(next) => {
            current = next;
            renderLayer();
          }}
          onExecuteDsaAction={onExecuteDsaAction}
          ownerDocument={document}
          ownerWindow={window}
        />,
      );
    renderLayer();

    fireEvent.doubleClick(screen.getByTestId(`nb-block-richtext-${note.id}`));
    const ta = screen.getByTestId(`nb-richtext-input-${note.id}`) as HTMLTextAreaElement;

    fireEvent.change(ta, { target: { value: "/array", selectionStart: 6 } });
    expect(screen.getByTestId("nb-slash-menu")).toBeInTheDocument();
    fireEvent.keyDown(ta, { key: "Enter" });
    expect(onExecuteDsaAction).toHaveBeenCalledWith(
      "create_array",
      expect.objectContaining({ values: [2, 7, 11, 15] }),
    );

    expect(current).toHaveLength(0); // No invisible note remains under the new array.
    const write = (prefix: string) => {
      current = [{ ...note, content: "" }];
      renderLayer();
      fireEvent.doubleClick(screen.getByTestId(`nb-block-richtext-${note.id}`));
      const editor = screen.getByTestId(`nb-richtext-input-${note.id}`);
      fireEvent.change(editor, { target: { value: prefix, selectionStart: prefix.length } });
      fireEvent.keyDown(editor, { key: " " });
    };
    write("[]");
    const first = screen.getByPlaceholderText("Edge case or item…");
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: "Enter" });
    expect(screen.getAllByPlaceholderText("Edge case or item…")[1]).toHaveFocus();

    write("#");
    expect(current[0].kind).toBe("heading");
    expect((current[0] as HeadingBlock).level).toBe(1);
  });

  it("shows Convert to dropdown for selected array-like text and preserves the note", () => {
    const note = createNotebookBlock("richtext", { x: 80, y: 80 }) as RichTextBlock;
    note.content = "Try input [2, 7, 11, 15] here.";
    const onExecuteDsaAction = vi.fn().mockReturnValue({ ok: true });

    render(
      <NotebookCanvasLayer
        excalidrawAPI={null}
        blocks={[note]}
        onChangeBlocks={vi.fn()}
        onExecuteDsaAction={onExecuteDsaAction}
        ownerDocument={document}
        ownerWindow={window}
      />,
    );

    fireEvent.doubleClick(screen.getByTestId(`nb-block-richtext-${note.id}`));
    const ta = screen.getByTestId(`nb-richtext-input-${note.id}`) as HTMLTextAreaElement;
    ta.setSelectionRange(10, 24); // "[2, 7, 11, 15]"
    fireEvent.select(ta);

    fireEvent.click(screen.getByTestId("nb-selection-convert-btn"));
    fireEvent.click(screen.getByTestId("nb-selection-convert-linked_list"));
    expect(onExecuteDsaAction).toHaveBeenCalledWith(
      "create_linked_list",
      expect.objectContaining({ values: [2, 7, 11, 15] }),
    );
  });
});

describe("Section 16 — Multi-object section, drag-to-attach & multi-line code linking", () => {
  it("Shift+clicks multiple blocks to reveal Create Section pill and wraps them", () => {
    const h = createNotebookBlock("heading", { x: 100, y: 100 }) as HeadingBlock;
    h.text = "Brute force";
    const stk = createNotebookBlock("sticky", { x: 100, y: 180 }) as StickyNoteBlock;
    let current: NotebookBlock[] = [h, stk];

    const r = render(<div />);
    const renderLayer = () =>
      r.rerender(
        <NotebookCanvasLayer
          excalidrawAPI={null}
          blocks={current}
          onChangeBlocks={(next) => {
            current = next;
            renderLayer();
          }}
          ownerDocument={document}
          ownerWindow={window}
        />,
      );
    renderLayer();

    fireEvent.click(screen.getByTestId(`nb-block-heading-${h.id}`));
    expect(screen.queryByTestId("nb-create-section-pill")).toBeNull();

    fireEvent.click(screen.getByTestId(`nb-block-sticky-${stk.id}`), { shiftKey: true });
    fireEvent.click(screen.getByTestId("nb-create-section-pill"));
    fireEvent.change(screen.getByTestId("nb-create-section-input"), {
      target: { value: "Approach A" },
    });
    fireEvent.click(screen.getByTestId("nb-create-section-confirm"));

    const sec = current.find((b) => b.kind === "section") as SectionBlock;
    expect(sec).toBeDefined();
    expect(sec.title).toBe("Approach A");
    expect(sec.x).toBeLessThan(h.x);
    expect(sec.y).toBeLessThan(h.y);
  });

  it("detects nearby drag-to-attach candidates and empty-canvas hits cleanly", () => {
    const engine = new DsaStateEngine("nb", "p1");
    engine.createArray({ id: "arr", label: "nums", values: [1, 2, 3] });
    const fakeEls: any[] = [
      {
        id: "p_badge",
        x: 300,
        y: 120,
        width: 48,
        height: 24,
        isDeleted: false,
        customData: {
          dsaKind: "pointer",
          dsaSubRole: "badge_rect",
          dsaPointerId: "left",
          dsaPointerName: "left",
        },
      },
      {
        id: "el_0",
        x: 280,
        y: 160,
        width: 60,
        height: 48,
        isDeleted: false,
        customData: { dsaStructureId: "arr" },
      },
    ];

    const suggestion = findNearbyAttachSuggestion(
      { x: 360, y: 110, width: 200, height: 140 },
      "stk_1",
      [],
      engine.getSnapshot(),
      fakeEls,
      76,
    );
    expect(suggestion?.attachment).toEqual({
      kind: "pointer",
      pointerId: "left",
      pointerName: "left",
    });

    expect(hitTestExcalidrawElements({ x: 310, y: 175 }, fakeEls)).toBe(true);
    expect(hitTestExcalidrawElements({ x: 40, y: 40 }, fakeEls)).toBe(false);

    const sec = buildSectionAroundRects(
      [{ x: 100, y: 100, width: 200, height: 100 }],
      [],
      "Wrap",
      "blue",
      (p) => `${p}_1`,
    );
    expect(hitTestNonSectionBlocks({ x: 150, y: 66 }, [sec!])).toBe(true); // header (y=48..86)
    expect(hitTestNonSectionBlocks({ x: 150, y: 180 }, [sec!])).toBe(false); // empty interior
  });

  it("selects a range of code lines and links them to a checkpoint", () => {
    const engine = new DsaStateEngine("nb", "p1");
    engine.createArray({ id: "nums", label: "nums", values: [2, 7, 11] });
    const learning = new LearningSessionEngine();
    learning.recordCheckpoint({
      snapshot: engine.getSnapshot(),
      title: "Loop step",
    });

    const code = createNotebookBlock("code", { x: 40, y: 40 }) as CodeCanvasBlock;
    code.id = "c1";
    code.code = "line1\nline2\nline3\nline4\nline5";
    const onUpdateCheckpointStep = vi.fn();

    render(
      <NotebookCanvasLayer
        excalidrawAPI={null}
        blocks={[code]}
        dsaState={engine.getSnapshot()}
        learningSession={learning.getState()}
        onChangeBlocks={vi.fn()}
        onUpdateCheckpointStep={onUpdateCheckpointStep}
      />,
    );

    fireEvent.click(screen.getByTestId(`nb-code-ln-${code.id}-2`));
    fireEvent.click(screen.getByTestId(`nb-code-ln-${code.id}-4`), { shiftKey: true });

    expect(screen.getByTestId("nb-code-selection-bar")).toHaveTextContent("L2–L4 selected");
    fireEvent.click(screen.getByTestId("nb-code-selection-link-btn"));

    expect(onUpdateCheckpointStep).toHaveBeenCalledWith({
      stepIndex: 0,
      codeBlockId: code.id,
      codeLine: 2,
      codeLines: [2, 3, 4],
    });
  });

  it("triggers double-click empty canvas callback only on bare canvas", () => {
    const onDoubleClickEmptyCanvas = vi.fn();
    render(
      <div className="shared-whiteboard-canvas-root">
        <canvas className="excalidraw__canvas" width={800} height={600} />
        <NotebookCanvasLayer
          excalidrawAPI={null}
          blocks={[]}
          onChangeBlocks={vi.fn()}
          onDoubleClickEmptyCanvas={onDoubleClickEmptyCanvas}
          ownerDocument={document}
          ownerWindow={window}
        />
      </div>,
    );

    fireEvent.doubleClick(document.querySelector(".excalidraw__canvas")!, {
      clientX: 220,
      clientY: 180,
    });
    expect(onDoubleClickEmptyCanvas).toHaveBeenCalledWith({ x: 220, y: 180 });
  });
});
