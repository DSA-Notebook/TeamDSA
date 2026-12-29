/**
 * Content-aware bounds derivation and caching for semantic entities.
 */

import type { SemanticEntity } from "../scene-graph";
import type { EntityVisualBounds, LayoutBounds, LayoutPoint } from "./types";
import { ENTITY_BOUNDS_CACHE_MAX } from "./constants";
import {
  normalizeColumns,
  normalizeRows,
  computeTableColumnWidths,
} from "../visual-primitives/table-primitive";
import {
  computeGenericEntityDimensions,
  labelLineLength,
} from "../visual-primitives/generic-entity";
import { TOKENS } from "../visual-primitives/design-tokens";
import { VisualElementRegistry } from "../visual-elements/element-registry";
import {
  computeAdaptiveAnnotationBounds,
  computeTableEntityBounds,
  measureTextBounds,
} from "./text-and-table-bounds";

/**
 * Content-aware bounds measurement for semantic entities before layout coordinates are committed.
 */
const entityBoundsCache = new Map<string, EntityVisualBounds>();

function buildEntityBoundsCacheKey(entity: SemanticEntity): string {
  const props = entity.properties || {};
  const summarizeList = (val: unknown) =>
    Array.isArray(val)
      ? `${val.length}:${val
          .slice(0, 12)
          .map((item: any) =>
            typeof item === "string"
              ? item
              : item?.label || item?.title || item?.name || item?.symbol || item?.id || "",
          )
          .join("|")}`
      : "";
  return JSON.stringify([
    entity.id,
    entity.primitiveType,
    entity.semanticRole || "",
    entity.label || "",
    entity.value ?? "",
    entity.state || "",
    props.elementType ?? "",
    props.width ?? null,
    props.height ?? null,
    props.diameter ?? null,
    props.title ?? "",
    props.formula ?? "",
    props.kind ?? "",
    summarizeList(props.rows),
    summarizeList(props.columns),
    summarizeList(props.elements),
    summarizeList(props.nodes),
    summarizeList(props.items),
    summarizeList(props.lanes),
    summarizeList(props.edges),
    summarizeList(props.leftItems),
    summarizeList(props.rightItems),
    summarizeList(props.branches),
    summarizeList(props.atoms),
    summarizeList(props.forces),
    summarizeList(props.components),
    summarizeList(props.labels),
  ]);
}

export function invalidateEntityBoundsCache(entityId?: string): void {
  if (!entityId) {
    entityBoundsCache.clear();
    return;
  }
  const needle = `["${entityId}"`;
  for (const key of entityBoundsCache.keys()) {
    if (key.startsWith(needle)) {
      entityBoundsCache.delete(key);
    }
  }
}

export function measureEntityBounds(entity: SemanticEntity): EntityVisualBounds {
  const key = buildEntityBoundsCacheKey(entity);
  const cached = entityBoundsCache.get(key);
  if (cached) {
    return { ...cached };
  }
  const computed = measureEntityBoundsUncached(entity);
  if (entityBoundsCache.size >= ENTITY_BOUNDS_CACHE_MAX) {
    const oldest = entityBoundsCache.keys().next().value;
    if (oldest !== undefined) {
      entityBoundsCache.delete(oldest);
    }
  }
  entityBoundsCache.set(key, computed);
  return { ...computed };
}

