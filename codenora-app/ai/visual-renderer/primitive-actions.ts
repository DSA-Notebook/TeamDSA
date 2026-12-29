/**
 * Primitive VisualAction handlers (boxes, circles, text, connectors,
 * highlights, delete, move, resize).
 */

import {
  newElement,
  newElementWith,
  newTextElement,
} from "@excalidraw/element";
import { ROUNDNESS } from "@excalidraw/common";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createGenericEntity } from "../visual-primitives/generic-entity";
import { FONT_FAMILY, TOKENS } from "../visual-primitives/design-tokens";
import { renderSemanticConnector } from "../connector-renderer";
import type { ConnectorEndpoint } from "../connector-renderer";
import type {
  ArrowDirection,
  BaseStyleOptions,
  ConnectorRole,
  CreateArrowAction,
  CreateBoxAction,
  CreateCircleAction,
  CreateTextAction,
  DeleteAction,
  HighlightAction,
  MoveAction,
  ResizeAction,
} from "../visual-dsl";
import {
  BOX_SIZES,
  CIRCLE_SIZES,
  TEXT_FONT_SIZES,
  mapBackgroundColor,
  mapFillStyle,
  mapStrokeColor,
} from "./styles-and-geometry";
import type { BoundingBox } from "./styles-and-geometry";
import { computePosition } from "./render-context";
import type { RenderContext } from "./render-context";

// ============================================================================
// Action Handlers
// ============================================================================

export function renderCreateBox(
  action: CreateBoxAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const sizeConfig = BOX_SIZES[action.style?.size || "md"];
  const fontSize =
    sizeConfig.fontSize || TOKENS.TYPOGRAPHY.NodePrimary.fontSize;
  const labelStr = action.label ?? "";
  const lines = labelStr ? labelStr.split("\n") : [];
  const maxLineLen =
    lines.length > 0 ? Math.max(...lines.map((l) => l.length)) : 0;
  const PADDING_X = 14;
  const PADDING_Y = 12;
  const estTextWidth = Math.ceil(maxLineLen * (fontSize * 0.48));
  const estTextHeight = Math.ceil(
    Math.max(1, lines.length) * (fontSize * 1.25),
  );

  const boxWidth = Math.max(sizeConfig.width, estTextWidth + PADDING_X * 2);
  const boxHeight = Math.max(sizeConfig.height, estTextHeight + PADDING_Y * 2);

  const { x, y } = computePosition(
    context,
    boxWidth,
    boxHeight,
    action.position,
  );

  const strokeColor = action.style?.color
    ? mapStrokeColor(action.style.color)
    : undefined;
  const backgroundColor =
    action.style?.fill === "transparent"
      ? "transparent"
      : action.style?.color
      ? mapBackgroundColor(action.style.color)
      : undefined;

  const primitive = createGenericEntity({
    id: action.id,
    x,
    y,
    width: boxWidth,
    height: boxHeight,
    label: action.label,
    shape: "rectangle",
    role: action.role,
    strokeColor,
    backgroundColor,
    fillStyle: action.style?.fill ? mapFillStyle(action.style.fill) : undefined,
  });

  context.register(
    action.id,
    primitive.primaryElement,
    primitive.allElements.find((e) => e.type === "text") as any,
    primitive.allElements,
  );
  return primitive.allElements;
}

export function renderCreateCircle(
  action: CreateCircleAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const sizeConfig = CIRCLE_SIZES[action.style?.size || "md"];
  const { x, y } = computePosition(
    context,
    sizeConfig.width,
    sizeConfig.height,
    action.position,
  );

  const strokeColor = action.style?.color
    ? mapStrokeColor(action.style.color)
    : undefined;
  const backgroundColor =
    action.style?.fill === "transparent"
      ? "transparent"
      : action.style?.color
      ? mapBackgroundColor(action.style.color)
      : undefined;

  const primitive = createGenericEntity({
    id: action.id,
    x,
    y,
    width: sizeConfig.width,
    height: sizeConfig.height,
    label: action.label ?? "",
    shape: "ellipse",
    role: action.role,
    strokeColor,
    backgroundColor,
    fillStyle: action.style?.fill ? mapFillStyle(action.style.fill) : undefined,
  });

  context.register(
    action.id,
    primitive.primaryElement,
    primitive.allElements.find((e) => e.type === "text") as any,
    primitive.allElements,
  );
  return primitive.allElements;
}

export function renderCreateText(
  action: CreateTextAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const fontSize =
    TEXT_FONT_SIZES[
      action.style?.size || (action.role === "callout" ? "sm" : "md")
    ];
  // Approximate height/width for positioning
  const estWidth = action.text.length * fontSize * 0.6;
  const estHeight = fontSize * 1.5;

  const { x, y } = computePosition(
    context,
    estWidth,
    estHeight,
    action.position,
  );

  const isTitle = action.role === "title" || action.role === "heading";
  const fontFamily = isTitle
    ? TOKENS.TYPOGRAPHY.Title.fontFamily
    : FONT_FAMILY.SANS;
  const textColor = TOKENS.NODE.DEFAULT.textPrimary;

  const textEl = newTextElement({
    text: action.text,
    x,
    y,
    fontSize: isTitle ? TOKENS.TYPOGRAPHY.Title.fontSize : fontSize,
    fontFamily,
    textAlign: "center",
    verticalAlign: "middle",
    strokeColor: textColor,
    customData: {
      dslId: action.id,
      role: action.role ?? "text",
    },
  });

  context.register(action.id, textEl, textEl, [textEl]);
  return [textEl];
}

