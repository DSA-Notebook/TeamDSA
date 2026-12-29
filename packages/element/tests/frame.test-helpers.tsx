import { Excalidraw } from "@excalidraw/excalidraw";
import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import { Keyboard, Pointer } from "@excalidraw/excalidraw/tests/helpers/ui";
import { render } from "@excalidraw/excalidraw/tests/test-utils";

import type { ExcalidrawElement } from "../src/types";

const { h } = window;
export const mouse = new Pointer("mouse");

export type ElementType = string;

export interface FrameTestFixtures {
  frame: ExcalidrawElement;
  rect1: ExcalidrawElement;
  rect2: ExcalidrawElement;
  rect3: ExcalidrawElement;
  rect4: ExcalidrawElement;
  text: ExcalidrawElement;
  arrow: ExcalidrawElement;
}

export const assertOrder = (
  els: readonly { type: ElementType }[],
  order: ElementType[],
) => {
  expect(els.map((el) => el.type)).toEqual(order);
};

export const reorderElements = <T extends { type: ElementType }>(
  els: readonly T[],
  order: ElementType[],
) => {
  return order.reduce((acc: T[], el) => {
    acc.push(els.find((e) => e.type === el)!);
    return acc;
  }, []);
};

export function resizeFrameOverElement(
  frame: ExcalidrawElement,
  element: ExcalidrawElement,
) {
  mouse.clickAt(0, 0);
  mouse.downAt(frame.x + frame.width, frame.y + frame.height);
  mouse.moveTo(
    element.x + element.width + 50,
    element.y + element.height + 50,
  );
  mouse.up();
}

export function dragElementIntoFrame(
  frame: ExcalidrawElement,
  element: ExcalidrawElement,
) {
  mouse.clickAt(element.x, element.y);
  mouse.downAt(element.x + element.width / 2, element.y + element.height / 2);
  mouse.moveTo(frame.x + frame.width / 2, frame.y + frame.height / 2);
  mouse.up();
}

export function selectElementAndDuplicate(
  element: ExcalidrawElement,
  moveTo: [number, number] = [element.x + 25, element.y + 25],
) {
  const [x, y] = [
    element.x + element.width / 2,
    element.y + element.height / 2,
  ];

  Keyboard.withModifierKeys({ alt: true }, () => {
    mouse.downAt(x, y);
    mouse.moveTo(moveTo[0], moveTo[1]);
    mouse.up();
  });
}

export function expectEqualIds(expected: ExcalidrawElement[]) {
  expect(h.elements.map((x) => x.id)).toEqual(expected.map((x) => x.id));
}

export const setupFrameTest = async (): Promise<FrameTestFixtures> => {
  await render(<Excalidraw />);

  const frame = API.createElement({
    id: "id0",
    type: "frame",
    x: 0,
    width: 150,
  });
  const rect1 = API.createElement({
    id: "id1",
    type: "rectangle",
    x: -1000,
  });
  const rect2 = API.createElement({
    id: "id2",
    type: "rectangle",
    x: 200,
    width: 50,
  });
  const rect3 = API.createElement({
    id: "id3",
    type: "rectangle",
    x: 400,
    width: 50,
  });
  const rect4 = API.createElement({
    id: "id4",
    type: "rectangle",
    x: 1000,
    width: 50,
  });
  const text = API.createElement({
    id: "id5",
    type: "text",
    x: 100,
  });
  const arrow = API.createElement({
    id: "id6",
    type: "arrow",
    x: 100,
    boundElements: [{ id: text.id, type: "text" }],
  });

  return { frame, rect1, rect2, rect3, rect4, text, arrow };
};

