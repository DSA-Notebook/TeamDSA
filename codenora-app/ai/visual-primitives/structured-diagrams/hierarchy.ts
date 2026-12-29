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
// 2. HIERARCHY & TREE VISUALIZATION SYSTEM
// ============================================================================

export type HierarchyOrientation =
  | "top_down"
  | "bottom_up"
  | "left_right"
  | "right_left";

export interface HierarchyNode {
  id: string;
  label: string;
  parentId?: string;
  collapsed?: boolean;
  highlight?: boolean;
}

export interface HierarchyProps {
  id: string;
  x: number;
  y: number;
  orientation?: HierarchyOrientation;
  nodes?: HierarchyNode[];
  highlightedPathIds?: string[];
}

const DEFAULT_HIERARCHY_NODES: HierarchyNode[] = [
  { id: "h_root", label: "Root" },
  { id: "h_a", label: "Division A", parentId: "h_root" },
  { id: "h_b", label: "Division B", parentId: "h_root" },
  { id: "h_a1", label: "Team A1", parentId: "h_a" },
  { id: "h_a2", label: "Team A2", parentId: "h_a" },
];

export function addHierarchyChild(
  props: HierarchyProps,
  node: HierarchyNode,
): HierarchyProps {
  return { ...props, nodes: [...(props.nodes ?? DEFAULT_HIERARCHY_NODES), node] };
}

export function highlightHierarchyPath(
  props: HierarchyProps,
  nodeIds: string[],
): HierarchyProps {
  return { ...props, highlightedPathIds: nodeIds };
}

