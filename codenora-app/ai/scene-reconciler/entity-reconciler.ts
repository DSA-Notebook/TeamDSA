/**
 * Scene element indexing, entity reconciliation, stack container header
 * reconciliation, and multi-pass primary element resolution.
 */

import { newElementWith, newTextElement } from "@excalidraw/element";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import {
  createVisualPrimitive,
  sanitizeDisplayLabel,
  updateVisualPrimitive,
} from "../visual-primitives/primitive-factory";
import { TOKENS } from "../visual-primitives/design-tokens";
import type { SemanticEntityId } from "../scene-graph";
import type { SceneState } from "../scene-state";

export interface ReconcileResult {
  elements: ExcalidrawElement[];
  entityElementMap: Map<SemanticEntityId, ExcalidrawElement[]>;
  primaryElementMap: Map<SemanticEntityId, ExcalidrawElement>;
}

export interface IndexedCanvasElements {
  existingBySemanticId: Map<string, ExcalidrawElement[]>;
  existingConnectors: Map<string, ExcalidrawElement>;
  existingEdgeLabels: Map<string, ExcalidrawElement>;
  existingAnnotations: Map<string, ExcalidrawElement>;
  unmanagedElements: ExcalidrawElement[];
}

export function indexExistingElements(
  currentElements: readonly ExcalidrawElement[],
): IndexedCanvasElements {
  const existingBySemanticId = new Map<string, ExcalidrawElement[]>();
  const existingConnectors = new Map<string, ExcalidrawElement>();
  const existingEdgeLabels = new Map<string, ExcalidrawElement>();
  const existingAnnotations = new Map<string, ExcalidrawElement>();
  const unmanagedElements: ExcalidrawElement[] = [];

  for (const el of currentElements) {
    if (el.customData?.isEdgeLabel) {
      const dslId =
        (el.customData?.dslId as string | undefined) ??
        (el.customData?.semanticId as string | undefined) ??
        el.id;
      existingEdgeLabels.set(dslId, el);
    } else if (el.customData?.isAnnotation) {
      const dslId =
        (el.customData?.dslId as string | undefined) ??
        (el.customData?.semanticId as string | undefined) ??
        el.id;
      existingAnnotations.set(dslId, el);
    } else if (el.type === "arrow") {
      const semanticId =
        (el.customData?.semanticId as string | undefined) ??
        (el.customData?.dslId as string | undefined) ??
        (el.customData?.isAiTeaching ? el.id : undefined);
      if (semanticId) {
        existingConnectors.set(semanticId, el);
      }
    } else {
      const rawSemanticId =
        (el.customData?.semanticId as string | undefined) ??
        (el.customData?.dslId as string | undefined);
      if (rawSemanticId) {
        // Strip child sub-element suffixes (e.g. "-val", "-idx", "-label", "-group", "-divider")
        // so all sub-elements belong to the parent entity's element list.
        const normalizedSemanticId = rawSemanticId.replace(
          /-(?:val|idx|label|group|box|bg|divider)$/,
          "",
        );
        const list = existingBySemanticId.get(normalizedSemanticId) ?? [];
        list.push(el);
        existingBySemanticId.set(normalizedSemanticId, list);
        if (normalizedSemanticId !== rawSemanticId) {
          const rawList = existingBySemanticId.get(rawSemanticId) ?? [];
          rawList.push(el);
          existingBySemanticId.set(rawSemanticId, rawList);
        }
      } else {
        // User manual drawings or unmanaged elements
        unmanagedElements.push(el);
      }
    }
  }

  return {
    existingBySemanticId,
    existingConnectors,
    existingEdgeLabels,
    existingAnnotations,
    unmanagedElements,
  };
}

