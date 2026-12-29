import {renderGuide,rangeLabel} from "./structureGuides";
import {treeInfo,lostNodes,routeEdges} from "../../../server/dsa/structureGuides";
/**
 * DSA Notebook — Deterministic Excalidraw DSA Renderer & Two-Way Sync
 *
 * Projects the canonical DsaNotebookState onto Excalidraw elements by reusing
 * existing visual primitives (array-cell, pointer, design-tokens) while
 * keeping all user-created whiteboard drawings/annotations untouched.
 */

import {
  newArrowElement,
  newElement,
  newElementWith,
  newTextElement,
  syncInvalidIndices,
} from "@excalidraw/element";
import { pointFrom, type LocalPoint } from "@excalidraw/math";
import type {
  ExcalidrawElement,
  ExcalidrawTextElement,
} from "@excalidraw/element/types";

import { createArrayCell } from "../../ai/visual-primitives/array-cell";
import { createPointer } from "../../ai/visual-primitives/pointer";
import {
  FONT_FAMILY,
  PALETTE,
  TOKENS,
  mapSemanticStateToEdgeTokens,
  mapSemanticStateToNodeTokens,
} from "../../ai/visual-primitives/design-tokens";

import type {
  ArrayStructure,
  CallStackStructure,
  CanvasSelectionSummary,
  CanvasSelectionTarget,
  CanvasUserAnnotation,
  ComparisonOperandResolved,
  DpTableStructure,
  DsaHighlightStyle,
  DsaNode,
  DsaNotebookState,
  DsaPointer,
  DsaStructure,
  GraphStructure,
  HashMapStructure,
  LinkedListStructure,
  QueueStructure,
  StackStructure,
  TreeStructure,
  TrieStructure,
  UserCanvasSyncPayload,
} from "../../../server/dsa/dsaStateModel";

export type DsaLayoutOverrides = Record<
  string,
  { originX: number; originY: number }
>;

export function variableLayoutKey(name: string): string {
  return `__var__:${name}`;
}

/**
 * Strips auto-rendered metadata suffixes like ` [5]`, ` (Linked list, 4)`,
 * ` (Stack 2/5)`, ` (Graph, 4V/5E)`, ` (Map, 2)`, ` (depth 2)`, ` (4×5)`.
 */
export function stripStructureTitleSuffix(raw: string): string {
  const trimmed = raw.replace(/\r?\n/g, " ").trim();
  const stripped = trimmed
    .replace(/\s+\[\d+\]\s*$/, "")
    .replace(
      /\s+\((?:Singly|Doubly|Circular|Linked|Stack|Queue|BST|Binary|Tree|Graph|Trie|Map|Set|depth|DP|\d+\s*[×x]\s*\d+)[^)]*\)\s*$/i,
      "",
    )
    .trim();
  return stripped || trimmed;
}

interface CellGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface BoxBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const ARRAY_START_X = 120;
export const ARRAY_START_Y = 205;
export const ARRAY_VERTICAL_SPACING = 210;
const CELL_WIDTH = TOKENS.GEOMETRY.cellWidth; // 64
const CELL_HEIGHT = TOKENS.GEOMETRY.cellHeight; // 64
const CELL_GAP = 10;
const VARIABLE_WIDTH = 152;
const VARIABLE_HEIGHT = 60;
const VARIABLE_GAP = 14;
const VARIABLE_MAX_ROW_WIDTH = 560;

function boxesOverlap(a: BoxBounds, b: BoxBounds, padding = 10): boolean {
  return (
    a.x < b.x + b.width + padding &&
    a.x + a.width + padding > b.x &&
    a.y < b.y + b.height + padding &&
    a.y + a.height + padding > b.y
  );
}

function createCenteredText(
  opts: {
    text: string;
    fontSize: number;
    fontFamily: number;
    strokeColor: string;
    groupIds?: string[];
    customData?: Record<string, unknown>;
  },
  centerX: number,
  centerY: number,
): ExcalidrawTextElement {
  const el = newTextElement({
    text: opts.text,
    x: centerX,
    y: centerY,
    fontSize: opts.fontSize,
    fontFamily: opts.fontFamily as any,
    textAlign: "center",
    verticalAlign: "middle",
    autoResize: true,
    strokeColor: opts.strokeColor,
    groupIds: opts.groupIds,
    customData: opts.customData,
  });

  const measuredW = el.width > 0 ? el.width : opts.text.length * opts.fontSize * 0.6;
  const measuredH = el.height > 0 ? el.height : opts.fontSize * 1.25;

  return newElementWith(el, {
    x: Math.round(centerX - measuredW / 2),
    y: Math.round(centerY - measuredH / 2),
  });
}

function mapHighlightToPrimitiveAndColors(style?: DsaHighlightStyle): {
  primitiveHighlight?: string;
  strokeColor?: string;
  backgroundColor?: string;
  textColor?: string;
} {
  if (!style) return {};
  switch (style) {
    case "compare":
      return {
        primitiveHighlight: "decision",
        strokeColor: PALETTE.indigo600,
        backgroundColor: PALETTE.indigo50,
        textColor: PALETTE.indigo600,
      };
    case "warning":
      return {
        primitiveHighlight: "path",
        strokeColor: PALETTE.amber600,
        backgroundColor: PALETTE.amber50,
        textColor: PALETTE.amber600,
      };
    case "accent":
      return {
        primitiveHighlight: "decision",
        strokeColor: PALETTE.indigo500,
        backgroundColor: PALETTE.indigo50,
        textColor: PALETTE.indigo600,
      };
    case "current":
    case "found":
    case "target":
    case "visited":
    case "eliminated": {
      const tokens = mapSemanticStateToNodeTokens(style);
      return {
        primitiveHighlight: style,
        strokeColor: tokens.stroke,
        backgroundColor: tokens.fill,
        textColor: tokens.textPrimary,
      };
    }
    default:
      return {};
  }
}

function stampDsaElement(
  el: ExcalidrawElement,
  extraData: Record<string, unknown>,
): ExcalidrawElement {
  return newElementWith(el, {
    customData: {
      ...(el.customData || {}),
      isDsaMcp: true,
      ...extraData,
    },
  });
}

function renderArrayStructure(
  array: ArrayStructure,
  originX: number,
  originY: number,
  state: DsaNotebookState,
  cellGeomByElementId: Map<string, CellGeometry>,
  rectByKey: Map<string, ExcalidrawElement>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const arrayGroupId = `dsa_arr_group_${array.id}`;

  // Place array title cleanly above the pointer lane & below contextual toolbar
  const titleText = `${array.label || array.id}  [${array.elements.length}]`;
  const titleEl = newTextElement({
    text: titleText,
    x: originX,
    y: originY - 94,
    fontSize: 16,
    fontFamily: FONT_FAMILY.SANS,
    textAlign: "left",
    verticalAlign: "top",
    autoResize: true,
    strokeColor: PALETTE.slate800,
  });
  elements.push(
    stampDsaElement(titleEl, {
      dsaKey: `array_title:${array.id}`,
      dsaKind: "array_title",
      dsaStructureId: array.id,
      dsaSubRole: "title",
      dsaIsAnchor: true,
      dsaAnchorOffsetX: 0,
      dsaAnchorOffsetY: -94,
    }),
  );
  occupiedBoxes.push({
    x: titleEl.x,
    y: titleEl.y,
    width: Math.max(titleEl.width, titleText.length * 9),
    height: Math.max(titleEl.height, 22),
  });

  // Render Sliding Window range brackets bound to this array (shaded backdrop + bottom label)
  const arrayWindows = Object.values(state.windows ?? {}).filter(
    (w) => w.structureId === array.id && array.elements.length > 0,
  );
  const lowerLaneOccupied = Object.values(state.pointers).some(
    ptr => ptr.targetStructureId === array.id && ptr.placement === "below" && !ptr.detachedReason,
  );
  arrayWindows.forEach((win, wIdx) => {
    const lo = Math.max(0, Math.min(win.startIndex, win.endIndex, array.elements.length - 1));
    const hi = Math.min(array.elements.length - 1, Math.max(win.startIndex, win.endIndex));
    const wx = originX + lo * (CELL_WIDTH + CELL_GAP) - 6;
    const wy = originY - 6;
    const ww = (hi - lo + 1) * (CELL_WIDTH + CELL_GAP) - CELL_GAP + 12;
    const wh = CELL_HEIGHT + 12;
    const accent = win.color || PALETTE.blue600;
    const tint=win.rangeKind==="sorted"?"#ecfdf5":win.rangeKind==="unsorted"?"#fffbeb":win.rangeKind==="partition"?"#f5f3ff":PALETTE.blue50;


    const shadeRect = newElement({
      type: "rectangle",
      x: wx,
      y: wy,
      width: ww,
      height: wh,
      strokeColor: accent,
      backgroundColor: tint,
      fillStyle: "solid",
      strokeWidth: 1.5,
      strokeStyle: "dashed",
      roughness: 0,
      roundness: { type: 3 },
      opacity: 75,
    });
    const pillText = rangeLabel(array,win,lo,hi);
    const pillW = Math.max(118, Math.ceil(pillText.length * 7.2) + 18);
    const pillH = 22;
    const pillX = Math.max(originX-8,Math.round(wx + ww / 2 - pillW / 2));
    const pillY = originY + CELL_HEIGHT + (lowerLaneOccupied ? 94 : 30) + wIdx * 28;
    const pillRect = newElement({
      type: "rectangle",
      x: pillX,
      y: pillY,
      width: pillW,
      height: pillH,
      strokeColor: accent,
      backgroundColor: PALETTE.blue50,
      fillStyle: "solid",
      strokeWidth: 1.2,
      roughness: 0,
      roundness: { type: 3 },
    });
    const pillLabel = createCenteredText(
      {
        text: pillText,
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: accent,
      },
      pillX + pillW / 2,
      pillY + pillH / 2,
    );
    elements.push(
      stampDsaElement(shadeRect, {
        dsaKey: `window:${win.id}:shade`,
        dsaKind: "array_window",
        dsaStructureId: array.id,
        dsaWindowId: win.id,
        dsaSubRole: "window_shade",
      }),
      stampDsaElement(pillRect, {
        dsaKey: `window:${win.id}:pill`,
        dsaKind: "array_window",
        dsaStructureId: array.id,
        dsaWindowId: win.id,
        dsaSubRole: "window_pill",
      }),
      stampDsaElement(pillLabel, {
        dsaKey: `window:${win.id}:label`,
        dsaKind: "array_window",
        dsaStructureId: array.id,
        dsaWindowId: win.id,
        dsaSubRole: "window_label",
      }),
    );
    occupiedBoxes.push({ x: pillX, y: pillY, width: pillW, height: pillH });
  });

  const pointedCells = new Set(Object.values(state.pointers)
    .filter(p => p.targetStructureId === array.id)
    .map(p => p.targetElementId));
  array.elements.forEach((cell, idx) => {
    const cellX = originX + idx * (CELL_WIDTH + CELL_GAP);
    const cellY = originY;
    const hl = state.highlights[cell.elementId];
    const mapped = mapHighlightToPrimitiveAndColors(hl?.style ?? (pointedCells.has(cell.elementId) ? "compare" : undefined));

    const primitive = createArrayCell({
      id: `${array.id}_${cell.elementId}`,
      x: cellX,
      y: cellY,
      width: CELL_WIDTH,
      height: CELL_HEIGHT,
      value: cell.value === null ? "null" : String(cell.value),
      index: idx,
      highlight: mapped.primitiveHighlight,
      strokeColor: mapped.strokeColor,
      backgroundColor: mapped.backgroundColor ?? PALETTE.white,
    });

    cellGeomByElementId.set(cell.elementId, {
      x: cellX,
      y: cellY,
      width: CELL_WIDTH,
      height: CELL_HEIGHT,
    });
    occupiedBoxes.push({
      x: cellX,
      y: cellY,
      width: CELL_WIDTH,
      height: CELL_HEIGHT + 24,
    });

    // Keep each cell in its own group so single-clicking selects that exact cell
    const cellGroupId = `${array.id}_${cell.elementId}-group`;
    const cellValueStr = cell.value === null ? "null" : String(cell.value);
    const valueFontSize =
      cellValueStr.length >= 5 ? 13 : cellValueStr.length >= 4 ? 15 : 17;

    primitive.allElements.forEach((subEl) => {
      const subRole = (subEl.customData?.subRole as string | undefined) || "rect";
      const dsaKey = `array_cell:${array.id}:${cell.elementId}:${subRole}`;

      let adjustedEl: ExcalidrawElement = subEl;
      if (subRole === "value" && subEl.type === "text") {
        adjustedEl = createCenteredText(
          {
            text: cellValueStr,
            fontSize: valueFontSize,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: mapped.textColor ?? PALETTE.slate800,
            groupIds: [cellGroupId],
            customData: subEl.customData,
          },
          cellX + CELL_WIDTH / 2,
          cellY + CELL_HEIGHT / 2,
        );
      } else if (subRole === "index" && subEl.type === "text") {
        adjustedEl = createCenteredText(
          {
            text: "["+idx+"]",
            fontSize: 12,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: PALETTE.slate500,
            groupIds: [cellGroupId],
            customData: subEl.customData,
          },
          cellX + CELL_WIDTH / 2,
          cellY + CELL_HEIGHT + 14,
        );
      } else {
        adjustedEl = newElementWith(subEl, {
          roundness: { type: 3 },
          backgroundColor: mapped.backgroundColor ?? PALETTE.white,
          fillStyle: "solid",
          groupIds: [cellGroupId],
        });
      }

      const stamped = stampDsaElement(adjustedEl, {
        dsaKey,
        dsaKind: "array_cell",
        dsaStructureId: array.id,
        dsaElementId: cell.elementId,
        dsaIndex: idx,
        dsaSubRole: subRole,
        dsaValue: cell.value,
        ...(subRole === "rect"
          ? {
              dsaAnchorOffsetX: idx * (CELL_WIDTH + CELL_GAP),
              dsaAnchorOffsetY: 0,
            }
          : {}),
      });
      elements.push(stamped);
      if (subRole === "rect") {
        rectByKey.set(`el:${cell.elementId}`, stamped);
      }
    });
  });

  return elements;
}

