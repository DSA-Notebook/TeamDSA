/**
 * Scene strategies for composite Tree+Array (e.g. Heap) and pure hierarchical Tree layouts.
 */

import type { SceneGraph, SemanticEntity } from "../../scene-graph";
import type {
  CollisionBox,
  LayoutBounds,
  LayoutPoint,
  TreeNodeInput,
} from "../types";
import type { ComputeSceneGraphLayoutFn } from "./multi-region-composition";
import { TREE_LAYOUT } from "../constants";
import { resolveLayoutCollisions } from "../collision-and-geometry";
import { deriveEntityBounds } from "../entity-bounds";
import { computeTreeLayout } from "../tree-and-grid-layout";
import { positionPointerEntities } from "../scene-helpers";

export function layoutCompositeTreeAndArray(
  graph: SceneGraph,
  entityList: SemanticEntity[],
  treeEntities: SemanticEntity[],
  arrayCells: SemanticEntity[],
  origin: LayoutPoint,
  positions: Map<string, LayoutPoint>,
  previousLayout?: Map<string, LayoutPoint>,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } {
    // 1. Primary Region: Hierarchical Tree Layout
    const childSet = new Set<string>();
    const treeInputs: TreeNodeInput[] = treeEntities.map((entity) => {
      let left: string | undefined = entity.properties?.left as
        | string
        | undefined;
      let right: string | undefined = entity.properties?.right as
        | string
        | undefined;
      let children: string[] | undefined = entity.properties?.children as
        | string[]
        | undefined;

      for (const rel of graph.relationships.values()) {
        if (rel.sourceEntityId === entity.id) {
          childSet.add(rel.targetEntityId);
          if (rel.type === "leftOf" || rel.type === "left") {
            left = rel.targetEntityId;
          } else if (rel.type === "rightOf" || rel.type === "right") {
            right = rel.targetEntityId;
          } else if (rel.type === "parentOf") {
            children = children
              ? [...children, rel.targetEntityId]
              : [rel.targetEntityId];
          }
        }
      }

      return {
        id: entity.id,
        value:
          typeof entity.value === "string" || typeof entity.value === "number"
            ? entity.value
            : String(entity.value ?? entity.label ?? ""),
        left,
        right,
        children,
      };
    });

    let rootId = graph.metadata?.rootEntityId;
    if (!rootId || !treeEntities.some((n) => n.id === rootId)) {
      const potentialRoot = treeEntities.find((n) => !childSet.has(n.id));
      rootId = potentialRoot ? potentialRoot.id : treeEntities[0]?.id || "root";
    }

    const treeOrigin: LayoutPoint = {
      x: Math.max(origin.x, 420),
      y: origin.y,
    };

    const rawTreeLayout = computeTreeLayout(treeInputs, rootId, treeOrigin);
    for (const [id, pos] of rawTreeLayout.positions) {
      positions.set(id, pos);
    }

    // 2. Secondary Region: Array Representation Layout
    const arrayGroups = new Map<string, typeof arrayCells>();
    for (const cell of arrayCells) {
      const containerId =
        (cell.properties?.containerId as string) ||
        (cell.properties?.arrayId as string) ||
        (cell.id.includes("-") ? cell.id.split("-")[0] : "main");
      if (!arrayGroups.has(containerId)) {
        arrayGroups.set(containerId, []);
      }
      arrayGroups.get(containerId)!.push(cell);
    }

    for (const groupCells of arrayGroups.values()) {
      groupCells.sort((a, b) => {
        const idxA = (a.properties?.index as number) ?? 0;
        const idxB = (b.properties?.index as number) ?? 0;
        return idxA - idxB;
      });
    }

    const cellW = 64;
    const cellH = 64;
    const gapX = 8;
    const gapY = 24;

    // Place secondary array comfortably below the primary tree
    let currentArrayY =
      rawTreeLayout.bounds.y + rawTreeLayout.bounds.height + 64;

    for (const [, groupCells] of arrayGroups) {
      const groupLen = groupCells.length;
      // Multi-row wrapping for 12+ elements
      const cols = groupLen > 12 ? Math.ceil(groupLen / 2) : groupLen;
      const groupRows = Math.ceil(groupLen / cols);
      const groupWidth = cols * cellW + Math.max(0, cols - 1) * gapX;
      const groupHeight = groupRows * cellH + Math.max(0, groupRows - 1) * gapY;

      // Center array horizontally relative to tree
      const arrayStartX = Math.max(
        origin.x,
        rawTreeLayout.bounds.x + (rawTreeLayout.bounds.width - groupWidth) / 2,
      );

      for (let i = 0; i < groupLen; i++) {
        const r = Math.floor(i / cols);
        const c = i % cols;
        positions.set(groupCells[i].id, {
          x: arrayStartX + c * (cellW + gapX),
          y: currentArrayY + r * (cellH + gapY),
        });
      }

      currentArrayY += groupHeight + 48;
    }

    // 3. Position pointers, annotations, and auxiliary entities
    positionPointerEntities(entityList, positions, graph, cellW, cellH);

    let overallMinX = Math.min(rawTreeLayout.bounds.x, origin.x);
    let overallMaxX = Math.max(
      rawTreeLayout.bounds.x + rawTreeLayout.bounds.width,
      origin.x + 300,
    );
    let overallMinY = rawTreeLayout.bounds.y;
    let overallMaxY = currentArrayY;

    for (const [, pos] of positions.entries()) {
      overallMinX = Math.min(overallMinX, pos.x);
      overallMaxX = Math.max(overallMaxX, pos.x + cellW);
      overallMinY = Math.min(overallMinY, pos.y);
      overallMaxY = Math.max(overallMaxY, pos.y + cellH);
    }

    const annotations = entityList.filter(
      (e) => e.primitiveType === "Annotation" || e.primitiveType === "Callout",
    );
    for (const ann of annotations) {
      const prevPos = previousLayout?.get(ann.id);
      if (prevPos) {
        positions.set(ann.id, prevPos);
      } else {
        const targetId = ann.properties?.targetEntityId as string | undefined;
        const targetPos = targetId ? positions.get(targetId) : null;
        if (targetPos) {
          positions.set(ann.id, {
            x: targetPos.x + 90,
            y: targetPos.y - 10,
          });
        } else {
          positions.set(ann.id, {
            x: overallMaxX + 40,
            y: overallMinY + 10,
          });
        }
      }
    }

    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        const prev = previousLayout?.get(entity.id);
        if (prev) {
          positions.set(entity.id, prev);
        } else {
          positions.set(entity.id, {
            x: overallMinX,
            y: overallMaxY + 24,
          });
          overallMaxY += 50;
        }
      }
    }

    for (const [, pos] of positions.entries()) {
      overallMinX = Math.min(overallMinX, pos.x);
      overallMaxX = Math.max(overallMaxX, pos.x + cellW);
      overallMinY = Math.min(overallMinY, pos.y);
      overallMaxY = Math.max(overallMaxY, pos.y + cellH);
    }

    return {
      positions,
      bounds: {
        x: overallMinX,
        y: overallMinY,
        width: Math.max(300, overallMaxX - overallMinX),
        height: Math.max(160, overallMaxY - overallMinY),
      },
    };
}

