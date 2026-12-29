/**
 * Scene strategies for Array, Linked List, Stack, Queue, and Graph structures.
 */

import type { SceneGraph, SemanticEntity } from "../../scene-graph";
import type {
  CollisionBox,
  GraphEdgeInput,
  GraphNodeInput,
  LayoutBounds,
  LayoutPoint,
} from "../types";
import type { ComputeSceneGraphLayoutFn } from "./multi-region-composition";
import { isSupportingEntity } from "./multi-region-composition";
import { GRAPH_LAYOUT } from "../constants";
import {
  checkAABBCollision,
  resolveLayoutCollisions,
} from "../collision-and-geometry";
import { deriveEntityBounds, measureEntityBounds } from "../entity-bounds";
import { computeGraphLayout } from "../graph-layout";
import { positionPointerEntities } from "../scene-helpers";

export function layoutArrayScene(
  graph: SceneGraph,
  entityList: SemanticEntity[],
  arrayCells: SemanticEntity[],
  origin: LayoutPoint,
  positions: Map<string, LayoutPoint>,
  computeSceneGraphLayout: ComputeSceneGraphLayoutFn,
  previousLayout?: Map<string, LayoutPoint>,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } {
    const cells =
      arrayCells.length > 0
        ? arrayCells
        : entityList.filter((e) => e.primitiveType === "ArrayCell");
    if (cells.length === 0) {
      return computeSceneGraphLayout(
        { ...graph, metadata: { ...graph.metadata, layoutStrategy: "dag" } },
        origin,
        previousLayout,
      );
    }

    // 1. Group cells by container/array identifier
    const arrayGroups = new Map<string, typeof cells>();
    for (const cell of cells) {
      const containerId =
        (cell.properties?.containerId as string) ||
        (cell.properties?.arrayId as string) ||
        (cell.id.includes("-") ? cell.id.split("-")[0] : "main");
      if (!arrayGroups.has(containerId)) {
        arrayGroups.set(containerId, []);
      }
      arrayGroups.get(containerId)!.push(cell);
    }

    // Sort cells within each group by index
    for (const groupCells of arrayGroups.values()) {
      groupCells.sort((a, b) => {
        const idxA = (a.properties?.index as number) ?? 0;
        const idxB = (b.properties?.index as number) ?? 0;
        return idxA - idxB;
      });
    }

    const startX = previousLayout?.get(cells[0].id)?.x ?? origin.x;
    const startY = previousLayout?.get(cells[0].id)?.y ?? origin.y;
    const cellW = 64;
    const cellH = 64;
    const gapX = 8;
    const gapY = 32;

    // Separate primary array from child/merged subarrays if multiple groups exist
    const groupEntries = Array.from(arrayGroups.entries());
    groupEntries.sort(([idA], [idB]) => {
      const isParentA = /^(main|orig|parent|input)/i.test(idA);
      const isParentB = /^(main|orig|parent|input)/i.test(idB);
      if (isParentA && !isParentB) {
        return -1;
      }
      if (!isParentA && isParentB) {
        return 1;
      }

      const isFinalA = /^(final|merged|sorted|result|output)/i.test(idA);
      const isFinalB = /^(final|merged|sorted|result|output)/i.test(idB);
      if (isFinalA && !isFinalB) {
        return 1;
      }
      if (!isFinalA && isFinalB) {
        return -1;
      }

      return idA.localeCompare(idB);
    });

    let tier0: typeof groupEntries = [];
    const tier1: typeof groupEntries = [];
    const tier2: typeof groupEntries = [];

    if (groupEntries.length === 1) {
      tier0 = [groupEntries[0]];
    } else {
      for (const entry of groupEntries) {
        const id = entry[0];
        if (/^(main|orig|parent|input)/i.test(id)) {
          tier0.push(entry);
        } else if (/^(final|merged|sorted|result|output)/i.test(id)) {
          tier2.push(entry);
        } else {
          tier1.push(entry);
        }
      }
      if (tier0.length === 0 && tier1.length > 0) {
        tier0 = [tier1.shift()!];
      }
    }

    const tiers = [tier0, tier1, tier2].filter((t) => t.length > 0);
    let currentTierY = startY;

    for (const tier of tiers) {
      let tierCursorX = startX;
      let maxTierHeight = 0;

      for (const [, groupCells] of tier) {
        const groupLen = groupCells.length;
        // Responsive multi-row wrapping for 8+ elements (e.g. 2 rows of 5 for 10 elements)
        const cols =
          groupLen >= 8
            ? groupLen >= 10
              ? Math.ceil(groupLen / 2)
              : 6
            : groupLen;

        const groupRows = Math.ceil(groupLen / cols);
        const groupWidth = cols * cellW + Math.max(0, cols - 1) * gapX;
        const groupHeight =
          groupRows * cellH + Math.max(0, groupRows - 1) * gapY;

        for (let i = 0; i < groupLen; i++) {
          const r = Math.floor(i / cols);
          const c = i % cols;
          positions.set(groupCells[i].id, {
            x: tierCursorX + c * (cellW + gapX),
            y: currentTierY + r * (cellH + gapY),
          });
        }

        tierCursorX += groupWidth + 48;
        maxTierHeight = Math.max(maxTierHeight, groupHeight);
      }

      currentTierY += maxTierHeight + 72;
    }

    // Position pointer entities (e.g. ptr-left, ptr-right, low, high, mid, i, j)
    positionPointerEntities(entityList, positions, graph, cellW, cellH);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const [, pos] of positions.entries()) {
      minX = Math.min(minX, pos.x);
      maxX = Math.max(maxX, pos.x + cellW);
      minY = Math.min(minY, pos.y);
      maxY = Math.max(maxY, pos.y + cellH);
    }

    let auxY = (maxY === -Infinity ? origin.y : maxY) + 40;
    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        const pos = previousLayout?.get(entity.id) ?? {
          x: minX === Infinity ? origin.x : minX,
          y: auxY,
        };
        positions.set(entity.id, pos);
        auxY += 56;
        minX = Math.min(minX, pos.x);
        maxX = Math.max(maxX, pos.x + 120);
        minY = Math.min(minY, pos.y);
        maxY = Math.max(maxY, pos.y + 40);
      }
    }

    return {
      positions,
      bounds: {
        x: minX === Infinity ? origin.x : minX,
        y: minY === Infinity ? origin.y : minY,
        width: maxX === -Infinity ? 0 : maxX - minX,
        height: maxY === -Infinity ? 0 : maxY - minY,
      },
    };
}