function renderLinkedListStructure(
  list: LinkedListStructure,
  originX: number,
  originY: number,
  state: DsaNotebookState,
  cellGeomByElementId: Map<string, CellGeometry>,
  rectByKey: Map<string, ExcalidrawElement>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const groupId = `dsa_ll_group_${list.id}`;
  const kindLabel = list.doubly ? "Doubly linked list" : "Linked list";
  const titleText = `${list.label || list.id}  (${kindLabel}, ${list.nodes.length})`;
  const titleEl = newTextElement({
    text: titleText,
    x: originX,
    y: originY - 102,
    fontSize: 17,
    fontFamily: FONT_FAMILY.SANS,
    textAlign: "left",
    verticalAlign: "top",
    autoResize: true,
    strokeColor: PALETTE.slate800,
    groupIds: [groupId],
  });
  elements.push(
    stampDsaElement(titleEl, {
      dsaKey: `ll_title:${list.id}`,
      dsaKind: "linked_list_title",
      dsaStructureId: list.id,
      dsaSubRole: "title",
    }),
  );
  occupiedBoxes.push({
    x: titleEl.x,
    y: titleEl.y,
    width: Math.max(titleEl.width, titleText.length * 8.5),
    height: Math.max(titleEl.height, 22),
  });

  // HEAD pill left of node 0
  const headW = 54;
  const headH = 26;
  const headX = originX;
  const headY = originY + 15;
  const headGroup = `${groupId}_head`;
  const headRect = newElement({
    type: "rectangle",
    x: headX,
    y: headY,
    width: headW,
    height: headH,
    strokeColor: PALETTE.indigo500,
    backgroundColor: PALETTE.indigo50,
    fillStyle: "solid",
    strokeWidth: 1.5,
    roughness: 0,
    roundness: { type: 3 },
    groupIds: [headGroup, groupId],
  });
  const headText = createCenteredText(
    {
      text: "HEAD",
      fontSize: 11,
      fontFamily: FONT_FAMILY.MONO,
      strokeColor: PALETTE.indigo600,
      groupIds: [headGroup, groupId],
    },
    headX + headW / 2,
    headY + headH / 2,
  );
  elements.push(
    stampDsaElement(headRect, {
      dsaKey: `ll_head:${list.id}:rect`,
      dsaKind: "linked_list_node",
      dsaStructureId: list.id,
      dsaSubRole: "head_rect",
    }),
    stampDsaElement(headText, {
      dsaKey: `ll_head:${list.id}:label`,
      dsaKind: "linked_list_node",
      dsaStructureId: list.id,
      dsaSubRole: "head_label",
    }),
  );

  const nodeW = list.doubly ? 110 : 88;
  const nodeH = 56;
  const nodeGap = 44;
  const startNodeX = originX + headW + 30;

  if (list.nodes.length === 0) {
    const nullW = 56;
    const nullH = 34;
    const nullX = startNodeX;
    const nullY = originY + 11;
    const arrow = newArrowElement({
      type: "arrow",
      x: headX + headW + 2,
      y: headY + headH / 2,
      width: 1,
      height: 1,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(nullX - (headX + headW + 4), 0),
      ],
      startArrowhead: null,
      endArrowhead: "arrow",
      strokeColor: PALETTE.indigo500,
      strokeWidth: 1.5,
      roughness: 0,
      groupIds: [groupId],
    });
    const nullRect = newElement({
      type: "rectangle",
      x: nullX,
      y: nullY,
      width: nullW,
      height: nullH,
      strokeColor: PALETTE.slate400,
      backgroundColor: PALETTE.slate50,
      fillStyle: "solid",
      strokeWidth: 1.2,
      strokeStyle: "dashed",
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const nullText = createCenteredText(
      {
        text: "null",
        fontSize: 12,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate500,
        groupIds: [groupId],
      },
      nullX + nullW / 2,
      nullY + nullH / 2,
    );
    elements.push(
      stampDsaElement(arrow, {
        dsaKey: `ll_empty_arrow:${list.id}`,
        dsaKind: "linked_list_node",
        dsaStructureId: list.id,
        dsaSubRole: "arrow",
      }),
      stampDsaElement(nullRect, {
        dsaKey: `ll_empty_null:${list.id}`,
        dsaKind: "linked_list_node",
        dsaStructureId: list.id,
        dsaSubRole: "null_rect",
        dsaIsAnchor: true,
        dsaAnchorOffsetX: nullX - originX,
        dsaAnchorOffsetY: nullY - originY,
      }),
      stampDsaElement(nullText, {
        dsaKey: `ll_empty_null_lbl:${list.id}`,
        dsaKind: "linked_list_node",
        dsaStructureId: list.id,
        dsaSubRole: "null_label",
      }),
    );
    occupiedBoxes.push({ x: originX, y: originY, width: headW + 120, height: nodeH });
    return elements;
  }

  // HEAD -> node 0 arrow
  const headArrow = newArrowElement({
    type: "arrow",
    x: headX + headW + 2,
    y: originY + nodeH / 2,
    width: 1,
    height: 1,
    points: [
      pointFrom<LocalPoint>(0, 0),
      pointFrom<LocalPoint>(startNodeX - (headX + headW + 6), 0),
    ],
    startArrowhead: null,
    endArrowhead: "arrow",
    strokeColor: PALETTE.indigo500,
    strokeWidth: 1.5,
    roughness: 0,
    groupIds: [groupId],
  });
  elements.push(
    stampDsaElement(headArrow, {
      dsaKey: `ll_head_arrow:${list.id}`,
      dsaKind: "linked_list_node",
      dsaStructureId: list.id,
      dsaSubRole: "head_arrow",
    }),
  );

  const lost=new Set(lostNodes(state,list));
  list.nodes.forEach((node, idx) => {
    const nx = startNodeX + idx * (nodeW + nodeGap);
    const ny = originY;
    const hl = state.highlights[node.nodeId];
    const mapped = mapHighlightToPrimitiveAndColors(lost.has(node.nodeId)?"warning":hl?.style);
    const stroke = mapped.strokeColor ?? PALETTE.slate700;
    const fill = mapped.backgroundColor ?? PALETTE.white;
    const textColor = mapped.textColor ?? PALETTE.slate800;
    const nodeGroup = `${list.id}_${node.nodeId}-group`;

    const rect = newElement({
      type: "rectangle",
      x: nx,
      y: ny,
      width: nodeW,
      height: nodeH,
      strokeColor: stroke,
      backgroundColor: fill,
      fillStyle: "solid",
      strokeWidth: hl ? 2.5 : 1.5,
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [nodeGroup],
    });

    const valStr = node.value === null ? "null" : String(node.value);
    const valCenterX = list.doubly ? nx + nodeW * 0.5 : nx + nodeW * 0.36;
    const valueEl = createCenteredText(
      {
        text: valStr,
        fontSize: valStr.length >= 5 ? 12 : valStr.length >= 4 ? 14 : 16,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: textColor,
        groupIds: [nodeGroup],
      },
      valCenterX,
      ny + nodeH / 2,
    );

    const stampedRect = stampDsaElement(rect, {
      dsaKey: `ll_node:${list.id}:${node.nodeId}:rect`,
      dsaKind: "linked_list_node",
      dsaStructureId: list.id,
      dsaElementId: node.nodeId,
      dsaIndex: idx,
      dsaSubRole: "rect",
      dsaValue: node.value,
      dsaIsAnchor: true,
      dsaAnchorOffsetX: nx - originX,
      dsaAnchorOffsetY: ny - originY,
    });
    elements.push(stampedRect);
    rectByKey.set(`el:${node.nodeId}`, stampedRect);
    cellGeomByElementId.set(node.nodeId, { x: nx, y: ny, width: nodeW, height: nodeH });
    occupiedBoxes.push({ x: nx, y: ny, width: nodeW, height: nodeH + 22 });

    // Dividers for prev/next compartments
    if (list.doubly) {
      const leftDivX = nx + nodeW * 0.22;
      const rightDivX = nx + nodeW * 0.78;
      [leftDivX, rightDivX].forEach((dx, dIdx) => {
        const div = newElement({
          type: "rectangle",
          x: dx,
          y: ny,
          width: 1.5,
          height: nodeH,
          strokeColor: stroke,
          backgroundColor: stroke,
          fillStyle: "solid",
          strokeWidth: 0,
          roughness: 0,
          groupIds: [nodeGroup],
        });
        elements.push(
          stampDsaElement(div, {
            dsaKey: `ll_node:${list.id}:${node.nodeId}:div_${dIdx}`,
            dsaKind: "linked_list_node",
            dsaStructureId: list.id,
            dsaElementId: node.nodeId,
            dsaIndex: idx,
            dsaSubRole: "divider",
          }),
        );
      });
      const prevDot = createCenteredText(
        {
          text: "•",
          fontSize: 13,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: PALETTE.slate500,
          groupIds: [nodeGroup],
        },
        nx + nodeW * 0.11,
        ny + nodeH / 2,
      );
      const nextDot = createCenteredText(
        {
          text: "•",
          fontSize: 13,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: PALETTE.slate500,
          groupIds: [nodeGroup],
        },
        nx + nodeW * 0.89,
        ny + nodeH / 2,
      );
      elements.push(
        stampDsaElement(prevDot, {
          dsaKey: `ll_node:${list.id}:${node.nodeId}:prev_dot`,
          dsaKind: "linked_list_node",
          dsaStructureId: list.id,
          dsaElementId: node.nodeId,
          dsaIndex: idx,
          dsaSubRole: "dot",
        }),
        stampDsaElement(nextDot, {
          dsaKey: `ll_node:${list.id}:${node.nodeId}:next_dot`,
          dsaKind: "linked_list_node",
          dsaStructureId: list.id,
          dsaElementId: node.nodeId,
          dsaIndex: idx,
          dsaSubRole: "dot",
        }),
      );
    } else {
      const divX = nx + nodeW * 0.72;
      const div = newElement({
        type: "rectangle",
        x: divX,
        y: ny,
        width: 1.5,
        height: nodeH,
        strokeColor: stroke,
        backgroundColor: stroke,
        fillStyle: "solid",
        strokeWidth: 0,
        roughness: 0,
        groupIds: [nodeGroup],
      });
      const nextDot = createCenteredText(
        {
          text: "•",
          fontSize: 13,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: PALETTE.slate500,
          groupIds: [nodeGroup],
        },
        nx + nodeW * 0.86,
        ny + nodeH / 2,
      );
      elements.push(
        stampDsaElement(div, {
          dsaKey: `ll_node:${list.id}:${node.nodeId}:div`,
          dsaKind: "linked_list_node",
          dsaStructureId: list.id,
          dsaElementId: node.nodeId,
          dsaIndex: idx,
          dsaSubRole: "divider",
        }),
        stampDsaElement(nextDot, {
          dsaKey: `ll_node:${list.id}:${node.nodeId}:dot`,
          dsaKind: "linked_list_node",
          dsaStructureId: list.id,
          dsaElementId: node.nodeId,
          dsaIndex: idx,
          dsaSubRole: "dot",
        }),
      );
    }

    elements.push(
      stampDsaElement(valueEl, {
        dsaKey: `ll_node:${list.id}:${node.nodeId}:value`,
        dsaKind: "linked_list_node",
        dsaStructureId: list.id,
        dsaElementId: node.nodeId,
        dsaIndex: idx,
        dsaSubRole: "value",
        dsaValue: node.value,
      }),
    );

    const idxLabel = createCenteredText(
      {
        text: String(idx),
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate500,
        groupIds: [nodeGroup],
      },
      nx + nodeW / 2,
      ny + nodeH + 14,
    );
    elements.push(
      stampDsaElement(idxLabel, {
        dsaKey: `ll_node:${list.id}:${node.nodeId}:index`,
        dsaKind: "linked_list_node",
        dsaStructureId: list.id,
        dsaElementId: node.nodeId,
        dsaIndex: idx,
        dsaSubRole: "index",
      }),
    );

    // Next arrow
    const nextStartX = nx + nodeW + 2;
    const target=node.nextId===null?list.nodes.length:list.nodes.findIndex(n=>n.nodeId===node.nextId);
    const nextEndX = startNodeX+target*(nodeW+nodeGap)-4;
    const bypass=target!==idx+1;
    const lane=-108-(idx%3)*5;
    const nextY = list.doubly ? ny + nodeH * 0.34 : ny + nodeH / 2;
    const nextArrow = newArrowElement({
      type: "arrow",
      x: nextStartX,
      y: nextY,
      width: 1,
      height: 1,
      points: [
        pointFrom<LocalPoint>(0, 0),
        ...(bypass?[pointFrom<LocalPoint>(14,0),pointFrom<LocalPoint>(14,lane),
          pointFrom<LocalPoint>(nextEndX-nextStartX-12,lane),pointFrom<LocalPoint>(nextEndX-nextStartX-12,0)]:[]),
        pointFrom<LocalPoint>(nextEndX - nextStartX, 0),
      ],
      startArrowhead: null,
      endArrowhead: "arrow",
      strokeColor: PALETTE.slate600,
      strokeWidth: 1.5,
      roughness: 0,
      groupIds: [groupId],
    });
    elements.push(
      stampDsaElement(nextArrow, {
        dsaKey: `ll_edge:${list.id}:${node.nodeId}:next`,
        dsaKind: "linked_list_node",
        dsaStructureId: list.id,
        dsaElementId: node.nodeId,
        dsaSubRole: "next_arrow",
      }),
    );

    // Doubly prev return arrow
    if (list.doubly && idx < list.nodes.length - 1) {
      const prevStartX = nx + nodeW + nodeGap - 2;
      const prevEndX = nx + nodeW + 4;
      const prevY = ny + nodeH * 0.68;
      const prevArrow = newArrowElement({
        type: "arrow",
        x: prevStartX,
        y: prevY,
        width: 1,
        height: 1,
        points: [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(prevEndX - prevStartX, 0),
        ],
        startArrowhead: null,
        endArrowhead: "arrow",
        strokeColor: PALETTE.indigo500,
        strokeWidth: 1.4,
        roughness: 0,
        groupIds: [groupId],
      });
      elements.push(
        stampDsaElement(prevArrow, {
          dsaKey: `ll_edge:${list.id}:${node.nodeId}:prev`,
          dsaKind: "linked_list_node",
          dsaStructureId: list.id,
          dsaElementId: node.nodeId,
          dsaSubRole: "prev_arrow",
        }),
      );
    }
  });

  // Trailing null box
  const nullX = startNodeX + list.nodes.length * (nodeW + nodeGap);
  const nullW = 54;
  const nullH = 34;
  const nullY = originY + (nodeH - nullH) / 2;
  const nullRect = newElement({
    type: "rectangle",
    x: nullX,
    y: nullY,
    width: nullW,
    height: nullH,
    strokeColor: PALETTE.slate400,
    backgroundColor: PALETTE.slate50,
    fillStyle: "solid",
    strokeWidth: 1.2,
    strokeStyle: "dashed",
    roughness: 0,
    roundness: { type: 3 },
    groupIds: [groupId],
  });
  const nullText = createCenteredText(
    {
      text: "null",
      fontSize: 12,
      fontFamily: FONT_FAMILY.MONO,
      strokeColor: PALETTE.slate500,
      groupIds: [groupId],
    },
    nullX + nullW / 2,
    nullY + nullH / 2,
  );
  elements.push(
    stampDsaElement(nullRect, {
      dsaKey: `ll_tail_null:${list.id}:rect`,
      dsaKind: "linked_list_node",
      dsaStructureId: list.id,
      dsaSubRole: "null_rect",
    }),
    stampDsaElement(nullText, {
      dsaKey: `ll_tail_null:${list.id}:label`,
      dsaKind: "linked_list_node",
      dsaStructureId: list.id,
      dsaSubRole: "null_label",
    }),
  );

  return elements;
}

function renderStackStructure(
  stack: StackStructure,
  originX: number,
  originY: number,
  state: DsaNotebookState,
  cellGeomByElementId: Map<string, CellGeometry>,
  rectByKey: Map<string, ExcalidrawElement>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const groupId = `dsa_stack_group_${stack.id}`;
  const slotW = 136;
  const slotH = 44;
  const slotGap = 6;
  const visibleSlots = Math.max(stack.items.length, stack.capacity ?? 0, 3);
  const framePadX = 12;
  const framePadBottom = 10;
  const frameW = slotW + framePadX * 2;
  const frameH = visibleSlots * slotH + (visibleSlots - 1) * slotGap + framePadBottom + 16;

  const titleText =
    stack.capacity !== undefined
      ? `${stack.label || stack.id}  (Stack ${stack.items.length}/${stack.capacity})`
      : `${stack.label || stack.id}  (Stack, ${stack.items.length})`;
  const titleEl = newTextElement({
    text: titleText,
    x: originX,
    y: originY - 40,
    fontSize: 17,
    fontFamily: FONT_FAMILY.SANS,
    textAlign: "left",
    verticalAlign: "top",
    autoResize: true,
    strokeColor: PALETTE.slate800,
    groupIds: [groupId],
  });
  elements.push(
    stampDsaElement(titleEl, {
      dsaKey: `stack_title:${stack.id}`,
      dsaKind: "stack_title",
      dsaStructureId: stack.id,
      dsaSubRole: "title",
    }),
  );

  // Open-top U-shaped container frame
  const uLine = newArrowElement({
    type: "arrow",
    x: originX,
    y: originY,
    width: 1,
    height: 1,
    points: [
      pointFrom<LocalPoint>(0, 0),
      pointFrom<LocalPoint>(0, frameH),
      pointFrom<LocalPoint>(frameW, frameH),
      pointFrom<LocalPoint>(frameW, 0),
    ],
    startArrowhead: null,
    endArrowhead: null,
    strokeColor: PALETTE.slate500,
    strokeWidth: 2,
    roughness: 0,
    groupIds: [groupId],
  });
  elements.push(
    stampDsaElement(uLine, {
      dsaKey: `stack_frame:${stack.id}`,
      dsaKind: "stack_frame",
      dsaStructureId: stack.id,
      dsaSubRole: "frame",
      dsaIsAnchor: true,
      dsaAnchorOffsetX: 0,
      dsaAnchorOffsetY: 0,
    }),
  );
  occupiedBoxes.push({ x: originX, y: originY, width: frameW, height: frameH });

  if (stack.items.length === 0) {
    const emptyText = createCenteredText(
      {
        text: "(empty)",
        fontSize: 12.5,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate400,
        groupIds: [groupId],
      },
      originX + frameW / 2,
      originY + frameH - 32,
    );
    elements.push(
      stampDsaElement(emptyText, {
        dsaKey: `stack_empty:${stack.id}`,
        dsaKind: "stack_frame",
        dsaStructureId: stack.id,
        dsaSubRole: "empty_label",
      }),
    );
    return elements;
  }

  stack.items.forEach((item, idx) => {
    const sx = originX + framePadX;
    const sy =
      originY + frameH - framePadBottom - (idx + 1) * slotH - idx * slotGap;
    const hl = state.highlights[item.elementId];
    const mapped = mapHighlightToPrimitiveAndColors(hl?.style);
    const isTop = idx === stack.items.length - 1;
    const itemGroup = `${stack.id}_${item.elementId}-group`;

    const rect = newElement({
      type: "rectangle",
      x: sx,
      y: sy,
      width: slotW,
      height: slotH,
      strokeColor: mapped.strokeColor ?? (isTop ? PALETTE.indigo500 : PALETTE.slate400),
      backgroundColor: mapped.backgroundColor ?? (isTop ? PALETTE.indigo50 : PALETTE.white),
      fillStyle: "solid",
      strokeWidth: hl || isTop ? 2 : 1.5,
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [itemGroup, groupId],
    });
    const valStr = item.value === null ? "null" : String(item.value);
    const valEl = createCenteredText(
      {
        text: valStr,
        fontSize: 15,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: mapped.textColor ?? PALETTE.slate800,
        groupIds: [itemGroup, groupId],
      },
      sx + (item.arrayIndex===undefined?slotW / 2:38),
      sy + slotH / 2,
    );
    const idxEl = createCenteredText(
      {
        text: String(idx),
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate400,
        groupIds: [itemGroup, groupId],
      },
      originX - 16,
      sy + slotH / 2,
    );

    const stampedRect = stampDsaElement(rect, {
      dsaKey: `stack_item:${stack.id}:${item.elementId}:rect`,
      dsaKind: "stack_item",
      dsaStructureId: stack.id,
      dsaElementId: item.elementId,
      dsaIndex: idx,
      dsaSubRole: "rect",
      dsaValue: item.value,
    });
    elements.push(
      stampedRect,
      stampDsaElement(valEl, {
        dsaKey: `stack_item:${stack.id}:${item.elementId}:value`,
        dsaKind: "stack_item",
        dsaStructureId: stack.id,
        dsaElementId: item.elementId,
        dsaIndex: idx,
        dsaSubRole: "value",
        dsaValue: item.value,
      }),
      stampDsaElement(idxEl, {
        dsaKey: `stack_item:${stack.id}:${item.elementId}:index`,
        dsaKind: "stack_item",
        dsaStructureId: stack.id,
        dsaElementId: item.elementId,
        dsaIndex: idx,
        dsaSubRole: "index",
      }),
    );
    rectByKey.set(`el:${item.elementId}`, stampedRect);
    cellGeomByElementId.set(item.elementId, { x: sx, y: sy, width: slotW, height: slotH });

    if (isTop) {
      const topBadgeX = originX + frameW + 34;
      const topBadgeY = sy + (slotH - 24) / 2;
      const topArrow = newArrowElement({
        type: "arrow",
        x: topBadgeX - 2,
        y: sy + slotH / 2,
        width: 1,
        height: 1,
        points: [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(sx + slotW + 4 - (topBadgeX - 2), 0),
        ],
        startArrowhead: null,
        endArrowhead: "arrow",
        strokeColor: PALETTE.indigo600,
        strokeWidth: 1.5,
        roughness: 0,
        groupIds: [groupId],
      });
      const topRect = newElement({
        type: "rectangle",
        x: topBadgeX,
        y: topBadgeY,
        width: 48,
        height: 24,
        strokeColor: PALETTE.indigo500,
        backgroundColor: PALETTE.indigo50,
        fillStyle: "solid",
        strokeWidth: 1.5,
        roughness: 0,
        roundness: { type: 3 },
        groupIds: [groupId],
      });
      const topText = createCenteredText(
        {
          text: "TOP",
          fontSize: 11,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: PALETTE.indigo600,
          groupIds: [groupId],
        },
        topBadgeX + 24,
        topBadgeY + 12,
      );
      elements.push(
        stampDsaElement(topArrow, {
          dsaKey: `stack_top:${stack.id}:arrow`,
          dsaKind: "stack_frame",
          dsaStructureId: stack.id,
          dsaSubRole: "top_arrow",
        }),
        stampDsaElement(topRect, {
          dsaKey: `stack_top:${stack.id}:rect`,
          dsaKind: "stack_frame",
          dsaStructureId: stack.id,
          dsaSubRole: "top_rect",
        }),
        stampDsaElement(topText, {
          dsaKey: `stack_top:${stack.id}:label`,
          dsaKind: "stack_frame",
          dsaStructureId: stack.id,
          dsaSubRole: "top_label",
        }),
      );
    }
  });

  return elements;
}

function renderQueueStructure(
  queue: QueueStructure,
  originX: number,
  originY: number,
  state: DsaNotebookState,
  cellGeomByElementId: Map<string, CellGeometry>,
  rectByKey: Map<string, ExcalidrawElement>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const groupId = `dsa_queue_group_${queue.id}`;
  const slotCount = Math.max(queue.items.length, 3);
  const railPad = 14;
  const railW = slotCount * CELL_WIDTH + Math.max(0, slotCount - 1) * CELL_GAP + railPad * 2;
  const railH = CELL_HEIGHT + 20;

  const titleText =
    queue.capacity !== undefined
      ? `${queue.label || queue.id}  (Queue ${queue.items.length}/${queue.capacity})`
      : `${queue.label || queue.id}  (Queue, ${queue.items.length})`;
  const titleEl = newTextElement({
    text: titleText,
    x: originX,
    y: originY - 96,
    fontSize: 17,
    fontFamily: FONT_FAMILY.SANS,
    textAlign: "left",
    verticalAlign: "top",
    autoResize: true,
    strokeColor: PALETTE.slate800,
    groupIds: [groupId],
  });
  elements.push(
    stampDsaElement(titleEl, {
      dsaKey: `queue_title:${queue.id}`,
      dsaKind: "queue_title",
      dsaStructureId: queue.id,
      dsaSubRole: "title",
    }),
  );

  // Open-ended horizontal rails
  const topRail = newArrowElement({
    type: "arrow",
    x: originX,
    y: originY - 10,
    width: 1,
    height: 1,
    points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(railW, 0)],
    startArrowhead: null,
    endArrowhead: null,
    strokeColor: PALETTE.slate500,
    strokeWidth: 2,
    roughness: 0,
    groupIds: [groupId],
  });
  const bottomRail = newArrowElement({
    type: "arrow",
    x: originX,
    y: originY + railH - 10,
    width: 1,
    height: 1,
    points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(railW, 0)],
    startArrowhead: null,
    endArrowhead: null,
    strokeColor: PALETTE.slate500,
    strokeWidth: 2,
    roughness: 0,
    groupIds: [groupId],
  });
  const deqHint = createCenteredText(
    {
      text: "← dequeue",
      fontSize: 11,
      fontFamily: FONT_FAMILY.MONO,
      strokeColor: PALETTE.slate500,
      groupIds: [groupId],
    },
    originX - 44,
    originY + CELL_HEIGHT / 2,
  );
  const enqHint = createCenteredText(
    {
      text: "enqueue ←",
      fontSize: 11,
      fontFamily: FONT_FAMILY.MONO,
      strokeColor: PALETTE.slate500,
      groupIds: [groupId],
    },
    originX + railW + 44,
    originY + CELL_HEIGHT / 2,
  );

  elements.push(
    stampDsaElement(topRail, {
      dsaKey: `queue_rail_top:${queue.id}`,
      dsaKind: "queue_frame",
      dsaStructureId: queue.id,
      dsaSubRole: "top_rail",
      dsaIsAnchor: true,
      dsaAnchorOffsetX: 0,
      dsaAnchorOffsetY: -10,
    }),
    stampDsaElement(bottomRail, {
      dsaKey: `queue_rail_bottom:${queue.id}`,
      dsaKind: "queue_frame",
      dsaStructureId: queue.id,
      dsaSubRole: "bottom_rail",
    }),
    stampDsaElement(deqHint, {
      dsaKey: `queue_deq_hint:${queue.id}`,
      dsaKind: "queue_frame",
      dsaStructureId: queue.id,
      dsaSubRole: "hint",
    }),
    stampDsaElement(enqHint, {
      dsaKey: `queue_enq_hint:${queue.id}`,
      dsaKind: "queue_frame",
      dsaStructureId: queue.id,
      dsaSubRole: "hint",
    }),
  );
  occupiedBoxes.push({ x: originX, y: originY - 10, width: railW, height: railH + 36 });

  if (queue.items.length === 0) {
    const emptyText = createCenteredText(
      {
        text: "(empty)",
        fontSize: 12.5,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate400,
        groupIds: [groupId],
      },
      originX + railW / 2,
      originY + CELL_HEIGHT / 2,
    );
    elements.push(
      stampDsaElement(emptyText, {
        dsaKey: `queue_empty:${queue.id}`,
        dsaKind: "queue_frame",
        dsaStructureId: queue.id,
        dsaSubRole: "empty_label",
      }),
    );
    return elements;
  }

  queue.items.forEach((item, idx) => {
    const qx = originX + railPad + idx * (CELL_WIDTH + CELL_GAP);
    const qy = originY;
    const hl = state.highlights[item.elementId];
    const mapped = mapHighlightToPrimitiveAndColors(hl?.style);
    const isFront = idx === 0;
    const isRear = idx === queue.items.length - 1;
    const itemGroup = `${queue.id}_${item.elementId}-group`;

    const rect = newElement({
      type: "rectangle",
      x: qx,
      y: qy,
      width: CELL_WIDTH,
      height: CELL_HEIGHT,
      strokeColor:
        mapped.strokeColor ??
        (isFront ? PALETTE.emerald500 : isRear ? PALETTE.indigo500 : PALETTE.slate400),
      backgroundColor:
        mapped.backgroundColor ??
        (isFront ? PALETTE.emerald50 : isRear ? PALETTE.indigo50 : PALETTE.white),
      fillStyle: "solid",
      strokeWidth: hl || isFront || isRear ? 2 : 1.5,
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [itemGroup, groupId],
    });
    const valStr = item.value === null ? "null" : String(item.value);
    const valEl = createCenteredText(
      {
        text: valStr,
        fontSize: valStr.length >= 5 ? 12 : valStr.length >= 4 ? 14 : 16,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: mapped.textColor ?? PALETTE.slate800,
        groupIds: [itemGroup, groupId],
      },
      qx + CELL_WIDTH / 2,
      qy + (item.arrayIndex===undefined?CELL_HEIGHT / 2:20),
    );

    const stampedRect = stampDsaElement(rect, {
      dsaKey: `queue_item:${queue.id}:${item.elementId}:rect`,
      dsaKind: "queue_item",
      dsaStructureId: queue.id,
      dsaElementId: item.elementId,
      dsaIndex: idx,
      dsaSubRole: "rect",
      dsaValue: item.value,
    });
    elements.push(
      stampedRect,
      stampDsaElement(valEl, {
        dsaKey: `queue_item:${queue.id}:${item.elementId}:value`,
        dsaKind: "queue_item",
        dsaStructureId: queue.id,
        dsaElementId: item.elementId,
        dsaIndex: idx,
        dsaSubRole: "value",
        dsaValue: item.value,
      }),
    );
    rectByKey.set(`el:${item.elementId}`, stampedRect);
    cellGeomByElementId.set(item.elementId, {
      x: qx,
      y: qy,
      width: CELL_WIDTH,
      height: CELL_HEIGHT,
    });

    if (isFront || isRear) {
      const badgeText = isFront && isRear ? "FRONT / REAR" : isFront ? "FRONT" : "REAR";
      const badgeColor = isFront ? PALETTE.emerald600 : PALETTE.indigo600;
      const badgeFill = isFront ? PALETTE.emerald50 : PALETTE.indigo50;
      const badgeW = isFront && isRear ? 98 : 54;
      const badgeH = 22;
      const bx = qx + CELL_WIDTH / 2 - badgeW / 2;
      const by = originY + railH + 2;
      const badgeRect = newElement({
        type: "rectangle",
        x: bx,
        y: by,
        width: badgeW,
        height: badgeH,
        strokeColor: badgeColor,
        backgroundColor: badgeFill,
        fillStyle: "solid",
        strokeWidth: 1.3,
        roughness: 0,
        roundness: { type: 3 },
        groupIds: [groupId],
      });
      const badgeLabel = createCenteredText(
        {
          text: badgeText,
          fontSize: 10.5,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: badgeColor,
          groupIds: [groupId],
        },
        bx + badgeW / 2,
        by + badgeH / 2,
      );
      elements.push(
        stampDsaElement(badgeRect, {
          dsaKey: `queue_badge:${queue.id}:${isFront && isRear ? "both" : isFront ? "front" : "rear"}:rect`,
          dsaKind: "queue_frame",
          dsaStructureId: queue.id,
          dsaSubRole: "badge_rect",
        }),
        stampDsaElement(badgeLabel, {
          dsaKey: `queue_badge:${queue.id}:${isFront && isRear ? "both" : isFront ? "front" : "rear"}:label`,
          dsaKind: "queue_frame",
          dsaStructureId: queue.id,
          dsaSubRole: "badge_label",
        }),
      );
    }
  });

  return elements;
}

