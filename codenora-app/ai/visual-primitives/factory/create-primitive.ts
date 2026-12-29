import { newElementWith } from "@excalidraw/element";

import { createTreeNode } from "../tree-node";
import { createGraphNode } from "../graph-node";
import { createArrayCell } from "../array-cell";
import { createLinkedListNode } from "../linked-list-node";
import { createCallFrame } from "../call-frame";
import { createGenericEntity } from "../generic-entity";
import { createAnnotationPrimitive } from "../annotation-primitive";
import { createTablePrimitive } from "../table-primitive";
import { TOKENS } from "../design-tokens";

import type { LayoutPoint } from "../../layout-engine";
import type { SemanticEntity } from "../../scene-graph";

import { createSecondaryPrimitive } from "./create-secondary-primitive";
import { sanitizeDisplayLabel } from "./shared";
import type { RenderedPrimitive } from "./shared";


/**
 * Creates a visual primitive from a semantic entity at a specified layout position.
 */
export function createVisualPrimitive(
  entity: SemanticEntity,
  pos: LayoutPoint,
): RenderedPrimitive {
  const highlight = entity.properties?.highlight as string | undefined;
  const rawId = entity.id;

  let primitive: RenderedPrimitive;

  switch (entity.primitiveType) {
    case "TreeNode": {
      const diameter =
        (entity.properties?.diameter as number | undefined) ??
        TOKENS.GEOMETRY.nodeDiameter;
      const balanceFactor = entity.properties?.balanceFactor as
        | number
        | undefined;
      const badge = entity.properties?.badge as string | undefined;
      primitive = createTreeNode({
        id: rawId,
        x: pos.x,
        y: pos.y,
        value: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        highlight,
        diameter,
        balanceFactor,
        badge,
      });
      break;
    }

    case "GraphNode": {
      const diameter =
        (entity.properties?.diameter as number | undefined) ??
        TOKENS.GEOMETRY.nodeDiameter;
      const cleanLabel = sanitizeDisplayLabel(
        entity.label ?? entity.value,
        entity.label,
        rawId,
      );
      const rawVal =
        entity.value !== undefined && entity.value !== null
          ? String(entity.value).trim()
          : "";
      const distinctValue =
        rawVal.length > 0 && rawVal.toLowerCase() !== cleanLabel.trim().toLowerCase()
          ? (entity.value as string | number)
          : undefined;
      primitive = createGraphNode({
        id: rawId,
        x: pos.x,
        y: pos.y,
        label: cleanLabel,
        value: distinctValue,
        highlight,
        diameter,
      });
      break;
    }

    case "ArrayCell": {
      const width =
        (entity.properties?.width as number | undefined) ??
        TOKENS.GEOMETRY.cellWidth;
      const height =
        (entity.properties?.height as number | undefined) ??
        TOKENS.GEOMETRY.cellHeight;
      primitive = createArrayCell({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        value:
          typeof entity.value === "string" || typeof entity.value === "number"
            ? entity.value
            : String(entity.value ?? entity.label ?? ""),
        index: entity.properties?.index as number | undefined,
        highlight,
      });
      break;
    }

    case "LinkedListNode": {
      primitive = createLinkedListNode({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width: 80,
        height: 40,
        value:
          typeof entity.value === "string" || typeof entity.value === "number"
            ? entity.value
            : String(entity.value ?? entity.label ?? ""),
        highlight,
      });
      break;
    }

    case "CallFrame":
    case "StackFrame": {
      primitive = createCallFrame({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width: 140,
        height: 40,
        label: entity.label ?? String(entity.value ?? "Frame"),
        highlight,
      });
      break;
    }

    case "Annotation":
    case "Callout": {
      const text =
        (entity.properties?.text as string | undefined) ??
        entity.label ??
        String(entity.value ?? "");
      const title = entity.properties?.title as string | undefined;

      primitive = createAnnotationPrimitive({
        id: rawId,
        x: pos.x,
        y: pos.y,
        text,
        title,
        highlight,
        role: entity.semanticRole ?? "annotation",
      });
      break;
    }

    case "Client":
    case "ClientNode": {
      const width = (entity.properties?.width as number | undefined) ?? 120;
      const height = (entity.properties?.height as number | undefined) ?? 60;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, "Client"),
        shape: "rectangle",
        highlight,
        role: "client",
      });
      break;
    }

    case "Server":
    case "ServerNode": {
      const width = (entity.properties?.width as number | undefined) ?? 120;
      const height = (entity.properties?.height as number | undefined) ?? 60;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, "Server"),
        shape: "rectangle",
        highlight,
        role: "server",
      });
      break;
    }

    case "Actor": {
      const width = (entity.properties?.width as number | undefined) ?? 110;
      const height = (entity.properties?.height as number | undefined) ?? 54;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight,
        role: "actor",
      });
      break;
    }

    case "MessagePacket":
    case "Packet":
    case "Message": {
      const width = (entity.properties?.width as number | undefined) ?? 90;
      const height = (entity.properties?.height as number | undefined) ?? 36;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight: highlight || "accent",
        role: "message",
      });
      break;
    }

    case "DecisionNode":
    case "Decision": {
      const width = (entity.properties?.width as number | undefined) ?? 100;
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
        role: "decision",
      });
      break;
    }

    case "CircleNode": {
      const diameter =
        (entity.properties?.diameter as number | undefined) ?? 70;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width: diameter,
        height: diameter,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "ellipse",
        highlight,
        role: "node",
      });
      break;
    }

    case "QueueItem": {
      const width = (entity.properties?.width as number | undefined) ?? 70;
      const height = (entity.properties?.height as number | undefined) ?? 38;

      const qState = (
        (entity.properties?.queueState as string) ||
        entity.state ||
        ""
      ).toUpperCase();

      const isStale = qState === "STALE" || entity.properties?.isStale === true;
      const isNew = qState === "NEW";
      const isProcessed = qState === "PROCESSED" || qState === "DONE";

      let queueLabel = sanitizeDisplayLabel(entity.value, entity.label, rawId);
      let strokeColor: string | undefined;
      let backgroundColor: string | undefined;
      let qHighlight = highlight;

      if (isStale) {
        queueLabel = `${queueLabel} (stale)`;
        strokeColor = "rgba(140, 140, 150, 0.45)";
        backgroundColor = "rgba(30, 30, 38, 0.35)";
        qHighlight = "muted";
      } else if (isNew) {
        queueLabel = `${queueLabel} (new)`;
        strokeColor = "#38bdf8";
        backgroundColor = "rgba(56, 189, 248, 0.15)";
        qHighlight = "accent";
      } else if (isProcessed) {
        queueLabel = `${queueLabel} ✓`;
        strokeColor = "rgba(100, 116, 139, 0.6)";
        backgroundColor = "rgba(30, 41, 59, 0.4)";
        qHighlight = "subdued";
      } else {
        // ACTIVE
        strokeColor = "#3b82f6";
        backgroundColor = "rgba(59, 130, 246, 0.2)";
        qHighlight = "primary";
      }

      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: queueLabel,
        shape: "rectangle",
        highlight: qHighlight,
        strokeColor,
        backgroundColor,
        role: "queue-element",
      });
      break;
    }

    case "EquationBlock": {
      const width = (entity.properties?.width as number | undefined) ?? 160;
      const height = (entity.properties?.height as number | undefined) ?? 44;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight: highlight || "primary",
        role: "equation",
      });
      break;
    }

    case "StateNode": {
      const diameter =
        (entity.properties?.diameter as number | undefined) ?? 60;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width: diameter,
        height: diameter,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "ellipse",
        highlight,
        role: "state_node",
      });
      break;
    }

    case "Table":
    case "TablePrimitive":
    case "table": {
      const rawTableName =
        (entity.properties?.tableName as string | undefined) ||
        (entity.label && !entity.label.startsWith("Component ")
          ? entity.label
          : undefined) ||
        (typeof entity.value === "string" ? entity.value : undefined) ||
        entity.id;

      // Internal Metadata Firewall: ensure clean human-readable table titles
      let tableName = sanitizeDisplayLabel(undefined, rawTableName, rawId);
      if (/^dist[-_]table/i.test(rawTableName) || rawTableName === "dist-table") {
        tableName = "Distance Table";
      } else if (/^freq[-_]table/i.test(rawTableName)) {
        tableName = "Frequency Table";
      } else if (/^state[-_]table/i.test(rawTableName)) {
        tableName = "State Table";
      } else if (/^table[-_]main$/i.test(rawTableName)) {
        tableName = "Data Table";
      }
      const columns =
        (entity.properties?.columns as any) ||
        (entity.properties?.headers as any);
      const rows = entity.properties?.rows as any;
      const highlightRowIndex = entity.properties?.highlightRowIndex as
        | number
        | undefined;

      const tableRes = createTablePrimitive({
        id: rawId,
        x: pos.x,
        y: pos.y,
        tableName,
        columns,
        rows,
        highlightRowIndex,
        highlight,
      });

      primitive = {
        primaryElement: tableRes.primaryElement,
        allElements: tableRes.allElements,
      };
      break;
    }

    case "DatabaseNode": {
      const width = (entity.properties?.width as number | undefined) ?? 130;
      const height = (entity.properties?.height as number | undefined) ?? 70;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight,
        role: "database",
      });
      break;
    }

    case "ProcessNode": {
      const width = (entity.properties?.width as number | undefined) ?? 130;
      const height = (entity.properties?.height as number | undefined) ?? 50;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight,
        role: "process",
      });
      break;
    }

    case "MemoryBlock": {
      const width = (entity.properties?.width as number | undefined) ?? 120;
      const height = (entity.properties?.height as number | undefined) ?? 40;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight,
        role: "memory",
      });
      break;
    }

    case "TrajectoryRay":
    case "Ray": {
      const width = (entity.properties?.width as number | undefined) ?? 160;
      const height = (entity.properties?.height as number | undefined) ?? 36;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight: highlight || "accent",
        role: "ray",
      });
      break;
    }

    case "Medium": {
      const width = (entity.properties?.width as number | undefined) ?? 220;
      const height = (entity.properties?.height as number | undefined) ?? 140;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight: highlight || "default",
        role: "medium",
      });
      break;
    }

    case "Boundary": {
      const width = (entity.properties?.width as number | undefined) ?? 180;
      const height = (entity.properties?.height as number | undefined) ?? 32;
      primitive = createGenericEntity({
        id: rawId,
        x: pos.x,
        y: pos.y,
        width,
        height,
        label: sanitizeDisplayLabel(entity.value, entity.label, rawId),
        shape: "rectangle",
        highlight: highlight || "default",
        role: "boundary",
      });
      break;
    }

    default: {
      primitive = createSecondaryPrimitive(entity, pos, highlight, rawId);
      break;
    }
  }

  // Tag every created element with canonical semantic identity, preserving unique sub-dslIds
  const taggedElements = primitive.allElements.map((el) =>
    newElementWith(el, {
      customData: {
        ...(el.customData ?? {}),
        dslId: (el.customData?.dslId as string | undefined) ?? entity.id,
        semanticId: entity.id,
        primitiveType: entity.primitiveType,
        role:
          (el.customData?.role as string | undefined) ?? entity.semanticRole,
        isAiTeaching: true,
      },
    }),
  );

  const primaryElement =
    taggedElements.find((e) => e.id === primitive.primaryElement.id) ??
    taggedElements[0];

  return {
    primaryElement,
    allElements: taggedElements,
  };
}
