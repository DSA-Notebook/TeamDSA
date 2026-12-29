/**
 * Lesson session serialization, restoration, migration, and storage helpers.
 */

import type { ExcalidrawElement } from "@excalidraw/element/types";

import type { CompiledTimeline } from "../transformation-timeline";
import type { AuthoritativeSemanticModel } from "../authoritative-model";
import type { VisualLesson } from "../visual-dsl";
import { CONTRACT_VERSIONS } from "../architecture/versions";
import { VisualElementRegistry } from "../visual-elements/element-registry";
import type { MasterTeachingBlueprint } from "../architecture/master-blueprint";
import { createEmptyManualOverrides } from "./types-and-helpers";
import type {
  ManualCanvasOverrides,
  ManualConnectorOverride,
  ManualEntityOverride,
} from "./types-and-helpers";

export interface SerializedLessonSession {
  version: 1 | 2;
  specVersion?: string;
  manifestVersion?: string;
  registryVersion?: number;
  savedAt: number;
  lesson: VisualLesson | null;
  masterBlueprint?: MasterTeachingBlueprint | null;
  currentIndex: number;
  elements: ExcalidrawElement[];
  semanticStateSummary?: {
    topic?: string;
    concept?: string;
    totalSteps: number;
    entityCount: number;
  };
  transformationHistory?: Array<{ id: string; title: string }>;
  manualOverrides: {
    modifiedEntities: Array<[string, ManualEntityOverride]>;
    deletedEntityIds: string[];
    userElements: ExcalidrawElement[];
    modifiedConnectors: Array<[string, ManualConnectorOverride]>;
  };
}

export function serializeLessonSession(params: {
  lesson: VisualLesson | null;
  currentIndex: number;
  elements: readonly ExcalidrawElement[];
  overrides?: ManualCanvasOverrides;
  masterBlueprint?: MasterTeachingBlueprint | null;
}): string {
  const ov = params.overrides || createEmptyManualOverrides();
  const activeElements = params.elements.filter((e) => !e.isDeleted);
  const transformations = params.lesson?.transformations || [];
  const executedSlice = transformations.slice(
    0,
    Math.max(0, Math.min(params.currentIndex, transformations.length)),
  );
  const payload: SerializedLessonSession = {
    version: CONTRACT_VERSIONS.PERSISTENCE_SESSION,
    specVersion: CONTRACT_VERSIONS.TEACHING_SPEC,
    manifestVersion: CONTRACT_VERSIONS.CAPABILITY_MANIFEST,
    registryVersion: VisualElementRegistry.getVersion(),
    savedAt: Date.now(),
    lesson: params.lesson,
    masterBlueprint: params.masterBlueprint ?? null,
    currentIndex: params.currentIndex,
    elements: activeElements,
    semanticStateSummary: {
      topic: params.lesson?.title,
      concept: params.lesson?.concept,
      totalSteps: transformations.length,
      entityCount: activeElements.length,
    },
    transformationHistory: executedSlice.map((t, i) => ({
      id: t.id || `step-${i}`,
      title: t.title || `Step ${i + 1}`,
    })),
    manualOverrides: {
      modifiedEntities: Array.from(ov.modifiedEntities.entries()),
      deletedEntityIds: Array.from(ov.deletedEntityIds.values()),
      userElements: ov.userElements.filter((e) => !e.isDeleted),
      modifiedConnectors: Array.from(ov.modifiedConnectors.entries()),
    },
  };
  return JSON.stringify(payload);
}

export const ACTIVE_LESSON_SESSION_STORAGE_KEY =
  "smart_zero_active_lesson_session_v1";

export function applyManualOverridesToTimelineAndModel(
  timeline: CompiledTimeline,
  authoritativeModel: AuthoritativeSemanticModel | null | undefined,
  overrides: ManualCanvasOverrides,
  stepIndex: number,
): void {
  timeline.manualOverrides = overrides;
  const st = timeline.states?.[stepIndex];
  const authSt = authoritativeModel?.states?.[stepIndex];

  for (const deletedId of overrides.deletedEntityIds) {
    st?.graph.entities.delete(deletedId);
    authSt?.entities.delete(deletedId);
  }

  for (const [semKey, ov] of overrides.modifiedEntities.entries()) {
    if (overrides.deletedEntityIds.has(semKey)) continue;
    if (st?.layoutState && ov.x !== undefined && ov.y !== undefined) {
      st.layoutState.set(semKey, { x: ov.x, y: ov.y });
    }
    const graphEnt = st?.graph.entities.get(semKey);
    if (graphEnt) {
      if (ov.label !== undefined) graphEnt.label = ov.label;
      if (ov.value !== undefined) graphEnt.value = ov.value;
      if (ov.visualProps) {
        graphEnt.properties = {
          ...(graphEnt.properties || {}),
          ...ov.visualProps,
          visualProps: ov.visualProps,
        };
      }
    }
    const authEnt = authSt?.entities.get(semKey);
    if (authEnt) {
      if (ov.label !== undefined) authEnt.label = ov.label;
      if (ov.value !== undefined) authEnt.value = ov.value;
      if (ov.visualProps) {
        authEnt.properties = {
          ...(authEnt.properties || {}),
          ...ov.visualProps,
          visualProps: ov.visualProps,
        };
      }
    }
  }
}

