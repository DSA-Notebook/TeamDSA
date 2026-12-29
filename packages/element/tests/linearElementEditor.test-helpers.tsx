import { pointCenter, pointFrom } from "@excalidraw/math";
import { vi } from "vitest";

import { KEYS, reseed } from "@excalidraw/common";

import { Excalidraw } from "@excalidraw/excalidraw";
import * as InteractiveCanvas from "@excalidraw/excalidraw/renderer/interactiveScene";
import * as StaticScene from "@excalidraw/excalidraw/renderer/staticScene";
import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import { Keyboard, Pointer } from "@excalidraw/excalidraw/tests/helpers/ui";
import {
  fireEvent,
  render,
  unmountComponent,
} from "@excalidraw/excalidraw/tests/test-utils";

import type { GlobalPoint } from "@excalidraw/math";

import { getBoundTextMaxWidth, wrapText } from "../src";

import type {
  ExcalidrawElement,
  ExcalidrawLinearElement,
  ExcalidrawTextElementWithContainer,
  FontString,
  NonDeletedExcalidrawElement,
} from "../src/types";

export const renderInteractiveScene = vi.spyOn(
  InteractiveCanvas,
  "renderInteractiveScene",
);
export const renderStaticScene = vi.spyOn(StaticScene, "renderStaticScene");

export const { h } = window;
export const font = "20px Cascadia, width: Segoe UI Emoji" as FontString;

export const p1 = pointFrom<GlobalPoint>(20, 20);
export const p2 = pointFrom<GlobalPoint>(60, 20);
export const midpoint = pointCenter<GlobalPoint>(p1, p2);
export const delta = 50;
export const mouse = new Pointer("mouse");

export const DEFAULT_TEXT = "Online whiteboard collaboration made easy";

export const createTwoPointerLinearElement = (
  type: ExcalidrawLinearElement["type"],
  roundness: ExcalidrawElement["roundness"] = null,
  roughness: ExcalidrawLinearElement["roughness"] = 0,
) => {
  const line = API.createElement({
    x: p1[0],
    y: p1[1],
    width: p2[0] - p1[0],
    height: 0,
    type,
    roughness,
    points: [pointFrom(0, 0), pointFrom(p2[0] - p1[0], p2[1] - p1[1])],
    roundness,
  });
  API.setElements([line]);

  mouse.clickAt(p1[0], p1[1]);
  return line;
};

export const createThreePointerLinearElement = (
  type: ExcalidrawLinearElement["type"],
  roundness: ExcalidrawElement["roundness"] = null,
  roughness: ExcalidrawLinearElement["roughness"] = 0,
) => {
  //dragging line from midpoint
  const p3 = [midpoint[0] + delta - p1[0], midpoint[1] + delta - p1[1]];
  const line = API.createElement({
    x: p1[0],
    y: p1[1],
    width: p3[0] - p1[0],
    height: 0,
    type,
    roughness,
    points: [
      pointFrom(0, 0),
      pointFrom(p3[0], p3[1]),
      pointFrom(p2[0] - p1[0], p2[1] - p1[1]),
    ],
    roundness,
  });
  h.app.scene.mutateElement(line, { points: line.points });
  API.setElements([line]);
  mouse.clickAt(p1[0], p1[1]);
  return line;
};

export const enterLineEditingMode = (
  line: ExcalidrawLinearElement,
  selectProgrammatically = false,
) => {
  if (selectProgrammatically) {
    API.setSelectedElements([line] as NonDeletedExcalidrawElement[]);
  } else {
    mouse.clickAt(p1[0], p1[1]);
  }
  Keyboard.withModifierKeys({ ctrl: true }, () => {
    Keyboard.keyPress(KEYS.ENTER);
  });
  expect(h.state.selectedLinearElement?.isEditing).toBe(true);
  expect(h.state.selectedLinearElement?.elementId).toEqual(line.id);
};

export const createBoundTextElement = (
  text: string,
  container: ExcalidrawLinearElement,
) => {
  const textElement = API.createElement({
    type: "text",
    x: 0,
    y: 0,
    text: wrapText(text, font, getBoundTextMaxWidth(container, null)),
    containerId: container.id,
    width: 30,
    height: 20,
  }) as ExcalidrawTextElementWithContainer;

  container = {
    ...container,
    boundElements: (container.boundElements || []).concat({
      type: "text",
      id: textElement.id,
    }),
  };

  const elements: ExcalidrawElement[] = [];
  h.elements.forEach((element) => {
    if (element.id === container.id) {
      elements.push(container);
    } else {
      elements.push(element);
    }
  });
  const updatedTextElement = { ...textElement, originalText: text };
  API.setElements([...elements, updatedTextElement]);
  return { textElement: updatedTextElement, container };
};

export const createLinearEditorTestEnv = () => {
  let container: HTMLElement;
  let interactiveCanvas: HTMLCanvasElement;

  const beforeEachSetup = async () => {
    unmountComponent();
    localStorage.clear();
    renderInteractiveScene.mockClear();
    renderStaticScene.mockClear();
    reseed(7);
    const comp = await render(<Excalidraw handleKeyboardGlobally={true} />);
    h.state.width = 1000;
    h.state.height = 1000;
    container = comp.container;
    interactiveCanvas = container.querySelector("canvas.interactive")!;
    return { container, interactiveCanvas };
  };

  const drag = (startPoint: GlobalPoint, endPoint: GlobalPoint) => {
    fireEvent.pointerDown(interactiveCanvas, {
      clientX: startPoint[0],
      clientY: startPoint[1],
    });
    fireEvent.pointerMove(interactiveCanvas, {
      clientX: endPoint[0],
      clientY: endPoint[1],
    });
    fireEvent.pointerUp(interactiveCanvas, {
      clientX: endPoint[0],
      clientY: endPoint[1],
    });
  };

  const deletePoint = (point: GlobalPoint) => {
    fireEvent.pointerDown(interactiveCanvas, {
      clientX: point[0],
      clientY: point[1],
    });
    fireEvent.pointerUp(interactiveCanvas, {
      clientX: point[0],
      clientY: point[1],
    });
    Keyboard.keyPress(KEYS.DELETE);
  };

  return {
    beforeEachSetup,
    getContainer: () => container,
    getInteractiveCanvas: () => interactiveCanvas,
    drag,
    deletePoint,
  };
};