export function layoutLinkedListScene(
  graph: SceneGraph,
  entityList: SemanticEntity[],
  origin: LayoutPoint,
  positions: Map<string, LayoutPoint>,
  computeSceneGraphLayout: ComputeSceneGraphLayoutFn,
  previousLayout?: Map<string, LayoutPoint>,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } {
    const rawNodes = entityList.filter(
      (e) =>
        e.primitiveType === "LinkedListNode" ||
        e.semanticRole === "list-node" ||
        e.semanticRole === "head" ||
        e.semanticRole === "tail",
    );

    if (rawNodes.length === 0) {
      return computeSceneGraphLayout(
        { ...graph, metadata: { ...graph.metadata, layoutStrategy: "dag" } },
        origin,
        previousLayout,
      );
    }

    // Trace linked list sequence strictly from semantic relationships (next / points_to)
    const rawNodeIds = new Set(rawNodes.map((n) => n.id));
    const nextRelMap = new Map<string, string>();
    const hasIncomingNext = new Set<string>();
    for (const rel of graph.relationships.values()) {
      if (
        (rel.type === "next" || rel.type === "points_to") &&
        rawNodeIds.has(rel.sourceEntityId) &&
        rawNodeIds.has(rel.targetEntityId)
      ) {
        nextRelMap.set(rel.sourceEntityId, rel.targetEntityId);
        hasIncomingNext.add(rel.targetEntityId);
      }
    }

    const headNode =
      rawNodes.find(
        (n) => n.semanticRole === "head" || !hasIncomingNext.has(n.id),
      ) || rawNodes[0];

    const orderedNodes: typeof rawNodes = [];
    const visited = new Set<string>();
    let curr: typeof headNode | undefined = headNode;
    while (curr && !visited.has(curr.id)) {
      orderedNodes.push(curr);
      visited.add(curr.id);
      const nextId = nextRelMap.get(curr.id);
      curr = nextId ? rawNodes.find((n) => n.id === nextId) : undefined;
    }
    for (const n of rawNodes) {
      if (!visited.has(n.id)) {
        orderedNodes.push(n);
      }
    }

    const startX = previousLayout?.get(orderedNodes[0].id)?.x ?? origin.x;
    const startY = previousLayout?.get(orderedNodes[0].id)?.y ?? origin.y;
    const nodeW = 80;
    const gap = 60;
    const maxRowWidth = 840;

    let cursorX = startX;
    let cursorY = startY;
    let maxW = 0;

    for (let i = 0; i < orderedNodes.length; i++) {
      const node = orderedNodes[i];
      // Check for wrapping if row gets excessively wide
      if (i > 0 && cursorX + nodeW > startX + maxRowWidth) {
        cursorX = startX;
        cursorY += 100;
      }

      positions.set(node.id, {
        x: cursorX,
        y: cursorY,
      });

      maxW = Math.max(maxW, cursorX + nodeW - startX);
      cursorX += nodeW + gap;
    }

    // Position pointer entities (head, tail, curr, prev, ptr-*)
    positionPointerEntities(entityList, positions, graph, nodeW, 60, /^(tail|q)/i);

    let auxY = cursorY + 80;
    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        positions.set(entity.id, {
          x: startX,
          y: auxY,
        });
        auxY += 50;
      }
    }

    return {
      positions,
      bounds: {
        x: startX,
        y: startY,
        width: Math.max(160, maxW),
        height: Math.max(60, auxY - startY),
      },
    };
}

