/**
 * Generic concept layout strategy for cyclic / loop topologies.
 */

import type { SceneGraph, SemanticEntity } from "../../scene-graph";
import type { CollisionBox, LayoutPoint } from "../types";
import {
  checkAABBCollision,
  resolveLayoutCollisions,
} from "../collision-and-geometry";
import { deriveEntityBounds } from "../entity-bounds";

export function layoutGenericLoopScene(
  graph: SceneGraph,
  activeEntities: SemanticEntity[],
  dirAdj: Map<string, string[]>,
  inDegrees: Map<string, number>,
  outDegrees: Map<string, number>,
  resolveEntityId: (idOrLabel: string) => string,
  origin: LayoutPoint,
  positions: Map<string, LayoutPoint>,
  previousLayout?: Map<string, LayoutPoint>,
): void {
    // Partition cycle ring nodes vs external source/trigger nodes (in=0) vs sink nodes (out=0)
    const externalSources = activeEntities.filter(
      (e) => (inDegrees.get(e.id) ?? 0) === 0 && (outDegrees.get(e.id) ?? 0) > 0,
    );
    const externalSinks = activeEntities.filter(
      (e) => (outDegrees.get(e.id) ?? 0) === 0 && (inDegrees.get(e.id) ?? 0) > 0,
    );
    const isolatedExtras = activeEntities.filter(
      (e) => (inDegrees.get(e.id) ?? 0) === 0 && (outDegrees.get(e.id) ?? 0) === 0,
    );

    const ringSet = activeEntities.filter(
      (e) =>
        !externalSources.includes(e) &&
        !externalSinks.includes(e) &&
        !isolatedExtras.includes(e),
    );
    const unorderedRing = ringSet.length >= 3 ? ringSet : activeEntities;

    // Order ring nodes sequentially along directed edges so consecutive cycle stages sit side-by-side clockwise
    const ringIdSet = new Set(unorderedRing.map((e) => e.id));
    const orderedRing: SemanticEntity[] = [];
    const ringVisited = new Set<string>();
    const entityById = new Map(unorderedRing.map((e) => [e.id, e]));

    const dfsOrder = (currId: string) => {
      if (ringVisited.has(currId)) return;
      ringVisited.add(currId);
      const ent = entityById.get(currId);
      if (ent) orderedRing.push(ent);
      for (const nxt of dirAdj.get(currId) || []) {
        if (ringIdSet.has(nxt) && !ringVisited.has(nxt)) {
          dfsOrder(nxt);
        }
      }
    };
    if (unorderedRing.length > 0) {
      dfsOrder(unorderedRing[0].id);
      for (const e of unorderedRing) {
        if (!ringVisited.has(e.id)) {
          dfsOrder(e.id);
        }
      }
    }

    // Only reuse previous ring positions if EVERY ring/external node was already placed without collisions
    let canReuseRing =
      previousLayout !== undefined &&
      activeEntities.length > 0 &&
      activeEntities.every((e) => previousLayout.has(e.id));
    if (canReuseRing && previousLayout) {
      const prevBoxes = activeEntities.map((e) =>
        deriveEntityBounds(e, previousLayout.get(e.id)!),
      );
      for (let i = 0; i < prevBoxes.length && canReuseRing; i++) {
        for (let j = i + 1; j < prevBoxes.length; j++) {
          if (checkAABBCollision(prevBoxes[i], prevBoxes[j], 16)) {
            canReuseRing = false;
            break;
          }
        }
      }
    }

    // Dynamically size ring radius from circumference needed by all node bounding boxes + edge spacing
    const totalSpan = orderedRing.reduce((sum, e) => {
      const b = deriveEntityBounds(e);
      return sum + Math.max(b.width, b.height) + 64;
    }, 0);
    const radius = Math.max(210, Math.round(totalSpan / (2 * Math.PI)));
    const ringPadding = externalSources.length > 0 ? 150 : 60;
    const cx = origin.x + radius + ringPadding;
    const cy = origin.y + radius + 90;
    const n = orderedRing.length;
    const nodeAngles = new Map<string, number>();

    for (let i = 0; i < n; i++) {
      const ent = orderedRing[i];
      const angle = (2 * Math.PI * i) / n - Math.PI / 2;
      nodeAngles.set(ent.id, angle);
      if (canReuseRing && previousLayout?.has(ent.id)) {
        positions.set(ent.id, previousLayout.get(ent.id)!);
      } else {
        const b = deriveEntityBounds(ent);
        const x = Math.round(cx + radius * Math.cos(angle) - b.width / 2);
        const y = Math.round(cy + radius * Math.sin(angle) - b.height / 2);
        positions.set(ent.id, { x, y });
      }
    }

    // Position external sources (e.g. Sunlight) outside the ring near their primary target
    for (let sIdx = 0; sIdx < externalSources.length; sIdx++) {
      const src = externalSources[sIdx];
      const targets = dirAdj.get(src.id) || [];
      const targetAngle =
        (targets[0] ? nodeAngles.get(targets[0]) : undefined) ??
        -Math.PI * 0.75 + sIdx * 0.4;
      const b = deriveEntityBounds(src);
      const extRadius = radius + 165;
      const x = Math.round(cx + extRadius * Math.cos(targetAngle) - b.width / 2);
      const y = Math.round(cy + extRadius * Math.sin(targetAngle) - b.height / 2);
      positions.set(
        src.id,
        canReuseRing && previousLayout?.has(src.id)
          ? previousLayout.get(src.id)!
          : { x, y },
      );
    }

    // Position external sinks outside the ring near their feeder
    for (let kIdx = 0; kIdx < externalSinks.length; kIdx++) {
      const snk = externalSinks[kIdx];
      let feederId: string | undefined;
      for (const rel of graph.relationships.values()) {
        if (resolveEntityId(rel.targetEntityId) === snk.id) {
          feederId = resolveEntityId(rel.sourceEntityId);
          break;
        }
      }
      const feederAngle =
        (feederId ? nodeAngles.get(feederId) : undefined) ??
        Math.PI * 0.25 + kIdx * 0.4;
      const b = deriveEntityBounds(snk);
      const extRadius = radius + 165;
      const x = Math.round(cx + extRadius * Math.cos(feederAngle) - b.width / 2);
      const y = Math.round(cy + extRadius * Math.sin(feederAngle) - b.height / 2);
      positions.set(
        snk.id,
        canReuseRing && previousLayout?.has(snk.id)
          ? previousLayout.get(snk.id)!
          : { x, y },
      );
    }

    // Position isolated extras cleanly along the right margin outside the ring
    let extraY = cy - radius;
    for (const ext of isolatedExtras) {
      const b = deriveEntityBounds(ext);
      positions.set(
        ext.id,
        canReuseRing && previousLayout?.has(ext.id)
          ? previousLayout.get(ext.id)!
          : {
              x: Math.round(cx + radius + 160),
              y: extraY,
            },
      );
      extraY += b.height + 28;
    }

    // Guarantee zero AABB overlap among cycle ring/external cards of arbitrary dimensions
    const ringCollisionBoxes: CollisionBox[] = [];
    for (const ent of [
      ...orderedRing,
      ...externalSources,
      ...externalSinks,
      ...isolatedExtras,
    ]) {
      const p = positions.get(ent.id);
      if (!p) continue;
      const b = deriveEntityBounds(ent, p);
      ringCollisionBoxes.push({
        id: ent.id,
        x: p.x,
        y: p.y,
        width: b.width,
        height: b.height,
        fixed: false,
        priority: 5,
      });
    }
    const resolvedRing = resolveLayoutCollisions(ringCollisionBoxes, 28);
    for (const [id, rp] of resolvedRing.entries()) {
      positions.set(id, rp);
    }
}
