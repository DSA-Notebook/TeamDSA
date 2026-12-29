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

export function renderHashMapStructure(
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

export function renderCallStackStructure(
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

