import {
  newElement,
  newLinearElement,
  newArrowElement,
  newTextElement,
} from "@excalidraw/element";
import { ROUNDNESS } from "@excalidraw/common";
import { pointFrom } from "@excalidraw/math";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { PALETTE, FONT_FAMILY } from "../design-tokens";

import { stampIds } from "./shared";
import type { MathPrimitiveResult } from "./shared";

// ============================================================================
// 4. VECTOR VISUALIZATION
// ============================================================================

export interface VectorSpec {
  id?: string;
  dx: number;
  dy: number;
  label?: string;
  color?: string;
  originX?: number;
  originY?: number;
}

export interface VectorVisualizationProps {
  id: string;
  x: number;
  y: number;
  vectors?: VectorSpec[];
  showComponents?: boolean;
  operation?: "none" | "add" | "subtract";
  scale?: number;
  title?: string;
}

export function createVectorVisualization(
  props: VectorVisualizationProps,
): MathPrimitiveResult {
  const {
    id,
    x,
    y,
    vectors = [
      { label: "v₁", dx: 4, dy: 2, color: PALETTE.blue600 },
      { label: "v₂", dx: 1, dy: 3, color: PALETTE.emerald600 },
    ],
    showComponents = true,
    operation = "add",
    scale = 32,
    title = "Vector Space",
  } = props;

  const width = 340;
  const height = 260;
  const origin = { x: x + 70, y: y + height - 55 };
  const groupId = `${id}-vector-group`;
  const allElements: ExcalidrawElement[] = [];

  const container = newElement({
    type: "rectangle",
    x,
    y,
    width,
    height,
    strokeColor: PALETTE.slate300,
    backgroundColor: PALETTE.white,
    fillStyle: "solid",
    strokeWidth: 1.5,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "math-vector",
      operation,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  if (title) {
    allElements.push(
      newTextElement({
        text: title,
        x: x + 12,
        y: y + 8,
        fontSize: 13,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate800,
        groupIds: [groupId],
        customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
      }),
    );
  }

  vectors.forEach((vec, idx) => {
    const startX = origin.x + (vec.originX ?? 0) * scale;
    const startY = origin.y - (vec.originY ?? 0) * scale;
    const endDx = Math.round(vec.dx * scale);
    const endDy = Math.round(-vec.dy * scale);
    const color = vec.color || PALETTE.blue600;
    const mag = Math.hypot(vec.dx, vec.dy).toFixed(2);

    allElements.push(
      newArrowElement({
        type: "arrow",
        x: startX,
        y: startY,
        points: [pointFrom(0, 0), pointFrom(endDx, endDy)],
        strokeColor: color,
        strokeWidth: 2.5,
        roughness: 0,
        endArrowhead: "arrow",
        groupIds: [groupId],
        customData: {
          dslId: `${id}__vec_${idx}`,
          semanticId: id,
          subId: `vec_${idx}`,
          magnitude: Number(mag),
          isAiTeaching: true,
        },
      }),
      newTextElement({
        text: `${vec.label || `v${idx + 1}`} (${vec.dx}, ${vec.dy}) |${mag}|`,
        x: startX + Math.round(endDx / 2) + 6,
        y: startY + Math.round(endDy / 2) - 14,
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: color,
        groupIds: [groupId],
        customData: { dslId: `${id}__vec_lbl_${idx}`, semanticId: id, subId: `vec_lbl_${idx}`, isAiTeaching: true },
      }),
    );

    if (showComponents && idx === 0) {
      allElements.push(
        newLinearElement({
          type: "line",
          x: startX,
          y: startY,
          points: [pointFrom(0, 0), pointFrom(endDx, 0)],
          strokeColor: PALETTE.slate400,
          strokeWidth: 1.25,
          strokeStyle: "dashed",
          roughness: 0,
          groupIds: [groupId],
          customData: { dslId: `${id}__vx_${idx}`, semanticId: id, subId: `vx_${idx}`, isAiTeaching: true },
        }),
        newLinearElement({
          type: "line",
          x: startX + endDx,
          y: startY,
          points: [pointFrom(0, 0), pointFrom(0, endDy)],
          strokeColor: PALETTE.slate400,
          strokeWidth: 1.25,
          strokeStyle: "dashed",
          roughness: 0,
          groupIds: [groupId],
          customData: { dslId: `${id}__vy_${idx}`, semanticId: id, subId: `vy_${idx}`, isAiTeaching: true },
        }),
      );
    }
  });

  if (operation !== "none" && vectors.length >= 2) {
    const rdx =
      operation === "add"
        ? vectors[0].dx + vectors[1].dx
        : vectors[0].dx - vectors[1].dx;
    const rdy =
      operation === "add"
        ? vectors[0].dy + vectors[1].dy
        : vectors[0].dy - vectors[1].dy;
    const px = Math.round(rdx * scale);
    const py = Math.round(-rdy * scale);
    allElements.push(
      newArrowElement({
        type: "arrow",
        x: origin.x,
        y: origin.y,
        points: [pointFrom(0, 0), pointFrom(px, py)],
        strokeColor: PALETTE.rose600,
        strokeWidth: 2.5,
        strokeStyle: "dashed",
        roughness: 0,
        endArrowhead: "arrow",
        groupIds: [groupId],
        customData: { dslId: `${id}__resultant`, semanticId: id, subId: "resultant", isAiTeaching: true },
      }),
      newTextElement({
        text: `R (${rdx}, ${rdy})`,
        x: origin.x + px + 6,
        y: origin.y + py - 10,
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.rose600,
        groupIds: [groupId],
        customData: { dslId: `${id}__resultant_lbl`, semanticId: id, subId: "resultant_lbl", isAiTeaching: true },
      }),
    );
  }

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}
