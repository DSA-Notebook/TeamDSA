import React from "react";
import { newElementWith, CaptureUpdateAction } from "@excalidraw/element";
import "@excalidraw/utils/test-utils";
import "../global.d.ts";
import { Excalidraw } from "../index";
import { API } from "./helpers/api";
import { Keyboard, UI } from "./helpers/ui";
import { render } from "./test-utils";
import {
  h,
  mouse,
  registerHistoryHooks,
  runTwice,
} from "./history.test-helpers";

import type {
  ExcalidrawElbowArrowElement,
  ExcalidrawGenericElement,
  ExcalidrawLinearElement,
} from "@excalidraw/element/types";

describe("history", () => {
  registerHistoryHooks();

  describe("multiplayer undo/redo", () => {
    beforeEach(async () => {
      await render(
        <Excalidraw handleKeyboardGlobally={true} isCollaborating={true} />,
      );
    });

    describe("conflicts in arrows and their bindable elements", () => {
      let rect1: ExcalidrawGenericElement;
      let rect2: ExcalidrawGenericElement;

      const rect1Props = {
        type: "rectangle",
        height: 100,
        width: 100,
        x: -100,
        y: -50,
      } as const;

      const rect2Props = {
        type: "rectangle",
        height: 100,
        width: 100,
        x: 100,
        y: -50,
      } as const;

      function roundToNearestHundred(number: number) {
        return Math.round(number / 100) * 100;
      }

      beforeEach(() => {
        rect1 = API.createElement({ ...rect1Props });
        rect2 = API.createElement({ ...rect2Props });

        // Simulate local update
        API.updateScene({
          elements: [rect1, rect2],
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });

        mouse.reset();
      });

      it("should rebind bindings when both are updated through the history and there are no conflicting updates in the meantime", async () => {
        // create arrow without bindings
        Keyboard.withModifierKeys({ ctrl: true }, () => {
          UI.clickTool("arrow");
          mouse.down(0, 0);
          mouse.up(100, 0);
        });

        const arrowId = h.elements[2].id;

        // create start binding
        mouse.downAt(0, 0);
        mouse.moveTo(0, 3);
        mouse.moveTo(0, 3);
        mouse.up();

        // create end binding
        mouse.downAt(100, 0);
        mouse.moveTo(100, 3);
        mouse.moveTo(100, 3);
        mouse.up();

        expect(
          (h.elements[2] as ExcalidrawElbowArrowElement).startBinding
            ?.fixedPoint,
        ).toEqual([1, 0.5001]);
        expect(
          (h.elements[2] as ExcalidrawElbowArrowElement).startBinding?.mode,
        ).toBe("orbit");
        expect(
          (h.elements[2] as ExcalidrawElbowArrowElement).endBinding,
        ).not.toEqual([1, 0.5001]);
        expect(
          (h.elements[2] as ExcalidrawElbowArrowElement).endBinding?.mode,
        ).toBe("orbit");

        expect(h.elements).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: rect1.id,
              boundElements: [{ id: arrowId, type: "arrow" }],
            }),
            expect.objectContaining({
              id: rect2.id,
              boundElements: [{ id: arrowId, type: "arrow" }],
            }),
            expect.objectContaining({
              id: arrowId,
              startBinding: expect.objectContaining({
                elementId: rect1.id,
                fixedPoint: expect.arrayContaining([
                  expect.toBeNonNaNNumber(),
                  expect.toBeNonNaNNumber(),
                ]),
                mode: "orbit",
              }),
              endBinding: expect.objectContaining({
                elementId: rect2.id,
                fixedPoint: expect.arrayContaining([
                  expect.toBeNonNaNNumber(),
                  expect.toBeNonNaNNumber(),
                ]),
                mode: "orbit",
              }),
            }),
          ]),
        );

        Keyboard.undo(); // undo start binding
        Keyboard.undo(); // undo end binding
        expect(API.getUndoStack().length).toBe(2);
        expect(API.getRedoStack().length).toBe(2);
        expect(h.elements).toEqual([
          expect.objectContaining({
            id: rect1.id,
            boundElements: [],
          }),
          expect.objectContaining({ id: rect2.id, boundElements: [] }),
          expect.objectContaining({
            id: arrowId,
            startBinding: null,
            endBinding: null,
          }),
        ]);

        // Simulate remote update
        API.updateScene({
          elements: [
            newElementWith(h.elements[0], {
              // no conflicting updates
              x: h.elements[1].x + 50,
            }),
            newElementWith(h.elements[1], {
              // no conflicting updates
              x: h.elements[1].x + 50,
            }),
            newElementWith(h.elements[2], {
              // no conflicting updates
              x: h.elements[1].x + 50,
            }),
          ],
          captureUpdate: CaptureUpdateAction.NEVER,
        });

        runTwice(() => {
          Keyboard.redo();
          Keyboard.redo();
          expect(API.getUndoStack().length).toBe(4);
          expect(API.getRedoStack().length).toBe(0);
          expect(h.elements).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: rect1.id,
                boundElements: expect.arrayContaining([
                  { id: arrowId, type: "arrow" },
                ]),
              }),
              expect.objectContaining({
                id: rect2.id,
                boundElements: [{ id: arrowId, type: "arrow" }],
              }),
              expect.objectContaining({
                id: arrowId,
                startBinding: expect.objectContaining({
                  elementId: rect1.id,
                  fixedPoint: [1, 0.5001],
                  mode: "orbit",
                }),
                endBinding: expect.objectContaining({
                  elementId: rect2.id,
                  fixedPoint: [0, 0.5001],
                  mode: "orbit",
                }),
              }),
            ]),
          );

          Keyboard.undo();
          Keyboard.undo();
          expect(API.getUndoStack().length).toBe(2);
          expect(API.getRedoStack().length).toBe(2);
          expect(h.elements).toEqual([
            expect.objectContaining({
              id: rect1.id,
              boundElements: [],
            }),
            expect.objectContaining({ id: rect2.id, boundElements: [] }),
            expect.objectContaining({
              id: arrowId,
              startBinding: null,
              endBinding: null,
            }),
          ]);
        });
      });

      it("should rebind bindings when both are updated through the history and the arrow got bound to a different element in the meantime", async () => {
        // create arrow without bindings
        Keyboard.withModifierKeys({ ctrl: true }, () => {
          UI.clickTool("arrow");
          mouse.down(0, 0);
          mouse.up(100, 0);
        });

        const arrowId = h.elements[2].id;

        // create start binding
        mouse.downAt(0, 0);
        mouse.moveTo(0, 3);
        mouse.upAt(0, 3);

        // create end binding
        mouse.downAt(100, 0);
        mouse.moveTo(100, 3);
        mouse.upAt(100, 3);

        expect(h.elements).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: rect1.id,
              boundElements: [{ id: arrowId, type: "arrow" }],
            }),
            expect.objectContaining({
              id: rect2.id,
              boundElements: [{ id: arrowId, type: "arrow" }],
            }),
            expect.objectContaining({
              id: arrowId,
              startBinding: expect.objectContaining({
                elementId: rect1.id,
                fixedPoint: expect.arrayContaining([
                  expect.toBeNonNaNNumber(),
                  expect.toBeNonNaNNumber(),
                ]),
                mode: "orbit",
              }),
              endBinding: expect.objectContaining({
                elementId: rect2.id,
                fixedPoint: expect.arrayContaining([
                  expect.toBeNonNaNNumber(),
                  expect.toBeNonNaNNumber(),
                ]),
                mode: "orbit",
              }),
            }),
          ]),
        );

        Keyboard.undo();
        Keyboard.undo();
        expect(API.getUndoStack().length).toBe(2);
        expect(API.getRedoStack().length).toBe(2);
        expect(h.elements).toEqual([
          expect.objectContaining({
            id: rect1.id,
            boundElements: [],
          }),
          expect.objectContaining({ id: rect2.id, boundElements: [] }),
          expect.objectContaining({
            id: arrowId,
            startBinding: null,
            endBinding: null,
          }),
        ]);

        const remoteContainer = API.createElement({
          type: "rectangle",
          width: 50,
          x: 100,
          boundElements: [{ id: arrowId, type: "arrow" }],
        });

        // Simulate remote update
        API.updateScene({
          elements: [
            h.elements[0],
            newElementWith(h.elements[1], { boundElements: [] }),
            newElementWith(h.elements[2] as ExcalidrawElbowArrowElement, {
              endBinding: {
                elementId: remoteContainer.id,
                fixedPoint: [0.5001, 1],
                mode: "orbit",
              },
            }),
            remoteContainer,
          ],
          captureUpdate: CaptureUpdateAction.NEVER,
        });

        runTwice(() => {
          Keyboard.redo();
          Keyboard.redo();
          expect(API.getUndoStack().length).toBe(4);
          expect(API.getRedoStack().length).toBe(0);
          expect(h.elements).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: rect1.id,
                boundElements: [{ id: arrowId, type: "arrow" }],
              }),
              expect.objectContaining({
                id: rect2.id,
                boundElements: [{ id: arrowId, type: "arrow" }],
              }),
              expect.objectContaining({
                id: arrowId,
                startBinding: expect.objectContaining({
                  elementId: rect1.id,
                  fixedPoint: [1, 0.5001],
                  mode: "orbit",
                }),
                // rebound with previous rectangle
                endBinding: expect.objectContaining({
                  elementId: rect2.id,
                  fixedPoint: [0, 0.5001],
                  mode: "orbit",
                }),
              }),
              expect.objectContaining({
                id: remoteContainer.id,
                boundElements: [],
              }),
            ]),
          );

          Keyboard.undo();
          Keyboard.undo();
          expect(API.getUndoStack().length).toBe(2);
          expect(API.getRedoStack().length).toBe(2);
          expect(h.elements).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: rect1.id,
                boundElements: [],
              }),
              expect.objectContaining({
                id: rect2.id,
                boundElements: [],
              }),
              expect.objectContaining({
                id: arrowId,
                startBinding: null,
                endBinding: expect.objectContaining({
                  // now we are back in the previous state!
                  elementId: remoteContainer.id,
                  fixedPoint: [0.5001, 1],
                  mode: "orbit",
                }),
              }),
              expect.objectContaining({
                id: remoteContainer.id,
                // leaving as bound until we can rebind arrows!
                boundElements: [{ id: arrowId, type: "arrow" }],
              }),
            ]),
          );
        });
      });

      it("should rebind remotely added arrow when it's bindable elements are added through the history", async () => {
        const arrow = API.createElement({
          type: "arrow",
          startBinding: {
            elementId: rect1.id,
            fixedPoint: [1, 0.5],
            mode: "orbit",
          },
          endBinding: {
            elementId: rect2.id,
            fixedPoint: [0.5, 1],
            mode: "orbit",
          },
        });

        // Simulate remote update
        API.updateScene({
          elements: [
            arrow,
            newElementWith(h.elements[0], {
              boundElements: [{ id: arrow.id, type: "arrow" }],
            }),
            newElementWith(h.elements[1], {
              boundElements: [{ id: arrow.id, type: "arrow" }],
            }),
          ],
          captureUpdate: CaptureUpdateAction.NEVER,
        });

        runTwice(() => {
          Keyboard.undo();
          expect(API.getUndoStack().length).toBe(0);
          expect(API.getRedoStack().length).toBe(1);
          expect(h.elements).toEqual([
            expect.objectContaining({
              id: arrow.id,
              startBinding: null,
              endBinding: null,
            }),
            expect.objectContaining({
              id: rect1.id,
              boundElements: [{ id: arrow.id, type: "arrow" }],
              isDeleted: true,
            }),
            expect.objectContaining({
              id: rect2.id,
              boundElements: [{ id: arrow.id, type: "arrow" }],
              isDeleted: true,
            }),
          ]);

          Keyboard.redo();
          expect(API.getUndoStack().length).toBe(1);
          expect(API.getRedoStack().length).toBe(0);
          expect(h.elements).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: arrow.id,
                startBinding: expect.objectContaining({
                  // now we are back in the previous state!
                  elementId: rect1.id,
                  fixedPoint: [
                    expect.toBeNonNaNNumber(),
                    expect.toBeNonNaNNumber(),
                  ],
                  mode: "orbit",
                }),
                endBinding: expect.objectContaining({
                  // now we are back in the previous state!
                  elementId: rect2.id,
                  fixedPoint: [
                    expect.toBeNonNaNNumber(),
                    expect.toBeNonNaNNumber(),
                  ],
                  mode: "orbit",
                }),
              }),
              expect.objectContaining({
                id: rect1.id,
                boundElements: [{ id: arrow.id, type: "arrow" }],
                isDeleted: false,
              }),
              expect.objectContaining({
                id: rect2.id,
                boundElements: [{ id: arrow.id, type: "arrow" }],
                isDeleted: false,
              }),
            ]),
          );
        });
      });

      it("should rebind remotely added bindable elements when it's arrow is added through the history", async () => {
        Keyboard.undo();
        const arrow = API.createElement({
          type: "arrow",
        });

        // Simulate local update
        API.updateScene({
          elements: [arrow],
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });

        // Simulate remote update
        API.updateScene({
          elements: [
            newElementWith(h.elements[0] as ExcalidrawElbowArrowElement, {
              startBinding: {
                elementId: rect1.id,
                fixedPoint: [0.5, 1],
                mode: "orbit",
              },
              endBinding: {
                elementId: rect2.id,
                fixedPoint: [1, 0.5],
                mode: "orbit",
              },
            }),
            newElementWith(rect1, {
              boundElements: [{ id: arrow.id, type: "arrow" }],
            }),
            newElementWith(rect2, {
              boundElements: [{ id: arrow.id, type: "arrow" }],
            }),
          ],
          captureUpdate: CaptureUpdateAction.NEVER,
        });

        runTwice(() => {
          Keyboard.undo();
          expect(API.getUndoStack().length).toBe(0);
          expect(API.getRedoStack().length).toBe(1);
          expect(h.elements).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: arrow.id,
                startBinding: expect.objectContaining({
                  elementId: rect1.id,
                  fixedPoint: [
                    expect.toBeNonNaNNumber(),
                    expect.toBeNonNaNNumber(),
                  ],
                  mode: "orbit",
                }),
                endBinding: expect.objectContaining({
                  elementId: rect2.id,
                  fixedPoint: [
                    expect.toBeNonNaNNumber(),
                    expect.toBeNonNaNNumber(),
                  ],
                  mode: "orbit",
                }),
                isDeleted: true,
              }),
              expect.objectContaining({
                id: rect1.id,
                boundElements: [],
                isDeleted: false,
              }),
              expect.objectContaining({
                id: rect2.id,
                boundElements: [],
                isDeleted: false,
              }),
            ]),
          );

          Keyboard.redo();
          expect(API.getUndoStack().length).toBe(1);
          expect(API.getRedoStack().length).toBe(0);
          expect(h.elements).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: arrow.id,
                startBinding: {
                  elementId: rect1.id,
                  fixedPoint: [
                    expect.toBeNonNaNNumber(),
                    expect.toBeNonNaNNumber(),
                  ],
                  mode: "orbit",
                },
                endBinding: expect.objectContaining({
                  elementId: rect2.id,
                  fixedPoint: [
                    expect.toBeNonNaNNumber(),
                    expect.toBeNonNaNNumber(),
                  ],
                  mode: "orbit",
                }),
                isDeleted: false,
              }),
              expect.objectContaining({
                id: rect1.id,
                boundElements: [{ id: arrow.id, type: "arrow" }],
                isDeleted: false,
              }),
              expect.objectContaining({
                id: rect2.id,
                boundElements: [{ id: arrow.id, type: "arrow" }],
                isDeleted: false,
              }),
            ]),
          );
        });
      });

      it("should unbind remotely deleted bindable elements from arrow when the arrow is added through the history", async () => {});

      it("should update bound element points when rectangle was remotely moved and arrow is added back through the history", async () => {
        // bind arrow to rect1 and rect2
        UI.clickTool("arrow");
        mouse.down(0, 0);
        mouse.moveTo(25, 0);
        mouse.moveTo(47, 0);
        mouse.up(47, 0);

        const arrowId = h.elements[2].id;

        Keyboard.undo();

        expect(API.getUndoStack().length).toBe(1);
        expect(API.getRedoStack().length).toBe(1);
        expect(h.elements).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: rect1.id,
              boundElements: [],
            }),
            expect.objectContaining({ id: rect2.id, boundElements: [] }),
            expect.objectContaining({
              id: arrowId,
              startBinding: expect.objectContaining({
                elementId: rect1.id,
                fixedPoint: expect.arrayContaining([1, 0.5001]),
              }),
              endBinding: expect.objectContaining({
                elementId: rect2.id,
                fixedPoint: expect.arrayContaining([0, 0.5001]),
              }),
              isDeleted: true,
            }),
          ]),
        );

        // Simulate remote update
        API.updateScene({
          elements: [
            h.elements[0],
            newElementWith(h.elements[1], { x: 500, y: -500 }),
            h.elements[2],
          ],
          captureUpdate: CaptureUpdateAction.NEVER,
        });

        Keyboard.redo();
        expect(API.getUndoStack().length).toBe(2);
        expect(API.getRedoStack().length).toBe(0);
        {
          // no need to be strict about points, hence the rounding
          const points = (h.elements[2] as ExcalidrawLinearElement).points[1];
          expect([
            roundToNearestHundred(points[0]),
            roundToNearestHundred(points[1]),
          ]).toEqual([500, -400]);
        }
        expect(h.elements).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: rect1.id,
              boundElements: [{ id: arrowId, type: "arrow" }],
            }),
            expect.objectContaining({
              id: rect2.id,
              boundElements: [{ id: arrowId, type: "arrow" }],
            }),
            expect.objectContaining({
              id: arrowId,
              startBinding: expect.objectContaining({
                elementId: rect1.id,
                fixedPoint: expect.arrayContaining([
                  expect.toBeNonNaNNumber(),
                  expect.toBeNonNaNNumber(),
                ]),
                mode: "orbit",
              }),
              endBinding: expect.objectContaining({
                elementId: rect2.id,
                fixedPoint: expect.arrayContaining([
                  expect.toBeNonNaNNumber(),
                  expect.toBeNonNaNNumber(),
                ]),
                mode: "orbit",
              }),
              isDeleted: false,
            }),
          ]),
        );
      });
    });
  });
});
