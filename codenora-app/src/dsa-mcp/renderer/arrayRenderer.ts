import { renderGuide, rangeLabel } from "../structureGuides";
import { treeInfo, lostNodes, routeEdges } from "../../../../server/dsa/structureGuides";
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

import { createArrayCell } from "../../../ai/visual-primitives/array-cell";
import { createPointer } from "../../../ai/visual-primitives/pointer";
import {
  FONT_FAMILY,
  PALETTE,
  TOKENS,
  mapSemanticStateToEdgeTokens,
  mapSemanticStateToNodeTokens,
} from "../../../ai/visual-primitives/design-tokens";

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
} from "../../../../server/dsa/dsaStateModel";
import {
  ARRAY_START_X,
  ARRAY_START_Y,
  ARRAY_VERTICAL_SPACING,
  CELL_GAP,
  CELL_HEIGHT,
  CELL_WIDTH,
  VARIABLE_GAP,
  VARIABLE_HEIGHT,
  VARIABLE_MAX_ROW_WIDTH,
  VARIABLE_WIDTH,
  boxesOverlap,
  createCenteredText,
  mapHighlightToPrimitiveAndColors,
  stampDsaElement,
  stripStructureTitleSuffix,
  variableLayoutKey,
  type BoxBounds,
  type CellGeometry,
  type DsaLayoutOverrides,
} from "./primitives";

export function renderArrayStructure(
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