function measureEntityBoundsUncached(entity: SemanticEntity): EntityVisualBounds {
  switch (entity.primitiveType) {
    case "Table": {
      const rawCols =
        (entity.properties?.columns as any) ||
        (entity.properties?.headers as any);
      const rawRows = entity.properties?.rows as any;
      const columns = normalizeColumns(rawCols, rawRows);
      const rows = normalizeRows(rawRows, columns);
      const colWidths = computeTableColumnWidths(columns, rows);
      const totalWidth = colWidths.reduce((sum, w) => sum + w, 0);
      const hasTitle = Boolean(
        entity.properties?.tableName ||
          (entity.label && !entity.label.startsWith("Component ")),
      );
      const titleHeight = hasTitle ? 30 : 0;
      const headerHeight = 32;
      const rowHeight = 30;
      const totalHeight =
        titleHeight + headerHeight + rows.length * rowHeight + 16;
      return {
        width: Math.max(260, Math.min(650, totalWidth)),
        height: Math.max(100, totalHeight),
      };
    }
    case "GraphNode": {
      const baseD = (entity.properties?.diameter as number) || 64;
      const rawLbl = String(entity.label || entity.value || "").trim();
      const lines = rawLbl ? rawLbl.split("\n") : [""];
      const maxChars = Math.max(...lines.map((l) => l.length), 0);
      const estW = Math.ceil(maxChars * (15 * 0.62)) + 28;
      const estH = Math.ceil(Math.max(1, lines.length) * (15 * 1.35)) + 24;
      const d = Math.max(baseD, estW, estH);
      return { width: d, height: d };
    }
    case "TreeNode":
    case "StateNode": {
      const diameter = (entity.properties?.diameter as number) || 64;
      return { width: diameter, height: diameter };
    }
    case "ArrayCell": {
      const rawText = String(entity.value ?? entity.label ?? "").trim();
      const textWidth = rawText.length > 4 ? Math.ceil(rawText.length * 10 + 24) : 64;
      const w = (entity.properties?.width as number) ?? Math.max(64, textWidth);
      const h = (entity.properties?.height as number) ?? 64;
      return { width: w, height: h };
    }
    case "QueueItem":
    case "QueueElement": {
      const rawLabel = String(entity.value ?? entity.label ?? "");
      const qState = String(
        entity.properties?.queueState || entity.state || "",
      ).toUpperCase();
      const suffixLen =
        qState === "STALE" || entity.properties?.isStale === true
          ? 8
          : qState === "NEW"
          ? 6
          : qState === "PROCESSED" || qState === "DONE"
          ? 2
          : 0;
      const lines = rawLabel ? rawLabel.split("\n") : [""];
      const maxChars = Math.max(...lines.map((l) => l.length), 0) + suffixLen;
      const estW = Math.ceil(maxChars * (16 * 0.62)) + 36;
      const estH = Math.ceil(Math.max(1, lines.length) * (16 * 1.35)) + 28;
      const w = Math.max((entity.properties?.width as number) ?? 70, estW);
      const h = Math.max((entity.properties?.height as number) ?? 38, estH);
      return { width: w, height: h };
    }
    case "LinkedListNode": {
      return { width: 80, height: 40 };
    }
    case "StackFrame":
    case "CallFrame": {
      return { width: 160, height: 40 };
    }
    case "EquationBlock": {
      return { width: 160, height: 44 };
    }
    case "DatabaseNode": {
      return { width: 130, height: 70 };
    }
    default: {
      const b = deriveEntityBounds(entity);
      return { width: b.width, height: b.height };
    }
  }
}

/**
 * Computes exact content-aware bounding box for any semantic entity based on its primitive type,
 * value length, role, and properties.
 */
