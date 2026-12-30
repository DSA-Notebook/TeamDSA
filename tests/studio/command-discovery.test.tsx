import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DsaComponentPalette } from "../../codenora-app/src/dsa-mcp/DsaComponentPalette";
import { CATALOG_ITEMS } from "../../codenora-app/src/dsa-mcp/component-palette/catalog";
import { createNotebookBlock } from "../../codenora-app/src/notebook/notebookUtils";
import { createDefaultPage } from "../../codenora-app/src/platform/storage/notebookStore";
import { buildCommandPaletteItems } from "../../codenora-app/src/shell/app-shell/buildCommandPaletteItems";
import { UnifiedCommandPalette } from "../../codenora-app/src/studio/UnifiedCommandPalette";

function openCommands() {
  const active = createDefaultPage("book", "Notes");
  const other = createDefaultPage("book", "Graph traversal", 1);
  const note = createNotebookBlock("richtext", { x: 0, y: 0 });
  const code = createNotebookBlock("code", { x: 0, y: 0 });
  if (note.kind !== "richtext" || code.kind !== "code") {
    throw Error("Invalid blocks");
  }
  note.content = "My note\nUnpersisted changes";
  code.code = "def run():\n    expand_frontier()";
  active.notebookBlocks = [{ ...note, content: "Stale content" }];
  other.notebookBlocks = [code];
  const insertComponent = vi.fn();
  const handleNavigateToBlock = vi.fn();
  const switchPage = vi.fn();
  const handleInsertNotebookBlock = vi.fn();
  const commands = buildCommandPaletteItems({
    activeNotebook: {
      id: "book",
      title: "DSA",
      ownerType: "guest",
      createdAt: 0,
      updatedAt: 0,
      activePageId: active.id,
      pages: [active, other],
    },
    activePageId: active.id,
    notebookBlocks: [note],
    handleNavigateToBlock,
    dsaMcpStatus: { dsaState: null },
    standaloneApi: null,
    insertComponent,
    startWriting: vi.fn(),
    handleInsertNotebookBlock,
    handleInsertNotebookTemplate: vi.fn(),
    switchPageRef: { current: switchPage },
    isOutlineOpen: false,
    isPaletteOpen: false,
    isVarPanelOpen: false,
    appTheme: "light",
    setAppTheme: vi.fn(),
    gridModeEnabled: false,
    setGridModeEnabled: vi.fn(),
    objectsSnapModeEnabled: false,
    setObjectsSnapModeEnabled: vi.fn(),
    setIsVarPanelOpen: vi.fn(),
    setIsOutlineOpen: vi.fn(),
    setIsPaletteOpen: vi.fn(),
    setIsShortcutsOpen: vi.fn(),
  });
  const onClose = vi.fn();
  render(
    <UnifiedCommandPalette commands={commands} isOpen onClose={onClose} />,
  );
  const input = screen.getByRole("combobox");
  const run = (value: string) => {
    fireEvent.change(input, { target: { value } });
    fireEvent.keyDown(input, { key: "Enter" });
  };
  return {
    commands,
    insertComponent,
    handleInsertNotebookBlock,
    handleNavigateToBlock,
    switchPage,
    onClose,
    run,
    active,
    other,
    note,
    code,
  };
}

describe("Editor discovery", () => {
  it("offers the entire Insert catalog, explains missing pointer targets and executes the closest match", () => {
    const {
      commands,
      insertComponent,
      handleInsertNotebookBlock,
      run,
      onClose,
    } = openCommands();
    for (const item of CATALOG_ITEMS) {
      expect(
        commands.find((command) => command.label === item.label)?.disabled,
      ).toBe(item.kind === "pointer");
    }
    run("pointer");
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText("Add a structure or node first")).toBeVisible();
    run("trie");
    expect(insertComponent).toHaveBeenCalledWith("assemble_structure", {
      template: "trie",
      words: ["cat", "car", "dog"],
    });
    run("mistake");
    expect(handleInsertNotebookBlock).toHaveBeenCalledWith("sticky", {
      preset: "mistake",
    });
  });

  it("uses live note content and navigates to code and pages elsewhere in this notebook", () => {
    const {
      run,
      handleNavigateToBlock,
      active,
      note,
      other,
      code,
      switchPage,
    } = openCommands();
    run("stale content");
    expect(handleNavigateToBlock).not.toHaveBeenCalled();
    run("unpersisted");
    expect(handleNavigateToBlock).toHaveBeenLastCalledWith(active.id, note.id);
    run("expand_frontier");
    expect(handleNavigateToBlock).toHaveBeenLastCalledWith(other.id, code.id);
    run("graph traversal");
    expect(switchPage).toHaveBeenCalledWith(other.id);
  });

  it("keeps successful inserts available across tabs and omits failed attempts", () => {
    const insert = vi.fn().mockReturnValue({ ok: true });
    render(
      <DsaComponentPalette
        isOpen
        dsaState={null}
        onToggleOpen={vi.fn()}
        onExecuteAction={insert}
      />,
    );
    fireEvent.click(screen.getByTestId("palette-add-pointer"));
    expect(screen.queryByRole("group", { name: "Recent tools" })).toBeNull();
    fireEvent.click(screen.getByTestId("palette-add-array"));
    fireEvent.click(screen.getByRole("button", { name: "Notes & Code" }));
    const recent = screen.getByRole("group", { name: "Recent tools" });
    fireEvent.click(within(recent).getByRole("button", { name: "Array" }));
    expect(insert).toHaveBeenCalledTimes(2);
    expect(within(recent).getAllByRole("button")).toHaveLength(1);
  });
});
