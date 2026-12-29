import {
  createGenericEntity,
  computeGenericEntityDimensions,
} from "../generic-entity";
import { createTablePrimitive } from "../table-primitive";
import type { TableVariant } from "../table-primitive";
import { createShapePrimitive } from "../shape-library";
import type { AnyShapeKind } from "../shape-library";
import {
  createContainerPrimitive,
  createSwimlanePrimitive,
} from "../container-swimlane";
import type { ContainerVariant } from "../container-swimlane";
import { createTimelinePrimitive } from "../timeline-primitive";
import type { TimelineVariant } from "../timeline-primitive";
import { createVisualElementByType } from "../../visual-elements/canvas-element-inserter";
import { VisualElementRegistry } from "../../visual-elements/element-registry";

import type { LayoutPoint } from "../../layout-engine";
import type { SemanticEntity } from "../../scene-graph";

import { sanitizeDisplayLabel } from "./shared";
import type { RenderedPrimitive } from "./shared";

export function createSecondaryPrimitive(
  entity: SemanticEntity,
  pos: LayoutPoint,
  highlight: string | undefined,
  rawId: string,
): RenderedPrimitive {
  let primitive: RenderedPrimitive;

  switch (entity.primitiveType) {
    case "Record":
    case "Header":
    case "Cell": {
      const width =
        (entity.properties?.width as number | undefined) ??
        (entity.primitiveType === "Cell" ? 60 : 140);
      const height = (entity.properties?.height as number | undefined) ?? 36;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight,
        role: entity.semanticRole ?? "data",
      });
      break;
    }

    case "BalanceIndicator": {
      const width = (entity.properties?.width as number | undefined) ?? 56;
      const height = (entity.properties?.height as number | undefined) ?? 24;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight: highlight || "warning",
        role: "indicator",
      });
      break;
    }

    case "ArrayIndex": {
      const width = (entity.properties?.width as number | undefined) ?? 40;
      const height = (entity.properties?.height as number | undefined) ?? 20;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight: highlight || "neutral",
        role: "array-index",
      });
      break;
    }

    case "ArrayRange": {
      const width = (entity.properties?.width as number | undefined) ?? 180;
      const height = (entity.properties?.height as number | undefined) ?? 40;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight: highlight || "accent",
        role: "range",
      });
      break;
    }

    case "Pointer":
    case "Reference": {
      const width = (entity.properties?.width as number | undefined) ?? 70;
      const height = (entity.properties?.height as number | undefined) ?? 32;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight: highlight || "primary",
        role: "pointer",
      });
      break;
    }

    case "ConditionNode": {
      const width = (entity.properties?.width as number | undefined) ?? 110;
      const height = (entity.properties?.height as number | undefined) ?? 70;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "diamond",
        highlight: highlight || "warning",
        role: "condition",
      });
      break;
    }

    case "FunctionNode": {
      const width = (entity.properties?.width as number | undefined) ?? 140;
      const height = (entity.properties?.height as number | undefined) ?? 54;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight: highlight || "primary",
        role: "function",
      });
      break;
    }

    case "ReturnValue":
    case "BaseCase": {
      const width = (entity.properties?.width as number | undefined) ?? 110;
      const height = (entity.properties?.height as number | undefined) ?? 40;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight:
          highlight ||
          (entity.primitiveType === "BaseCase" ? "success" : "accent"),
        role:
          entity.primitiveType === "BaseCase" ? "base-case" : "return-value",
      });
      break;
    }

    case "Request":
    case "Response":
    case "Connection": {
      const width = (entity.properties?.width as number | undefined) ?? 100;
      const height = (entity.properties?.height as number | undefined) ?? 40;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight:
          highlight ||
          (entity.primitiveType === "Response" ? "success" : "primary"),
        role: "message",
      });
      break;
    }

    case "HashBucket":
    case "HashEntry": {
      const width =
        (entity.properties?.width as number | undefined) ??
        (entity.primitiveType === "HashBucket" ? 140 : 100);
      const height = (entity.properties?.height as number | undefined) ?? 40;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight: highlight || "neutral",
        role: "hash-structure",
      });
      break;
    }

    case "Address": {
      const width = (entity.properties?.width as number | undefined) ?? 90;
      const height = (entity.properties?.height as number | undefined) ?? 30;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight: highlight || "neutral",
        role: "address",
      });
      break;
    }

    case "StepInfo":
    case "Label": {
      const width = (entity.properties?.width as number | undefined) ?? 120;
      const height = (entity.properties?.height as number | undefined) ?? 32;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight: highlight || "neutral",
        role: "label",
      });
      break;
    }

    case "Card":
    case "Panel":
    case "Cluster":
    case "Container":
    case "Group": {
      const width = (entity.properties?.width as number | undefined) ?? 200;
      const height = (entity.properties?.height as number | undefined) ?? 120;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight,
        role: entity.semanticRole ?? "container",
      });
      break;
    }

    case "Shape":
    case "FlowchartNode": {
      const shapeKind = (
        (entity.properties?.shapeKind as string) ||
        (entity.properties?.elementType as string) ||
        (entity.primitiveType === "FlowchartNode" ? "fc_process" : "rectangle")
      ) as AnyShapeKind;
      primitive = createShapePrimitive({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width: entity.properties?.width as number | undefined,
        height: entity.properties?.height as number | undefined,
        shapeKind,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        highlight: Boolean(highlight),
      });
      break;
    }

    case "Swimlane": {
      primitive = createSwimlanePrimitive({
        id: rawId,
        x: pos.x,
        y: pos.y,
        title: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        orientation:
          (entity.properties?.orientation as "horizontal" | "vertical") || "horizontal",
        lanes: entity.properties?.lanes as any,
      });
      break;
    }

    case "Timeline": {
      primitive = createTimelinePrimitive({
        id: rawId,
        x: pos.x,
        y: pos.y,
        variant: (entity.properties?.variant as TimelineVariant) || "timeline_horizontal",
        title: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        items: entity.properties?.items as any,
        progress: entity.properties?.progress as number | undefined,
      });
      break;
    }

    case "GenericEntity":
    default: {
      if (VisualElementRegistry.has(entity.primitiveType)) {
        const created = createVisualElementByType(entity.primitiveType, {
          ...(entity.properties || {}),
          id: rawId,
          x: pos.x,
          y: pos.y,
          label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        });
        if (created) {
          primitive = {
            primaryElement: created.primaryElement,
            allElements: created.allElements,
          };
          break;
        }
      }
      if (entity.primitiveType === "Table" || entity.properties?.variant) {
        const tableRes = createTablePrimitive({
          id: rawId,
          x: pos.x,
          y: pos.y,
          variant: entity.properties?.variant as TableVariant | undefined,
          tableName: sanitizeDisplayLabel(entity.value, entity.label, rawId),
          columns: entity.properties?.columns as any,
          rows: entity.properties?.rows as any,
        });
        primitive = {
          primaryElement: tableRes.primaryElement,
          allElements: tableRes.allElements,
        };
        break;
      }
      if (entity.properties?.containerVariant) {
        const contRes = createContainerPrimitive({
          id: rawId,
          x: pos.x,
          y: pos.y,
          width: entity.properties?.width as number | undefined,
          height: entity.properties?.height as number | undefined,
          variant: entity.properties?.containerVariant as ContainerVariant,
          title: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        });
        primitive = {
          primaryElement: contRes.primaryElement,
          allElements: contRes.allElements,
        };
        break;
      }
      const cleanLabel = sanitizeDisplayLabel(entity.value, entity.label, rawId);
      const role = entity.semanticRole;
      const maxChars =
        role === "summary" || role === "legend" ? 52 : 34;
      const baseW = (entity.properties?.width as number | undefined) ?? 140;
      const baseH = (entity.properties?.height as number | undefined) ?? 64;
      const dims = computeGenericEntityDimensions(
        cleanLabel,
        baseW,
        baseH,
        maxChars,
      );
      const width =
        (entity.properties?.width as number | undefined) ?? dims.width;
      const height =
        (entity.properties?.height as number | undefined) ?? dims.height;
      const shape =
        (entity.properties?.shape as
          | "rectangle"
          | "ellipse"
          | "diamond"
          | undefined) ?? "rectangle";

      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: dims.wrappedLabel,
        shape,
        highlight,
        role: entity.semanticRole,
      });
      break;
    }
  }

  return primitive;
}