export const registerCommonFrameTestCases = async (
  func: typeof resizeFrameOverElement | typeof dragElementIntoFrame,
  getFixtures: () => FrameTestFixtures,
) => {
  describe.skip("when frame is in a layer below", async () => {
    it("should add an element", async () => {
      const { frame, rect2 } = getFixtures();
      API.setElements([frame, rect2]);

      func(frame, rect2);

      expect(h.elements[0].frameId).toBe(frame.id);
      expectEqualIds([rect2, frame]);
    });

    it("should add elements", async () => {
      const { frame, rect2, rect3 } = getFixtures();
      API.setElements([frame, rect2, rect3]);

      func(frame, rect2);
      func(frame, rect3);

      expect(rect2.frameId).toBe(frame.id);
      expect(rect3.frameId).toBe(frame.id);
      expectEqualIds([rect2, rect3, frame]);
    });

    it("should add elements when there are other other elements in between", async () => {
      const { frame, rect1, rect2, rect3, rect4 } = getFixtures();
      API.setElements([frame, rect1, rect2, rect4, rect3]);

      func(frame, rect2);
      func(frame, rect3);

      expect(rect2.frameId).toBe(frame.id);
      expect(rect3.frameId).toBe(frame.id);
      expectEqualIds([rect2, rect3, frame, rect1, rect4]);
    });

    it("should add elements when there are other elements in between and the order is reversed", async () => {
      const { frame, rect1, rect2, rect3, rect4 } = getFixtures();
      API.setElements([frame, rect3, rect4, rect2, rect1]);

      func(frame, rect2);
      func(frame, rect3);

      expect(rect2.frameId).toBe(frame.id);
      expect(rect3.frameId).toBe(frame.id);
      expectEqualIds([rect2, rect3, frame, rect4, rect1]);
    });
  });

  describe.skip("when frame is in a layer above", async () => {
    it("should add an element", async () => {
      const { frame, rect2 } = getFixtures();
      API.setElements([rect2, frame]);

      func(frame, rect2);

      expect(h.elements[0].frameId).toBe(frame.id);
      expectEqualIds([rect2, frame]);
    });

    it("should add elements", async () => {
      const { frame, rect2, rect3 } = getFixtures();
      API.setElements([rect2, rect3, frame]);

      func(frame, rect2);
      func(frame, rect3);

      expect(rect2.frameId).toBe(frame.id);
      expect(rect3.frameId).toBe(frame.id);
      expectEqualIds([rect3, rect2, frame]);
    });

    it("should add elements when there are other other elements in between", async () => {
      const { frame, rect1, rect2, rect3, rect4 } = getFixtures();
      API.setElements([rect1, rect2, rect4, rect3, frame]);

      func(frame, rect2);
      func(frame, rect3);

      expect(rect2.frameId).toBe(frame.id);
      expect(rect3.frameId).toBe(frame.id);
      expectEqualIds([rect1, rect4, rect3, rect2, frame]);
    });

    it("should add elements when there are other elements in between and the order is reversed", async () => {
      const { frame, rect1, rect2, rect3, rect4 } = getFixtures();
      API.setElements([rect3, rect4, rect2, rect1, frame]);

      func(frame, rect2);
      func(frame, rect3);

      expect(rect2.frameId).toBe(frame.id);
      expect(rect3.frameId).toBe(frame.id);
      expectEqualIds([rect4, rect1, rect3, rect2, frame]);
    });
  });

  describe("when frame is in an inner layer", async () => {
    it.skip("should add elements", async () => {
      const { frame, rect2, rect3 } = getFixtures();
      API.setElements([rect2, frame, rect3]);

      func(frame, rect2);
      func(frame, rect3);

      expect(rect2.frameId).toBe(frame.id);
      expect(rect3.frameId).toBe(frame.id);
      expectEqualIds([rect2, rect3, frame]);
    });

    it.skip("should add elements when there are other other elements in between", async () => {
      const { frame, rect1, rect2, rect3, rect4 } = getFixtures();
      API.setElements([rect2, rect1, frame, rect4, rect3]);

      func(frame, rect2);
      func(frame, rect3);

      expect(rect2.frameId).toBe(frame.id);
      expect(rect3.frameId).toBe(frame.id);
      expectEqualIds([rect1, rect2, rect3, frame, rect4]);
    });

    it.skip("should add elements when there are other elements in between and the order is reversed", async () => {
      const { frame, rect1, rect2, rect3, rect4 } = getFixtures();
      API.setElements([rect3, rect4, frame, rect2, rect1]);

      func(frame, rect2);
      func(frame, rect3);

      expect(rect2.frameId).toBe(frame.id);
      expect(rect3.frameId).toBe(frame.id);
      expectEqualIds([rect4, rect3, rect2, frame, rect1]);
    });
  });
};
