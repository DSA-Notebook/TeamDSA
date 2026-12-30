import { CaptureUpdateAction } from "@excalidraw/element";
import React from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  act,
  fireEvent,
  render,
} from "../../packages/excalidraw/tests/test-utils";
import { API } from "../../packages/excalidraw/tests/helpers/api";
import { Excalidraw } from "../../packages/excalidraw";
import { NotebookCanvasLayer } from "../../codenora-app/src/notebook/NotebookCanvasLayer";
import { createNotebookBlock } from "../../codenora-app/src/notebook/notebookUtils";
import { useUnifiedHistory } from "../../codenora-app/src/notebook/useUnifiedHistory";

async function setup(managed = false) {
  const note = createNotebookBlock("richtext", { x: 150, y: 50 });
  let history!: ReturnType<typeof useUnifiedHistory>;
  function Harness() {
    const [api, setApi] = React.useState<ExcalidrawImperativeAPI | null>(null);
    const [blocks, setBlocks] = React.useState([note]);
    history = useUnifiedHistory({
      scopeKey: "page",
      excalidrawAPI: api,
      applyDsa: () => {},
      applyBlocks: setBlocks,
    });
    return (
      <>
        <Excalidraw ui={false} onExcalidrawAPI={setApi} />
        <NotebookCanvasLayer
          blocks={blocks}
          history={history}
          excalidrawAPI={api}
          onChangeBlocks={(next) => {
            history.recordBlocks(blocks, next);
            setBlocks(next);
          }}
        />
      </>
    );
  }
  const r = await render(<Harness />);
  const doc = r.container.ownerDocument;
  const h = doc.defaultView!.h;
  const rect = {
    ...API.createElement({
      type: "rectangle",
      x: 20,
      y: 30,
      width: 60,
      height: 80,
    }),
    customData: { isDsaMcp: managed },
  };
  act(() => {
    h.app.api.updateScene({
      elements: [rect],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  });
  API.setSelectedElements([rect]);
  act(() =>
    h.setState({
      selectionElement: { ...rect, type: "selection", width: 560, height: 350 },
    }),
  );
  act(() => h.setState({ selectionElement: null }));
  expect(r.getByText("2 selected")).toBeTruthy();
  return {
    r,
    doc,
    api: h.app.api,
    undo: () =>
      act(() => {
        history.undo();
      }),
    redo: () =>
      act(() => {
        history.redo();
      }),
    notes: () => r.container.querySelectorAll("[data-notebook-block]"),
  };
}

describe("Mixed canvas and notebook selection", () => {
  it("deletes and restores both layers in one history step, dismissing Undo", async () => {
    const { r, doc, api, undo, redo, notes } = await setup();
    fireEvent.keyDown(doc, { key: "Delete" });
    expect(notes()).toHaveLength(0);
    expect(api.getSceneElements()).toHaveLength(0);
    expect(r.getByText("2 items deleted")).toBeTruthy();
    undo();
    expect(notes()).toHaveLength(1);
    expect(api.getSceneElements()).toHaveLength(1);
    expect(r.queryByTestId("nb-undo-delete")).toBeNull();
    redo();
    expect(notes()).toHaveLength(0);
    expect(api.getSceneElements()).toHaveLength(0);
  });
  it("duplicates, locks and pastes the entire selection", async () => {
    const { r, doc, api, notes, undo } = await setup();
    fireEvent.click(r.getByText("Lock"));
    expect(api.getSceneElements()[0].locked).toBe(true);
    fireEvent.keyDown(doc, { key: "Delete" });
    expect(notes()).toHaveLength(1);
    fireEvent.click(r.getByText("Unlock"));
    fireEvent.keyDown(doc, { key: "c", ctrlKey: true });
    fireEvent.keyDown(doc, { key: "v", ctrlKey: true });
    expect(notes()).toHaveLength(2);
    expect(api.getSceneElements()).toHaveLength(2);
    fireEvent.click(r.getByText("Duplicate"));
    expect(notes()).toHaveLength(3);
    expect(api.getSceneElements()).toHaveLength(3);
    undo();
    expect(notes()).toHaveLength(2);
    expect(api.getSceneElements()).toHaveLength(2);
  });
  it("moves both layers from the note and undoes together", async () => {
    const { doc, api, notes, undo } = await setup();
    fireEvent.pointerDown(notes()[0], { button: 0, clientX: 160, clientY: 60 });
    fireEvent.pointerMove(doc, { clientX: 190, clientY: 90 });
    fireEvent.pointerUp(doc);
    expect(api.getSceneElements()[0].x).toBe(50);
    expect((notes()[0] as HTMLElement).style.left).toBe("180px");
    undo();
    expect(api.getSceneElements()[0].x).toBe(20);
    expect((notes()[0] as HTMLElement).style.left).toBe("150px");
  });
  it("protects managed elements and notes from a partial delete", async () => {
    const { r, doc, api, notes } = await setup(true);
    fireEvent.keyDown(doc, { key: "Delete" });
    expect(notes()).toHaveLength(1);
    expect(api.getSceneElements()).toHaveLength(1);
    expect(r.queryByTestId("nb-multi-delete-btn")).toBeNull();
  });
});
