/**
 * Transformation Validator — Semantic Fingerprinting & Diffing
 */

import type { SceneState } from "../scene-state";
import type { SemanticDiff } from "./types";

/**
 * Computes a deterministic semantic fingerprint of a SceneState.
 *
 * CRITICAL RULE:
 * Excludes all Excalidraw element IDs, pixel coordinates, widths, heights,
 * and temporary animation states. Only true pedagogical semantics are hashed.
 */
export function computeSemanticFingerprint(state: SceneState): string {
  const graph = state.graph;

  // 1. Canonical sorted entity representations
  const sortedEntityIds = Array.from(graph.entities.keys()).sort();
  const canonicalEntities = sortedEntityIds.map((id) => {
    const e = graph.entities.get(id)!;
    return {
      id: e.id,
      primitiveType: e.primitiveType,
      semanticRole: e.semanticRole || "",
      value: e.value !== undefined ? String(e.value) : "",
      label: e.label || "",
      state: e.state || "",
      highlight: e.properties?.highlight || "",
      color: e.properties?.color || "",
      fill: e.properties?.fill || "",
      shape: e.properties?.shape || "",
      treeLeft: e.properties?.left || "",
      treeRight: e.properties?.right || "",
    };
  });

  // 2. Canonical sorted relationship representations
  const sortedRelIds = Array.from(graph.relationships.keys()).sort();
  const canonicalRelationships = sortedRelIds.map((id) => {
    const r = graph.relationships.get(id)!;
    return {
      id: r.id,
      type: r.type,
      source: r.sourceEntityId,
      target: r.targetEntityId,
      label: r.label || "",
      directed: r.properties?.directed !== false,
      highlight: r.properties?.highlight || "",
      color: r.properties?.color || "",
    };
  });

  // 3. Canonical sorted annotations
  const sortedAnnIds = Array.from(graph.annotations.keys()).sort();
  const canonicalAnnotations = sortedAnnIds.map((id) => {
    const a = graph.annotations.get(id)!;
    return {
      id: a.id,
      type: a.type,
      target: a.targetEntityId || "",
      text: a.text,
    };
  });

  return JSON.stringify({
    entities: canonicalEntities,
    relationships: canonicalRelationships,
    annotations: canonicalAnnotations,
    conceptType: graph.metadata?.conceptType || "",
    rootEntityId: graph.metadata?.rootEntityId || "",
  });
}

/**
 * Computes the semantic difference between two SceneStates.
 */
export function computeSemanticDiff(
  stateA: SceneState,
  stateB: SceneState,
): SemanticDiff {
  const gA = stateA.graph;
  const gB = stateB.graph;

  const addedEntities: string[] = [];
  const removedEntities: string[] = [];
  const updatedEntities: string[] = [];

  for (const [id, entB] of gB.entities) {
    if (!gA.entities.has(id)) {
      addedEntities.push(id);
    } else {
      const entA = gA.entities.get(id)!;
      const isUpdated =
        entA.value !== entB.value ||
        entA.label !== entB.label ||
        entA.state !== entB.state ||
        entA.semanticRole !== entB.semanticRole ||
        entA.properties?.highlight !== entB.properties?.highlight ||
        entA.properties?.color !== entB.properties?.color ||
        entA.properties?.fill !== entB.properties?.fill ||
        entA.properties?.left !== entB.properties?.left ||
        entA.properties?.right !== entB.properties?.right ||
        entA.properties?.balanceFactor !== entB.properties?.balanceFactor ||
        entA.properties?.badge !== entB.properties?.badge ||
        entA.properties?.highlightRowIndex !==
          entB.properties?.highlightRowIndex ||
        JSON.stringify(entA.properties?.rows) !==
          JSON.stringify(entB.properties?.rows) ||
        JSON.stringify(entA.properties?.columns) !==
          JSON.stringify(entB.properties?.columns);
      if (isUpdated) {
        updatedEntities.push(id);
      }
    }
  }

  for (const id of gA.entities.keys()) {
    if (!gB.entities.has(id)) {
      removedEntities.push(id);
    }
  }

  const addedRels: string[] = [];
  const removedRels: string[] = [];
  const updatedRels: string[] = [];

  for (const [id, relB] of gB.relationships) {
    if (!gA.relationships.has(id)) {
      addedRels.push(id);
    } else {
      const relA = gA.relationships.get(id)!;
      const isUpdated =
        relA.sourceEntityId !== relB.sourceEntityId ||
        relA.targetEntityId !== relB.targetEntityId ||
        relA.type !== relB.type ||
        relA.label !== relB.label ||
        relA.properties?.highlight !== relB.properties?.highlight ||
        relA.properties?.color !== relB.properties?.color;
      if (isUpdated) {
        updatedRels.push(id);
      }
    }
  }

  for (const id of gA.relationships.keys()) {
    if (!gB.relationships.has(id)) {
      removedRels.push(id);
    }
  }

  const addedAnns: string[] = [];
  const removedAnns: string[] = [];
  const updatedAnns: string[] = [];

  for (const [id, annB] of gB.annotations) {
    if (!gA.annotations.has(id)) {
      addedAnns.push(id);
    } else {
      const annA = gA.annotations.get(id)!;
      if (
        annA.text !== annB.text ||
        annA.targetEntityId !== annB.targetEntityId
      ) {
        updatedAnns.push(id);
      }
    }
  }

  for (const id of gA.annotations.keys()) {
    if (!gB.annotations.has(id)) {
      removedAnns.push(id);
    }
  }

  // Root change in metadata
  const rootChanged = gA.metadata?.rootEntityId !== gB.metadata?.rootEntityId;

  const hasChanges =
    addedEntities.length > 0 ||
    removedEntities.length > 0 ||
    updatedEntities.length > 0 ||
    addedRels.length > 0 ||
    removedRels.length > 0 ||
    updatedRels.length > 0 ||
    addedAnns.length > 0 ||
    removedAnns.length > 0 ||
    updatedAnns.length > 0 ||
    rootChanged;

  const summary: string[] = [];
  if (addedEntities.length > 0) {
    summary.push(`+${addedEntities.length} entities`);
  }
  if (removedEntities.length > 0) {
    summary.push(`-${removedEntities.length} entities`);
  }
  if (updatedEntities.length > 0) {
    summary.push(`${updatedEntities.length} entities updated`);
  }
  if (addedRels.length > 0) {
    summary.push(`+${addedRels.length} edges`);
  }
  if (removedRels.length > 0) {
    summary.push(`-${removedRels.length} edges`);
  }
  if (updatedRels.length > 0) {
    summary.push(`${updatedRels.length} edges updated`);
  }
  if (rootChanged) {
    summary.push(
      `root changed (${gA.metadata?.rootEntityId} -> ${gB.metadata?.rootEntityId})`,
    );
  }

  return {
    hasChanges,
    entityChanges: {
      added: addedEntities,
      removed: removedEntities,
      updated: updatedEntities,
    },
    relationshipChanges: {
      added: addedRels,
      removed: removedRels,
      updated: updatedRels,
    },
    annotationChanges: {
      added: addedAnns,
      removed: removedAnns,
      updated: updatedAnns,
    },
    summary,
  };
}
