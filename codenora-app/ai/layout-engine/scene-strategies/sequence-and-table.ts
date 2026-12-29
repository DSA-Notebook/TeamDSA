/**
 * Scene strategies for Swimlane / Sequence interactions and Table / Memory stacks.
 */

import type { SceneGraph, SemanticEntity } from "../../scene-graph";
import type { CollisionBox, LayoutBounds, LayoutPoint } from "../types";
import {
  computeSceneBounds,
  resolveLayoutCollisions,
} from "../collision-and-geometry";
import { deriveEntityBounds } from "../entity-bounds";

export function layoutSwimlaneOrSequenceScene(
  entityList: SemanticEntity[],
  actorEntities: SemanticEntity[],
  origin: LayoutPoint,
  positions: Map<string, LayoutPoint>,
  previousLayout?: Map<string, LayoutPoint>,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } {
    const maxActorWidth = Math.max(
      140,
      ...actorEntities.map((a) => deriveEntityBounds(a).width),
    );
    const actorSpacing = Math.max(420, maxActorWidth + 240);
    const actorPositions: LayoutPoint[] = [];

    for (let i = 0; i < actorEntities.length; i++) {
      const actor = actorEntities[i];
      const prevPos = previousLayout?.get(actor.id);
      const pos = prevPos ?? { x: origin.x + i * actorSpacing, y: origin.y };
      positions.set(actor.id, pos);
      actorPositions.push(pos);
    }

    const nonActorEntities = entityList.filter(
      (e) => !actorEntities.some((a) => a.id === e.id),
    );
    const actorBottomY =
      origin.y + Math.max(...actorEntities.map((a) => deriveEntityBounds(a).height)) + 48;
    let currentY = actorBottomY;

    for (const entity of nonActorEntities) {
      const prevPos = previousLayout?.get(entity.id);
      const b = deriveEntityBounds(entity);
      if (prevPos) {
        positions.set(entity.id, prevPos);
      } else {
        const spanCenterX =
          (actorPositions[0].x +
            actorPositions[actorPositions.length - 1].x +
            maxActorWidth) /
          2;
        positions.set(entity.id, { x: spanCenterX - b.width / 2, y: currentY });
        currentY += b.height + 28;
      }
    }

    const seqBoxes: CollisionBox[] = entityList
      .filter((e) => positions.has(e.id))
      .map((e) => {
        const p = positions.get(e.id)!;
        const b = deriveEntityBounds(e, p);
        const isActor = actorEntities.some((a) => a.id === e.id);
        return {
          id: e.id,
          x: p.x,
          y: p.y,
          width: b.width,
          height: b.height,
          fixed: isActor,
          priority: isActor ? 10 : 3,
        };
      });
    const resolvedSeq = resolveLayoutCollisions(seqBoxes, 24);
    for (const [id, rp] of resolvedSeq.entries()) {
      positions.set(id, rp);
    }

    const allSeqBounds = entityList
      .filter((e) => positions.has(e.id))
      .map((e) => deriveEntityBounds(e, positions.get(e.id)!));
    const seqTotalBounds = computeSceneBounds(allSeqBounds);

    return {
      positions,
      bounds: {
        x: seqTotalBounds.x,
        y: seqTotalBounds.y,
        width: Math.max(420, seqTotalBounds.width),
        height: Math.max(180, seqTotalBounds.height),
      },
    };
}

