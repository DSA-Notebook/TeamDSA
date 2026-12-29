/**
 * Non-linear structure renderers (tree, graph, matrix).
 */

import {
  newArrowElement,
  newElement,
  newElementWith,
  newTextElement,
} from "@excalidraw/element";
import { pointFrom } from "@excalidraw/math";
import type { LocalPoint } from "@excalidraw/math";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import {
  TREE_LAYOUT,
  computeGraphLayout,
  computeGridLayout,
  computeTreeLayout,
} from "../layout-engine";
import type {
  GraphEdgeInput,
  GraphNodeInput,
  TreeNodeInput,
} from "../layout-engine";
import type {
  CreateGraphAction,
  CreateMatrixAction,
  CreateTreeAction,
} from "../visual-dsl";
import {
  LAYOUT,
  computeConnectionPoints,
  mapBackgroundColor,
  mapStrokeColor,
} from "./styles-and-geometry";
import type { RenderContext } from "./render-context";
import { highlightToColor } from "./structure-renderers-linear";

function renderCreateTree(
  action: CreateTreeAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const titleHeight = action.label ? LAYOUT.ARRAY_LABEL_OFFSET : 0;
  const originX = context.cursor.x;
  const originY = context.cursor.y + titleHeight;

  if (action.label) {
    const titleEl = newTextElement({
      text: action.label,
      x: originX,
      y: originY - titleHeight,
      fontSize: 16,
      fontFamily: 1,
      textAlign: "left",
      verticalAlign: "top",
      strokeColor: "#1e1e1e",
      customData: { dslId: `${action.id}-title` },
    });
    elements.push(titleEl);
  }

  const nodeMap = new Map(action.nodes.map((n) => [n.id, n]));
  const layoutNodes: TreeNodeInput[] = action.nodes.map((n) => ({
    id: n.id,
    value: n.value,
    children: n.children || ([n.left, n.right].filter(Boolean) as string[]),
  }));

  const layout = computeTreeLayout(layoutNodes, action.root, {
    x: originX,
    y: originY,
  });

  const renderedNodes = new Map<string, ExcalidrawElement>();

  for (const [lnId, pos] of layout.positions) {
    const nodeDef = nodeMap.get(lnId);
    if (!nodeDef) {
      continue;
    }

    const color = highlightToColor(nodeDef.highlight);
    const strokeColor = mapStrokeColor(color);
    const backgroundColor = color ? mapBackgroundColor(color) : "#ffffff";

    const circle = newElement({
      type: "ellipse",
      x: pos.x,
      y: pos.y,
      width: TREE_LAYOUT.NODE_DIAMETER,
      height: TREE_LAYOUT.NODE_DIAMETER,
      strokeColor,
      backgroundColor,
      fillStyle: "solid",
      strokeWidth: 2,
      roughness: 0,
      customData: {
        dslId: `${action.id}-${lnId}`,
        role: "tree-node",
        semanticType: "tree_node",
        treeId: action.id,
        nodeId: lnId,
        value: nodeDef.value,
        left: nodeDef.left,
        right: nodeDef.right,
        children: nodeDef.children,
      },
    });

    const valueText = newTextElement({
      text: String(nodeDef.value),
      x: pos.x + TREE_LAYOUT.NODE_RADIUS,
      y: pos.y + TREE_LAYOUT.NODE_RADIUS,
      fontSize: 18,
      fontFamily: 1,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: circle.id,
      strokeColor,
      customData: { dslId: `${action.id}-${lnId}-val` },
    });

    const boundCircle = newElementWith(circle, {
      boundElements: [{ type: "text", id: valueText.id }],
    });

    elements.push(boundCircle, valueText);
    context.register(`${action.id}-${lnId}`, boundCircle, valueText, [
      boundCircle,
      valueText,
    ]);
    renderedNodes.set(lnId, boundCircle);
  }

  for (const [lnId, pos] of layout.positions) {
    const nodeDef = nodeMap.get(lnId);
    if (!nodeDef) {
      continue;
    }
    const parentEl = renderedNodes.get(lnId);
    if (!parentEl) {
      continue;
    }

    const children =
      nodeDef.children ||
      ([nodeDef.left, nodeDef.right].filter(Boolean) as string[]);
    for (const childId of children) {
      const childEl = renderedNodes.get(childId);
      if (!childEl) {
        continue;
      }

      const { startX, startY, endX, endY } = computeConnectionPoints(
        {
          x: parentEl.x,
          y: parentEl.y,
          width: parentEl.width,
          height: parentEl.height,
        },
        {
          x: childEl.x,
          y: childEl.y,
          width: childEl.width,
          height: childEl.height,
        },
      );

      const dx = endX - startX;
      const dy = endY - startY;

      const arrow = newArrowElement({
        type: "arrow",
        x: startX,
        y: startY,
        width: Math.max(Math.abs(dx), 1),
        height: Math.max(Math.abs(dy), 1),
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(dx, dy)],
        startArrowhead: null,
        endArrowhead: "arrow",
        strokeColor: "#1e1e1e",
        strokeWidth: 2,
        roughness: 0,
        customData: { dslId: `${action.id}-edge-${lnId}-${childId}` },
      });
      elements.push(arrow);
    }
  }

  const bounds = layout.bounds;
  const treeContainer = newElement({
    type: "rectangle",
    x: bounds.x,
    y: bounds.y,
    width: bounds.width || 60,
    height: bounds.height || 60,
    strokeColor: "transparent",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 0,
    opacity: 0,
    roughness: 0,
    roundness: null,
    customData: { dslId: action.id, role: "container" },
  });
  elements.push(treeContainer);
  const metadata: ExcalidrawElement[] = [treeContainer];
  context.register(action.id, treeContainer, undefined, metadata);

  context.cursor.x = bounds.x + bounds.width + context.options.horizontalGap;
  context.cursor.y = originY;

  return elements;
}