export function reconcileEntitiesAndHeaders(params: {
  targetState: SceneState;
  existingBySemanticId: Map<string, ExcalidrawElement[]>;
  existingAnnotations: Map<string, ExcalidrawElement>;
  resultElements: ExcalidrawElement[];
  entityElementMap: Map<SemanticEntityId, ExcalidrawElement[]>;
  primaryElementMap: Map<SemanticEntityId, ExcalidrawElement>;
  activeSemanticIds: Set<string>;
  lessonId?: string;
  isFinalStep?: boolean;
}): Set<string> {
  const {
    targetState,
    existingBySemanticId,
    existingAnnotations,
    resultElements,
    entityElementMap,
    primaryElementMap,
    activeSemanticIds,
    lessonId,
    isFinalStep,
  } = params;

  // 1. Reconcile Entities
  for (const [entityId, entity] of targetState.graph.entities.entries()) {
    if (entity.properties?.isAliasOf) {
      continue;
    }
    // Final state cleanup: omit temporary pointers or ephemeral artifacts from final scene
    if (
      isFinalStep &&
      (/^(?:pointer|temp|marker|callout[-_]temp)/i.test(entityId) ||
        entity.semanticRole === "pointer")
    ) {
      continue;
    }
    activeSemanticIds.add(entityId);
    if (entity.properties?.aliasIndex) {
      activeSemanticIds.add(String(entity.properties.aliasIndex));
    }
    const pos = targetState.layoutState?.get(entityId) ?? { x: 100, y: 100 };
    const existing = existingBySemanticId.get(entityId);

    let renderedEls: ExcalidrawElement[];
    let primaryEl: ExcalidrawElement;

    if (existing && existing.length > 0) {
      // Update existing primitive in place
      renderedEls = updateVisualPrimitive(existing, entity, pos);
      primaryEl =
        renderedEls.find((e) => e.type !== "text" && e.type !== "arrow") ??
        renderedEls[0];
    } else {
      // Create new primitive
      const primitive = createVisualPrimitive(entity, pos);
      renderedEls = primitive.allElements;
      primaryEl = primitive.primaryElement;
    }

    if (lessonId) {
      renderedEls = renderedEls.map((el) =>
        newElementWith(el, {
          customData: {
            ...(el.customData ?? {}),
            lessonId,
          },
        }),
      );
      primaryEl =
        renderedEls.find((e) => e.id === primaryEl.id) ?? renderedEls[0];
    }

    entityElementMap.set(entityId, renderedEls);
    primaryElementMap.set(entityId, primaryEl);
    if (entity.properties?.aliasIndex) {
      primaryElementMap.set(String(entity.properties.aliasIndex), primaryEl);
    }
    resultElements.push(...renderedEls);
  }

  // 1.5 Reconcile Stack Container Headers (e.g., "Peg A (Source)", "Call Stack")
  const activeAnnotationIds = new Set<string>();
  const stackHeaderMap = new Map<
    string,
    { label: string; minX: number; maxX: number; minY: number }
  >();
  let globalStackMinY = Infinity;
  for (const [entityId, entity] of targetState.graph.entities.entries()) {
    if (
      entity.primitiveType === "StackFrame" &&
      typeof entity.properties?.stackLabel === "string" &&
      entity.properties.stackLabel.trim()
    ) {
      const containerId =
        (entity.properties?.containerId as string | undefined) || "stack";
      const primaryEl = primaryElementMap.get(entityId);
      if (!primaryEl) continue;
      globalStackMinY = Math.min(globalStackMinY, primaryEl.y);
      const prev = stackHeaderMap.get(containerId);
      if (prev) {
        prev.minX = Math.min(prev.minX, primaryEl.x);
        prev.maxX = Math.max(prev.maxX, primaryEl.x + primaryEl.width);
        prev.minY = Math.min(prev.minY, primaryEl.y);
      } else {
        stackHeaderMap.set(containerId, {
          label: sanitizeDisplayLabel(
            entity.properties.stackLabel.trim(),
            entity.properties.stackLabel.trim(),
            containerId,
          ),
          minX: primaryEl.x,
          maxX: primaryEl.x + primaryEl.width,
          minY: primaryEl.y,
        });
      }
    }
  }

  if (stackHeaderMap.size > 0 && Number.isFinite(globalStackMinY)) {
    const headerY = globalStackMinY - 28;
    for (const [containerId, info] of stackHeaderMap.entries()) {
      const headerId = `stack-header-${containerId}`;
      activeAnnotationIds.add(headerId);
      const centerX = (info.minX + info.maxX) / 2;
      const existingHeader = existingAnnotations.get(headerId);
      if (existingHeader) {
        resultElements.push(
          newElementWith(existingHeader as any, {
            text: info.label,
            x: centerX - (existingHeader.width || 120) / 2,
            y: headerY,
            isDeleted: false,
            customData: {
              ...(existingHeader.customData ?? {}),
              dslId: headerId,
              semanticId: headerId,
              lessonId,
              isAiTeaching: true,
              isAnnotation: true,
            },
          }),
        );
      } else {
        resultElements.push(
          newTextElement({
            text: info.label,
            x: centerX,
            y: headerY,
            fontSize: 13,
            fontFamily: TOKENS.TYPOGRAPHY.Annotation.fontFamily,
            textAlign: "center",
            verticalAlign: "top",
            strokeColor: "#334155",
            roughness: 0,
            customData: {
              dslId: headerId,
              semanticId: headerId,
              lessonId,
              isAiTeaching: true,
              isAnnotation: true,
            },
          }),
        );
      }
    }
  }

  // 2. Mark removed entities as deleted
  for (const [semanticId, els] of existingBySemanticId.entries()) {
    if (!activeSemanticIds.has(semanticId)) {
      for (const el of els) {
        if (!el.isDeleted) {
          resultElements.push(newElementWith(el, { isDeleted: true }));
        }
      }
    }
  }

  return activeAnnotationIds;
}

