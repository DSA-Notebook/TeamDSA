/**
 * Universal DSA Visualization Engine (UDVE) — Generic Excalidraw Renderer Adapters
 *
 * Projects UdveCanvasState (groups, containers, nodes, data components, primitives,
 * indicators, and explicit relationships) deterministically onto Excalidraw elements.
 * Reuses existing visual primitives (design-tokens, tree-node, graph-node,
 * linked-list-node, call-frame) with zero DSA algorithm logic inside renderers.
 */

import { newArrowElement, newElement, newTextElement } from "@excalidraw/element";
import { pointFrom, type LocalPoint } from "@excalidraw/math";
import type {
  ExcalidrawElement,
  ExcalidrawTextElement,
} from "@excalidraw/element/types";

import {
  FONT_FAMILY,
  PALETTE,
  TOKENS,
} from "../../ai/visual-primitives/design-tokens";
import { computePerimeterAnchor } from "../../../server/udve/relationshipEngine";
import type {
  UdveCanvasState,
  UdveUserCanvasSyncPayload,
  VisualComponentInstance,
  VisualGroup,
  VisualRelationship,
  VisualStateKind,
} from "../../../server/udve/types";

export interface UdveStyleToken {
  fill: string;
  stroke: string;
  text: string;
  strokeWidth: number;
  strokeStyle?: "solid" | "dashed" | "dotted";
}

export function mapUdveVisualStateToTokens(state: VisualStateKind): UdveStyleToken {
  switch (state) {
    case "current":
    case "active":
      return { fill: PALETTE.green50, stroke: PALETTE.green500, text: PALETTE.green600, strokeWidth: 2.5 };
    case "found":
    case "sorted":
      return { fill: PALETTE.emerald50, stroke: PALETTE.emerald500, text: PALETTE.emerald600, strokeWidth: 2 };
    case "visited":
      return { fill: PALETTE.blue50, stroke: PALETTE.blue500, text: PALETTE.blue600, strokeWidth: 1.8 };
    case "compared":
    case "swapped":
    case "pivot":
    case "dp_state":
      return { fill: PALETTE.amber50, stroke: PALETTE.amber500, text: PALETTE.amber600, strokeWidth: 2.2 };
    case "target":
    case "source":
    case "destination":
    case "recursion_level":
      return { fill: PALETTE.purple50, stroke: PALETTE.purple500, text: PALETTE.purple600, strokeWidth: 2.2 };
    case "selected":
      return { fill: PALETTE.indigo50, stroke: PALETTE.indigo500, text: PALETTE.indigo600, strokeWidth: 2.2 };
    case "shortest_path":
      return { fill: PALETTE.cyan50, stroke: PALETTE.cyan500, text: PALETTE.cyan600, strokeWidth: 2.5 };
    case "min":
    case "max":
    case "boundary":
      return { fill: PALETTE.violet50, stroke: PALETTE.violet500, text: PALETTE.violet600, strokeWidth: 2, strokeStyle: "dashed" };
    case "dependency":
      return { fill: PALETTE.slate50, stroke: PALETTE.indigo500, text: PALETTE.indigo600, strokeWidth: 1.8, strokeStyle: "dashed" };
    case "warning":
      return { fill: PALETTE.amber50, stroke: PALETTE.amber600, text: PALETTE.amber600, strokeWidth: 2 };
    case "error":
    case "pruned":
      return { fill: PALETTE.rose50, stroke: PALETTE.rose500, text: PALETTE.rose600, strokeWidth: 2 };
    case "eliminated":
    case "unvisited":
      return { fill: PALETTE.slate100, stroke: PALETTE.slate300, text: PALETTE.slate400, strokeWidth: 1.2 };
    default:
      return { fill: PALETTE.white, stroke: PALETTE.slate400, text: PALETTE.slate800, strokeWidth: 1.5 };
  }
}

function makeCenteredText(
  text: string,
  centerX: number,
  centerY: number,
  opts: {
    fontSize?: number;
    fontFamily?: number;
    strokeColor?: string;
    groupIds?: string[];
    customData: Record<string, unknown>;
  },
): ExcalidrawTextElement {
  const fontSize = opts.fontSize ?? 14;
  const estLines = text.split("\n");
  const maxLen = Math.max(...estLines.map((l) => l.length), 1);
  const estW = Math.max(12, maxLen * fontSize * 0.58);
  const estH = estLines.length * fontSize * 1.25;
  return newTextElement({
    text,
    x: centerX - estW / 2,
    y: centerY - estH / 2,
    fontSize,
    fontFamily: (opts.fontFamily ?? FONT_FAMILY.SANS) as any,
    strokeColor: opts.strokeColor ?? PALETTE.slate800,
    textAlign: "center",
    verticalAlign: "middle",
    groupIds: opts.groupIds,
    customData: opts.customData,
  });
}

function baseCustomData(
  inst: VisualComponentInstance,
  dsaKey: string,
  role: string,
): Record<string, unknown> {
  return {
    isDsaMcp: true,
    isUdve: true,
    dsaKind: "udve_component",
    dsaKey,
    udveId: inst.id,
    udveType: inst.type,
    udveCategory: inst.category,
    udveRole: role,
  };
}

