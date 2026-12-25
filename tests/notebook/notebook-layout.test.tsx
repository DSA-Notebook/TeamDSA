import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { NotebookCanvasLayer } from "../../codenora-app/src/notebook/NotebookCanvasLayer";
import { blockBounds, pageBounds, revealNotebookArea } from "../../codenora-app/src/notebook/notebookLayout";
import { buildNotebookTemplate } from "../../codenora-app/src/notebook/notebookTemplates";
import { createNotebookBlock, getBlocksInsideSection } from "../../codenora-app/src/notebook/notebookUtils";

describe("Notebook navigation", () => {
  it("frames the template on desktop and leads with the problem on phones", () => {
    const blocks = buildNotebookTemplate("problem_sheet");
    const desktop = pageBounds(blocks, 1280);
    expect(pageBounds(blocks, 390)).toEqual(blockBounds(blocks[0]));
    for (const block of blocks) {
      expect(desktop.x + desktop.width).toBeGreaterThanOrEqual(block.x + block.width);
      expect(desktop.y + desktop.height).toBeGreaterThanOrEqual(block.y + blockBounds(block).height);
    }
  });

  it("keeps the current zoom when panning to a clipped note and leaves visible notes alone", () => {
    const setViewport = vi.fn();
    const api = {
      getAppState: () => ({ width: 1280, height: 720, scrollY: -200, scrollX: 0, zoom: { value: 0.8 } }),
      setViewport,
    } as unknown as ExcalidrawImperativeAPI;
    const target = { x: 400, y: 400, width: 320, height: 180 };
    revealNotebookArea(api, target);
    expect(setViewport).not.toHaveBeenCalled();
    revealNotebookArea(api, { ...target, y: 900 });
    expect(setViewport).toHaveBeenCalledWith(expect.objectContaining({ fit: "none" }));
    revealNotebookArea(api, target, { force: true, outline: true });
    expect(setViewport).toHaveBeenLastCalledWith(expect.objectContaining({
      offsets: expect.objectContaining({ left: 386 }),
    }));
  });

  it("keeps duplicated section children separate when the original collapses", () => {
    const section = createNotebookBlock("section", { x: 0, y: 0 });
    const child = createNotebookBlock("richtext", { x: 80, y: 90 });
    const onChangeBlocks = vi.fn();
    const layer = render(<NotebookCanvasLayer blocks={[section, child]}
      onChangeBlocks={onChangeBlocks} excalidrawAPI={null} />);
    fireEvent.click(screen.getByTitle("Duplicate section"));
    const blocks = onChangeBlocks.mock.calls[0][0];
    expect(getBlocksInsideSection(blocks, section.id)).toEqual([child]);
    expect(getBlocksInsideSection(blocks, blocks[2].id)).toEqual([blocks[3]]);
    layer.rerender(<NotebookCanvasLayer blocks={[{ ...section, collapsed: true }, ...blocks.slice(1)]}
      onChangeBlocks={onChangeBlocks} excalidrawAPI={null} />);
    expect(screen.queryByTestId("nb-block-richtext-" + child.id)).toBeNull();
    expect(screen.getByTestId("nb-block-richtext-" + blocks[3].id)).toBeInTheDocument();
  });

  it("can recover the final deleted note without losing its contents", () => {
    const note = createNotebookBlock("checklist", { x: 10, y: 24 });
    function Page() {
      const [blocks, setBlocks] = React.useState([note]);
      return <NotebookCanvasLayer blocks={blocks} onChangeBlocks={setBlocks} excalidrawAPI={null} />;
    }
    render(<Page />);
    const id = "nb-block-checklist-" + note.id;
    const text = screen.getByTestId(id).textContent;
    fireEvent.click(screen.getByTitle("Delete checklist"));
    expect(screen.queryByTestId(id)).toBeNull();
    fireEvent.click(screen.getByTestId("nb-undo-delete"));
    expect(screen.getByTestId(id).textContent).toBe(text);
  });
});
