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

export function renderLinkedListStructure(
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

