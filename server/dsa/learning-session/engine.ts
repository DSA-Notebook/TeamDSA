import {
  DsaStateError,
  type DsaNotebookState,
  type DsaStateEngine,
} from "../dsaStateModel";
import {
  cloneDsaState,
  cloneLearningSession,
  computeDsaStateDiff,
  formatPrimitive,
  hasDsaSemanticDelta,
  mergeSnapshotPreservingAnnotations,
} from "./stateDiff";
import type {
  InteractionStyle,
  LearningProgressSummary,
  LearningSessionState,
  LearningStep,
  LearningStepDiffItem,
  LearningStepOperation,
  LearningStepSource,
} from "./types";

export class LearningSessionEngine {
  private session: LearningSessionState | null;
  private preferredMode: InteractionStyle;
  private idCounter = 1;

  constructor(
    initialSession: LearningSessionState | null = null,
    defaultMode: InteractionStyle = "teach",
  ) {
    this.session = initialSession ? cloneLearningSession(initialSession) : null;
    this.preferredMode = initialSession?.mode ?? defaultMode;
  }

  private nextId(prefix: string): string {
    const id = `${prefix}-${Date.now().toString(36)}-${this.idCounter}`;
    this.idCounter += 1;
    return id;
  }

  getState(): LearningSessionState | null {
    return this.session ? cloneLearningSession(this.session) : null;
  }

  loadState(nextSession: LearningSessionState | null): void {
    this.session = nextSession ? cloneLearningSession(nextSession) : null;
    if (nextSession) {
      this.preferredMode = nextSession.mode;
    }
  }

  getMode(): InteractionStyle {
    return this.session ? this.session.mode : this.preferredMode;
  }

  setMode(mode: InteractionStyle): LearningSessionState | null {
    this.preferredMode = mode;
    if (this.session) {
      this.session.mode = mode;
      this.session.updatedAt = Date.now();
    }
    return this.getState();
  }

  getCurrentStep(): LearningStep | null {
    if (!this.session) return null;
    const idx = this.session.currentStepIndex;
    if (idx < 0 || idx >= this.session.steps.length) return null;
    return JSON.parse(JSON.stringify(this.session.steps[idx])) as LearningStep;
  }

  private summarizeCheckpoint(
    snapshot: DsaNotebookState,
    diffs: LearningStepDiffItem[],
  ): string {
    if (diffs.length > 0) {
      return diffs
        .slice(0, 4)
        .map((d) => d.label)
        .join(" · ");
    }
    const ptrs = Object.values(snapshot.pointers).map((p) => {
      if (p.targetKind === "null") return `${p.name}:null`;
      if (p.detachedReason) return `${p.name}:detached`;
      if (p.targetIndex !== null) {
        return `${p.name}[${p.targetIndex}]=${formatPrimitive(p.resolvedValue)}`;
      }
      return `${p.name}=${formatPrimitive(p.resolvedValue)}`;
    });
    const vars = Object.values(snapshot.variables).map(
      (v) => `${v.name}=${v.evaluationError ? "ERR" : formatPrimitive(v.value)}`,
    );
    const combined = [...ptrs, ...vars];
    if (combined.length > 0) {
      return combined.slice(0, 5).join(", ");
    }
    return "Captured canvas checkpoint";
  }

  createSession(input: {
    id?: string;
    title: string;
    topic?: string;
    initialExplanation?: string;
    initialStepTitle?: string;
    snapshot?: DsaNotebookState;
    operations?: LearningStepOperation[];
    mode?: InteractionStyle;
    source?: LearningStepSource;
    codeBlockId?: string | null;
    codeLine?: number | null;
    codeLines?: number[] | null;
    code?: string;
    codePreset?: string;
  }): LearningSessionState {
    const title = input.title.trim();
    if (!title) {
      throw new DsaStateError("INVALID_INPUT", "Learning session title must be non-empty");
    }
    const now = Date.now();
    const mode = input.mode ?? this.preferredMode;
    this.preferredMode = mode;

    const steps: LearningStep[] = [];
    let currentStepIndex = -1;

    if (input.initialExplanation && input.snapshot) {
      const snap = cloneDsaState(input.snapshot);
      steps.push({
        id: this.nextId("step"),
        index: 0,
        title: input.initialStepTitle?.trim() || "Step 1: Setup",
        explanation: input.initialExplanation.trim(),
        source: input.source ?? "ai",
        ...(input.codeBlockId !== undefined ? { codeBlockId: input.codeBlockId } : {}),
        ...(input.codeLine !== undefined ? { codeLine: input.codeLine } : {}),
        ...(input.codeLines !== undefined ? { codeLines: input.codeLines } : {}),
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.codePreset !== undefined ? { codePreset: input.codePreset } : {}),
        operations: input.operations ? [...input.operations] : [],
        initialSnapshot: snap,
        currentSnapshot: cloneDsaState(snap),
        modifiedByUser: false,
        diffs: computeDsaStateDiff(null, snap),
        createdAt: now,
        updatedAt: now,
      });
      currentStepIndex = 0;
    }

