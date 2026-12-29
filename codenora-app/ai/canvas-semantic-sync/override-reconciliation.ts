/**
 * Reconciles target SceneStates while preserving manual user overrides and
 * applies structured edits to specialized VisualElementRegistry bundles.
 */

import { CaptureUpdateAction, newElementWith } from "@excalidraw/element";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createVisualElementByType } from "../visual-elements/canvas-element-inserter";
import { syncAttachedConnectors } from "../canvas-manipulation/canvas-manipulation-engine";
import { reconcileSceneState } from "../scene-reconciler";
import type { SceneState } from "../scene-state";
import type { CompiledTimeline } from "../transformation-timeline";
import type { AuthoritativeSemanticModel } from "../authoritative-model";
import {
  createEmptyManualOverrides,
  getSemanticKey,
} from "./types-and-helpers";
import type { ManualCanvasOverrides } from "./types-and-helpers";

/**
 * Reconciles a target SceneState while preserving user manual edits, user-added elements,
 * specialized visualProps edits, connector edits, and manual deletions across playback steps.
 */
export function reconcileWithManualOverrides(params: {
  targetState: SceneState;
  previousState?: SceneState;
  currentElements: readonly ExcalidrawElement[];
  lessonId?: string;
  isFinalStep?: boolean;
  overrides?: ManualCanvasOverrides;
  stepIndex?: number;
}): {
  elements: ExcalidrawElement[];
} {
  const {
    targetState,
    previousState,
    currentElements,
    lessonId,
    isFinalStep,
    overrides,
    stepIndex = 0,
  } = params;

  const base = reconcileSceneState(
    targetState,
    currentElements,
    lessonId,
    isFinalStep,
  );

  if (!overrides) {
    return { elements: base.elements };
  }

  const movedIds = new Set<string>();
  let result: ExcalidrawElement[] = [];

  for (const el of base.elements) {
    if (el.isDeleted) {
      result.push(el);
      continue;
    }

    const semKey = getSemanticKey(el);

    // 1. Respect manual deletions
    if (overrides.deletedEntityIds.has(semKey)) {
      result.push(newElementWith(el, { isDeleted: true }));
      continue;
    }

    // 2. Apply connector overrides
    if (el.type === "arrow") {
      const connId =
        (el.customData?.semanticId as string | undefined) ||
        (el.customData?.dslId as string | undefined) ||
        el.id;
      const connOv = overrides.modifiedConnectors.get(connId);
      if (connOv) {
        result.push(
          newElementWith(el as any, {
            startBinding: connOv.startBinding ?? (el as any).startBinding,
            endBinding: connOv.endBinding ?? (el as any).endBinding,
            points: connOv.points ?? (el as any).points,
            x: connOv.x ?? el.x,
            y: connOv.y ?? el.y,
            strokeColor: connOv.strokeColor ?? el.strokeColor,
            strokeStyle: (connOv.strokeStyle as any) ?? el.strokeStyle,
            customData: { ...(el.customData || {}), userModified: true },
          }),
        );
        continue;
      }
    }

    const ov = overrides.modifiedEntities.get(semKey);
    if (!ov) {
      result.push(el);
      continue;
    }

    // Conflict check: did the AI explicitly mutate this entity's value between previousState and targetState?
    const prevEnt = previousState?.graph.entities.get(semKey);
    const targetEnt = targetState.graph.entities.get(semKey);
    const aiMutatedValue =
      prevEnt &&
      targetEnt &&
      String(prevEnt.value ?? prevEnt.label ?? "") !==
        String(targetEnt.value ?? targetEnt.label ?? "");

    const patch: Record<string, any> = {
      customData: {
        ...(el.customData || {}),
        userModified: true,
      },
    };

    if (
      ov.fields.includes("geometry") &&
      (el.customData?.subId === "container" ||
        el.customData?.subId === "primary" ||
        !el.customData?.subId)
    ) {
      if (ov.x !== undefined) patch.x = ov.x;
      if (ov.y !== undefined) patch.y = ov.y;
      if (ov.width !== undefined) patch.width = ov.width;
      if (ov.height !== undefined) patch.height = ov.height;
      movedIds.add(el.id);
    }

    if (ov.fields.includes("style")) {
      if (ov.strokeColor !== undefined) patch.strokeColor = ov.strokeColor;
      if (ov.backgroundColor !== undefined)
        patch.backgroundColor = ov.backgroundColor;
      if (ov.opacity !== undefined) patch.opacity = ov.opacity;
      if (ov.locked !== undefined) patch.locked = ov.locked;
      if (ov.groupIds !== undefined) patch.groupIds = ov.groupIds;
    }

    if (ov.fields.includes("text") && ov.text !== undefined) {
      if (aiMutatedValue) {
        overrides.conflicts.push({
          semanticId: semKey,
          stepIndex,
          reason: `AI updated '${semKey}' value while preserving layout/style overrides.`,
          timestamp: Date.now(),
        });
      } else if (el.type === "text") {
        patch.text = ov.text;
      }
    }

    if (ov.fields.includes("visualProps") && ov.visualProps) {
      patch.customData = {
        ...patch.customData,
        visualProps: ov.visualProps,
      };
    }

    result.push(newElementWith(el as any, patch));
  }

  // Re-render specialized VisualElementRegistry bundles whose visualProps were edited by user
  for (const [semKey, ov] of overrides.modifiedEntities.entries()) {
    if (
      !overrides.deletedEntityIds.has(semKey) &&
      ov.fields.includes("visualProps") &&
      ov.visualProps &&
      ov.visualElementType
    ) {
      const existingBundle = result.filter(
        (e) => !e.isDeleted && getSemanticKey(e) === semKey,
      );
      const primary =
        existingBundle.find((e) => e.customData?.subId === "container") ||
        existingBundle.find((e) => e.type !== "text" && e.type !== "arrow") ||
        existingBundle[0];
      if (primary) {
        const rebuilt = createVisualElementByType(ov.visualElementType, {
          ...ov.visualProps,
          id: semKey,
          x: ov.x ?? primary.x,
          y: ov.y ?? primary.y,
        });
        if (rebuilt) {
          const dropIds = new Set(existingBundle.map((e) => e.id));
          const lessonIdMeta = primary.customData?.lessonId;
          const stamped = rebuilt.allElements.map((reEl) =>
            newElementWith(reEl, {
              customData: {
                ...(reEl.customData || {}),
                ...(lessonIdMeta ? { lessonId: lessonIdMeta } : {}),
                userModified: true,
              },
            }),
          );
          result = [...result.filter((e) => !dropIds.has(e.id)), ...stamped];
        }
      }
    }
  }

  // Re-sync attached connectors for any manually repositioned entities
  if (movedIds.size > 0) {
    result = syncAttachedConnectors(result, movedIds);
  }

  // Ensure manually added elements (including manually inserted specialized elements) survive step transitions
  const existingIds = new Set(result.map((e) => e.id));
  for (const userEl of overrides.userElements) {
    if (!userEl.isDeleted && !existingIds.has(userEl.id)) {
      result.push(userEl);
      existingIds.add(userEl.id);
    }
  }

  return { elements: result };
}

