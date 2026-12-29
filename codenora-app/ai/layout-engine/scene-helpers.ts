/**
 * Scene layout fingerprinting, relative placement propagation, and pointer placement helpers.
 */

import type { SceneGraph, SemanticEntity } from "../scene-graph";
import type {
  CanvasViewportConstraints,
  LayoutBounds,
  LayoutPoint,
} from "./types";
import {
  checkAABBCollision,
  computeSceneBounds,
} from "./collision-and-geometry";
import { deriveEntityBounds } from "./entity-bounds";

export function buildSceneLayoutFingerprint(
  graph: SceneGraph,
  origin: LayoutPoint,
  viewport?: CanvasViewportConstraints,
): string {
  const ents = Array.from(graph.entities.values())
    .filter((e) => !e.properties?.isAliasOf)
    .map((e) => [
      e.id,
      e.primitiveType,
      e.semanticRole || "",
      e.label || "",
      Array.isArray(e.properties?.rows) ? e.properties.rows.length : 0,
      Array.isArray(e.properties?.elements) ? e.properties.elements.length : 0,
      e.properties?.relativeTo || "",
      e.properties?.placement || "",
    ])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  const rels = Array.from(graph.relationships.values())
    .map((r) => `${r.id}:${r.sourceEntityId}->${r.targetEntityId}:${r.type || ""}`)
    .sort();
  return JSON.stringify({
    o: origin,
    v: viewport ? [viewport.viewportWidth, viewport.viewportHeight, viewport.rightInset || 0] : null,
    isPrimary: Boolean(graph.metadata?._isPrimarySubGraph),
    ents,
    rels,
  });
}

export function applyRelativePlacements(
  entityList: SemanticEntity[],
  positions: Map<string, LayoutPoint>,
  gap = 40,
): void {
  const resolveAnchorBounds = (refId: string): LayoutBounds | null => {
    const exact = entityList.find((e) => e.id === refId && positions.has(e.id));
    if (exact) {
      return deriveEntityBounds(exact, positions.get(exact.id)!);
    }
    const compoundMatches = entityList.filter(
      (e) =>
        positions.has(e.id) &&
        (e.id.startsWith(`${refId}-`) || e.properties?.groupId === refId),
    );
    if (compoundMatches.length > 0) {
      return computeSceneBounds(
        compoundMatches.map((m) => deriveEntityBounds(m, positions.get(m.id)!)),
      );
    }
    return null;
  };

  // Run 2 passes so chained relativeTo references (e.g. A -> B -> C) resolve cleanly
  for (let pass = 0; pass < 2; pass++) {
    for (const entity of entityList) {
      const relTargetId =
        typeof entity.properties?.relativeTo === "string"
          ? entity.properties.relativeTo
          : undefined;
      if (!relTargetId || relTargetId === entity.id) continue;
      if (entity.primitiveType === "Pointer") continue;

      const anchorBounds = resolveAnchorBounds(relTargetId);
      if (!anchorBounds) continue;

      const selfBounds = deriveEntityBounds(entity);
      const placement = String(entity.properties?.placement || "right_of").toLowerCase();

      if (placement === "right_of") {
        positions.set(entity.id, {
          x: anchorBounds.x + anchorBounds.width + gap,
          y: anchorBounds.y,
        });
      } else if (placement === "left_of") {
        positions.set(entity.id, {
          x: anchorBounds.x - selfBounds.width - gap,
          y: anchorBounds.y,
        });
      } else if (placement === "below") {
        positions.set(entity.id, {
          x: anchorBounds.x,
          y: anchorBounds.y + anchorBounds.height + gap,
        });
      } else if (placement === "above") {
        positions.set(entity.id, {
          x: anchorBounds.x,
          y: anchorBounds.y - selfBounds.height - gap,
        });
      } else if (placement === "inside") {
        positions.set(entity.id, {
          x: anchorBounds.x + 24,
          y: anchorBounds.y + 36,
        });
      }
    }
  }
}


/**
 * Shared collision-free pointer placement helper for arrays, linked lists, and hybrid trees.
 * Honors explicit `placement` ("above" | "below") first, enforces border clearance,
 * and staggers colliding adjacent pointers vertically so badges never overlap.
 */
export function positionPointerEntities(
  entityList: SemanticEntity[],
  positions: Map<string, LayoutPoint>,
  graph: SceneGraph,
  targetW: number,
  targetH: number,
  belowRegex: RegExp = /^(high|right|j|tail|pivot)/i,
): void {
  const placedPointerBounds: LayoutBounds[] = [];
  const ptrW = 72;
  const ptrH = 34;
  const clearanceY = 24;

  for (const entity of entityList) {
    if (positions.has(entity.id)) continue;

    const isPointer =
      entity.semanticRole === "pointer" ||
      /^ptr-/i.test(entity.id) ||
      entity.primitiveType === "Pointer" ||
      /^(low|high|mid|left|right|i|j|k|head|tail|pivot|curr|prev|p|q)$/i.test(
        entity.label || "",
      );
    if (!isPointer) continue;

    let targetId: string | undefined =
      (entity.properties?.targetId as string) ||
      (entity.properties?.target as string) ||
      (entity.properties?.pointingTo as string);

    if (!targetId) {
      for (const rel of graph.relationships.values()) {
        if (rel.sourceEntityId === entity.id && positions.has(rel.targetEntityId)) {
          targetId = rel.targetEntityId;
          break;
        }
      }
    }

    if (!targetId || !positions.has(targetId)) continue;

    const targetPos = positions.get(targetId)!;
    const explicitPlacement = String(entity.properties?.placement || "").toLowerCase();
    const label = (entity.label || entity.id).toLowerCase();
    const placeBelow =
      explicitPlacement === "below"
        ? true
        : explicitPlacement === "above"
        ? false
        : belowRegex.test(label);

    const candX = Math.max(20, targetPos.x + (targetW - ptrW) / 2);
    let candY = placeBelow
      ? targetPos.y + targetH + clearanceY
      : targetPos.y - ptrH - clearanceY;

    // Stagger vertically outward if overlapping any sibling pointer badge
    let attempts = 0;
    while (
      attempts < 6 &&
      placedPointerBounds.some((other) =>
        checkAABBCollision(
          { x: candX, y: candY, width: ptrW, height: ptrH },
          other,
          10,
        ),
      )
    ) {
      candY += placeBelow ? ptrH + 12 : -(ptrH + 12);
      attempts++;
    }
    if (candY < 20) {
      candY = targetPos.y + targetH + clearanceY + attempts * (ptrH + 12);
    }

    positions.set(entity.id, { x: candX, y: candY });
    placedPointerBounds.push({ x: candX, y: candY, width: ptrW, height: ptrH });
  }
}

