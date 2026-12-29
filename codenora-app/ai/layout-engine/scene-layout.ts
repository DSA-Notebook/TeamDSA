/**
 * Scene graph layout orchestrator with caching, topology classification,
 * strategy dispatch, annotation placement, collision resolution, and bounds sanitization.
 */

import type { SceneGraph, SemanticEntity } from "../scene-graph";
import type {
  CanvasViewportConstraints,
  CollisionBox,
  LayoutBounds,
  LayoutPoint,
} from "./types";
import { SCENE_LAYOUT_CACHE_MAX } from "./constants";
import {
  checkAABBCollision,
  computeSceneBounds,
  findBestAnnotationPosition,
  resolveLayoutCollisions,
  resolveUsableCanvasRegion,
} from "./collision-and-geometry";
import { deriveEntityBounds } from "./entity-bounds";
import {
  applyRelativePlacements,
  buildSceneLayoutFingerprint,
} from "./scene-helpers";
import { layoutMultiRegionComposition } from "./scene-strategies/multi-region-composition";
import {
  layoutCompositeTreeAndArray,
  layoutPureTree,
} from "./scene-strategies/tree-and-composite";
import {
  layoutArrayScene,
  layoutGraphScene,
  layoutLinkedListScene,
  layoutQueueScene,
  layoutStackScene,
} from "./scene-strategies/linear-and-graph";
import {
  layoutSwimlaneOrSequenceScene,
  layoutTableOrMemoryScene,
} from "./scene-strategies/sequence-and-table";
import { layoutGenericLoopScene } from "./scene-strategies/generic-loop-layout";
import { layoutGenericDagScene } from "./scene-strategies/generic-dag-layout";

const sceneLayoutCache = new Map<
  string,
  { positions: Map<string, LayoutPoint>; bounds: LayoutBounds }
>();

export function computeSceneGraphLayout(
  graph: SceneGraph,
  origin: LayoutPoint = { x: 100, y: 100 },
  previousLayout?: Map<string, LayoutPoint>,
  viewport?: CanvasViewportConstraints,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } {
  const shouldCache =
    !previousLayout &&
    !graph.metadata?._isPrimarySubGraph &&
    graph.entities.size > 0 &&
    graph.entities.size <= 80;

  if (shouldCache) {
    const key = buildSceneLayoutFingerprint(graph, origin, viewport);
    const hit = sceneLayoutCache.get(key);
    if (hit) {
      const clonedPositions = new Map<string, LayoutPoint>();
      for (const [k, v] of hit.positions.entries()) {
        clonedPositions.set(k, { x: v.x, y: v.y });
      }
      return { positions: clonedPositions, bounds: { ...hit.bounds } };
    }
    const computed = _computeSceneGraphLayoutUncached(graph, origin, previousLayout, viewport);
    if (sceneLayoutCache.size >= SCENE_LAYOUT_CACHE_MAX) {
      const oldestKey = sceneLayoutCache.keys().next().value;
      if (oldestKey !== undefined) {
        sceneLayoutCache.delete(oldestKey);
      }
    }
    const storedPositions = new Map<string, LayoutPoint>();
    for (const [k, v] of computed.positions.entries()) {
      storedPositions.set(k, { x: v.x, y: v.y });
    }
    sceneLayoutCache.set(key, {
      positions: storedPositions,
      bounds: { ...computed.bounds },
    });
    return computed;
  }

  return _computeSceneGraphLayoutUncached(graph, origin, previousLayout, viewport);
}