/**
 * Applies a structured edit to any specialized VisualElementRegistry bundle on the canvas,
 * updating the canvas with CaptureUpdateAction.IMMEDIATELY (for native Undo/Redo) and
 * syncing back into the semantic model + manualOverrides.
 */
export function applySpecializedElementEdit(params: {
  excalidrawAPI: any;
  semanticId: string;
  elementType: string;
  nextProps: Record<string, unknown>;
  timeline?: CompiledTimeline | null;
  authoritativeModel?: AuthoritativeSemanticModel | null;
  currentIndex?: number;
}): {
  success: boolean;
  elements: ExcalidrawElement[];
  primaryElement?: ExcalidrawElement;
} {
  const {
    excalidrawAPI,
    semanticId,
    elementType,
    nextProps,
    timeline,
    authoritativeModel,
    currentIndex = 0,
  } = params;

  if (!excalidrawAPI || typeof excalidrawAPI.getSceneElements !== "function") {
    return { success: false, elements: [] };
  }

  const currentElements: readonly ExcalidrawElement[] =
    excalidrawAPI.getSceneElements();
  const matching = currentElements.filter(
    (el) =>
      !el.isDeleted &&
      (el.customData?.semanticId === semanticId ||
        el.customData?.dslId === semanticId ||
        el.id === semanticId),
  );
  const primary =
    matching.find((el) => el.customData?.subId === "container") ||
    matching.find((el) => el.type !== "text" && el.type !== "arrow") ||
    matching[0];

  if (!primary) {
    return { success: false, elements: [...currentElements] };
  }

  const rebuilt = createVisualElementByType(elementType, {
    ...nextProps,
    id: semanticId,
    x: primary.x,
    y: primary.y,
  });
  if (!rebuilt) {
    return { success: false, elements: [...currentElements] };
  }

  const lessonId = primary.customData?.lessonId as string | undefined;
  const stampedRebuilt = rebuilt.allElements.map((el) =>
    newElementWith(el, {
      customData: {
        ...(el.customData || {}),
        ...(lessonId ? { lessonId } : {}),
        userModified: true,
        modifiedAt: Date.now(),
      },
    }),
  );

  const matchingIds = new Set(matching.map((m) => m.id));
  const preservedOthers = currentElements.filter((el) => !matchingIds.has(el.id));
  const nextScene = [...preservedOthers, ...stampedRebuilt];

  excalidrawAPI.updateScene({
    elements: nextScene,
    appState: {
      selectedElementIds: { [rebuilt.primaryElement.id]: true },
    },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });

  // Sync structured update into semantic model & manual overrides
  if (timeline) {
    const overrides = timeline.manualOverrides || createEmptyManualOverrides();
    timeline.manualOverrides = overrides;
    const prevOv = overrides.modifiedEntities.get(semanticId);
    const fields = new Set(prevOv?.fields || []);
    fields.add("visualProps");
    overrides.modifiedEntities.set(semanticId, {
      ...(prevOv || {
        semanticId,
        editedAtStep: currentIndex,
        fields: [],
        updatedAt: Date.now(),
      }),
      visualElementType: elementType,
      visualProps: { ...nextProps },
      label: (nextProps.title as string) || (nextProps.label as string) || prevOv?.label,
      fields: Array.from(fields),
      updatedAt: Date.now(),
    });

    const curState = timeline.states?.[currentIndex];
    const ent = curState?.graph.entities.get(semanticId);
    if (ent) {
      ent.properties = {
        ...(ent.properties || {}),
        ...nextProps,
        visualProps: { ...nextProps },
      };
      if (typeof nextProps.title === "string") ent.label = nextProps.title;
      else if (typeof nextProps.label === "string") ent.label = nextProps.label;
    }
  }

  const authEnt = authoritativeModel?.states?.[currentIndex]?.entities.get(semanticId);
  if (authEnt) {
    authEnt.properties = {
      ...(authEnt.properties || {}),
      ...nextProps,
      visualProps: { ...nextProps },
    };
    if (typeof nextProps.title === "string") authEnt.label = nextProps.title;
    else if (typeof nextProps.label === "string") authEnt.label = nextProps.label;
  }

  return {
    success: true,
    elements: nextScene,
    primaryElement: stampedRebuilt[0],
  };
}
