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
// 2. NUMBER LINES
// ============================================================================

export interface NumberLineProps {
  id: string;
  x: number;
  y: number;
  orientation?: "horizontal" | "vertical";
  length?: number;
  min?: number;
  max?: number;
  step?: number;
  format?: "integer" | "decimal" | "fraction";
  title?: string;
  points?: Array<{ value: number; label?: string; color?: string }>;
  highlightRanges?: Array<{ from: number; to: number; color?: string; label?: string }>;
}

function formatTickValue(val: number, format: "integer" | "decimal" | "fraction"): string {
  if (Math.abs(val) < 1e-6) return "0";
  if (format === "decimal") return val.toFixed(1);
  if (format === "fraction") {
    const denom = 2;
    const num = Math.round(val * denom);
    if (num % denom === 0) return String(num / denom);
    return `${num}/${denom}`;
  }
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

export function createNumberLine(props: NumberLineProps): MathPrimitiveResult {
  const {
    id,
    x,
    y,
    orientation = "horizontal",
    length = 420,
    min = -5,
    max = 5,
    step = 1,
    format = "integer",
    title,
    points = [],
    highlightRanges = [],
  } = props;

  const isVertical = orientation === "vertical";
  const width = isVertical ? 140 : length;
  const height = isVertical ? length : 108;
  const span = Math.max(1e-6, max - min);
  const pad = 28;
  const axisLen = Math.max(60, length - pad * 2);

  const valueToCoord = (val: number) => {
    const ratio = (val - min) / span;
    return isVertical
      ? { x: x + 64, y: Math.round(y + pad + (1 - ratio) * axisLen) }
      : { x: Math.round(x + pad + ratio * axisLen), y: y + 54 };
  };

  const groupId = `${id}-number-line-group`;
  const allElements: ExcalidrawElement[] = [];

  const container = newElement({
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
      role: "math-number-line",
      orientation,
      min,
      max,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  if (title) {
    allElements.push(
      newTextElement({
        text: title,
        x: x + 12,
        y: y + 6,
        fontSize: 12,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate800,
        groupIds: [groupId],
        customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
      }),
    );
  }

  const pStart = valueToCoord(min);
  const pEnd = valueToCoord(max);

  allElements.push(
    newArrowElement({
      type: "arrow",
      x: pStart.x,
      y: pStart.y,
      points: [pointFrom(0, 0), pointFrom(pEnd.x - pStart.x, pEnd.y - pStart.y)],
      strokeColor: PALETTE.slate700,
      strokeWidth: 2,
      roughness: 0,
      startArrowhead: "arrow",
      endArrowhead: "arrow",
      groupIds: [groupId],
      customData: { dslId: `${id}__axis`, semanticId: id, subId: "axis", isAiTeaching: true },
    }),
  );

  // Highlight ranges
  for (let r = 0; r < highlightRanges.length; r++) {
    const rng = highlightRanges[r];
    const c1 = valueToCoord(rng.from);
    const c2 = valueToCoord(rng.to);
    allElements.push(
      newElement({
        type: "rectangle",
        x: Math.min(c1.x, c2.x),
        y: isVertical ? Math.min(c1.y, c2.y) : c1.y - 6,
        width: isVertical ? 12 : Math.max(6, Math.abs(c2.x - c1.x)),
        height: isVertical ? Math.max(6, Math.abs(c2.y - c1.y)) : 12,
        strokeColor: rng.color || PALETTE.blue600,
        backgroundColor: PALETTE.blue100,
        fillStyle: "solid",
        strokeWidth: 1.5,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__range_${r}`, semanticId: id, subId: `range_${r}`, isAiTeaching: true },
      }),
    );
  }

  const effStep = Math.max(0.1, step);
  let tIdx = 0;
  for (let v = min; v <= max + 1e-6; v += effStep) {
    const c = valueToCoord(v);
    allElements.push(
      newLinearElement({
        type: "line",
        x: isVertical ? c.x - 5 : c.x,
        y: isVertical ? c.y : c.y - 5,
        points: isVertical
          ? [pointFrom(0, 0), pointFrom(10, 0)]
          : [pointFrom(0, 0), pointFrom(0, 10)],
        strokeColor: PALETTE.slate700,
        strokeWidth: 1.5,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__tick_${tIdx}`, semanticId: id, subId: `tick_${tIdx}`, isAiTeaching: true },
      }),
      newTextElement({
        text: formatTickValue(v, format),
        x: isVertical ? c.x + 12 : c.x - 6,
        y: isVertical ? c.y - 7 : c.y + 10,
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate700,
        groupIds: [groupId],
        customData: { dslId: `${id}__tick_lbl_${tIdx}`, semanticId: id, subId: `tick_lbl_${tIdx}`, isAiTeaching: true },
      }),
    );
    tIdx++;
  }

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const c = valueToCoord(pt.value);
    allElements.push(
      newElement({
        type: "ellipse",
        x: c.x - 6,
        y: c.y - 6,
        width: 12,
        height: 12,
        strokeColor: pt.color || PALETTE.rose600,
        backgroundColor: pt.color || PALETTE.rose500,
        fillStyle: "solid",
        strokeWidth: 2,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__pt_${i}`, semanticId: id, subId: `pt_${i}`, isAiTeaching: true },
      }),
    );
    if (pt.label) {
      allElements.push(
        newTextElement({
          text: pt.label,
          x: isVertical ? c.x - 42 : c.x - 10,
          y: isVertical ? c.y - 8 : c.y - 24,
          fontSize: 11,
          fontFamily: FONT_FAMILY.SANS,
          strokeColor: pt.color || PALETTE.rose600,
          groupIds: [groupId],
          customData: { dslId: `${id}__pt_lbl_${i}`, semanticId: id, subId: `pt_lbl_${i}`, isAiTeaching: true },
        }),
      );
    }
  }

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}
