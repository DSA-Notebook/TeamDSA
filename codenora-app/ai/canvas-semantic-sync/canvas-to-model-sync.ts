/**
 * Synchronizes live Excalidraw canvas edits (including native undo/redo)
 * back into SceneState, AuthoritativeSemanticModel, and ManualCanvasOverrides.
 */

import { newElementWith } from "@excalidraw/element";
import type {
  ExcalidrawElement,
  ExcalidrawTextElement,
} from "@excalidraw/element/types";

import type { SceneState } from "../scene-state";
import type { CompiledTimeline } from "../transformation-timeline";
import type { AuthoritativeSemanticModel } from "../authoritative-model";
import {
  createEmptyManualOverrides,
  getSemanticKey,
  isManagedAiElement,
} from "./types-and-helpers";
import type {
  ManualCanvasOverrides,
  ManualEntityOverride,
} from "./types-and-helpers";


/**
 * Synchronizes manual Excalidraw canvas changes (including native undo/redo)
 * back into the active SceneState, AuthoritativeSemanticModel, and CompiledTimeline.manualOverrides.
 */
export function syncCanvasChangesToSemanticModel(params: {
  currentElements: readonly ExcalidrawElement[];
  previousElements: readonly ExcalidrawElement[];
  timeline?: CompiledTimeline | null;
  authoritativeModel?: AuthoritativeSemanticModel | null;
  currentIndex: number;
}): {
  changed: boolean;
  stampedElements: ExcalidrawElement[] | null;
  overrides: ManualCanvasOverrides;
} {
  const {
    currentElements,
    previousElements,
    timeline,
    authoritativeModel,
    currentIndex,
  } = params;

  const overrides: ManualCanvasOverrides =
    timeline?.manualOverrides || createEmptyManualOverrides();
  if (timeline && !timeline.manualOverrides) {
    timeline.manualOverrides = overrides;
  }

  const prevById = new Map(previousElements.map((e) => [e.id, e]));
  const currById = new Map(currentElements.map((e) => [e.id, e]));
  const currentState: SceneState | undefined = timeline?.states?.[currentIndex];
  const authState = authoritativeModel?.states?.[currentIndex];

  let changed = false;
  let needsElementStamp = false;
  const nextElements = [...currentElements];

  // Collect bound text lookup
  const textByContainer = new Map<string, ExcalidrawTextElement>();
  for (const el of currentElements) {
    if (!el.isDeleted && el.type === "text" && (el as ExcalidrawTextElement).containerId) {
      textByContainer.set(
        (el as ExcalidrawTextElement).containerId!,
        el as ExcalidrawTextElement,
      );
    }
  }

  // 1. Detect modified or newly added elements
  for (let i = 0; i < nextElements.length; i++) {
    const el = nextElements[i];
    if (el.customData?.isDsaMcp) {
      continue;
    }
    const prev = prevById.get(el.id);

    // Handle manual user additions (non-AI elements or manually inserted registry elements)
    if (!prev && !el.isDeleted && !el.customData?.lessonId) {
      changed = true;
      continue;
    }

    if (!prev) continue;

    const semKey = getSemanticKey(el);

    // Detect deletion of a managed element
    if (!prev.isDeleted && el.isDeleted && isManagedAiElement(el)) {
      if (!overrides.deletedEntityIds.has(semKey)) {
        overrides.deletedEntityIds.add(semKey);
        changed = true;
      }
      if (currentState?.graph.entities.has(semKey)) {
        currentState.graph.entities.delete(semKey);
      }
      if (authState?.entities.has(semKey)) {
        authState.entities.delete(semKey);
      }
      continue;
    }

    // Detect undo of a deletion (restored from deleted -> active)
    if (prev.isDeleted && !el.isDeleted && overrides.deletedEntityIds.has(semKey)) {
      overrides.deletedEntityIds.delete(semKey);
      changed = true;
    }

    if (el.isDeleted) continue;

    const geomChanged =
      Math.round(prev.x) !== Math.round(el.x) ||
      Math.round(prev.y) !== Math.round(el.y) ||
      Math.round(prev.width) !== Math.round(el.width) ||
      Math.round(prev.height) !== Math.round(el.height);
    const styleChanged =
      prev.strokeColor !== el.strokeColor ||
      prev.backgroundColor !== el.backgroundColor ||
      prev.opacity !== el.opacity ||
      prev.locked !== el.locked ||
      JSON.stringify(prev.groupIds) !== JSON.stringify(el.groupIds);
    const textChanged =
      el.type === "text" &&
      prev.type === "text" &&
      (el as ExcalidrawTextElement).text !== (prev as ExcalidrawTextElement).text;
    const visualPropsChanged =
      JSON.stringify(prev.customData?.visualProps) !==
      JSON.stringify(el.customData?.visualProps);
    const connectorChanged =
      el.type === "arrow" &&
      prev.type === "arrow" &&
      (JSON.stringify((prev as any).startBinding) !==
        JSON.stringify((el as any).startBinding) ||
        JSON.stringify((prev as any).endBinding) !==
          JSON.stringify((el as any).endBinding) ||
        JSON.stringify((prev as any).points) !== JSON.stringify((el as any).points));

    if (
      !geomChanged &&
      !styleChanged &&
      !textChanged &&
      !visualPropsChanged &&
      !connectorChanged
    ) {
      continue;
    }

    changed = true;

    // Stamp userModified if not already stamped so reconciler preserves it
    if (!el.customData?.userModified && isManagedAiElement(el)) {
      nextElements[i] = newElementWith(el, {
        customData: {
          ...(el.customData || {}),
          userModified: true,
          modifiedAt: Date.now(),
        },
      });
      needsElementStamp = true;
    }

    if (el.type === "arrow") {
      const relId =
        (el.customData?.semanticId as string | undefined) ||
        (el.customData?.dslId as string | undefined) ||
        el.id;
      overrides.modifiedConnectors.set(relId, {
        id: relId,
        startBinding: (el as any).startBinding,
        endBinding: (el as any).endBinding,
        points: (el as any).points,
        x: el.x,
        y: el.y,
        strokeColor: el.strokeColor,
        strokeStyle: el.strokeStyle,
        updatedAt: Date.now(),
      });
      // Sync connector endpoint bindings back to SceneGraph & AuthoritativeState
      const startId = (el as any).startBinding?.elementId as string | undefined;
      const endId = (el as any).endBinding?.elementId as string | undefined;
      if (currentState?.graph.relationships.has(relId)) {
        const rel = currentState.graph.relationships.get(relId)!;
        const startEl = startId ? currById.get(startId) : undefined;
        const endEl = endId ? currById.get(endId) : undefined;
        if (startEl) rel.sourceEntityId = getSemanticKey(startEl);
        if (endEl) rel.targetEntityId = getSemanticKey(endEl);
      }
      if (authState?.relationships.has(relId)) {
        const rel = authState.relationships.get(relId)!;
        const startEl = startId ? currById.get(startId) : undefined;
        const endEl = endId ? currById.get(endId) : undefined;
        if (startEl) rel.source = getSemanticKey(startEl);
        if (endEl) rel.target = getSemanticKey(endEl);
      }
      continue;
    }

    const existingOverride = overrides.modifiedEntities.get(semKey);
    const fields = new Set(existingOverride?.fields || []);
    const nextOverride: ManualEntityOverride = {
      ...(existingOverride || {
        semanticId: semKey,
        editedAtStep: currentIndex,
        fields: [],
        updatedAt: Date.now(),
      }),
      updatedAt: Date.now(),
    };

    const isPrimaryOrStandalone =
      el.customData?.subId === "container" ||
      el.customData?.subId === "primary" ||
      !el.customData?.subId;

    if (geomChanged && isPrimaryOrStandalone) {
      nextOverride.x = el.x;
      nextOverride.y = el.y;
      nextOverride.width = el.width;
      nextOverride.height = el.height;
      fields.add("geometry");
      if (currentState?.layoutState) {
        currentState.layoutState.set(semKey, { x: el.x, y: el.y });
      }
      const graphEnt = currentState?.graph.entities.get(semKey);
      if (graphEnt) {
        graphEnt.properties = {
          ...(graphEnt.properties || {}),
          userPositioned: true,
        };
      }
    }

    if (styleChanged && isPrimaryOrStandalone) {
      nextOverride.strokeColor = el.strokeColor;
      nextOverride.backgroundColor = el.backgroundColor;
      nextOverride.opacity = el.opacity;
      nextOverride.locked = el.locked;
      nextOverride.groupIds = el.groupIds;
      fields.add("style");
    }

    if (textChanged) {
      const nextText = (el as ExcalidrawTextElement).text;
      nextOverride.text = nextText;
      nextOverride.label = nextText;
      nextOverride.value = nextText;
      fields.add("text");
      const graphEnt = currentState?.graph.entities.get(semKey);
      if (graphEnt) {
        graphEnt.label = nextText;
        graphEnt.value = nextText;
      }
      const authEnt = authState?.entities.get(semKey);
      if (authEnt) {
        authEnt.label = nextText;
        authEnt.value = nextText;
      }
    } else if (isPrimaryOrStandalone && textByContainer.has(el.id)) {
      const boundText = textByContainer.get(el.id)!.text;
      const graphEnt = currentState?.graph.entities.get(semKey);
      if (graphEnt && graphEnt.label !== boundText && boundText) {
        nextOverride.text = boundText;
        nextOverride.label = boundText;
        nextOverride.value = boundText;
        fields.add("text");
        graphEnt.label = boundText;
        graphEnt.value = boundText;
      }
    }

    if (visualPropsChanged && el.customData?.visualProps) {
      nextOverride.visualElementType = el.customData.visualElementType as string | undefined;
      nextOverride.visualProps = { ...(el.customData.visualProps as Record<string, unknown>) };
      fields.add("visualProps");
      const graphEnt = currentState?.graph.entities.get(semKey);
      if (graphEnt) {
        graphEnt.properties = {
          ...(graphEnt.properties || {}),
          ...nextOverride.visualProps,
          visualProps: nextOverride.visualProps,
        };
      }
      const authEnt = authState?.entities.get(semKey);
      if (authEnt) {
        authEnt.properties = {
          ...(authEnt.properties || {}),
          ...nextOverride.visualProps,
          visualProps: nextOverride.visualProps,
        };
      }
    }

    nextOverride.fields = Array.from(fields);
    if (isManagedAiElement(el)) {
      overrides.modifiedEntities.set(semKey, nextOverride);
    }
  }

  // 2. Detect elements completely removed from array (not just marked isDeleted)
  for (const [prevId, prevEl] of prevById.entries()) {
    if (!prevEl.isDeleted && !currById.has(prevId) && isManagedAiElement(prevEl)) {
      const semKey = getSemanticKey(prevEl);
      if (!overrides.deletedEntityIds.has(semKey)) {
        overrides.deletedEntityIds.add(semKey);
        changed = true;
      }
      currentState?.graph.entities.delete(semKey);
      authState?.entities.delete(semKey);
    }
  }

  // 3. Persist current non-lesson user elements (manually drawn or manually inserted from palette)
  const lessonOwnedId = timeline?.lessonId;
  const userEls = nextElements.filter(
    (el) =>
      !el.isDeleted &&
      (!lessonOwnedId || el.customData?.lessonId !== lessonOwnedId) &&
      !el.customData?.isDiagnostic,
  );
  if (userEls.length !== overrides.userElements.length) {
    changed = true;
  }
  overrides.userElements = userEls;

  return {
    changed,
    stampedElements: needsElementStamp ? nextElements : null,
    overrides,
  };
}