function formatPrimaryText(inst: VisualComponentInstance): string {
  const p = inst.properties;
  if (inst.type === "variable") {
    return `${String(p.name ?? "x")} = ${String(p.value ?? "")}`;
  }
  if (inst.type === "key_value_pair") {
    return `${String(p.key ?? "k")} : ${String(p.value ?? "")}`;
  }
  if (inst.type === "memory_cell") {
    return String(p.value ?? "");
  }
  if (inst.type === "recursion_node") {
    const call = String(p.call ?? p.label ?? inst.id);
    return p.returnValue !== undefined ? `${call}\n→ ${String(p.returnValue)}` : call;
  }
  if (inst.type === "call_stack_frame") {
    const label = String(p.label ?? inst.id);
    const extras: string[] = [];
    if (p.locals) extras.push(String(p.locals));
    if (p.returnValue !== undefined) extras.push(`ret=${String(p.returnValue)}`);
    return extras.length > 0 ? `${label}\n${extras.join(" | ")}` : label;
  }
  if (inst.type === "string_char" || inst.type === "trie_node") {
    return String(p.char ?? p.value ?? p.label ?? "");
  }
  if (p.value !== undefined) return String(p.value);
  if (p.text !== undefined) return String(p.text);
  if (p.label !== undefined) return String(p.label);
  if (p.name !== undefined) return String(p.name);
  if (p.address !== undefined) return String(p.address);
  return inst.id;
}

function renderGroupFrame(
  group: VisualGroup,
  state: UdveCanvasState,
): ExcalidrawElement[] {
  const members = group.memberIds
    .map((id) => state.instances[id])
    .filter((i): i is VisualComponentInstance => Boolean(i));
  if (members.length === 0) return [];

  const pad = group.padding ?? 20;
  const minX = Math.min(...members.map((m) => m.position.x)) - pad;
  const minY = Math.min(...members.map((m) => m.position.y)) - pad - 18;
  const maxX = Math.max(...members.map((m) => m.position.x + m.dimensions.width)) + pad;
  const maxY = Math.max(...members.map((m) => m.position.y + m.dimensions.height)) + pad;

  const frame = newElement({
    type: "rectangle",
    x: minX,
    y: minY,
    width: Math.max(80, maxX - minX),
    height: Math.max(60, maxY - minY),
    strokeColor: group.color ?? PALETTE.slate300,
    backgroundColor: group.backgroundColor ?? "rgba(241, 245, 249, 0.35)",
    fillStyle: "solid",
    strokeWidth: 1.4,
    strokeStyle: "dashed",
    roughness: 0,
    roundness: { type: 3 },
    customData: {
      isDsaMcp: true,
      isUdve: true,
      dsaKind: "udve_group",
      dsaKey: `udve:group:${group.id}:frame`,
      udveGroupId: group.id,
    },
  });

  const label = newTextElement({
    text: group.label,
    x: minX + 10,
    y: minY + 6,
    fontSize: 12,
    fontFamily: FONT_FAMILY.SANS,
    strokeColor: group.color ?? PALETTE.slate600,
    customData: {
      isDsaMcp: true,
      isUdve: true,
      dsaKind: "udve_group",
      dsaKey: `udve:group:${group.id}:label`,
      udveGroupId: group.id,
    },
  });

  return [frame, label];
}

