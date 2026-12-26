import { describe, expect, it } from "vitest";
import {
  linkedCodeArea,
  placeLesson,
  lessonArea,
} from "../../codenora-app/src/notebook/lessonLayout";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

describe("Lesson placement", () => {
  const array = { x: 120, y: 140, width: 400, height: 130 };
  it("frames the code with the card, falling back to inline code on small screens", () => {
    const card = { x: 120, y: 433, width: 390, height: 320 };
    const code = { x: 566, y: 346, width: 434, height: 344 };
    expect(linkedCodeArea(card, code, 880, 720)).toEqual({
      x: 120,
      y: 346,
      width: 880,
      height: 407,
    });
    expect(linkedCodeArea(card, code, 540, 720)).toBeNull();
    expect(linkedCodeArea(card, { ...code, x: 5000 }, 1280, 720)).toBeNull();
  });
  it("places one attached lesson beside the array or below it on narrow screens", () => {
    expect(placeLesson(array, [array], false)).toMatchObject({
      x: 552,
      y: 140,
      placement: "attached",
      minimized: false,
    });
    expect(placeLesson(array, [array], true)).toMatchObject({ x: 120, y: 302 });
  });
  it("avoids notes and diagrams on both sides", () => {
    const code = { x: 552, y: 100, width: 500, height: 420 };
    const note = { x: -320, y: 140, width: 380, height: 300 };
    expect(placeLesson(array, [array, code, note], false)).toMatchObject({
      x: 120,
      y: 302,
    });
  });
  it("moves automatic cards below the array on phones and leaves user placements alone", () => {
    const desktop = placeLesson(array, [array], false);
    const api = {
      getAppState: () => ({ width: 390, height: 844 }),
      getSceneElements: () => [
        { ...array, customData: { dsaKind: "array_cell" } },
      ],
    } as unknown as ExcalidrawImperativeAPI;
    const phone = lessonArea(api, [], desktop);
    expect(phone.layout.y).toBeGreaterThan(array.y + array.height);
    const manual = { ...desktop, automaticFor: undefined };
    expect(lessonArea(api, [], manual).layout).toBe(manual);
  });

  it("moves an automatic card clear of late problem notes but respects manual placement", () => {
    const api = {
      getAppState: () => ({ width: 1280, height: 720 }),
      getSceneElements: () => [{ ...array, customData: { dsaKind: "array_cell" } }],
    } as unknown as ExcalidrawImperativeAPI;
    const saved = placeLesson(array, [array], false);
    const note = {
      kind: "problem" as const, id: "p", title: "Two Sum", statement: "Find a pair.",
      difficulty: "easy" as const, tags: [], constraints: [], examples: [],
      x: saved.x, y: saved.y, width: 480, createdAt: 1, updatedAt: 1,
    };
    expect(lessonArea(api, [note], saved).layout.x).toBeLessThan(array.x);
    const manual = { ...saved, automaticFor: undefined };
    expect(lessonArea(api, [note], manual).layout).toBe(manual);
  });

  it("keeps manual sizing and coordinates across steps and frames a far-away card", () => {
    const saved = {
      ...placeLesson(array, [array], false),
      x: 6000,
      width: 560,
      height: 350,
    };
    const api = {
      getAppState: () => ({ width: 1280, height: 720 }),
      getSceneElements: () => [
        { ...array, customData: { dsaKind: "array_cell" } },
      ],
    } as unknown as ExcalidrawImperativeAPI;
    const area = lessonArea(api, [], saved);
    expect(area.layout).toEqual(saved);
    expect(area.target).toEqual({ x: 6000, y: 140, width: 560, height: 350 });
  });
});
