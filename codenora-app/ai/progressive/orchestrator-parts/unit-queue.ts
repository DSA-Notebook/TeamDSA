import {
  normalizeTeachingResponse,
  validateTeachingResponse,
} from "../../backend/dsl-validator";
import { attemptDeterministicDslRepair } from "../../backend/dsl-recovery";
import { buildUnitGenerationContext } from "../context-builder";
import {
  classifyGenerationFailure,
  computeBackoffMs,
  runWithTimeoutAndStallWatch,
} from "../recovery-and-watchdog";
import { globalPerformanceRecorder } from "../../latency-tracker";
import { resolveDependencyGraph, splitOversizedUnit } from "../unit-planner";
import {
  extractSemanticIdsFromActions,
  extractUnitSceneAndTransformations,
  rebuildMergedLessonFromArtifacts,
} from "./types-and-artifacts";

import type { GenerationWatchdog } from "../recovery-and-watchdog";
import type {
  TeachingRequest,
  TeachingResponse,
  VisualAction,
} from "../../teaching-contract";
import type {
  FailedUnitRecord,
  GenerationPhase,
  GenerationSessionState,
  StagedUnitArtifact,
} from "../types";
import type {
  OrchestratorContext,
  OrchestratorResult,
  OrchestratorRunOptions,
} from "./types-and-artifacts";