export function layoutStackScene(
  entityList: SemanticEntity[],
  origin: LayoutPoint,
  positions: Map<string, LayoutPoint>,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } {
    const frames = entityList.filter((e) => e.primitiveType === "StackFrame");
    const stackGroups = new Map<string, SemanticEntity[]>();
    for (const f of frames) {
      const cId =
        (f.properties?.containerId as string | undefined) || "stack";
      const list = stackGroups.get(cId) || [];
      list.push(f);
      stackGroups.set(cId, list);
    }

    const frameW = 140;
    const frameH = 40;
    const gap = 8;
    const colGap = 80;
    const baseStartX = origin.x;
    const baseStartY = origin.y;

    const groups = Array.from(stackGroups.values());
    const hasContainerHeaders = groups.some((groupFrames) =>
      groupFrames.some((f) => Boolean(f.properties?.stackLabel)),
    );
    const headerOffset = hasContainerHeaders ? 38 : 0;
    const maxFrames = Math.max(...groups.map((g) => g.length), 1);

    let cursorX = baseStartX;

    for (const groupFrames of groups) {
      groupFrames.sort(
        (a, b) =>
          Number(a.properties?.index ?? 0) - Number(b.properties?.index ?? 0),
      );
      // Bottom-align each stack column on a shared horizontal base line
      const colTopY =
        baseStartY +
        headerOffset +
        (maxFrames - groupFrames.length) * (frameH + gap);
      for (let i = 0; i < groupFrames.length; i++) {
        positions.set(groupFrames[i].id, {
          x: cursorX,
          y: colTopY + i * (frameH + gap),
        });
      }
      cursorX += frameW + colGap;
    }

    const maxHeight = headerOffset + maxFrames * (frameH + gap);
    const totalStackWidth = Math.max(frameW, cursorX - baseStartX - colGap);

    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        positions.set(entity.id, {
          x: baseStartX + totalStackWidth + 60,
          y: baseStartY,
        });
      }
    }

    return {
      positions,
      bounds: {
        x: baseStartX,
        y: baseStartY,
        width: totalStackWidth,
        height: Math.max(80, maxHeight),
      },
    };
}

