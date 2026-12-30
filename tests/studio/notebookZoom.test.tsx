import React from "react";
import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { NotebookCanvasLayer } from "../../codenora-app/src/notebook/NotebookCanvasLayer";
import { visibleBlockBounds } from "../../codenora-app/src/notebook/notebookLayout";
import { createNotebookBlock } from "../../codenora-app/src/notebook/notebookUtils";

it("routes zoom once to the local board while preserving normal editor scroll", () => {
  const other = vi.fn();
  const zoom = vi.fn((event: Event) => event.preventDefault());
  const { container } = render(
    <>
      <canvas className="excalidraw__canvas interactive" onWheel={other} />
      <div className="shared-whiteboard-canvas-root">
        <canvas
          className="excalidraw__canvas interactive"
          ref={(el) => el?.addEventListener("wheel", zoom)}
        />
        <NotebookCanvasLayer
          blocks={[createNotebookBlock("sticky", { x: 0, y: 0 })]}
          onChangeBlocks={vi.fn()}
          excalidrawAPI={null}
        />
      </div>
    </>,
  );
  const body = container.querySelector(".nb-sticky-body")!;
  fireEvent.doubleClick(body);
  const editor = body.querySelector("textarea")!;
  expect(fireEvent.wheel(editor, { deltaY: 10 })).toBe(true);
  expect(zoom).not.toHaveBeenCalled();
  for (const modifier of ["ctrlKey", "metaKey"]) {
    const wheel = {
      cancelable: true,
      [modifier]: true,
      clientX: 43,
      clientY: 52,
      deltaY: -5,
    };
    expect(fireEvent.wheel(editor, wheel)).toBe(false);
    expect(zoom.mock.calls[zoom.mock.calls.length - 1]?.[0]).toMatchObject(
      wheel,
    );
  }
  expect(zoom).toHaveBeenCalledTimes(2);
  expect(other).not.toHaveBeenCalled();
});

it("fits the measured scene height and skips unmounted collapsed children", () => {
  const note = createNotebookBlock("sticky", { x: 50, y: 80 });
  const hidden = createNotebookBlock("richtext", { x: 20, y: 750 });
  const { container } = render(
    <div data-notebook-block={note.id} style={{ transform: "scale(0.3)" }} />,
  );
  Object.defineProperty(container.firstChild, "offsetHeight", { value: 553 });
  expect(visibleBlockBounds([note, hidden], container)).toEqual([
    { x: note.x, y: note.y, width: note.width, height: 553 },
  ]);
});