    this.session = {
      id: input.id?.trim() || this.nextId("lesson"),
      title,
      topic: input.topic?.trim() || undefined,
      mode,
      currentStepIndex,
      isPaused: false,
      steps,
      createdAt: now,
      updatedAt: now,
    };

    return this.getState()!;
  }

  addStep(input: {
    id?: string;
    title?: string;
    explanation?: string;
    snapshot: DsaNotebookState;
    operations?: LearningStepOperation[];
    source?: LearningStepSource;
    codeBlockId?: string | null;
    codeLine?: number | null;
    codeLines?: number[] | null;
    code?: string;
    codePreset?: string;
  }): LearningStep {
    if (!this.session) {
      throw new DsaStateError(
        "NO_ACTIVE_SESSION",
        "Create a learning session before adding steps.",
      );
    }
    const source: LearningStepSource = input.source ?? "ai";
    const trimmedExplanation = input.explanation?.trim() ?? "";
    if (source !== "user" && !trimmedExplanation) {
      throw new DsaStateError("INVALID_INPUT", "Step explanation must be non-empty");
    }

    const now = Date.now();
    const nextIndex = this.session.steps.length;
    const prevStep =
      nextIndex > 0 ? this.session.steps[nextIndex - 1] : undefined;
    const snap = cloneDsaState(input.snapshot);
    const diffs = computeDsaStateDiff(prevStep?.initialSnapshot ?? null, snap);

    const step: LearningStep = {
      id: input.id?.trim() || this.nextId("step"),
      index: nextIndex,
      title: input.title?.trim() || `Step ${nextIndex + 1}`,
      explanation: trimmedExplanation || this.summarizeCheckpoint(snap, diffs),
      source,
      ...(input.codeBlockId !== undefined ? { codeBlockId: input.codeBlockId } : {}),
      ...(input.codeLine !== undefined ? { codeLine: input.codeLine } : {}),
      ...(input.codeLines !== undefined ? { codeLines: input.codeLines } : {}),
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.codePreset !== undefined ? { codePreset: input.codePreset } : {}),
      operations: input.operations ? [...input.operations] : [],
      initialSnapshot: snap,
      currentSnapshot: cloneDsaState(snap),
      modifiedByUser: false,
      diffs,
      createdAt: now,
      updatedAt: now,
    };

    this.session.steps.push(step);
    this.session.currentStepIndex = nextIndex;
    this.session.updatedAt = now;

    return JSON.parse(JSON.stringify(step)) as LearningStep;
  }

  recordCheckpoint(input: {
    snapshot: DsaNotebookState;
    title?: string;
    explanation?: string;
    operations?: LearningStepOperation[];
    codeBlockId?: string | null;
    codeLine?: number | null;
    codeLines?: number[] | null;
    code?: string;
    codePreset?: string;
    sessionTitle?: string;
  }): { session: LearningSessionState; step: LearningStep } {
    const snap = cloneDsaState(input.snapshot);
    if (!this.session) {
      this.createSession({
        title: input.sessionTitle?.trim() || "Checkpoint Timeline",
        mode: this.preferredMode,
      });
    }

    const session = this.session!;
    // In a dry-run sequence (Step 1 -> user edits canvas -> + Step),
    // syncUserModification temporarily staged those edits on the active step.
    // Restore the active step back to its original initialSnapshot before
    // appending the new checkpoint so earlier checkpoints stay uncorrupted.
    const activeIdx = session.currentStepIndex;
    if (activeIdx >= 0 && activeIdx < session.steps.length) {
      const activeStep = session.steps[activeIdx];
      if (activeStep.modifiedByUser) {
        const prevOfActive =
          activeIdx > 0 ? session.steps[activeIdx - 1] : undefined;
        activeStep.currentSnapshot = cloneDsaState(activeStep.initialSnapshot);
        activeStep.modifiedByUser = false;
        activeStep.diffs = computeDsaStateDiff(
          prevOfActive?.initialSnapshot ?? null,
          activeStep.initialSnapshot,
        );
        activeStep.updatedAt = Date.now();
      }
    }

    const step = this.addStep({
      title: input.title,
      explanation: input.explanation,
      snapshot: snap,
      operations: input.operations,
      source: "user",
      codeBlockId: input.codeBlockId,
      codeLine: input.codeLine,
      codeLines: input.codeLines,
      code: input.code,
      codePreset: input.codePreset,
    });

    return {
      session: this.getState()!,
      step,
    };
  }

  goToStep(
    stepIndex: number,
    dsaEngine: DsaStateEngine,
  ): {
    session: LearningSessionState;
    step: LearningStep;
    restoredState: DsaNotebookState;
  } {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }
    if (
      !Number.isInteger(stepIndex) ||
      stepIndex < 0 ||
      stepIndex >= this.session.steps.length
    ) {
      throw new DsaStateError(
        "INVALID_STEP_INDEX",
        `Step index ${stepIndex} is out of bounds (0..${Math.max(0, this.session.steps.length - 1)}).`,
        { stepIndex, totalSteps: this.session.steps.length },
      );
    }

    this.session.currentStepIndex = stepIndex;
    this.session.updatedAt = Date.now();
    const targetStep = this.session.steps[stepIndex];
    const restoredState = mergeSnapshotPreservingAnnotations(
      dsaEngine,
      targetStep.currentSnapshot,
    );

    return {
      session: this.getState()!,
      step: JSON.parse(JSON.stringify(targetStep)) as LearningStep,
      restoredState,
    };
  }

  nextStep(dsaEngine: DsaStateEngine) {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }
    if (this.session.steps.length === 0) {
      throw new DsaStateError("EMPTY_SESSION", "Learning session has no steps yet.");
    }
    const target = Math.min(
      this.session.currentStepIndex + 1,
      this.session.steps.length - 1,
    );
    return this.goToStep(target, dsaEngine);
  }

  previousStep(dsaEngine: DsaStateEngine) {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }
    if (this.session.steps.length === 0) {
      throw new DsaStateError("EMPTY_SESSION", "Learning session has no steps yet.");
    }
    const target = Math.max(this.session.currentStepIndex - 1, 0);
    return this.goToStep(target, dsaEngine);
  }

  replayCurrentStep(dsaEngine: DsaStateEngine) {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }
    if (
      this.session.currentStepIndex < 0 ||
      this.session.currentStepIndex >= this.session.steps.length
    ) {
      throw new DsaStateError("EMPTY_SESSION", "No step selected to replay.");
    }
    return this.goToStep(this.session.currentStepIndex, dsaEngine);
  }

  updateExplanation(input: {
    explanation?: string;
    title?: string;
    stepIndex?: number;
    codeLine?: number | null;
    codeLines?: number[] | null;
    codeBlockId?: string | null;
  }): LearningStep {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }
    const hasAnyField =
      input.explanation !== undefined ||
      input.title !== undefined ||
      input.codeLine !== undefined ||
      input.codeLines !== undefined ||
      input.codeBlockId !== undefined;
    if (!hasAnyField) {
      throw new DsaStateError(
        "INVALID_INPUT",
        "Provide at least one field to update on the step.",
      );
    }
    if (input.explanation !== undefined && !input.explanation.trim()) {
      throw new DsaStateError("INVALID_INPUT", "Explanation must be non-empty");
    }
    const targetIndex =
      input.stepIndex !== undefined
        ? input.stepIndex
        : this.session.currentStepIndex;
    if (
      !Number.isInteger(targetIndex) ||
      targetIndex < 0 ||
      targetIndex >= this.session.steps.length
    ) {
      throw new DsaStateError(
        "INVALID_STEP_INDEX",
        `Step index ${targetIndex} is invalid.`,
      );
    }
    const step = this.session.steps[targetIndex];
    if (input.explanation !== undefined) {
      step.explanation = input.explanation.trim();
    }
    if (input.title !== undefined && input.title.trim()) {
      step.title = input.title.trim();
    }
    if (input.codeLine !== undefined) {
      step.codeLine = input.codeLine;
    }
    if (input.codeLines !== undefined) {
      step.codeLines = input.codeLines;
    }
    if (input.codeBlockId !== undefined) {
      step.codeBlockId = input.codeBlockId;
    }
    step.updatedAt = Date.now();
    this.session.updatedAt = step.updatedAt;
    return JSON.parse(JSON.stringify(step)) as LearningStep;
  }

  setPaused(isPaused: boolean): LearningSessionState {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }
    this.session.isPaused = isPaused;
    this.session.updatedAt = Date.now();
    return this.getState()!;
  }

  /**
   * Saves manual student edits onto the active step's currentSnapshot so that
   * navigating Next -> Previous preserves the student's modified values, while
   * keeping initialSnapshot intact for explicit Reset Step / Reset Lesson.
   */
  syncUserModification(latestDsaState: DsaNotebookState): {
    updated: boolean;
    step: LearningStep | null;
  } {
    if (!this.session) {
      return { updated: false, step: null };
    }
    const idx = this.session.currentStepIndex;
    if (idx < 0 || idx >= this.session.steps.length) {
      return { updated: false, step: null };
    }

    const step = this.session.steps[idx];
    const snap = cloneDsaState(latestDsaState);
    const modified = hasDsaSemanticDelta(step.initialSnapshot, snap);
    const prevStep = idx > 0 ? this.session.steps[idx - 1] : undefined;

    step.currentSnapshot = snap;
    step.modifiedByUser = modified;
    step.diffs = computeDsaStateDiff(
      prevStep?.currentSnapshot ?? prevStep?.initialSnapshot ?? null,
      snap,
    );
    step.updatedAt = Date.now();
    this.session.updatedAt = step.updatedAt;

    return {
      updated: true,
      step: JSON.parse(JSON.stringify(step)) as LearningStep,
    };
  }

  resetStep(
    dsaEngine: DsaStateEngine,
    stepIndex?: number,
  ): {
    session: LearningSessionState;
    step: LearningStep;
    restoredState: DsaNotebookState;
  } {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }
    const targetIndex =
      stepIndex !== undefined ? stepIndex : this.session.currentStepIndex;
    if (
      !Number.isInteger(targetIndex) ||
      targetIndex < 0 ||
      targetIndex >= this.session.steps.length
    ) {
      throw new DsaStateError(
        "INVALID_STEP_INDEX",
        `Step index ${targetIndex} is invalid.`,
      );
    }

    const step = this.session.steps[targetIndex];
    const prevStep =
      targetIndex > 0 ? this.session.steps[targetIndex - 1] : undefined;
    step.currentSnapshot = cloneDsaState(step.initialSnapshot);
    step.modifiedByUser = false;
    step.diffs = computeDsaStateDiff(
      prevStep?.initialSnapshot ?? null,
      step.currentSnapshot,
    );
    step.updatedAt = Date.now();
    this.session.currentStepIndex = targetIndex;
    this.session.updatedAt = step.updatedAt;

    const restoredState = mergeSnapshotPreservingAnnotations(
      dsaEngine,
      step.currentSnapshot,
    );

    return {
      session: this.getState()!,
      step: JSON.parse(JSON.stringify(step)) as LearningStep,
      restoredState,
    };
  }

  resetLesson(dsaEngine: DsaStateEngine): {
    session: LearningSessionState;
    step: LearningStep | null;
    restoredState: DsaNotebookState;
  } {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }

    const now = Date.now();
    for (let i = 0; i < this.session.steps.length; i += 1) {
      const step = this.session.steps[i];
      const prevStep = i > 0 ? this.session.steps[i - 1] : undefined;
      step.currentSnapshot = cloneDsaState(step.initialSnapshot);
      step.modifiedByUser = false;
      step.diffs = computeDsaStateDiff(
        prevStep?.initialSnapshot ?? null,
        step.currentSnapshot,
      );
      step.updatedAt = now;
    }

    this.session.isPaused = false;
    this.session.updatedAt = now;

    if (this.session.steps.length === 0) {
      return {
        session: this.getState()!,
        step: null,
        restoredState: dsaEngine.getSnapshot(),
      };
    }

    const nav = this.goToStep(0, dsaEngine);
    return {
      session: nav.session,
      step: nav.step,
      restoredState: nav.restoredState,
    };
  }

  clearSession(): void {
    this.session = null;
  }

  getProgress(): LearningProgressSummary {
    if (!this.session) {
      return {
        hasActiveSession: false,
        sessionId: null,
        title: null,
        mode: this.preferredMode,
        currentStepIndex: -1,
        currentStepNumber: 0,
        totalSteps: 0,
        percentComplete: 0,
        canGoPrevious: false,
        canGoNext: false,
        isPaused: false,
        currentStepModifiedByUser: false,
      };
    }

    const totalSteps = this.session.steps.length;
    const currentStepIndex = this.session.currentStepIndex;
    const currentStepNumber =
      currentStepIndex >= 0 && totalSteps > 0 ? currentStepIndex + 1 : 0;
    const percentComplete =
      totalSteps > 0 && currentStepNumber > 0
        ? Math.round((currentStepNumber / totalSteps) * 100)
        : 0;
    const activeStep =
      currentStepIndex >= 0 ? this.session.steps[currentStepIndex] : null;

    return {
      hasActiveSession: true,
      sessionId: this.session.id,
      title: this.session.title,
      mode: this.session.mode,
      currentStepIndex,
      currentStepNumber,
      totalSteps,
      percentComplete,
      canGoPrevious: currentStepIndex > 0,
      canGoNext: currentStepIndex >= 0 && currentStepIndex < totalSteps - 1,
      isPaused: this.session.isPaused,
      currentStepModifiedByUser: Boolean(activeStep?.modifiedByUser),
    };
  }
}
