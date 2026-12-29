import {
  newElement,
  newLinearElement,
  newArrowElement,
  newTextElement,
  newElementWith,
} from "@excalidraw/element";
import { ROUNDNESS } from "@excalidraw/common";
import { pointFrom } from "@excalidraw/math";

import type { LocalPoint } from "@excalidraw/math";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { PALETTE, FONT_FAMILY } from "../design-tokens";

import { stampIds } from "./shared";
import type { MathPrimitiveResult } from "./shared";

// ============================================================================
// 5. GEOMETRIC ELEMENTS & 6. MATHEMATICAL ANNOTATIONS
// ============================================================================

export type GeometricKind =
  | "point"
  | "segment"
  | "line"
  | "ray"
  | "angle"
  | "circle_geometry"
  | "triangle"
  | "polygon_geometry"
  | "perpendicular"
  | "parallel";

export interface GeometricElementProps {
  id: string;
  x: number;
  y: number;
  kind: GeometricKind;
  width?: number;
  height?: number;
  label?: string;
  measurement?: string;
  angleDegrees?: number;
  strokeColor?: string;
}

export function createGeometricElement(
  props: GeometricElementProps,
): MathPrimitiveResult {
  const {
    id,
    x,
    y,
    kind,
    width = 160,
    height = 120,
    label,
    measurement,
    angleDegrees = 45,
    strokeColor = PALETTE.indigo600,
  } = props;

  const groupId = `${id}-geom-group`;
  const allElements: ExcalidrawElement[] = [];

  const frame = newElement({
    type: "rectangle",
    x,
    y,
    width,
    height,
    strokeColor: PALETTE.slate200,
    backgroundColor: PALETTE.white,
    fillStyle: "solid",
    strokeWidth: 1,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "math-geometry",
      geometricKind: kind,
      isAiTeaching: true,
    },
  });
  allElements.push(frame);

  if (kind === "point") {
    allElements.push(
      newElement({
        type: "ellipse",
        x: x + width / 2 - 6,
        y: y + height / 2 - 6,
        width: 12,
        height: 12,
        strokeColor,
        backgroundColor: strokeColor,
        fillStyle: "solid",
        strokeWidth: 2,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__pt`, semanticId: id, subId: "pt", isAiTeaching: true },
      }),
    );
  } else if (kind === "segment" || kind === "line" || kind === "ray") {
    allElements.push(
      newArrowElement({
        type: "arrow",
        x: x + 20,
        y: y + height / 2,
        points: [pointFrom(0, 0), pointFrom(width - 40, 0)],
        strokeColor,
        strokeWidth: 2,
        roughness: 0,
        startArrowhead: kind === "line" ? "arrow" : "circle",
        endArrowhead: kind === "segment" ? "circle" : "arrow",
        groupIds: [groupId],
        customData: { dslId: `${id}__geom`, semanticId: id, subId: "geom", isAiTeaching: true },
      }),
    );
  } else if (kind === "angle") {
    const rad = (angleDegrees * Math.PI) / 180;
    const vx = x + 30;
    const vy = y + height - 28;
    const rayLen = Math.min(width - 50, height - 40);
    allElements.push(
      newArrowElement({
        type: "arrow",
        x: vx,
        y: vy,
        points: [pointFrom(0, 0), pointFrom(rayLen, 0)],
        strokeColor,
        strokeWidth: 2,
        roughness: 0,
        endArrowhead: "arrow",
        groupIds: [groupId],
        customData: { dslId: `${id}__ray1`, semanticId: id, subId: "ray1", isAiTeaching: true },
      }),
      newArrowElement({
        type: "arrow",
        x: vx,
        y: vy,
        points: [
          pointFrom(0, 0),
          pointFrom(Math.round(rayLen * Math.cos(rad)), Math.round(-rayLen * Math.sin(rad))),
        ],
        strokeColor,
        strokeWidth: 2,
        roughness: 0,
        endArrowhead: "arrow",
        groupIds: [groupId],
        customData: { dslId: `${id}__ray2`, semanticId: id, subId: "ray2", isAiTeaching: true },
      }),
      newTextElement({
        text: `${angleDegrees}°`,
        x: vx + 26,
        y: vy - 26,
        fontSize: 12,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor,
        groupIds: [groupId],
        customData: { dslId: `${id}__ang_lbl`, semanticId: id, subId: "ang_lbl", isAiTeaching: true },
      }),
    );
  } else if (kind === "circle_geometry") {
    const r = Math.min(width, height) * 0.34;
    const cx = x + width / 2;
    const cy = y + height / 2;
    allElements.push(
      newElement({
        type: "ellipse",
        x: cx - r,
        y: cy - r,
        width: r * 2,
        height: r * 2,
        strokeColor,
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth: 2,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__circle`, semanticId: id, subId: "circle", isAiTeaching: true },
      }),
      newLinearElement({
        type: "line",
        x: cx,
        y: cy,
        points: [pointFrom(0, 0), pointFrom(r, 0)],
        strokeColor: PALETTE.rose600,
        strokeWidth: 1.75,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__radius`, semanticId: id, subId: "radius", isAiTeaching: true },
      }),
    );
  } else if (kind === "triangle" || kind === "polygon_geometry") {
    const padX = 24;
    const padY = 20;
    const pts: LocalPoint[] =
      kind === "triangle"
        ? [
            pointFrom((width - padX * 2) / 2, 0),
            pointFrom(width - padX * 2, height - padY * 2),
            pointFrom(0, height - padY * 2),
            pointFrom((width - padX * 2) / 2, 0),
          ]
        : [
            pointFrom((width - padX * 2) * 0.25, 0),
            pointFrom((width - padX * 2) * 0.75, 0),
            pointFrom(width - padX * 2, (height - padY * 2) * 0.5),
            pointFrom((width - padX * 2) * 0.75, height - padY * 2),
            pointFrom((width - padX * 2) * 0.25, height - padY * 2),
            pointFrom(0, (height - padY * 2) * 0.5),
            pointFrom((width - padX * 2) * 0.25, 0),
          ];
    allElements.push(
      newLinearElement({
        type: "line",
        x: x + padX,
        y: y + padY,
        points: pts,
        strokeColor,
        backgroundColor: PALETTE.indigo50,
        fillStyle: "solid",
        strokeWidth: 2,
        roughness: 0,
        polygon: true,
        groupIds: [groupId],
        customData: { dslId: `${id}__poly`, semanticId: id, subId: "poly", isAiTeaching: true },
      }),
    );
  } else {
    // perpendicular or parallel
    allElements.push(
      newLinearElement({
        type: "line",
        x: x + 24,
        y: y + height * 0.35,
        points: [pointFrom(0, 0), pointFrom(width - 48, 0)],
        strokeColor,
        strokeWidth: 2,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__l1`, semanticId: id, subId: "l1", isAiTeaching: true },
      }),
      newLinearElement({
        type: "line",
        x: kind === "parallel" ? x + 24 : x + width / 2,
        y: kind === "parallel" ? y + height * 0.65 : y + 20,
        points:
          kind === "parallel"
            ? [pointFrom(0, 0), pointFrom(width - 48, 0)]
            : [pointFrom(0, 0), pointFrom(0, height - 40)],
        strokeColor: PALETTE.blue600,
        strokeWidth: 2,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__l2`, semanticId: id, subId: "l2", isAiTeaching: true },
      }),
    );
  }

  if (label || measurement) {
    allElements.push(
      newTextElement({
        text: [label, measurement].filter(Boolean).join(" · "),
        x: x + 12,
        y: y + 8,
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate700,
        groupIds: [groupId],
        customData: { dslId: `${id}__lbl`, semanticId: id, subId: "lbl", isAiTeaching: true },
      }),
    );
  }

  stampIds(allElements);
  return { primaryElement: frame, allElements, bounds: { x, y, width, height } };
}

export interface MathAnnotationProps {
  id: string;
  x: number;
  y: number;
  formula: string;
  label?: string;
  highlight?: boolean;
  width?: number;
  height?: number;
}

export function createMathAnnotation(
  props: MathAnnotationProps,
): MathPrimitiveResult {
  const {
    id,
    x,
    y,
    formula,
    label,
    highlight = false,
    width = Math.max(200, formula.length * 10 + 40),
    height = label ? 76 : 54,
  } = props;

  const groupId = `${id}-formula-group`;
  const container = newElement({
    type: "rectangle",
    x,
    y,
    width,
    height,
    strokeColor: highlight ? PALETTE.blue600 : PALETTE.indigo500,
    backgroundColor: highlight ? PALETTE.blue50 : PALETTE.indigo50,
    fillStyle: "solid",
    strokeWidth: highlight ? 2.5 : 1.75,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "math-formula",
      formula,
      isAiTeaching: true,
    },
  });

  const allElements: ExcalidrawElement[] = [container];
  if (label) {
    allElements.push(
      newTextElement({
        text: label,
        x: x + 12,
        y: y + 8,
        fontSize: 11,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate600,
        groupIds: [groupId],
        customData: { dslId: `${id}__lbl`, semanticId: id, subId: "lbl", isAiTeaching: true },
      }),
    );
  }

  allElements.push(
    newTextElement({
      text: formula,
      x: x + 14,
      y: y + (label ? 30 : 16),
      fontSize: 15,
      fontFamily: FONT_FAMILY.MONO,
      strokeColor: PALETTE.slate900,
      groupIds: [groupId],
      customData: { dslId: `${id}__formula`, semanticId: id, subId: "formula", isAiTeaching: true },
    }),
  );

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}

export function updateMathVisualization(
  existingElements: readonly ExcalidrawElement[],
  updates: { x?: number; y?: number; highlight?: boolean },
): ExcalidrawElement[] {
  if (existingElements.length === 0) return [];
  const primary =
    existingElements.find((e) => e.customData?.subId === "container") ||
    existingElements[0];
  const dx = Math.round((updates.x ?? primary.x) - primary.x);
  const dy = Math.round((updates.y ?? primary.y) - primary.y);

  return existingElements.map((el) =>
    newElementWith(el as any, {
      x: Math.round(el.x + dx),
      y: Math.round(el.y + dy),
      isDeleted: false,
    }),
  );
}