function renderTreeStructure(
  tree: TreeStructure,
  originX: number,
  originY: number,
  state: DsaNotebookState,
  cellGeomByElementId: Map<string, CellGeometry>,
  rectByKey: Map<string, ExcalidrawElement>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const groupId = `dsa_tree_group_${tree.id}`;
  const nodeCount = Object.keys(tree.nodes).length;
  const info=treeInfo(tree);
  const kindLabel = tree.variant === "bst" ? "BST" : "Binary tree";
  const titleText = `${tree.label || tree.id}  (${kindLabel}, ${nodeCount})`;

  const titleEl = newTextElement({
    text: titleText,
    x: originX,
    y: originY - 56,
    fontSize: 17,
    fontFamily: FONT_FAMILY.SANS,
    textAlign: "left",
    verticalAlign: "top",
    autoResize: true,
    strokeColor: PALETTE.slate800,
    groupIds: [groupId],
  });
  elements.push(
    stampDsaElement(titleEl, {
      dsaKey: `tree_title:${tree.id}`,
      dsaKind: "tree_title",
      dsaStructureId: tree.id,
      dsaSubRole: "title",
    }),
  );

  const diameter = 56;
  const radius = diameter / 2;
  if (!tree.rootId || !tree.nodes[tree.rootId]) {
    const emptyCircle = newElement({
      type: "ellipse",
      x: originX,
      y: originY,
      width: 96,
      height: 56,
      strokeColor: PALETTE.slate400,
      backgroundColor: PALETTE.slate50,
      fillStyle: "solid",
      strokeWidth: 1.5,
      strokeStyle: "dashed",
      roughness: 0,
      groupIds: [groupId],
    });
    const emptyText = createCenteredText(
      {
        text: "(empty tree)",
        fontSize: 11.5,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate400,
        groupIds: [groupId],
      },
      originX + 48,
      originY + 28,
    );
    elements.push(
      stampDsaElement(emptyCircle, {
        dsaKey: `tree_empty:${tree.id}`,
        dsaKind: "tree_node",
        dsaStructureId: tree.id,
        dsaSubRole: "empty_placeholder",
        dsaIsAnchor: true,
        dsaAnchorOffsetX: 0,
        dsaAnchorOffsetY: 0,
      }),
      stampDsaElement(emptyText, {
        dsaKey: `tree_empty_lbl:${tree.id}`,
        dsaKind: "tree_node",
        dsaStructureId: tree.id,
        dsaSubRole: "empty_label",
      }),
    );
    occupiedBoxes.push({ x: originX, y: originY, width: 96, height: 56 });
    return elements;
  }

  // Inorder-column tidy layout: guarantees zero overlap & preserves BST left/right ordering
  const horizontalStep = 84;
  const verticalStep = 96;
  const coords = new Map<string, { x: number; y: number }>();
  let col = 0;

  const assignInorder = (nodeId: string | null, depth: number) => {
    if (!nodeId || !tree.nodes[nodeId]) return;
    const node = tree.nodes[nodeId];
    assignInorder(node.leftId, depth + 1);
    coords.set(nodeId, { x: col * horizontalStep, y: depth * verticalStep });
    col += 1;
    assignInorder(node.rightId, depth + 1);
  };
  assignInorder(tree.rootId, 0);

  let minX = Infinity;
  let maxX = -Infinity;
  let maxY = 0;
  for (const pos of coords.values()) {
    minX = Math.min(minX, pos.x);
    maxX = Math.max(maxX, pos.x);
    maxY = Math.max(maxY, pos.y);
  }
  const shiftX = originX - minX;

  // Draw edges first so nodes sit cleanly on top
  for (const [nodeId, node] of Object.entries(tree.nodes)) {
    const pPos = coords.get(nodeId);
    if (!pPos) continue;
    const px = pPos.x + shiftX + radius;
    const py = pPos.y + originY + radius;

    for (const childId of [node.leftId, node.rightId]) {
      if (!childId || !tree.nodes[childId]) continue;
      const cPos = coords.get(childId);
      if (!cPos) continue;
      const cx = cPos.x + shiftX + radius;
      const cy = cPos.y + originY + radius;
      const dx = cx - px;
      const dy = cy - py;
      const dist = Math.hypot(dx, dy) || 1;
      const sx = px + (dx / dist) * (radius + 2);
      const sy = py + (dy / dist) * (radius + 2);
      const ex = cx - (dx / dist) * (radius + 3);
      const ey = cy - (dy / dist) * (radius + 3);

      const arrow = newArrowElement({
        type: "arrow",
        x: sx,
        y: sy,
        width: 1,
        height: 1,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(ex - sx, ey - sy)],
        startArrowhead: null,
        endArrowhead: "arrow",
        strokeColor: PALETTE.slate500,
        strokeWidth: 1.5,
        roughness: 0,
        groupIds: [groupId],
      });
      elements.push(
        stampDsaElement(arrow, {
          dsaKey: `tree_edge:${tree.id}:${nodeId}:${childId}`,
          dsaKind: "tree_node",
          dsaStructureId: tree.id,
          dsaSubRole: "edge",
        }),
      );
    }
  }

  // Draw nodes
  for (const [nodeId, node] of Object.entries(tree.nodes)) {
    const pos = coords.get(nodeId);
    if (!pos) continue;
    const nx = pos.x + shiftX;
    const ny = pos.y + originY;
    const hl = state.highlights[nodeId];
    const mapped = mapHighlightToPrimitiveAndColors(info.invalid.has(nodeId)?"warning":info.subtree.has(nodeId)?"found":hl?.style);
    const isRoot = nodeId === tree.rootId;
    const nodeGroup = `${tree.id}_${nodeId}-group`;

    const circle = newElement({
      type: "ellipse",
      x: nx,
      y: ny,
      width: diameter,
      height: diameter,
      strokeColor: mapped.strokeColor ?? (isRoot ? PALETTE.indigo600 : PALETTE.slate700),
      backgroundColor: mapped.backgroundColor ?? (isRoot ? PALETTE.indigo50 : PALETTE.white),
      fillStyle: "solid",
      strokeWidth: hl || isRoot ? 2.2 : 1.6,
      roughness: 0,
      groupIds: [nodeGroup],
    });
    const valStr = node.value === null ? "null" : String(node.value);
    const valEl = createCenteredText(
      {
        text: valStr,
        fontSize: valStr.length >= 4 ? 12 : 15,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: mapped.textColor ?? PALETTE.slate800,
        groupIds: [nodeGroup],
      },
      nx + radius,
      ny + radius,
    );

    const stampedCircle = stampDsaElement(circle, {
      dsaKey: `tree_node:${tree.id}:${nodeId}:circle`,
      dsaKind: "tree_node",
      dsaStructureId: tree.id,
      dsaElementId: nodeId,
      dsaSubRole: "rect",
      dsaValue: node.value,
      dsaIsAnchor: true,
      dsaAnchorOffsetX: nx - originX,
      dsaAnchorOffsetY: ny - originY,
    });
    elements.push(
      stampedCircle,
      stampDsaElement(valEl, {
        dsaKey: `tree_node:${tree.id}:${nodeId}:value`,
        dsaKind: "tree_node",
        dsaStructureId: tree.id,
        dsaElementId: nodeId,
        dsaSubRole: "value",
        dsaValue: node.value,
      }),
    );
    rectByKey.set(`el:${nodeId}`, stampedCircle);
    cellGeomByElementId.set(nodeId, { x: nx, y: ny, width: diameter, height: diameter });
  }

  occupiedBoxes.push({
    x: originX,
    y: originY,
    width: Math.max(diameter, maxX - minX + diameter),
    height: maxY + diameter,
  });

  return elements;
}

