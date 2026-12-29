import {
  buildBlueprintPrompt,
  createFallbackBlueprintFromAnalysis,
  parseBlueprintText,
  validateAndRepairBlueprint,
} from "../blueprint";
import { buildDeterministicFallbackMasterBlueprint } from "../../architecture/server-planner";
import { validateMasterBlueprint } from "../../architecture/blueprint-validator";
import {
  classifyGenerationFailure,
  runWithTimeoutAndStallWatch,
} from "../recovery-and-watchdog";
import { globalPerformanceRecorder } from "../../latency-tracker";

import type { GenerationWatchdog } from "../recovery-and-watchdog";
import type { TeachingRequest } from "../../teaching-contract";
import type {
  GenerationPhase,
  GenerationProgressEvent,
  GenerationSessionState,
  LessonBlueprint,
} from "../types";
import type {
  OrchestratorContext,
  OrchestratorResult,
} from "./types-and-artifacts";

export async function executeFastSinglePath(
  ctx: OrchestratorContext,
  session: GenerationSessionState,
  request: TeachingRequest,
  watchdog: GenerationWatchdog,
  signal: AbortSignal,
  onProgress?: (e: GenerationProgressEvent) => void,
): Promise<OrchestratorResult> {
  const unitId = "unit-fast-single";
  session.units = [
    {
      id: unitId,
      sectionId: "main",
      title: request.prompt.slice(0, 52) || "Visual Lesson",
      unitType: "diagram",
      scope: request.prompt,
      requiredOutput: "Full visual lesson",
      dependencies: [],
      relevantVisualSchemas: session.workload.requestedVisualTypes,
      expectedElements: [],
      estimatedComplexity: "low",
      maxRetries: 1,
      validationRequirements: ["valid_dsl"],
      order: 0,
    },
  ];
  session.currentUnitId = unitId;
  ctx.emitProgress(
    session,
    "UNIT_GENERATING",
    "Building visual explanation...",
    undefined,
    onProgress,
  );

  const tStart = Date.now();
  try {
    watchdog.incrementRequests();
    const response = await runWithTimeoutAndStallWatch(
      (stepSignal) =>
        ctx.executor(
          {
            ...request,
            requestType: "full",
            unitId,
            timeoutMs: ctx.retryPolicy.unitTimeoutMs,
          },
          {
            signal: stepSignal,
            timeoutMs: ctx.retryPolicy.unitTimeoutMs,
          },
        ),
      {
        timeoutMs: ctx.retryPolicy.unitTimeoutMs,
        stallThresholdMs: ctx.retryPolicy.stallThresholdMs,
        externalSignal: signal,
        onStall: (ms) => watchdog.markStallDetected("fast_single", unitId, ms),
      },
    );

    watchdog.recordStage({
      stage: "fast_single",
      unitId,
      durationMs: Math.max(1, Date.now() - tStart),
      approximateContextChars: request.prompt.length,
      approximateOutputChars: JSON.stringify(response).length,
      isExactTokens: false,
      validationPassed: true,
    });

    session.completedUnitIds.push(unitId);
    session.currentUnitId = null;
    session.metrics = watchdog.getMetrics();
    ctx.emitProgress(
      session,
      "COMPLETED",
      "Lesson ready.",
      undefined,
      onProgress,
    );
    ctx.clearSessionIfEnabled();
    return { success: true, response, session };
  } catch (err) {
    const classified = classifyGenerationFailure(err);
    session.failureCategory = classified.category;
    session.lastError = classified.userMessage;
    session.metrics = watchdog.getMetrics();
    const phase: GenerationPhase =
      classified.category === "CANCELLATION"
        ? "CANCELLED"
        : classified.recoverable
          ? "RECOVERABLE_FAILURE"
          : "FATAL_FAILURE";
    ctx.emitProgress(
      session,
      phase,
      classified.userMessage,
      {
        failureCategory: classified.category,
        recoverableError: classified.userMessage,
        diagnosticDetail: classified.diagnostic,
      },
      onProgress,
    );
    return {
      success: false,
      cancelled: classified.category === "CANCELLATION",
      session,
      error: {
        category: classified.category,
        message: classified.userMessage,
        diagnostic: classified.diagnostic,
      },
    };
  }
}

