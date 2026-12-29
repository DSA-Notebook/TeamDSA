import {
  DEFAULT_RETRY_POLICY,
  GenerationWatchdog,
} from "./recovery-and-watchdog";
import { analyzeGenerationRequest } from "./request-analyzer";
import { globalPerformanceRecorder } from "../latency-tracker";
import {
  clearGenerationSession,
  saveGenerationSession,
} from "./session-persistence";
import { planGenerationUnits } from "./unit-planner";
import { createEmptyStagedLesson } from "./orchestrator-parts/types-and-artifacts";
import {
  executeFastSinglePath,
  generateAndValidateBlueprint,
} from "./orchestrator-parts/stage-runners";
import { executeUnitQueue } from "./orchestrator-parts/unit-queue";

import type { TeachingRequest } from "../teaching-contract";
import type {
  GenerationPhase,
  GenerationProgressEvent,
  GenerationSessionState,
  ProgressiveEngineConfig,
  ProgressiveProviderExecutor,
  RetryPolicyConfig,
} from "./types";
import type {
  OrchestratorContext,
  OrchestratorResult,
  OrchestratorRunOptions,
} from "./orchestrator-parts/types-and-artifacts";

export type { OrchestratorResult, OrchestratorRunOptions };

export class ProgressiveGenerationOrchestrator {
  private readonly executor: ProgressiveProviderExecutor;
  private readonly config: ProgressiveEngineConfig;
  private readonly retryPolicy: RetryPolicyConfig;
  private activeAbortController: AbortController | null = null;
  private activeSession: GenerationSessionState | null = null;
  private readonly progressListeners = new Set<
    (e: GenerationProgressEvent) => void
  >();

  constructor(
    executor: ProgressiveProviderExecutor,
    config: ProgressiveEngineConfig = {},
  ) {
    this.executor = executor;
    this.config = config;
    this.retryPolicy = {
      ...DEFAULT_RETRY_POLICY,
      ...config.retryPolicy,
    };
  }