export function layoutTableOrMemoryScene(
  graph: SceneGraph,
  entityList: SemanticEntity[],
  origin: LayoutPoint,
  positions: Map<string, LayoutPoint>,
  previousLayout?: Map<string, LayoutPoint>,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } {
    const memoryBlocks = entityList.filter(
      (e) => e.primitiveType !== "Annotation" && e.primitiveType !== "Callout",
    );

    const isAllTables =
      memoryBlocks.length > 0 &&
      memoryBlocks.every((e) => e.primitiveType === "Table");

    if (isAllTables && memoryBlocks.length >= 2) {
      // Coherent Multi-Table Layout (Relational Queries, Matrix operations, Comparisons)
      // Identify output/result tables (target of relationships or labeled 'result'/'joined'/'output')
      const targetTableIds = new Set<string>();
      for (const rel of graph.relationships.values()) {
        targetTableIds.add(rel.targetEntityId);
      }

      const inputTables: SemanticEntity[] = [];
      const resultTables: SemanticEntity[] = [];

      for (const t of memoryBlocks) {
        const idLower = t.id.toLowerCase();
        const labelLower = (t.label || "").toLowerCase();
        const isDerived =
          targetTableIds.has(t.id) ||
          idLower.includes("result") ||
          idLower.includes("output") ||
          idLower.includes("joined") ||
          labelLower.includes("result") ||
          labelLower.includes("output") ||
          labelLower.includes("joined");

        if (isDerived && memoryBlocks.length > 1) {
          resultTables.push(t);
        } else {
          inputTables.push(t);
        }
      }

      const activeInputs = inputTables.length > 0 ? inputTables : memoryBlocks;
      const activeResults = inputTables.length > 0 ? resultTables : [];

      let currentX = origin.x;
      let maxRow1Height = 0;
      const tableBoundsMap = new Map<string, LayoutBounds>();

      // Layout input tables side by side
      for (const table of activeInputs) {
        const b = deriveEntityBounds(table);
        tableBoundsMap.set(table.id, b);
        const prevPos = previousLayout?.get(table.id);
        if (prevPos) {
          positions.set(table.id, prevPos);
          maxRow1Height = Math.max(maxRow1Height, b.height);
          currentX = Math.max(currentX, prevPos.x + b.width + 48);
        } else {
          positions.set(table.id, { x: currentX, y: origin.y });
          maxRow1Height = Math.max(maxRow1Height, b.height);
          currentX += b.width + 48;
        }
      }

      const row1Width = Math.max(160, currentX - origin.x - 48);

      // Layout result tables centered below input tables
      if (activeResults.length > 0) {
        const row2Y = origin.y + maxRow1Height + 56;
        let resX = origin.x;
        let maxRow2Height = 0;

        for (const resTable of activeResults) {
          const b = deriveEntityBounds(resTable);
          tableBoundsMap.set(resTable.id, b);
          const prevPos = previousLayout?.get(resTable.id);
          if (prevPos) {
            positions.set(resTable.id, prevPos);
            maxRow2Height = Math.max(maxRow2Height, b.height);
          } else {
            const centeredX = Math.max(
              origin.x,
              origin.x + (row1Width - b.width) / 2,
            );
            const posX = activeResults.length === 1 ? centeredX : resX;
            positions.set(resTable.id, { x: posX, y: row2Y });
            resX += b.width + 48;
            maxRow2Height = Math.max(maxRow2Height, b.height);
          }
        }
      }

      // Position annotations relative to their target table
      const annotations = entityList.filter(
        (e) =>
          e.primitiveType === "Annotation" || e.primitiveType === "Callout",
      );
      for (const ann of annotations) {
        const prevPos = previousLayout?.get(ann.id);
        if (prevPos) {
          positions.set(ann.id, prevPos);
        } else {
          const targetId = ann.properties?.targetEntityId as string | undefined;
          const targetPos = targetId ? positions.get(targetId) : null;
          const targetBounds = targetId ? tableBoundsMap.get(targetId) : null;
          if (targetPos && targetBounds) {
            positions.set(ann.id, {
              x: targetPos.x + targetBounds.width + 24,
              y: targetPos.y + 10,
            });
          } else {
            positions.set(ann.id, {
              x: origin.x + Math.max(row1Width, 300) + 40,
              y: origin.y + 10,
            });
          }
        }
      }

      let maxX = origin.x;
      let maxY = origin.y;
      for (const [id, pos] of positions.entries()) {
        const b = tableBoundsMap.get(id) ?? { width: 140, height: 70 };
        maxX = Math.max(maxX, pos.x + b.width);
        maxY = Math.max(maxY, pos.y + b.height);
      }

      return {
        positions,
        bounds: {
          x: origin.x,
          y: origin.y,
          width: Math.max(160, maxX - origin.x),
          height: Math.max(80, maxY - origin.y),
        },
      };
    }

    // Default vertical stack layout for MemoryBlocks, single tables, or records
    let currentY = origin.y;
    let maxW = 160;

    for (const block of memoryBlocks) {
      const b = deriveEntityBounds(block);
      maxW = Math.max(maxW, b.width);
      const prevPos = previousLayout?.get(block.id);
      if (prevPos) {
        positions.set(block.id, prevPos);
      } else {
        positions.set(block.id, { x: origin.x, y: currentY });
        currentY += b.height + 24;
      }
    }

    const annotations = entityList.filter(
      (e) => e.primitiveType === "Annotation" || e.primitiveType === "Callout",
    );
    for (const ann of annotations) {
      const prevPos = previousLayout?.get(ann.id);
      if (prevPos) {
        positions.set(ann.id, prevPos);
      } else {
        positions.set(ann.id, { x: origin.x + maxW + 40, y: origin.y + 10 });
      }
    }

    return {
      positions,
      bounds: {
        x: origin.x,
        y: origin.y,
        width: maxW + (annotations.length > 0 ? 240 : 0),
        height: Math.max(80, currentY - origin.y),
      },
    };
}
