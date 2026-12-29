/**
 * Pointer annotation, explanation card, and step divider renderers.
 */

import {
  newArrowElement,
  newElement,
  newTextElement,
} from "@excalidraw/element";
import { pointFrom } from "@excalidraw/math";
import type { LocalPoint } from "@excalidraw/math";
import { ROUNDNESS } from "@excalidraw/common";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { computeSceneBounds } from "../layout-engine";
import type { LayoutBounds } from "../layout-engine";
import type {
  AnnotatePointerAction,
  CreateDividerAction,
  CreateExplanationBlockAction,
} from "../visual-dsl";
import {
  LAYOUT,
  mapStrokeColor,
  mapStrokeStyle,
} from "./styles-and-geometry";
import type { RenderContext } from "./render-context";

// Annotate Pointer Renderer
// ============================================================================

/**
 * Renders a `annotate_pointer` action as a label + downward (or upward) arrow
 * that points at the exact bounding box of the target element.
 *
 * For placement: "above":
 *   label text
 *      ↓         ← arrow from label bottom to target top-center
 *   [target]
 *
 * For placement: "below":
 *   [target]
 *      ↓         ← arrow from target bottom-center downward, label below
 *   label text
 */
export function renderAnnotatePointer(
  action: AnnotatePointerAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const targetRecord = context.getRecord(action.target);
  if (!targetRecord) {
    context.addError(
      `annotate_pointer '${action.id}': target '${action.target}' not found in registry`,
    );
    return [];
  }

  const { ARRAY_POINTER_OFFSET: PTR_OFF } = LAYOUT;
  const tb = targetRecord.bounds;
  const strokeColor = mapStrokeColor(action.color ?? "neutral");
  const offset = action.offset ?? 0;

  const elements: ExcalidrawElement[] = [];

  const targetCenterX = Math.round(tb.x + tb.width / 2);
  const targetCenterY = Math.round(tb.y + tb.height / 2);
  const labelFontSize = 14;

  if (action.placement === "above") {
    const arrowEndY = tb.y;
    const arrowStartY = arrowEndY - PTR_OFF - offset;
    const dy = arrowEndY - arrowStartY;

    const arrowEl = newArrowElement({
      type: "arrow",
      x: targetCenterX,
      y: arrowStartY,
      width: 1,
      height: Math.max(Math.abs(dy), 1),
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(0, dy)],
      startArrowhead: null,
      endArrowhead: "arrow",
      strokeColor,
      strokeWidth: 2,
      roughness: 0,
      customData: { dslId: `${action.id}-arrow` },
    });

    const labelEl = newTextElement({
      text: action.label,
      x: targetCenterX,
      y: arrowStartY - labelFontSize - 4,
      fontSize: labelFontSize,
      fontFamily: 1,
      textAlign: "center",
      verticalAlign: "top",
      strokeColor,
      customData: { dslId: `${action.id}-label` },
    });

    elements.push(arrowEl, labelEl);
    context.register(action.id, arrowEl, labelEl, elements);
  } else if (action.placement === "below") {
    const arrowStartY = tb.y + tb.height;
    const arrowEndY = arrowStartY + PTR_OFF + offset;
    const dy = arrowEndY - arrowStartY;

    const arrowEl = newArrowElement({
      type: "arrow",
      x: targetCenterX,
      y: arrowStartY,
      width: 1,
      height: Math.max(Math.abs(dy), 1),
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(0, dy)],
      startArrowhead: null,
      endArrowhead: "arrow",
      strokeColor,
      strokeWidth: 2,
      roughness: 0,
      customData: { dslId: `${action.id}-arrow` },
    });

    const labelEl = newTextElement({
      text: action.label,
      x: targetCenterX,
      y: arrowEndY + 4,
      fontSize: labelFontSize,
      fontFamily: 1,
      textAlign: "center",
      verticalAlign: "top",
      strokeColor,
      customData: { dslId: `${action.id}-label` },
    });

    elements.push(arrowEl, labelEl);
    context.register(action.id, arrowEl, labelEl, elements);
  } else if (action.placement === "left") {
    const arrowEndX = tb.x;
    const arrowStartX = arrowEndX - PTR_OFF - offset;
    const dx = arrowEndX - arrowStartX;

    const arrowEl = newArrowElement({
      type: "arrow",
      x: arrowStartX,
      y: targetCenterY,
      width: Math.max(Math.abs(dx), 1),
      height: 1,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(dx, 0)],
      startArrowhead: null,
      endArrowhead: "arrow",
      strokeColor,
      strokeWidth: 2,
      roughness: 0,
      customData: { dslId: `${action.id}-arrow` },
    });

    const labelEl = newTextElement({
      text: action.label,
      x: arrowStartX - 4,
      y: targetCenterY - labelFontSize / 2,
      fontSize: labelFontSize,
      fontFamily: 1,
      textAlign: "right",
      verticalAlign: "middle",
      strokeColor,
      customData: { dslId: `${action.id}-label` },
    });

    elements.push(arrowEl, labelEl);
    context.register(action.id, arrowEl, labelEl, elements);
  } else if (action.placement === "right") {
    const arrowStartX = tb.x + tb.width;
    const arrowEndX = arrowStartX + PTR_OFF + offset;
    const dx = arrowEndX - arrowStartX;

    const arrowEl = newArrowElement({
      type: "arrow",
      x: arrowStartX,
      y: targetCenterY,
      width: Math.max(Math.abs(dx), 1),
      height: 1,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(dx, 0)],
      startArrowhead: null,
      endArrowhead: "arrow",
      strokeColor,
      strokeWidth: 2,
      roughness: 0,
      customData: { dslId: `${action.id}-arrow` },
    });

    const labelEl = newTextElement({
      text: action.label,
      x: arrowEndX + 4,
      y: targetCenterY - labelFontSize / 2,
      fontSize: labelFontSize,
      fontFamily: 1,
      textAlign: "left",
      verticalAlign: "middle",
      strokeColor,
      customData: { dslId: `${action.id}-label` },
    });

    elements.push(arrowEl, labelEl);
    context.register(action.id, arrowEl, labelEl, elements);
  }

  return elements;
}

