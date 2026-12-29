/**
 * Generic multi-region composition planner (PRIMARY vs SUPPORTING vs TEMPORARY/OVERLAY).
 */

import type { SceneGraph, SemanticEntity } from "../../scene-graph";
import type {
  CanvasViewportConstraints,
  CollisionBox,
  LayoutBounds,
  LayoutPoint,
  UsableCanvasRegion,
} from "../types";
import { resolveLayoutCollisions } from "../collision-and-geometry";
import { deriveEntityBounds, measureEntityBounds } from "../entity-bounds";
import { applyRelativePlacements } from "../scene-helpers";

export type ComputeSceneGraphLayoutFn = (
  graph: SceneGraph,
  origin?: LayoutPoint,
  previousLayout?: Map<string, LayoutPoint>,
  viewport?: CanvasViewportConstraints,
) => { positions: Map<string, LayoutPoint>; bounds: LayoutBounds };

export function isLegendOrSummaryEntity(e: SemanticEntity): boolean {
  const role = (e.semanticRole || "").toLowerCase();
  const idAndLabel = `${e.id} ${e.label || ""}`.toLowerCase();
  return (
    role === "legend" ||
    role === "summary" ||
    role === "complexity" ||
    /^(?:legend|key|complexity|summary)[-_]?/i.test(e.id) ||
    /\b(?:legend|color key)\b/i.test(idAndLabel)
  );
}

export function isSupportingEntity(e: SemanticEntity): boolean {
  return (
    e.primitiveType === "Table" ||
    e.semanticRole === "table" ||
    e.primitiveType === "QueueItem" ||
    e.primitiveType === "QueueElement" ||
    e.primitiveType === "Metrics" ||
    e.properties?.isSupporting === true ||
    isLegendOrSummaryEntity(e) ||
    /^table[-_]|dist[-_]table|freq[-_]table|state[-_]table|[-_]queue$/i.test(
      e.id,
    )
  );
}