function renderContainerElements(
  inst: VisualComponentInstance,
  style: UdveStyleToken,
  groupIds: string[],
): ExcalidrawElement[] {
  const { x, y } = inst.position;
  const { width, height } = inst.dimensions;
  const title = String(inst.properties.label ?? inst.type.replace(/_/g, " "));
  const elements: ExcalidrawElement[] = [];

  const frame = newElement({
    type: "rectangle",
    x,
    y,
    width,
    height,
    strokeColor: String(inst.properties.strokeColor ?? style.stroke),
    backgroundColor: String(inst.properties.backgroundColor ?? PALETTE.slate50),
    fillStyle: "solid",
    strokeWidth: style.strokeWidth,
    strokeStyle:
      inst.type === "boundary" || inst.type === "memory_layout"
        ? "dashed"
        : style.strokeStyle ?? "solid",
    roughness: 0,
    roundness: { type: 3 },
    groupIds,
    customData: baseCustomData(inst, `udve:comp:${inst.id}:primary`, "primary"),
  });
  elements.push(frame);

  elements.push(
    newTextElement({
      text: title,
      x: x + 10,
      y: y - 20,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate600,
      groupIds,
      customData: baseCustomData(inst, `udve:comp:${inst.id}:title`, "label"),
    }),
  );

  // Stack / Call Stack / Recursion Stack internal items
  if (
    inst.type === "stack_container" ||
    inst.type === "call_stack" ||
    inst.type === "recursion_stack"
  ) {
    const rawItems = (inst.properties.items ?? inst.properties.frames ?? []) as unknown[];
    const items = Array.isArray(rawItems) ? rawItems : [];
    const innerPad = 12;
    const itemH = Math.min(44, Math.max(26, (height - innerPad * 2 - 12) / Math.max(items.length, 4)));
    items.forEach((item, idx) => {
      const iy = y + height - innerPad - (idx + 1) * (itemH + 4);
      const isTop = idx === items.length - 1;
      const cell = newElement({
        type: "rectangle",
        x: x + innerPad,
        y: iy,
        width: width - innerPad * 2,
        height: itemH,
        strokeColor: isTop ? PALETTE.blue500 : PALETTE.slate300,
        backgroundColor: isTop ? PALETTE.blue50 : PALETTE.white,
        fillStyle: "solid",
        strokeWidth: isTop ? 2 : 1.2,
        roughness: 0,
        roundness: { type: 3 },
        groupIds,
        customData: baseCustomData(inst, `udve:comp:${inst.id}:item:${idx}`, "child"),
      });
      elements.push(cell);
      elements.push(
        makeCenteredText(String(item), x + width / 2, iy + itemH / 2, {
          fontSize: 13,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: isTop ? PALETTE.blue600 : PALETTE.slate800,
          groupIds,
          customData: baseCustomData(inst, `udve:comp:${inst.id}:item_txt:${idx}`, "child_label"),
        }),
      );
      if (isTop && inst.properties.showTop !== false) {
        elements.push(
          newTextElement({
            text: "← TOP",
            x: x + width + 8,
            y: iy + itemH / 2 - 7,
            fontSize: 11,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: PALETTE.blue600,
            groupIds,
            customData: baseCustomData(inst, `udve:comp:${inst.id}:top_tag`, "badge"),
          }),
        );
      }
    });
    if (inst.properties.overflow) {
      elements.push(
        newTextElement({
          text: "OVERFLOW",
          x: x + 10,
          y: y + 6,
          fontSize: 10,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: PALETTE.rose600,
          groupIds,
          customData: baseCustomData(inst, `udve:comp:${inst.id}:overflow`, "badge"),
        }),
      );
    }
    return elements;
  }

  // Horizontal Queue / Deque / Priority Queue / Array Container
  if (
    inst.type === "queue_container" ||
    inst.type === "deque_container" ||
    inst.type === "priority_queue_container" ||
    inst.type === "array_container"
  ) {
    const rawItems = (inst.properties.items ?? inst.properties.values ?? []) as unknown[];
    const items = Array.isArray(rawItems) ? rawItems : [];
    const innerPad = 12;
    const cellW = Math.min(
      64,
      Math.max(36, (width - innerPad * 2 - Math.max(0, items.length - 1) * 6) / Math.max(items.length, 1)),
    );
    const cellH = Math.min(54, Math.max(34, height - 34));
    const startY = y + (height - cellH) / 2;

    items.forEach((item, idx) => {
      const cx = x + innerPad + idx * (cellW + 6);
      const isEdge =
        inst.type !== "array_container" && (idx === 0 || idx === items.length - 1);
      elements.push(
        newElement({
          type: "rectangle",
          x: cx,
          y: startY,
          width: cellW,
          height: cellH,
          strokeColor: isEdge ? PALETTE.indigo500 : PALETTE.slate300,
          backgroundColor: isEdge ? PALETTE.indigo50 : PALETTE.white,
          fillStyle: "solid",
          strokeWidth: isEdge ? 1.8 : 1.2,
          roughness: 0,
          roundness: { type: 3 },
          groupIds,
          customData: baseCustomData(inst, `udve:comp:${inst.id}:item:${idx}`, "child"),
        }),
      );
      elements.push(
        makeCenteredText(String(item), cx + cellW / 2, startY + cellH / 2, {
          fontSize: 13,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: PALETTE.slate800,
          groupIds,
          customData: baseCustomData(inst, `udve:comp:${inst.id}:item_txt:${idx}`, "child_label"),
        }),
      );
      if (inst.type === "array_container" && inst.properties.showIndices !== false) {
        elements.push(
          makeCenteredText(String(idx), cx + cellW / 2, startY + cellH + 11, {
            fontSize: 10,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: PALETTE.slate500,
            groupIds,
            customData: baseCustomData(inst, `udve:comp:${inst.id}:idx:${idx}`, "badge"),
          }),
        );
      }
      if (inst.type !== "array_container" && idx === 0) {
        elements.push(
          makeCenteredText("FRONT", cx + cellW / 2, startY - 12, {
            fontSize: 10,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: PALETTE.indigo600,
            groupIds,
            customData: baseCustomData(inst, `udve:comp:${inst.id}:front_lbl`, "badge"),
          }),
        );
      }
      if (inst.type !== "array_container" && idx === items.length - 1) {
        elements.push(
          makeCenteredText("REAR", cx + cellW / 2, startY + cellH + 12, {
            fontSize: 10,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: PALETTE.indigo600,
            groupIds,
            customData: baseCustomData(inst, `udve:comp:${inst.id}:rear_lbl`, "badge"),
          }),
        );
      }
    });
    return elements;
  }

  // Grid / Matrix / DP Table
  if (
    inst.type === "grid" ||
    inst.type === "grid_container" ||
    inst.type === "matrix_container" ||
    inst.type === "dp_table"
  ) {
    const rawValues = inst.properties.values as unknown[] | undefined;
    const is2D = Array.isArray(rawValues) && Array.isArray(rawValues[0]);
    const rows = Math.max(
      1,
      Number(inst.properties.rows ?? (is2D ? rawValues!.length : 2)),
    );
    const cols = Math.max(
      1,
      Number(
        inst.properties.cols ??
          (is2D
            ? (rawValues![0] as unknown[]).length
            : Array.isArray(rawValues) && rawValues.length > 0
              ? rawValues.length
              : 3),
      ),
    );
    const rowHeaders = Array.isArray(inst.properties.rowHeaders)
      ? (inst.properties.rowHeaders as unknown[])
      : [];
    const colHeaders = Array.isArray(inst.properties.colHeaders)
      ? (inst.properties.colHeaders as unknown[])
      : [];
    const activeCells = new Set(
      (Array.isArray(inst.properties.activeCells) ? inst.properties.activeCells : []).map(
        (pair) => JSON.stringify(pair),
      ),
    );
    const baseCells = new Set(
      (Array.isArray(inst.properties.baseCaseCells) ? inst.properties.baseCaseCells : []).map(
        (pair) => JSON.stringify(pair),
      ),
    );

    const headerOffsetX = rowHeaders.length > 0 ? 34 : 10;
    const headerOffsetY = colHeaders.length > 0 ? 24 : 10;
    const cellW = Math.max(24, (width - headerOffsetX - 10) / cols);
    const cellH = Math.max(22, (height - headerOffsetY - 10) / rows);

    for (let c = 0; c < cols; c += 1) {
      if (colHeaders[c] !== undefined) {
        elements.push(
          makeCenteredText(
            String(colHeaders[c]),
            x + headerOffsetX + c * cellW + cellW / 2,
            y + 12,
            {
              fontSize: 10,
              fontFamily: FONT_FAMILY.MONO,
              strokeColor: PALETTE.slate500,
              groupIds,
              customData: baseCustomData(inst, `udve:comp:${inst.id}:ch:${c}`, "badge"),
            },
          ),
        );
      }
    }

    for (let r = 0; r < rows; r += 1) {
      if (rowHeaders[r] !== undefined) {
        elements.push(
          makeCenteredText(
            String(rowHeaders[r]),
            x + 17,
            y + headerOffsetY + r * cellH + cellH / 2,
            {
              fontSize: 10,
              fontFamily: FONT_FAMILY.MONO,
              strokeColor: PALETTE.slate500,
              groupIds,
              customData: baseCustomData(inst, `udve:comp:${inst.id}:rh:${r}`, "badge"),
            },
          ),
        );
      }
      for (let c = 0; c < cols; c += 1) {
        const cx = x + headerOffsetX + c * cellW;
        const cy = y + headerOffsetY + r * cellH;
        const key = JSON.stringify([r, c]);
        const isActive = activeCells.has(key);
        const isBase = baseCells.has(key);
        const cellVal = is2D
          ? (rawValues![r] as unknown[])?.[c]
          : Array.isArray(rawValues) && r === 0
            ? rawValues[c]
            : "";

        elements.push(
          newElement({
            type: "rectangle",
            x: cx,
            y: cy,
            width: cellW - 2,
            height: cellH - 2,
            strokeColor: isActive
              ? PALETTE.amber500
              : isBase
                ? PALETTE.emerald500
                : PALETTE.slate300,
            backgroundColor: isActive
              ? PALETTE.amber50
              : isBase
                ? PALETTE.emerald50
                : PALETTE.white,
            fillStyle: "solid",
            strokeWidth: isActive ? 2 : 1,
            roughness: 0,
            groupIds,
            customData: baseCustomData(inst, `udve:comp:${inst.id}:cell:${r}:${c}`, "child"),
          }),
        );
        if (cellVal !== undefined && cellVal !== "") {
          elements.push(
            makeCenteredText(String(cellVal), cx + (cellW - 2) / 2, cy + (cellH - 2) / 2, {
              fontSize: 12,
              fontFamily: FONT_FAMILY.MONO,
              strokeColor: isActive ? PALETTE.amber600 : PALETTE.slate800,
              groupIds,
              customData: baseCustomData(inst, `udve:comp:${inst.id}:cell_txt:${r}:${c}`, "child_label"),
            }),
          );
        }
      }
    }
    return elements;
  }

  // Hash Table buckets
  if (inst.type === "hash_table_container") {
    const buckets = Array.isArray(inst.properties.buckets)
      ? (inst.properties.buckets as unknown[])
      : [];
    const rowH = Math.max(26, (height - 20) / Math.max(buckets.length, 4));
    buckets.forEach((b, idx) => {
      const by = y + 10 + idx * rowH;
      const text = Array.isArray(b) ? b.join(" → ") : String(b ?? "empty");
      elements.push(
        newElement({
          type: "rectangle",
          x: x + 10,
          y: by,
          width: width - 20,
          height: rowH - 4,
          strokeColor: PALETTE.slate300,
          backgroundColor: PALETTE.white,
          fillStyle: "solid",
          strokeWidth: 1,
          roughness: 0,
          roundness: { type: 3 },
          groupIds,
          customData: baseCustomData(inst, `udve:comp:${inst.id}:bkt:${idx}`, "child"),
        }),
      );
      elements.push(
        newTextElement({
          text: `[${idx}] ${text}`,
          x: x + 18,
          y: by + (rowH - 4) / 2 - 7,
          fontSize: 12,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: PALETTE.slate700,
          groupIds,
          customData: baseCustomData(inst, `udve:comp:${inst.id}:bkt_txt:${idx}`, "child_label"),
        }),
      );
    });
    return elements;
  }

  return elements;
}

