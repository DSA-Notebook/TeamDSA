import { newElement, newTextElement } from "@excalidraw/element";
import { ROUNDNESS } from "@excalidraw/common";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { PALETTE, FONT_FAMILY } from "../design-tokens";

import {
  buildBoundPerimeterArrow,
  measureStructuredNodeBox,
  stampIds,
} from "./shared";
import type { StructuredDiagramResult } from "./shared";

// ============================================================================
// 1. MIND MAP SYSTEM
// ============================================================================

export interface MindMapNode {
  id: string;
  label: string;
  parentId?: string;
  collapsed?: boolean;
  highlight?: boolean;
  annotation?: string;
}

export interface MindMapProps {
  id: string;
  x: number;
  y: number;
  layout?: "radial" | "hierarchical";
  nodes?: MindMapNode[];
}

const DEFAULT_MINDMAP_NODES: MindMapNode[] = [
  { id: "root", label: "Central Concept" },
  { id: "b1", label: "Branch 1", parentId: "root" },
  { id: "b2", label: "Branch 2", parentId: "root" },
  { id: "b3", label: "Branch 3", parentId: "root" },
  { id: "b1a", label: "Sub-topic A", parentId: "b1" },
];

export function addMindMapBranch(
  props: MindMapProps,
  node: MindMapNode,
): MindMapProps {
  return { ...props, nodes: [...(props.nodes ?? DEFAULT_MINDMAP_NODES), node] };
}

export function removeMindMapBranch(
  props: MindMapProps,
  nodeId: string,
): MindMapProps {
  const nodes = props.nodes ?? DEFAULT_MINDMAP_NODES;
  const toRemove = new Set<string>([nodeId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of nodes) {
      if (n.parentId && toRemove.has(n.parentId) && !toRemove.has(n.id)) {
        toRemove.add(n.id);
        changed = true;
      }
    }
  }
  return { ...props, nodes: nodes.filter((n) => !toRemove.has(n.id)) };
}

export function toggleMindMapNodeCollapse(
  props: MindMapProps,
  nodeId: string,
): MindMapProps {
  const nodes = props.nodes ?? DEFAULT_MINDMAP_NODES;
  return {
    ...props,
    nodes: nodes.map((n) =>
      n.id === nodeId ? { ...n, collapsed: !n.collapsed } : n,
    ),
  };
}

export function updateMindMapNodeLabel(
  props: MindMapProps,
  nodeId: string,
  label: string,
): MindMapProps {
  const nodes = props.nodes ?? DEFAULT_MINDMAP_NODES;
  return {
    ...props,
    nodes: nodes.map((n) => (n.id === nodeId ? { ...n, label } : n)),
  };
}

