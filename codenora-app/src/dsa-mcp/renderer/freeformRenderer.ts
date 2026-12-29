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

export function getFreeformNodeDimensions(node: DsaNode): { width: number; height: number; isCircle: boolean } {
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

export function renderFreeformNodesAndEdges(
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

