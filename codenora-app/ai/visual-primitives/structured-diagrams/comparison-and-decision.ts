import {
  newElement,
  newArrowElement,
  newTextElement,
} from "@excalidraw/element";
import { ROUNDNESS } from "@excalidraw/common";
import { pointFrom } from "@excalidraw/math";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { PALETTE, FONT_FAMILY } from "../design-tokens";
import { computePerimeterPoint } from "../../connector-renderer";

import { measureStructuredNodeBox, stampIds } from "./shared";
import type { StructuredDiagramResult } from "./shared";

// ============================================================================
// 4. COMPARISON & DECISION VISUALIZATION
// ============================================================================

export interface ComparisonDiagramProps {
  id: string;
  x: number;
  y: number;
  title?: string;
  leftTitle?: string;
  rightTitle?: string;
  leftItems?: string[];
  rightItems?: string[];
  similarities?: string[];
}

export function createComparisonDiagramPrimitive(
  props: ComparisonDiagramProps,
): StructuredDiagramResult {
  const {
    id,
    x,
    y,
    title = "Side-by-Side Comparison",
    leftTitle = "Option A",
    rightTitle = "Option B",
    leftItems = ["Fast lookup", "Higher memory"],
    rightItems = ["Compact storage", "Linear scan"],
    similarities = ["Deterministic output"],
  } = props;

  const wrapBulletList = (heading: string, items: string[]): string[] => {
    const wrapped: string[] = [heading];
    for (const item of items) {
      const box = measureStructuredNodeBox(`• ${item}`, 180, 24, 30, 12);
      wrapped.push(...box.wrapped.split("\n"));
    }
    return wrapped;
  };
  const leftLines = wrapBulletList(leftTitle, leftItems);
  const rightLines = wrapBulletList(rightTitle, rightItems);
  const maxChars = Math.max(
    24,
    title.length,
    ...leftLines.map((l) => l.length),
    ...rightLines.map((l) => l.length),
  );
  const sideW = Math.max(196, Math.min(320, Math.round(maxChars * 7.2 + 28)));
  const maxLineCount = Math.max(leftLines.length, rightLines.length, 3);
  const sideH = Math.max(120, Math.round(maxLineCount * 18 + 24));
  const sharedText = similarities.length > 0 ? `Shared: ${similarities.join(" · ")}` : "";
  const sharedBox = sharedText ? measureStructuredNodeBox(sharedText, 200, 22, 56, 11) : null;
  const width = Math.max(440, sideW * 2 + 44);
  const height = Math.max(220, 42 + sideH + (sharedBox ? sharedBox.h + 12 : 20));
  const groupId = `${id}-compare-group`;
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
      role: "comparison-diagram",
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  allElements.push(
    newTextElement({
      text: title,
      x: x + 16,
      y: y + 10,
      fontSize: 13,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate900,
      groupIds: [groupId],
      customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
    }),
    newElement({
      type: "rectangle",
      x: x + 16,
      y: y + 38,
      width: sideW,
      height: sideH,
      strokeColor: PALETTE.blue500,
      backgroundColor: PALETTE.blue50,
      fillStyle: "solid",
      strokeWidth: 1.5,
      roughness: 0,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      groupIds: [groupId],
      customData: { dslId: `${id}__left_box`, semanticId: id, subId: "left_box", isAiTeaching: true },
    }),
    newElement({
      type: "rectangle",
      x: x + 28 + sideW,
      y: y + 38,
      width: sideW,
      height: sideH,
      strokeColor: PALETTE.emerald500,
      backgroundColor: PALETTE.emerald50,
      fillStyle: "solid",
      strokeWidth: 1.5,
      roughness: 0,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      groupIds: [groupId],
      customData: { dslId: `${id}__right_box`, semanticId: id, subId: "right_box", isAiTeaching: true },
    }),
    newTextElement({
      text: leftLines.join("\n"),
      x: x + 28,
      y: y + 48,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: { dslId: `${id}__left_txt`, semanticId: id, subId: "left_txt", isAiTeaching: true },
    }),
    newTextElement({
      text: rightLines.join("\n"),
      x: x + 40 + sideW,
      y: y + 48,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: { dslId: `${id}__right_txt`, semanticId: id, subId: "right_txt", isAiTeaching: true },
    }),
  );

  if (sharedBox) {
    allElements.push(
      newTextElement({
        text: sharedBox.wrapped,
        x: x + 18,
        y: y + 48 + sideH,
        fontSize: 11,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate600,
        groupIds: [groupId],
        customData: { dslId: `${id}__shared`, semanticId: id, subId: "shared", isAiTeaching: true },
      }),
    );
  }

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}

export interface DecisionDiagramProps {
  id: string;
  x: number;
  y: number;
  condition?: string;
  branches?: Array<{ label: string; outcome: string; highlight?: boolean }>;
}