export async function generateAndValidateBlueprint(
  ctx: OrchestratorContext,
  session: GenerationSessionState,
  request: TeachingRequest,
  watchdog: GenerationWatchdog,
  signal: AbortSignal,
  onProgress?: (e: GenerationProgressEvent) => void,
): Promise<LessonBlueprint> {
  const bpPrompt = buildBlueprintPrompt(request.prompt, session.workload);
  const tStart = Date.now();
  try {
    watchdog.incrementRequests();
    const bpResp = await runWithTimeoutAndStallWatch(
      (stepSignal) =>
        ctx.executor(
          {
            prompt: bpPrompt,
            requestId: `${session.sessionId}-bp`,
            generationId: session.sessionId,
            requestType: "blueprint",
            timeoutMs: ctx.retryPolicy.blueprintTimeoutMs,
          },
          {
            signal: stepSignal,
            timeoutMs: ctx.retryPolicy.blueprintTimeoutMs,
          },
        ),
      {
        timeoutMs: ctx.retryPolicy.blueprintTimeoutMs,
        stallThresholdMs: ctx.retryPolicy.stallThresholdMs,
        externalSignal: signal,
        onStall: (ms) => watchdog.markStallDetected("blueprint", undefined, ms),
      },
    );

    ctx.emitProgress(
      session,
      "PLAN_VALIDATION",
      "Validating lesson structure...",
      undefined,
      onProgress,
    );

    let validated = validateAndRepairBlueprint(
      (bpResp as any).blueprint || bpResp,
      request.prompt,
      session.workload,
    );

    // If provider returned JSON inside message string
    if (!validated.valid && typeof bpResp.message === "string") {
      validated = parseBlueprintText(
        bpResp.message,
        request.prompt,
        session.workload,
      );
    }

    const bpDur = Math.max(1, Date.now() - tStart);
    globalPerformanceRecorder.record("blueprint_planning", bpDur);
    if (validated.blueprint) {
      const rawMaster = (bpResp as any).masterBlueprint;
      if (rawMaster) {
        const masterCheck = validateMasterBlueprint(rawMaster, {
          expectedTopicPrompt: request.prompt,
          allowBoundedRepair: true,
        });
        if (masterCheck.blueprint) {
          (validated.blueprint as any).masterBlueprint = masterCheck.blueprint;
        }
      } else if (!(validated.blueprint as any).masterBlueprint) {
        const fallbackMaster =
          buildDeterministicFallbackMasterBlueprint(request);
        const masterCheck = validateMasterBlueprint(fallbackMaster, {
          expectedTopicPrompt: request.prompt,
          allowBoundedRepair: true,
        });
        if (masterCheck.blueprint) {
          (validated.blueprint as any).masterBlueprint = masterCheck.blueprint;
        }
      }
    }

    watchdog.recordStage({
      stage: "blueprint",
      durationMs: bpDur,
      approximateContextChars: bpPrompt.length,
      approximateOutputChars: JSON.stringify(validated.blueprint).length,
      isExactTokens: false,
      validationPassed: validated.valid,
      recoveryApplied: validated.repaired,
    });

    return validated.blueprint;
  } catch (err) {
    if (signal.aborted || (err instanceof Error && err.name === "AbortError")) {
      throw err;
    }
    const fallback = createFallbackBlueprintFromAnalysis(
      request.prompt,
      session.workload,
    );
    const fallbackMaster = buildDeterministicFallbackMasterBlueprint(request);
    const masterCheck = validateMasterBlueprint(fallbackMaster, {
      expectedTopicPrompt: request.prompt,
      allowBoundedRepair: true,
    });
    if (masterCheck.blueprint) {
      (fallback as any).masterBlueprint = masterCheck.blueprint;
    }
    watchdog.recordStage({
      stage: "blueprint_fallback",
      durationMs: Math.max(1, Date.now() - tStart),
      approximateContextChars: bpPrompt.length,
      isExactTokens: false,
      failureCategory: "INVALID_BLUEPRINT",
      recoveryApplied: true,
    });
    return fallback;
  }
}