function renderComponentInstance(inst: VisualComponentInstance): ExcalidrawElement[] {
  const style = mapUdveVisualStateToTokens(inst.visualState);
  const groupIds = [`udve-inst-${inst.id}`];
  const { x, y } = inst.position;
  const { width, height } = inst.dimensions;
  const strokeColor = String(inst.properties.strokeColor ?? style.stroke);
  const backgroundColor = String(inst.properties.backgroundColor ?? style.fill);

  // Containers & structured grids/tables
  if (
    inst.category === "container" ||
    inst.type === "container" ||
    inst.type === "grid" ||
    inst.type === "boundary" ||
    inst.type === "group" ||
    inst.type === "region"
  ) {
    return renderContainerElements(inst, style, groupIds);
  }

  // Standalone text / number / index / address labels
  if (
    inst.type === "text_label" ||
    inst.type === "number_label" ||
    inst.type === "index_label"
  ) {
    return [
      makeCenteredText(formatPrimaryText(inst), x + width / 2, y + height / 2, {
        fontSize: Number(inst.properties.fontSize ?? (inst.type === "index_label" ? 11 : 16)),
        fontFamily: inst.type === "text_label" ? FONT_FAMILY.SANS : FONT_FAMILY.MONO,
        strokeColor: String(inst.properties.strokeColor ?? style.text),
        groupIds,
        customData: baseCustomData(inst, `udve:comp:${inst.id}:primary`, "primary"),
      }),
    ];
  }

  // Lines / Dividers / Arrows / Connectors
  if (
    inst.type === "line" ||
    inst.type === "divider" ||
    inst.type === "arrow" ||
    inst.type === "curved_arrow" ||
    inst.type === "connector"
  ) {
    const isVertical = inst.properties.orientation === "vertical";
    const endX = isVertical ? 0 : width;
    const endY = isVertical ? height : 0;
    const isArrow = inst.type === "arrow" || inst.type === "curved_arrow";
    return [
      newArrowElement({
        type: isArrow ? "arrow" : "line",
        x,
        y: y + (isVertical ? 0 : height / 2),
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(endX, endY)],
        strokeColor,
        strokeWidth: style.strokeWidth,
        strokeStyle: inst.type === "divider" ? "dashed" : style.strokeStyle ?? "solid",
        startArrowhead: null,
        endArrowhead: isArrow ? "arrow" : null,
        roughness: 0,
        groupIds,
        customData: baseCustomData(inst, `udve:comp:${inst.id}:primary`, "primary"),
      } as any),
    ];
  }

  // Pointer primitive
  if (inst.type === "pointer") {
    const placement = String(inst.properties.placement ?? "above");
    const name = String(inst.properties.name ?? inst.properties.label ?? "p");
    const arrowPoints: LocalPoint[] =
      placement === "below"
        ? [pointFrom<LocalPoint>(0, height * 0.6), pointFrom<LocalPoint>(0, 0)]
        : [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(0, height * 0.6)];
    const arrow = newArrowElement({
      type: "arrow",
      x: x + width / 2,
      y: placement === "below" ? y + 4 : y + 18,
      points: arrowPoints,
      strokeColor: strokeColor === PALETTE.slate400 ? PALETTE.blue600 : strokeColor,
      strokeWidth: 2,
      startArrowhead: null,
      endArrowhead: "arrow",
      roughness: 0,
      groupIds,
      customData: baseCustomData(inst, `udve:comp:${inst.id}:primary`, "primary"),
    } as any);
    const label = makeCenteredText(
      name,
      x + width / 2,
      placement === "below" ? y + height - 6 : y + 8,
      {
        fontSize: 13,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: strokeColor === PALETTE.slate400 ? PALETTE.blue600 : strokeColor,
        groupIds,
        customData: baseCustomData(inst, `udve:comp:${inst.id}:label`, "label"),
      },
    );
    return [arrow, label];
  }

  // Badges & Execution Indicators
  if (
    inst.category === "indicator" ||
    inst.type === "badge" ||
    inst.type === "address_label" ||
    inst.type === "range_boundary" ||
    inst.type === "bracket"
  ) {
    const pill = newElement({
      type: "rectangle",
      x,
      y,
      width,
      height,
      strokeColor,
      backgroundColor:
        inst.visualState === "default" && inst.category === "indicator"
          ? PALETTE.indigo50
          : backgroundColor,
      fillStyle: "solid",
      strokeWidth: inst.type === "range_boundary" ? 1.8 : 1.3,
      strokeStyle:
        inst.type === "range_boundary" || inst.type === "bracket" ? "dashed" : "solid",
      roundness: { type: 3 },
      roughness: 0,
      groupIds,
      customData: baseCustomData(inst, `udve:comp:${inst.id}:primary`, "primary"),
    });
    const text = makeCenteredText(formatPrimaryText(inst), x + width / 2, y + height / 2, {
      fontSize: inst.category === "indicator" ? 11 : 12,
      fontFamily: FONT_FAMILY.MONO,
      strokeColor:
        inst.visualState === "default" && inst.category === "indicator"
          ? PALETTE.indigo600
          : style.text,
      groupIds,
      customData: baseCustomData(inst, `udve:comp:${inst.id}:label`, "label"),
    });
    return [pill, text];
  }

  // Circular / Elliptical / Diamond nodes
  const isCircular =
    inst.type === "circle" ||
    inst.type === "ellipse" ||
    inst.type === "tree_node" ||
    inst.type === "graph_node" ||
    inst.type === "trie_node" ||
    inst.type === "heap_node" ||
    inst.type === "expression_node";
  const isDiamond = inst.type === "decision_node" || inst.type === "marker";
  const shapeType = isCircular ? "ellipse" : isDiamond ? "diamond" : "rectangle";

  const nodeColorOverride =
    inst.type === "tree_node" && inst.properties.nodeColor === "red"
      ? { stroke: PALETTE.rose500, fill: PALETTE.rose50, text: PALETTE.rose600 }
      : inst.type === "tree_node" && inst.properties.nodeColor === "black"
        ? { stroke: PALETTE.slate900, fill: PALETTE.slate800, text: PALETTE.white }
        : null;

  const shape = newElement({
    type: shapeType,
    x,
    y,
    width,
    height,
    strokeColor: nodeColorOverride?.stroke ?? strokeColor,
    backgroundColor: nodeColorOverride?.fill ?? backgroundColor,
    fillStyle: "solid",
    strokeWidth: inst.type === "trie_node" && inst.properties.isEnd ? 3 : style.strokeWidth,
    strokeStyle:
      inst.type === "highlight"
        ? "dashed"
        : style.strokeStyle ?? "solid",
    roughness: 0,
    roundness: shapeType === "rectangle" ? { type: 3 } : null,
    groupIds,
    customData: baseCustomData(inst, `udve:comp:${inst.id}:primary`, "primary"),
  });

  const elements: ExcalidrawElement[] = [shape];

  // Linked list internal dividers
  if (inst.type === "linked_list_node") {
    const divX = x + width * 0.7;
    elements.push(
      newElement({
        type: "rectangle",
        x: divX,
        y,
        width: 1.5,
        height,
        strokeColor,
        backgroundColor: strokeColor,
        fillStyle: "solid",
        strokeWidth: 0,
        roughness: 0,
        groupIds,
        customData: baseCustomData(inst, `udve:comp:${inst.id}:div`, "chrome"),
      }),
    );
    elements.push(
      makeCenteredText(
        String(inst.properties.nextLabel ?? "•"),
        divX + (width * 0.3) / 2,
        y + height / 2,
        {
          fontSize: 12,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: style.text,
          groupIds,
          customData: baseCustomData(inst, `udve:comp:${inst.id}:next_slot`, "badge"),
        },
      ),
    );
  } else if (inst.type === "doubly_linked_list_node") {
    const leftDivX = x + width * 0.24;
    const rightDivX = x + width * 0.76;
    for (const [k, dx] of [
      ["ldiv", leftDivX],
      ["rdiv", rightDivX],
    ] as const) {
      elements.push(
        newElement({
          type: "rectangle",
          x: dx,
          y,
          width: 1.5,
          height,
          strokeColor,
          backgroundColor: strokeColor,
          fillStyle: "solid",
          strokeWidth: 0,
          roughness: 0,
          groupIds,
          customData: baseCustomData(inst, `udve:comp:${inst.id}:${k}`, "chrome"),
        }),
      );
    }
    elements.push(
      makeCenteredText(String(inst.properties.prevLabel ?? "•"), x + width * 0.12, y + height / 2, {
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: style.text,
        groupIds,
        customData: baseCustomData(inst, `udve:comp:${inst.id}:prev_slot`, "badge"),
      }),
    );
    elements.push(
      makeCenteredText(String(inst.properties.nextLabel ?? "•"), x + width * 0.88, y + height / 2, {
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: style.text,
        groupIds,
        customData: baseCustomData(inst, `udve:comp:${inst.id}:next_slot`, "badge"),
      }),
    );
  }

  // Primary text inside shape
  const textCenterX =
    inst.type === "linked_list_node" ? x + width * 0.35 : x + width / 2;
  const hasSecondary =
    (inst.type === "graph_node" && inst.properties.value !== undefined) ||
    (inst.type === "graph_node" && inst.properties.distance !== undefined);
  const textCenterY = hasSecondary ? y + height / 2 - 8 : y + height / 2;

  elements.push(
    makeCenteredText(formatPrimaryText(inst), textCenterX, textCenterY, {
      fontSize:
        inst.type === "annotation" || inst.type === "call_stack_frame" || inst.type === "recursion_node"
          ? 12
          : TOKENS.TYPOGRAPHY.NodePrimary.fontSize,
      fontFamily:
        inst.type === "memory_cell" || inst.type === "array_cell" || inst.type === "matrix_cell"
          ? FONT_FAMILY.MONO
          : FONT_FAMILY.SANS,
      strokeColor: nodeColorOverride?.text ?? style.text,
      groupIds,
      customData: baseCustomData(inst, `udve:comp:${inst.id}:label`, "label"),
    }),
  );

  // Secondary metric / index / address / balanceFactor badges
  if (hasSecondary) {
    const secVal = inst.properties.distance ?? inst.properties.value;
    elements.push(
      makeCenteredText(String(secVal), x + width / 2, y + height / 2 + 12, {
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: style.text,
        groupIds,
        customData: baseCustomData(inst, `udve:comp:${inst.id}:sec`, "badge"),
      }),
    );
  }

  if (
    (inst.type === "array_cell" || inst.type === "string_char" || inst.type === "heap_node") &&
    inst.properties.index !== undefined
  ) {
    elements.push(
      makeCenteredText(`[${String(inst.properties.index)}]`, x + width / 2, y + height + 12, {
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate500,
        groupIds,
        customData: baseCustomData(inst, `udve:comp:${inst.id}:idx`, "badge"),
      }),
    );
  }

  if (inst.type === "memory_cell" && inst.properties.address) {
    elements.push(
      makeCenteredText(String(inst.properties.address), x + width / 2, y - 10, {
        fontSize: 10,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate500,
        groupIds,
        customData: baseCustomData(inst, `udve:comp:${inst.id}:addr`, "badge"),
      }),
    );
  }

  const badgeText =
    inst.properties.balanceFactor !== undefined
      ? `BF:${Number(inst.properties.balanceFactor) > 0 ? `+${inst.properties.balanceFactor}` : inst.properties.balanceFactor}`
      : inst.properties.badge !== undefined
        ? String(inst.properties.badge)
        : undefined;

  if (badgeText) {
    const isImbalanced =
      inst.properties.balanceFactor !== undefined &&
      Math.abs(Number(inst.properties.balanceFactor)) > 1;
    const bw = Math.max(40, badgeText.length * 7 + 12);
    const bh = 18;
    const bx = x + width - bw / 2 - 4;
    const by = y - 10;
    elements.push(
      newElement({
        type: "rectangle",
        x: bx,
        y: by,
        width: bw,
        height: bh,
        strokeColor: isImbalanced ? PALETTE.rose500 : PALETTE.slate700,
        backgroundColor: isImbalanced ? PALETTE.rose500 : PALETTE.slate700,
        fillStyle: "solid",
        roundness: { type: 3 },
        roughness: 0,
        groupIds,
        customData: baseCustomData(inst, `udve:comp:${inst.id}:badge_bg`, "badge"),
      }),
    );
    elements.push(
      makeCenteredText(badgeText, bx + bw / 2, by + bh / 2, {
        fontSize: 10,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.white,
        groupIds,
        customData: baseCustomData(inst, `udve:comp:${inst.id}:badge_txt`, "badge"),
      }),
    );
  }

  return elements;
}