/**
 * Renders an educational explanation card directly below or near the main data structure.
 * Displays step title, formatted pedagogical explanation, calculations, and insights.
 */
export function renderCreateExplanationBlock(
  action: CreateExplanationBlockAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];

  // Determine anchor bounds from context registry
  const reg = context.getRegistry();
  const boundsList: LayoutBounds[] = [];
  for (const record of reg.values()) {
    if (record.primaryElement.customData?.role !== "explanation-card") {
      boundsList.push(record.bounds);
    }
  }

  let anchorBounds = {
    x: context.cursor.x,
    y: context.cursor.y,
    width: 520,
    height: 100,
  };

  if (action.relativeTo) {
    const relRecord = context.getRecord(action.relativeTo);
    if (relRecord) {
      anchorBounds = relRecord.bounds;
    }
  } else if (boundsList.length > 0) {
    anchorBounds = computeSceneBounds(boundsList);
  }

  // Card placement: 36px below the bottom of the data structure
  const CARD_WIDTH = Math.min(Math.max(anchorBounds.width, 680), 840);
  const cardX = anchorBounds.x;
  const cardY = anchorBounds.y + anchorBounds.height + 36;

  const PADDING = 22;
  let currentY = cardY + PADDING;

  // 1. Title & Step Badge text
  const stepBadge = action.stepNumber
    ? `Step ${action.stepNumber}${
        action.totalSteps ? ` of ${action.totalSteps}` : ""
      }: `
    : "";
  const titleTextStr = `${stepBadge}${action.title}`;

  const titleEl = newTextElement({
    text: titleTextStr,
    x: cardX + PADDING,
    y: currentY,
    fontSize: 18,
    fontFamily: 1,
    textAlign: "left",
    verticalAlign: "top",
    strokeColor: "#1971c2", // Primary blue
    customData: { dslId: `${action.id}-title` },
  });
  elements.push(titleEl);
  currentY += 32;

  // 2. Explanation body text
  const bodyEl = newTextElement({
    text: action.explanation,
    x: cardX + PADDING,
    y: currentY,
    fontSize: 15,
    fontFamily: 1,
    textAlign: "left",
    verticalAlign: "top",
    strokeColor: "#212529",
    width: CARD_WIDTH - PADDING * 2,
    customData: { dslId: `${action.id}-body` },
  });
  elements.push(bodyEl);
  currentY += Math.max(bodyEl.height, 40) + 14;

  // 3. Optional Calculation / Formula section
  if (action.calculations) {
    const calcEl = newTextElement({
      text: `📐 ${action.calculations}`,
      x: cardX + PADDING,
      y: currentY,
      fontSize: 14,
      fontFamily: 3, // monospace
      textAlign: "left",
      verticalAlign: "top",
      strokeColor: "#0c8599", // cyan/teal
      width: CARD_WIDTH - PADDING * 2,
      customData: { dslId: `${action.id}-calc` },
    });
    elements.push(calcEl);
    currentY += Math.max(calcEl.height, 24) + 10;
  }

  // 4. Optional Pedagogical Insight callout
  if (action.insight) {
    const insightEl = newTextElement({
      text: `💡 Key Insight: ${action.insight}`,
      x: cardX + PADDING,
      y: currentY,
      fontSize: 14,
      fontFamily: 1,
      textAlign: "left",
      verticalAlign: "top",
      strokeColor: "#e8590c", // orange accent
      width: CARD_WIDTH - PADDING * 2,
      customData: { dslId: `${action.id}-insight` },
    });
    elements.push(insightEl);
    currentY += Math.max(insightEl.height, 24) + 10;
  }

  const CARD_HEIGHT = Math.max(currentY - cardY + PADDING / 2, 90);

  // 5. Card background rectangle (rendered underneath texts)
  const cardBg = newElement({
    type: "rectangle",
    x: cardX,
    y: cardY,
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    strokeColor: "#ced4da",
    backgroundColor: "#f8f9fa",
    fillStyle: "solid",
    strokeWidth: 1,
    roughness: 0,
    roundness: { type: ROUNDNESS.PROPORTIONAL_RADIUS },
    customData: {
      dslId: action.id,
      role: "explanation-card",
      semanticType: "explanation_card",
    },
  });

  elements.unshift(cardBg);
  context.register(action.id, cardBg, titleEl, elements);
  return elements;
}