export function restoreLessonSession(rawJson: string): {
  valid: boolean;
  migratedFromV1?: boolean;
  version?: number;
  specVersion?: string;
  manifestVersion?: string;
  masterBlueprint?: MasterTeachingBlueprint | null;
  semanticStateSummary?: SerializedLessonSession["semanticStateSummary"];
  transformationHistory?: Array<{ id: string; title: string }>;
  lesson: VisualLesson | null;
  currentIndex: number;
  elements: ExcalidrawElement[];
  manualOverrides: ManualCanvasOverrides;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawJson);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      (parsed.version !== 1 && parsed.version !== 2)
    ) {
      return {
        valid: false,
        lesson: null,
        currentIndex: 0,
        elements: [],
        manualOverrides: createEmptyManualOverrides(),
        error: "Unsupported or invalid serialized lesson session format.",
      };
    }

    if (
      parsed.lesson !== null &&
      parsed.lesson !== undefined &&
      (typeof parsed.lesson !== "object" ||
        !Array.isArray(parsed.lesson.initialScene) ||
        !Array.isArray(parsed.lesson.transformations))
    ) {
      return {
        valid: false,
        lesson: null,
        currentIndex: 0,
        elements: [],
        manualOverrides: createEmptyManualOverrides(),
        error: "Serialized lesson is missing required initialScene or transformations.",
      };
    }

    if (!Array.isArray(parsed.elements)) {
      return {
        valid: false,
        lesson: null,
        currentIndex: 0,
        elements: [],
        manualOverrides: createEmptyManualOverrides(),
        error: "Serialized session is missing elements array.",
      };
    }

    const validElements = parsed.elements.filter(
      (el: any) =>
        el &&
        typeof el === "object" &&
        typeof el.id === "string" &&
        typeof el.type === "string" &&
        Number.isFinite(el.x) &&
        Number.isFinite(el.y),
    );

    const overrides = createEmptyManualOverrides();
    if (parsed.manualOverrides && typeof parsed.manualOverrides === "object") {
      if (Array.isArray(parsed.manualOverrides.modifiedEntities)) {
        for (const entry of parsed.manualOverrides.modifiedEntities) {
          if (Array.isArray(entry) && typeof entry[0] === "string" && entry[1]) {
            overrides.modifiedEntities.set(entry[0], entry[1]);
          }
        }
      }
      if (Array.isArray(parsed.manualOverrides.deletedEntityIds)) {
        for (const id of parsed.manualOverrides.deletedEntityIds) {
          if (typeof id === "string") overrides.deletedEntityIds.add(id);
        }
      }
      if (Array.isArray(parsed.manualOverrides.userElements)) {
        overrides.userElements = parsed.manualOverrides.userElements.filter(
          (el: any) => el && typeof el === "object" && typeof el.id === "string",
        );
      }
      if (Array.isArray(parsed.manualOverrides.modifiedConnectors)) {
        for (const entry of parsed.manualOverrides.modifiedConnectors) {
          if (Array.isArray(entry) && typeof entry[0] === "string" && entry[1]) {
            overrides.modifiedConnectors.set(entry[0], entry[1]);
          }
        }
      }
    }

    const maxStep = parsed.lesson
      ? Math.max(0, parsed.lesson.transformations.length)
      : 0;
    const rawIdx =
      typeof parsed.currentIndex === "number" && Number.isFinite(parsed.currentIndex)
        ? Math.floor(parsed.currentIndex)
        : 0;
    const clampedIndex = Math.max(0, Math.min(rawIdx, maxStep));

    const migratedFromV1 = parsed.version === 1;
    return {
      valid: true,
      migratedFromV1,
      version: CONTRACT_VERSIONS.PERSISTENCE_SESSION,
      specVersion: parsed.specVersion || CONTRACT_VERSIONS.TEACHING_SPEC,
      manifestVersion: parsed.manifestVersion || CONTRACT_VERSIONS.CAPABILITY_MANIFEST,
      masterBlueprint: parsed.masterBlueprint ?? null,
      semanticStateSummary: parsed.semanticStateSummary ?? {
        topic: parsed.lesson?.title,
        concept: parsed.lesson?.concept,
        totalSteps: Array.isArray(parsed.lesson?.transformations)
          ? parsed.lesson.transformations.length
          : 0,
        entityCount: validElements.length,
      },
      transformationHistory: Array.isArray(parsed.transformationHistory)
        ? parsed.transformationHistory
        : [],
      lesson: parsed.lesson ?? null,
      currentIndex: clampedIndex,
      elements: validElements,
      manualOverrides: overrides,
    };
  } catch (err) {
    return {
      valid: false,
      lesson: null,
      currentIndex: 0,
      elements: [],
      manualOverrides: createEmptyManualOverrides(),
      error: err instanceof Error ? err.message : "Failed to parse session JSON.",
    };
  }
}

export function persistActiveLessonSession(
  win: Window | null | undefined,
  params: {
    lesson: VisualLesson | null;
    currentIndex: number;
    elements: readonly ExcalidrawElement[];
    overrides?: ManualCanvasOverrides;
  },
): boolean {
  try {
    const storage = win?.localStorage;
    if (!storage) return false;
    storage.setItem(
      ACTIVE_LESSON_SESSION_STORAGE_KEY,
      serializeLessonSession(params),
    );
    return true;
  } catch {
    return false;
  }
}

export function loadSavedLessonSession(win: Window | null | undefined) {
  try {
    const storage = win?.localStorage;
    if (!storage) return null;
    const raw = storage.getItem(ACTIVE_LESSON_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const restored = restoreLessonSession(raw);
    if (!restored.valid) {
      storage.removeItem(ACTIVE_LESSON_SESSION_STORAGE_KEY);
      return null;
    }
    return restored;
  } catch {
    return null;
  }
}

export function clearSavedLessonSession(win: Window | null | undefined): void {
  try {
    win?.localStorage?.removeItem(ACTIVE_LESSON_SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