function renderRelationship(
  rel: VisualRelationship,
  state: UdveCanvasState,
): ExcalidrawElement[] {
  const source = state.instances[rel.sourceId];
  const target = state.instances[rel.targetId];
  if (!source || !target) return [];

  const start = rel.anchors?.source ?? computePerimeterAnchor(source, target);
  const end = rel.anchors?.target ?? computePerimeterAnchor(target, source);
  const style = mapUdveVisualStateToTokens(rel.visualState);
  const strokeColor = rel.style?.strokeColor ?? (rel.visualState === "default" ? PALETTE.slate500 : style.stroke);
  const strokeWidth = rel.style?.strokeWidth ?? (rel.visualState === "default" ? 1.8 : style.strokeWidth);
  const strokeStyle =
    rel.style?.strokeStyle ??
    (rel.kind === "pointer" || rel.kind === "dependency" || rel.kind === "ownership"
      ? "dashed"
      : "solid");

  const dx = end.x - start.x;
  const dy = end.y - start.y;

  const points: LocalPoint[] = rel.curved
    ? [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(
          dx / 2 - (dy === 0 ? 0 : Math.sign(dy) * 28),
          dy / 2 - (dx === 0 ? 32 : 24),
        ),
        pointFrom<LocalPoint>(dx, dy),
      ]
    : [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(dx, dy)];

  const startArrowhead =
    rel.direction === "bidirectional" || rel.direction === "backward" ? "arrow" : null;
  const endArrowhead =
    rel.direction === "forward" || rel.direction === "bidirectional" ? "arrow" : null;

  const elements: ExcalidrawElement[] = [
    newArrowElement({
      type: rel.direction === "none" ? "line" : "arrow",
      x: start.x,
      y: start.y,
      points,
      strokeColor,
      strokeWidth,
      strokeStyle,
      startArrowhead,
      endArrowhead,
      roughness: 0,
      roundness: rel.curved ? { type: 2 } : null,
      customData: {
        isDsaMcp: true,
        isUdve: true,
        dsaKind: "udve_relationship",
        dsaKey: `udve:rel:${rel.id}:arrow`,
        udveRelationshipId: rel.id,
        udveSourceId: rel.sourceId,
        udveTargetId: rel.targetId,
      },
    } as any),
  ];

  const badgeText =
    rel.weight !== undefined
      ? String(rel.weight)
      : rel.label
        ? rel.label
        : undefined;
  if (badgeText) {
    const midX = rel.curved ? start.x + dx / 2 : start.x + dx / 2;
    const midY = rel.curved ? start.y + dy / 2 - 18 : start.y + dy / 2 - 12;
    const bw = Math.max(26, badgeText.length * 7.5 + 10);
    const bh = 20;
    elements.push(
      newElement({
        type: "rectangle",
        x: midX - bw / 2,
        y: midY - bh / 2,
        width: bw,
        height: bh,
        strokeColor: rel.visualState === "default" ? PALETTE.slate300 : strokeColor,
        backgroundColor: PALETTE.white,
        fillStyle: "solid",
        strokeWidth: 1,
        roundness: { type: 3 },
        roughness: 0,
        customData: {
          isDsaMcp: true,
          isUdve: true,
          dsaKind: "udve_relationship",
          dsaKey: `udve:rel:${rel.id}:badge_bg`,
          udveRelationshipId: rel.id,
        },
      }),
    );
    elements.push(
      makeCenteredText(badgeText, midX, midY, {
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: rel.visualState === "default" ? PALETTE.slate700 : strokeColor,
        customData: {
          isDsaMcp: true,
          isUdve: true,
          dsaKind: "udve_relationship",
          dsaKey: `udve:rel:${rel.id}:badge_txt`,
          udveRelationshipId: rel.id,
        },
      }),
    );
  }

  return elements;
}