export function layoutQueueScene(
  entityList: SemanticEntity[],
  origin: LayoutPoint,
  positions: Map<string, LayoutPoint>,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } {
    const qItems = entityList
      .filter(
        (e) =>
          e.primitiveType === "QueueItem" || e.primitiveType === "QueueElement",
      )
      .sort(
        (a, b) =>
          Number(a.properties?.index ?? 0) - Number(b.properties?.index ?? 0),
      );
    const gap = 14;
    let cursorX = origin.x;
    let maxCellH = 48;
    for (const item of qItems) {
      const b = measureEntityBounds(item);
      positions.set(item.id, { x: cursorX, y: origin.y });
      cursorX += b.width + gap;
      maxCellH = Math.max(maxCellH, b.height);
    }
    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        positions.set(entity.id, { x: origin.x, y: origin.y + maxCellH + 36 });
      }
    }
    return {
      positions,
      bounds: {
        x: origin.x,
        y: origin.y,
        width: Math.max(70, cursorX - origin.x - gap),
        height: maxCellH + 20,
      },
    };
}

export function layoutGraphScene(
  graph: SceneGraph,
  entityList: SemanticEntity[],
  origin: LayoutPoint,
  positions: Map<string, LayoutPoint>,
  previousLayout?: Map<string, LayoutPoint>,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } {
    // Include all primary structural entities participating in the graph (strictly excluding tables/supporting panels)
    const graphNodes = entityList.filter(
      (e) =>
        e.primitiveType !== "Annotation" &&
        e.primitiveType !== "Callout" &&
        e.primitiveType !== "Table" &&
        e.semanticRole !== "table" &&
        !isSupportingEntity(e) &&
        !e.properties?.isAliasOf,
    );
    const entityIdMap = new Map<string, string>();
    for (const ent of graphNodes) {
      entityIdMap.set(ent.id, ent.id);
      if (ent.label) {
        entityIdMap.set(ent.label, ent.id);
        entityIdMap.set(ent.label.toLowerCase(), ent.id);
      }
    }
    const resolveEntityId = (idOrLabel: string): string => {
      return (
        entityIdMap.get(idOrLabel) ||
        entityIdMap.get(idOrLabel.toLowerCase()) ||
        idOrLabel
      );
    };

    const graphEdges = Array.from(graph.relationships.values()).map((r) => ({
      from: resolveEntityId(r.sourceEntityId),
      to: resolveEntityId(r.targetEntityId),
      weight: r.properties?.weight as number | undefined,
      label: r.label,
      directed: r.properties?.directed !== false,
    }));

    const rawResult = computeGraphLayout(
      graphNodes.map((n) => {
        const b = deriveEntityBounds(n);
        return {
          id: n.id,
          label: n.label ?? String(n.value ?? ""),
          width: b.width,
          height: b.height,
        };
      }),
      graphEdges,
      origin,
      graph.metadata?.focalEntityId as string | undefined,
    );

    // Graph Layout Persistence: preserve previously assigned node positions ONLY if all current graph nodes
    // were already placed AND their current bounding boxes do not collide at those previous coordinates.
    let canReusePreviousLayout =
      previousLayout !== undefined &&
      graphNodes.length > 0 &&
      graphNodes.every((n) => previousLayout.has(n.id));
    if (canReusePreviousLayout && previousLayout) {
      const prevBoxes: LayoutBounds[] = [];
      for (const n of graphNodes) {
        const pp = previousLayout.get(n.id)!;
        prevBoxes.push(deriveEntityBounds(n, pp));
      }
      for (let i = 0; i < prevBoxes.length && canReusePreviousLayout; i++) {
        for (let j = i + 1; j < prevBoxes.length; j++) {
          if (checkAABBCollision(prevBoxes[i], prevBoxes[j], 16)) {
            canReusePreviousLayout = false;
            break;
          }
        }
      }
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const node of graphNodes) {
      const pos =
        (canReusePreviousLayout ? previousLayout!.get(node.id) : undefined) ??
        rawResult.positions.get(node.id) ??
        origin;
      const b = deriveEntityBounds(node, pos);
      positions.set(node.id, pos);
      minX = Math.min(minX, pos.x);
      maxX = Math.max(maxX, pos.x + b.width);
      minY = Math.min(minY, pos.y);
      maxY = Math.max(maxY, pos.y + b.height);
    }

    // Ensure auxiliary entities also have positions without occluding graph nodes or each other
    let auxRowX = minX === Infinity ? origin.x : minX;
    const auxRowY = (maxY === -Infinity ? origin.y : maxY) + 48;
    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        const targetId = entity.properties?.targetEntityId as
          | string
          | undefined;
        const targetPos = targetId ? positions.get(targetId) : undefined;
        if (targetPos) {
          const tEnt = graphNodes.find((n) => n.id === targetId);
          const tBounds = tEnt
            ? deriveEntityBounds(tEnt, targetPos)
            : { ...targetPos, width: GRAPH_LAYOUT.NODE_DIAMETER, height: GRAPH_LAYOUT.NODE_DIAMETER };
          positions.set(entity.id, {
            x: tBounds.x + tBounds.width + 16,
            y: tBounds.y - 8,
          });
        } else {
          const isTable =
            entity.primitiveType === "Table" ||
            entity.primitiveType === "table" ||
            entity.id.includes("table");

          if (isTable) {
            const tableX = (maxX === -Infinity ? origin.x : maxX) + 80;
            const tableY = minY === Infinity ? origin.y : minY;
            const pos =
              (canReusePreviousLayout ? previousLayout?.get(entity.id) : undefined) ?? {
                x: tableX,
                y: tableY,
              };
            positions.set(entity.id, pos);
          } else {
            const b = deriveEntityBounds(entity);
            const pos =
              (canReusePreviousLayout ? previousLayout?.get(entity.id) : undefined) ?? {
                x: auxRowX,
                y: auxRowY,
              };
            positions.set(entity.id, pos);
            auxRowX = pos.x + b.width + 28;
          }
        }
      }
    }

    // Run universal collision resolution safety net on all entities in isGraph
    const graphCollisionBoxes: CollisionBox[] = [];
    for (const entity of entityList) {
      const pos = positions.get(entity.id);
      if (!pos) continue;
      const isAnn =
        entity.primitiveType === "Annotation" ||
        entity.primitiveType === "Callout";
      const b = deriveEntityBounds(entity, pos);
      graphCollisionBoxes.push({
        id: entity.id,
        x: pos.x,
        y: pos.y,
        width: b.width,
        height: b.height,
        fixed: !isAnn && canReusePreviousLayout,
        priority: isAnn ? 1 : 10,
      });
    }
    const resolvedGraphAll = resolveLayoutCollisions(graphCollisionBoxes, 20);
    for (const [id, pos] of resolvedGraphAll) {
      positions.set(id, pos);
    }

    minX = Infinity;
    maxX = -Infinity;
    minY = Infinity;
    maxY = -Infinity;
    for (const entity of entityList) {
      const pos = positions.get(entity.id);
      if (!pos) continue;
      const b = deriveEntityBounds(entity, pos);
      minX = Math.min(minX, pos.x);
      maxX = Math.max(maxX, pos.x + b.width);
      minY = Math.min(minY, pos.y);
      maxY = Math.max(maxY, pos.y + b.height);
    }

    return {
      positions,
      bounds: {
        x: minX === Infinity ? origin.x : minX,
        y: minY === Infinity ? origin.y : minY,
        width: maxX === -Infinity ? 0 : maxX - minX,
        height: maxY === -Infinity ? 0 : maxY - minY,
      },
    };
}