function renderCreateGraph(
  action: CreateGraphAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const titleHeight = action.label ? LAYOUT.ARRAY_LABEL_OFFSET : 0;
  const originX = context.cursor.x;
  const originY = context.cursor.y + titleHeight;

  if (action.label) {
    const titleEl = newTextElement({
      text: action.label,
      x: originX,
      y: originY - titleHeight,
      fontSize: 16,
      fontFamily: 1,
      textAlign: "left",
      verticalAlign: "top",
      strokeColor: "#1e1e1e",
      customData: { dslId: `${action.id}-title` },
    });
    elements.push(titleEl);
  }

  const layoutNodes: GraphNodeInput[] = action.nodes.map((n) => ({
    id: n.id,
    label: n.label,
  }));
  const layoutEdges: GraphEdgeInput[] = action.edges.map((e) => ({
    from: e.from,
    to: e.to,
    weight: e.weight,
    label: e.label,
    directed: e.directed,
  }));

  const layout = computeGraphLayout(layoutNodes, layoutEdges, {
    x: originX,
    y: originY,
  });
  const nodeMap = new Map(action.nodes.map((n) => [n.id, n]));
  const renderedNodes = new Map<string, ExcalidrawElement>();

  for (const [lnId, pos] of layout.positions) {
    const nodeDef = nodeMap.get(lnId);
    if (!nodeDef) {
      continue;
    }

    const color = highlightToColor(nodeDef.highlight);
    const strokeColor = mapStrokeColor(color);
    const backgroundColor = color ? mapBackgroundColor(color) : "#ffffff";

    const circle = newElement({
      type: "ellipse",
      x: pos.x,
      y: pos.y,
      width: 60,
      height: 60,
      strokeColor,
      backgroundColor,
      fillStyle: "solid",
      strokeWidth: 2,
      roughness: 0,
      customData: {
        dslId: `${action.id}-${lnId}`,
        role: "graph-node",
        semanticType: "graph_node",
        graphId: action.id,
        nodeId: lnId,
        label: nodeDef.label,
      },
    });

    const valueText = newTextElement({
      text: nodeDef.label,
      x: pos.x + 30,
      y: pos.y + 30,
      fontSize: 16,
      fontFamily: 1,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: circle.id,
      strokeColor,
      customData: { dslId: `${action.id}-${lnId}-val` },
    });

    const boundCircle = newElementWith(circle, {
      boundElements: [{ type: "text", id: valueText.id }],
    });

    elements.push(boundCircle, valueText);
    context.register(`${action.id}-${lnId}`, boundCircle, valueText, [
      boundCircle,
      valueText,
    ]);
    renderedNodes.set(lnId, boundCircle);
  }

  for (const edge of action.edges) {
    const fromEl = renderedNodes.get(edge.from);
    const toEl = renderedNodes.get(edge.to);
    if (!fromEl || !toEl) {
      continue;
    }

    const { startX, startY, endX, endY } = computeConnectionPoints(
      { x: fromEl.x, y: fromEl.y, width: fromEl.width, height: fromEl.height },
      { x: toEl.x, y: toEl.y, width: toEl.width, height: toEl.height },
    );

    const dx = endX - startX;
    const dy = endY - startY;

    const isDirected = edge.directed ?? action.directed ?? true;
    const color = highlightToColor(edge.highlight);
    const strokeColor = mapStrokeColor(color);

    const arrow = newArrowElement({
      type: "arrow",
      x: startX,
      y: startY,
      width: Math.max(Math.abs(dx), 1),
      height: Math.max(Math.abs(dy), 1),
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(dx, dy)],
      startArrowhead: null,
      endArrowhead: isDirected ? "arrow" : null,
      strokeColor,
      strokeWidth: 2,
      roughness: 0,
      customData: {
        dslId: `${action.id}-edge-${edge.from}-${edge.to}`,
        role: "graph-edge",
        semanticType: "graph_edge",
        graphId: action.id,
        from: edge.from,
        to: edge.to,
        weight: edge.weight,
      },
    });
    elements.push(arrow);

    const edgeLabel =
      edge.label ||
      (edge.weight !== undefined ? String(edge.weight) : undefined);
    if (edgeLabel) {
      const midX = startX + dx / 2;
      const midY = startY + dy / 2;
      const textEl = newTextElement({
        text: edgeLabel,
        x: midX,
        y: midY - 10,
        fontSize: 14,
        fontFamily: 1,
        textAlign: "center",
        verticalAlign: "middle",
        strokeColor,
        customData: {
          dslId: `${action.id}-edge-${edge.from}-${edge.to}-label`,
        },
      });
      elements.push(textEl);
    }
  }

  const bounds = layout.bounds;
  const graphContainer = newElement({
    type: "rectangle",
    x: bounds.x,
    y: bounds.y,
    width: bounds.width || 60,
    height: bounds.height || 60,
    strokeColor: "transparent",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 0,
    opacity: 0,
    roughness: 0,
    roundness: null,
    customData: { dslId: action.id, role: "container" },
  });
  elements.push(graphContainer);
  const metadata: ExcalidrawElement[] = [graphContainer];
  context.register(action.id, graphContainer, undefined, metadata);

  context.cursor.x = bounds.x + bounds.width + context.options.horizontalGap;
  context.cursor.y = originY;

  return elements;
}

