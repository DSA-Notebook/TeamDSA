import {
  newElement,
  newTextElement,
  newElementWith,
} from "@excalidraw/element";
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
// 5. CYCLE & CIRCULAR VISUALIZATION
// ============================================================================

export interface CycleNodeSpec {
  id: string;
  label: string;
  highlight?: boolean;
}

export interface CycleDiagramProps {
  id: string;
  x: number;
  y: number;
  title?: string;
  nodes?: CycleNodeSpec[];
  activeTransitionIndex?: number;
}

const DEFAULT_CYCLE_NODES: CycleNodeSpec[] = [
  { id: "c1", label: "Plan" },
  { id: "c2", label: "Execute" },
  { id: "c3", label: "Measure" },
  { id: "c4", label: "Refine" },
];

export function addCycleNode(
  props: CycleDiagramProps,
  node: CycleNodeSpec,
): CycleDiagramProps {
  return { ...props, nodes: [...(props.nodes ?? DEFAULT_CYCLE_NODES), node] };
}

export function removeCycleNode(
  props: CycleDiagramProps,
  nodeId: string,
): CycleDiagramProps {
  const nodes = props.nodes ?? DEFAULT_CYCLE_NODES;
  if (nodes.length <= 2) return props;
  return { ...props, nodes: nodes.filter((n) => n.id !== nodeId) };
}

export function reorderCycleNodes(
  props: CycleDiagramProps,
  fromIndex: number,
  toIndex: number,
): CycleDiagramProps {
  const nodes = [...(props.nodes ?? DEFAULT_CYCLE_NODES)];
  if (
    fromIndex < 0 ||
    fromIndex >= nodes.length ||
    toIndex < 0 ||
    toIndex >= nodes.length
  ) {
    return props;
  }
  const [moved] = nodes.splice(fromIndex, 1);
  nodes.splice(toIndex, 0, moved);
  return { ...props, nodes };
}

export function createCycleDiagramPrimitive(
  props: CycleDiagramProps,
): StructuredDiagramResult {
  const {
    id,
    x,
    y,
    title = "Iterative Cycle",
    nodes = DEFAULT_CYCLE_NODES,
    activeTransitionIndex,
  } = props;

  const measuredBoxes = nodes.map((n) => measureStructuredNodeBox(n.label, 108, 42, 18, 12));
  const maxNodeW = Math.max(108, ...measuredBoxes.map((b) => b.w));
  const maxNodeH = Math.max(42, ...measuredBoxes.map((b) => b.h));
  const circumferenceNeeded = Math.max(1, nodes.length) * (Math.hypot(maxNodeW, maxNodeH) + 34);
  const rx = Math.max(115, Math.ceil(circumferenceNeeded / (2 * Math.PI)), Math.round(maxNodeW * 1.1));
  const ry = Math.max(96, Math.round(rx * 0.84));
  const width = Math.max(360, Math.round(rx * 2 + maxNodeW + 64));
  const height = Math.max(320, Math.round(ry * 2 + maxNodeH + 76));
  const cx = x + width / 2;
  const cy = y + 36 + Math.round((height - 48) / 2);

  const groupId = `${id}-cycle-group`;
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
      role: "cycle-diagram",
      nodeCount: nodes.length,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  allElements.push(
    newTextElement({
      text: title,
      x: x + 14,
      y: y + 10,
      fontSize: 13,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate900,
      groupIds: [groupId],
      customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
    }),
  );

  const nodeRects = nodes.map((_, idx) => {
    const angle = (idx / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2;
    const box = measuredBoxes[idx];
    const centerX = Math.round(cx + rx * Math.cos(angle));
    const centerY = Math.round(cy + ry * Math.sin(angle));
    return {
      x: Math.round(centerX - box.w / 2),
      y: Math.round(centerY - box.h / 2),
      w: box.w,
      h: box.h,
      wrapped: box.wrapped,
    };
  });

  // Perimeter-bound cycle transitions
  const nodeArrowBindings = new Map<string, Array<{ id: string; type: "arrow" }>>();
  if (nodes.length >= 2) {
    nodes.forEach((n, idx) => {
      const nextIdx = (idx + 1) % nodes.length;
      const nextNode = nodes[nextIdx];
      const r1 = nodeRects[idx];
      const r2 = nodeRects[nextIdx];
      const isHl = activeTransitionIndex === idx;
      const edgeId = `${id}__trans_${idx}`;
      const fromElId = `${id}__node_${n.id}`;
      const toElId = `${id}__node_${nextNode.id}`;
      allElements.push(
        buildBoundPerimeterArrow({
          dslId: edgeId,
          semanticId: id,
          subId: `trans_${idx}`,
          fromBounds: { x: r1.x, y: r1.y, width: r1.w, height: r1.h },
          toBounds: { x: r2.x, y: r2.y, width: r2.w, height: r2.h },
          fromElId,
          toElId,
          strokeColor: isHl ? PALETTE.blue600 : PALETTE.slate400,
          strokeWidth: isHl ? 2.5 : 1.75,
          groupId,
        }),
      );
      nodeArrowBindings.set(fromElId, [...(nodeArrowBindings.get(fromElId) ?? []), { id: edgeId, type: "arrow" }]);
      nodeArrowBindings.set(toElId, [...(nodeArrowBindings.get(toElId) ?? []), { id: edgeId, type: "arrow" }]);
    });
  }

  // Cycle nodes
  nodes.forEach((n, idx) => {
    const r = nodeRects[idx];
    const nodeElId = `${id}__node_${n.id}`;
    const lineCount = r.wrapped.split("\n").length;
    const textH = Math.round(lineCount * 12 * 1.35);
    allElements.push(
      newElement({
        type: "rectangle",
        x: r.x,
        y: r.y,
        width: r.w,
        height: r.h,
        strokeColor: n.highlight ? PALETTE.blue600 : PALETTE.emerald600,
        backgroundColor: n.highlight ? PALETTE.blue50 : PALETTE.emerald50,
        fillStyle: "solid",
        strokeWidth: n.highlight ? 2.25 : 1.5,
        roughness: 0,
        roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
        groupIds: [groupId],
        boundElements: nodeArrowBindings.get(nodeElId),
        customData: { dslId: nodeElId, semanticId: id, subId: `node_${n.id}`, isAiTeaching: true },
      }),
      newTextElement({
        text: r.wrapped,
        x: r.x + 12,
        y: Math.round(r.y + Math.max(8, (r.h - textH) / 2)),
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

export function updateStructuredDiagram(
  existingElements: readonly ExcalidrawElement[],
  updates: { x?: number; y?: number },
): ExcalidrawElement[] {
  if (existingElements.length === 0) return [];
  const primary =
    existingElements.find((e) => e.customData?.subId === "container") ||
    existingElements[0];
  const dx = Math.round((updates.x ?? primary.x) - primary.x);
  const dy = Math.round((updates.y ?? primary.y) - primary.y);

  return existingElements.map((el) =>
    newElementWith(el as any, {
      x: Math.round(el.x + dx),
      y: Math.round(el.y + dy),
      isDeleted: false,
    }),
  );
}
