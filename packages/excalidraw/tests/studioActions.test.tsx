import React from "react";

import { act, fireEvent } from "@testing-library/react";

import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { render } from "./test-utils";

describe("Studio canvas actions", () => {
  it("anchors wheel zoom at the event even without a preceding pointer move", async () => {
    const { container } = await render(<Excalidraw ui={false} />);
    const { h } = container.ownerDocument.defaultView!;
    const canvas = container.querySelector("canvas.interactive")!;
    const clientX = h.state.offsetLeft + 82;
    const clientY = h.state.offsetTop + 63;
    const sceneX = () => 82 / h.state.zoom.value - h.state.scrollX;
    const sceneY = () => 63 / h.state.zoom.value - h.state.scrollY;
    const origin = [sceneX(), sceneY()];
    const initialZoom = h.state.zoom.value;
    for (const deltaY of [-100, -100, 100, 100, 4, -10, 10, -4]) {
      const before = h.state.zoom.value;
      fireEvent.wheel(canvas, { ctrlKey: true, clientX, clientY, deltaY });
      expect(h.state.zoom.value).not.toBe(before);
      expect(sceneX()).toBeCloseTo(origin[0]);
      expect(sceneY()).toBeCloseTo(origin[1]);
    }
    expect(h.state.zoom.value).toBeCloseTo(initialZoom, 5);
  });

  it("duplicates a bound label independently and deletes only the copy", async () => {
    const { container } = await render(<Excalidraw ui={false} />);
    const { h } = container.ownerDocument.defaultView!;
    const [rect, label] = API.createTextContainer();
    API.setElements([rect, label]);
    API.setSelectedElements([rect]);
    act(() => h.app.api.executeCanvasAction("duplicateSelection"));
    const scene = h.app.api.getSceneElements();
    expect(scene).toHaveLength(4);
    const copy = scene.find(
      (el) => el.type === "rectangle" && el.id !== rect.id,
    )!;
    const copyLabel = scene.find(
      (el) => el.type === "text" && el.id !== label.id,
    )!;
    expect(copyLabel).toMatchObject({ containerId: copy.id });
    expect(copy.boundElements).toContainEqual({
      id: copyLabel.id,
      type: "text",
    });
    act(() => h.app.api.executeCanvasAction("deleteSelectedElements"));
    expect(h.app.api.getSceneElements().map((el) => el.id)).toEqual([
      rect.id,
      label.id,
    ]);
  });

  it("protects managed structures even in a mixed selection", async () => {
    const { container } = await render(<Excalidraw ui={false} />);
    const { h } = container.ownerDocument.defaultView!;
    const raw = API.createElement({ type: "rectangle" });
    const cell = {
      ...API.createElement({ type: "rectangle" }),
      customData: { isDsaMcp: true },
    };
    API.setElements([raw, cell]);
    API.setSelectedElements([raw, cell]);
    act(() => h.app.api.executeCanvasAction("deleteSelectedElements"));
    expect(h.app.api.getSceneElements()).toHaveLength(2);
  });
});