  onProgress(listener: (event: GenerationProgressEvent) => void): () => void {
    this.progressListeners.add(listener);
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  cancel(): void {
    if (this.activeAbortController) {
      this.activeAbortController.abort();
    }
    if (this.activeSession) {
      this.activeSession.status = "CANCELLED";
      this.activeSession.failureCategory = "CANCELLATION";
      this.persistSessionIfEnabled(this.activeSession);
      this.emitProgress(
        this.activeSession,
        "CANCELLED",
        "Generation cancelled by user.",
      );
    }
  }

  getActiveSession(): GenerationSessionState | null {
    return this.activeSession;
  }

  private getContext(): OrchestratorContext {
    return {
      executor: this.executor,
      retryPolicy: this.retryPolicy,
      emitProgress: (session, phase, statusMessage, extra, runListener) =>
        this.emitProgress(session, phase, statusMessage, extra, runListener),
      persistSessionIfEnabled: (session) =>
        this.persistSessionIfEnabled(session),
      clearSessionIfEnabled: () => this.clearSessionIfEnabled(),
    };
  }

  private persistSessionIfEnabled(session: GenerationSessionState): void {
    if (this.config.enableSessionPersistence === false) return;
    const win =
      this.config.storageWindow ??
      (typeof window !== "undefined" ? window : null);
    if (win) {
      saveGenerationSession(win, session);
    }
  }

  private clearSessionIfEnabled(): void {
    if (this.config.enableSessionPersistence === false) return;
    const win =
      this.config.storageWindow ??
      (typeof window !== "undefined" ? window : null);
    if (win) {
      clearGenerationSession(win);
    }
  }

  private emitProgress(
    session: GenerationSessionState,
    phase: GenerationPhase,
    statusMessage: string,
    extra?: Partial<GenerationProgressEvent>,
    runListener?: (e: GenerationProgressEvent) => void,
  ): void {
    session.status = phase;
    session.updatedAt = Date.now();
    const total = Math.max(1, session.units.length);
    const completedCount = session.completedUnitIds.length;
    const queuedUnitIds = session.units
      .map((u) => u.id)
      .filter(
        (id) =>
          !session.completedUnitIds.includes(id) &&
          !session.failedUnits[id] &&
          id !== session.currentUnitId,
      );

    let progressPercent = 5;
    if (phase === "ANALYZING") progressPercent = 8;
    else if (phase === "PLANNING" || phase === "PLAN_VALIDATION")
      progressPercent = 15;
    else if (phase === "COMPLETED") progressPercent = 100;
    else if (phase === "FINAL_VALIDATION" || phase === "FINALIZATION")
      progressPercent = 94;
    else if (session.units.length > 0) {
      progressPercent = Math.min(
        90,
        18 + Math.round((completedCount / total) * 72),
      );
    }

    const event: GenerationProgressEvent = {
      sessionId: session.sessionId,
      phase,
      statusMessage,
      workload: session.workload.classification,
      strategy: session.strategy,
      currentUnitId: session.currentUnitId ?? undefined,
      currentUnitTitle: session.units.find(
        (u) => u.id === session.currentUnitId,
      )?.title,
      completedUnitIds: [...session.completedUnitIds],
      queuedUnitIds,
      failedUnitIds: Object.keys(session.failedUnits),
      totalUnits: session.units.length,
      progressPercent,
      timestamp: Date.now(),
      ...extra,
    };

    runListener?.(event);
    for (const listener of this.progressListeners) {
      listener(event);
    }
  }

  async run(
    request: TeachingRequest,
    options: OrchestratorRunOptions = {},
  ): Promise<OrchestratorResult> {
    const sessionId =
      options.sessionId ||
      request.generationId ||
      `pgen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    const abortController = new AbortController();
    this.activeAbortController = abortController;
    const onExternalAbort = () => abortController.abort();
    options.signal?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      const tAnalyzeStart = Date.now();
      const workload = analyzeGenerationRequest(
        request.prompt,
        this.config.thresholds,
      );
      const analyzeDur = Math.max(1, Date.now() - tAnalyzeStart);
      globalPerformanceRecorder.record("intent_classification", analyzeDur);
      const watchdog = new GenerationWatchdog(
        sessionId,
        workload.classification,
      );
      watchdog.recordStage({
        stage: "analyzing",
        durationMs: analyzeDur,
        approximateContextChars: request.prompt.length,
        isExactTokens: false,
      });

      const session: GenerationSessionState = {
        schemaVersion: 2,
        sessionId,
        originalPrompt: request.prompt,
        workload,
        strategy: workload.strategy,
        blueprint: null,
        units: [],
        dependencyGraph: null,
        completedUnitIds: [],
        failedUnits: {},
        currentUnitId: null,
        retryCounts: {},
        stagedLesson: createEmptyStagedLesson(request.prompt.slice(0, 72)),
        status: "REQUEST_RECEIVED",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        metrics: watchdog.getMetrics(),
      };
      this.activeSession = session;

      this.emitProgress(
        session,
        "ANALYZING",
        "Analyzing request complexity...",
        undefined,
        options.onProgress,
      );

      const ctx = this.getContext();

      // Fast single-request path for SMALL prompts (no unnecessary blueprint overhead)
      if (workload.strategy === "FAST_SINGLE") {
        return await executeFastSinglePath(
          ctx,
          session,
          request,
          watchdog,
          abortController.signal,
          options.onProgress,
        );
      }

      // Stage: Blueprint Planning
      this.emitProgress(
        session,
        "PLANNING",
        "Planning visual lesson structure...",
        undefined,
        options.onProgress,
      );

      const blueprint = await generateAndValidateBlueprint(
        ctx,
        session,
        request,
        watchdog,
        abortController.signal,
        options.onProgress,
      );
      session.blueprint = blueprint;
      session.stagedLesson.title = blueprint.title;
      session.stagedLesson.concept = blueprint.title;

      // Stage: Dependency-Aware Unit Planning
      const { units, dependencyGraph } = planGenerationUnits(
        blueprint,
        workload,
        workload.strategy,
      );
      session.units = units;
      session.dependencyGraph = dependencyGraph;
      this.persistSessionIfEnabled(session);

      return await executeUnitQueue(
        ctx,
        session,
        request,
        watchdog,
        abortController.signal,
        options,
      );
    } finally {
      options.signal?.removeEventListener("abort", onExternalAbort);
      if (this.activeAbortController === abortController) {
        this.activeAbortController = null;
      }
    }
  }

  /**
   * Resumes a previously persisted/interrupted GenerationSessionState without
   * re-executing completed units or duplicating commits.
   */
  async resume(
    savedSession: GenerationSessionState,
    requestContext?: Partial<TeachingRequest>,
    options: OrchestratorRunOptions = {},
  ): Promise<OrchestratorResult> {
    const abortController = new AbortController();
    this.activeAbortController = abortController;
    const onExternalAbort = () => abortController.abort();
    options.signal?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      const session: GenerationSessionState = {
        ...savedSession,
        failedUnits: { ...savedSession.failedUnits },
        retryCounts: { ...savedSession.retryCounts },
        completedUnitIds: [...savedSession.completedUnitIds],
        units: savedSession.units.map((u) => ({ ...u })),
        stagedLesson: {
          ...savedSession.stagedLesson,
          completedUnitIds: [...savedSession.stagedLesson.completedUnitIds],
          unitArtifacts: { ...savedSession.stagedLesson.unitArtifacts },
        },
      };
      this.activeSession = session;

      const watchdog = new GenerationWatchdog(
        session.sessionId,
        session.workload.classification,
      );

      this.emitProgress(
        session,
        "UNIT_QUEUED",
        `Resuming generation (${session.completedUnitIds.length}/${session.units.length} sections completed)...`,
        undefined,
        options.onProgress,
      );

      const baseRequest: TeachingRequest = {
        prompt: session.originalPrompt,
        requestId: requestContext?.requestId || session.sessionId,
        generationId: session.sessionId,
        context: requestContext?.context,
      };

      return await executeUnitQueue(
        this.getContext(),
        session,
        baseRequest,
        watchdog,
        abortController.signal,
        options,
      );
    } finally {
      options.signal?.removeEventListener("abort", onExternalAbort);
      if (this.activeAbortController === abortController) {
        this.activeAbortController = null;
      }
    }
  }

  /**
   * Retries a specific failed unit on a paused/failed session.
   */
  async retryFailedUnit(
    savedSession: GenerationSessionState,
    unitId: string,
    options: OrchestratorRunOptions = {},
  ): Promise<OrchestratorResult> {
    delete savedSession.failedUnits[unitId];
    savedSession.retryCounts[unitId] = 0;
    return this.resume(savedSession, undefined, options);
  }
}

export function createProgressiveGenerationOrchestrator(
  executor: ProgressiveProviderExecutor,
  config?: ProgressiveEngineConfig,
): ProgressiveGenerationOrchestrator {
  return new ProgressiveGenerationOrchestrator(executor, config);
}