export function layoutMultiRegionComposition(
  graph: SceneGraph,
  entityList: SemanticEntity[],
  origin: LayoutPoint,
  usableRegion: UsableCanvasRegion,
  positions: Map<string, LayoutPoint>,
  computeSceneGraphLayout: ComputeSceneGraphLayoutFn,
  previousLayout?: Map<string, LayoutPoint>,
  viewport?: CanvasViewportConstraints,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } | null {
  const isPrimarySubGraph = Boolean(graph.metadata?._isPrimarySubGraph);

  const isTemporaryOrAnnotation = (e: SemanticEntity): boolean => {
    if (isLegendOrSummaryEntity(e)) {
      return false;
    }
    return (
      e.primitiveType === "Annotation" ||
      e.primitiveType === "Callout" ||
      e.primitiveType === "Pointer" ||
      e.semanticRole === "pointer" ||
      /^(?:pointer|temp|marker|callout[-_]temp)/i.test(e.id) ||
      /^(low|high|mid|left|right|i|j|k|head|tail|pivot)$/i.test(e.label || "")
    );
  };

  const supportingEntities = entityList.filter(isSupportingEntity);
  const compositionPrimaryEntities = entityList.filter(
    (e) => !isSupportingEntity(e) && !isTemporaryOrAnnotation(e),
  );

  if (
    !isPrimarySubGraph &&
    supportingEntities.length > 0 &&
    compositionPrimaryEntities.length > 0
  ) {
    // 1. Primary Region: Run domain layout strictly on primary entities
    const primaryEntityMap = new Map<string, SemanticEntity>();
    for (const ent of compositionPrimaryEntities) {
      primaryEntityMap.set(ent.id, ent);
    }
    // Retain annotations and pointers associated with primary entities
    for (const ent of entityList.filter(isTemporaryOrAnnotation)) {
      primaryEntityMap.set(ent.id, ent);
    }
    const primaryRelMap = new Map<string, any>();
    for (const [rId, rel] of graph.relationships.entries()) {
      if (
        primaryEntityMap.has(rel.sourceEntityId) &&
        primaryEntityMap.has(rel.targetEntityId)
      ) {
        primaryRelMap.set(rId, rel);
      }
    }
    const primaryHasGraph = compositionPrimaryEntities.some(
      (e) => e.primitiveType === "GraphNode",
    );
    const primaryHasTree = compositionPrimaryEntities.some(
      (e) => e.primitiveType === "TreeNode",
    );
    const strippedStrategy =
      graph.metadata?.layoutStrategy === "tabular" ||
      graph.metadata?.layoutStrategy === "table" ||
      graph.metadata?.layoutStrategy === "memory"
        ? primaryHasGraph
          ? "graph"
          : primaryHasTree
          ? "tree"
          : undefined
        : graph.metadata?.layoutStrategy;

    const primaryGraph: SceneGraph = {
      ...graph,
      metadata: {
        ...graph.metadata,
        layoutStrategy: strippedStrategy,
        conceptType: primaryHasGraph
          ? "graph"
          : primaryHasTree
          ? "tree"
          : graph.metadata?.conceptType === "tabular"
          ? undefined
          : graph.metadata?.conceptType,
        _isPrimarySubGraph: true,
      },
      entities: primaryEntityMap,
      relationships: primaryRelMap,
    };

    const primaryLayout = computeSceneGraphLayout(
      primaryGraph,
      origin,
      previousLayout,
      viewport,
    );
    for (const [id, pt] of primaryLayout.positions.entries()) {
      positions.set(id, pt);
    }
    const pBounds = primaryLayout.bounds;

    // 2. Supporting Region: Content-aware placement
    // Group queue containers cleanly into horizontal strips while placing Tables & Legends without overlap
    const suppStartX = pBounds.x + pBounds.width + 80;
    const suppStartY = pBounds.y;
    let currentSuppX = suppStartX;
    let currentSuppY = suppStartY;
    let strategy = "SIDE_BY_SIDE";

    const maxAllowedRightEdge = viewport
      ? usableRegion.origin.x + usableRegion.usableWidth
      : 1450;

    // If placing side-by-side exceeds available viewport width or primary is very wide, stack below
    if (currentSuppX > maxAllowedRightEdge - 220 || pBounds.width > maxAllowedRightEdge * 0.72) {
      strategy = "STACKED";
      currentSuppX = Math.max(origin.x, pBounds.x);
      currentSuppY = pBounds.y + pBounds.height + 64;
    }

    const regionOriginX = currentSuppX;
    const regionOriginY = currentSuppY;
    let maxSuppX = currentSuppX;
    let maxSuppY = currentSuppY;

    // Group QueueItems by containerId so each queue renders horizontally left-to-right
    const queueGroups = new Map<string, SemanticEntity[]>();
    const standaloneSupporting: SemanticEntity[] = [];
    for (const suppEnt of supportingEntities) {
      if (
        suppEnt.primitiveType === "QueueItem" ||
        suppEnt.primitiveType === "QueueElement"
      ) {
        const cId =
          (suppEnt.properties?.containerId as string | undefined) || "queue";
        const arr = queueGroups.get(cId) || [];
        arr.push(suppEnt);
        queueGroups.set(cId, arr);
      } else {
        standaloneSupporting.push(suppEnt);
      }
    }

    // Place standalone tables/metrics first, then horizontal queues, then legends at bottom
    const tablesAndMetrics = standaloneSupporting.filter(
      (e) => !isLegendOrSummaryEntity(e),
    );
    const legendsAndSummaries = standaloneSupporting.filter(
      isLegendOrSummaryEntity,
    );

    const placedSupportingBounds: LayoutBounds[] = [];
    const overlapsExistingOrPrimary = (cand: LayoutBounds): boolean => {
      if (
        cand.x < pBounds.x + pBounds.width + 24 &&
        cand.x + cand.width + 24 > pBounds.x &&
        cand.y < pBounds.y + pBounds.height + 24 &&
        cand.y + cand.height + 24 > pBounds.y
      ) {
        return true;
      }
      return placedSupportingBounds.some(
        (other) =>
          cand.x < other.x + other.width + 20 &&
          cand.x + cand.width + 20 > other.x &&
          cand.y < other.y + other.height + 20 &&
          cand.y + cand.height + 20 > other.y,
      );
    };

    for (const suppEnt of tablesAndMetrics) {
      const b = measureEntityBounds(suppEnt);
      const prev = previousLayout?.get(suppEnt.id);
      const canUsePrev =
        Boolean(prev) &&
        !overlapsExistingOrPrimary({
          x: prev!.x,
          y: prev!.y,
          width: b.width,
          height: b.height,
        });
      const pos: LayoutPoint = canUsePrev ? prev! : { x: currentSuppX, y: currentSuppY };
      positions.set(suppEnt.id, pos);
      placedSupportingBounds.push({ x: pos.x, y: pos.y, width: b.width, height: b.height });

      maxSuppX = Math.max(maxSuppX, pos.x + b.width);
      maxSuppY = Math.max(maxSuppY, pos.y + b.height);

      if (strategy === "SIDE_BY_SIDE") {
        currentSuppY = Math.max(currentSuppY + b.height + 32, pos.y + b.height + 32);
      } else {
        currentSuppX = Math.max(currentSuppX + b.width + 48, pos.x + b.width + 48);
      }
    }

    for (const [, qItems] of queueGroups.entries()) {
      qItems.sort(
        (a, b) =>
          Number(a.properties?.index ?? 0) - Number(b.properties?.index ?? 0),
      );
      let qCursorX = strategy === "SIDE_BY_SIDE" ? regionOriginX : currentSuppX;
      const qY = strategy === "SIDE_BY_SIDE" ? currentSuppY : regionOriginY;
      let qMaxH = 0;
      for (const item of qItems) {
        const b = measureEntityBounds(item);
        positions.set(item.id, { x: qCursorX, y: qY });
        maxSuppX = Math.max(maxSuppX, qCursorX + b.width);
        maxSuppY = Math.max(maxSuppY, qY + b.height);
        qCursorX += b.width + 14;
        qMaxH = Math.max(qMaxH, b.height);
      }
      if (strategy === "SIDE_BY_SIDE") {
        currentSuppY += qMaxH + 36;
      } else {
        currentSuppX = qCursorX + 40;
      }
    }

    for (const legEnt of legendsAndSummaries) {
      const b = deriveEntityBounds(legEnt);
      const pos: LayoutPoint = {
        x: strategy === "SIDE_BY_SIDE" ? regionOriginX : currentSuppX,
        y: strategy === "SIDE_BY_SIDE" ? currentSuppY : regionOriginY,
      };
      positions.set(legEnt.id, pos);
      maxSuppX = Math.max(maxSuppX, pos.x + b.width);
      maxSuppY = Math.max(maxSuppY, pos.y + b.height);
      if (strategy === "SIDE_BY_SIDE") {
        currentSuppY += b.height + 28;
      } else {
        currentSuppX += b.width + 36;
      }
    }

    console.info(
      `[COGNORA][LAYOUT][COMPOSITION] primaryRegion=${JSON.stringify(pBounds)} supportingRegions=${JSON.stringify({ x: regionOriginX, y: regionOriginY, width: Math.max(0, maxSuppX - regionOriginX), height: Math.max(0, maxSuppY - regionOriginY) })} strategy=${strategy}`,
    );

    applyRelativePlacements(entityList, positions);

    // 3. Collision Resolution Safety Net across BOTH primary bounding box AND sibling supporting entities
    const suppCollisionBoxes: CollisionBox[] = [
      {
        id: "__primary_region_guard__",
        x: pBounds.x,
        y: pBounds.y,
        width: Math.max(10, pBounds.width),
        height: Math.max(10, pBounds.height),
        fixed: true,
        priority: 100,
      },
    ];
    for (const ent of entityList) {
      if (!positions.has(ent.id)) continue;
      const isSupporting = supportingEntities.some((s) => s.id === ent.id);
      if (!isSupporting && !ent.properties?.relativeTo) continue;
      const pos = positions.get(ent.id)!;
      const b = measureEntityBounds(ent);
      suppCollisionBoxes.push({
        id: ent.id,
        x: pos.x,
        y: pos.y,
        width: b.width,
        height: b.height,
        fixed: Boolean(ent.properties?.relativeTo),
        priority: ent.properties?.relativeTo ? 8 : 4,
      });
    }
    const resolvedSupp = resolveLayoutCollisions(suppCollisionBoxes, 28);
    for (const ent of entityList) {
      const rp = resolvedSupp.get(ent.id);
      if (rp) {
        const b = measureEntityBounds(ent);
        positions.set(ent.id, rp);
        maxSuppX = Math.max(maxSuppX, rp.x + b.width);
        maxSuppY = Math.max(maxSuppY, rp.y + b.height);
      }
    }

    const minX = Math.min(
      pBounds.x,
      ...Array.from(positions.values()).map((p) => p.x),
    );
    const minY = Math.min(
      pBounds.y,
      ...Array.from(positions.values()).map((p) => p.y),
    );
    const maxX = Math.max(pBounds.x + pBounds.width, maxSuppX);
    const maxY = Math.max(pBounds.y + pBounds.height, maxSuppY);

    return {
      positions,
      bounds: {
        x: minX,
        y: minY,
        width: Math.max(300, maxX - minX),
        height: Math.max(160, maxY - minY),
      },
    };
  }

  return null;
}
