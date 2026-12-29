import { newElement, newElementWith, newTextElement } from "@excalidraw/element";

import type {
  ExcalidrawElement,
  ExcalidrawTextElement,
} from "@excalidraw/element/types";

import { computeGenericEntityDimensions } from "../generic-entity";
import { updateTablePrimitive } from "../table-primitive";
import { updateShapePrimitive } from "../shape-library";
import {
  updateContainerPrimitive,
  updateSwimlanePrimitive,
} from "../container-swimlane";
import { updateTimelinePrimitive } from "../timeline-primitive";
import { createVisualElementByType } from "../../visual-elements/canvas-element-inserter";
import { VisualElementRegistry } from "../../visual-elements/element-registry";
import { TOKENS, mapSemanticStateToNodeTokens } from "../design-tokens";

import type { LayoutPoint } from "../../layout-engine";
import type { SemanticEntity } from "../../scene-graph";

import { sanitizeDisplayLabel } from "./shared";

/**
 * In-place update of existing Excalidraw elements for a semantic entity.
 * Preserves exact element IDs while updating positions, text labels, and styles.
 */
export function updateVisualPrimitive(
  existingElements: readonly ExcalidrawElement[],
  entity: SemanticEntity,
  targetPos: LayoutPoint,
): ExcalidrawElement[] {
  if (existingElements.length === 0) {
    return [];
  }

  // If Shape / FlowchartNode / Swimlane / Timeline / Container, delegate to specialized updaters
  if (
    entity.primitiveType === "Shape" ||
    entity.primitiveType === "FlowchartNode"
  ) {
    return updateShapePrimitive(existingElements, {
      x: targetPos.x,
      y: targetPos.y,
      label: sanitizeDisplayLabel(entity.value, entity.label, entity.id),
      highlight: Boolean(entity.properties?.highlight),
    });
  }
  if (entity.primitiveType === "Swimlane") {
    return updateSwimlanePrimitive(existingElements, {
      x: targetPos.x,
      y: targetPos.y,
    });
  }
  if (entity.primitiveType === "Timeline") {
    return updateTimelinePrimitive(existingElements, {
      x: targetPos.x,
      y: targetPos.y,
    });
  }
  if (entity.properties?.containerVariant) {
    return updateContainerPrimitive(existingElements, {
      x: targetPos.x,
      y: targetPos.y,
      title: sanitizeDisplayLabel(entity.value, entity.label, entity.id),
    });
  }
  const registeredType = VisualElementRegistry.has(entity.primitiveType)
    ? entity.primitiveType
    : typeof entity.properties?.elementType === "string" &&
      VisualElementRegistry.has(entity.properties.elementType)
    ? entity.properties.elementType
    : null;
  if (registeredType) {
    const updated = createVisualElementByType(registeredType, {
      ...(entity.properties || {}),
      id: entity.id,
      x: targetPos.x,
      y: targetPos.y,
      label: sanitizeDisplayLabel(entity.value, entity.label, entity.id),
    });
    if (updated) {
      const prevPrimary = existingElements[0];
      const lessonId = prevPrimary?.customData?.lessonId;
      const existingByDslId = new Map<string, ExcalidrawElement>();
      for (const prev of existingElements) {
        const key = (prev.customData?.dslId as string) || prev.id;
        existingByDslId.set(key, prev);
      }
      return updated.allElements.map((el) => {
        const dslKey = (el.customData?.dslId as string) || el.id;
        const matched = existingByDslId.get(dslKey);
        return newElementWith(el as any, {
          ...(matched ? { id: matched.id } : {}),
          isDeleted: false,
          customData: {
            ...(el.customData || {}),
            ...(lessonId ? { lessonId } : {}),
            isAiTeaching: true,
          },
        });
      });
    }
  }

  // If Table, delegate to updateTablePrimitive for coherent multi-element update
  if (
    entity.primitiveType === "Table" ||
    entity.primitiveType === "TablePrimitive" ||
    entity.primitiveType === "table" ||
    entity.id.includes("table")
  ) {
    const tableName =
      (entity.properties?.tableName as string | undefined) ||
      (entity.label && !entity.label.startsWith("Component ")
        ? entity.label
        : undefined) ||
      (typeof entity.value === "string" ? entity.value : undefined) ||
      entity.id;
    const columns =
      (entity.properties?.columns as any) ||
      (entity.properties?.headers as any);
    const rows = entity.properties?.rows as any;
    const highlightRowIndex = entity.properties?.highlightRowIndex as
      | number
      | undefined;
    const highlight = entity.properties?.highlight as string | undefined;

    return updateTablePrimitive(existingElements, {
      id: entity.id,
      x: targetPos.x,
      y: targetPos.y,
      tableName,
      columns,
      rows,
      highlightRowIndex,
      highlight,
    });
  }

  // Identify the primary container or shape
  const primaryEl =
    existingElements.find((el) => el.type !== "text" && el.type !== "arrow") ??
    existingElements[0];

  const dx = targetPos.x - primaryEl.x;
  const dy = targetPos.y - primaryEl.y;

  const highlight = entity.properties?.highlight as string | undefined;
  const style = mapSemanticStateToNodeTokens(highlight);
  const rawDisplayLabel = sanitizeDisplayLabel(
    entity.value,
    entity.label,
    entity.id,
  );
  const isFixedPrimitive =
    entity.primitiveType === "TreeNode" ||
    entity.primitiveType === "GraphNode" ||
    entity.primitiveType === "ArrayCell" ||
    entity.primitiveType === "QueueItem" ||
    entity.primitiveType === "LinkedListNode" ||
    entity.primitiveType === "StackFrame" ||
    entity.primitiveType === "CallFrame" ||
    entity.primitiveType === "Annotation" ||
    entity.primitiveType === "Callout" ||
    entity.primitiveType === "CircleNode" ||
    entity.primitiveType === "StateNode";

  const isSummaryRole =
    entity.semanticRole === "summary" || entity.semanticRole === "legend";
  const isSummaryOrBanner =
    isSummaryRole ||
    ((entity.properties?.width as number | undefined) ?? 0) >= 360;
  const genericDims = !isFixedPrimitive
    ? computeGenericEntityDimensions(
        rawDisplayLabel,
        Math.max(
          (entity.properties?.width as number | undefined) ?? 140,
          140,
        ),
        Math.max(
          (entity.properties?.height as number | undefined) ?? 64,
          64,
        ),
        isSummaryOrBanner ? 52 : 34,
      )
    : null;
  const newText = genericDims ? genericDims.wrappedLabel : rawDisplayLabel;

  const balanceFactor =
    entity.primitiveType === "TreeNode"
      ? (entity.properties?.balanceFactor as number | undefined)
      : undefined;
  const badgeTextProp =
    entity.primitiveType === "TreeNode"
      ? (entity.properties?.badge as string | undefined)
      : undefined;
  const badgeContent =
    balanceFactor !== undefined
      ? `BF: ${balanceFactor > 0 ? `+${balanceFactor}` : balanceFactor}`
      : badgeTextProp;
  const isImbalanced =
    balanceFactor !== undefined && Math.abs(balanceFactor) > 1;
  const badgeBg = isImbalanced ? "#ef4444" : "#475569";

  let hasBadgeRect = false;
  let hasBadgeText = false;

  const updatedElements = existingElements.map((el) => {
    const updates: Record<string, unknown> = {
      x: el.x + dx,
      y: el.y + dy,
      isDeleted: false,
    };

    const subRole = el.customData?.subRole;

    if (subRole === "badge") {
      hasBadgeRect = true;
      updates.strokeColor = badgeBg;
      updates.backgroundColor = badgeBg;
      updates.isDeleted = !badgeContent;
    } else if (subRole === "badge-text") {
      hasBadgeText = true;
      updates.text = badgeContent || "";
      updates.strokeColor = "#ffffff";
      updates.isDeleted = !badgeContent;
    } else if (el.type !== "text" && el.type !== "arrow" && el.type !== "line") {
      // Update style on shape elements
      updates.strokeColor = style.stroke;
      updates.backgroundColor = style.fill;
      updates.strokeWidth = style.strokeWidth;
      if (genericDims && el.id === primaryEl.id) {
        updates.width = genericDims.width;
        updates.height = genericDims.height;
      }
    }

    // Update text content on label elements
    if (el.type === "text" && subRole !== "badge-text" && newText != null) {
      const textEl = el as ExcalidrawTextElement;
      if (subRole === "index") {
        if (entity.properties?.index !== undefined) {
          const idxStr = String(entity.properties.index);
          updates.text = idxStr;
          updates.originalText = idxStr;
        }
      } else if (subRole === "label") {
        const cleanName = sanitizeDisplayLabel(
          entity.label,
          entity.label,
          entity.id,
        );
        const nextLabelText = cleanName || newText;
        updates.text = nextLabelText;
        updates.originalText = nextLabelText;
        updates.strokeColor = style.textPrimary;
      } else if (!textEl.customData?.isSecondary || subRole === "value") {
        updates.text = newText;
        updates.originalText = newText;
        updates.strokeColor = style.textPrimary;
        if (genericDims) {
          const textW = Math.max(20, genericDims.width - 36);
          const textH = Math.max(20, genericDims.height - 28);
          updates.x = targetPos.x + Math.round((genericDims.width - textW) / 2);
          updates.y = targetPos.y + Math.round((genericDims.height - textH) / 2);
          updates.width = textW;
          updates.height = textH;
        }
      }
    }

    // Refresh customData while preserving unique sub-dslIds
    updates.customData = {
      ...(el.customData ?? {}),
      dslId: (el.customData?.dslId as string | undefined) ?? entity.id,
      semanticId: entity.id,
      primitiveType: entity.primitiveType,
      role: (el.customData?.role as string | undefined) ?? entity.semanticRole,
      isAiTeaching: true,
    };

    return newElementWith(el, updates);
  });

  if (
    entity.primitiveType === "TreeNode" &&
    badgeContent &&
    (!hasBadgeRect || !hasBadgeText)
  ) {
    const diameter = primaryEl.width || TOKENS.GEOMETRY.nodeDiameter;
    const badgeWidth = 44;
    const badgeHeight = 16;
    const badgeX = targetPos.x + diameter - 14;
    const badgeY = targetPos.y - 4;
    const groupId = `${entity.id}-group`;

    if (!hasBadgeRect) {
      updatedElements.push(
        newElement({
          type: "rectangle",
          x: badgeX,
          y: badgeY,
          width: badgeWidth,
          height: badgeHeight,
          strokeColor: badgeBg,
          backgroundColor: badgeBg,
          fillStyle: "solid",
          roundness: { type: 3 },
          groupIds: primaryEl.groupIds.length > 0 ? primaryEl.groupIds : [groupId],
          customData: {
            dslId: `${entity.id}-bf-badge`,
            semanticId: entity.id,
            subRole: "badge",
            primitiveType: entity.primitiveType,
            isAiTeaching: true,
          },
        }),
      );
    }
    if (!hasBadgeText) {
      updatedElements.push(
        newTextElement({
          text: badgeContent,
          x: badgeX + badgeWidth / 2,
          y: badgeY + badgeHeight / 2,
          fontSize: 10,
          fontFamily: TOKENS.TYPOGRAPHY.NodePrimary.fontFamily,
          textAlign: "center",
          verticalAlign: "middle",
          strokeColor: "#ffffff",
          groupIds: primaryEl.groupIds.length > 0 ? primaryEl.groupIds : [groupId],
          customData: {
            dslId: `${entity.id}-bf-lbl`,
            semanticId: entity.id,
            subRole: "badge-text",
            primitiveType: entity.primitiveType,
            isAiTeaching: true,
          },
        }),
      );
    }
  }

  return updatedElements;
}
