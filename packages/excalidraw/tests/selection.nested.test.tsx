import React from "react";
import { arrayToMap, reseed } from "@excalidraw/common";
import { getElementsWithinSelection } from "@excalidraw/element";
import { Excalidraw } from "../index";
import { API } from "./helpers/api";
import { Keyboard, Pointer } from "./helpers/ui";
import { render, assertSelectedElements, unmountComponent } from "./test-utils";

unmountComponent();

beforeEach(() => {
  localStorage.clear();
  reseed(7);
});

const { h } = window;

const mouse = new Pointer("mouse");

describe("inner box-selection", () => {
  beforeEach(async () => {
    await render(<Excalidraw />);
  });
  it("selecting elements visually nested inside another", async () => {
    const rect1 = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 300,
      height: 300,
      backgroundColor: "red",
      fillStyle: "solid",
    });
    const rect2 = API.createElement({
      type: "rectangle",
      x: 50,
      y: 50,
      width: 50,
      height: 50,
    });
    const rect3 = API.createElement({
      type: "rectangle",
      x: 150,
      y: 150,
      width: 50,
      height: 50,
    });
    API.setElements([rect1, rect2, rect3]);
    Keyboard.withModifierKeys({ ctrl: true }, () => {
      mouse.downAt(40, 40);
      mouse.move(-1000, -1000);
      mouse.moveTo(290, 290);
      mouse.up();

      assertSelectedElements([rect2.id, rect3.id]);
    });
  });

  it("selecting grouped elements visually nested inside another", async () => {
    const rect1 = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 300,
      height: 300,
      backgroundColor: "red",
      fillStyle: "solid",
    });
    const rect2 = API.createElement({
      type: "rectangle",
      x: 50,
      y: 50,
      width: 50,
      height: 50,
      groupIds: ["A"],
    });
    const rect3 = API.createElement({
      type: "rectangle",
      x: 150,
      y: 150,
      width: 50,
      height: 50,
      groupIds: ["A"],
    });
    API.setElements([rect1, rect2, rect3]);

    Keyboard.withModifierKeys({ ctrl: true }, () => {
      mouse.downAt(40, 40);
      mouse.move(-1000, -1000);
      mouse.moveTo(rect2.x + rect2.width + 10, rect2.y + rect2.height + 10);
      mouse.up();

      assertSelectedElements([rect1.id]);
      expect(h.state.selectedGroupIds).toEqual({});
    });

    Keyboard.withModifierKeys({ ctrl: true }, () => {
      mouse.downAt(40, 40);
      mouse.move(-1000, -1000);
      mouse.moveTo(rect3.x + rect3.width + 10, rect3.y + rect3.height + 10);
      mouse.up();

      assertSelectedElements([rect2.id, rect3.id]);
      expect(h.state.selectedGroupIds).toEqual({ A: true });
    });
  });

  it("does not select a nested outer group until all members are contained", async () => {
    const innerRect1 = API.createElement({
      type: "rectangle",
      x: 50,
      y: 50,
      width: 50,
      height: 50,
      groupIds: ["inner", "outer"],
    });
    const innerRect2 = API.createElement({
      type: "rectangle",
      x: 120,
      y: 50,
      width: 50,
      height: 50,
      groupIds: ["inner", "outer"],
    });
    const outerRect = API.createElement({
      type: "rectangle",
      x: 190,
      y: 50,
      width: 50,
      height: 50,
      groupIds: ["outer"],
    });
    API.setElements([innerRect1, innerRect2, outerRect]);

    Keyboard.withModifierKeys({ ctrl: true }, () => {
      mouse.downAt(0, 0);
      mouse.move(-1000, -1000);
      mouse.moveTo(
        innerRect2.x + innerRect2.width + 10,
        innerRect2.y + innerRect2.height + 10,
      );
      mouse.up();

      assertSelectedElements([]);
      expect(h.state.selectedGroupIds).toEqual({});
    });

    Keyboard.withModifierKeys({ ctrl: true }, () => {
      mouse.downAt(0, 0);
      mouse.move(-1000, -1000);
      mouse.moveTo(
        outerRect.x + outerRect.width + 10,
        outerRect.y + outerRect.height + 10,
      );
      mouse.up();

      assertSelectedElements([innerRect1.id, innerRect2.id, outerRect.id]);
      expect(h.state.selectedGroupIds).toEqual({ outer: true });
    });
  });

  it.skip("checks nested containment against the current editing depth", async () => {
    const innerRect1 = API.createElement({
      type: "rectangle",
      x: 50,
      y: 50,
      width: 50,
      height: 50,
      groupIds: ["inner", "outer"],
    });
    const innerRect2 = API.createElement({
      type: "rectangle",
      x: 120,
      y: 50,
      width: 50,
      height: 50,
      groupIds: ["inner", "outer"],
    });
    const outerRect = API.createElement({
      type: "rectangle",
      x: 190,
      y: 50,
      width: 50,
      height: 50,
      groupIds: ["outer"],
    });
    const selection = API.createElement({
      type: "rectangle",
      x: 40,
      y: 40,
      width: 140,
      height: 70,
    });
    const elements = [innerRect1, innerRect2, outerRect];
    const elementsMap = arrayToMap([...elements, selection]);

    expect(
      getElementsWithinSelection(
        elements,
        selection,
        elementsMap,
        false,
        "contain",
      ).map((element) => element.id),
    ).toEqual([]);

    expect(
      getElementsWithinSelection(
        elements,
        selection,
        elementsMap,
        false,
        "contain",
        // "outer", /* editingGroupId - add as param once we implement nested group handling */
      ).map((element) => element.id),
    ).toEqual([innerRect1.id, innerRect2.id]);
  });

  it("ignores grouped bound text when checking box-selection containment", async () => {
    const container = API.createElement({
      type: "rectangle",
      id: "container",
      x: 50,
      y: 50,
      width: 50,
      height: 50,
      groupIds: ["A"],
      boundElements: [{ type: "text", id: "bound-text" }],
    });
    const boundText = API.createElement({
      type: "text",
      id: "bound-text",
      x: 50,
      y: 50,
      width: 50,
      height: 20,
      containerId: container.id,
      groupIds: ["A"],
    });
    const rect = API.createElement({
      type: "rectangle",
      x: 150,
      y: 150,
      width: 50,
      height: 50,
      groupIds: ["A"],
    });
    API.setElements([container, boundText, rect]);

    Keyboard.withModifierKeys({ ctrl: true }, () => {
      mouse.downAt(40, 40);
      mouse.move(-1000, -1000);
      mouse.moveTo(rect.x + rect.width + 10, rect.y + rect.height + 10);
      mouse.up();

      expect(h.state.selectedElementIds[container.id]).toBe(true);
      expect(h.state.selectedElementIds[rect.id]).toBe(true);
      expect(h.state.selectedGroupIds).toEqual({ A: true });
    });
  });

  it("selecting & deselecting grouped elements visually nested inside another", async () => {
    const rect1 = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 300,
      height: 300,
      backgroundColor: "red",
      fillStyle: "solid",
    });
    const rect2 = API.createElement({
      type: "rectangle",
      x: 50,
      y: 50,
      width: 50,
      height: 50,
      groupIds: ["A"],
    });
    const rect3 = API.createElement({
      type: "rectangle",
      x: 150,
      y: 150,
      width: 50,
      height: 50,
      groupIds: ["A"],
    });
    API.setElements([rect1, rect2, rect3]);
    Keyboard.withModifierKeys({ ctrl: true }, () => {
      mouse.downAt(rect2.x - 20, rect2.y - 20);
      mouse.move(-1000, -1000);
      mouse.moveTo(rect3.x + rect3.width + 10, rect3.y + rect3.height + 10);
      assertSelectedElements([rect2.id, rect3.id]);
      expect(h.state.selectedGroupIds).toEqual({ A: true });
      mouse.moveTo(rect2.x - 10, rect2.y - 10);
      assertSelectedElements([rect1.id]);
      expect(h.state.selectedGroupIds).toEqual({});
      mouse.up();
    });
  });
});