export async function executeUnitQueue(
  ctx: OrchestratorContext,
  session: GenerationSessionState,
  baseRequest: TeachingRequest,
  watchdog: GenerationWatchdog,
  signal: AbortSignal,
  options: OrchestratorRunOptions,
): Promise<OrchestratorResult> {
  const blueprint = session.blueprint!;
  let oversizedSplitCount = 0;

  let cursor = 0;
  while (cursor < session.units.length) {
    if (signal.aborted) {
      session.status = "CANCELLED";
      session.failureCategory = "CANCELLATION";
      session.metrics = watchdog.getMetrics();
      ctx.persistSessionIfEnabled(session);
      ctx.emitProgress(
        session,
        "CANCELLED",
        "Generation cancelled.",
        undefined,
        options.onProgress,
      );
      return { success: false, cancelled: true, session };
    }

    const unit = session.units[cursor];
    cursor++;

    // Skip already-completed units cleanly (resume / no duplicate commit invariant)
    if (session.completedUnitIds.includes(unit.id)) {
      continue;
    }

    // Verify all dependencies succeeded before executing this unit
    const failedDep = unit.dependencies.find((depId) =>
      Boolean(session.failedUnits[depId]),
    );
    if (failedDep) {
      const depErr: FailedUnitRecord = {
        unitId: unit.id,
        title: unit.title,
        category: "DEPENDENCY_FAILURE",
        message: `Skipped because prerequisite "${failedDep}" failed.`,
        diagnostic: `Unresolved dependency "${failedDep}" for unit "${unit.id}"`,
        retryCount: 0,
        recoverable: false,
        timestamp: Date.now(),
      };
      session.failedUnits[unit.id] = depErr;
      session.metrics = watchdog.getMetrics();
      ctx.persistSessionIfEnabled(session);
      ctx.emitProgress(
        session,
        "UNIT_FAILED",
        `Prerequisite "${failedDep}" failed for ${unit.title}.`,
        {
          failureCategory: "DEPENDENCY_FAILURE",
          recoverableError: depErr.message,
          diagnosticDetail: depErr.diagnostic,
        },
        options.onProgress,
      );
      continue;
    }

    session.currentUnitId = unit.id;
    let retryErrors: string[] = [];
    let strictMinimized = false;
    let unitCommitted = false;
    let shouldRequeueSplit = false;

    const maxAttempts =
      1 + Math.min(unit.maxRetries, ctx.retryPolicy.maxUnitRetries);

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (signal.aborted) break;

      if (attempt > 0) {
        watchdog.incrementRetries();
        session.retryCounts[unit.id] = attempt;
        ctx.emitProgress(
          session,
          "UNIT_RETRYING",
          `Recovering "${unit.title}" (attempt ${attempt + 1}/${maxAttempts})...`,
          { retryAttempt: attempt },
          options.onProgress,
        );
      } else {
        ctx.emitProgress(
          session,
          "UNIT_GENERATING",
          `Generating "${unit.title}"...`,
          undefined,
          options.onProgress,
        );
      }

      const tCtxStart = Date.now();
      const unitCtx = buildUnitGenerationContext({
        originalIntent: session.originalPrompt,
        blueprint,
        unit,
        stagedLesson: session.stagedLesson,
        retryErrors,
        manualOverrideHints: options.manualOverrideHints,
        strictMinimized,
      });
      watchdog.recordStage({
        stage: "context_build",
        unitId: unit.id,
        durationMs: Math.max(1, Date.now() - tCtxStart),
        approximateContextChars: unitCtx.approximateContextChars,
        isExactTokens: false,
      });

      const tUnitStart = Date.now();
      try {
        watchdog.incrementRequests();
        const unitResp = await runWithTimeoutAndStallWatch(
          (stepSignal) =>
            ctx.executor(
              {
                prompt: unitCtx.formattedPrompt,
                requestId: `${session.sessionId}-${unit.id}-a${attempt}`,
                generationId: session.sessionId,
                requestType: attempt > 0 ? "correction" : "unit",
                unitId: unit.id,
                timeoutMs: ctx.retryPolicy.unitTimeoutMs,
                context: {
                  theme: baseRequest.context?.theme || "light",
                  existingAIElements: unitCtx.availableSemanticIds,
                },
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
            onStall: (ms) => watchdog.markStallDetected("unit", unit.id, ms),
          },
        );

        ctx.emitProgress(
          session,
          "UNIT_VALIDATING",
          `Validating "${unit.title}"...`,
          undefined,
          options.onProgress,
        );

        const normalized = normalizeTeachingResponse(unitResp);
        let validated = validateTeachingResponse(normalized);
        let recoveryApplied = false;

        if (!validated.valid) {
          const repaired = attemptDeterministicDslRepair(
            normalized,
            validated.errors,
          );
          if (repaired.repaired && repaired.data) {
            const recheck = validateTeachingResponse(repaired.data);
            if (recheck.valid) {
              validated = recheck;
              recoveryApplied = true;
            }
          }
        }

        if (!validated.valid || !validated.data) {
          retryErrors = validated.errors;
          watchdog.recordStage({
            stage: "unit_validation_failed",
            unitId: unit.id,
            durationMs: Math.max(1, Date.now() - tUnitStart),
            approximateContextChars: unitCtx.approximateContextChars,
            isExactTokens: false,
            retryCount: attempt,
            failureCategory: "INVALID_DSL",
            validationPassed: false,
          });
          if (attempt < maxAttempts - 1) {
            continue;
          }
          throw new Error(
            `Invalid DSL for unit "${unit.title}": ${validated.errors.join("; ")}`,
          );
        }

        // Commit validated unit to StagedLessonState transactionally
        ctx.emitProgress(
          session,
          "UNIT_COMMITTING",
          `Committing "${unit.title}"...`,
          undefined,
          options.onProgress,
        );

        const { initialScene, transformations } =
          extractUnitSceneAndTransformations(validated.data, unit);
        const exportedSemanticIds = extractSemanticIdsFromActions([
          ...initialScene,
          ...transformations.flatMap(
            (t) => (t.operations || []) as VisualAction[],
          ),
        ]);

        const artifact: StagedUnitArtifact = {
          unitId: unit.id,
          topic: validated.data.topic || unit.title,
          message: validated.data.message,
          initialScene,
          transformations,
          exportedSemanticIds,
          committedAt: Date.now(),
        };

        if (!session.completedUnitIds.includes(unit.id)) {
          delete session.failedUnits[unit.id];
          session.stagedLesson.unitArtifacts[unit.id] = artifact;
          session.completedUnitIds.push(unit.id);
          session.stagedLesson.completedUnitIds.push(unit.id);
          rebuildMergedLessonFromArtifacts(session.stagedLesson, session.units);
        }

        const unitDur = Math.max(1, Date.now() - tUnitStart);
        globalPerformanceRecorder.record("unit_generation", unitDur);
        watchdog.recordStage({
          stage: "unit_commit",
          unitId: unit.id,
          durationMs: unitDur,
          approximateContextChars: unitCtx.approximateContextChars,
          approximateOutputChars: JSON.stringify(validated.data).length,
          isExactTokens: false,
          retryCount: attempt,
          validationPassed: true,
          recoveryApplied,
        });

        unitCommitted = true;
        session.metrics = watchdog.getMetrics();
        ctx.persistSessionIfEnabled(session);
        ctx.emitProgress(
          session,
          "UNIT_COMPLETED",
          `Completed "${unit.title}".`,
          undefined,
          options.onProgress,
        );
        break;
      } catch (err) {
        const classified = classifyGenerationFailure(err);
        watchdog.recordStage({
          stage: "unit_error",
          unitId: unit.id,
          durationMs: Math.max(1, Date.now() - tUnitStart),
          approximateContextChars: unitCtx.approximateContextChars,
          isExactTokens: false,
          retryCount: attempt,
          failureCategory: classified.category,
          validationPassed: false,
        });

        if (classified.category === "CANCELLATION") {
          session.status = "CANCELLED";
          session.failureCategory = "CANCELLATION";
          session.metrics = watchdog.getMetrics();
          ctx.persistSessionIfEnabled(session);
          ctx.emitProgress(
            session,
            "CANCELLED",
            "Generation cancelled.",
            undefined,
            options.onProgress,
          );
          return { success: false, cancelled: true, session };
        }

        if (
          classified.category === "OUTPUT_TOO_LARGE" &&
          oversizedSplitCount < ctx.retryPolicy.maxOversizedSplits
        ) {
          const subUnits = splitOversizedUnit(
            unit,
            ctx.retryPolicy.maxOversizedSplits,
          );
          if (subUnits) {
            oversizedSplitCount++;
            // Replace current unit with sub-units cleanly
            session.units.splice(cursor - 1, 1, ...subUnits);
            session.dependencyGraph = resolveDependencyGraph(session.units);
            cursor = cursor - 1;
            shouldRequeueSplit = true;
            ctx.persistSessionIfEnabled(session);
            ctx.emitProgress(
              session,
              "UNIT_RETRYING",
              `Splitting oversized section "${unit.title}" into smaller units...`,
              undefined,
              options.onProgress,
            );
            break;
          }
        }

        if (classified.category === "CONTEXT_TOO_LARGE" && !strictMinimized) {
          strictMinimized = true;
        }

        if (attempt < maxAttempts - 1 && classified.recoverable) {
          if (
            classified.category === "RATE_LIMIT" ||
            classified.category === "PROVIDER_UNAVAILABLE"
          ) {
            const delayMs = computeBackoffMs(attempt, ctx.retryPolicy);
            if (delayMs > 0) {
              await new Promise((r) => setTimeout(r, delayMs));
            }
          }
          continue;
        }

        // Exhausted retries for this unit
        session.failedUnits[unit.id] = {
          unitId: unit.id,
          title: unit.title,
          category: classified.category,
          message: classified.userMessage,
          diagnostic: classified.diagnostic,
          retryCount: attempt + 1,
          recoverable: classified.recoverable,
          timestamp: Date.now(),
        };
        session.failureCategory = classified.category;
        session.lastError = classified.userMessage;
        session.metrics = watchdog.getMetrics();
        ctx.persistSessionIfEnabled(session);
        ctx.emitProgress(
          session,
          "UNIT_FAILED",
          `Section "${unit.title}" failed: ${classified.userMessage}`,
          {
            failureCategory: classified.category,
            recoverableError: classified.userMessage,
            diagnosticDetail: classified.diagnostic,
          },
          options.onProgress,
        );
        break;
      }
    }

    if (shouldRequeueSplit) {
      continue;
    }

    if (!unitCommitted && session.failedUnits[unit.id]) {
      // Continue independent units when possible; dependent units will be marked skipped cleanly
      continue;
    }
  }

  session.currentUnitId = null;
  const failedList = Object.values(session.failedUnits);
  if (failedList.length > 0) {
    const primaryFail = failedList[0];
    session.metrics = watchdog.getMetrics();
    ctx.persistSessionIfEnabled(session);
    const terminalPhase: GenerationPhase = primaryFail.recoverable
      ? "RECOVERABLE_FAILURE"
      : "FATAL_FAILURE";
    ctx.emitProgress(
      session,
      terminalPhase,
      `${failedList.length} section(s) failed (${primaryFail.title}). Completed sections are saved and can be resumed.`,
      {
        failureCategory: primaryFail.category,
        recoverableError: primaryFail.message,
        diagnosticDetail: primaryFail.diagnostic,
      },
      options.onProgress,
    );
    return {
      success: false,
      session,
      error: {
        category: primaryFail.category,
        message: primaryFail.message,
        diagnostic: primaryFail.diagnostic,
      },
    };
  }

  // Final Consistency Validation & Finalization
  ctx.emitProgress(
    session,
    "FINAL_VALIDATION",
    "Running final consistency validation...",
    undefined,
    options.onProgress,
  );

  const summaryMessages = session.units
    .map((u) => session.stagedLesson.unitArtifacts[u.id]?.message)
    .filter((m): m is string => Boolean(m && m.trim()));

  const candidateResponse: TeachingResponse = {
    topic: blueprint.title,
    message:
      summaryMessages.join("\n\n") || `Visual lesson for ${blueprint.title}`,
    generationId: session.sessionId,
    visual_actions: session.stagedLesson.mergedInitialScene,
    visualLesson: {
      id: session.stagedLesson.lessonId,
      title: blueprint.title,
      concept: blueprint.title,
      initialScene: session.stagedLesson.mergedInitialScene,
      transformations: session.stagedLesson.mergedTransformations,
    },
  };

  const finalCheck = validateTeachingResponse(
    normalizeTeachingResponse(candidateResponse),
  );
  session.validationResults = {
    valid: finalCheck.valid,
    warnings: [],
    errors: finalCheck.errors,
  };

  if (!finalCheck.valid || !finalCheck.data) {
    session.failureCategory = "VALIDATION_FAILURE";
    session.lastError = "Final lesson consistency validation failed.";
    session.metrics = watchdog.getMetrics();
    ctx.persistSessionIfEnabled(session);
    ctx.emitProgress(
      session,
      "RECOVERABLE_FAILURE",
      session.lastError,
      {
        failureCategory: "VALIDATION_FAILURE",
        recoverableError: session.lastError,
        diagnosticDetail: finalCheck.errors.join("; "),
      },
      options.onProgress,
    );
    return {
      success: false,
      session,
      error: {
        category: "VALIDATION_FAILURE",
        message: session.lastError,
        diagnostic: finalCheck.errors.join("; "),
      },
    };
  }

  ctx.emitProgress(
    session,
    "FINALIZATION",
    "Finalizing lesson...",
    undefined,
    options.onProgress,
  );

  session.metrics = watchdog.getMetrics();
  ctx.emitProgress(
    session,
    "COMPLETED",
    "Visual lesson ready.",
    undefined,
    options.onProgress,
  );
  ctx.clearSessionIfEnabled();

  return {
    success: true,
    response: finalCheck.data,
    session,
  };
}
