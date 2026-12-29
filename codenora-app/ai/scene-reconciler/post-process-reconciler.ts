/**
 * Post-reconciliation passes: endpoint arrow bindings, annotations,
 * orphan cleanup, diagnostics overlay, semantic consistency assertion,
 * deduplication, index sync, coordinate sanitization, and manual preservation.
 */

import {
  newElementWith,
  newTextElement,
  syncInvalidIndices,
} from "@excalidraw/element";
import type {
  ExcalidrawElement,
  ExcalidrawTextElement,
} from "@excalidraw/element/types";

import type { BoundingBox } from "../connector-renderer";
import { sanitizeDisplayLabel } from "../visual-primitives/primitive-factory";
import { TOKENS } from "../visual-primitives/design-tokens";
import {
  computeOptimalCalloutPosition,
  generateDiagnosticsElements,
  isVisualDebugEnabled,
} from "../visual-reasoning";
import type { DiagnosticsBox } from "../visual-reasoning";
import type { SemanticEntityId } from "../scene-graph";
import type { SceneState } from "../scene-state";
import { preserveManualModifications } from "../canvas-manipulation/canvas-manipulation-engine";
import { VisualElementRegistry } from "../visual-elements/element-registry";

export function finalizeReconciledScene(params: {
  targetState: SceneState;
  currentElements: readonly ExcalidrawElement[];
  resultElements: ExcalidrawElement[];
  entityElementMap: Map<SemanticEntityId, ExcalidrawElement[]>;
  primaryElementMap: Map<SemanticEntityId, ExcalidrawElement>;
  existingAnnotations: Map<string, ExcalidrawElement>;
  existingConnectors: Map<string, ExcalidrawElement>;
  unmanagedElements: ExcalidrawElement[];
  activeAnnotationIds: Set<string>;
  activeRelationshipIds: Set<string>;
  placedLabelBoxes: BoundingBox[];
  arrowBindingsByTarget: Map<string, Array<{ id: string; type: "arrow" }>>;
  resolvePrimaryElement: (idOrLabel: string) => ExcalidrawElement | undefined;
  lessonId?: string;
}): ExcalidrawElement[] {
  const {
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
  } = params;

  // Synchronize boundElements on endpoint shapes so manual moves & Excalidraw drag preserve bindings
  if (arrowBindingsByTarget.size > 0) {
    const activeArrowIdSet = new Set<string>();
    for (const list of arrowBindingsByTarget.values()) {
      for (const b of list) activeArrowIdSet.add(b.id);
    }
    for (let i = 0; i < resultElements.length; i++) {
      const el = resultElements[i];
      if (el.isDeleted || el.type === "arrow" || el.type === "text") continue;
      const desired = arrowBindingsByTarget.get(el.id);
      const existingNonArrow = (el.boundElements || []).filter(
        (b) => b.type !== "arrow",
      );
      if (desired && desired.length > 0) {
        const merged = [...existingNonArrow, ...desired];
        const prevKey = JSON.stringify(el.boundElements || []);
        const nextKey = JSON.stringify(merged);
        if (prevKey !== nextKey) {
          resultElements[i] = newElementWith(el as any, { boundElements: merged });
        }
      } else if (
        (el.boundElements || []).some(
          (b) => b.type === "arrow" && !activeArrowIdSet.has(b.id),
        )
      ) {
        resultElements[i] = newElementWith(el as any, {
          boundElements: existingNonArrow.length > 0 ? existingNonArrow : null,
        });
      }
    }
  }

  // 3.5 Reconcile Annotations (Decision badges, constraint callouts, invariant markers)
  if (targetState.graph.annotations && targetState.graph.annotations.size > 0) {
    let annIdx = 0;
    for (const [annId, ann] of targetState.graph.annotations.entries()) {
      activeAnnotationIds.add(annId);
      let posX = 120;
      let posY = 60 + annIdx * 32;

      if (ann.targetEntityId) {
        const targetEl = resolvePrimaryElement(ann.targetEntityId);
        if (targetEl) {
          const anchorBounds: BoundingBox = {
            x: targetEl.x,
            y: targetEl.y,
            width: targetEl.width,
            height: targetEl.height,
          };
          const obstacleBoxes: BoundingBox[] = [...placedLabelBoxes];
          for (const [k, el] of primaryElementMap.entries()) {
            if (el.id !== targetEl.id) {
              obstacleBoxes.push({
                x: el.x,
                y: el.y,
                width: el.width,
                height: el.height,
              });
            }
          }
          const annW = Math.max(140, (ann.text || "").length * 7.5 + 24);
          const annH = (ann.text || "").split("\n").length > 1 ? 52 : 32;
          const calloutPos = computeOptimalCalloutPosition({
            anchorBounds,
            calloutWidth: annW,
            calloutHeight: annH,
            obstacles: obstacleBoxes,
            preferredPlacement: (ann.placement as any) || "above",
          });
          posX = calloutPos.x;
          posY = calloutPos.y;
          placedLabelBoxes.push({
            x: posX,
            y: posY,
            width: annW,
            height: annH,
          });
        }
      }

      const existingAnn = existingAnnotations.get(annId);
      if (existingAnn) {
        const updatedAnn = newElementWith(existingAnn as any, {
          text: ann.text,
          x: posX,
          y: posY,
          strokeColor: ann.color || "#9333ea",
          isDeleted: false,
          customData: {
            ...(existingAnn.customData ?? {}),
            dslId: annId,
            semanticId: annId,
            lessonId,
            isAiTeaching: true,
            isAnnotation: true,
          },
        });
        resultElements.push(updatedAnn);
      } else {
        const badgeTextEl = newTextElement({
          text: ann.text,
          x: posX,
          y: posY,
          fontSize: TOKENS.TYPOGRAPHY.Annotation.fontSize,
          fontFamily: TOKENS.TYPOGRAPHY.Annotation.fontFamily,
          textAlign: "left",
          verticalAlign: "middle",
          strokeColor: ann.color || "#9333ea",
          backgroundColor: "#faf5ff",
          fillStyle: "solid" as const,
          strokeWidth: 0,
          roughness: 0,
          customData: {
            dslId: annId,
            semanticId: annId,
            lessonId,
            isAiTeaching: true,
            isAnnotation: true,
          },
        });
        resultElements.push(badgeTextEl);
      }
      annIdx++;
    }
  }

  // Mark removed annotations as deleted
  for (const [annId, annEl] of existingAnnotations.entries()) {
    if (!activeAnnotationIds.has(annId) && !annEl.isDeleted) {
      resultElements.push(newElementWith(annEl, { isDeleted: true }));
    }
  }

  // 4. Mark removed connectors as deleted
  for (const [relId, arrow] of existingConnectors.entries()) {
    if (!activeRelationshipIds.has(relId) && !arrow.isDeleted) {
      resultElements.push(newElementWith(arrow, { isDeleted: true }));
    }
  }

  // 4.5. Reconcile unmanaged and orphan AI teaching elements
  for (const el of unmanagedElements) {
    if (
      el.customData?.isAiTeaching ||
      el.customData?.isDiagnostic ||
      (lessonId && el.customData?.lessonId === lessonId)
    ) {
      if (!el.isDeleted) {
        resultElements.push(newElementWith(el, { isDeleted: true }));
      }
    } else {
      // Preserve genuine user manual drawings
      resultElements.push(el);
    }
  }

  // 5. Developer Diagnostics Overlay
  if (isVisualDebugEnabled()) {
    const diagBoxes: DiagnosticsBox[] = [];
    for (const [entId, el] of primaryElementMap.entries()) {
      const ent = targetState.graph.entities.get(entId);
      diagBoxes.push({
        id: entId,
        x: el.x,
        y: el.y,
        width: el.width,
        height: el.height,
        primitiveType: ent?.primitiveType,
      });
    }
    const diagEls = generateDiagnosticsElements(diagBoxes);
    resultElements.push(...diagEls);
  }

  // 5.5 Pre-Render Semantic Consistency Assertion
  // Guarantee that every rendered element corresponding to a semantic entity with an explicit value
  // displays the exact authoritative semantic value (never 0, empty, or an ID).
  for (const [entityId, entity] of targetState.graph.entities.entries()) {
    const isCompoundRegistered =
      VisualElementRegistry.has(entity.primitiveType) ||
      (typeof entity.properties?.elementType === "string" &&
        VisualElementRegistry.has(entity.properties.elementType)) ||
      entity.primitiveType === "Table" ||
      entity.primitiveType === "TablePrimitive" ||
      entity.primitiveType === "Swimlane" ||
      entity.primitiveType === "Timeline";
    if (isCompoundRegistered) {
      const renderedList = entityElementMap.get(entityId);
      const textCount = renderedList
        ? renderedList.filter((e) => e.type === "text").length
        : 0;
      if (textCount !== 1) continue;
    }
    if ((entity.value !== undefined && entity.value !== null) || Boolean(entity.label)) {
      const renderedList = entityElementMap.get(entityId);
      if (renderedList) {
        const textEls = renderedList.filter(
          (e) => e.type === "text",
        ) as ExcalidrawTextElement[];
        const valTextEl =
          textEls.find(
            (t) =>
              t.customData?.subRole === "value" ||
              (t.customData?.dslId as string | undefined)?.endsWith("-val"),
          ) ||
          textEls.find(
            (t) =>
              !t.customData?.isSecondary && t.customData?.subRole !== "index",
          ) ||
          textEls[0];

        if (valTextEl) {
          const expectedValStr = sanitizeDisplayLabel(
            entity.value,
            entity.label,
            entityId,
          );
          if (valTextEl.text !== expectedValStr && expectedValStr !== "") {
            const updated = newElementWith(valTextEl, {
              text: expectedValStr,
              originalText: expectedValStr,
            });
            const idxInRendered = renderedList.findIndex(
              (e) => e.id === valTextEl.id,
            );
            if (idxInRendered >= 0) {
              renderedList[idxInRendered] = updated;
            }
            const idxInResults = resultElements.findIndex(
              (e) => e.id === valTextEl.id,
            );
            if (idxInResults >= 0) {
              resultElements[idxInResults] = updated;
            }
          }
        }
      }
    }
  }

  // 6. Deduplicate by element ID to strictly preserve ElementsDelta invariants
  const seenIds = new Set<string>();
  const deduplicated: ExcalidrawElement[] = [];
  for (const el of resultElements) {
    if (!seenIds.has(el.id)) {
      seenIds.add(el.id);
      deduplicated.push(el);
    }
  }

  const finalSynchronized = syncInvalidIndices(deduplicated);

  // Guarantee all rendered Excalidraw elements have strictly finite coordinates and positive dimensions
  const sanitizedElements = finalSynchronized.map((el) => {
    let changed = false;
    let newX = el.x;
    let newY = el.y;
    let newW = el.width;
    let newH = el.height;

    if (!Number.isFinite(el.x)) {
      newX = 100;
      changed = true;
    }
    if (!Number.isFinite(el.y)) {
      newY = 100;
      changed = true;
    }
    if (!Number.isFinite(el.width) || el.width < 0) {
      newW = 60;
      changed = true;
    }
    if (!Number.isFinite(el.height) || el.height < 0) {
      newH = 60;
      changed = true;
    }

    return changed
      ? newElementWith(el, { x: newX, y: newY, width: newW, height: newH })
      : el;
  });

  const preservedElements = preserveManualModifications(
    currentElements,
    sanitizedElements,
  );

  return preservedElements;
}
