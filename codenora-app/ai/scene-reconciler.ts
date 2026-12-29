/**
 * Scene Reconciler
 *
 * Reconciles a canonical SceneState with the Excalidraw canvas elements.
 * Maintains stable element identities, preserves selections, and ensures
 * connectors dynamically follow semantic entity movements.
 */


import type { ExcalidrawElement } from "@excalidraw/element/types";

import type { SemanticEntityId } from "./scene-graph";
import type { SceneState } from "./scene-state";
import {
  createPrimaryElementResolver,
  indexExistingElements,
  reconcileEntitiesAndHeaders,
} from "./scene-reconciler/entity-reconciler";
import type { ReconcileResult } from "./scene-reconciler/entity-reconciler";
import { reconcileRelationships } from "./scene-reconciler/relationship-reconciler";
import { finalizeReconciledScene } from "./scene-reconciler/post-process-reconciler";

export type { ReconcileResult } from "./scene-reconciler/entity-reconciler";

/**
 * Reconciles a target SceneState against current canvas elements.
 */
export function reconcileSceneState(
  targetState: SceneState,
  currentElements: readonly ExcalidrawElement[],
  lessonId?: string,
  isFinalStep?: boolean,
): ReconcileResult {
  const {
    existingBySemanticId,
    existingConnectors,
    existingEdgeLabels,
    existingAnnotations,
    unmanagedElements,
  } = indexExistingElements(currentElements);

  const resultElements: ExcalidrawElement[] = [];
  const entityElementMap = new Map<SemanticEntityId, ExcalidrawElement[]>();
  const primaryElementMap = new Map<SemanticEntityId, ExcalidrawElement>();
  const activeSemanticIds = new Set<string>();

  const activeAnnotationIds = reconcileEntitiesAndHeaders({
    targetState,
    existingBySemanticId,
    existingAnnotations,
    resultElements,
    entityElementMap,
    primaryElementMap,
    activeSemanticIds,
    lessonId,
    isFinalStep,
  });

  const resolvePrimaryElement = createPrimaryElementResolver(
    targetState,
    primaryElementMap,
  );

  const {
    activeRelationshipIds,
    placedLabelBoxes,
    arrowBindingsByTarget,
  } = reconcileRelationships({
    targetState,
    existingConnectors,
    existingEdgeLabels,
    entityElementMap,
    resultElements,
    resolvePrimaryElement,
    lessonId,
  });

  const preservedElements = finalizeReconciledScene({
    targetState,
    currentElements,
    resultElements,
    entityElementMap,
    primaryElementMap,
    existingAnnotations,
    existingConnectors,
    unmanagedElements,
    activeAnnotationIds,
    activeRelationshipIds,
    placedLabelBoxes,
    arrowBindingsByTarget,
    resolvePrimaryElement,
    lessonId,
  });

  return {
    elements: preservedElements,
    entityElementMap,
    primaryElementMap,
  };
}
