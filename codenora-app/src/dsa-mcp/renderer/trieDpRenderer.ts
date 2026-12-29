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

export function renderTrieStructure(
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

export function renderDpTableStructure(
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

