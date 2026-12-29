/**
 * Linear structure renderers (array, linked list, stack) and shared
 * highlight-to-semantic-color helper.
 */

import {
  newArrowElement,
  newElement,
  newElementWith,
  newTextElement,
} from "@excalidraw/element";
import { pointFrom } from "@excalidraw/math";
import type { LocalPoint } from "@excalidraw/math";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import type {
  AnnotatePointerAction,
  ArrayElementHighlight,
  CreateArrayAction,
  CreateLinkedListAction,
  CreateStackAction,
  SemanticColor,
} from "../visual-dsl";
import {
  LAYOUT,
  mapBackgroundColor,
  mapStrokeColor,
} from "./styles-and-geometry";
import type { RenderContext } from "./render-context";
import { renderAnnotatePointer } from "./annotations";

// ============================================================================
// Semantic Array Renderer
// ============================================================================

/** Maps an ArrayElementHighlight or SemanticColor to a SemanticColor for the cell stroke/bg */
export function highlightToColor(
  h?: ArrayElementHighlight | SemanticColor,
): SemanticColor | undefined {
  switch (h) {
    case "low":
    case "high":
      return "accent";
    case "mid":
      return "warning";
    case "target":
    case "found":
      return "success";
    case "eliminated":
      return "neutral";
    case "default":
    case "primary":
    case "secondary":
    case "accent":
    case "neutral":
    case "success":
    case "warning":
    case "danger":
    case "info":
      return h;
    default:
      return undefined;
  }
}

/**
 * Renders a `create_array` action into a deterministic horizontal layout.
 *
 * Layout (from left to right):
 *   [optional title above]
 *   ┌──┬──┬──┬──┐
 *   │  │  │  │  │   ← ARRAY_ELEMENT_HEIGHT px tall
 *   └──┴──┴──┴──┘
 *    0  1  2  3     ← index labels below, ARRAY_INDEX_OFFSET px gap
 *
 * Registry:
 *   ${id}          → full array bounding box
 *   ${id}-${index} → per-element bounding box
 */
function renderCreateArray(
  action: CreateArrayAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const {
    ARRAY_ELEMENT_WIDTH: W,
    ARRAY_ELEMENT_HEIGHT: H,
    ARRAY_ELEMENT_GAP: GAP,
    ARRAY_INDEX_OFFSET: IDX_OFF,
    ARRAY_LABEL_OFFSET: LBL_OFF,
  } = LAYOUT;

  const elements: ExcalidrawElement[] = [];
  const n = action.elements.length;
  if (n === 0) {
    context.addError(`create_array '${action.id}' has no elements`);
    return [];
  }

  // Determine origin. Use explicit x/y if provided, otherwise cursor position.
  const titleHeight = action.label ? LBL_OFF : 0;
  const originX = action.x !== undefined ? action.x : context.cursor.x;
  const originY =
    action.y !== undefined ? action.y : context.cursor.y + titleHeight;

  // Optional title above array
  if (action.label) {
    const titleEl = newTextElement({
      text: action.label,
      x: originX,
      y: originY - titleHeight,
      fontSize: 16,
      fontFamily: 1,
      textAlign: "left",
      verticalAlign: "top",
      strokeColor: "#1e1e1e",
      customData: { dslId: `${action.id}-title` },
    });
    elements.push(titleEl);
  }

  for (let i = 0; i < n; i++) {
    const el = action.elements[i];
    const cellX = originX + i * (W + GAP);
    const cellY = originY;

    const color = highlightToColor(el.highlight);
    const strokeColor = mapStrokeColor(color);
    const backgroundColor = color ? mapBackgroundColor(color) : "#ffffff";

    // Cell rectangle
    const rect = newElement({
      type: "rectangle",
      x: cellX,
      y: cellY,
      width: W,
      height: H,
      strokeColor,
      backgroundColor,
      fillStyle: "solid",
      strokeWidth: 2,
      roughness: 0,
      roundness: null,
      customData: {
        dslId: `${action.id}-${i}`,
        role: "array-element",
        semanticType: "array_element",
        arrayId: action.id,
        index: i,
        value: el.value,
      },
    });

    // Value label centered in cell
    const valueText = newTextElement({
      text: String(el.value),
      x: cellX + W / 2,
      y: cellY + H / 2,
      fontSize: 18,
      fontFamily: 1,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: rect.id,
      strokeColor,
      customData: { dslId: `${action.id}-${i}-val` },
    });

    const boundRect = newElementWith(rect, {
      boundElements: [{ type: "text", id: valueText.id }],
    });

    elements.push(boundRect, valueText);

    // Index label below the cell (gray, small)
    const indexLabel = newTextElement({
      text: String(i),
      x: cellX + W / 2,
      y: cellY + H + IDX_OFF,
      fontSize: 13,
      fontFamily: 1,
      textAlign: "center",
      verticalAlign: "top",
      strokeColor: "#868e96",
      customData: { dslId: `${action.id}-${i}-idx` },
    });
    elements.push(indexLabel);

    // Register the per-element record
    context.register(`${action.id}-${i}`, boundRect, valueText, [
      boundRect,
      valueText,
      indexLabel,
    ]);
  }

  // Register the full-array record spanning all elements
  const totalWidth = n * W + (n - 1) * GAP;

  // Invisible container element for the full-array registry entry
  const arrayContainer = newElement({
    type: "rectangle",
    x: originX,
    y: originY,
    width: totalWidth,
    height: H,
    strokeColor: "transparent",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 0,
    opacity: 0,
    roughness: 0,
    roundness: null,
    customData: {
      dslId: action.id,
      role: "container",
      arrayId: action.id,
    },
  });
  elements.push(arrayContainer);

  const metadata: ExcalidrawElement[] = [arrayContainer];
  if (action.label && elements.length > 0) {
    // find titleEl in elements since we don't have it in scope
    const title = elements.find(
      (e) => (e.customData as any)?.dslId === `${action.id}-title`,
    );
    if (title) {
      metadata.push(title);
    }
  }

  context.register(action.id, arrayContainer, undefined, metadata);

  // Set cursor to the right of the full array
  context.cursor.x = originX + totalWidth + context.options.horizontalGap;
  context.cursor.y = originY;

  return elements;
}