export function createMindMapPrimitive(
  props: MindMapProps,
): StructuredDiagramResult {
  const {
    id,
    x,
    y,
    layout = "radial",
    nodes = DEFAULT_MINDMAP_NODES,
  } = props;

  const root = nodes.find((n) => !n.parentId) || nodes[0];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const collapsedSet = new Set(nodes.filter((n) => n.collapsed).map((n) => n.id));

  const isHidden = (n: MindMapNode): boolean => {
    let curr = n.parentId ? nodeMap.get(n.parentId) : undefined;
    while (curr) {
      if (collapsedSet.has(curr.id)) return true;
      curr = curr.parentId ? nodeMap.get(curr.parentId) : undefined;
    }
    return false;
  };

  const visibleNodes = nodes.filter((n) => !isHidden(n));
  const positions = new Map<string, { x: number; y: number; w: number; h: number; wrapped: string }>();

  const rootBox = measureStructuredNodeBox(
    root.collapsed ? `${root.label} (+)` : root.label,
    144,
    50,
    24,
    13,
  );
  const level1 = visibleNodes.filter((n) => n.parentId === root.id);
  const level1Boxes = new Map(
    level1.map((n) => [
      n.id,
      measureStructuredNodeBox(n.collapsed ? `${n.label} (+)` : n.label, 128, 44, 22, 12),
    ]),
  );
  const maxL1W = Math.max(128, ...Array.from(level1Boxes.values()).map((b) => b.w));
  const maxL1H = Math.max(44, ...Array.from(level1Boxes.values()).map((b) => b.h));
  const radialRx = Math.max(190, Math.round(rootBox.w / 2 + maxL1W / 2 + 72));
  const radialRy = Math.max(138, Math.round(rootBox.h / 2 + maxL1H / 2 + 64 + Math.max(0, level1.length - 4) * 14));

  const rootCx = x + radialRx + Math.round(maxL1W / 2) + 40;
  const rootCy = y + radialRy + Math.round(maxL1H / 2) + 30;
  positions.set(root.id, {
    x: Math.round(rootCx - rootBox.w / 2),
    y: Math.round(rootCy - rootBox.h / 2),
    w: rootBox.w,
    h: rootBox.h,
    wrapped: rootBox.wrapped,
  });

  if (layout === "radial") {
    level1.forEach((n, idx) => {
      const box = level1Boxes.get(n.id)!;
      const angle = (idx / Math.max(1, level1.length)) * Math.PI * 2 - Math.PI / 2;
      const nx = Math.round(rootCx + radialRx * Math.cos(angle) - box.w / 2);
      const ny = Math.round(rootCy + radialRy * Math.sin(angle) - box.h / 2);
      positions.set(n.id, { x: nx, y: ny, w: box.w, h: box.h, wrapped: box.wrapped });
    });
  } else {
    let cursorY = y + 32;
    level1.forEach((n) => {
      const box = level1Boxes.get(n.id)!;
      positions.set(n.id, {
        x: Math.round(x + rootBox.w + 96),
        y: cursorY,
        w: box.w,
        h: box.h,
        wrapped: box.wrapped,
      });
      cursorY += box.h + 24;
    });
    const rootPos = positions.get(root.id)!;
    positions.set(root.id, {
      ...rootPos,
      x: x + 28,
      y: Math.round(y + Math.max(32, (cursorY - y - 24 - rootBox.h) / 2)),
    });
  }

  // Level 2+
  const placed = new Set<string>([root.id, ...level1.map((n) => n.id)]);
  visibleNodes.forEach((n) => {
    if (placed.has(n.id)) return;
    const parentPos = n.parentId ? positions.get(n.parentId) : undefined;
    const siblings = visibleNodes.filter((s) => s.parentId === n.parentId);
    const sIdx = siblings.indexOf(n);
    const box = measureStructuredNodeBox(
      n.collapsed ? `${n.label} (+)` : n.label,
      118,
      40,
      20,
      12,
    );
    const px = parentPos ? parentPos.x : rootCx;
    const py = parentPos ? parentPos.y : rootCy;
    const pw = parentPos ? parentPos.w : 130;
    const dirX = layout === "hierarchical" || px >= rootCx - rootBox.w / 2 ? 1 : -1;
    const nx =
      dirX > 0 ? Math.round(px + pw + 44) : Math.round(px - box.w - 44);
    positions.set(n.id, {
      x: nx,
      y: Math.round(py + (sIdx - (siblings.length - 1) / 2) * (box.h + 20)),
      w: box.w,
      h: box.h,
      wrapped: box.wrapped,
    });
    placed.add(n.id);
  });

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of positions.values()) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + p.w);
    maxY = Math.max(maxY, p.y + p.h);
  }
  const shiftX = x + 24 - minX;
  const shiftY = y + 24 - minY;

  const groupId = `${id}-mindmap-group`;
  const allElements: ExcalidrawElement[] = [];

  const totalW = Math.max(360, Math.round(maxX - minX + 48));
  const totalH = Math.max(240, Math.round(maxY - minY + 48));
  const container = newElement({
    type: "rectangle",
    x,
    y,
    width: totalW,
    height: totalH,
    strokeColor: PALETTE.slate200,
    backgroundColor: PALETTE.white,
    fillStyle: "solid",
    strokeWidth: 1,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "mind-map",
      layout,
      nodeCount: visibleNodes.length,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  // Perimeter-bound Edges
  const nodeArrowBindings = new Map<string, Array<{ id: string; type: "arrow" }>>();
  visibleNodes.forEach((n) => {
    if (!n.parentId) return;
    const p1 = positions.get(n.parentId);
    const p2 = positions.get(n.id);
    if (!p1 || !p2) return;
    const fromBounds = { x: p1.x + shiftX, y: p1.y + shiftY, width: p1.w, height: p1.h };
    const toBounds = { x: p2.x + shiftX, y: p2.y + shiftY, width: p2.w, height: p2.h };
    const edgeId = `${id}__edge_${n.parentId}_${n.id}`;
    const fromNodeElId = `${id}__node_${n.parentId}`;
    const toNodeElId = `${id}__node_${n.id}`;

    allElements.push(
      buildBoundPerimeterArrow({
        dslId: edgeId,
        semanticId: id,
        subId: `edge_${n.parentId}_${n.id}`,
        fromBounds,
        toBounds,
        fromElId: fromNodeElId,
        toElId: toNodeElId,
        strokeColor: PALETTE.slate400,
        strokeWidth: 1.75,
        groupId,
      }),
    );
    nodeArrowBindings.set(fromNodeElId, [
      ...(nodeArrowBindings.get(fromNodeElId) ?? []),
      { id: edgeId, type: "arrow" },
    ]);
    nodeArrowBindings.set(toNodeElId, [
      ...(nodeArrowBindings.get(toNodeElId) ?? []),
      { id: edgeId, type: "arrow" },
    ]);
  });

  // Dynamically sized Nodes
  visibleNodes.forEach((n) => {
    const pos = positions.get(n.id)!;
    const isRoot = n.id === root.id;
    const nodeElId = `${id}__node_${n.id}`;
    const nx = Math.round(pos.x + shiftX);
    const ny = Math.round(pos.y + shiftY);
    const lineCount = pos.wrapped.split("\n").length;
    const fontSize = isRoot ? 13 : 12;
    const textH = Math.round(lineCount * fontSize * 1.35);

    allElements.push(
      newElement({
        type: "rectangle",
        x: nx,
        y: ny,
        width: pos.w,
        height: pos.h,
        strokeColor: n.highlight
          ? PALETTE.blue600
          : isRoot
          ? PALETTE.indigo600
          : PALETTE.slate400,
        backgroundColor: n.highlight
          ? PALETTE.blue50
          : isRoot
          ? PALETTE.indigo50
          : PALETTE.white,
        fillStyle: "solid",
        strokeWidth: isRoot || n.highlight ? 2.25 : 1.5,
        roughness: 0,
        roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
        groupIds: [groupId],
        boundElements: nodeArrowBindings.get(nodeElId),
        customData: {
          dslId: nodeElId,
          semanticId: id,
          subId: `node_${n.id}`,
          collapsed: Boolean(n.collapsed),
          isAiTeaching: true,
        },
      }),
      newTextElement({
        text: pos.wrapped,
        x: nx + 10,
        y: ny + Math.max(8, Math.round((pos.h - textH) / 2)),
        width: Math.max(40, pos.w - 20),
        textAlign: "center",
        fontSize,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate900,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__lbl_${n.id}`,
          semanticId: id,
          subId: `lbl_${n.id}`,
          isAiTeaching: true,
        },
      }),
    );
  });

  stampIds(allElements);
  return {
    primaryElement: container,
    allElements,
    bounds: { x, y, width: totalW, height: totalH },
  };
}