function _computeSceneGraphLayoutUncached(
  graph: SceneGraph,
  origin: LayoutPoint = { x: 100, y: 100 },
  previousLayout?: Map<string, LayoutPoint>,
  viewport?: CanvasViewportConstraints,
): { positions: Map<string, LayoutPoint>; bounds: LayoutBounds } {
  const usableRegion = resolveUsableCanvasRegion(viewport, origin);
  const effectiveOrigin: LayoutPoint = viewport ? usableRegion.origin : origin;
  origin = effectiveOrigin;

  const positions = new Map<string, LayoutPoint>();
  const entityList = Array.from(graph.entities.values()).filter(
    (e) => !e.properties?.isAliasOf,
  );

  if (entityList.length === 0) {
    return {
      positions,
      bounds: { x: origin.x, y: origin.y, width: 0, height: 0 },
    };
  }

  const composed = layoutMultiRegionComposition(
    graph,
    entityList,
    origin,
    usableRegion,
    positions,
    computeSceneGraphLayout,
    previousLayout,
    viewport,
  );
  if (composed) {
    return composed;
  }

  const conceptType = graph.metadata?.conceptType;
  const explicitStrategy = graph.metadata?.layoutStrategy;


  // 1. Universal Topological Analysis from Semantic Relationships & Entities
  const treeRelTypes = new Set([
    "parentOf",
    "leftOf",
    "rightOf",
    "left",
    "right",
    "childOf",
  ]);
  const treeRelatedIds = new Set<string>();
  for (const rel of graph.relationships.values()) {
    if (treeRelTypes.has(rel.type)) {
      treeRelatedIds.add(rel.sourceEntityId);
      treeRelatedIds.add(rel.targetEntityId);
    }
  }

  const treeEntities = entityList.filter(
    (e) =>
      e.primitiveType === "TreeNode" ||
      e.semanticRole === "root" ||
      e.semanticRole === "tree-node" ||
      treeRelatedIds.has(e.id),
  );

  const arrayCells = entityList.filter(
    (e) =>
      e.primitiveType === "ArrayCell" ||
      e.semanticRole === "array-element" ||
      (e.properties?.containerType === "array" &&
        e.properties?.index !== undefined &&
        !treeRelatedIds.has(e.id) &&
        e.primitiveType !== "TreeNode" &&
        e.primitiveType !== "LinkedListNode"),
  );

  const isCompositeTreeAndArray =
    treeEntities.length > 0 && arrayCells.length > 0;

  // 1b. Structural graph & tree topology analysis
  const topoInDegrees = new Map<string, number>();
  for (const ent of entityList) {
    topoInDegrees.set(ent.id, 0);
  }
  let bidirPairCount = 0;
  const edgePairSet = new Set<string>();
  for (const rel of graph.relationships.values()) {
    const src = rel.sourceEntityId;
    const tgt = rel.targetEntityId;
    if (topoInDegrees.has(tgt)) {
      topoInDegrees.set(tgt, (topoInDegrees.get(tgt) || 0) + 1);
    }
    const fwd = `${src}->${tgt}`;
    const rev = `${tgt}->${src}`;
    if (edgePairSet.has(rev)) {
      bidirPairCount++;
    }
    edgePairSet.add(fwd);
  }
  const multiParentNodes = Array.from(topoInDegrees.values()).filter((d) => d > 1).length;
  const hasWeightedRel = Array.from(graph.relationships.values()).some(
    (r) =>
      r.properties?.weight !== undefined ||
      Boolean(r.label && !isNaN(Number(r.label)) && r.label.trim() !== ""),
  );

  const hasTreePrimitivesOrEdges =
    entityList.some((e) => e.primitiveType === "TreeNode" || e.semanticRole === "tree-node") ||
    treeRelatedIds.size > 0;

  const isStrictTree =
    hasTreePrimitivesOrEdges &&
    treeEntities.length > 0 &&
    multiParentNodes === 0 &&
    bidirPairCount === 0;

  const hasStructuralGraphTopology =
    !isStrictTree &&
    entityList.length >= 3 &&
    graph.relationships.size >= 2 &&
    (bidirPairCount >= 1 ||
      hasWeightedRel ||
      (graph.relationships.size >= entityList.length && bidirPairCount >= 1));

  const isTableTopology =
    explicitStrategy === "table" ||
    explicitStrategy === "relational" ||
    conceptType === "table" ||
    conceptType === "relational" ||
    entityList.every(
      (e) =>
        e.primitiveType === "Table" ||
        e.primitiveType === "TableRecord" ||
        e.primitiveType === "MemoryBlock",
    );

  const isGraph =
    !isTableTopology &&
    (explicitStrategy === "graph" ||
      explicitStrategy === "network" ||
      explicitStrategy === "radial" ||
      conceptType === "graph" ||
      conceptType === "network" ||
      (!explicitStrategy &&
        entityList.some((e) => e.primitiveType === "GraphNode")) ||
      hasStructuralGraphTopology) &&
    explicitStrategy !== "dag" &&
    explicitStrategy !== "flow" &&
    explicitStrategy !== "pipeline" &&
    explicitStrategy !== "tree" &&
    explicitStrategy !== "hierarchical";

  const isTree =
    !isCompositeTreeAndArray &&
    !isGraph &&
    explicitStrategy !== "dag" &&
    explicitStrategy !== "flow" &&
    explicitStrategy !== "pipeline" &&
    explicitStrategy !== "graph" &&
    explicitStrategy !== "network" &&
    conceptType !== "pipeline" &&
    conceptType !== "ProcessPipeline" &&
    conceptType !== "graph" &&
    conceptType !== "network" &&
    (explicitStrategy === "tree" ||
      explicitStrategy === "hierarchy" ||
      explicitStrategy === "hierarchical" ||
      conceptType === "tree" ||
      isStrictTree);

  const isArray =
    !isCompositeTreeAndArray &&
    !isGraph &&
    explicitStrategy !== "dag" &&
    explicitStrategy !== "flow" &&
    (explicitStrategy === "array" ||
      conceptType === "array" ||
      arrayCells.length > 0);

  const isLinkedList =
    !isGraph &&
    ((explicitStrategy === "linear" &&
      entityList.some((e) => e.primitiveType === "LinkedListNode")) ||
      conceptType === "linked_list" ||
      entityList.some((e) => e.primitiveType === "LinkedListNode"));

  const isStack =
    (explicitStrategy === "memory" &&
      entityList.some(
        (e) =>
          e.primitiveType === "StackFrame" || e.primitiveType === "CallFrame",
      )) ||
    conceptType === "stack" ||
    entityList.some((e) => e.primitiveType === "StackFrame");


  // -------------------------------------------------------------
  // STRATEGY A: Multi-Region Composite Layout (Tree + Array, e.g. Heap)
  // -------------------------------------------------------------
  if (isCompositeTreeAndArray) {
    return layoutCompositeTreeAndArray(
      graph,
      entityList,
      treeEntities,
      arrayCells,
      origin,
      positions,
      previousLayout,
    );
  }

  // -------------------------------------------------------------
  // STRATEGY B: Pure Hierarchical Tree Layout (AVL, BST, etc.)
  // -------------------------------------------------------------
  if (isTree) {
    return layoutPureTree(
      graph,
      entityList,
      treeEntities,
      origin,
      positions,
      computeSceneGraphLayout,
      previousLayout,
    );
  }

  if (isArray) {
    return layoutArrayScene(
      graph,
      entityList,
      arrayCells,
      origin,
      positions,
      computeSceneGraphLayout,
      previousLayout,
    );
  }

  if (isLinkedList) {
    return layoutLinkedListScene(
      graph,
      entityList,
      origin,
      positions,
      computeSceneGraphLayout,
      previousLayout,
    );
  }

  if (isStack) {
    return layoutStackScene(entityList, origin, positions);
  }

  const isQueueOnly =
    conceptType === "queue" ||
    entityList.every(
      (e) =>
        e.primitiveType === "QueueItem" ||
        e.primitiveType === "QueueElement" ||
        e.primitiveType === "Annotation",
    );


  if (isQueueOnly) {
    return layoutQueueScene(entityList, origin, positions);
  }

  if (isGraph) {
    return layoutGraphScene(graph, entityList, origin, positions, previousLayout);
  }

  // 6. Universal Swimlane / Sequence / Multi-Actor Interaction Layout
  const isSwimlaneOrSequence =
    explicitStrategy === "swimlane" ||
    explicitStrategy === "sequence" ||
    explicitStrategy === "interaction";

  const actorEntities = entityList.filter((e) => {
    const pType = e.primitiveType;
    if (
      pType === "Actor" ||
      pType === "Client" ||
      pType === "ClientNode" ||
      pType === "Server" ||
      pType === "ServerNode" ||
      pType === "Device" ||
      pType === "Worker"
    ) {
      return true;
    }
    const idOrLabel = (e.label || e.id).toLowerCase();
    return (
      idOrLabel.includes("client") ||
      idOrLabel.includes("server") ||
      idOrLabel.includes("sender") ||
      idOrLabel.includes("receiver")
    );
  });

  if (
    (isSwimlaneOrSequence || actorEntities.length >= 2) &&
    actorEntities.length >= 2
  ) {
    return layoutSwimlaneOrSequenceScene(
      entityList,
      actorEntities,
      origin,
      positions,
      previousLayout,
    );
  }

  // 7. Universal Table / Memory / Record Stack Layout
  const isTableOrMemory =
    explicitStrategy === "table" ||
    explicitStrategy === "tabular" ||
    explicitStrategy === "memory" ||
    explicitStrategy === "matrix" ||
    entityList.some(
      (e) =>
        e.primitiveType === "Table" ||
        e.primitiveType === "MemoryBlock" ||
        e.primitiveType === "Record",
    );

  if (isTableOrMemory && entityList.length > 0) {
    return layoutTableOrMemoryScene(
      graph,
      entityList,
      origin,
      positions,
      previousLayout,
    );
  }

  // 8. Universal Generic Concept Layout (Flow, Pipeline, Cycle, Grid, or Multi-Rank DAG)
  // Handles completely arbitrary subjects (e.g. Rainbow, Photosynthesis, Refrigerator, HTTP, SQL, etc.)
  const annotations = entityList.filter(
    (e) => e.primitiveType === "Annotation" || e.primitiveType === "Callout",
  );
  const primaryEntities = entityList.filter(
    (e) => e.primitiveType !== "Annotation" && e.primitiveType !== "Callout",
  );
  const activeEntities =
    primaryEntities.length > 0 ? primaryEntities : entityList;

  // Normalized entity lookup for robust relationship endpoint matching
  const entityIdMap = new Map<string, string>(); // alias/label/normalized -> canonical entity id
  for (const ent of activeEntities) {
    entityIdMap.set(ent.id, ent.id);
    entityIdMap.set(ent.id.toLowerCase(), ent.id);
    if (ent.label) {
      entityIdMap.set(ent.label.trim().toLowerCase(), ent.id);
    }
    const rawId = ent.properties?.rawId as string | undefined;
    if (rawId) {
      entityIdMap.set(rawId.toLowerCase(), ent.id);
    }
  }

  const resolveEntityId = (idOrLabel: string): string => {
    return (
      entityIdMap.get(idOrLabel) ||
      entityIdMap.get(idOrLabel.toLowerCase()) ||
      idOrLabel
    );
  };

  const inDegrees = new Map<string, number>();
  const outDegrees = new Map<string, number>();

  for (const entity of activeEntities) {
    inDegrees.set(entity.id, 0);
    outDegrees.set(entity.id, 0);
  }

  for (const rel of graph.relationships.values()) {
    const src = resolveEntityId(rel.sourceEntityId);
    const tgt = resolveEntityId(rel.targetEntityId);
    if (inDegrees.has(tgt) && outDegrees.has(src)) {
      inDegrees.set(tgt, (inDegrees.get(tgt) ?? 0) + 1);
      outDegrees.set(src, (outDegrees.get(src) ?? 0) + 1);
    }
  }

  // Generalized cycle detection via 3-color DFS on activeEntities (supports cycles of any size,
  // including graphs with external trigger/source nodes like Sunlight or auxiliary sinks)
  const dirAdj = new Map<string, string[]>();
  for (const e of activeEntities) {
    dirAdj.set(e.id, []);
  }
  for (const rel of graph.relationships.values()) {
    const src = resolveEntityId(rel.sourceEntityId);
    const tgt = resolveEntityId(rel.targetEntityId);
    if (dirAdj.has(src) && dirAdj.has(tgt) && src !== tgt) {
      const list = dirAdj.get(src)!;
      if (!list.includes(tgt)) list.push(tgt);
    }
  }

  let hasDirectedCycle = false;
  const dfsColor = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
  for (const e of activeEntities) dfsColor.set(e.id, 0);
  const dfsVisit = (u: string): void => {
    dfsColor.set(u, 1);
    for (const v of dirAdj.get(u) || []) {
      const col = dfsColor.get(v) ?? 0;
      if (col === 1) {
        hasDirectedCycle = true;
      } else if (col === 0) {
        dfsVisit(v);
      }
    }
    dfsColor.set(u, 2);
  };
  for (const e of activeEntities) {
    if (dfsColor.get(e.id) === 0) {
      dfsVisit(e.id);
    }
  }

  // Identify cycle participants (nodes with both in>0 and out>0 or inside a back-edge loop)
  // so a multi-stage feedforward pipeline with a single feedback loop edge is NOT flattened into a circle.
  const cycleCoreNodes = activeEntities.filter(
    (e) => (inDegrees.get(e.id) ?? 0) >= 1 && (outDegrees.get(e.id) ?? 0) >= 1,
  );
  const allNodesAreCycleParticipants =
    activeEntities.length >= 3 &&
    Array.from(inDegrees.values()).every((d) => d >= 1) &&
    Array.from(outDegrees.values()).every((d) => d >= 1);
  const explicitPipelineOrDag =
    explicitStrategy === "pipeline" ||
    explicitStrategy === "dag" ||
    explicitStrategy === "flow" ||
    conceptType === "pipeline" ||
    conceptType === "ProcessPipeline" ||
    conceptType === "dag" ||
    conceptType === "flow" ||
    (typeof conceptType === "string" &&
      conceptType.toLowerCase().includes("pipeline"));

  const isMostlyCyclic =
    !explicitPipelineOrDag &&
    (allNodesAreCycleParticipants ||
      (hasDirectedCycle &&
        cycleCoreNodes.length >= 3 &&
        cycleCoreNodes.length / activeEntities.length >= 0.6));

  const isLoop =
    explicitStrategy === "cycle" ||
    conceptType === "cycle" ||
    isMostlyCyclic;


  if (isLoop) {
    layoutGenericLoopScene(
      graph,
      activeEntities,
      dirAdj,
      inDegrees,
      outDegrees,
      resolveEntityId,
      origin,
      positions,
      previousLayout,
    );
  } else {
    layoutGenericDagScene(
      graph,
      entityList,
      activeEntities,
      dirAdj,
      inDegrees,
      outDegrees,
      resolveEntityId,
      origin,
      usableRegion,
      positions,
      hasDirectedCycle,
      conceptType,
      explicitStrategy,
      previousLayout,
      viewport,
    );
  }

  // Position annotations and callouts adaptively without occluding primary entities
  const placedPrimaryBounds: LayoutBounds[] = [];
  for (const ent of activeEntities) {
    const pos = positions.get(ent.id);
    if (pos) {
      placedPrimaryBounds.push(deriveEntityBounds(ent, pos));
    }
  }

  for (const ann of annotations) {
    const annBounds = deriveEntityBounds(ann);
    const prevPos = previousLayout?.get(ann.id);
    if (prevPos) {
      const prevBox = { ...annBounds, x: prevPos.x, y: prevPos.y };
      const collidesPrev = placedPrimaryBounds.some((obs) =>
        checkAABBCollision(prevBox, obs, 12),
      );
      if (!collidesPrev) {
        positions.set(ann.id, prevPos);
        placedPrimaryBounds.push(prevBox);
        continue;
      }
    }

    const targetId = ann.properties?.targetEntityId as string | undefined;
    const targetEntity = targetId
      ? activeEntities.find(
          (e) => e.id === targetId || e.id === resolveEntityId(targetId),
        )
      : null;

    if (targetEntity && positions.has(targetEntity.id)) {
      const anchorPos = positions.get(targetEntity.id)!;
      const anchorBounds = deriveEntityBounds(targetEntity, anchorPos);
      const bestPos = findBestAnnotationPosition(
        anchorBounds,
        annBounds,
        placedPrimaryBounds,
        "above",
        24,
      );
      positions.set(ann.id, bestPos);
      placedPrimaryBounds.push({ ...annBounds, x: bestPos.x, y: bestPos.y });
    } else {
      // Place cleanly alongside scene avoiding collisions
      const sceneB = computeSceneBounds(placedPrimaryBounds);
      const anchorB: LayoutBounds =
        sceneB.width > 0
          ? { x: sceneB.x + sceneB.width, y: sceneB.y, width: 1, height: 1 }
          : { x: origin.x, y: origin.y, width: 1, height: 1 };
      const bestPos = findBestAnnotationPosition(
        anchorB,
        annBounds,
        placedPrimaryBounds,
        "right_of",
        32,
      );
      positions.set(ann.id, bestPos);
      placedPrimaryBounds.push({ ...annBounds, x: bestPos.x, y: bestPos.y });
    }
  }

  applyRelativePlacements(entityList, positions);

  // Collision resolution pass across all entities
  const collisionBoxes: CollisionBox[] = [];
  for (const entity of entityList) {
    const pos = positions.get(entity.id);
    if (!pos) {
      continue;
    }
    const isAnn =
      entity.primitiveType === "Annotation" ||
      entity.primitiveType === "Callout";
    const isUserPinned = Boolean(
      entity.properties?.userPositioned || entity.properties?.fixed,
    );
    const priority = isUserPinned
      ? 100
      : isAnn
      ? 1
      : entity.semanticRole === "summary" || entity.semanticRole === "legend"
      ? 3
      : entity.semanticRole === "primary"
      ? 10
      : 6;
    const b = deriveEntityBounds(entity, pos);
    collisionBoxes.push({
      id: entity.id,
      x: pos.x,
      y: pos.y,
      width: b.width,
      height: b.height,
      fixed: isUserPinned,
      priority,
    });
  }

  const resolved = resolveLayoutCollisions(collisionBoxes, 20);
  for (const [id, pos] of resolved) {
    positions.set(id, pos);
  }

  // Compute total scene bounds
  const allFinalBounds: LayoutBounds[] = [];
  for (const entity of entityList) {
    const pos = positions.get(entity.id);
    if (pos) {
      allFinalBounds.push(deriveEntityBounds(entity, pos));
    }
  }

  // Sanitize positions and bounds to guarantee all coordinates are finite
  for (const [id, pos] of positions.entries()) {
    if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) {
      positions.set(id, {
        x: Number.isFinite(pos.x) ? pos.x : origin.x,
        y: Number.isFinite(pos.y) ? pos.y : origin.y,
      });
    }
  }

  const totalBounds = computeSceneBounds(allFinalBounds);

  const safeBounds: LayoutBounds = {
    x: Number.isFinite(totalBounds.x) ? totalBounds.x : origin.x,
    y: Number.isFinite(totalBounds.y) ? totalBounds.y : origin.y,
    width:
      Number.isFinite(totalBounds.width) && totalBounds.width >= 0
        ? totalBounds.width
        : 0,
    height:
      Number.isFinite(totalBounds.height) && totalBounds.height >= 0
        ? totalBounds.height
        : 0,
  };

  return {
    positions,
    bounds: safeBounds,
  };
}