export function createDecisionDiagramPrimitive(
  props: DecisionDiagramProps,
): StructuredDiagramResult {
  const {
    id,
    x,
    y,
    condition = "Condition?",
    branches = [
      { label: "Yes", outcome: "Proceed", highlight: true },
      { label: "No", outcome: "Fallback" },
    ],
  } = props;

  const condBox = measureStructuredNodeBox(condition, 150, 76, 20, 12);
  const diamondW = Math.max(160, Math.round(condBox.w * 1.2));
  const diamondH = Math.max(76, Math.round(condBox.h * 1.35));
  const outcomeBoxes = branches.map((b) =>
    measureStructuredNodeBox(b.outcome, 124, 44, 22, 12),
  );
  const maxOutcomeH = Math.max(44, ...outcomeBoxes.map((b) => b.h));
  const slotGap = 28;
  const slotsWidth =
    outcomeBoxes.reduce((s, b) => s + b.w, 0) +
    Math.max(0, outcomeBoxes.length - 1) * slotGap;
  const width = Math.max(340, slotsWidth + 64, diamondW + 64);
  const dy = y + 20;
  const oy = dy + diamondH + 56;
  const height = Math.max(220, oy - y + maxOutcomeH + 28);
  const groupId = `${id}-decision-group`;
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
      role: "decision-diagram",
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  const dcx = x + width / 2;
  const diamondBounds = {
    x: Math.round(dcx - diamondW / 2),
    y: dy,
    width: diamondW,
    height: diamondH,
  };
  const decisionElId = `${id}__decision`;
  const branchBindings: Array<{ id: string; type: "arrow" }> = [];
  const startX = x + Math.round((width - slotsWidth) / 2);

  let cursorX = startX;
  const branchElements: ExcalidrawElement[] = [];
  branches.forEach((b, idx) => {
    const oBox = outcomeBoxes[idx];
    const ox = cursorX;
    cursorX += oBox.w + slotGap;
    const outcomeBounds = { x: ox, y: oy, width: oBox.w, height: oBox.h };
    const outcomeElId = `${id}__outcome_${idx}`;
    const arrId = `${id}__branch_arr_${idx}`;
    const startPt = computePerimeterPoint(
      diamondBounds,
      { x: ox + oBox.w / 2, y: oy + oBox.h / 2 },
      "diamond",
    );
    const endPt = computePerimeterPoint(
      outcomeBounds,
      { x: dcx, y: dy + diamondH / 2 },
      "rectangle",
    );
    const sx = Math.round(startPt.x);
    const sy = Math.round(startPt.y);
    const ex = Math.round(endPt.x);
    const ey = Math.round(endPt.y);
    const arrowEl = newArrowElement({
      type: "arrow",
      x: sx,
      y: sy,
      points: [pointFrom(0, 0), pointFrom(ex - sx, ey - sy)],
      strokeColor: b.highlight ? PALETTE.blue600 : PALETTE.slate500,
      strokeWidth: b.highlight ? 2.5 : 1.75,
      roughness: 0,
      endArrowhead: "arrow",
      groupIds: [groupId],
      customData: { dslId: arrId, semanticId: id, subId: `branch_arr_${idx}`, isAiTeaching: true },
    });
    (arrowEl as any).startBinding = { elementId: decisionElId, focus: 0, gap: 2, fixedPoint: null };
    (arrowEl as any).endBinding = { elementId: outcomeElId, focus: 0, gap: 2, fixedPoint: null };
    branchBindings.push({ id: arrId, type: "arrow" });

    const outLineCount = oBox.wrapped.split("\n").length;
    const outTextH = Math.round(outLineCount * 12 * 1.35);
    branchElements.push(
      arrowEl,
      newTextElement({
        text: b.label,
        x: Math.round((sx + ex) / 2 - Math.min(24, b.label.length * 3)),
        y: Math.round((sy + ey) / 2 - 14),
        fontSize: 11,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: b.highlight ? PALETTE.blue600 : PALETTE.slate700,
        groupIds: [groupId],
        customData: { dslId: `${id}__branch_lbl_${idx}`, semanticId: id, subId: `branch_lbl_${idx}`, isAiTeaching: true },
      }),
      newElement({
        type: "rectangle",
        x: ox,
        y: oy,
        width: oBox.w,
        height: oBox.h,
        strokeColor: b.highlight ? PALETTE.blue600 : PALETTE.slate400,
        backgroundColor: b.highlight ? PALETTE.blue50 : PALETTE.white,
        fillStyle: "solid",
        strokeWidth: b.highlight ? 2.25 : 1.5,
        roughness: 0,
        roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
        groupIds: [groupId],
        boundElements: [{ id: arrId, type: "arrow" }],
        customData: { dslId: outcomeElId, semanticId: id, subId: `outcome_${idx}`, isAiTeaching: true },
      }),
      newTextElement({
        text: oBox.wrapped,
        x: ox + 12,
        y: Math.round(oy + Math.max(8, (oBox.h - outTextH) / 2)),
        fontSize: 12,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate900,
        groupIds: [groupId],
        customData: { dslId: `${id}__outcome_lbl_${idx}`, semanticId: id, subId: `outcome_lbl_${idx}`, isAiTeaching: true },
      }),
    );
  });

  const condLineCount = condBox.wrapped.split("\n").length;
  const condTextH = Math.round(condLineCount * 12 * 1.35);
  allElements.push(
    newElement({
      type: "diamond",
      x: diamondBounds.x,
      y: diamondBounds.y,
      width: diamondBounds.width,
      height: diamondBounds.height,
      strokeColor: PALETTE.amber600,
      backgroundColor: PALETTE.amber50,
      fillStyle: "solid",
      strokeWidth: 2,
      roughness: 0,
      groupIds: [groupId],
      boundElements: branchBindings,
      customData: { dslId: decisionElId, semanticId: id, subId: "decision", isAiTeaching: true },
    }),
    newTextElement({
      text: condBox.wrapped,
      x: Math.round(dcx - Math.min(diamondW * 0.34, condBox.w * 0.42)),
      y: Math.round(dy + Math.max(12, (diamondH - condTextH) / 2)),
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate900,
      groupIds: [groupId],
      customData: { dslId: `${id}__cond_lbl`, semanticId: id, subId: "cond_lbl", isAiTeaching: true },
    }),
    ...branchElements,
  );

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}