function renderCreateLinkedList(
  action: CreateLinkedListAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const {
    ARRAY_ELEMENT_WIDTH: W,
    ARRAY_ELEMENT_HEIGHT: H,
    ARRAY_ELEMENT_GAP: GAP,
    ARRAY_LABEL_OFFSET: LBL_OFF,
  } = LAYOUT;

  const NODE_GAP = GAP + 40; // Space for arrows

  const elements: ExcalidrawElement[] = [];
  const n = action.elements.length;

  const titleHeight = action.label ? LBL_OFF : 0;
  const originX = context.cursor.x;
  const originY = context.cursor.y + titleHeight;

  if (action.label) {
    const titleEl = newTextElement({
      text: action.label,
      x: originX,
      y: originY - titleHeight,
      fontSize: 16,
      fontFamily: 1,
      textAlign: "left",
      verticalAlign: "top",
      strokeColor: "#1e1e1e",
      customData: { dslId: `${action.id}-title` },
    });
    elements.push(titleEl);
  }

  if (n === 0) {
    return elements;
  }

  let lastNodeX = originX;
  const nodeElements: ExcalidrawElement[] = [];

  for (let i = 0; i < n; i++) {
    const el = action.elements[i];
    const cellX = originX + i * (W + NODE_GAP);
    const cellY = originY;
    lastNodeX = cellX;

    const color = highlightToColor(el.highlight);
    const strokeColor = mapStrokeColor(color);
    const backgroundColor = color ? mapBackgroundColor(color) : "#ffffff";

    const rect = newElement({
      type: "rectangle",
      x: cellX,
      y: cellY,
      width: W,
      height: H,
      strokeColor,
      backgroundColor,
      fillStyle: "solid",
      strokeWidth: 2,
      roughness: 0,
      roundness: null,
      customData: {
        dslId: `${action.id}-${i}`,
        role: "linked-list-node",
        semanticType: "linked_list_node",
        listId: action.id,
        index: i,
        value: el.value,
      },
    });

    const valueText = newTextElement({
      text: String(el.value),
      x: cellX + W / 2,
      y: cellY + H / 2,
      fontSize: 18,
      fontFamily: 1,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: rect.id,
      strokeColor,
      customData: { dslId: `${action.id}-${i}-val` },
    });

    const boundRect = newElementWith(rect, {
      boundElements: [{ type: "text", id: valueText.id }],
    });

    elements.push(boundRect, valueText);
    nodeElements.push(boundRect);
    context.register(`${action.id}-${i}`, boundRect, valueText, [
      boundRect,
      valueText,
    ]);
    if ((el as any).id) {
      context.register(`${action.id}-${(el as any).id}`, boundRect, valueText, [
        boundRect,
        valueText,
      ]);
    }

    if (i < n - 1) {
      const arrowStartX = cellX + W;
      const arrowEndX = arrowStartX + NODE_GAP;
      const arrowY = cellY + H / 2;
      const dx = arrowEndX - arrowStartX;

      const arrow = newArrowElement({
        type: "arrow",
        x: arrowStartX,
        y: arrowY,
        width: Math.max(Math.abs(dx), 1),
        height: 1,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(dx, 0)],
        startArrowhead: action.variant === "doubly" ? "arrow" : null,
        endArrowhead: "arrow",
        strokeColor: "#1e1e1e",
        strokeWidth: 2,
        roughness: 0,
        customData: { dslId: `${action.id}-edge-${i}` },
      });
      elements.push(arrow);
    }
  }

  // Null node
  const nullX = lastNodeX + W + NODE_GAP;
  const nullY = originY + H / 2;
  const nullText = newTextElement({
    text: "NULL",
    x: nullX,
    y: nullY - 9, // adjust for center
    fontSize: 14,
    fontFamily: 1,
    textAlign: "center",
    verticalAlign: "middle",
    strokeColor: "#868e96",
    customData: { dslId: `${action.id}-null` },
  });

  const lastArrowStartX = lastNodeX + W;
  const dx = nullX - lastArrowStartX - 10;
  const lastArrow = newArrowElement({
    type: "arrow",
    x: lastArrowStartX,
    y: originY + H / 2,
    width: Math.max(Math.abs(dx), 1),
    height: 1,
    points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(dx, 0)],
    startArrowhead: null,
    endArrowhead: "arrow",
    strokeColor: "#1e1e1e",
    strokeWidth: 2,
    roughness: 0,
    customData: { dslId: `${action.id}-edge-null` },
  });

  elements.push(nullText, lastArrow);
  context.register(`${action.id}-null`, nullText, nullText, [nullText]);

  const totalWidth = nullX + 40 - originX;
  const listContainer = newElement({
    type: "rectangle",
    x: originX,
    y: originY,
    width: totalWidth,
    height: H,
    strokeColor: "transparent",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 0,
    opacity: 0,
    roughness: 0,
    roundness: null,
    customData: { dslId: action.id, role: "container" },
  });
  elements.push(listContainer);
  context.register(action.id, listContainer, undefined, [listContainer]);

  context.cursor.x = originX + totalWidth + context.options.horizontalGap;
  context.cursor.y = originY;

  return elements;
}