function renderGraphStructure(
  graph: GraphStructure,
  originX: number,
  originY: number,
  state: DsaNotebookState,
  cellGeomByElementId: Map<string, CellGeometry>,
  rectByKey: Map<string, ExcalidrawElement>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const groupId = `dsa_graph_group_${graph.id}`;
  const nodeList = Object.values(graph.nodes);
  const typeTag = `${graph.directed ? "Directed" : "Undirected"}${graph.weighted ? " weighted" : ""} graph`;
  const titleText = `${graph.label || graph.id}  (${typeTag}, ${nodeList.length}V/${graph.edges.length}E)`;

  const titleEl = newTextElement({
    text: titleText,
    x: originX,
    y: originY - 56,
    fontSize: 17,
    fontFamily: FONT_FAMILY.SANS,
    textAlign: "left",
    verticalAlign: "top",
    autoResize: true,
    strokeColor: PALETTE.slate800,
    groupIds: [groupId],
  });
  elements.push(
    stampDsaElement(titleEl, {
      dsaKey: `graph_title:${graph.id}`,
      dsaKind: "graph_title",
      dsaStructureId: graph.id,
      dsaSubRole: "title",
    }),
  );

  const diameter = 58;
  const radius = diameter / 2;

  if (nodeList.length === 0) {
    const emptyBox = newElement({
      type: "rectangle",
      x: originX,
      y: originY,
      width: 140,
      height: 56,
      strokeColor: PALETTE.slate400,
      backgroundColor: PALETTE.slate50,
      fillStyle: "solid",
      strokeWidth: 1.5,
      strokeStyle: "dashed",
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const emptyText = createCenteredText(
      {
        text: "(empty graph)",
        fontSize: 12,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate400,
        groupIds: [groupId],
      },
      originX + 70,
      originY + 28,
    );
    elements.push(
      stampDsaElement(emptyBox, {
        dsaKey: `graph_empty:${graph.id}`,
        dsaKind: "graph_node",
        dsaStructureId: graph.id,
        dsaSubRole: "empty_placeholder",
        dsaIsAnchor: true,
        dsaAnchorOffsetX: 0,
        dsaAnchorOffsetY: 0,
      }),
      stampDsaElement(emptyText, {
        dsaKey: `graph_empty_lbl:${graph.id}`,
        dsaKind: "graph_node",
        dsaStructureId: graph.id,
        dsaSubRole: "empty_label",
      }),
    );
    occupiedBoxes.push({ x: originX, y: originY, width: 140, height: 56 });
    return elements;
  }

  // Deterministic circular/linear layout
  const nodeCenters = new Map<string, { cx: number; cy: number }>();
  const layoutRadius =
    nodeList.length <= 2 ? 0 : Math.max(105, Math.min(220, nodeList.length * 34));
  const centerX = originX + (nodeList.length <= 2 ? 120 : layoutRadius + radius + 24);
  const centerY = originY + (nodeList.length <= 2 ? radius + 20 : layoutRadius + radius + 20);

  if (nodeList.length === 1) {
    nodeCenters.set(nodeList[0].nodeId, { cx: originX + radius + 24, cy: originY + radius + 20 });
  } else if (nodeList.length === 2) {
    nodeCenters.set(nodeList[0].nodeId, { cx: originX + radius + 24, cy: centerY });
    nodeCenters.set(nodeList[1].nodeId, { cx: originX + radius + 214, cy: centerY });
  } else {
    nodeList.forEach((node, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / nodeList.length;
      nodeCenters.set(node.nodeId, {
        cx: Math.round(centerX + Math.cos(angle) * layoutRadius),
        cy: Math.round(centerY + Math.sin(angle) * layoutRadius),
      });
    });
  }

  // Track bidirectional pairs to offset opposite edges cleanly
  const route=new Set(routeEdges(graph,graph.guide?.route??[]));
  const edgeDirSet = new Set(graph.edges.map((e) => `${e.from}->${e.to}`));

  // Render edges
  for (const edge of graph.edges) {
    const a = nodeCenters.get(edge.from);
    const b = nodeCenters.get(edge.to);
    if (!a || !b) continue;

    const edgeStyle = mapSemanticStateToEdgeTokens(
      edge.highlight === "compare" ? "decision" : edge.highlight === "warning" ? "recovery" : edge.highlight,
    );
    const strokeColor = route.has(edge.edgeId)?graph.guide?.routeKind==="cycle"?"#dc2626":"#059669":edgeStyle.stroke ?? PALETTE.slate500;
    const strokeWidth = route.has(edge.edgeId)?3.5:edgeStyle.strokeWidth ?? 1.6;

    if (edge.from === edge.to) {
      // Self-loop above the node
      const lx = a.cx;
      const ly = a.cy - radius;
      const loopArrow = newArrowElement({
        type: "arrow",
        x: lx - 14,
        y: ly,
        width: 1,
        height: 1,
        points: [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(-10, -34),
          pointFrom<LocalPoint>(28, -34),
          pointFrom<LocalPoint>(28, 0),
        ],
        startArrowhead: null,
        endArrowhead: graph.directed ? "arrow" : null,
        strokeColor,
        strokeWidth,
        roughness: 0,
        groupIds: [groupId],
      });
      elements.push(
        stampDsaElement(loopArrow, {
          dsaKey: `graph_edge:${graph.id}:${edge.edgeId}:arrow`,
          dsaKind: "graph_edge",
          dsaStructureId: graph.id,
          dsaEdgeId: edge.edgeId,
          dsaSubRole: "arrow",
        }),
      );
      const badgeStr =
        edge.label ?? (edge.weight !== undefined ? String(edge.weight) : "");
      if (badgeStr) {
        const bw = Math.max(24, badgeStr.length * 8 + 12);
        const bh = 18;
        const bx = lx - bw / 2;
        const by = ly - 44;
        elements.push(
          stampDsaElement(
            newElement({
              type: "rectangle",
              x: bx,
              y: by,
              width: bw,
              height: bh,
              strokeColor,
              backgroundColor: PALETTE.white,
              fillStyle: "solid",
              strokeWidth: 1,
              roughness: 0,
              roundness: { type: 3 },
              groupIds: [groupId],
            }),
            {
              dsaKey: `graph_edge:${graph.id}:${edge.edgeId}:w_rect`,
              dsaKind: "graph_edge",
              dsaStructureId: graph.id,
              dsaEdgeId: edge.edgeId,
              dsaSubRole: "weight_rect",
            },
          ),
          stampDsaElement(
            createCenteredText(
              {
                text: badgeStr,
                fontSize: 11,
                fontFamily: FONT_FAMILY.MONO,
                strokeColor,
                groupIds: [groupId],
              },
              bx + bw / 2,
              by + bh / 2,
            ),
            {
              dsaKey: `graph_edge:${graph.id}:${edge.edgeId}:w_lbl`,
              dsaKind: "graph_edge",
              dsaStructureId: graph.id,
              dsaEdgeId: edge.edgeId,
              dsaSubRole: "weight_label",
            },
          ),
        );
      }
      continue;
    }

    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const isBidi = graph.directed && edgeDirSet.has(`${edge.to}->${edge.from}`);
    const perpOffset = isBidi ? 10 : 0;
    const px = -uy * perpOffset;
    const py = ux * perpOffset;

    const sx = a.cx + ux * (radius + 2) + px;
    const sy = a.cy + uy * (radius + 2) + py;
    const ex = b.cx - ux * (radius + (graph.directed ? 4 : 2)) + px;
    const ey = b.cy - uy * (radius + (graph.directed ? 4 : 2)) + py;

    const arrow = newArrowElement({
      type: "arrow",
      x: sx,
      y: sy,
      width: 1,
      height: 1,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(ex - sx, ey - sy)],
      startArrowhead: null,
      endArrowhead: graph.directed ? "arrow" : null,
      strokeColor,
      strokeWidth,
      roughness: 0,
      groupIds: [groupId],
    });
    elements.push(
      stampDsaElement(arrow, {
        dsaKey: `graph_edge:${graph.id}:${edge.edgeId}:arrow`,
        dsaKind: "graph_edge",
        dsaStructureId: graph.id,
        dsaEdgeId: edge.edgeId,
        dsaSubRole: "arrow",
      }),
    );

    const badgeStr =
      edge.label ?? (edge.weight !== undefined ? String(edge.weight) : "");
    if (badgeStr) {
      const mx = (sx + ex) / 2;
      const my = (sy + ey) / 2;
      const bw = Math.max(24, badgeStr.length * 8 + 12);
      const bh = 20;
      const bx = Math.round(mx - bw / 2);
      const by = Math.round(my - bh / 2);
      const wRect = newElement({
        type: "rectangle",
        x: bx,
        y: by,
        width: bw,
        height: bh,
        strokeColor: edge.highlight ? strokeColor : PALETTE.slate300,
        backgroundColor: PALETTE.white,
        fillStyle: "solid",
        strokeWidth: 1.2,
        roughness: 0,
        roundness: { type: 3 },
        groupIds: [groupId],
      });
      const wText = createCenteredText(
        {
          text: badgeStr,
          fontSize: 11,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: edge.highlight ? strokeColor : PALETTE.slate700,
          groupIds: [groupId],
        },
        mx,
        my,
      );
      elements.push(
        stampDsaElement(wRect, {
          dsaKey: `graph_edge:${graph.id}:${edge.edgeId}:w_rect`,
          dsaKind: "graph_edge",
          dsaStructureId: graph.id,
          dsaEdgeId: edge.edgeId,
          dsaSubRole: "weight_rect",
        }),
        stampDsaElement(wText, {
          dsaKey: `graph_edge:${graph.id}:${edge.edgeId}:w_lbl`,
          dsaKind: "graph_edge",
          dsaStructureId: graph.id,
          dsaEdgeId: edge.edgeId,
          dsaSubRole: "weight_label",
        }),
      );
    }
  }

  // Render vertices
  let maxRight = originX + diameter;
  let maxBottom = originY + diameter;
  nodeList.forEach((node, idx) => {
    const center = nodeCenters.get(node.nodeId)!;
    const nx = center.cx - radius;
    const ny = center.cy - radius;
    maxRight = Math.max(maxRight, nx + diameter);
    maxBottom = Math.max(maxBottom, ny + diameter);

    const hl = state.highlights[node.nodeId];
    const visit=graph.guide?.vertices[node.nodeId]?.state;
    const mapped=visit==="processed"?{strokeColor:"#047857",backgroundColor:"#d1fae5",textColor:"#065f46"}:
      visit==="discovered"?{strokeColor:"#2563eb",backgroundColor:"#dbeafe",textColor:"#1e40af"}:mapHighlightToPrimitiveAndColors(hl?.style);
    const hasValue = node.value !== undefined && String(node.value) !== node.label;
    const nodeGroup = `${graph.id}_${node.nodeId}-group`;

    const circle = newElement({
      type: "ellipse",
      x: nx,
      y: ny,
      width: diameter,
      height: diameter,
      strokeColor: mapped.strokeColor ?? PALETTE.slate700,
      backgroundColor: mapped.backgroundColor ?? PALETTE.white,
      fillStyle: "solid",
      strokeWidth: hl ? 2.5 : 1.7,
      roughness: 0,
      groupIds: [nodeGroup],
    });
    const labelEl = createCenteredText(
      {
        text: node.label,
        fontSize: node.label.length >= 4 ? 12 : 16,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: mapped.textColor ?? PALETTE.slate800,
        groupIds: [nodeGroup],
      },
      center.cx,
      hasValue ? center.cy - 8 : center.cy,
    );

    const stampedCircle = stampDsaElement(circle, {
      dsaKey: `graph_node:${graph.id}:${node.nodeId}:circle`,
      dsaKind: "graph_node",
      dsaStructureId: graph.id,
      dsaElementId: node.nodeId,
      dsaSubRole: "rect",
      dsaValue: node.label,
      dsaIsAnchor: true,
      dsaAnchorOffsetX: nx - originX,
      dsaAnchorOffsetY: ny - originY,
    });
    elements.push(
      stampedCircle,
      stampDsaElement(labelEl, {
        dsaKey: `graph_node:${graph.id}:${node.nodeId}:label`,
        dsaKind: "graph_node",
        dsaStructureId: graph.id,
        dsaElementId: node.nodeId,
        dsaSubRole: "label",
        dsaValue: node.label,
      }),
    );

    if (hasValue) {
      const valEl = createCenteredText(
        {
          text: String(node.value),
          fontSize: 11,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: PALETTE.slate500,
          groupIds: [nodeGroup],
        },
        center.cx,
        center.cy + 11,
      );
      elements.push(
        stampDsaElement(valEl, {
          dsaKey: `graph_node:${graph.id}:${node.nodeId}:value`,
          dsaKind: "graph_node",
          dsaStructureId: graph.id,
          dsaElementId: node.nodeId,
          dsaSubRole: "value",
          dsaValue: node.value,
        }),
      );
    }

    rectByKey.set(`el:${node.nodeId}`, stampedCircle);
    cellGeomByElementId.set(node.nodeId, { x: nx, y: ny, width: diameter, height: diameter });
  });

  occupiedBoxes.push({
    x: originX,
    y: originY,
    width: maxRight - originX,
    height: maxBottom - originY,
  });

  return elements;
}

function renderTrieStructure(
  trie: TrieStructure,
  originX: number,
  originY: number,
  state: DsaNotebookState,
  cellGeomByElementId: Map<string, CellGeometry>,
  rectByKey: Map<string, ExcalidrawElement>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const groupId = `dsa_trie_group_${trie.id}`;
  const titleEl = newTextElement({
    text: `${trie.label || trie.id}  (Trie, ${Object.keys(trie.nodes).length})`,
    x: originX,
    y: originY - 56,
    fontSize: 17,
    fontFamily: FONT_FAMILY.SANS,
    textAlign: "left",
    verticalAlign: "top",
    autoResize: true,
    strokeColor: PALETTE.slate800,
    groupIds: [groupId],
  });
  elements.push(
    stampDsaElement(titleEl, {
      dsaKey: `trie_title:${trie.id}`,
      dsaKind: "trie_title",
      dsaStructureId: trie.id,
      dsaSubRole: "title",
    }),
  );

  const diameter = 48;
  const radius = diameter / 2;
  const coords = new Map<string, { x: number; y: number }>();
  let leafCol = 0;

  const layout = (nid: string, depth: number): number => {
    const node = trie.nodes[nid];
    if (!node) return originX;
    const childIds = Object.entries(node.children)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, cid]) => cid)
      .filter((cid) => Boolean(trie.nodes[cid]));
    const y = originY + depth * 90;
    if (childIds.length === 0) {
      const x = originX + leafCol * 74;
      leafCol += 1;
      coords.set(nid, { x, y });
      return x;
    }
    const xs = childIds.map((cid) => layout(cid, depth + 1));
    const x = Math.round((xs[0] + xs[xs.length - 1]) / 2);
    coords.set(nid, { x, y });
    return x;
  };
  layout(trie.rootId, 0);

  let maxRight = originX + diameter;
  let maxBottom = originY + diameter;
  for (const [nid, node] of Object.entries(trie.nodes)) {
    const p = coords.get(nid);
    if (!p) continue;
    for (const [ch, cid] of Object.entries(node.children)) {
      const c = coords.get(cid);
      if (!c) continue;
      const dx = c.x + radius - (p.x + radius);
      const dy = c.y + radius - (p.y + radius);
      const dist = Math.hypot(dx, dy) || 1;
      const sx = p.x + radius + (dx / dist) * (radius + 2);
      const sy = p.y + radius + (dy / dist) * (radius + 2);
      const ex = c.x + radius - (dx / dist) * (radius + 3);
      const ey = c.y + radius - (dy / dist) * (radius + 3);
      const arrow = newArrowElement({
        type: "arrow",
        x: sx,
        y: sy,
        width: 1,
        height: 1,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(ex - sx, ey - sy)],
        startArrowhead: null,
        endArrowhead: "arrow",
        strokeColor: PALETTE.slate500,
        strokeWidth: 1.4,
        roughness: 0,
        groupIds: [groupId],
      });
      elements.push(
        stampDsaElement(arrow, {
          dsaKey: `trie_edge:${trie.id}:${nid}:${cid}`,
          dsaKind: "trie_node",
          dsaStructureId: trie.id,
          dsaSubRole: "edge",
        }),
        stampDsaElement(
          createCenteredText(
            {
              text: ch,
              fontSize: 10,
              fontFamily: FONT_FAMILY.MONO,
              strokeColor: PALETTE.slate600,
              groupIds: [groupId],
            },
            (sx + ex) / 2,
            (sy + ey) / 2 - 4,
          ),
          {
            dsaKey: `trie_edge_lbl:${trie.id}:${nid}:${cid}`,
            dsaKind: "trie_node",
            dsaStructureId: trie.id,
            dsaSubRole: "edge_label",
          },
        ),
      );
    }
  }

  for (const [nid, node] of Object.entries(trie.nodes)) {
    const pos = coords.get(nid);
    if (!pos) continue;
    maxRight = Math.max(maxRight, pos.x + diameter);
    maxBottom = Math.max(maxBottom, pos.y + diameter);
    const hl = state.highlights[nid];
    const mapped = mapHighlightToPrimitiveAndColors(hl?.style);
    const isRoot = nid === trie.rootId;
    const stroke =
      mapped.strokeColor ?? (node.isEnd ? PALETTE.emerald600 : isRoot ? PALETTE.indigo600 : PALETTE.slate600);
    const fill =
      mapped.backgroundColor ?? (node.isEnd ? PALETTE.emerald50 : isRoot ? PALETTE.indigo50 : PALETTE.white);
    const nodeGroup = `${trie.id}_${nid}-group`;

    const circle = stampDsaElement(
      newElement({
        type: "ellipse",
        x: pos.x,
        y: pos.y,
        width: diameter,
        height: diameter,
        strokeColor: stroke,
        backgroundColor: fill,
        fillStyle: "solid",
        strokeWidth: hl || node.isEnd ? 2.4 : 1.5,
        roughness: 0,
        groupIds: [nodeGroup, groupId],
      }),
      {
        dsaKey: `trie_node:${trie.id}:${nid}:circle`,
        dsaKind: "trie_node",
        dsaStructureId: trie.id,
        dsaElementId: nid,
        dsaSubRole: "rect",
        ...(isRoot
          ? {
              dsaIsAnchor: true,
              dsaAnchorOffsetX: pos.x - originX,
              dsaAnchorOffsetY: pos.y - originY,
            }
          : {}),
      },
    );
    const lbl = stampDsaElement(
      createCenteredText(
        {
          text: isRoot ? "∅" : node.char,
          fontSize: isRoot ? 13 : 15,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: mapped.textColor ?? (node.isEnd ? PALETTE.emerald600 : PALETTE.slate800),
          groupIds: [nodeGroup, groupId],
        },
        pos.x + radius,
        pos.y + radius,
      ),
      {
        dsaKey: `trie_node:${trie.id}:${nid}:value`,
        dsaKind: "trie_node",
        dsaStructureId: trie.id,
        dsaElementId: nid,
        dsaSubRole: "value",
        dsaValue: node.char,
      },
    );
    elements.push(circle, lbl);
    rectByKey.set(`el:${nid}`, circle);
    cellGeomByElementId.set(nid, { x: pos.x, y: pos.y, width: diameter, height: diameter });
  }

  occupiedBoxes.push({ x: originX, y: originY, width: maxRight - originX, height: maxBottom - originY });
  return elements;
}

function renderDpTableStructure(
  dp: DpTableStructure,
  originX: number,
  originY: number,
  state: DsaNotebookState,
  cellGeomByElementId: Map<string, CellGeometry>,
  rectByKey: Map<string, ExcalidrawElement>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const groupId = `dsa_dp_group_${dp.id}`;
  const bases=new Set(dp.guide?.baseCases?.map(c=>c.row+","+c.col));
  const cellW = 58;
  const cellH = 44;

  const titleEl = newTextElement({
    text: `${dp.label || dp.id}  (DP ${dp.rows}×${dp.cols})`,
    x: originX,
    y: originY - 56,
    fontSize: 17,
    fontFamily: FONT_FAMILY.SANS,
    textAlign: "left",
    verticalAlign: "top",
    autoResize: true,
    strokeColor: PALETTE.slate800,
    groupIds: [groupId],
  });
  elements.push(
    stampDsaElement(titleEl, {
      dsaKey: `dp_title:${dp.id}`,
      dsaKind: "dp_title",
      dsaStructureId: dp.id,
      dsaSubRole: "title",
    }),
  );

  // Col headers
  for (let c = 0; c < dp.cols; c++) {
    const label = dp.colLabels?.[c] ?? String(c);
    elements.push(
      stampDsaElement(
        createCenteredText(
          {
            text: label,
            fontSize: 11,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: PALETTE.slate500,
            groupIds: [groupId],
          },
          originX + c * cellW + cellW / 2,
          originY - 14,
        ),
        {
          dsaKey: `dp_ch:${dp.id}:${c}`,
          dsaKind: "dp_title",
          dsaStructureId: dp.id,
          dsaSubRole: "col_header",
        },
      ),
    );
  }

  // Rows & cells
  for (let r = 0; r < dp.rows; r++) {
    const rowLabel = dp.rowLabels?.[r] ?? String(r);
    elements.push(
      stampDsaElement(
        createCenteredText(
          {
            text: rowLabel,
            fontSize: 11,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: PALETTE.slate500,
            groupIds: [groupId],
          },
          originX - 18,
          originY + r * cellH + cellH / 2,
        ),
        {
          dsaKey: `dp_rh:${dp.id}:${r}`,
          dsaKind: "dp_title",
          dsaStructureId: dp.id,
          dsaSubRole: "row_header",
        },
      ),
    );

    for (let c = 0; c < dp.cols; c++) {
      const cell = dp.cells[r][c];
      const cx = originX + c * cellW;
      const cy = originY + r * cellH;
      const hl = state.highlights[cell.elementId];
      const active=dp.guide?.active;
      const mapped = mapHighlightToPrimitiveAndColors(active?.row===cell.row&&active.col===cell.col?"compare":hl?.style??(bases.has(cell.row+","+cell.col)?"found":undefined));
      const cellGroup = `${dp.id}_${cell.elementId}-group`;
      const rect = stampDsaElement(
        newElement({
          type: "rectangle",
          x: cx,
          y: cy,
          width: cellW,
          height: cellH,
          strokeColor: mapped.strokeColor ?? PALETTE.slate400,
          backgroundColor: mapped.backgroundColor ?? PALETTE.white,
          fillStyle: "solid",
          strokeWidth: hl ? 2.2 : 1.2,
          roughness: 0,
          groupIds: [cellGroup],
        }),
        {
          dsaKey: `dp_cell:${dp.id}:${cell.elementId}:rect`,
          dsaKind: "dp_cell",
          dsaStructureId: dp.id,
          dsaElementId: cell.elementId,
          dsaRow: r,
          dsaCol: c,
          dsaSubRole: "rect",
          dsaValue: cell.value,
          dsaIsAnchor: true,
          dsaAnchorOffsetX: cx-originX,
          dsaAnchorOffsetY: cy-originY,
        },
      );
      const valText = stampDsaElement(
        createCenteredText(
          {
            text: cell.value === null ? "null" : String(cell.value),
            fontSize: 13.5,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: mapped.textColor ?? PALETTE.slate800,
            groupIds: [cellGroup],
          },
          cx + cellW / 2,
          cy + cellH / 2,
        ),
        {
          dsaKey: `dp_cell:${dp.id}:${cell.elementId}:value`,
          dsaKind: "dp_cell",
          dsaStructureId: dp.id,
          dsaElementId: cell.elementId,
          dsaRow: r,
          dsaCol: c,
          dsaSubRole: "value",
          dsaValue: cell.value,
        },
      );
      elements.push(rect, valText);
      rectByKey.set(`el:${cell.elementId}`, rect);
      cellGeomByElementId.set(cell.elementId, { x: cx, y: cy, width: cellW, height: cellH });
    }
  }

  occupiedBoxes.push({
    x: originX,
    y: originY,
    width: dp.cols * cellW,
    height: dp.rows * cellH,
  });
  return elements;
}

function getFreeformNodeDimensions(node: DsaNode): { width: number; height: number; isCircle: boolean } {
  switch (node.kind) {
    case "list_node":
      return { width: 88, height: 54, isCircle: false };
    case "doubly_list_node":
      return { width: 112, height: 54, isCircle: false };
    case "tree_node":
    case "graph_vertex":
      return { width: 58, height: 58, isCircle: true };
    case "trie_node":
      return { width: 50, height: 50, isCircle: true };
    case "null_node":
      return { width: 62, height: 34, isCircle: false };
    case "array_cell":
    case "stack_slot":
    case "queue_slot":
    case "dp_cell":
      return { width: 64, height: 56, isCircle: false };
  }
}