export function renderUdveStateToElements(
  udve: UdveCanvasState | undefined,
): ExcalidrawElement[] {
  if (!udve) return [];

  const elements: ExcalidrawElement[] = [];

  // 1. Groups (behind everything)
  for (const group of Object.values(udve.groups)) {
    elements.push(...renderGroupFrame(group, udve));
  }

  // 2. Components ordered by zOrder
  const ordered = Object.values(udve.instances).sort((a, b) => a.zOrder - b.zOrder);
  for (const inst of ordered) {
    elements.push(...renderComponentInstance(inst));
  }

  // 3. Relationships (edges & connections)
  for (const rel of Object.values(udve.relationships)) {
    elements.push(...renderRelationship(rel, udve));
  }

  return elements;
}

/**
 * Detects manual user drags, resizes, text edits, and deletions on UDVE elements.
 */
export function detectUdveManualEdits(params: {
  prevElements: readonly ExcalidrawElement[];
  currentElements: readonly ExcalidrawElement[];
  udve: UdveCanvasState | undefined;
}): {
  payload: UdveUserCanvasSyncPayload;
  hasUpdates: boolean;
  needsLocalReconcile: boolean;
} {
  const { prevElements, currentElements, udve } = params;
  const payload: UdveUserCanvasSyncPayload = {};
  let hasUpdates = false;
  let needsLocalReconcile = false;

  if (!udve) {
    return { payload, hasUpdates, needsLocalReconcile };
  }

  const prevUdveInstances = new Set<string>();
  const currUdveInstances = new Set<string>();
  const prevUdveRels = new Set<string>();
  const currUdveRels = new Set<string>();

  for (const el of prevElements) {
    if (el.isDeleted || !el.customData?.isUdve) continue;
    if (el.customData.udveId) prevUdveInstances.add(String(el.customData.udveId));
    if (el.customData.udveRelationshipId) {
      prevUdveRels.add(String(el.customData.udveRelationshipId));
    }
  }

  const movedInstances: NonNullable<UdveUserCanvasSyncPayload["movedInstances"]> = [];
  const editedInstances: NonNullable<UdveUserCanvasSyncPayload["editedInstances"]> = [];

  for (const el of currentElements) {
    if (el.isDeleted || !el.customData?.isUdve) continue;

    if (el.customData.udveRelationshipId) {
      currUdveRels.add(String(el.customData.udveRelationshipId));
      continue;
    }

    const id = el.customData.udveId ? String(el.customData.udveId) : "";
    if (!id) continue;
    currUdveInstances.add(id);

    const inst = udve.instances[id];
    if (!inst) continue;

    if (el.customData.udveRole === "primary") {
      const dx = Math.abs(el.x - inst.position.x);
      const dy = Math.abs(el.y - inst.position.y);
      const dw = Math.abs(el.width - inst.dimensions.width);
      const dh = Math.abs(el.height - inst.dimensions.height);
      const isShape = el.type !== "text" && el.type !== "arrow" && el.type !== "line";
      if (isShape && (dx > 2 || dy > 2 || dw > 2 || dh > 2)) {
        movedInstances.push({
          id,
          x: Math.round(el.x),
          y: Math.round(el.y),
          width: Math.round(el.width),
          height: Math.round(el.height),
        });
        hasUpdates = true;
        needsLocalReconcile = true;
      }
    }

    if (el.type === "text" && el.customData.udveRole === "label") {
      const textEl = el as ExcalidrawTextElement;
      const currentText = textEl.text.trim();
      const expected = formatPrimaryText(inst).trim();
      if (currentText && currentText !== expected) {
        editedInstances.push({ id, text: currentText });
        hasUpdates = true;
      }
    }
  }

  if (movedInstances.length > 0) {
    payload.movedInstances = movedInstances;
  }
  if (editedInstances.length > 0) {
    payload.editedInstances = editedInstances;
  }

  const deletedInstanceIds = Array.from(prevUdveInstances).filter(
    (id) => !currUdveInstances.has(id) && Boolean(udve.instances[id]),
  );
  if (deletedInstanceIds.length > 0) {
    payload.deletedInstanceIds = deletedInstanceIds;
    hasUpdates = true;
    needsLocalReconcile = true;
  }

  const deletedRelationshipIds = Array.from(prevUdveRels).filter(
    (id) => !currUdveRels.has(id) && Boolean(udve.relationships[id]),
  );
  if (deletedRelationshipIds.length > 0) {
    payload.deletedRelationshipIds = deletedRelationshipIds;
    hasUpdates = true;
  }

  return { payload, hasUpdates, needsLocalReconcile };
}
