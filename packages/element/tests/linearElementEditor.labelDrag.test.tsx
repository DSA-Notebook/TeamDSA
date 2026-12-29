import { pointFrom } from "@excalidraw/math";

import { CURSOR_TYPE } from "@excalidraw/common";

import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import { GlobalTestState } from "@excalidraw/excalidraw/tests/test-utils";

import type { GlobalPoint, LocalPoint } from "@excalidraw/math";

import {
  createLinearEditorTestEnv,
  h,
  midpoint,
  mouse,
  p1,
  p2,
} from "./linearElementEditor.test-helpers";

import type {
  ExcalidrawLinearElement,
  ExcalidrawTextElementWithContainer,
} from "../src/types";

describe("Test Linear Elements", () => {
  const env = createLinearEditorTestEnv();
  const { drag } = env;

  beforeEach(async () => {
    await env.beforeEachSetup();
  });

  describe("Test bound text element", () => {
    describe("dragging the label along the arrow", () => {
      // a tall label, so its lower half is beyond the arrow's hit threshold:
      // there the pointer is over the label but not over the arrow's path
      const createArrowWithTallLabel = () => {
        const arrow = API.createElement({
          type: "arrow",
          x: p1[0],
          y: p1[1],
          width: p2[0] - p1[0],
          height: 0,
          points: [pointFrom(0, 0), pointFrom(p2[0] - p1[0], 0)],
        });
        const label = {
          ...API.createElement({
            type: "text",
            text: "label",
            containerId: arrow.id,
            width: 30,
            height: 60,
          }),
          labelPosition: 0.5,
        } as ExcalidrawTextElementWithContainer;

        return {
          label,
          arrow: {
            ...arrow,
            boundElements: [{ type: "text", id: label.id } as const],
          },
        };
      };

      // covers the label and the arrow's segment midpoint handle, but not the
      // arrow's start point, so the arrow can still be selected by clicking it
      const createOccluder = () =>
        API.createElement({
          type: "rectangle",
          x: 30,
          y: 5,
          width: 30,
          height: 50,
          backgroundColor: "#ff0000",
          fillStyle: "solid",
        });

      // inside the label, off the arrow's path
      const labelOnlyPoint = pointFrom<GlobalPoint>(40, 45);

      it("treats a point handle under the label as the handle, on hover and on pointer down", () => {
        const arrow = API.createElement({
          type: "arrow",
          x: p1[0],
          y: p1[1],
          width: p2[0] - p1[0],
          height: 0,
          points: [pointFrom(0, 0), pointFrom(p2[0] - p1[0], 0)],
        });
        const label = {
          ...API.createElement({
            type: "text",
            text: "label",
            containerId: arrow.id,
            width: 30,
            height: 30,
          }),
          // centered on the end point
          labelPosition: 1,
        } as ExcalidrawTextElementWithContainer;
        API.setElements([
          {
            ...arrow,
            boundElements: [{ type: "text", id: label.id } as const],
          },
          label,
        ]);

        mouse.reset();
        mouse.clickAt(p1[0], p1[1]);
        expect(h.state.selectedLinearElement?.elementId).toBe(arrow.id);

        // inside the label and within the end point's handle radius, but
        // farther from the arrow's path than the arrow's own hit threshold
        const point = pointFrom<GlobalPoint>(p2[0], p2[1] + 9);

        mouse.moveTo(point[0], point[1]);
        expect(h.state.selectedLinearElement?.hoverPointIndex).toBe(1);
        expect(GlobalTestState.interactiveCanvas.style.cursor).toBe(
          CURSOR_TYPE.POINTER,
        );

        drag(point, pointFrom<GlobalPoint>(point[0] + 40, point[1]));

        expect(
          (h.elements[1] as ExcalidrawTextElementWithContainer).labelPosition,
        ).toBe(1);
        expect(
          (h.elements[0] as ExcalidrawLinearElement).points[1][0],
        ).toBeCloseTo(p2[0] - p1[0] + 40);
      });

      it("keeps the arrow selected when a point handle is grabbed beyond the arrow's tip", () => {
        const arrow = API.createElement({
          type: "arrow",
          x: p1[0],
          y: p1[1],
          width: p2[0] - p1[0],
          height: 0,
          points: [pointFrom(0, 0), pointFrom(p2[0] - p1[0], 0)],
        });
        API.setElements([arrow]);

        mouse.reset();
        mouse.clickAt(p1[0], p1[1]);
        expect(h.state.selectedLinearElement?.elementId).toBe(arrow.id);

        // past the end point along the arrow: inside the handle radius, but
        // outside the arrow's own hit area
        const point = pointFrom<GlobalPoint>(p2[0] + 9, p2[1]);

        mouse.moveTo(point[0], point[1]);
        expect(h.state.selectedLinearElement?.hoverPointIndex).toBe(1);

        drag(point, pointFrom<GlobalPoint>(point[0] + 40, point[1]));

        expect(h.state.selectionElement).toBeNull();
        expect(h.state.selectedElementIds[arrow.id]).toBe(true);
        expect(h.state.selectedLinearElement?.elementId).toBe(arrow.id);
        expect(
          (h.elements[0] as ExcalidrawLinearElement).points[1][0],
        ).toBeCloseTo(p2[0] - p1[0] + 40);
      });

      it("grabs the label when the covering element is below the arrow", () => {
        const { arrow, label } = createArrowWithTallLabel();
        API.setElements([createOccluder(), arrow, label]);

        mouse.reset();
        mouse.clickAt(p1[0], p1[1]);
        expect(h.state.selectedLinearElement?.elementId).toBe(arrow.id);

        drag(labelOnlyPoint, pointFrom<GlobalPoint>(50, 45));

        expect(
          (h.elements[2] as ExcalidrawTextElementWithContainer).labelPosition,
        ).toBeCloseTo(0.75);
      });

      it("does not grab the label when it is covered by an element above the arrow", () => {
        const { arrow, label } = createArrowWithTallLabel();
        API.setElements([arrow, label, createOccluder()]);

        mouse.reset();
        mouse.clickAt(p1[0], p1[1]);
        expect(h.state.selectedLinearElement?.elementId).toBe(arrow.id);

        drag(labelOnlyPoint, pointFrom<GlobalPoint>(50, 45));

        expect(
          (h.elements[1] as ExcalidrawTextElementWithContainer).labelPosition,
        ).toBe(0.5);
      });

      it("grabs an elbow arrow's label lying over an intermediate route point", () => {
        const arrow = API.createElement({
          type: "arrow",
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          points: [
            pointFrom<LocalPoint>(0, 0),
            pointFrom<LocalPoint>(100, 0),
            pointFrom<LocalPoint>(100, 100),
          ],
          elbowed: true,
        });
        const label = {
          ...API.createElement({
            type: "text",
            text: "label",
            containerId: arrow.id,
            width: 30,
            height: 30,
          }),
          // the arc-length middle of this symmetric elbow sits on the
          // rounded corner, right next to the route point at (100, 0)
          labelPosition: 0.5,
        } as ExcalidrawTextElementWithContainer;
        API.setElements([
          {
            ...arrow,
            boundElements: [{ type: "text", id: label.id } as const],
          },
          label,
        ]);

        mouse.reset();
        mouse.clickAt(0, 0);
        expect(h.state.selectedLinearElement?.elementId).toBe(arrow.id);

        // inside the label AND within the hit radius of the route point at
        // (100, 0) — pre-fix the route point swallowed this pointerdown and
        // the label never moved
        const grabPoint = pointFrom<GlobalPoint>(97, 3);

        drag(
          grabPoint,
          pointFrom<GlobalPoint>(grabPoint[0] - 40, grabPoint[1]),
        );

        expect(
          (h.elements[1] as ExcalidrawTextElementWithContainer).labelPosition,
        ).not.toBe(0.5);
      });

      it("gives the segment midpoint handle precedence over the label on top of it", () => {
        const { arrow, label } = createArrowWithTallLabel();
        API.setElements([arrow, label]);

        mouse.reset();
        mouse.clickAt(p1[0], p1[1]);
        expect(h.state.selectedLinearElement?.elementId).toBe(arrow.id);
        expect((h.elements[0] as ExcalidrawLinearElement).points.length).toBe(
          2,
        );

        // the label sits centered on the midpoint knob; dragging there must
        // bend the arrow, not slide the label
        drag(midpoint, pointFrom<GlobalPoint>(midpoint[0], midpoint[1] + 40));

        expect((h.elements[0] as ExcalidrawLinearElement).points.length).toBe(
          3,
        );
        expect(
          (h.elements[1] as ExcalidrawTextElementWithContainer).labelPosition,
        ).toBe(0.5);
      });

      it("leaves the segment midpoint handle grabbable under a covered label", () => {
        const { arrow, label } = createArrowWithTallLabel();
        API.setElements([arrow, label, createOccluder()]);

        mouse.reset();
        mouse.clickAt(p1[0], p1[1]);
        expect(h.state.selectedLinearElement?.elementId).toBe(arrow.id);
        expect((h.elements[0] as ExcalidrawLinearElement).points.length).toBe(
          2,
        );

        // the midpoint handle sits under the label, which is itself covered
        drag(midpoint, pointFrom<GlobalPoint>(midpoint[0], midpoint[1] + 40));

        expect(
          h.state.selectedLinearElement?.initialState.segmentMidpoint.value,
        ).not.toBeNull();
        expect((h.elements[0] as ExcalidrawLinearElement).points.length).toBe(
          3,
        );
        expect(
          (h.elements[1] as ExcalidrawTextElementWithContainer).labelPosition,
        ).toBe(0.5);
      });
    });
  });
});
