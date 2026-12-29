import { newArrowElement } from "@excalidraw/element";
import { pointFrom } from "@excalidraw/math";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { computePerimeterPoint } from "../../connector-renderer";

export interface StructuredDiagramResult {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
  bounds: { x: number; y: number; width: number; height: number };
}

export function measureStructuredNodeBox(
  label: string,
  minW = 124,
  minH = 44,
  maxLineChars = 22,
  fontSize = 12,
): { w: number; h: number; wrapped: string } {
  const clean = String(label || "").trim() || "Concept";
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let curr = "";
  for (const word of words) {
    if (!curr) {
      curr = word;
    } else if (curr.length + 1 + word.length <= maxLineChars) {
      curr = `${curr} ${word}`;
    } else {
      lines.push(curr);
      curr = word;
    }
  }
  if (curr) lines.push(curr);

  const longest = Math.max(...lines.map((l) => l.length), 6);
  const w = Math.max(minW, Math.min(260, Math.round(longest * (fontSize * 0.62) + 26)));
  const h = Math.max(minH, Math.round(lines.length * (fontSize * 1.4) + 20));
  return { w, h, wrapped: lines.join("\n") };
}

export function buildBoundPerimeterArrow(params: {
  dslId: string;
  semanticId: string;
  subId: string;
  fromBounds: { x: number; y: number; width: number; height: number };
  toBounds: { x: number; y: number; width: number; height: number };
  fromElId: string;
  toElId: string;
  strokeColor: string;
  strokeWidth: number;
  strokeStyle?: "solid" | "dashed" | "dotted";
  startArrowhead?: "arrow" | null;
  endArrowhead?: "arrow" | null;
  groupId: string;
}): ExcalidrawElement {
  const startPt = computePerimeterPoint(
    params.fromBounds,
    {
      x: params.toBounds.x + params.toBounds.width / 2,
      y: params.toBounds.y + params.toBounds.height / 2,
    },
    "rectangle",
  );
  const endPt = computePerimeterPoint(
    params.toBounds,
    {
      x: params.fromBounds.x + params.fromBounds.width / 2,
      y: params.fromBounds.y + params.fromBounds.height / 2,
    },
    "rectangle",
  );
  const sx = Math.round(startPt.x);
  const sy = Math.round(startPt.y);
  const ex = Math.round(endPt.x);
  const ey = Math.round(endPt.y);

  const arrow = newArrowElement({
    type: "arrow",
    x: sx,
    y: sy,
    points: [pointFrom(0, 0), pointFrom(ex - sx, ey - sy)],
    strokeColor: params.strokeColor,
    strokeWidth: params.strokeWidth,
    strokeStyle: params.strokeStyle ?? "solid",
    roughness: 0,
    startArrowhead: params.startArrowhead ?? null,
    endArrowhead: params.endArrowhead !== undefined ? params.endArrowhead : "arrow",
    groupIds: [params.groupId],
    customData: {
      dslId: params.dslId,
      semanticId: params.semanticId,
      subId: params.subId,
      isAiTeaching: true,
    },
  });
  (arrow as any).startBinding = {
    elementId: params.fromElId,
    focus: 0,
    gap: 2,
    fixedPoint: null,
  };
  (arrow as any).endBinding = {
    elementId: params.toElId,
    focus: 0,
    gap: 2,
    fixedPoint: null,
  };
  return arrow;
}

export function stampIds(elements: ExcalidrawElement[]): void {
  for (const el of elements) {
    if (el.customData?.dslId) (el as any).id = el.customData.dslId;
  }
}
