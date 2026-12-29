import {
  newElement,
  newLinearElement,
  newArrowElement,
  newTextElement,
} from "@excalidraw/element";
import { ROUNDNESS } from "@excalidraw/common";
import { pointFrom } from "@excalidraw/math";

import type { LocalPoint } from "@excalidraw/math";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { PALETTE, FONT_FAMILY } from "../design-tokens";

import { stampIds } from "./shared";
import type { MathPrimitiveResult } from "./shared";

// ============================================================================
// 1. COORDINATE PLANES
// ============================================================================

export interface CoordinatePlaneProps {
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  gridStep?: number;
  showGrid?: boolean;
  showTicks?: boolean;
  xLabel?: string;
  yLabel?: string;
  title?: string;
  points?: Array<{ x: number; y: number; label?: string; color?: string }>;
}

export function createCoordinatePlane(
  props: CoordinatePlaneProps,
): MathPrimitiveResult & {
  worldToCanvas: (wx: number, wy: number) => { x: number; y: number };
  canvasToWorld: (cx: number, cy: number) => { x: number; y: number };
} {
  const {
    id,
    x,
    y,
    width = 360,
    height = 300,
    xMin = -5,
    xMax = 5,
    yMin = -5,
    yMax = 5,
    gridStep = 1,
    showGrid = true,
    showTicks = true,
    xLabel = "x",
    yLabel = "y",
    title,
    points = [],
  } = props;

  const pad = 28;
  const plotX = x + pad;
  const plotY = y + (title ? 34 : pad);
  const plotW = Math.max(80, width - pad * 2);
  const plotH = Math.max(80, height - (title ? 34 : pad) - pad);

  const xSpan = Math.max(1e-6, xMax - xMin);
  const ySpan = Math.max(1e-6, yMax - yMin);

  const worldToCanvas = (wx: number, wy: number) => ({
    x: Math.round(plotX + ((wx - xMin) / xSpan) * plotW),
    y: Math.round(plotY + ((yMax - wy) / ySpan) * plotH),
  });

  const canvasToWorld = (cx: number, cy: number) => ({
    x: xMin + ((cx - plotX) / plotW) * xSpan,
    y: yMax - ((cy - plotY) / plotH) * ySpan,
  });

  const groupId = `${id}-math-plane-group`;
  const allElements: ExcalidrawElement[] = [];

  const frame = newElement({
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
      role: "math-coordinate-plane",
      xMin,
      xMax,
      yMin,
      yMax,
      gridStep,
      isAiTeaching: true,
    },
  });
  allElements.push(frame);

  if (title) {
    allElements.push(
      newTextElement({
        text: title,
        x: x + 12,
        y: y + 8,
        fontSize: 13,
        fontFamily: FONT_FAMILY.SANS,
        textAlign: "left",
        verticalAlign: "top",
        strokeColor: PALETTE.slate800,
        groupIds: [groupId],
        customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
      }),
    );
  }

  const step = Math.max(0.1, gridStep);
  if (showGrid) {
    for (let gx = Math.ceil(xMin / step) * step; gx <= xMax + 1e-6; gx += step) {
      const pTop = worldToCanvas(gx, yMax);
      const pBot = worldToCanvas(gx, yMin);
      allElements.push(
        newLinearElement({
          type: "line",
          x: pTop.x,
          y: pTop.y,
          points: [pointFrom(0, 0), pointFrom(0, pBot.y - pTop.y)],
          strokeColor: PALETTE.slate200,
          strokeWidth: 1,
          roughness: 0,
          groupIds: [groupId],
          customData: { dslId: `${id}__vgrid_${gx}`, semanticId: id, subId: `vgrid_${gx}`, isAiTeaching: true },
        }),
      );
    }
    for (let gy = Math.ceil(yMin / step) * step; gy <= yMax + 1e-6; gy += step) {
      const pLeft = worldToCanvas(xMin, gy);
      const pRight = worldToCanvas(xMax, gy);
      allElements.push(
        newLinearElement({
          type: "line",
          x: pLeft.x,
          y: pLeft.y,
          points: [pointFrom(0, 0), pointFrom(pRight.x - pLeft.x, 0)],
          strokeColor: PALETTE.slate200,
          strokeWidth: 1,
          roughness: 0,
          groupIds: [groupId],
          customData: { dslId: `${id}__hgrid_${gy}`, semanticId: id, subId: `hgrid_${gy}`, isAiTeaching: true },
        }),
      );
    }
  }

  // X and Y axes
  const yAxisWorldX = xMin <= 0 && xMax >= 0 ? 0 : xMin;
  const xAxisWorldY = yMin <= 0 && yMax >= 0 ? 0 : yMin;
  const xLeft = worldToCanvas(xMin, xAxisWorldY);
  const xRight = worldToCanvas(xMax, xAxisWorldY);
  const yTop = worldToCanvas(yAxisWorldX, yMax);
  const yBot = worldToCanvas(yAxisWorldX, yMin);

  allElements.push(
    newArrowElement({
      type: "arrow",
      x: xLeft.x,
      y: xLeft.y,
      points: [pointFrom(0, 0), pointFrom(xRight.x - xLeft.x, 0)],
      strokeColor: PALETTE.slate700,
      strokeWidth: 2,
      roughness: 0,
      endArrowhead: "arrow",
      groupIds: [groupId],
      customData: { dslId: `${id}__xaxis`, semanticId: id, subId: "xaxis", isAiTeaching: true },
    }),
    newArrowElement({
      type: "arrow",
      x: yBot.x,
      y: yBot.y,
      points: [pointFrom(0, 0), pointFrom(0, yTop.y - yBot.y)],
      strokeColor: PALETTE.slate700,
      strokeWidth: 2,
      roughness: 0,
      endArrowhead: "arrow",
      groupIds: [groupId],
      customData: { dslId: `${id}__yaxis`, semanticId: id, subId: "yaxis", isAiTeaching: true },
    }),
    newTextElement({
      text: xLabel,
      x: xRight.x + 6,
      y: xRight.y - 10,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: { dslId: `${id}__xlabel`, semanticId: id, subId: "xlabel", isAiTeaching: true },
    }),
    newTextElement({
      text: yLabel,
      x: yTop.x + 6,
      y: yTop.y - 16,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: { dslId: `${id}__ylabel`, semanticId: id, subId: "ylabel", isAiTeaching: true },
    }),
  );

  if (showTicks) {
    const labelStride = Math.max(1, Math.ceil((xMax - xMin) / (step * 10)));
    let idx = 0;
    for (let tx = Math.ceil(xMin / step) * step; tx <= xMax + 1e-6; tx += step) {
      if (Math.abs(tx) > 1e-6 && idx % labelStride === 0) {
        const pt = worldToCanvas(tx, xAxisWorldY);
        allElements.push(
          newTextElement({
            text: Number.isInteger(tx) ? String(tx) : tx.toFixed(1),
            x: pt.x - 6,
            y: pt.y + 4,
            fontSize: 10,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: PALETTE.slate500,
            groupIds: [groupId],
            customData: { dslId: `${id}__xtick_${idx}`, semanticId: id, subId: `xtick_${idx}`, isAiTeaching: true },
          }),
        );
      }
      idx++;
    }
  }

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const cp = worldToCanvas(p.x, p.y);
    allElements.push(
      newElement({
        type: "ellipse",
        x: cp.x - 5,
        y: cp.y - 5,
        width: 10,
        height: 10,
        strokeColor: p.color || PALETTE.blue600,
        backgroundColor: p.color || PALETTE.blue500,
        fillStyle: "solid",
        strokeWidth: 1.5,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__pt_${i}`, semanticId: id, subId: `pt_${i}`, isAiTeaching: true },
      }),
    );
    if (p.label) {
      allElements.push(
        newTextElement({
          text: p.label,
          x: cp.x + 8,
          y: cp.y - 12,
          fontSize: 11,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: p.color || PALETTE.blue600,
          groupIds: [groupId],
          customData: { dslId: `${id}__pt_lbl_${i}`, semanticId: id, subId: `pt_lbl_${i}`, isAiTeaching: true },
        }),
      );
    }
  }

  stampIds(allElements);
  return {
    primaryElement: frame,
    allElements,
    bounds: { x, y, width, height },
    worldToCanvas,
    canvasToWorld,
  };
}

// ============================================================================
// 3. FUNCTION GRAPHS
// ============================================================================

export type MathFunctionKind =
  | "linear"
  | "quadratic"
  | "polynomial"
  | "exponential"
  | "logarithmic"
  | "trigonometric"
  | "piecewise";

export interface FunctionCurveSpec {
  id?: string;
  kind: MathFunctionKind;
  label?: string;
  color?: string;
  a?: number;
  b?: number;
  c?: number;
  evaluate?: (x: number) => number;
  tangentAt?: number;
}

export interface FunctionGraphProps extends CoordinatePlaneProps {
  functions?: FunctionCurveSpec[];
}

export function evaluateMathFunction(spec: FunctionCurveSpec, x: number): number {
  if (spec.evaluate) return spec.evaluate(x);
  const a = spec.a ?? 1;
  const b = spec.b ?? 0;
  const c = spec.c ?? 0;
  switch (spec.kind) {
    case "linear":
      return a * x + b;
    case "quadratic":
      return a * x * x + b * x + c;
    case "polynomial":
      return a * x * x * x + b * x + c;
    case "exponential":
      return a * Math.exp(0.5 * x) + c;
    case "logarithmic":
      return x > 0.05 ? a * Math.log(x) + b : NaN;
    case "trigonometric":
      return a * Math.sin((b || 1) * x) + c;
    case "piecewise":
      return x < 0 ? -x : a * x;
    default:
      return x;
  }
}

export function createFunctionGraph(props: FunctionGraphProps): MathPrimitiveResult {
  const {
    id,
    xMin = -5,
    xMax = 5,
    yMin = -5,
    yMax = 5,
    functions = [{ kind: "quadratic", a: 0.4, b: 0, c: -1, label: "f(x) = 0.4x² - 1" }],
  } = props;

  const plane = createCoordinatePlane({ ...props, xMin, xMax, yMin, yMax });
  const allElements = [...plane.allElements];
  const groupId = plane.primaryElement.groupIds[0];
  const samples = 28;

  functions.forEach((fn, fIdx) => {
    const color = fn.color || (fIdx % 2 === 0 ? PALETTE.blue600 : PALETTE.purple600);
    const canvasPts: Array<{ x: number; y: number }> = [];
    for (let s = 0; s <= samples; s++) {
      const wx = xMin + (s / samples) * (xMax - xMin);
      const wy = evaluateMathFunction(fn, wx);
      if (Number.isFinite(wy) && wy >= yMin - 0.5 && wy <= yMax + 0.5) {
        const clampedY = Math.max(yMin, Math.min(yMax, wy));
        canvasPts.push(plane.worldToCanvas(wx, clampedY));
      }
    }

    if (canvasPts.length >= 2) {
      const origin = canvasPts[0];
      const localPts: LocalPoint[] = canvasPts.map((pt) =>
        pointFrom(pt.x - origin.x, pt.y - origin.y),
      );
      allElements.push(
        newLinearElement({
          type: "line",
          x: origin.x,
          y: origin.y,
          points: localPts,
          strokeColor: color,
          strokeWidth: 2.5,
          roughness: 0,
          roundness: { type: ROUNDNESS.PROPORTIONAL_RADIUS },
          groupIds: [groupId],
          customData: {
            dslId: `${id}__fn_${fIdx}`,
            semanticId: id,
            subId: `fn_${fIdx}`,
            functionKind: fn.kind,
            isAiTeaching: true,
          },
        }),
      );

      if (fn.label) {
        const last = canvasPts[canvasPts.length - 1];
        allElements.push(
          newTextElement({
            text: fn.label,
            x: Math.min(plane.bounds.x + plane.bounds.width - 90, last.x - 40),
            y: Math.max(plane.bounds.y + 8, last.y - 22),
            fontSize: 12,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: color,
            groupIds: [groupId],
            customData: {
              dslId: `${id}__fn_lbl_${fIdx}`,
              semanticId: id,
              subId: `fn_lbl_${fIdx}`,
              isAiTeaching: true,
            },
          }),
        );
      }
    }

    if (typeof fn.tangentAt === "number") {
      const x0 = fn.tangentAt;
      const y0 = evaluateMathFunction(fn, x0);
      const eps = 0.01;
      const slope =
        (evaluateMathFunction(fn, x0 + eps) - evaluateMathFunction(fn, x0 - eps)) /
        (2 * eps);
      if (Number.isFinite(y0) && Number.isFinite(slope)) {
        const p1 = plane.worldToCanvas(x0 - 1.5, y0 - 1.5 * slope);
        const p2 = plane.worldToCanvas(x0 + 1.5, y0 + 1.5 * slope);
        allElements.push(
          newLinearElement({
            type: "line",
            x: p1.x,
            y: p1.y,
            points: [pointFrom(0, 0), pointFrom(p2.x - p1.x, p2.y - p1.y)],
            strokeColor: PALETTE.amber600,
            strokeWidth: 1.75,
            strokeStyle: "dashed",
            roughness: 0,
            groupIds: [groupId],
            customData: {
              dslId: `${id}__tangent_${fIdx}`,
              semanticId: id,
              subId: `tangent_${fIdx}`,
              isAiTeaching: true,
            },
          }),
        );
      }
    }
  });

  stampIds(allElements);
  return {
    primaryElement: plane.primaryElement,
    allElements,
    bounds: plane.bounds,
    worldToCanvas: plane.worldToCanvas,
  };
}