/**
 * Renders a clean divider line separating vertical lesson steps.
 */
export function renderCreateDivider(
  action: CreateDividerAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const x = action.x ?? context.options.startX;
  const y = action.y ?? context.cursor.y;
  const width = action.width ?? 780;

  const line = newArrowElement({
    type: "arrow",
    x,
    y,
    width,
    height: 0,
    points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(width, 0)],
    startArrowhead: null,
    endArrowhead: null,
    strokeColor: action.style?.color
      ? mapStrokeColor(action.style.color)
      : "#dee2e6",
    strokeStyle: action.style?.strokeStyle
      ? mapStrokeStyle(action.style.strokeStyle)
      : "dashed",
    strokeWidth: 2,
    roughness: 0,
    customData: {
      dslId: action.id,
      role: "step-divider",
      semanticType: "divider",
    },
  });

  const elements: ExcalidrawElement[] = [line];

  if (action.label) {
    const labelEl = newTextElement({
      text: action.label,
      x: x + 16,
      y: y - 22,
      fontSize: 12,
      fontFamily: 1,
      textAlign: "left",
      verticalAlign: "bottom",
      strokeColor: "#868e96",
      customData: { dslId: `${action.id}-label` },
    });
    elements.push(labelEl);
  }

  context.register(action.id, line, undefined, elements);
  return elements;
}