function renderCreateMatrix(
  action: CreateMatrixAction,
  context: RenderContext,
): ExcalidrawElement[] {
  const {
    ARRAY_ELEMENT_WIDTH: W,
    ARRAY_ELEMENT_HEIGHT: H,
    ARRAY_ELEMENT_GAP: GAP,
  } = LAYOUT;
  const elements: ExcalidrawElement[] = [];
  const titleHeight = action.label ? LAYOUT.ARRAY_LABEL_OFFSET : 0;

  const hasRowHeaders = action.rowHeaders && action.rowHeaders.length > 0;
  const hasColHeaders = action.colHeaders && action.colHeaders.length > 0;

  const headerOffset = 40;
  const originX = context.cursor.x + (hasRowHeaders ? headerOffset : 0);
  const originY =
    context.cursor.y + titleHeight + (hasColHeaders ? headerOffset : 0);

  if (action.label) {
    const titleEl = newTextElement({
      text: action.label,
      x: context.cursor.x,
      y: context.cursor.y,
      fontSize: 16,
      fontFamily: 1,
      textAlign: "left",
      verticalAlign: "top",
      strokeColor: "#1e1e1e",
      customData: { dslId: `${action.id}-title` },
    });
    elements.push(titleEl);
  }

  const numRows = action.rows.length;
  const numCols = numRows > 0 ? action.rows[0].length : 0;

  const layout = computeGridLayout(numRows, numCols, {
    x: originX,
    y: originY,
  });

  if (hasColHeaders) {
    for (let c = 0; c < numCols; c++) {
      const text = action.colHeaders![c];
      const cx = originX + c * (W + GAP) + W / 2;
      const cy = originY - headerOffset / 2;
      const headerEl = newTextElement({
        text,
        x: cx,
        y: cy - 9,
        fontSize: 14,
        fontFamily: 1,
        textAlign: "center",
        verticalAlign: "middle",
        strokeColor: "#868e96",
        customData: { dslId: `${action.id}-col-header-${c}` },
      });
      elements.push(headerEl);
    }
  }

  if (hasRowHeaders) {
    for (let r = 0; r < numRows; r++) {
      const text = action.rowHeaders![r];
      const cx = originX - headerOffset / 2;
      const cy = originY + r * (H + GAP) + H / 2;
      const headerEl = newTextElement({
        text,
        x: cx,
        y: cy - 9,
        fontSize: 14,
        fontFamily: 1,
        textAlign: "center",
        verticalAlign: "middle",
        strokeColor: "#868e96",
        customData: { dslId: `${action.id}-row-header-${r}` },
      });
      elements.push(headerEl);
    }
  }

  const highlights = new Map(
    action.highlights?.map((h) => [`${h.row}-${h.col}`, h.color]),
  );

  for (const [key, pos] of layout.cellPositions) {
    const parts = key.split("-");
    const row = parseInt(parts[0], 10);
    const col = parseInt(parts[1], 10);
    const value = action.rows[row]?.[col] ?? "";

    const highlight = highlights.get(`${row}-${col}`);
    const color = highlightToColor(highlight);
    const strokeColor = mapStrokeColor(color);
    const backgroundColor = color ? mapBackgroundColor(color) : "#ffffff";

    const rect = newElement({
      type: "rectangle",
      x: pos.x,
      y: pos.y,
      width: W,
      height: H,
      strokeColor,
      backgroundColor,
      fillStyle: "solid",
      strokeWidth: 2,
      roughness: 0,
      roundness: null,
      customData: {
        dslId: `${action.id}-${row}-${col}`,
        role: "matrix-cell",
        semanticType: "matrix_cell",
        matrixId: action.id,
        row,
        col,
        value,
      },
    });

    const valueText = newTextElement({
      text: String(value),
      x: pos.x + W / 2,
      y: pos.y + H / 2,
      fontSize: 18,
      fontFamily: 1,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: rect.id,
      strokeColor,
      customData: { dslId: `${action.id}-${row}-${col}-val` },
    });

    const boundRect = newElementWith(rect, {
      boundElements: [{ type: "text", id: valueText.id }],
    });

    elements.push(boundRect, valueText);
    context.register(`${action.id}-${row}-${col}`, boundRect, valueText, [
      boundRect,
      valueText,
    ]);
  }

  const bounds = layout.bounds;
  const matrixContainer = newElement({
    type: "rectangle",
    x: originX,
    y: originY,
    width: bounds.width || W,
    height: bounds.height || H,
    strokeColor: "transparent",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 0,
    opacity: 0,
    roughness: 0,
    roundness: null,
    customData: { dslId: action.id, role: "container" },
  });
  elements.push(matrixContainer);
  const metadata: ExcalidrawElement[] = [matrixContainer];
  context.register(action.id, matrixContainer, undefined, metadata);

  context.cursor.x =
    originX + (bounds.width || W) + context.options.horizontalGap;

  return elements;
}

