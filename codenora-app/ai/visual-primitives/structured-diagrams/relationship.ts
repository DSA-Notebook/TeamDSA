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
// 3. RELATIONSHIP DIAGRAMS
// ============================================================================

export interface RelationshipNodeSpec {
  id: string;
  label: string;
  highlight?: boolean;
}

export interface RelationshipEdgeSpec {
  id?: string;
  from: string;
  to: string;
  label?: string;
  directed?: boolean;
  kind?: "association" | "dependency" | "bidirectional";
  highlight?: boolean;
}

export interface RelationshipDiagramProps {
  id: string;
  x: number;
  y: number;
  layout?: "network" | "hierarchical" | "grid";
  nodes?: RelationshipNodeSpec[];
  edges?: RelationshipEdgeSpec[];
}

export function highlightConnectedNodes(
  props: RelationshipDiagramProps,
  nodeId: string,
): RelationshipDiagramProps {
  const edges = props.edges || [];
  const connected = new Set<string>([nodeId]);
  edges.forEach((e) => {
    if (e.from === nodeId) connected.add(e.to);
    if (e.to === nodeId) connected.add(e.from);
  });
  return {
    ...props,
    nodes: (props.nodes || []).map((n) => ({
      ...n,
      highlight: connected.has(n.id),
    })),
    edges: edges.map((e) => ({
      ...e,
      highlight: e.from === nodeId || e.to === nodeId,
    })),
  };
}