function renderFreeformNodesAndEdges(
  state: DsaNotebookState,
  cellGeomByElementId: Map<string, CellGeometry>,
  rectByKey: Map<string, ExcalidrawElement>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const nodes = Object.values(state.nodes ?? {});
  const edges = Object.values(state.edges ?? {});
  if (nodes.length === 0 && edges.length === 0) return [];

  const elements: ExcalidrawElement[] = [];
  const geomMap = new Map<string, { x: number; y: number; width: number; height: number; cx: number; cy: number; isCircle: boolean }>();

  for (const node of nodes) {
    const dim = getFreeformNodeDimensions(node);
    const geom = {
      x: node.x,
      y: node.y,
      width: dim.width,
      height: dim.height,
      cx: node.x + dim.width / 2,
      cy: node.y + dim.height / 2,
      isCircle: dim.isCircle,
    };
    geomMap.set(node.nodeId, geom);
    cellGeomByElementId.set(node.nodeId, {
      x: node.x,
      y: node.y,
      width: dim.width,
      height: dim.height,
    });
    occupiedBoxes.push({ x: node.x, y: node.y, width: dim.width, height: dim.height });
  }

  // Pre-detect which nodes receive an incoming reversed `next` link so null stubs stay clear
  const hasIncomingBackLink = new Set<string>();
  for (const node of nodes) {
    const a = geomMap.get(node.nodeId);
    const nextId = node.fields?.next;
    const b = nextId ? geomMap.get(nextId) : undefined;
    if (a && b && nextId && node.nodeId !== nextId && b.cx < a.cx) {
      hasIncomingBackLink.add(nextId);
    }
  }

  // Draw structural field arrows (next, prev, left, right, child:*) underneath nodes
  for (const node of nodes) {
    const a = geomMap.get(node.nodeId);
    if (!a) continue;
    for (const [field, targetId] of Object.entries(node.fields ?? {})) {
      if (!targetId) {
        // Render compact null stub for unfilled list_node.next
        if ((node.kind === "list_node" || node.kind === "doubly_list_node") && field === "next") {
          const sx = a.x + a.width + 2;
          const sy =
            node.kind === "doubly_list_node" || hasIncomingBackLink.has(node.nodeId)
              ? a.y + a.height * 0.28
              : a.cy;
          const stubArrow = newArrowElement({
            type: "arrow",
            x: sx,
            y: sy,
            width: 1,
            height: 1,
            points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(14, 0)],
            startArrowhead: null,
            endArrowhead: "arrow",
            strokeColor: PALETTE.slate400,
            strokeWidth: 1.2,
            strokeStyle: "dashed",
            roughness: 0,
          });
          elements.push(
            stampDsaElement(stubArrow, {
              dsaKey: `cnode_null:${node.nodeId}:${field}`,
              dsaKind: "canvas_edge",
              dsaNodeId: node.nodeId,
              dsaField: field,
              dsaSubRole: "null_stub",
            }),
            stampDsaElement(
              createCenteredText(
                {
                  text: "∅",
                  fontSize: 11.5,
                  fontFamily: FONT_FAMILY.MONO,
                  strokeColor: PALETTE.slate400,
                },
                sx + 22,
                sy,
              ),
              {
                dsaKey: `cnode_null_lbl:${node.nodeId}:${field}`,
                dsaKind: "canvas_edge",
                dsaNodeId: node.nodeId,
                dsaField: field,
                dsaSubRole: "null_stub_lbl",
              },
            ),
          );
        }
        continue;
      }

      const b = geomMap.get(targetId);
      if (!b) continue;
      if (node.nodeId === targetId) {
        // Self-loop (e.g. single-node circular list)
        const loop = newArrowElement({
          type: "arrow",
          x: a.cx - 12,
          y: a.y - 2,
          width: 1,
          height: 1,
          points: [
            pointFrom<LocalPoint>(0, 0),
            pointFrom<LocalPoint>(-14, -36),
            pointFrom<LocalPoint>(28, -36),
            pointFrom<LocalPoint>(24, 0),
          ],
          startArrowhead: null,
          endArrowhead: "arrow",
          strokeColor: PALETTE.indigo500,
          strokeWidth: 1.6,
          roughness: 0,
        });
        elements.push(
          stampDsaElement(loop, {
            dsaKey: `cnode_field:${node.nodeId}:${field}:${targetId}`,
            dsaKind: "canvas_edge",
            dsaNodeId: node.nodeId,
            dsaField: field,
            dsaSubRole: "field_arrow",
          }),
        );
        continue;
      }

      // Cleanly route reversed next links: adjacent links go horizontally below center (clearing ∅),
      // long wrap-back links (e.g. circular tail -> head) bow underneath the chain.
      const isLeftwardNext = field === "next" && b.cx < a.cx && Math.abs(b.cy - a.cy) < 70;
      const isAdjacentReverse = isLeftwardNext && a.cx - b.cx <= 210;
      const isLongBackLink = isLeftwardNext && a.cx - b.cx > 210;
      const isPrev = field === "prev";
      const stroke =
        isPrev || isLeftwardNext
          ? PALETTE.indigo600
          : field === "left" || field === "right"
            ? PALETTE.slate600
            : PALETTE.slate700;

      let sx = a.cx;
      let sy = a.cy;
      let ex = b.cx;
      let ey = b.cy;
      let points: LocalPoint[];

      if (isAdjacentReverse) {
        sx = a.x - 2;
        sy = a.y + a.height * 0.72;
        ex = b.x + b.width + 4;
        ey = b.y + b.height * 0.72;
        points = [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(ex - sx, ey - sy),
        ];
      } else if (isLongBackLink) {
        sx = a.cx;
        sy = a.y + a.height + 2;
        ex = b.cx;
        ey = b.y + b.height + 4;
        const drop = 44;
        points = [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(0, drop),
          pointFrom<LocalPoint>(ex - sx, drop),
          pointFrom<LocalPoint>(ex - sx, ey - sy),
        ];
      } else {
        const dx = b.cx - a.cx;
        const dy = b.cy - a.cy;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;
        const rA = a.isCircle ? a.width / 2 + 2 : Math.min(a.width, a.height) / 2 + 10;
        const rB = b.isCircle ? b.width / 2 + 4 : Math.min(b.width, b.height) / 2 + 12;
        const perp = isPrev ? 9 : node.kind === "doubly_list_node" && field === "next" ? -9 : 0;
        sx = a.cx + ux * rA + -uy * perp;
        sy = a.cy + uy * rA + ux * perp;
        ex = b.cx - ux * rB + -uy * perp;
        ey = b.cy - uy * rB + ux * perp;
        points = [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(ex - sx, ey - sy)];
      }

      const arrow = newArrowElement({
        type: "arrow",
        x: sx,
        y: sy,
        width: 1,
        height: 1,
        points,
        startArrowhead: null,
        endArrowhead: "arrow",
        strokeColor: stroke,
        strokeWidth: 1.6,
        roughness: 0,
      });
      elements.push(
        stampDsaElement(arrow, {
          dsaKey: `cnode_field:${node.nodeId}:${field}:${targetId}`,
          dsaKind: "canvas_edge",
          dsaNodeId: node.nodeId,
          dsaField: field,
          dsaSubRole: "field_arrow",
        }),
      );

      if (field === "left" || field === "right" || field.startsWith("child:")) {
        const tag = field === "left" ? "L" : field === "right" ? "R" : field.slice(6);
        elements.push(
          stampDsaElement(
            createCenteredText(
              {
                text: tag,
                fontSize: 10,
                fontFamily: FONT_FAMILY.MONO,
                strokeColor: PALETTE.slate500,
              },
              (sx + ex) / 2,
              (sy + ey) / 2 - 5,
            ),
            {
              dsaKey: `cnode_field_lbl:${node.nodeId}:${field}:${targetId}`,
              dsaKind: "canvas_edge",
              dsaNodeId: node.nodeId,
              dsaField: field,
              dsaSubRole: "field_label",
            },
          ),
        );
      }
    }
  }

  // Draw custom / graph DsaEdges
  const edgeDirSet = new Set(edges.map((e) => `${e.fromNodeId}->${e.toNodeId}`));
  for (const edge of edges) {
    const a = geomMap.get(edge.fromNodeId);
    const b = geomMap.get(edge.toNodeId);
    if (!a || !b) continue;
    const edgeStyle = mapSemanticStateToEdgeTokens(
      edge.highlight === "compare" ? "decision" : edge.highlight === "warning" ? "recovery" : edge.highlight,
    );
    const stroke = edgeStyle.stroke ?? PALETTE.slate500;
    const strokeWidth = edgeStyle.strokeWidth ?? 1.7;
    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const isBidi = edge.directed && edgeDirSet.has(`${edge.toNodeId}->${edge.fromNodeId}`);
    const perp = isBidi ? 9 : 0;
    const rA = a.width / 2 + 2;
    const rB = b.width / 2 + (edge.directed ? 4 : 2);
    const sx = a.cx + ux * rA - uy * perp;
    const sy = a.cy + uy * rA + ux * perp;
    const ex = b.cx - ux * rB - uy * perp;
    const ey = b.cy - uy * rB + ux * perp;

    const arrow = newArrowElement({
      type: "arrow",
      x: sx,
      y: sy,
      width: 1,
      height: 1,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(ex - sx, ey - sy)],
      startArrowhead: null,
      endArrowhead: edge.directed ? "arrow" : null,
      strokeColor: stroke,
      strokeWidth,
      roughness: 0,
    });
    elements.push(
      stampDsaElement(arrow, {
        dsaKey: `cedge:${edge.edgeId}:arrow`,
        dsaKind: "canvas_edge",
        dsaEdgeId: edge.edgeId,
        dsaSubRole: "arrow",
      }),
    );

    const badgeStr = edge.label ?? (edge.weight !== undefined ? String(edge.weight) : "");
    if (badgeStr) {
      const mx = (sx + ex) / 2;
      const my = (sy + ey) / 2;
      const bw = Math.max(24, badgeStr.length * 8 + 12);
      const bh = 19;
      elements.push(
        stampDsaElement(
          newElement({
            type: "rectangle",
            x: Math.round(mx - bw / 2),
            y: Math.round(my - bh / 2),
            width: bw,
            height: bh,
            strokeColor: edge.highlight ? stroke : PALETTE.slate300,
            backgroundColor: PALETTE.white,
            fillStyle: "solid",
            strokeWidth: 1.2,
            roughness: 0,
            roundness: { type: 3 },
          }),
          {
            dsaKey: `cedge:${edge.edgeId}:w_rect`,
            dsaKind: "canvas_edge",
            dsaEdgeId: edge.edgeId,
            dsaSubRole: "weight_rect",
          },
        ),
        stampDsaElement(
          createCenteredText(
            {
              text: badgeStr,
              fontSize: 11,
              fontFamily: FONT_FAMILY.MONO,
              strokeColor: edge.highlight ? stroke : PALETTE.slate700,
            },
            mx,
            my,
          ),
          {
            dsaKey: `cedge:${edge.edgeId}:w_lbl`,
            dsaKind: "canvas_edge",
            dsaEdgeId: edge.edgeId,
            dsaSubRole: "weight_label",
          },
        ),
      );
    }
  }

  // Draw free-form nodes on top
  for (const node of nodes) {
    const g = geomMap.get(node.nodeId)!;
    const hl = state.highlights[node.nodeId];
    const mapped = mapHighlightToPrimitiveAndColors(node.unreachable?"warning":hl?.style);
    if(node.unreachable)elements.push(stampDsaElement(createCenteredText({text:"Unreachable",fontSize:12,fontFamily:FONT_FAMILY.SANS,strokeColor:"#b91c1c"},g.cx,g.y+g.height+19),{dsaKey:"lost:"+node.nodeId,dsaKind:"study_guide",dsaNodeId:node.nodeId}));
    const isEndTrie = node.kind === "trie_node" && Boolean(node.meta?.isEnd);
    const isNull = node.kind === "null_node";
    const groupId = `cnode_group_${node.nodeId}`;

    const shape = newElement({
      type: g.isCircle ? "ellipse" : "rectangle",
      x: g.x,
      y: g.y,
      width: g.width,
      height: g.height,
      strokeColor:
        mapped.strokeColor ??
        (isEndTrie ? PALETTE.emerald600 : isNull ? PALETTE.slate400 : PALETTE.slate700),
      backgroundColor:
        mapped.backgroundColor ??
        (isEndTrie ? PALETTE.emerald50 : isNull ? PALETTE.slate50 : PALETTE.white),
      fillStyle: "solid",
      strokeWidth: hl || isEndTrie ? 2.4 : 1.6,
      strokeStyle: isNull ? "dashed" : "solid",
      roughness: 0,
      ...(g.isCircle ? {} : { roundness: { type: 3 } }),
      groupIds: [groupId],
    });
    const stampedShape = stampDsaElement(shape, {
      dsaKey: `cnode:${node.nodeId}:shape`,
      dsaKind: "canvas_node",
      dsaNodeId: node.nodeId,
      dsaNodeKind: node.kind,
      dsaSubRole: "rect",
      dsaValue: node.value,
    });
    elements.push(stampedShape);
    rectByKey.set(`el:${node.nodeId}`, stampedShape);

    const displayText = isNull
      ? "NULL"
      : node.kind === "graph_vertex" || node.kind === "trie_node"
        ? node.label ?? String(node.value ?? "")
        : node.value === null
          ? "null"
          : String(node.value);

    const valCenterX =
      node.kind === "list_node"
        ? g.x + g.width * 0.36
        : node.kind === "doubly_list_node"
          ? g.x + g.width * 0.5
          : g.cx;

    elements.push(
      stampDsaElement(
        createCenteredText(
          {
            text: displayText,
            fontSize: displayText.length >= 5 ? 11.5 : 15,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor:
              mapped.textColor ??
              (isNull ? PALETTE.slate500 : isEndTrie ? PALETTE.emerald600 : PALETTE.slate800),
            groupIds: [groupId],
          },
          valCenterX,
          g.cy,
        ),
        {
          dsaKey: `cnode:${node.nodeId}:value`,
          dsaKind: "canvas_node",
          dsaNodeId: node.nodeId,
          dsaNodeKind: node.kind,
          dsaSubRole: "value",
          dsaValue: node.value,
        },
      ),
    );

    // Compartments for list_node / doubly_list_node
    if (node.kind === "list_node") {
      const divX = g.x + g.width * 0.72;
      elements.push(
        stampDsaElement(
          newElement({
            type: "rectangle",
            x: divX,
            y: g.y,
            width: 1.5,
            height: g.height,
            strokeColor: mapped.strokeColor ?? PALETTE.slate700,
            backgroundColor: mapped.strokeColor ?? PALETTE.slate700,
            fillStyle: "solid",
            strokeWidth: 0,
            roughness: 0,
            groupIds: [groupId],
          }),
          {
            dsaKey: `cnode:${node.nodeId}:div`,
            dsaKind: "canvas_node",
            dsaNodeId: node.nodeId,
            dsaSubRole: "divider",
          },
        ),
        stampDsaElement(
          createCenteredText(
            { text: "•", fontSize: 13, fontFamily: FONT_FAMILY.MONO, strokeColor: PALETTE.slate500, groupIds: [groupId] },
            g.x + g.width * 0.86,
            g.cy,
          ),
          {
            dsaKey: `cnode:${node.nodeId}:dot`,
            dsaKind: "canvas_node",
            dsaNodeId: node.nodeId,
            dsaSubRole: "dot",
          },
        ),
      );
    } else if (node.kind === "doubly_list_node") {
      [g.x + g.width * 0.22, g.x + g.width * 0.78].forEach((dx, i) => {
        elements.push(
          stampDsaElement(
            newElement({
              type: "rectangle",
              x: dx,
              y: g.y,
              width: 1.5,
              height: g.height,
              strokeColor: mapped.strokeColor ?? PALETTE.slate700,
              backgroundColor: mapped.strokeColor ?? PALETTE.slate700,
              fillStyle: "solid",
              strokeWidth: 0,
              roughness: 0,
              groupIds: [groupId],
            }),
            {
              dsaKey: `cnode:${node.nodeId}:div_${i}`,
              dsaKind: "canvas_node",
              dsaNodeId: node.nodeId,
              dsaSubRole: "divider",
            },
          ),
        );
      });
    }
  }

  return elements;
}