export function createHierarchyPrimitive(
  props: HierarchyProps,
): StructuredDiagramResult {
  const {
    id,
    x,
    y,
    orientation = "top_down",
    nodes = DEFAULT_HIERARCHY_NODES,
    highlightedPathIds = [],
  } = props;

  const hlSet = new Set(highlightedPathIds);
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const collapsedSet = new Set(nodes.filter((n) => n.collapsed).map((n) => n.id));
  const visible = nodes.filter((n) => {
    let curr = n.parentId ? nodeMap.get(n.parentId) : undefined;
    while (curr) {
      if (collapsedSet.has(curr.id)) return false;
      curr = curr.parentId ? nodeMap.get(curr.parentId) : undefined;
    }
    return true;
  });

  // Compute depth for each visible node
  const depthMap = new Map<string, number>();
  const getDepth = (n: HierarchyNode): number => {
    if (depthMap.has(n.id)) return depthMap.get(n.id)!;
    const d = n.parentId && nodeMap.has(n.parentId) ? getDepth(nodeMap.get(n.parentId)!) + 1 : 0;
    depthMap.set(n.id, d);
    return d;
  };
  const byLevel = new Map<number, HierarchyNode[]>();
  let maxDepth = 0;
  visible.forEach((n) => {
    const d = getDepth(n);
    maxDepth = Math.max(maxDepth, d);
    const list = byLevel.get(d) || [];
    list.push(n);
    byLevel.set(d, list);
  });

  const gapX = 32;
  const gapY = 52;
  const measuredBoxes = new Map<string, { w: number; h: number; wrapped: string }>();
  visible.forEach((n) => {
    measuredBoxes.set(n.id, measureStructuredNodeBox(n.label, 124, 44, 22, 12));
  });

  const levelWidths = new Map<number, number>();
  const levelHeights = new Map<number, number>();
  for (const [lvl, lvlNodes] of byLevel.entries()) {
    const wSum = lvlNodes.reduce((s, n) => s + measuredBoxes.get(n.id)!.w, 0) + Math.max(0, lvlNodes.length - 1) * gapX;
    const hSum = lvlNodes.reduce((s, n) => s + measuredBoxes.get(n.id)!.h, 0) + Math.max(0, lvlNodes.length - 1) * gapX;
    levelWidths.set(lvl, wSum);
    levelHeights.set(lvl, hSum);
  }
  const maxLvlW = Math.max(124, ...Array.from(levelWidths.values()));
  const maxLvlH = Math.max(44, ...Array.from(levelHeights.values()));
  const maxNodeWPerLevel = new Map<number, number>();
  const maxNodeHPerLevel = new Map<number, number>();
  for (const [lvl, lvlNodes] of byLevel.entries()) {
    maxNodeWPerLevel.set(lvl, Math.max(124, ...lvlNodes.map((n) => measuredBoxes.get(n.id)!.w)));
    maxNodeHPerLevel.set(lvl, Math.max(44, ...lvlNodes.map((n) => measuredBoxes.get(n.id)!.h)));
  }

  const isHorizontal = orientation === "left_right" || orientation === "right_left";

  const lvlOffsetMap = new Map<number, number>();
  let depthSpan = 0;
  for (let d = 0; d <= maxDepth; d++) {
    const effIdx =
      orientation === "bottom_up" || orientation === "right_left"
        ? maxDepth - d
        : d;
    lvlOffsetMap.set(effIdx, 0);
  }
  let acc = 24;
  for (let eff = 0; eff <= maxDepth; eff++) {
    const origLvl =
      orientation === "bottom_up" || orientation === "right_left"
        ? maxDepth - eff
        : eff;
    lvlOffsetMap.set(eff, acc);
    const step = isHorizontal
      ? (maxNodeWPerLevel.get(origLvl) ?? 128) + gapY
      : (maxNodeHPerLevel.get(origLvl) ?? 44) + gapY;
    acc += step;
    depthSpan = acc - gapY + 24;
  }

  const totalW = isHorizontal ? Math.max(320, depthSpan) : Math.max(320, maxLvlW + 48);
  const totalH = isHorizontal ? Math.max(220, maxLvlH + 48) : Math.max(220, depthSpan);

  const positions = new Map<string, { x: number; y: number; w: number; h: number; wrapped: string }>();
  for (const [lvl, lvlNodes] of byLevel.entries()) {
    const effLvl =
      orientation === "bottom_up" || orientation === "right_left"
        ? maxDepth - lvl
        : lvl;
    const baseOffset = lvlOffsetMap.get(effLvl) ?? 24;
    if (isHorizontal) {
      const span = levelHeights.get(lvl) ?? 44;
      let ny = y + Math.round((totalH - span) / 2);
      lvlNodes.forEach((n) => {
        const box = measuredBoxes.get(n.id)!;
        positions.set(n.id, { x: x + baseOffset, y: ny, ...box });
        ny += box.h + gapX;
      });
    } else {
      const span = levelWidths.get(lvl) ?? 124;
      let nx = x + Math.round((totalW - span) / 2);
      lvlNodes.forEach((n) => {
        const box = measuredBoxes.get(n.id)!;
        positions.set(n.id, { x: nx, y: y + baseOffset, ...box });
        nx += box.w + gapX;
      });
    }
  }

  const groupId = `${id}-hierarchy-group`;
  const allElements: ExcalidrawElement[] = [];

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
      role: "hierarchy",
      orientation,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  const nodeArrowBindings = new Map<string, Array<{ id: string; type: "arrow" }>>();
  visible.forEach((n) => {
    if (!n.parentId) return;
    const p1 = positions.get(n.parentId);
    const p2 = positions.get(n.id);
    if (!p1 || !p2) return;
    const isPath = hlSet.has(n.id) && hlSet.has(n.parentId);
    const edgeId = `${id}__edge_${n.parentId}_${n.id}`;
    const fromElId = `${id}__node_${n.parentId}`;
    const toElId = `${id}__node_${n.id}`;
    allElements.push(
      buildBoundPerimeterArrow({
        dslId: edgeId,
        semanticId: id,
        subId: `edge_${n.parentId}_${n.id}`,
        fromBounds: { x: p1.x, y: p1.y, width: p1.w, height: p1.h },
        toBounds: { x: p2.x, y: p2.y, width: p2.w, height: p2.h },
        fromElId,
        toElId,
        strokeColor: isPath ? PALETTE.blue600 : PALETTE.slate400,
        strokeWidth: isPath ? 2.5 : 1.5,
        groupId,
      }),
    );
    nodeArrowBindings.set(fromElId, [...(nodeArrowBindings.get(fromElId) ?? []), { id: edgeId, type: "arrow" }]);
    nodeArrowBindings.set(toElId, [...(nodeArrowBindings.get(toElId) ?? []), { id: edgeId, type: "arrow" }]);
  });

  visible.forEach((n) => {
    const pos = positions.get(n.id)!;
    const isHl = n.highlight || hlSet.has(n.id);
    const nodeElId = `${id}__node_${n.id}`;
    const lineCount = pos.wrapped.split("\n").length;
    const textH = Math.round(lineCount * 12 * 1.35);
    allElements.push(
      newElement({
        type: "rectangle",
        x: pos.x,
        y: pos.y,
        width: pos.w,
        height: pos.h,
        strokeColor: isHl ? PALETTE.blue600 : PALETTE.slate500,
        backgroundColor: isHl ? PALETTE.blue50 : PALETTE.white,
        fillStyle: "solid",
        strokeWidth: isHl ? 2.25 : 1.5,
        roughness: 0,
        roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
        groupIds: [groupId],
        boundElements: nodeArrowBindings.get(nodeElId),
        customData: {
          dslId: nodeElId,
          semanticId: id,
          subId: `node_${n.id}`,
          isAiTeaching: true,
        },
      }),
      newTextElement({
        text: pos.wrapped,
        x: pos.x + 12,
        y: Math.round(pos.y + Math.max(8, (pos.h - textH) / 2)),
        fontSize: 12,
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