export function layoutPureTree(
  graph: SceneGraph,
  entityList: SemanticEntity[],
  treeEntities: SemanticEntity[],
  origin: LayoutPoint,
  positions: Map<string, LayoutPoint>,
  computeSceneGraphLayout: ComputeSceneGraphLayoutFn,
  previousLayout?: Map<string, LayoutPoint>,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } {
    const treeNodes =
      treeEntities.length > 0
        ? treeEntities
        : entityList.filter((e) => e.primitiveType === "TreeNode");
    if (treeNodes.length === 0) {
      return computeSceneGraphLayout(
        { ...graph, metadata: { ...graph.metadata, layoutStrategy: "dag" } },
        origin,
        previousLayout,
      );
    }
    const childSet = new Set<string>();

    const treeInputs: TreeNodeInput[] = treeNodes.map((entity) => {
      let left: string | undefined = entity.properties?.left as
        | string
        | undefined;
      let right: string | undefined = entity.properties?.right as
        | string
        | undefined;
      let children: string[] | undefined = entity.properties?.children as
        | string[]
        | undefined;

      for (const rel of graph.relationships.values()) {
        if (rel.sourceEntityId === entity.id) {
          childSet.add(rel.targetEntityId);
          const rawType = (
            (rel.properties?.originalType as string) ||
            rel.type ||
            ""
          ).toLowerCase();
          const branch = (
            (rel.properties?.branch as string) ||
            (rel.label === "L" ? "left" : rel.label === "R" ? "right" : "")
          ).toLowerCase();

          if (rawType === "leftof" || rawType === "left" || branch === "left") {
            left = rel.targetEntityId;
          } else if (
            rawType === "rightof" ||
            rawType === "right" ||
            branch === "right"
          ) {
            right = rel.targetEntityId;
          } else if (
            rawType === "parentof" ||
            rawType === "parent_child" ||
            rawType === "child"
          ) {
            children = children
              ? [...children, rel.targetEntityId]
              : [rel.targetEntityId];
          }
        }
      }

      // If binary branching was not explicitly designated as left/right, assign children to left/right
      if (!left && !right && children && children.length > 0) {
        if (children.length === 2) {
          left = children[0];
          right = children[1];
        } else if (children.length === 1) {
          left = children[0];
        }
      }

      return {
        id: entity.id,
        value:
          typeof entity.value === "string" || typeof entity.value === "number"
            ? entity.value
            : String(entity.value ?? entity.label ?? ""),
        left,
        right,
        children,
      };
    });

    let rootId = graph.metadata?.rootEntityId;
    if (!rootId || !treeNodes.some((n) => n.id === rootId)) {
      const potentialRoot = treeNodes.find((n) => !childSet.has(n.id));
      rootId = potentialRoot
        ? potentialRoot.id
        : treeNodes[0]?.id || entityList[0]?.id || "root";
    }

    const treeOrigin: LayoutPoint = {
      x: Math.max(origin.x, 420),
      y: origin.y,
    };

    const rawLayout = computeTreeLayout(treeInputs, rootId, treeOrigin);

    for (const [id, pos] of rawLayout.positions) {
      positions.set(id, pos);
    }

    // 1b. If there are other tree nodes not reached from primary rootId, layout each remaining subtree cleanly
    let nextSubtreeX = rawLayout.bounds.x + rawLayout.bounds.width + 100;
    for (const n of treeNodes) {
      if (!positions.has(n.id) && !childSet.has(n.id)) {
        const subLayout = computeTreeLayout(treeInputs, n.id, {
          x: nextSubtreeX,
          y: treeOrigin.y,
        });
        for (const [sId, sPos] of subLayout.positions) {
          positions.set(sId, sPos);
        }
        nextSubtreeX += subLayout.bounds.width + 80;
      }
    }

    // Also layout any remaining orphan nodes that might form cycles or isolated chains
    for (const n of treeNodes) {
      if (!positions.has(n.id)) {
        const orphanLayout = computeTreeLayout(treeInputs, n.id, {
          x: nextSubtreeX,
          y: treeOrigin.y,
        });
        for (const [oId, oPos] of orphanLayout.positions) {
          positions.set(oId, oPos);
        }
        nextSubtreeX += orphanLayout.bounds.width + 80;
      }
    }

    const allTreePositions: LayoutPoint[] = Array.from(positions.values());
    const minTreeX = allTreePositions.reduce(
      (min, p) => Math.min(min, p.x),
      rawLayout.bounds.x,
    );
    const maxTreeX = allTreePositions.reduce(
      (max, p) => Math.max(max, p.x + TREE_LAYOUT.NODE_DIAMETER),
      rawLayout.bounds.x + rawLayout.bounds.width,
    );
    const minTreeY = allTreePositions.reduce(
      (min, p) => Math.min(min, p.y),
      rawLayout.bounds.y,
    );
    const maxTreeY = allTreePositions.reduce(
      (max, p) => Math.max(max, p.y + TREE_LAYOUT.NODE_DIAMETER),
      rawLayout.bounds.y + rawLayout.bounds.height,
    );

    const bounds: LayoutBounds = {
      x: minTreeX,
      y: minTreeY,
      width: Math.max(0, maxTreeX - minTreeX),
      height: Math.max(0, maxTreeY - minTreeY),
    };

    const annotations = entityList.filter(
      (e) => e.primitiveType === "Annotation" || e.primitiveType === "Callout",
    );
    for (const ann of annotations) {
      const targetId = ann.properties?.targetEntityId as string | undefined;
      const targetPos = targetId ? positions.get(targetId) : null;
      if (targetPos) {
        positions.set(ann.id, {
          x: targetPos.x + 90,
          y: targetPos.y - 10,
        });
      } else {
        positions.set(ann.id, {
          x: bounds.x + bounds.width + 40,
          y: bounds.y + 10,
        });
      }
    }

    for (const entity of entityList) {
      if (!positions.has(entity.id)) {
        const prev = previousLayout?.get(entity.id);
        if (prev) {
          positions.set(entity.id, prev);
        } else {
          positions.set(entity.id, {
            x: bounds.x,
            y: bounds.y + bounds.height + 40,
          });
        }
      }
    }

    const collisionBoxes: CollisionBox[] = [];
    for (const entity of entityList) {
      const pos = positions.get(entity.id);
      if (!pos) {
        continue;
      }
      const isAnn =
        entity.primitiveType === "Annotation" ||
        entity.primitiveType === "Callout";
      const b = deriveEntityBounds(entity, pos);
      collisionBoxes.push({
        id: entity.id,
        x: pos.x,
        y: pos.y,
        width: b.width,
        height: b.height,
        fixed: !isAnn,
        priority: isAnn ? 1 : 10,
      });
    }
    const resolvedPos = resolveLayoutCollisions(collisionBoxes, 20);
    for (const [id, pos] of resolvedPos) {
      positions.set(id, pos);
    }

    return { positions, bounds };
}