function renderCreateStack(
  action: CreateStackAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const {
    STACK_ELEMENT_WIDTH: W,
    STACK_ELEMENT_HEIGHT: H,
    STACK_GAP: GAP,
    ARRAY_LABEL_OFFSET: LBL_OFF,
  } = LAYOUT;
  const elements: ExcalidrawElement[] = [];
  const n = action.elements.length;

  const titleHeight = action.label ? LBL_OFF : 0;
  const originX = context.cursor.x;
  const originY = context.cursor.y + titleHeight;

  if (action.label) {
    const titleEl = newTextElement({
      text: action.label,
      x: originX,
      y: originY - titleHeight,
      fontSize: 16,
      fontFamily: 1,
      textAlign: "left",
      verticalAlign: "top",
      strokeColor: "#1e1e1e",
      customData: { dslId: `${action.id}-title` },
    });
    elements.push(titleEl);
  }

  for (let i = 0; i < n; i++) {
    const el = action.elements[i];
    const cellX = originX;
    const cellY = originY + i * (H + GAP);

    const color = highlightToColor(el.highlight);
    const strokeColor = mapStrokeColor(color);
    const backgroundColor = color ? mapBackgroundColor(color) : "#ffffff";

    const rect = newElement({
      type: "rectangle",
      x: cellX,
      y: cellY,
      width: W,
      height: H,
      strokeColor,
      backgroundColor,
      fillStyle: "solid",
      strokeWidth: 2,
      roughness: 0,
      roundness: null,
      customData: {
        dslId: `${action.id}-${i}`,
        role: "stack-element",
        semanticType: "stack_element",
        stackId: action.id,
        index: i,
        value: el.value,
      },
    });

    const valueText = newTextElement({
      text: String(el.value),
      x: cellX + W / 2,
      y: cellY + H / 2,
      fontSize: 18,
      fontFamily: 1,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: rect.id,
      strokeColor,
      customData: { dslId: `${action.id}-${i}-val` },
    });

    const boundRect = newElementWith(rect, {
      boundElements: [{ type: "text", id: valueText.id }],
    });

    elements.push(boundRect, valueText);
    context.register(`${action.id}-${i}`, boundRect, valueText, [
      boundRect,
      valueText,
    ]);
  }

  const totalHeight = n * H + Math.max(0, n - 1) * GAP;
  const stackContainer = newElement({
    type: "rectangle",
    x: originX,
    y: originY,
    width: W,
    height: totalHeight || H,
    strokeColor: "transparent",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 0,
    opacity: 0,
    roughness: 0,
    roundness: null,
    customData: { dslId: action.id, role: "container" },
  });
  elements.push(stackContainer);
  context.register(action.id, stackContainer, undefined, [stackContainer]);

  if (n > 0) {
    const pointerAction: AnnotatePointerAction = {
      type: "annotate_pointer",
      id: `${action.id}-top-ptr`,
      label: "TOP",
      target: `${action.id}-0`,
      placement: "right",
    };
    elements.push(...renderAnnotatePointer(pointerAction, context));
  }

  context.cursor.x = originX + W + 100 + context.options.horizontalGap;
  context.cursor.y = originY;

  return elements;
}
