import { repairOrReorderActions } from "../../backend/dsl-validator";

import type { TeachingResponse, VisualAction } from "../../teaching-contract";
import type {
  GenerationPhase,
  GenerationProgressEvent,
  GenerationSessionState,
  GenerationUnit,
  ProgressiveProviderExecutor,
  RetryPolicyConfig,
  StagedLessonState,
} from "../types";

export interface OrchestratorRunOptions {
  signal?: AbortSignal;
  sessionId?: string;
  manualOverrideHints?: string[];
  onProgress?: (event: GenerationProgressEvent) => void;
}

export interface OrchestratorResult {
  success: boolean;
  cancelled?: boolean;
  response?: TeachingResponse;
  session: GenerationSessionState;
  error?: {
    category: GenerationSessionState["failureCategory"];
    message: string;
    diagnostic: string;
  };
}

export interface OrchestratorContext {
  executor: ProgressiveProviderExecutor;
  retryPolicy: RetryPolicyConfig;
  emitProgress: (
    session: GenerationSessionState,
    phase: GenerationPhase,
    statusMessage: string,
    extra?: Partial<GenerationProgressEvent>,
    runListener?: (e: GenerationProgressEvent) => void,
  ) => void;
  persistSessionIfEnabled: (session: GenerationSessionState) => void;
  clearSessionIfEnabled: () => void;
}

export function extractSemanticIdsFromActions(
  actions: readonly VisualAction[],
): string[] {
  const ids = new Set<string>();
  for (const act of actions) {
    if (act && typeof (act as any).id === "string" && (act as any).id) {
      ids.add((act as any).id);
    }
    if (
      act &&
      act.type === "create_tree" &&
      Array.isArray((act as any).nodes)
    ) {
      const treeId = (act as any).id;
      for (const node of (act as any).nodes) {
        if (node?.id && treeId) ids.add(`${treeId}-${node.id}`);
      }
    }
    if (
      act &&
      act.type === "create_array" &&
      Array.isArray((act as any).elements)
    ) {
      const arrId = (act as any).id;
      (act as any).elements.forEach((_: unknown, idx: number) => {
        if (arrId) ids.add(`${arrId}-${idx}`);
      });
    }
  }
  return Array.from(ids);
}

export function extractUnitSceneAndTransformations(
  res: TeachingResponse,
  unit: GenerationUnit,
): {
  initialScene: VisualAction[];
  transformations: NonNullable<
    NonNullable<TeachingResponse["visualLesson"]>["transformations"]
  >;
} {
  const vl = (res as any).visualLesson || (res as any).visual_lesson;
  if (
    vl &&
    (Array.isArray(vl.initialScene) || Array.isArray(vl.transformations))
  ) {
    return {
      initialScene: Array.isArray(vl.initialScene) ? vl.initialScene : [],
      transformations: Array.isArray(vl.transformations)
        ? vl.transformations.map((t: any, idx: number) => ({
            id: t.id || `${unit.id}-t-${idx + 1}`,
            title: t.title || `${unit.title} — Step ${idx + 1}`,
            operations: t.operations || t.visual_actions || [],
            visual_actions: t.visual_actions || t.operations || [],
            explanation: t.explanation || "",
            calculations: t.calculations,
            insight: t.insight,
          }))
        : [],
    };
  }

  if (Array.isArray(res.steps) && res.steps.length > 0) {
    const first = res.steps[0];
    const rest = res.steps.slice(1);
    return {
      initialScene: first.visual_actions || res.visual_actions || [],
      transformations: rest.map((s: any, idx: number) => ({
        id: s.id || `${unit.id}-step-${idx + 2}`,
        title: s.title || `${unit.title} — Step ${idx + 2}`,
        operations: s.visual_actions || [],
        visual_actions: s.visual_actions || [],
        explanation: s.explanation || "",
        calculations: s.calculations,
        insight: s.insight,
      })),
    };
  }

  return {
    initialScene: Array.isArray(res.visual_actions) ? res.visual_actions : [],
    transformations: [],
  };
}

export function createEmptyStagedLesson(title: string): StagedLessonState {
  return {
    lessonId: `staged-${Date.now().toString(36)}`,
    title,
    concept: title,
    completedUnitIds: [],
    unitArtifacts: {},
    mergedInitialScene: [],
    mergedTransformations: [],
    semanticIds: [],
  };
}

export function rebuildMergedLessonFromArtifacts(
  staged: StagedLessonState,
  orderedUnits: readonly GenerationUnit[],
): void {
  const seenCreatedIds = new Set<string>();
  const mergedInitial: VisualAction[] = [];
  const mergedTransforms: StagedLessonState["mergedTransformations"] = [];
  const allIds = new Set<string>();

  for (const unit of orderedUnits) {
    const artifact = staged.unitArtifacts[unit.id];
    if (!artifact) continue;

    for (const act of artifact.initialScene) {
      const actId = (act as any)?.id as string | undefined;
      if (
        actId &&
        act.type !== "highlight" &&
        act.type !== "delete" &&
        act.type !== "move"
      ) {
        if (seenCreatedIds.has(actId)) {
          continue; // Prevent duplicate entity creation across units
        }
        seenCreatedIds.add(actId);
      }
      mergedInitial.push(act);
    }

    for (const t of artifact.transformations) {
      mergedTransforms.push(t);
    }

    for (const sid of artifact.exportedSemanticIds) {
      allIds.add(sid);
    }
  }

  staged.mergedInitialScene = repairOrReorderActions(mergedInitial);
  staged.mergedTransformations = mergedTransforms;
  staged.semanticIds = Array.from(allIds);
}
