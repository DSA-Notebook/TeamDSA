import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NotebookCanvasLayer } from "../../codenora-app/src/notebook/NotebookCanvasLayer";
import { NotebookOutlineSidebar } from "../../codenora-app/src/notebook/NotebookOutlineSidebar";
import { createNotebookBlock } from "../../codenora-app/src/notebook/notebookUtils";
import { DsaComponentPalette } from "../../codenora-app/src/dsa-mcp/DsaComponentPalette";

describe("Notebook panels", () => {
  it("focuses a new writing draft and discards an untouched draft on escape", () => {
    const draft = createNotebookBlock("richtext", { x: 0, y: 0 });
    if (draft.kind !== "richtext") throw Error("Expected a text note");
    draft.content = "";
    const change = vi.fn();
    render(
      <NotebookCanvasLayer
        excalidrawAPI={null}
        blocks={[draft]}
        writingId={draft.id}
        onChangeBlocks={change}
        ownerDocument={document}
        ownerWindow={window}
      />,
    );
    const editor = screen.getByRole("textbox");
    expect(editor).toHaveFocus();
    fireEvent.keyDown(editor, { key: "Escape" });
    expect(change).toHaveBeenLastCalledWith([]);
  });

  it("folds a section in the outline without changing its canvas and finds checklist items", () => {
    const section = createNotebookBlock("section", { x: 0, y: 0 });
    const checklist = createNotebookBlock("checklist", { x: 20, y: 60 });
    const onFocusBlock = vi.fn();
    render(
      <NotebookOutlineSidebar
        isOpen
        onToggleOpen={vi.fn()}
        notebookTitle="Revision"
        pages={[
          {
            id: "p",
            lessonId: "n",
            name: "Page",
            orderIndex: 0,
            elements: [],
            createdAt: 0,
            updatedAt: 0,
          },
        ]}
        activePageId="p"
        blocks={[section, checklist]}
        onFocusBlock={onFocusBlock}
        onSelectPage={vi.fn()}
        onAddPage={vi.fn()}
      />,
    );
    const id = "outline-item-" + checklist.id;
    expect(screen.getByTestId(id)).toBeVisible();
    fireEvent.click(screen.getByLabelText(/Hide notes in/));
    expect(screen.queryByTestId(id)).toBeNull();
    expect(onFocusBlock).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId("notebook-outline-search"), {
      target: { value: "empty input" },
    });
    fireEvent.click(screen.getByTestId(id));
    expect(onFocusBlock).toHaveBeenCalledWith(checklist);
  });

  it("searches variable tools from the notes tab and resets the query on category change", () => {
    render(
      <DsaComponentPalette
        isOpen
        onToggleOpen={vi.fn()}
        dsaState={null}
        onExecuteAction={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId("palette-tab-notes"));
    const input = screen.getByTestId("palette-search-input");
    fireEvent.change(input, { target: { value: "code" } });
    expect(
      screen.getByTestId("palette-notes").firstElementChild,
    ).toHaveTextContent("Code block");
    fireEvent.change(input, { target: { value: "variable" } });
    expect(screen.getByTestId("palette-add-variable")).toBeVisible();
    fireEvent.click(screen.getByTestId("palette-tab-patterns"));
    expect(input).toHaveValue("");
    expect(screen.getByTestId("palette-pattern-two-pointers")).toBeVisible();
  });
});
