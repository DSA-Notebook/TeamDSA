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

export function renderTreeStructure(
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

export function renderGraphStructure(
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