export function createRelationshipDiagramPrimitive(
  props: RelationshipDiagramProps,
): StructuredDiagramResult {
  const {
    id,
    x,
    y,
    layout = "network",
    nodes = [
      { id: "n1", label: "Service A" },
      { id: "n2", label: "Service B" },
      { id: "n3", label: "Database" },
    ],
    edges = [
      { from: "n1", to: "n2", label: "calls", directed: true },
      { from: "n2", to: "n3", label: "reads", directed: true },
    ],
  } = props;

  const measuredBoxes = new Map<string, { w: number; h: number; wrapped: string }>();
  let maxNodeW = 120;
  let maxNodeH = 44;
  nodes.forEach((n) => {
    const box = measureStructuredNodeBox(n.label, 120, 44, 22, 12);
    measuredBoxes.set(n.id, box);
    maxNodeW = Math.max(maxNodeW, box.w);
    maxNodeH = Math.max(maxNodeH, box.h);
  });

  const gapX = 56;
  const gapY = 48;
  const positions = new Map<string, { x: number; y: number; w: number; h: number; wrapped: string }>();
  let width = 420;
  let height = 280;

  if (layout === "grid") {
    const cols = Math.max(2, Math.ceil(Math.sqrt(nodes.length)));
    const rows = Math.max(1, Math.ceil(nodes.length / cols));
    const cellW = maxNodeW + gapX;
    const cellH = maxNodeH + gapY;
    width = Math.max(360, cols * cellW - gapX + 64);
    height = Math.max(240, rows * cellH - gapY + 64);
    nodes.forEach((n, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const box = measuredBoxes.get(n.id)!;
      positions.set(n.id, {
        x: x + 32 + col * cellW + Math.round((maxNodeW - box.w) / 2),
        y: y + 32 + row * cellH + Math.round((maxNodeH - box.h) / 2),
        ...box,
      });
    });
  } else {
    const minRadiusForNodes = Math.ceil(
      (Math.max(1, nodes.length) * (Math.hypot(maxNodeW, maxNodeH) + 32)) / (2 * Math.PI),
    );
    const rx = Math.max(135, minRadiusForNodes, Math.round(maxNodeW * 1.15));
    const ry = Math.max(105, Math.round(rx * 0.72));
    width = Math.max(420, Math.round(rx * 2 + maxNodeW + 64));
    height = Math.max(280, Math.round(ry * 2 + maxNodeH + 64));
    const cx = x + width / 2;
    const cy = y + height / 2;
    nodes.forEach((n, idx) => {
      const box = measuredBoxes.get(n.id)!;
      const angle = (idx / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2;
      positions.set(n.id, {
        x: Math.round(cx + rx * Math.cos(angle) - box.w / 2),
        y: Math.round(cy + ry * Math.sin(angle) - box.h / 2),
        ...box,
      });
    });
  }

  const groupId = `${id}-rel-group`;
  const allElements: ExcalidrawElement[] = [];

  const container = newElement({
    type: "rectangle",
    x,
    y,
    width,
    height,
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
      role: "relationship-diagram",
      layout,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  const nodeArrowBindings = new Map<string, Array<{ id: string; type: "arrow" }>>();
  edges.forEach((e, idx) => {
    const p1 = positions.get(e.from);
    const p2 = positions.get(e.to);
    if (!p1 || !p2) return;
    const edgeId = `${id}__edge_${idx}`;
    const fromElId = `${id}__node_${e.from}`;
    const toElId = `${id}__node_${e.to}`;
    const arrowEl = buildBoundPerimeterArrow({
      dslId: edgeId,
      semanticId: id,
      subId: `edge_${idx}`,
      fromBounds: { x: p1.x, y: p1.y, width: p1.w, height: p1.h },
      toBounds: { x: p2.x, y: p2.y, width: p2.w, height: p2.h },
      fromElId,
      toElId,
      strokeColor: e.highlight ? PALETTE.blue600 : PALETTE.slate500,
      strokeWidth: e.highlight ? 2.5 : 1.75,
      strokeStyle: e.kind === "dependency" ? "dashed" : "solid",
      startArrowhead: e.kind === "bidirectional" ? "arrow" : null,
      endArrowhead: e.directed === false ? null : "arrow",
      groupId,
    });
    allElements.push(arrowEl);
    nodeArrowBindings.set(fromElId, [...(nodeArrowBindings.get(fromElId) ?? []), { id: edgeId, type: "arrow" }]);
    nodeArrowBindings.set(toElId, [...(nodeArrowBindings.get(toElId) ?? []), { id: edgeId, type: "arrow" }]);

    if (e.label) {
      const pts = ((arrowEl as any).points as readonly (readonly [number, number])[]) ?? [[0, 0]];
      const endPt = pts[pts.length - 1] ?? [0, 0];
      const mx = arrowEl.x + endPt[0] / 2;
      const my = arrowEl.y + endPt[1] / 2;
      const dx = endPt[0];
      const dy = endPt[1];
      const len = Math.max(1, Math.hypot(dx, dy));
      // Offset label perpendicular to edge so it stays clear of the arrow stroke
      const nx = -dy / len;
      const ny = dx / len;
      allElements.push(
        newTextElement({
          text: e.label,
          x: Math.round(mx + nx * 12 - e.label.length * 3),
          y: Math.round(my + ny * 12 - 8),
          fontSize: 11,
          fontFamily: FONT_FAMILY.SANS,
          strokeColor: PALETTE.slate700,
          groupIds: [groupId],
          customData: { dslId: `${id}__edge_lbl_${idx}`, semanticId: id, subId: `edge_lbl_${idx}`, isAiTeaching: true },
        }),
      );
    }
  });

  nodes.forEach((n) => {
    const pos = positions.get(n.id)!;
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
        strokeColor: n.highlight ? PALETTE.blue600 : PALETTE.slate500,
        backgroundColor: n.highlight ? PALETTE.blue50 : PALETTE.white,
        fillStyle: "solid",
        strokeWidth: n.highlight ? 2.25 : 1.5,
        roughness: 0,
        roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
        groupIds: [groupId],
        boundElements: nodeArrowBindings.get(nodeElId),
        customData: { dslId: nodeElId, semanticId: id, subId: `node_${n.id}`, isAiTeaching: true },
      }),
      newTextElement({
        text: pos.wrapped,
        x: pos.x + 12,
        y: Math.round(pos.y + Math.max(8, (pos.h - textH) / 2)),
        fontSize: 12,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate900,
        groupIds: [groupId],
        customData: { dslId: `${id}__lbl_${n.id}`, semanticId: id, subId: `lbl_${n.id}`, isAiTeaching: true },
      }),
    );
  });

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}
