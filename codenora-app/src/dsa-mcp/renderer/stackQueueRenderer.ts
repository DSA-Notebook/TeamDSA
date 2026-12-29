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

export function renderStackStructure(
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

export function renderQueueStructure(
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