export function deriveEntityBounds(
  entity: SemanticEntity,
  pos: LayoutPoint = { x: 0, y: 0 },
): LayoutBounds {
  const pType = entity.primitiveType;
  let w = 120;
  let h = 60;

  switch (pType) {
    case "TreeNode": {
      const baseDiameter = (entity.properties?.diameter as number) ?? 70;
      const label = entity.label || String(entity.value ?? "");
      if (label && label.length > 3) {
        const tm = measureTextBounds(label, TOKENS.TYPOGRAPHY.NodePrimary.fontSize, 20);
        w = Math.max(baseDiameter, tm.width + 24);
        h = Math.max(baseDiameter, tm.height + 20);
      } else {
        w = baseDiameter;
        h = baseDiameter;
      }
      break;
    }
    case "GraphNode": {
      const baseDiameter = (entity.properties?.diameter as number) ?? 60;
      const rawLabel = String(entity.label || entity.value || "").trim();
      const rawVal =
        entity.value !== undefined && entity.value !== null
          ? String(entity.value).trim()
          : "";
      const hasDistinctValue =
        rawVal.length > 0 && rawVal.toLowerCase() !== rawLabel.toLowerCase();
      const wrapped =
        !rawLabel.includes("\n") && rawLabel.length > 16
          ? rawLabel.replace(
              /^(.{8,18}?(?:\s+|\/))(.+)$/,
              (_, a, b) => `${a.trimEnd()}\n${b.trimStart()}`,
            )
          : rawLabel;
      if (wrapped && (wrapped.length > 3 || hasDistinctValue)) {
        const lines = wrapped.split("\n");
        const maxCh = Math.max(...lines.map((l) => l.length), 0);
        const fontSize = TOKENS.TYPOGRAPHY.NodePrimary.fontSize;
        const estW = Math.ceil(maxCh * (fontSize * 0.62));
        const estH = Math.ceil(Math.max(1, lines.length) * (fontSize * 1.35));
        const d = Math.max(
          baseDiameter,
          estW + 28,
          estH + (hasDistinctValue ? 38 : 24),
        );
        w = d;
        h = d;
      } else {
        w = baseDiameter;
        h = baseDiameter;
      }
      break;
    }
    case "Container":
    case "Box":
    case "Rectangle":
    case "Group":
    case "Card":
    case "Panel":
    case "Cluster": {
      const label = entity.label || String(entity.value ?? "");
      const baseW = (entity.properties?.width as number) ?? (pType === "Cluster" ? 240 : 200);
      const baseH = (entity.properties?.height as number) ?? (pType === "Cluster" ? 160 : 120);
      if (label) {
        const role = entity.semanticRole ?? (pType === "Container" ? "container" : undefined);
        const maxChars = labelLineLength(role, baseW);
        const dims = computeGenericEntityDimensions(label, baseW, baseH, maxChars);
        w = dims.width;
        h = dims.height;
      } else {
        w = baseW;
        h = baseH;
      }
      break;
    }
    case "ArrayCell":
      w = (entity.properties?.width as number) ?? 60;
      h = (entity.properties?.height as number) ?? 40;
      break;
    case "LinkedListNode":
      w = (entity.properties?.width as number) ?? 80;
      h = (entity.properties?.height as number) ?? 40;
      break;
    case "StackFrame":
    case "CallFrame":
      w = (entity.properties?.width as number) ?? 140;
      h = (entity.properties?.height as number) ?? 40;
      break;
    case "Client":
    case "ClientNode":
    case "ClientEndpoint":
    case "Server":
    case "ServerNode":
    case "ServerEndpoint":
    case "Actor":
    case "Packet":
    case "Message":
    case "MessagePacket":
    case "DatabaseNode":
    case "StateNode":
    case "ProcessNode":
    case "MemoryBlock":
    case "Ray":
    case "TrajectoryRay":
    case "Medium":
    case "Boundary":
    case "Decision":
    case "DecisionNode":
    case "ConditionNode":
    case "EquationBlock":
    case "FunctionNode":
    case "ReturnValue":
    case "BaseCase":
    case "Request":
    case "Response":
    case "Connection":
    case "Record":
    case "TableRecord":
    case "Header":
    case "Cell":
    case "StepInfo":
    case "Label":
    case "Pointer":
    case "Reference": {
      const defaultDims: Record<string, [number, number]> = {
        Client: [120, 60],
        ClientNode: [120, 60],
        ClientEndpoint: [120, 60],
        Server: [120, 60],
        ServerNode: [120, 60],
        ServerEndpoint: [120, 60],
        Actor: [110, 54],
        Packet: [90, 36],
        Message: [90, 36],
        MessagePacket: [90, 36],
        DatabaseNode: [130, 70],
        StateNode: [90, 50],
        ProcessNode: [130, 50],
        MemoryBlock: [120, 40],
        Ray: [160, 36],
        TrajectoryRay: [160, 36],
        Medium: [220, 140],
        Boundary: [180, 32],
        Decision: [100, 70],
        DecisionNode: [100, 70],
        ConditionNode: [110, 70],
        EquationBlock: [160, 44],
        FunctionNode: [140, 54],
        ReturnValue: [110, 40],
        BaseCase: [110, 40],
        Request: [100, 40],
        Response: [100, 40],
        Connection: [100, 40],
        Record: [140, 36],
        TableRecord: [140, 36],
        Header: [140, 32],
        Cell: [60, 36],
        StepInfo: [120, 32],
        Label: [120, 32],
        Pointer: [70, 32],
        Reference: [70, 32],
      };
      const [defW, defH] = defaultDims[pType] ?? [120, 60];
      const baseW = (entity.properties?.width as number) ?? defW;
      const baseH = (entity.properties?.height as number) ?? defH;
      const label = entity.label || String(entity.value ?? "");
      if (label) {
        const maxChars =
          entity.semanticRole === "summary" || entity.semanticRole === "legend"
            ? 52
            : 34;
        const dims = computeGenericEntityDimensions(label, baseW, baseH, maxChars);
        w = dims.width;
        h = dims.height;
      } else {
        w = baseW;
        h = baseH;
      }
      break;
    }
    case "Table":
    case "TablePrimitive":
    case "table": {
      const tb = computeTableEntityBounds(entity);
      w = (entity.properties?.width as number) ?? tb.width;
      h = (entity.properties?.height as number) ?? tb.height;
      break;
    }
    case "CircleNode": {
      const diameter = (entity.properties?.diameter as number) ?? 70;
      const label = entity.label || String(entity.value ?? "");
      if (label) {
        const dims = computeGenericEntityDimensions(label, diameter, diameter, 24);
        w = dims.width;
        h = dims.height;
      } else {
        w = diameter;
        h = diameter;
      }
      break;
    }
    case "QueueItem":
    case "QueueElement":
      w = (entity.properties?.width as number) ?? 64;
      h = (entity.properties?.height as number) ?? 64;
      break;
    case "Annotation":
    case "Callout": {
      const text =
        (entity.properties?.text as string) ||
        entity.label ||
        String(entity.value ?? "");
      const title = entity.properties?.title as string | undefined;
      const b = computeAdaptiveAnnotationBounds(text, title, 13);
      w = b.width;
      h = b.height;
      break;
    }
    case "Swimlane": {
      const lanes = (entity.properties?.lanes as unknown[]) || ["L1", "L2", "L3"];
      const isVertical = entity.properties?.orientation === "vertical";
      w = (entity.properties?.width as number) ?? (isVertical ? lanes.length * 210 : 560);
      h = (entity.properties?.height as number) ?? (isVertical ? 412 : lanes.length * 130 + 32);
      break;
    }
    case "Timeline": {
      const items = (entity.properties?.items as unknown[]) || [1, 2, 3];
      const isVertical = entity.properties?.variant === "timeline_vertical";
      w = (entity.properties?.width as number) ?? (isVertical ? 320 : items.length * 165 + 40);
      h = (entity.properties?.height as number) ?? (isVertical ? items.length * 96 + 48 : 140);
      break;
    }
    case "Shape":
    case "FlowchartNode": {
      const baseW = (entity.properties?.width as number) ?? 150;
      const baseH = (entity.properties?.height as number) ?? 78;
      const label = entity.label || String(entity.value ?? "");
      if (label) {
        const dims = computeGenericEntityDimensions(label, baseW, baseH, 30);
        w = dims.width;
        h = dims.height;
      } else {
        w = baseW;
        h = baseH;
      }
      break;
    }
    default: {
      const regDef =
        (typeof pType === "string" && VisualElementRegistry.get(pType)) ||
        (typeof entity.properties?.elementType === "string" &&
          VisualElementRegistry.get(entity.properties.elementType));
      if (regDef) {
        if (regDef.renderKind === "table") {
          const tb = computeTableEntityBounds(entity);
          w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, tb.width);
          h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, tb.height);
        } else if (regDef.renderKind === "timeline") {
          const items = (entity.properties?.items as unknown[]) || [1, 2, 3];
          const isVertical = regDef.type === "timeline_vertical";
          w = (entity.properties?.width as number) ?? (isVertical ? regDef.defaultDimensions.width : Math.max(regDef.defaultDimensions.width, items.length * 165 + 40));
          h = (entity.properties?.height as number) ?? (isVertical ? Math.max(regDef.defaultDimensions.height, items.length * 96 + 48) : regDef.defaultDimensions.height);
        } else if (regDef.renderKind === "swimlane") {
          const lanes = (entity.properties?.lanes as unknown[]) || ["L1", "L2", "L3"];
          const isVertical = regDef.type === "swimlane_vertical";
          w = (entity.properties?.width as number) ?? (isVertical ? Math.max(regDef.defaultDimensions.width, lanes.length * 210) : regDef.defaultDimensions.width);
          h = (entity.properties?.height as number) ?? (isVertical ? regDef.defaultDimensions.height : Math.max(regDef.defaultDimensions.height, lanes.length * 130 + 32));
        } else if (regDef.renderKind === "mind_map") {
          const nodes = (entity.properties?.nodes as any[]) || [];
          const maxLblLen = Math.max(
            14,
            ...nodes.map((n) => String(n?.label || n?.title || n || "").length),
          );
          const count = Math.max(1, nodes.length);
          const nodeWEst = Math.min(260, Math.max(126, Math.round(Math.min(maxLblLen, 22) * 7.5 + 28)));
          const estW = Math.max(regDef.defaultDimensions.width, nodeWEst * 2 + 170);
          const estH = Math.max(regDef.defaultDimensions.height, Math.ceil(count / 2) * 74 + 120);
          w = (entity.properties?.width as number) ?? estW;
          h = (entity.properties?.height as number) ?? estH;
        } else if (regDef.renderKind === "hierarchy") {
          const nodes = (entity.properties?.nodes as any[]) || [];
          const maxLblLen = Math.max(12, ...nodes.map((n) => String(n?.label || n?.title || n || "").length));
          const leafEst = Math.max(2, Math.ceil(nodes.length * 0.65));
          const nodeWEst = Math.min(240, Math.max(128, Math.round(Math.min(maxLblLen, 22) * 7.5 + 26)));
          w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, leafEst * (nodeWEst + 32) + 48);
          h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, Math.max(2, Math.ceil(Math.log2(nodes.length + 1))) * 96 + 48);
        } else if (regDef.renderKind === "relationship") {
          const nodes = (entity.properties?.nodes as any[]) || [];
          const maxLblLen = Math.max(12, ...nodes.map((n) => String(n?.label || n?.title || n || "").length));
          const nodeWEst = Math.min(240, Math.max(120, Math.round(Math.min(maxLblLen, 22) * 7.5 + 26)));
          const ringR = Math.max(135, Math.ceil((Math.max(3, nodes.length) * (nodeWEst + 48)) / (2 * Math.PI)));
          w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, Math.round(ringR * 2 + nodeWEst + 64));
          h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, Math.round(ringR * 1.44 + 110));
        } else if (regDef.renderKind === "comparison") {
          const leftItems = (entity.properties?.leftItems as any[]) || [];
          const rightItems = (entity.properties?.rightItems as any[]) || [];
          const sims = (entity.properties?.similarities as any[]) || [];
          const maxChars = Math.max(
            24,
            ...leftItems.map((i) => String(i || "").length + 2),
            ...rightItems.map((i) => String(i || "").length + 2),
          );
          const sideW = Math.max(196, Math.min(320, Math.round(Math.min(maxChars, 32) * 7.2 + 28)));
          const lines = Math.max(leftItems.length + 1, rightItems.length + 1, 3);
          const sideH = Math.max(120, Math.round(lines * 20 + 24));
          w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, sideW * 2 + 44);
          h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, 42 + sideH + (sims.length > 0 ? 36 : 20));
        } else if (regDef.renderKind === "decision") {
          const branches = (entity.properties?.branches as any[]) || [1, 2];
          w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, branches.length * 165 + 48);
          h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, 240);
        } else if (regDef.renderKind === "cycle") {
          const nodes = (entity.properties?.nodes as any[]) || [1, 2, 3];
          const maxLblLen = Math.max(10, ...nodes.map((n) => String(n?.label || n?.title || n || "").length));
          const nodeWEst = Math.min(220, Math.max(108, Math.round(Math.min(maxLblLen, 18) * 7.5 + 26)));
          const ringR = Math.max(115, Math.ceil((Math.max(3, nodes.length) * (nodeWEst + 48)) / (2 * Math.PI)));
          w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, Math.round(ringR * 2 + nodeWEst + 64));
          h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, Math.round(ringR * 1.68 + 130));
        } else if (regDef.renderKind === "science") {
          const labels = (entity.properties?.labels as any[]) || [];
          const atoms = (entity.properties?.atoms as any[]) || [];
          const comps = (entity.properties?.components as any[]) || [];
          if (regDef.type === "science_bio_cell") {
            const maxLbl = Math.max(14, ...labels.map((l) => String(l || "").length));
            w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, Math.min(460, 220 + maxLbl * 7));
            h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, Math.max(220, 96 + labels.length * 36));
          } else if (atoms.length > 0 || comps.length > 0) {
            w = (entity.properties?.width as number) ?? Math.max(regDef.defaultDimensions.width, 320);
            h = (entity.properties?.height as number) ?? Math.max(regDef.defaultDimensions.height, 220);
          } else {
            w = (entity.properties?.width as number) ?? regDef.defaultDimensions.width;
            h = (entity.properties?.height as number) ?? regDef.defaultDimensions.height;
          }
        } else {
          w = (entity.properties?.width as number) ?? regDef.defaultDimensions.width;
          h = (entity.properties?.height as number) ?? regDef.defaultDimensions.height;
        }
        break;
      }
      const label = entity.label || String(entity.value ?? "");
      const maxChars =
        entity.semanticRole === "summary" || entity.semanticRole === "legend"
          ? 52
          : 34;
      const baseW = (entity.properties?.width as number) ?? 140;
      const baseH = (entity.properties?.height as number) ?? 64;
      if (label) {
        const dims = computeGenericEntityDimensions(label, baseW, baseH, maxChars);
        w = dims.width;
        h = dims.height;
      } else {
        w = baseW;
        h = baseH;
      }
      break;
    }
  }

  return { x: pos.x, y: pos.y, width: w, height: h };
}