function renderHashMapStructure(
  map: HashMapStructure,
  originX: number,
  originY: number,
  state: DsaNotebookState,
  cellGeomByElementId: Map<string, CellGeometry>,
  rectByKey: Map<string, ExcalidrawElement>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const isSet = map.variant === "set";
  const titleText = `${map.label || map.id}  (${isSet ? "Set" : "Map"}, ${map.entries.length})`;
  const titleEl = newTextElement({
    text: titleText,
    x: originX,
    y: originY - 34,
    fontSize: 15,
    fontFamily: FONT_FAMILY.SANS,
    textAlign: "left",
    verticalAlign: "top",
    autoResize: true,
    strokeColor: PALETTE.slate800,
  });
  elements.push(
    stampDsaElement(titleEl, {
      dsaKey: `hm_title:${map.id}`,
      dsaKind: "hashmap_entry",
      dsaStructureId: map.id,
      dsaSubRole: "title",
      dsaIsAnchor: true,
      dsaAnchorOffsetX: 0,
      dsaAnchorOffsetY: -34,
    }),
  );

  if (map.entries.length === 0) {
    const emptyW = 160;
    const emptyH = 42;
    const groupId = `hm_empty_${map.id}`;
    const rect = newElement({
      type: "rectangle",
      x: originX,
      y: originY,
      width: emptyW,
      height: emptyH,
      strokeColor: PALETTE.slate300,
      backgroundColor: PALETTE.white,
      fillStyle: "solid",
      strokeWidth: 1.4,
      strokeStyle: "dashed",
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const lbl = createCenteredText(
      {
        text: isSet ? "{ empty set }" : "{ empty map }",
        fontSize: 12,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate400,
        groupIds: [groupId],
      },
      originX + emptyW / 2,
      originY + emptyH / 2,
    );
    elements.push(
      stampDsaElement(rect, {
        dsaKey: `hm_empty:${map.id}:rect`,
        dsaKind: "hashmap_entry",
        dsaStructureId: map.id,
        dsaSubRole: "rect",
        dsaIsAnchor: true,
        dsaAnchorOffsetX: 0,
        dsaAnchorOffsetY: 0,
      }),
      stampDsaElement(lbl, {
        dsaKey: `hm_empty:${map.id}:lbl`,
        dsaKind: "hashmap_entry",
        dsaStructureId: map.id,
        dsaSubRole: "label",
      }),
    );
    occupiedBoxes.push({ x: originX, y: originY, width: emptyW, height: emptyH });
    return elements;
  }

  if (isSet) {
    let cursorX = originX;
    let cursorY = originY;
    const chipH = 36;
    const gap = 8;
    map.entries.forEach((entry, idx) => {
      const chipW = Math.max(54, Math.ceil(entry.key.length * 9) + 24);
      if (cursorX > originX && cursorX + chipW > originX + 420) {
        cursorX = originX;
        cursorY += chipH + gap;
      }
      const hl = state.highlights[entry.entryId];
      const mapped = mapHighlightToPrimitiveAndColors(hl?.style);
      const groupId = `hm_${map.id}_${entry.entryId}`;
      const rect = newElement({
        type: "rectangle",
        x: cursorX,
        y: cursorY,
        width: chipW,
        height: chipH,
        strokeColor: mapped.strokeColor ?? PALETTE.indigo500,
        backgroundColor: mapped.backgroundColor ?? PALETTE.white,
        fillStyle: "solid",
        strokeWidth: hl ? 2.2 : 1.5,
        roughness: 0,
        roundness: { type: 3 },
        groupIds: [groupId],
      });
      const lbl = createCenteredText(
        {
          text: entry.key,
          fontSize: 13.5,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor: mapped.textColor ?? PALETTE.slate800,
          groupIds: [groupId],
        },
        cursorX + chipW / 2,
        cursorY + chipH / 2,
      );
      const stampedRect = stampDsaElement(rect, {
        dsaKey: `hm:${map.id}:${entry.entryId}:rect`,
        dsaKind: "hashmap_entry",
        dsaStructureId: map.id,
        dsaElementId: entry.entryId,
        dsaIndex: idx,
        dsaSubRole: "rect",
        dsaValue: entry.key,
        ...(idx === 0 ? { dsaIsAnchor: true, dsaAnchorOffsetX: 0, dsaAnchorOffsetY: 0 } : {}),
      });
      elements.push(
        stampedRect,
        stampDsaElement(lbl, {
          dsaKey: `hm:${map.id}:${entry.entryId}:val`,
          dsaKind: "hashmap_entry",
          dsaStructureId: map.id,
          dsaElementId: entry.entryId,
          dsaIndex: idx,
          dsaSubRole: "value",
          dsaValue: entry.key,
        }),
      );
      rectByKey.set(`el:${entry.entryId}`, stampedRect);
      cellGeomByElementId.set(entry.entryId, { x: cursorX, y: cursorY, width: chipW, height: chipH });
      occupiedBoxes.push({ x: cursorX, y: cursorY, width: chipW, height: chipH });
      cursorX += chipW + gap;
    });
    return elements;
  }

  // Two-column Key -> Value table
  const keyColW = 92;
  const valColW = 96;
  const rowW = keyColW + valColW;
  const rowH = 34;
  map.entries.forEach((entry, idx) => {
    const rx = originX;
    const ry = originY + idx * (rowH + 4);
    const hl = state.highlights[entry.entryId];
    const mapped = mapHighlightToPrimitiveAndColors(hl?.style);
    const groupId = `hm_${map.id}_${entry.entryId}`;
    const rect = newElement({
      type: "rectangle",
      x: rx,
      y: ry,
      width: rowW,
      height: rowH,
      strokeColor: mapped.strokeColor ?? PALETTE.slate400,
      backgroundColor: mapped.backgroundColor ?? PALETTE.white,
      fillStyle: "solid",
      strokeWidth: hl ? 2.2 : 1.4,
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const div = newElement({
      type: "rectangle",
      x: rx + keyColW,
      y: ry,
      width: 1.2,
      height: rowH,
      strokeColor: mapped.strokeColor ?? PALETTE.slate300,
      backgroundColor: mapped.strokeColor ?? PALETTE.slate300,
      fillStyle: "solid",
      strokeWidth: 0,
      roughness: 0,
      groupIds: [groupId],
    });
    const kTxt = createCenteredText(
      {
        text: entry.key,
        fontSize: 13,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate600,
        groupIds: [groupId],
      },
      rx + keyColW / 2,
      ry + rowH / 2,
    );
    const vTxt = createCenteredText(
      {
        text: entry.value === null ? "null" : String(entry.value),
        fontSize: 13.5,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: mapped.textColor ?? PALETTE.blue600,
        groupIds: [groupId],
      },
      rx + keyColW + valColW / 2,
      ry + rowH / 2,
    );
    const stampedRect = stampDsaElement(rect, {
      dsaKey: `hm:${map.id}:${entry.entryId}:rect`,
      dsaKind: "hashmap_entry",
      dsaStructureId: map.id,
      dsaElementId: entry.entryId,
      dsaIndex: idx,
      dsaSubRole: "rect",
      dsaValue: entry.value,
      ...(idx === 0 ? { dsaIsAnchor: true, dsaAnchorOffsetX: 0, dsaAnchorOffsetY: 0 } : {}),
    });
    elements.push(
      stampedRect,
      stampDsaElement(div, {
        dsaKey: `hm:${map.id}:${entry.entryId}:div`,
        dsaKind: "hashmap_entry",
        dsaStructureId: map.id,
        dsaElementId: entry.entryId,
        dsaSubRole: "divider",
      }),
      stampDsaElement(kTxt, {
        dsaKey: `hm:${map.id}:${entry.entryId}:key`,
        dsaKind: "hashmap_entry",
        dsaStructureId: map.id,
        dsaElementId: entry.entryId,
        dsaSubRole: "key",
      }),
      stampDsaElement(vTxt, {
        dsaKey: `hm:${map.id}:${entry.entryId}:val`,
        dsaKind: "hashmap_entry",
        dsaStructureId: map.id,
        dsaElementId: entry.entryId,
        dsaIndex: idx,
        dsaSubRole: "value",
        dsaValue: entry.value,
      }),
    );
    rectByKey.set(`el:${entry.entryId}`, stampedRect);
    cellGeomByElementId.set(entry.entryId, { x: rx, y: ry, width: rowW, height: rowH });
    occupiedBoxes.push({ x: rx, y: ry, width: rowW, height: rowH });
  });
  return elements;
}

function renderCallStackStructure(
  cs: CallStackStructure,
  originX: number,
  originY: number,
  state: DsaNotebookState,
  cellGeomByElementId: Map<string, CellGeometry>,
  rectByKey: Map<string, ExcalidrawElement>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const titleText = `${cs.label || cs.id}  (depth ${cs.frames.length})`;
  const titleEl = newTextElement({
    text: titleText,
    x: originX,
    y: originY - 34,
    fontSize: 15,
    fontFamily: FONT_FAMILY.SANS,
    textAlign: "left",
    verticalAlign: "top",
    autoResize: true,
    strokeColor: PALETTE.slate800,
  });
  elements.push(
    stampDsaElement(titleEl, {
      dsaKey: `cs_title:${cs.id}`,
      dsaKind: "call_frame",
      dsaStructureId: cs.id,
      dsaSubRole: "title",
      dsaIsAnchor: true,
      dsaAnchorOffsetX: 0,
      dsaAnchorOffsetY: -34,
    }),
  );

  const frameW = 232;
  const frameH = 40;
  const gap = 6;
  if (cs.frames.length === 0) {
    const groupId = `cs_empty_${cs.id}`;
    const rect = newElement({
      type: "rectangle",
      x: originX,
      y: originY,
      width: frameW,
      height: frameH,
      strokeColor: PALETTE.slate300,
      backgroundColor: PALETTE.white,
      fillStyle: "solid",
      strokeWidth: 1.4,
      strokeStyle: "dashed",
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const lbl = createCenteredText(
      {
        text: "(empty call stack)",
        fontSize: 12,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate400,
        groupIds: [groupId],
      },
      originX + frameW / 2,
      originY + frameH / 2,
    );
    elements.push(
      stampDsaElement(rect, {
        dsaKey: `cs_empty:${cs.id}:rect`,
        dsaKind: "call_frame",
        dsaStructureId: cs.id,
        dsaSubRole: "rect",
        dsaIsAnchor: true,
        dsaAnchorOffsetX: 0,
        dsaAnchorOffsetY: 0,
      }),
      stampDsaElement(lbl, {
        dsaKey: `cs_empty:${cs.id}:lbl`,
        dsaKind: "call_frame",
        dsaStructureId: cs.id,
        dsaSubRole: "label",
      }),
    );
    occupiedBoxes.push({ x: originX, y: originY, width: frameW, height: frameH });
    return elements;
  }

  // Render top-of-stack at the top visually (LIFO call stack)
  const reversed = [...cs.frames].reverse();
  reversed.forEach((frame, visualIdx) => {
    const fx = originX;
    const fy = originY + visualIdx * (frameH + gap);
    const isActive = frame.status === "active";
    const isReturned = frame.status === "returned";
    const hl = state.highlights[frame.frameId];
    const mapped = mapHighlightToPrimitiveAndColors(hl?.style);
    const groupId = `cs_${cs.id}_${frame.frameId}`;

    const stroke =
      mapped.strokeColor ??
      (isActive ? PALETTE.blue600 : isReturned ? PALETTE.emerald600 : PALETTE.slate400);
    const fill =
      mapped.backgroundColor ??
      (isActive ? PALETTE.blue50 : isReturned ? PALETTE.emerald50 : PALETTE.white);
    const textCol =
      mapped.textColor ??
      (isActive ? PALETTE.blue600 : isReturned ? PALETTE.emerald600 : PALETTE.slate700);

    const rect = newElement({
      type: "rectangle",
      x: fx,
      y: fy,
      width: frameW,
      height: frameH,
      strokeColor: stroke,
      backgroundColor: fill,
      fillStyle: "solid",
      strokeWidth: isActive || hl ? 2.2 : 1.4,
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const sig = `${frame.fnName}(${frame.argsSummary})${
      frame.returnValue !== undefined ? ` → ${String(frame.returnValue)}` : ""
    }`;
    const lbl = createCenteredText(
      {
        text: sig,
        fontSize: sig.length > 22 ? 11.5 : 13,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: textCol,
        groupIds: [groupId],
      },
      fx + frameW / 2,
      fy + frameH / 2,
    );
    const stampedRect = stampDsaElement(rect, {
      dsaKey: `cs:${cs.id}:${frame.frameId}:rect`,
      dsaKind: "call_frame",
      dsaStructureId: cs.id,
      dsaElementId: frame.frameId,
      dsaIndex: cs.frames.length - 1 - visualIdx,
      dsaSubRole: "rect",
      ...(visualIdx === 0 ? { dsaIsAnchor: true, dsaAnchorOffsetX: 0, dsaAnchorOffsetY: 0 } : {}),
    });
    elements.push(
      stampedRect,
      stampDsaElement(lbl, {
        dsaKey: `cs:${cs.id}:${frame.frameId}:lbl`,
        dsaKind: "call_frame",
        dsaStructureId: cs.id,
        dsaElementId: frame.frameId,
        dsaSubRole: "label",
      }),
    );
    rectByKey.set(`el:${frame.frameId}`, stampedRect);
    cellGeomByElementId.set(frame.frameId, { x: fx, y: fy, width: frameW, height: frameH });
    occupiedBoxes.push({ x: fx, y: fy, width: frameW, height: frameH });
  });
  return elements;
}

function estimateStructureSize(struct: DsaStructure): { width: number; height: number } {
  switch (struct.kind) {
    case "array":
      return {
        width: Math.max(120, struct.elements.length * (CELL_WIDTH + CELL_GAP)),
        height: 120,
      };
    case "linked_list":
      return {
        width: Math.max(220, 84 + Math.max(1, struct.nodes.length) * (struct.doubly ? 154 : 132) + 60),
        height: struct.relink?170:120,
      };
    case "stack": {
      const slots = Math.max(struct.items.length, struct.capacity ?? 0, 3);
      return {
        width: 260,
        height: slots * 50 + 68,
      };
    }
    case "queue":
      return {
        width: Math.max(300, Math.max(3, struct.items.length) * (CELL_WIDTH + CELL_GAP) + 120),
        height: 150,
      };
    case "tree": {
      const count = Object.keys(struct.nodes).length;
      const depth = Math.max(1,treeInfo(struct).height+1);
      return {
        width: Math.max(240, count * 84),
        height: depth * 96 + 70,
      };
    }
    case "graph": {
      const n = Object.keys(struct.nodes).length;
      const r = n <= 2 ? 60 : Math.max(105, Math.min(220, n * 34));
      return {
        width: Math.max(320,r*2+110)+(struct.guide?.showTable?294:0),
        height: Math.max(r*2+110,struct.guide?.showTable?n*29+48:0),
      };
    }
    case "trie": {
      const count = Object.keys(struct.nodes).length;
      return {
        width: Math.max(220, count * 68),
        height: Math.max(180, Math.ceil(Math.log2(count + 1)) * 90 + 60),
      };
    }
    case "dp_table":
      return {
        width: Math.max(200, struct.cols * 58 + 40),
        height: struct.rows * 44 + 70,
      };
    case "hashmap":
      return {
        width: struct.variant === "set" ? Math.max(180, Math.min(420, struct.entries.length * 70)) : 200,
        height: Math.max(70, (struct.variant === "set" ? Math.ceil(Math.max(1, struct.entries.length) / 5) * 44 : Math.max(1, struct.entries.length) * 38) + 46),
      };
    case "call_stack":
      return {
        width: struct.showTree===false?244:640+20*Math.max(0,...(struct.calls??[]).map(c=>c.depth)),
        height: Math.max(76,struct.showTree===false?0:(struct.calls?.length??0)*34+20, Math.max(1, struct.frames.length) * 46 + 44),
      };
  }
}

export function computeStructureOrigins(
  state: DsaNotebookState,
  layoutOverrides: DsaLayoutOverrides = {},
): Map<string, { originX: number; originY: number }> {
  const origins = new Map<string, { originX: number; originY: number }>();
  const structures = Object.values(state.structures);
  // Free-form nodes and manually positioned structures share the same scene.
  // Reserve their bounds before placing automatic rows and the side column.
  const occupied: BoxBounds[] = Object.values(state.nodes ?? {}).map(node => {
    const { width, height } = getFreeformNodeDimensions(node);
    // A circular return edge and a below-node pointer extend beyond the cell.
    const list = node.kind === "list_node" || node.kind === "doubly_list_node";
    return { x: node.x, y: node.y, width, height: height + (list ? 80 : 0) };
  });
  for (const structure of structures) {
    const override = layoutOverrides[structure.id] ?? state.bundleOrigins?.[structure.id];
    if (override) {
      origins.set(structure.id, override);
      occupied.push({
        x: override.originX, y: override.originY, ...estimateStructureSize(structure),
      });
    }
  }

  occupied.sort((a, b) => a.y - b.y);
  let cursorY = ARRAY_START_Y;
  let sideCursorY = ARRAY_START_Y;
  const primaryWidth = structures.reduce((width, struct, index) =>
    index && (struct.kind === "hashmap" || struct.kind === "call_stack")
      ? width : Math.max(width, estimateStructureSize(struct).width), 320);

  structures.forEach((struct, index) => {
    if (origins.has(struct.id)) return;
    const side = index > 0 && (struct.kind === "hashmap" || struct.kind === "call_stack");
    const x = side ? ARRAY_START_X + primaryWidth + 64 : ARRAY_START_X;
    const { width, height } = estimateStructureSize(struct);
    let y = side ? sideCursorY : cursorY;
    const clearance = struct.kind==="dp_table"&&struct.guide?130:102;
    for (const box of occupied) {
      if (x >= box.x + box.width + 20 || x + width + 20 <= box.x) continue;
      if (y - clearance < box.y + box.height && y + height + 24 > box.y) {
        y = box.y + box.height + clearance;
      }
    }
    origins.set(struct.id, { originX: x, originY: y });
    occupied.push({ x, y, width, height });
    const bands=Object.values(state.windows??{}).filter(w=>w.structureId===struct.id).length;
    const below=Object.values(state.pointers).some(p=>p.targetStructureId===struct.id&&p.placement==="below");
    const nextGap=height+110+(struct.kind==="array"?28*bands:0)+(below?64:0);
    if (side) sideCursorY = y + nextGap;
    else cursorY = y + nextGap;
  });

  return origins;
}

function renderPointersForStructure(
  structure: DsaStructure,
  originX: number,
  originY: number,
  pointers: DsaPointer[],
  cellGeomByElementId: Map<string, CellGeometry>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const boundGroups = new Map<string, DsaPointer[]>();
  const detached: DsaPointer[] = [];

  for (const ptr of pointers) {
    if (!ptr.targetElementId || Boolean(ptr.detachedReason)) {
      detached.push(ptr);
      continue;
    }
    const groupKey = `${ptr.targetElementId}:${ptr.placement}`;
    const list = boundGroups.get(groupKey) || [];
    list.push(ptr);
    boundGroups.set(groupKey, list);
  }

  for (const group of boundGroups.values()) {
    group.forEach((ptr, slotIdx) => {
      const geom = ptr.targetElementId
        ? cellGeomByElementId.get(ptr.targetElementId)
        : undefined;
      if (!geom) return;

      const temp=/^temp(?:orary)?\d*$/i.test(ptr.name);
      const labelTextEl = createCenteredText(
        {
          text: ptr.name,
          fontSize: 13,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor:temp?"#92400e":ptr.color || PALETTE.purple600,
        },
        0,
        0,
      );
      const pillW = Math.max(30, Math.ceil(labelTextEl.width) + 16);
      const pillH = 24;
      const spread = (slotIdx - (group.length - 1) / 2) * (pillW + 8);
      const anchorX = geom.x + geom.width / 2 + spread;
      const stroke = temp?"#b45309":ptr.color || PALETTE.purple600;
      const groupId = `ptr_${ptr.id}-group`;

      if (ptr.placement === "above") {
        const pillCenterY = geom.y - 54;
        const arrowStartY = pillCenterY + pillH / 2 + 2;
        const arrowTargetY = geom.y - 6;

        const prim = createPointer({
          id: `ptr_${ptr.id}`,
          x: anchorX,
          y: arrowStartY,
          targetX: anchorX,
          targetY: arrowTargetY,
          label: ptr.name,
          highlight: "target",
          placement: "above",
        });

        const badgeRect = newElement({
          type: "rectangle",
          x: Math.round(anchorX - pillW / 2),
          y: Math.round(pillCenterY - pillH / 2),
          width: pillW,
          height: pillH,
          strokeColor: stroke,
          backgroundColor:temp?"#fef3c7":PALETTE.purple50,
          fillStyle: "solid",
          strokeWidth: 1.5,
          roughness: 0,
          roundness: { type: 3 },
          groupIds: [groupId],
        });

        const badgeLabel = createCenteredText(
          {
            text: ptr.name,
            fontSize: 13,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: stroke,
            groupIds: [groupId],
          },
          anchorX,
          pillCenterY,
        );

        const arrowEl = prim.allElements.find((e) => e.type === "arrow");
        elements.push(
          stampDsaElement(badgeRect, {
            dsaKey: `pointer:${ptr.id}:badge_rect`,
            dsaKind: "pointer",
            dsaPointerId: ptr.id,
            dsaPointerName: ptr.name,
            dsaStructureId: ptr.targetStructureId,
            dsaElementId: ptr.targetElementId,
            dsaIndex: ptr.targetIndex,
            dsaSubRole: "badge_rect",
          }),
          stampDsaElement(badgeLabel, {
            dsaKey: `pointer:${ptr.id}:label`,
            dsaKind: "pointer",
            dsaPointerId: ptr.id,
            dsaPointerName: ptr.name,
            dsaStructureId: ptr.targetStructureId,
            dsaElementId: ptr.targetElementId,
            dsaIndex: ptr.targetIndex,
            dsaSubRole: "label",
          }),
        );
        if (arrowEl) {
          elements.push(
            stampDsaElement(
              newElementWith(arrowEl, { strokeColor: stroke, groupIds: [groupId] }),
              {
                dsaKey: `pointer:${ptr.id}:arrow`,
                dsaKind: "pointer",
                dsaPointerId: ptr.id,
                dsaPointerName: ptr.name,
                dsaStructureId: ptr.targetStructureId,
                dsaElementId: ptr.targetElementId,
                dsaIndex: ptr.targetIndex,
                dsaSubRole: "arrow",
              },
            ),
          );
        }

        occupiedBoxes.push({
          x: badgeRect.x,
          y: badgeRect.y,
          width: pillW,
          height: arrowTargetY - badgeRect.y,
        });
      } else {
        const arrowTargetY = geom.y + geom.height + 28;
        const arrowStartY = geom.y + geom.height + 58;
        const pillCenterY = arrowStartY + pillH / 2 + 4;

        const prim = createPointer({
          id: `ptr_${ptr.id}`,
          x: anchorX,
          y: arrowStartY,
          targetX: anchorX,
          targetY: arrowTargetY,
          label: ptr.name,
          highlight: "target",
          placement: "below",
        });

        const badgeRect = newElement({
          type: "rectangle",
          x: Math.round(anchorX - pillW / 2),
          y: Math.round(pillCenterY - pillH / 2),
          width: pillW,
          height: pillH,
          strokeColor: stroke,
          backgroundColor:temp?"#fef3c7":PALETTE.purple50,
          fillStyle: "solid",
          strokeWidth: 1.5,
          roughness: 0,
          roundness: { type: 3 },
          groupIds: [groupId],
        });

        const badgeLabel = createCenteredText(
          {
            text: ptr.name,
            fontSize: 13,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: stroke,
            groupIds: [groupId],
          },
          anchorX,
          pillCenterY,
        );

        const arrowEl = prim.allElements.find((e) => e.type === "arrow");
        elements.push(
          stampDsaElement(badgeRect, {
            dsaKey: `pointer:${ptr.id}:badge_rect`,
            dsaKind: "pointer",
            dsaPointerId: ptr.id,
            dsaPointerName: ptr.name,
            dsaStructureId: ptr.targetStructureId,
            dsaElementId: ptr.targetElementId,
            dsaIndex: ptr.targetIndex,
            dsaSubRole: "badge_rect",
          }),
          stampDsaElement(badgeLabel, {
            dsaKey: `pointer:${ptr.id}:label`,
            dsaKind: "pointer",
            dsaPointerId: ptr.id,
            dsaPointerName: ptr.name,
            dsaStructureId: ptr.targetStructureId,
            dsaElementId: ptr.targetElementId,
            dsaIndex: ptr.targetIndex,
            dsaSubRole: "label",
          }),
        );
        if (arrowEl) {
          elements.push(
            stampDsaElement(
              newElementWith(arrowEl, { strokeColor: stroke, groupIds: [groupId] }),
              {
                dsaKey: `pointer:${ptr.id}:arrow`,
                dsaKind: "pointer",
                dsaPointerId: ptr.id,
                dsaPointerName: ptr.name,
                dsaStructureId: ptr.targetStructureId,
                dsaElementId: ptr.targetElementId,
                dsaIndex: ptr.targetIndex,
                dsaSubRole: "arrow",
              },
            ),
          );
        }

        occupiedBoxes.push({
          x: badgeRect.x,
          y: arrowTargetY,
          width: pillW,
          height: badgeRect.y + pillH - arrowTargetY,
        });
      }
    });
  }

  // Render detached & intentional null pointers visibly while staying inside the viewport
  const isCanvasDummy = structure.id === "__canvas__";
  const estRight = isCanvasDummy
    ? originX
    : originX + estimateStructureSize(structure).width + 28;
  detached.forEach((ptr, idx) => {
    const isIntentionalNull = ptr.targetKind === "null" && !ptr.detachedReason;
    const strokeCol = isIntentionalNull
      ? ptr.color || PALETTE.purple600
      : PALETTE.rose500;
    const textCol = isIntentionalNull
      ? ptr.color || PALETTE.purple600
      : PALETTE.rose600;
    const fillCol = isIntentionalNull ? PALETTE.slate50 : PALETTE.rose50;
    const labelStr = `${ptr.name} -> null`;
    const measured = createCenteredText(
      {
        text: labelStr,
        fontSize: 12.5,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: textCol,
      },
      0,
      0,
    );
    const badgeW = Math.max(114, Math.ceil(measured.width) + 24);
    const badgeH = 28;

    // For intentional canvas null pointers, place neatly near originX; for detached structure pointers, place beside structure
    let badgeX = isCanvasDummy ? originX + idx * (badgeW + 12) : estRight;
    let badgeY = isCanvasDummy ? originY : originY + idx * 40;
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate: BoxBounds = {
        x: badgeX,
        y: badgeY,
        width: badgeW,
        height: badgeH,
      };
      if (!occupiedBoxes.some((b) => boxesOverlap(candidate, b, 10))) {
        break;
      }
      if (attempt < 6) {
        badgeY += 40;
      } else if (attempt === 6) {
        badgeX = originX;
        badgeY = Math.max(110, originY - 136);
      } else {
        badgeX += badgeW + 14;
      }
    }

    occupiedBoxes.push({
      x: badgeX,
      y: badgeY,
      width: badgeW,
      height: badgeH,
    });

    const groupId = `ptr_detached_${ptr.id}`;
    const box = newElement({
      type: "rectangle",
      x: badgeX,
      y: badgeY,
      width: badgeW,
      height: badgeH,
      strokeColor: strokeCol,
      backgroundColor: fillCol,
      fillStyle: "solid",
      strokeWidth: 1.5,
      strokeStyle: "dashed",
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const text = createCenteredText(
      {
        text: labelStr,
        fontSize: 12.5,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: textCol,
        groupIds: [groupId],
      },
      badgeX + badgeW / 2,
      badgeY + badgeH / 2,
    );
    elements.push(
      stampDsaElement(box, {
        dsaKey: `pointer_detached:${ptr.id}:rect`,
        dsaKind: "pointer",
        dsaPointerId: ptr.id,
        dsaPointerName: ptr.name,
        dsaStructureId: ptr.targetStructureId,
        dsaSubRole: "detached_rect",
      }),
      stampDsaElement(text, {
        dsaKey: `pointer_detached:${ptr.id}:label`,
        dsaKind: "pointer",
        dsaPointerId: ptr.id,
        dsaPointerName: ptr.name,
        dsaStructureId: ptr.targetStructureId,
        dsaSubRole: "detached_label",
      }),
    );
  });

  return elements;
}

export function renderDsaStateToElements(
  state: DsaNotebookState,
  layoutOverrides: DsaLayoutOverrides = {},
  userElements: readonly ExcalidrawElement[] = [],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const cellGeomByElementId = new Map<string, CellGeometry>();
  const rectByKey = new Map<string, ExcalidrawElement>();
  const occupiedBoxes: BoxBounds[] = userElements
    .filter((e) => !e.isDeleted)
    .map((e) => ({
      x: e.x,
      y: e.y,
      width: Math.max(e.width, 40),
      height: Math.max(e.height, 24),
    }));

  const structures = Object.values(state.structures);
  const origins = computeStructureOrigins(state, layoutOverrides);
  let maxBottomY = ARRAY_START_Y;
  let hasBelowPointers = false;
  for (const ptr of Object.values(state.pointers)) {
    if (ptr.placement === "below" && ptr.targetElementId && !ptr.detachedReason) {
      hasBelowPointers = true;
    }
  }

  structures.forEach((structure) => {
    const origin = origins.get(structure.id) ?? {
      originX: ARRAY_START_X,
      originY: ARRAY_START_Y,
    };
    const { originX, originY } = origin;

    let structEls: ExcalidrawElement[] = [];
    switch (structure.kind) {
      case "array":
        structEls = renderArrayStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "linked_list":
        structEls = renderLinkedListStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "stack":
        structEls = renderStackStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "queue":
        structEls = renderQueueStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "tree":
        structEls = renderTreeStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "graph":
        structEls = renderGraphStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "trie":
        structEls = renderTrieStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "dp_table":
        structEls = renderDpTableStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "hashmap":
        structEls = renderHashMapStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "call_stack":
        structEls = renderCallStackStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
    }
    elements.push(...structEls);
    const guide=renderGuide(structure,state,originX,originY,cellGeomByElementId,{x:originX,y:originY,...estimateStructureSize(structure)});
    elements.push(...guide);
    occupiedBoxes.push(...guide);

    const attachedPointers = Object.values(state.pointers).filter(
      (p) => p.targetStructureId === structure.id,
    );
    const pointerEls = renderPointersForStructure(
      structure,
      originX,
      originY,
      attachedPointers,
      cellGeomByElementId,
      occupiedBoxes,
    );
    elements.push(...pointerEls);

    const windowCount = Object.values(state.windows ?? {}).filter(
      w => w.structureId === structure.id,
    ).length;
    const arrayFooter = (hasBelowPointers ? (windowCount?132:104) : windowCount ? 68 : 48)
      + Math.max(0, windowCount - 1) * 28;
    const est = estimateStructureSize(structure);
    // Only main-column structures push down the primary variable row when side-column aux structures sit to the right
    const isInMainColumn = originX <= ARRAY_START_X + 260;
    if (isInMainColumn) {
      maxBottomY = Math.max(
        maxBottomY,
        originY +
          (structure.kind === "array"
            ? CELL_HEIGHT + arrayFooter
            : est.height + (hasBelowPointers ? 56 : 16)),
      );
    }
  });

  // Render free-form building-block nodes & edges, plus pointers attached to them
  const freeformEls = renderFreeformNodesAndEdges(
    state,
    cellGeomByElementId,
    rectByKey,
    occupiedBoxes,
  );
  elements.push(...freeformEls);

  const canvasNodePointers = Object.values(state.pointers).filter(
    (p) =>
      p.targetKind === "node" ||
      p.targetKind === "null" ||
      p.targetStructureId === "__canvas__",
  );
  for (const n of Object.values(state.nodes ?? {})) {
    maxBottomY = Math.max(maxBottomY, n.y + 104);
  }
  if (canvasNodePointers.length > 0) {
    const dummyAnchor: ArrayStructure = {
      kind: "array",
      id: "__canvas__",
      elements: [],
      createdAt: 0,
      updatedAt: 0,
    };
    const hasNullCanvasPtrs = canvasNodePointers.some(
      (p) => !p.targetElementId || Boolean(p.detachedReason),
    );
    elements.push(
      ...renderPointersForStructure(
        dummyAnchor,
        ARRAY_START_X,
        maxBottomY + 6,
        canvasNodePointers,
        cellGeomByElementId,
        occupiedBoxes,
      ),
    );
    if (hasNullCanvasPtrs) {
      maxBottomY += 46;
    }
  }

  // Render Variables (Wrapped Multi-Row Grid of Literal & Live Reactive Formula Cards)
  const variables = Object.values(state.variables);
  const varsOrigin = layoutOverrides.__variables__ ?? {
    originX: ARRAY_START_X,
    originY:
      structures.length > 0 || Object.keys(state.nodes ?? {}).length > 0
        ? maxBottomY + 24
        : ARRAY_START_Y,
  };

  let varCursorX = varsOrigin.originX;
  let varCursorY = varsOrigin.originY;
  let varsBottomY = varsOrigin.originY;
  variables.forEach((variable) => {
    const headerText = variable.expression
      ? `${variable.name} = ${variable.expression}`
      : variable.name;
    const cardW = Math.max(VARIABLE_WIDTH, Math.ceil(headerText.length * 8.2) + 34);
    const pinnedOverride = layoutOverrides[variableLayoutKey(variable.name)];
    if (
      varCursorX > varsOrigin.originX &&
      varCursorX + cardW > varsOrigin.originX + VARIABLE_MAX_ROW_WIDTH
    ) {
      varCursorX = varsOrigin.originX;
      varCursorY += VARIABLE_HEIGHT + VARIABLE_GAP;
    }
    const slotX = varCursorX;
    const slotY = varCursorY;
    varCursorX += cardW + VARIABLE_GAP;

    const vx = pinnedOverride ? pinnedOverride.originX : slotX;
    const vy = pinnedOverride ? pinnedOverride.originY : slotY;
    varsBottomY = Math.max(varsBottomY, vy + VARIABLE_HEIGHT);
    const groupId = `var_group_${variable.name}`;
    const isAssertion = Boolean(variable.isAssertion);
    const assertionPass = isAssertion && !variable.evaluationError && Boolean(variable.value);
    const styleTokens = variable.evaluationError
      ? {
          stroke: PALETTE.rose500,
          fill: PALETTE.rose50,
          textPrimary: PALETTE.rose600,
          strokeWidth: 1.8,
        }
      : isAssertion
        ? assertionPass
          ? {
              stroke: PALETTE.emerald500,
              fill: PALETTE.emerald50,
              textPrimary: PALETTE.emerald600,
              strokeWidth: 2,
            }
          : {
              stroke: PALETTE.rose500,
              fill: PALETTE.rose50,
              textPrimary: PALETTE.rose600,
              strokeWidth: 1.8,
            }
        : mapSemanticStateToNodeTokens(variable.highlight);

    const rect = newElement({
      type: "rectangle",
      x: vx,
      y: vy,
      width: cardW,
      height: VARIABLE_HEIGHT,
      strokeColor: styleTokens.stroke,
      backgroundColor: styleTokens.fill,
      fillStyle: "solid",
      strokeWidth: styleTokens.strokeWidth,
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const nameText = createCenteredText(
      {
        text: headerText,
        fontSize: 11.5,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: variable.evaluationError
          ? PALETTE.rose600
          : isAssertion
            ? assertionPass
              ? PALETTE.emerald600
              : PALETTE.rose600
            : PALETTE.slate500,
        groupIds: [groupId],
      },
      vx + cardW / 2,
      vy + 17,
    );
    const valStr = variable.evaluationError
      ? "ERR"
      : isAssertion
        ? assertionPass
          ? "✓ PASS"
          : "✗ FAIL"
        : variable.isGoal
          ? variable.value ? (variable.name === "done" ? "Done" : "Found") : variable.name === "done" ? "In progress" : "Searching"
        : variable.value === null
          ? "null"
          : String(variable.value);
    const valueText = createCenteredText(
      {
        text: valStr,
        fontSize: 18,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: styleTokens.textPrimary,
        groupIds: [groupId],
      },
      vx + cardW / 2,
      vy + 41,
    );

    const stampedRect = stampDsaElement(rect, {
      dsaKey: `variable:${variable.name}:rect`,
      dsaKind: "variable",
      dsaVariableName: variable.name,
      dsaSubRole: "rect",
      dsaValue: variable.value,
      dsaExpectedX: Math.round(vx),
      dsaExpectedY: Math.round(vy),
    });
    rectByKey.set(`var:${variable.name}`, stampedRect);
    occupiedBoxes.push({
      x: vx,
      y: vy,
      width: cardW,
      height: VARIABLE_HEIGHT,
    });

    elements.push(
      stampedRect,
      stampDsaElement(nameText, {
        dsaKey: `variable:${variable.name}:name`,
        dsaKind: "variable",
        dsaVariableName: variable.name,
        dsaSubRole: "name",
      }),
      stampDsaElement(valueText, {
        dsaKey: `variable:${variable.name}:value`,
        dsaKind: "variable",
        dsaVariableName: variable.name,
        dsaSubRole: "value",
        dsaValue: variable.value,
      }),
    );
  });

  // Render Comparisons (perimeter-routed arrows + dynamically sized badge)
  const cmpOriginY =
    variables.length > 0
      ? varsBottomY + 28
      : maxBottomY + 28;

  state.comparisons.forEach((cmp, idx) => {
    const resolveRect = (op: ComparisonOperandResolved) =>
      op.kind === "array_element" || op.kind === "structure_node"
        ? rectByKey.get(`el:${op.elementId}`)
        : rectByKey.get(`var:${op.variableName}`);

    const leftRect = resolveRect(cmp.left);
    const rightRect = resolveRect(cmp.right);

    if (leftRect && rightRect) {
      const leftBottomClear =
        leftRect.customData?.dsaKind === "array_cell"
          ? leftRect.y + leftRect.height + 26
          : leftRect.y + leftRect.height + 6;
      const rightTopClear = rightRect.y - 6;

      let startX = leftRect.x + leftRect.width / 2;
      let startY = leftBottomClear;
      let points: LocalPoint[];

      if (Math.abs(leftRect.y - rightRect.y) < 20) {
        // Same row (e.g. comparing two array elements): route cleanly beneath index labels
        const endX = rightRect.x + rightRect.width / 2;
        const dipY = Math.max(leftBottomClear, rightRect.y + rightRect.height + 26) + 20;
        points = [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(0, dipY - startY),
          pointFrom<LocalPoint>(endX - startX, dipY - startY),
          pointFrom<LocalPoint>(endX - startX, 0),
        ];
      } else if (leftRect.y < rightRect.y) {
        // Left is above right (e.g. array cell -> variable card below)
        const endX = rightRect.x + rightRect.width / 2;
        const endY = rightTopClear;
        points = [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(endX - startX, endY - startY),
        ];
      } else {
        // Left is below right
        startY = leftRect.y - 6;
        const endX = rightRect.x + rightRect.width / 2;
        const endY =
          rightRect.customData?.dsaKind === "array_cell"
            ? rightRect.y + rightRect.height + 26
            : rightRect.y + rightRect.height + 6;
        points = [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(endX - startX, endY - startY),
        ];
      }

      const arrowStroke =
        cmp.result === true
          ? PALETTE.green600
          : cmp.result === false
            ? PALETTE.rose600
            : PALETTE.indigo500;

      const arrow = newArrowElement({
        type: "arrow",
        x: startX,
        y: startY,
        width: 1,
        height: 1,
        points,
        startArrowhead: null,
        endArrowhead: "arrow",
        strokeColor: arrowStroke,
        strokeStyle: "dashed",
        strokeWidth: 2,
        roughness: 0,
      });
      elements.push(
        stampDsaElement(arrow, {
          dsaKey: `comparison:${cmp.id}:arrow`,
          dsaKind: "comparison",
          dsaComparisonId: cmp.id,
          dsaSubRole: "arrow",
        }),
      );
    }

    const badgeText = cmp.label ? `${cmp.label}: ${cmp.summary}` : cmp.summary;
    const badgeColor =
      cmp.result === true
        ? {
            stroke: PALETTE.green500,
            fill: PALETTE.green50,
            text: PALETTE.green600,
          }
        : cmp.result === false
          ? {
              stroke: PALETTE.rose500,
              fill: PALETTE.rose50,
              text: PALETTE.rose600,
            }
          : {
              stroke: PALETTE.indigo500,
              fill: PALETTE.indigo50,
              text: PALETTE.indigo600,
            };

    const probeLabel = createCenteredText(
      {
        text: badgeText,
        fontSize: 13,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: badgeColor.text,
      },
      0,
      0,
    );
    const measuredTextW =
      probeLabel.width > 0 ? probeLabel.width : badgeText.length * 8.4;
    const badgeWidth = Math.max(240, Math.ceil(measuredTextW) + 38);
    const badgeHeight = Math.max(40, Math.ceil(probeLabel.height || 18) + 20);
    const badgeX = ARRAY_START_X;
    const badgeY = cmpOriginY + idx * (badgeHeight + 12);
    const groupId = `cmp_group_${cmp.id}`;

    const badgeRect = newElement({
      type: "rectangle",
      x: badgeX,
      y: badgeY,
      width: badgeWidth,
      height: badgeHeight,
      strokeColor: badgeColor.stroke,
      backgroundColor: badgeColor.fill,
      fillStyle: "solid",
      strokeWidth: 1.5,
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const badgeLabel = createCenteredText(
      {
        text: badgeText,
        fontSize: 13,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: badgeColor.text,
        groupIds: [groupId],
      },
      badgeX + badgeWidth / 2,
      badgeY + badgeHeight / 2,
    );
    elements.push(
      stampDsaElement(badgeRect, {
        dsaKey: `comparison:${cmp.id}:rect`,
        dsaKind: "comparison",
        dsaComparisonId: cmp.id,
        dsaSubRole: "rect",
      }),
      stampDsaElement(badgeLabel, {
        dsaKey: `comparison:${cmp.id}:label`,
        dsaKind: "comparison",
        dsaComparisonId: cmp.id,
        dsaSubRole: "label",
      }),
    );
  });

  return elements;
}

export function reconcileDsaCanvas(
  state: DsaNotebookState,
  currentElements: readonly ExcalidrawElement[],
  layoutOverrides: DsaLayoutOverrides = {},
): ExcalidrawElement[] {
  const preservedUserElements: ExcalidrawElement[] = [];
  const existingDsaByKey = new Map<string, ExcalidrawElement>();

  for (const el of currentElements) {
    if (el.isDeleted) continue;
    if (el.customData?.isDsaMcp) {
      const key = el.customData?.dsaKey as string | undefined;
      if (key) {
        existingDsaByKey.set(key, el);
      }
    } else {
      preservedUserElements.push(el);
    }
  }

  const freshDsaElements = renderDsaStateToElements(
    state,
    layoutOverrides,
    preservedUserElements,
  );
  const reconciledDsa = freshDsaElements.map((fresh) => {
    const key = fresh.customData?.dsaKey as string | undefined;
    const prev = key ? existingDsaByKey.get(key) : undefined;
    if (!prev || prev.type !== fresh.type) {
      return fresh;
    }

    const patch: Record<string, unknown> = {
      x: fresh.x,
      y: fresh.y,
      width: fresh.width,
      height: fresh.height,
      strokeColor: fresh.strokeColor,
      backgroundColor: fresh.backgroundColor,
      strokeWidth: fresh.strokeWidth,
      strokeStyle: fresh.strokeStyle,
      fillStyle: fresh.fillStyle,
      groupIds: fresh.groupIds,
      roundness: fresh.roundness,
      customData: fresh.customData,
    };
    if (fresh.type === "text") {
      patch.text = (fresh as ExcalidrawTextElement).text;
      patch.originalText = (fresh as ExcalidrawTextElement).originalText;
      patch.fontSize = (fresh as ExcalidrawTextElement).fontSize;
    }
    if (fresh.type === "arrow") {
      patch.points = (fresh as any).points;
      patch.startArrowhead = (fresh as any).startArrowhead;
      patch.endArrowhead = (fresh as any).endArrowhead;
    }

    return newElementWith(prev, patch as any);
  });

  return syncInvalidIndices([
    ...preservedUserElements,
    ...reconciledDsa,
  ]) as ExcalidrawElement[];
}

export interface ManualCanvasDetectionResult {
  hasSemanticUpdates: boolean;
  needsLocalReconcile: boolean;
  syncPayload: UserCanvasSyncPayload;
}

export function detectManualCanvasEdits(params: {
  prevElements: readonly ExcalidrawElement[];
  currentElements: readonly ExcalidrawElement[];
  selectedElementIds?: Record<string, boolean> | null;
  currentState: DsaNotebookState | null;
  layoutOverrides: DsaLayoutOverrides;
}): ManualCanvasDetectionResult {
  const {
    prevElements,
    currentElements,
    selectedElementIds,
    currentState,
    layoutOverrides,
  } = params;

  const prevById = new Map(prevElements.map((e) => [e.id, e]));
  const syncPayload: UserCanvasSyncPayload = {};
  let hasSemanticUpdates = false;
  let needsLocalReconcile = false;

  const movedArrayOrigins = new Map<string, { originX: number; originY: number }>();
  const movedVarOrigins = new Map<string, { originX: number; originY: number }>();

  const elementValueEdits: NonNullable<UserCanvasSyncPayload["elementValueEdits"]> =
    [];
  const variableValueEdits: NonNullable<
    UserCanvasSyncPayload["variableValueEdits"]
  > = [];
  const structureLabelEdits: NonNullable<
    UserCanvasSyncPayload["structureLabelEdits"]
  > = [];

  const structuresList = currentState ? Object.values(currentState.structures) : [];
  const expectedOrigins = currentState
    ? computeStructureOrigins(currentState, layoutOverrides)
    : new Map<string, { originX: number; originY: number }>();

  const VALUE_EDITABLE_KINDS = new Set([
    "array_cell",
    "linked_list_node",
    "stack_item",
    "queue_item",
    "tree_node",
    "dp_cell",
  ]);
  const STRUCTURE_ELEMENT_KINDS = new Set([
    "array_cell",
    "linked_list_node",
    "stack_item",
    "stack_frame",
    "queue_item",
    "queue_frame",
    "tree_node",
    "trie_node",
    "dp_cell",
    "hashmap_entry",
    "call_frame",
    "graph_node",
  ]);
  const nodePositionEdits: NonNullable<UserCanvasSyncPayload["nodePositionEdits"]> = [];
  const nodeValueEdits: NonNullable<UserCanvasSyncPayload["nodeValueEdits"]> = [];
  const pointerMoves: NonNullable<UserCanvasSyncPayload["pointerMoves"]> = [];

  // Pre-collect drop target boxes for pointer drag-to-rebind
  const pointerDropTargets: Array<{
    cx: number;
    cy: number;
    x: number;
    y: number;
    width: number;
    height: number;
    targetKind: "structure" | "node";
    structureId?: string;
    elementId: string;
    index?: number;
  }> = [];
  for (const el of currentElements) {
    if (el.isDeleted || !el.customData?.isDsaMcp) continue;
    if (el.customData.dsaSubRole !== "rect") continue;
    const dk = String(el.customData.dsaKind || "");
    if (dk === "canvas_node" && el.customData.dsaNodeId) {
      pointerDropTargets.push({
        cx: el.x + el.width / 2,
        cy: el.y + el.height / 2,
        x: el.x,
        y: el.y,
        width: el.width,
        height: el.height,
        targetKind: "node",
        elementId: String(el.customData.dsaNodeId),
      });
    } else if (
      (dk === "array_cell" ||
        dk === "linked_list_node" ||
        dk === "stack_item" ||
        dk === "queue_item" ||
        dk === "tree_node" ||
        dk === "graph_node") &&
      el.customData.dsaStructureId &&
      el.customData.dsaElementId
    ) {
      pointerDropTargets.push({
        cx: el.x + el.width / 2,
        cy: el.y + el.height / 2,
        x: el.x,
        y: el.y,
        width: el.width,
        height: el.height,
        targetKind: "structure",
        structureId: String(el.customData.dsaStructureId),
        elementId: String(el.customData.dsaElementId),
        index:
          el.customData.dsaIndex !== undefined
            ? Number(el.customData.dsaIndex)
            : undefined,
      });
    }
  }

  for (const el of currentElements) {
    if (el.isDeleted || !el.customData?.isDsaMcp) continue;
    const prev = prevById.get(el.id);

    const dsaKind = String(el.customData.dsaKind || "");
    const isArrayCellRect =
      dsaKind === "array_cell" && el.customData.dsaSubRole === "rect";
    const isGenericAnchor = Boolean(el.customData.dsaIsAnchor);

    if (
      (isArrayCellRect || isGenericAnchor) &&
      currentState &&
      el.customData.dsaStructureId
    ) {
      const structId = String(el.customData.dsaStructureId);
      const offsetX = Number(el.customData.dsaAnchorOffsetX ?? 0);
      const offsetY = Number(el.customData.dsaAnchorOffsetY ?? 0);
      const expectedOrigin = expectedOrigins.get(structId) ?? {
        originX: ARRAY_START_X,
        originY: ARRAY_START_Y,
      };
      const nextOriginX = Math.round(el.x - offsetX);
      const nextOriginY = Math.round(el.y - offsetY);
      if (
        Math.abs(nextOriginX - expectedOrigin.originX) > 1 ||
        Math.abs(nextOriginY - expectedOrigin.originY) > 1
      ) {
        if (!movedArrayOrigins.has(structId)) {
          movedArrayOrigins.set(structId, {
            originX: nextOriginX,
            originY: nextOriginY,
          });
        }
      }
    }

    // Drag-to-rebind pointer detection
    if (
      dsaKind === "pointer" &&
      (el.customData.dsaSubRole === "badge_rect" ||
        el.customData.dsaSubRole === "detached_rect") &&
      el.customData.dsaPointerId &&
      prev &&
      currentState
    ) {
      const movedDist = Math.hypot(el.x - prev.x, el.y - prev.y);
      if (movedDist > 16) {
        const pointerId = String(el.customData.dsaPointerId);
        // Probe center (and slightly below badge_rect where the arrow tip points)
        const probeX = el.x + el.width / 2;
        const probeY =
          el.customData.dsaSubRole === "badge_rect"
            ? el.y + el.height + 28
            : el.y + el.height / 2;
        let bestTarget: (typeof pointerDropTargets)[number] | null = null;
        let bestScore = Infinity;
        for (const t of pointerDropTargets) {
          const inPaddedBox =
            probeX >= t.x - 28 &&
            probeX <= t.x + t.width + 28 &&
            probeY >= t.y - 44 &&
            probeY <= t.y + t.height + 44;
          const dist = Math.hypot(probeX - t.cx, probeY - t.cy);
          const distDirect = Math.hypot(
            el.x + el.width / 2 - t.cx,
            el.y + el.height / 2 - t.cy,
          );
          const score = Math.min(dist, distDirect);
          if ((inPaddedBox || score < 90) && score < bestScore) {
            bestScore = score;
            bestTarget = t;
          }
        }
        if (bestTarget) {
          pointerMoves.push({
            pointerId,
            targetKind: bestTarget.targetKind,
            structureId: bestTarget.structureId,
            elementId: bestTarget.elementId,
            index: bestTarget.index ?? null,
          });
          needsLocalReconcile = true;
        } else {
          // Snap pointer cleanly back to its bound target so visual & logical never desync
          needsLocalReconcile = true;
        }
      }
    }

    if (
      el.customData.dsaKind === "variable" &&
      el.customData.dsaSubRole === "rect" &&
      el.customData.dsaVariableName &&
      currentState
    ) {
      // Compare against immutable expected coordinates in customData because
      // Excalidraw mutates el.x / el.y in place during drags (prev === el).
      const expectedX =
        typeof el.customData.dsaExpectedX === "number"
          ? el.customData.dsaExpectedX
          : prev?.x;
      const expectedY =
        typeof el.customData.dsaExpectedY === "number"
          ? el.customData.dsaExpectedY
          : prev?.y;
      if (
        expectedX !== undefined &&
        expectedY !== undefined &&
        (Math.abs(el.x - expectedX) > 1 || Math.abs(el.y - expectedY) > 1)
      ) {
        movedVarOrigins.set(String(el.customData.dsaVariableName), {
          originX: Math.round(el.x),
          originY: Math.round(el.y),
        });
      }
    }

    if (
      el.type === "text" &&
      el.customData.dsaSubRole === "title" &&
      el.customData.dsaStructureId &&
      currentState
    ) {
      const currentText = (el as ExcalidrawTextElement).text.replace(/\r?\n/g, " ");
      const prevText =
        prev && prev.type === "text"
          ? (prev as ExcalidrawTextElement).text.replace(/\r?\n/g, " ")
          : currentText;
      if (currentText !== prevText) {
        const cleanLabel = stripStructureTitleSuffix(currentText);
        const structId = String(el.customData.dsaStructureId);
        if (cleanLabel && currentState.structures[structId]) {
          structureLabelEdits.push({
            structureId: structId,
            label: cleanLabel,
          });
        }
      }
    }

    if (
      el.type === "text" &&
      VALUE_EDITABLE_KINDS.has(dsaKind) &&
      el.customData.dsaSubRole === "value" &&
      el.customData.dsaStructureId &&
      el.customData.dsaElementId
    ) {
      const currentText = (el as ExcalidrawTextElement).text.replace(/\r?\n/g, "");
      const prevText =
        prev && prev.type === "text"
          ? (prev as ExcalidrawTextElement).text.replace(/\r?\n/g, "")
          : String(el.customData.dsaValue ?? "");
      if (currentText !== prevText) {
        const structId = String(el.customData.dsaStructureId);
        elementValueEdits.push({
          arrayId: dsaKind === "array_cell" ? structId : undefined,
          structureId: structId,
          elementId: String(el.customData.dsaElementId),
          index:
            el.customData.dsaIndex !== undefined
              ? Number(el.customData.dsaIndex)
              : undefined,
          row:
            el.customData.dsaRow !== undefined
              ? Number(el.customData.dsaRow)
              : undefined,
          col:
            el.customData.dsaCol !== undefined
              ? Number(el.customData.dsaCol)
              : undefined,
          value: currentText,
        });
      }
    }

    // Free-form canvas node drag detection
    if (
      dsaKind === "canvas_node" &&
      el.customData.dsaSubRole === "rect" &&
      el.customData.dsaNodeId &&
      currentState?.nodes?.[String(el.customData.dsaNodeId)]
    ) {
      const nodeId = String(el.customData.dsaNodeId);
      const modelNode = currentState.nodes[nodeId];
      if (Math.abs(el.x - modelNode.x) > 1 || Math.abs(el.y - modelNode.y) > 1) {
        nodePositionEdits.push({
          nodeId,
          x: Math.round(el.x),
          y: Math.round(el.y),
        });
      }
    }

    // Free-form canvas node inline edit detection
    if (
      el.type === "text" &&
      dsaKind === "canvas_node" &&
      el.customData.dsaSubRole === "value" &&
      el.customData.dsaNodeId
    ) {
      const currentText = (el as ExcalidrawTextElement).text.replace(/\r?\n/g, "");
      const prevText =
        prev && prev.type === "text"
          ? (prev as ExcalidrawTextElement).text.replace(/\r?\n/g, "")
          : String(el.customData.dsaValue ?? "");
      if (currentText !== prevText) {
        nodeValueEdits.push({
          nodeId: String(el.customData.dsaNodeId),
          value: currentText,
        });
      }
    }

    if (
      el.type === "text" &&
      dsaKind === "graph_node" &&
      el.customData.dsaSubRole === "label" &&
      el.customData.dsaStructureId &&
      el.customData.dsaElementId
    ) {
      const currentText = (el as ExcalidrawTextElement).text.replace(/\r?\n/g, "");
      const prevText =
        prev && prev.type === "text"
          ? (prev as ExcalidrawTextElement).text.replace(/\r?\n/g, "")
          : String(el.customData.dsaValue ?? "");
      if (currentText !== prevText) {
        elementValueEdits.push({
          structureId: String(el.customData.dsaStructureId),
          elementId: String(el.customData.dsaElementId),
          value: currentText,
        });
      }
    }

    if (
      el.type === "text" &&
      el.customData.dsaKind === "variable" &&
      el.customData.dsaSubRole === "value"
    ) {
      const currentText = (el as ExcalidrawTextElement).text.replace(/\r?\n/g, "");
      const prevText =
        prev && prev.type === "text"
          ? (prev as ExcalidrawTextElement).text.replace(/\r?\n/g, "")
          : String(el.customData.dsaValue ?? "");
      if (currentText !== prevText) {
        variableValueEdits.push({
          name: String(el.customData.dsaVariableName),
          value: currentText,
        });
      }
    }

    if (
      el.type === "text" &&
      el.customData.dsaKind === "variable" &&
      el.customData.dsaSubRole === "name" &&
      el.customData.dsaVariableName
    ) {
      const currentText = (el as ExcalidrawTextElement).text.replace(/\r?\n/g, " ").trim();
      const prevText =
        prev && prev.type === "text"
          ? (prev as ExcalidrawTextElement).text.replace(/\r?\n/g, " ").trim()
          : currentText;
      if (currentText !== prevText) {
        const eqIdx = currentText.indexOf("=");
        if (eqIdx !== -1) {
          const rhs = currentText.slice(eqIdx + 1).trim();
          if (rhs) {
            variableValueEdits.push({
              name: String(el.customData.dsaVariableName),
              value: `= ${rhs}`,
            });
          }
        }
      }
    }
  }

  for (const [arrayId, origin] of movedArrayOrigins.entries()) {
    layoutOverrides[arrayId] = origin;
    needsLocalReconcile = true;
  }

  for (const [varName, origin] of movedVarOrigins.entries()) {
    layoutOverrides[variableLayoutKey(varName)] = origin;
    needsLocalReconcile = true;
  }

  if (structureLabelEdits.length > 0) {
    syncPayload.structureLabelEdits = structureLabelEdits;
    hasSemanticUpdates = true;
    needsLocalReconcile = true;
  }

  if (elementValueEdits.length > 0) {
    syncPayload.elementValueEdits = elementValueEdits;
    hasSemanticUpdates = true;
  }

  if (variableValueEdits.length > 0) {
    syncPayload.variableValueEdits = variableValueEdits;
    hasSemanticUpdates = true;
  }

  if (nodePositionEdits.length > 0) {
    syncPayload.nodePositionEdits = nodePositionEdits;
    hasSemanticUpdates = true;
    needsLocalReconcile = true;
  }

  if (nodeValueEdits.length > 0) {
    syncPayload.nodeValueEdits = nodeValueEdits;
    hasSemanticUpdates = true;
  }

  if (pointerMoves.length > 0) {
    syncPayload.pointerMoves = pointerMoves;
    hasSemanticUpdates = true;
    needsLocalReconcile = true;
  }

  // Detect explicit deletion of entire DSA structures, pointers, or variables
  if (currentState) {
    const prevStructures = new Set<string>();
    const currStructures = new Set<string>();
    const prevPointers = new Set<string>();
    const currPointers = new Set<string>();
    const prevVars = new Set<string>();
    const currVars = new Set<string>();

    for (const el of prevElements) {
      if (el.isDeleted || !el.customData?.isDsaMcp) continue;
      const k = String(el.customData.dsaKind || "");
      if (STRUCTURE_ELEMENT_KINDS.has(k) && el.customData.dsaStructureId) {
        prevStructures.add(String(el.customData.dsaStructureId));
      } else if (k === "pointer" && el.customData.dsaPointerId) {
        prevPointers.add(String(el.customData.dsaPointerId));
      } else if (k === "variable" && el.customData.dsaVariableName) {
        prevVars.add(String(el.customData.dsaVariableName));
      }
    }

    for (const el of currentElements) {
      if (el.isDeleted || !el.customData?.isDsaMcp) continue;
      const k = String(el.customData.dsaKind || "");
      if (STRUCTURE_ELEMENT_KINDS.has(k) && el.customData.dsaStructureId) {
        currStructures.add(String(el.customData.dsaStructureId));
      } else if (k === "pointer" && el.customData.dsaPointerId) {
        currPointers.add(String(el.customData.dsaPointerId));
      } else if (k === "variable" && el.customData.dsaVariableName) {
        currVars.add(String(el.customData.dsaVariableName));
      }
    }

    const deletedStructureIds = Array.from(prevStructures).filter(
      (id) => !currStructures.has(id) && Boolean(currentState.structures[id]),
    );
    const deletedPointerIds = Array.from(prevPointers).filter(
      (id) => !currPointers.has(id) && Boolean(currentState.pointers[id]),
    );
    const deletedVariableNames = Array.from(prevVars).filter(
      (name) => !currVars.has(name) && Boolean(currentState.variables[name]),
    );

    if (deletedStructureIds.length > 0) {
      syncPayload.deletedStructureIds = deletedStructureIds;
      hasSemanticUpdates = true;
    }
    if (deletedPointerIds.length > 0) {
      syncPayload.deletedPointerIds = deletedPointerIds;
      hasSemanticUpdates = true;
    }
    if (deletedVariableNames.length > 0) {
      syncPayload.deletedVariableNames = deletedVariableNames;
      for (const name of deletedVariableNames) {
        delete layoutOverrides[variableLayoutKey(name)];
      }
      hasSemanticUpdates = true;
    }

    const prevNodes = new Set<string>();
    const currNodes = new Set<string>();
    const prevEdges = new Set<string>();
    const currEdges = new Set<string>();
    for (const el of prevElements) {
      if (el.isDeleted || !el.customData?.isDsaMcp) continue;
      if (el.customData.dsaKind === "canvas_node" && el.customData.dsaNodeId) {
        prevNodes.add(String(el.customData.dsaNodeId));
      } else if (el.customData.dsaKind === "canvas_edge" && el.customData.dsaEdgeId) {
        prevEdges.add(String(el.customData.dsaEdgeId));
      }
    }
    for (const el of currentElements) {
      if (el.isDeleted || !el.customData?.isDsaMcp) continue;
      if (el.customData.dsaKind === "canvas_node" && el.customData.dsaNodeId) {
        currNodes.add(String(el.customData.dsaNodeId));
      } else if (el.customData.dsaKind === "canvas_edge" && el.customData.dsaEdgeId) {
        currEdges.add(String(el.customData.dsaEdgeId));
      }
    }
    const deletedNodeIds = Array.from(prevNodes).filter(
      (id) => !currNodes.has(id) && Boolean(currentState.nodes?.[id]),
    );
    const deletedEdgeIds = Array.from(prevEdges).filter(
      (id) => !currEdges.has(id) && Boolean(currentState.edges?.[id]),
    );
    if (deletedNodeIds.length > 0) {
      syncPayload.deletedNodeIds = deletedNodeIds;
      hasSemanticUpdates = true;
    }
    if (deletedEdgeIds.length > 0) {
      syncPayload.deletedEdgeIds = deletedEdgeIds;
      hasSemanticUpdates = true;
    }
  }

  // Collect user-created annotations & drawings (all non-DSA elements)
  const userAnnotations: CanvasUserAnnotation[] = [];
  for (const el of currentElements) {
    if (el.isDeleted || el.customData?.isDsaMcp) continue;
    userAnnotations.push({
      id: el.id,
      type: el.type,
      text: el.type === "text" ? (el as ExcalidrawTextElement).text : undefined,
      x: Math.round(el.x),
      y: Math.round(el.y),
      width: Math.round(el.width),
      height: Math.round(el.height),
    });
  }

  const prevAnnotationsJson = JSON.stringify(
    currentState?.userAnnotations ?? [],
  );
  if (JSON.stringify(userAnnotations) !== prevAnnotationsJson) {
    syncPayload.userAnnotations = userAnnotations;
    hasSemanticUpdates = true;
  }

  // Extract current selection summary
  const selectedIds = selectedElementIds
    ? Object.entries(selectedElementIds)
        .filter(([, selected]) => Boolean(selected))
        .map(([id]) => id)
    : [];

  const elById = new Map(
    currentElements.filter((e) => !e.isDeleted).map((e) => [e.id, e]),
  );
  const dsaTargets: CanvasSelectionTarget[] = [];
  const seenTargets = new Set<string>();

  for (const id of selectedIds) {
    const el = elById.get(id);
    if (!el) continue;
    if (el.customData?.isDsaMcp) {
      const kind = el.customData.dsaKind as string | undefined;
      if (kind === "array_cell") {
        const key = `el:${String(el.customData.dsaElementId)}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "array_element",
            structureId: String(el.customData.dsaStructureId),
            elementId: String(el.customData.dsaElementId),
            index: Number(el.customData.dsaIndex),
          });
        }
      } else if (kind === "linked_list_node") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `ll:${sid}:${eid ?? "frame"}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "linked_list_node",
            structureId: sid,
            elementId: eid,
            index: el.customData.dsaIndex !== undefined ? Number(el.customData.dsaIndex) : undefined,
          });
        }
      } else if (kind === "stack_item" || kind === "stack_frame") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `stack:${sid}:${eid ?? "frame"}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "stack_item",
            structureId: sid,
            elementId: eid,
            index: el.customData.dsaIndex !== undefined ? Number(el.customData.dsaIndex) : undefined,
          });
        }
      } else if (kind === "queue_item" || kind === "queue_frame") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `queue:${sid}:${eid ?? "frame"}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "queue_item",
            structureId: sid,
            elementId: eid,
            index: el.customData.dsaIndex !== undefined ? Number(el.customData.dsaIndex) : undefined,
          });
        }
      } else if (kind === "tree_node") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `tree:${sid}:${eid ?? "frame"}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "tree_node",
            structureId: sid,
            elementId: eid,
          });
        }
      } else if (kind === "graph_node") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `graph_node:${sid}:${eid ?? "frame"}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "graph_node",
            structureId: sid,
            elementId: eid,
          });
        }
      } else if (kind === "graph_edge") {
        const sid = String(el.customData.dsaStructureId);
        const edgeId = el.customData.dsaEdgeId ? String(el.customData.dsaEdgeId) : undefined;
        const key = `graph_edge:${sid}:${edgeId ?? ""}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "graph_edge",
            structureId: sid,
            edgeId,
          });
        }
      } else if (kind === "trie_node") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `trie:${sid}:${eid ?? ""}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({ kind: "trie_node", structureId: sid, elementId: eid });
        }
      } else if (kind === "dp_cell") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `dp:${sid}:${eid ?? ""}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "dp_cell",
            structureId: sid,
            elementId: eid,
            row: el.customData.dsaRow !== undefined ? Number(el.customData.dsaRow) : undefined,
            col: el.customData.dsaCol !== undefined ? Number(el.customData.dsaCol) : undefined,
          });
        }
      } else if (kind === "hashmap_entry") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `hm:${sid}:${eid ?? "frame"}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "hashmap_entry",
            structureId: sid,
            elementId: eid,
            index: el.customData.dsaIndex !== undefined ? Number(el.customData.dsaIndex) : undefined,
          });
        }
      } else if (kind === "call_frame") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `cs:${sid}:${eid ?? "frame"}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "call_frame",
            structureId: sid,
            elementId: eid,
            index: el.customData.dsaIndex !== undefined ? Number(el.customData.dsaIndex) : undefined,
          });
        }
      } else if (kind === "canvas_node") {
        const nodeId = el.customData.dsaNodeId ? String(el.customData.dsaNodeId) : undefined;
        const key = `cnode:${nodeId ?? ""}`;
        if (nodeId && !seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({ kind: "canvas_node", nodeId });
        }
      } else if (kind === "canvas_edge") {
        const edgeId = el.customData.dsaEdgeId ? String(el.customData.dsaEdgeId) : undefined;
        const key = `cedge:${edgeId ?? ""}`;
        if (edgeId && !seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({ kind: "canvas_edge", edgeId });
        }
      } else if (kind === "pointer") {
        const key = `ptr:${String(el.customData.dsaPointerId)}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "pointer",
            pointerId: String(el.customData.dsaPointerId),
            structureId: el.customData.dsaStructureId
              ? String(el.customData.dsaStructureId)
              : undefined,
          });
        }
      } else if (kind === "variable") {
        const key = `var:${String(el.customData.dsaVariableName)}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "variable",
            variableName: String(el.customData.dsaVariableName),
          });
        }
      }
    } else {
      dsaTargets.push({
        kind: "annotation",
        annotationId: el.id,
      });
    }
  }

  const selection: CanvasSelectionSummary = {
    elementIds: selectedIds,
    dsaTargets,
  };
  const prevSelJson = JSON.stringify(
    currentState?.selection ?? { elementIds: [], dsaTargets: [] },
  );
  if (JSON.stringify(selection) !== prevSelJson) {
    syncPayload.selection = selection;
    hasSemanticUpdates = true;
  }

  return {
    hasSemanticUpdates,
    needsLocalReconcile,
    syncPayload,
  };
}