export function createPrimaryElementResolver(
  targetState: SceneState,
  primaryElementMap: Map<SemanticEntityId, ExcalidrawElement>,
): (idOrLabel: string) => ExcalidrawElement | undefined {
  // Helper to resolve entity element with strict multi-pass priority:
  // 1. Authoritative semantic ID (exact)
  // 2. Case-insensitive exact ID
  // 3. Unique alias (rawId)
  // 4. Unique exact semantic reference (label or value)
  // Never guess when multiple candidates exist (reject ambiguous references).
  const resolvePrimaryElement = (
    idOrLabel: string,
  ): ExcalidrawElement | undefined => {
    if (!idOrLabel) {
      return undefined;
    }

    // Priority 1: Authoritative semantic ID (exact)
    if (primaryElementMap.has(idOrLabel)) {
      return primaryElementMap.get(idOrLabel);
    }

    const needle = idOrLabel.trim().toLowerCase();

    // Priority 2: Exact case-insensitive ID
    for (const [k, el] of primaryElementMap.entries()) {
      if (k.toLowerCase() === needle) {
        return el;
      }
    }

    // Priority 3: Unique alias (rawId)
    const aliasMatches: string[] = [];
    for (const [k, ent] of targetState.graph.entities.entries()) {
      const rawId = (
        ent.properties?.rawId as string | undefined
      )?.toLowerCase();
      if (rawId === needle) {
        aliasMatches.push(k);
      }
    }
    if (aliasMatches.length === 1) {
      return primaryElementMap.get(aliasMatches[0]);
    } else if (aliasMatches.length > 1) {
      // Ambiguous alias - do not guess
      return undefined;
    }

    // Priority 4: Unique exact semantic reference (label or value)
    const refMatches: string[] = [];
    for (const [k, ent] of targetState.graph.entities.entries()) {
      const entLabel = (ent.label || "").trim().toLowerCase();
      const entVal = String(ent.value ?? "")
        .trim()
        .toLowerCase();
      if (entLabel === needle || entVal === needle) {
        refMatches.push(k);
      }
    }
    if (refMatches.length === 1) {
      return primaryElementMap.get(refMatches[0]);
    }

    // No unique candidate found
    return undefined;
  };

  return resolvePrimaryElement;
}
