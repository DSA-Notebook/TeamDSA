import { DEFAULT_TRANSFORM_HANDLE_SPACING, FRAME_STYLE } from "@excalidraw/common";

import {
  getCommonBounds,
  getElementAbsoluteCoords,
  getElementsInGroup,
  selectGroupsFromGivenElements,
} from "@excalidraw/element";

import type {
  ElementsMap,
  ExcalidrawElement,
  ExcalidrawFrameLikeElement,
  GroupId,
  NonDeleted,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";

import { strokeRectWithRotation_simple } from "../helpers";

import type { InteractiveCanvasAppState } from "../../types";
import type { RenderableElementsMap } from "../../scene/types";

export type ElementSelectionBorder = {
  angle: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  selectionColors: string[];
  dashed?: boolean;
  cx: number;
  cy: number;
  activeEmbeddable: boolean;
  padding?: number;
};

export const renderModernDsaFocusRing = (
  context: CanvasRenderingContext2D,
  appState: InteractiveCanvasAppState,
  selectedElements: readonly NonDeletedExcalidrawElement[],
  elementsMap: RenderableElementsMap,
) => {
  // Highlight the primary visual shape(s) of selected DSA components
  // (array cell rect, node shape, pointer pill, variable card) instead of
  // wrapping grouped labels/arrows in Excalidraw's black dashed rectangle.
  const primaryShapes = selectedElements.filter((el) => {
    const subRole = el.customData?.dsaSubRole as string | undefined;
    return (
      subRole === "rect" ||
      subRole === "badge_rect" ||
      subRole === "detached_rect" ||
      subRole === "head_rect" ||
      subRole === "null_rect" ||
      subRole === "frame"
    );
  });

  const targets = primaryShapes.length > 0 ? primaryShapes : selectedElements;
  const zoom = appState.zoom.value;
  const pad = 2.5 / zoom;
  const outerHaloWidth = 7 / zoom;
  const innerRingWidth = 2 / zoom;

  context.save();
  context.translate(appState.scrollX, appState.scrollY);
  context.setLineDash([]);

  for (const el of targets) {
    const [x1, y1, x2, y2, cx, cy] = getElementAbsoluteCoords(
      el,
      elementsMap,
      true,
    );
    const w = x2 - x1;
    const h = y2 - y1;

    context.save();
    context.translate(cx, cy);
    context.rotate(el.angle);

    if (el.type === "ellipse") {
      const rx = w / 2 + pad;
      const ry = h / 2 + pad;

      context.beginPath();
      context.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      context.strokeStyle = "rgba(37, 99, 235, 0.20)";
      context.lineWidth = outerHaloWidth;
      context.stroke();

      context.beginPath();
      context.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      context.strokeStyle = "#2563eb";
      context.lineWidth = innerRingWidth;
      context.stroke();
    } else if (el.type === "arrow" || el.type === "line") {
      const rx = x1 - cx - pad * 1.5;
      const ry = y1 - cy - pad * 1.5;
      const rw = Math.max(w + pad * 3, 12 / zoom);
      const rh = Math.max(h + pad * 3, 12 / zoom);
      const radius = 8 / zoom;

      context.beginPath();
      if (context.roundRect) {
        context.roundRect(rx, ry, rw, rh, radius);
      } else {
        context.rect(rx, ry, rw, rh);
      }
      context.fillStyle = "rgba(37, 99, 235, 0.08)";
      context.fill();
      context.strokeStyle = "rgba(37, 99, 235, 0.65)";
      context.lineWidth = 1.5 / zoom;
      context.stroke();
    } else {
      const rx = x1 - cx - pad;
      const ry = y1 - cy - pad;
      const rw = w + pad * 2;
      const rh = h + pad * 2;
      // Match Excalidraw's adaptive world-space roundness (25% of min dim) + pad so the halo hugs corners identically at any zoom
      const baseWorldRadius = el.roundness ? Math.min(w, h) * 0.25 : 4 / zoom;
      const radius = Math.min(baseWorldRadius + pad, Math.min(rw, rh) * 0.5);

      // Soft translucent outer glow halo
      context.beginPath();
      if (context.roundRect) {
        context.roundRect(rx, ry, rw, rh, radius);
      } else {
        context.rect(rx, ry, rw, rh);
      }
      context.strokeStyle = "rgba(37, 99, 235, 0.18)";
      context.lineWidth = outerHaloWidth;
      context.stroke();

      // Subtle active tint lift
      context.fillStyle = "rgba(37, 99, 235, 0.045)";
      context.fill();

      // Crisp solid accent border hugging the element
      context.beginPath();
      if (context.roundRect) {
        context.roundRect(rx, ry, rw, rh, radius);
      } else {
        context.rect(rx, ry, rw, rh);
      }
      context.strokeStyle = "#2563eb";
      context.lineWidth = innerRingWidth;
      context.stroke();
    }

    context.restore();
  }

  context.restore();
};

export const renderSelectionBorder = (
  context: CanvasRenderingContext2D,
  appState: InteractiveCanvasAppState,
  elementProperties: ElementSelectionBorder,
) => {
  const {
    angle,
    x1,
    y1,
    x2,
    y2,
    selectionColors,
    cx,
    cy,
    dashed,
    activeEmbeddable,
  } = elementProperties;
  const elementWidth = x2 - x1;
  const elementHeight = y2 - y1;

  const padding =
    elementProperties.padding ?? DEFAULT_TRANSFORM_HANDLE_SPACING * 2;

  const linePadding = padding / appState.zoom.value;
  const lineWidth = 8 / appState.zoom.value;
  const spaceWidth = 4 / appState.zoom.value;

  context.save();
  context.translate(appState.scrollX, appState.scrollY);
  context.lineWidth = (activeEmbeddable ? 4 : 1) / appState.zoom.value;

  const count = selectionColors.length;
  const cornerRadius = activeEmbeddable ? 0 : 6 / appState.zoom.value;
  for (let index = 0; index < count; ++index) {
    context.strokeStyle = selectionColors[index];
    if (dashed) {
      context.setLineDash([
        lineWidth,
        spaceWidth + (lineWidth + spaceWidth) * (count - 1),
      ]);
    }
    context.lineDashOffset = (lineWidth + spaceWidth) * index;
    strokeRectWithRotation_simple(
      context,
      x1 - linePadding,
      y1 - linePadding,
      elementWidth + linePadding * 2,
      elementHeight + linePadding * 2,
      cx,
      cy,
      angle,
      false,
      cornerRadius,
    );
  }
  context.restore();
};

export const renderFrameHighlight = (
  context: CanvasRenderingContext2D,
  appState: InteractiveCanvasAppState,
  frame: NonDeleted<ExcalidrawFrameLikeElement>,
  elementsMap: ElementsMap,
) => {
  const [x1, y1, x2, y2] = getElementAbsoluteCoords(frame, elementsMap);
  const width = x2 - x1;
  const height = y2 - y1;

  context.strokeStyle = "rgb(0,118,255)";
  context.lineWidth = FRAME_STYLE.strokeWidth / appState.zoom.value;

  context.save();
  context.translate(appState.scrollX, appState.scrollY);
  strokeRectWithRotation_simple(
    context,
    x1,
    y1,
    width,
    height,
    x1 + width / 2,
    y1 + height / 2,
    frame.angle,
    false,
    FRAME_STYLE.radius / appState.zoom.value,
  );
  context.restore();
};

export const renderElementsBoxHighlight = (
  context: CanvasRenderingContext2D,
  appState: InteractiveCanvasAppState,
  elements: readonly NonDeletedExcalidrawElement[],
  config?: { colors?: string[]; dashed?: boolean },
) => {
  const { colors = ["rgb(0,118,255)"], dashed = false } = config || {};
  const individualElements = elements.filter(
    (element) => element.groupIds.length === 0,
  );

  const elementsInGroups = elements.filter(
    (element) => element.groupIds.length > 0,
  );

  const getSelectionFromElements = (elements: ExcalidrawElement[]) => {
    const [x1, y1, x2, y2] = getCommonBounds(elements);
    return {
      angle: 0,
      x1,
      x2,
      y1,
      y2,
      selectionColors: colors,
      dashed,
      cx: x1 + (x2 - x1) / 2,
      cy: y1 + (y2 - y1) / 2,
      activeEmbeddable: false,
    };
  };

  const getSelectionForGroupId = (groupId: GroupId) => {
    const groupElements = getElementsInGroup(elements, groupId);
    return getSelectionFromElements(groupElements);
  };

  Object.entries(selectGroupsFromGivenElements(elementsInGroups, appState))
    .filter(([id, isSelected]) => isSelected)
    .map(([id, isSelected]) => id)
    .map((groupId) => getSelectionForGroupId(groupId))
    .concat(
      individualElements.map((element) => getSelectionFromElements([element])),
    )
    .forEach((selection) =>
      renderSelectionBorder(context, appState, selection),
    );
};