export function commitSemanticConnector(
  context: RenderContext,
  opts: {
    id: string;
    from: string;
    to: string;
    direction?: ArrowDirection;
    role?: ConnectorRole;
    label?: string;
    style?: BaseStyleOptions & { elbowed?: boolean };
  },
): ExcalidrawElement[] {
  const fromRecord = context.getRecord(opts.from);
  const toRecord = context.getRecord(opts.to);

  if (!fromRecord || !toRecord) {
    const missing = !fromRecord
      ? `source '${opts.from}'`
      : `target '${opts.to}'`;
    context.addError(`Connector '${opts.id}' could not resolve ${missing}`);
    return [];
  }

  const obstacles: ConnectorEndpoint[] = [];
  for (const [recId, rec] of context.getRegistry()) {
    if (
      recId !== opts.from &&
      recId !== opts.to &&
      rec.primaryElement.type !== "arrow"
    ) {
      obstacles.push({
        primaryElement: rec.primaryElement,
        bounds: rec.bounds,
      });
    }
  }

  const result = renderSemanticConnector(
    {
      id: opts.id,
      from: opts.from,
      to: opts.to,
      direction: opts.direction,
      role: opts.role,
      label: opts.label,
      style: opts.style,
      elbowed: opts.style?.elbowed,
    },
    { primaryElement: fromRecord.primaryElement, bounds: fromRecord.bounds },
    { primaryElement: toRecord.primaryElement, bounds: toRecord.bounds },
    obstacles,
  );

  for (const [endId, updatedEl] of result.updatedEndpoints) {
    context.updateEndpointElement(endId, updatedEl);
  }

  context.register(opts.id, result.primary, result.labelText, result.elements);
  return result.elements;
}

export function renderCreateArrow(
  action: CreateArrowAction,
  context: RenderContext,
): ExcalidrawElement[] {
  return commitSemanticConnector(context, {
    id: action.id,
    from: action.from,
    to: action.to,
    direction: action.direction,
    role: action.role,
    label: action.label,
    style: action.style,
  });
}

export function renderHighlight(
  action: HighlightAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const targetRecord = context.getRecord(action.target);
  if (!targetRecord) {
    context.addError(
      `Highlight target '${action.target}' not found in registry`,
    );
    return [];
  }

  // Use a tight 4px pad so the highlight matches the element exactly
  const pad = 4;
  const highlightColor = mapStrokeColor(action.color || "accent");
  const highlightBg = mapBackgroundColor(action.color || "accent");

  const highlightRect = newElement({
    type: "rectangle",
    x: targetRecord.bounds.x - pad,
    y: targetRecord.bounds.y - pad,
    width: targetRecord.bounds.width + pad * 2,
    height: targetRecord.bounds.height + pad * 2,
    strokeColor: highlightColor,
    backgroundColor: highlightBg,
    fillStyle: "solid",
    opacity: 30,
    strokeWidth: 2,
    strokeStyle: action.emphasis === "subtle" ? "dotted" : "dashed",
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    customData: {
      dslId: `highlight-${action.target}`,
      targetId: action.target,
    },
  });

  const elements: ExcalidrawElement[] = [highlightRect];

  if (action.message) {
    const msgY = targetRecord.bounds.y - pad - 22;
    const messageText = newTextElement({
      text: action.message,
      x: targetRecord.bounds.x,
      y: msgY,
      fontSize: 13,
      fontFamily: 1,
      strokeColor: highlightColor,
      customData: {
        dslId: `highlight-msg-${action.target}`,
      },
    });
    elements.push(messageText);
  }

  context.addOverlayElements(elements);
  return elements;
}

export function renderDelete(
  action: DeleteAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const success = context.deleteRecord(action.target);
  if (!success) {
    context.addError(`Delete target '${action.target}' not found in registry`);
  }
  return [];
}

export function renderMove(
  action: MoveAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const targetRecord = context.getRecord(action.target);
  if (!targetRecord) {
    context.addError(`Move target '${action.target}' not found in registry`);
    return [];
  }

  const newPos = computePosition(
    context,
    targetRecord.bounds.width,
    targetRecord.bounds.height,
    action.destination,
  );

  const dx = newPos.x - targetRecord.bounds.x;
  const dy = newPos.y - targetRecord.bounds.y;

  const updatedElements: ExcalidrawElement[] = targetRecord.allElements.map(
    (el) =>
      newElementWith(el, {
        x: el.x + dx,
        y: el.y + dy,
      }),
  );

  const newBounds: BoundingBox = {
    x: newPos.x,
    y: newPos.y,
    width: targetRecord.bounds.width,
    height: targetRecord.bounds.height,
  };

  context.updateRecordElements(action.target, updatedElements, newBounds);
  return updatedElements;
}

export function renderResize(
  action: ResizeAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const targetRecord = context.getRecord(action.target);
  if (!targetRecord) {
    context.addError(`Resize target '${action.target}' not found in registry`);
    return [];
  }

  const isEllipse = targetRecord.primaryElement.type === "ellipse";
  const sizeConfig = isEllipse
    ? CIRCLE_SIZES[action.size]
    : BOX_SIZES[action.size];

  const updatedPrimary = newElementWith(targetRecord.primaryElement, {
    width: sizeConfig.width,
    height: sizeConfig.height,
  });

  const updatedAll: ExcalidrawElement[] = [updatedPrimary];

  if (targetRecord.textElement) {
    const updatedText = newElementWith(targetRecord.textElement, {
      x: targetRecord.bounds.x + sizeConfig.width / 2,
      y: targetRecord.bounds.y + sizeConfig.height / 2,
      fontSize: sizeConfig.fontSize,
    });
    updatedAll.push(updatedText);
  }

  const newBounds: BoundingBox = {
    x: targetRecord.bounds.x,
    y: targetRecord.bounds.y,
    width: sizeConfig.width,
    height: sizeConfig.height,
  };

  context.updateRecordElements(action.target, updatedAll, newBounds);
  return updatedAll;
}
