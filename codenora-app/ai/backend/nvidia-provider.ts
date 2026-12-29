/**
 * NVIDIA GLM-5.3 AI Teaching Provider
 *
 * Implements the AIProvider & TeachingProvider interfaces using NVIDIA's
 * OpenAI-compatible NIM API (https://integrate.api.nvidia.com/v1).
 *
 * Primary Model: z-ai/glm-5-3 (wire model: z-ai/glm-5.3)
 * Beast Mode Configuration:
 * - 1M token context window (1,048,576 tokens)
 * - 32,768 output token budget (NVIDIA_DEFAULT_MAX_TOKENS)
 * - reasoning_effort: "max"
 * - temperature: 0
 * - streaming enabled (stream=true)
 * - dual accumulators: reasoning_content vs content
 * - authoritative single-attempt execution (no synthetic fallbacks)
 */


import {
  validateTeachingResponse,
  normalizeTeachingResponse,
  repairOrReorderActions,
} from "./dsl-validator";
import {
  attemptDeterministicDslRepair,
  classifyValidationFailure,
} from "./dsl-recovery";
import {
  ProviderAuthenticationError,
  ProviderSchemaError,
  NvidiaEmptyCompletionError,
  NvidiaInvalidCompletionError,
  NvidiaIncompleteStreamError,
  NvidiaOutputTruncatedError,
  NvidiaStreamError,
} from "./provider-errors";
import { TeachingIntentMismatchError } from "./teaching-intent-gate";
import { normalizeUserIntent } from "../intelligence/user-intent-normalizer";
import {
  GLM_SYSTEM_PROMPT,
  NEMOTRON_COMPACT_SYSTEM_PROMPT,
  formatTeachingUserPrompt,
  formatCorrectionPrompt,
} from "./prompts";
import { enrichCodingResponse } from "./coding-solver";
import {
  safeParseJson,
  stripReasoningTags,
  deterministicJsonRepair,
  extractBalancedJson,
  closeTruncatedJson,
  extractJsonFromText,
  isolateMessageContent,
} from "./response-extractor";
import {
  NVIDIA_DEFAULT_BASE_URL,
  NVIDIA_DEFAULT_MODEL,
  NVIDIA_DEFAULT_WIRE_MODEL,
  NVIDIA_FALLBACK_MODEL,
  GLM_CONTEXT_WINDOW,
  NVIDIA_CONTEXT_WINDOW,
  NVIDIA_DEFAULT_MAX_TOKENS,
  NVIDIA_DEFAULT_REASONING_EFFORT,
  NVIDIA_DEFAULT_TEMPERATURE,
  NVIDIA_REQUEST_TIMEOUT_MS,
  NVIDIA_STREAM_IDLE_TIMEOUT_MS,
  NVIDIA_REPAIR_TIMEOUT_MS,
  resolveMaxOutputTokensForModel,
  normalizeWireModel,
  resolveNvidiaMaxTokens,
} from "./nvidia/config";
import { executeNvidiaCompletionCall } from "./nvidia/completion-client";

import type { AIProvider } from "./ai-provider";
import type { TeachingProvider } from "./teaching-provider";
import type { TeachingRequest, TeachingResponse } from "../teaching-contract";
import type { NvidiaProviderOptions } from "./nvidia/config";

export {
  safeParseJson,
  stripReasoningTags,
  deterministicJsonRepair,
  extractBalancedJson,
  closeTruncatedJson,
  extractJsonFromText,
  isolateMessageContent,
  NvidiaEmptyCompletionError,
  NvidiaInvalidCompletionError,
  NvidiaIncompleteStreamError,
  NvidiaOutputTruncatedError,
  NvidiaStreamError,
  NVIDIA_DEFAULT_BASE_URL,
  NVIDIA_DEFAULT_MODEL,
  NVIDIA_DEFAULT_WIRE_MODEL,
  NVIDIA_FALLBACK_MODEL,
  GLM_CONTEXT_WINDOW,
  NVIDIA_CONTEXT_WINDOW,
  NVIDIA_DEFAULT_MAX_TOKENS,
  NVIDIA_DEFAULT_REASONING_EFFORT,
  NVIDIA_DEFAULT_TEMPERATURE,
  NVIDIA_REQUEST_TIMEOUT_MS,
  NVIDIA_STREAM_IDLE_TIMEOUT_MS,
  NVIDIA_REPAIR_TIMEOUT_MS,
  resolveMaxOutputTokensForModel,
  normalizeWireModel,
  resolveNvidiaMaxTokens,
};

export type { NvidiaProviderOptions };

export class NvidiaGLMProvider implements AIProvider, TeachingProvider {
  readonly id = "nvidia";
  readonly name = "NVIDIA GLM-5.3";

  private apiKey: string | null;
  private model: string;
  private baseUrl: string;
  private maxTokens: number;
  private initialTimeoutMs: number;
  private streamIdleTimeoutMs: number;
  private repairTimeoutMs: number;
  private systemPrompt: string;
  private reasoningEffort: string;
  private reasoningBudget: number;
  private stream: boolean;
  private sendReasoningBudget: boolean;
  private fetchFn: typeof fetch;

  constructor(options?: NvidiaProviderOptions) {
    this.apiKey =
      options?.apiKey ??
      (typeof process !== "undefined"
        ? process.env?.NVIDIA_API_KEY ?? null
        : null);
    const rawModel =
      options?.model ??
      (typeof process !== "undefined" && process.env?.NVIDIA_MODEL
        ? process.env.NVIDIA_MODEL
        : NVIDIA_DEFAULT_MODEL);
    this.model =
      rawModel && !rawModel.includes("super-120b")
        ? rawModel
        : NVIDIA_DEFAULT_MODEL;
    this.baseUrl =
      options?.baseUrl ??
      (typeof process !== "undefined" && process.env?.NVIDIA_BASE_URL
        ? process.env.NVIDIA_BASE_URL
        : NVIDIA_DEFAULT_BASE_URL);
    const requestedMaxTokens = options?.maxTokens ?? resolveNvidiaMaxTokens();
    this.maxTokens = resolveMaxOutputTokensForModel(this.model, requestedMaxTokens);
    this.initialTimeoutMs =
      options?.timeoutMs ??
      (typeof process !== "undefined" && process.env?.NVIDIA_REQUEST_TIMEOUT_MS
        ? parseInt(process.env.NVIDIA_REQUEST_TIMEOUT_MS, 10)
        : NVIDIA_REQUEST_TIMEOUT_MS);
    this.streamIdleTimeoutMs =
      options?.streamIdleTimeoutMs ??
      (typeof process !== "undefined" &&
      process.env?.NVIDIA_STREAM_IDLE_TIMEOUT_MS
        ? parseInt(process.env.NVIDIA_STREAM_IDLE_TIMEOUT_MS, 10)
        : NVIDIA_STREAM_IDLE_TIMEOUT_MS);
    this.repairTimeoutMs = options?.repairTimeoutMs ?? NVIDIA_REPAIR_TIMEOUT_MS;
    this.systemPrompt = options?.systemPrompt ?? GLM_SYSTEM_PROMPT;
    this.reasoningEffort =
      options?.reasoningEffort ??
      (typeof process !== "undefined" && process.env?.NVIDIA_REASONING_EFFORT
        ? process.env.NVIDIA_REASONING_EFFORT
        : NVIDIA_DEFAULT_REASONING_EFFORT);
    this.reasoningBudget =
      options?.reasoningBudget ??
      (typeof process !== "undefined" && process.env?.NVIDIA_REASONING_BUDGET
        ? parseInt(process.env.NVIDIA_REASONING_BUDGET, 10)
        : 32768);
    this.stream = options?.stream ?? true;
    this.sendReasoningBudget =
      options?.sendReasoningBudget ??
      (typeof process !== "undefined" &&
        process.env?.NVIDIA_SEND_REASONING_BUDGET === "true");
    this.fetchFn = options?.fetchFn ?? fetch;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  getModel(): string {
    return this.model;
  }

  getMaxTokens(): number {
    return this.maxTokens;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  getSystemPrompt(): string {
    return this.systemPrompt;
  }

  getReasoningEffort(): string {
    return this.reasoningEffort;
  }

  getReasoningBudget(): number {
    return this.reasoningBudget;
  }

  getStream(): boolean {
    return this.stream;
  }

  async generateTeachingLesson(
    request: TeachingRequest,
  ): Promise<TeachingResponse> {
    return this.generateTeachingResponse(request);
  }

  async generateTeachingResponse(
    request: TeachingRequest,
  ): Promise<TeachingResponse> {
    const T0 = Date.now();
    const reqId = request.requestId || "unknown";
    const genId = request.generationId || reqId;

    console.info(`[COGNORA AI] request started`);
    console.info(
      `[COGNORA][AI][REQUEST] requestId=${reqId} provider=${this.id} model=${this.model} reasoningEffort=${this.reasoningEffort} stream=${this.stream}`,
    );

    if (!this.isConfigured()) {
      throw new ProviderAuthenticationError(
        "NVIDIA API key is not configured. Set NVIDIA_API_KEY in the server environment.",
        this.name,
      );
    }

    const formattedPrompt = formatTeachingUserPrompt(request);

    const messages: Array<{
      role: "system" | "user" | "assistant";
      content: string;
    }> = [{ role: "system", content: this.systemPrompt }];

    // Full-context: uncap conversation history to send full context without artificial truncation
    if (
      request.context?.conversationHistory &&
      Array.isArray(request.context.conversationHistory)
    ) {
      for (const msg of request.context.conversationHistory) {
        if (msg.role === "user" || msg.role === "assistant") {
          messages.push({
            role: msg.role,
            content: msg.content,
          });
        }
      }
    }

    messages.push({ role: "user", content: formattedPrompt });

    // Payload Character & Token Estimation
    const systemPromptCharacters = this.systemPrompt.length;
    const userPromptCharacters = formattedPrompt.length;
    const messageCount = messages.length;
    const inputCharacters = messages.reduce(
      (acc, m) => acc + (m.content?.length || 0),
      0,
    );
    const estimatedInputTokens = Math.round(inputCharacters / 4);

    console.info(`[COGNORA][AI][CONFIG]\nprovider=nvidia\nmodel=${this.model}`);
    console.info(`[COGNORA AI] request started`);
    console.info(
      `[COGNORA][AI][REQUEST] requestId=${reqId} provider=${this.id} model=${this.model} reasoningEffort=${this.reasoningEffort} stream=${this.stream}`,
    );
    console.info(
      `[COGNORA][AI][GLM][START] requestId=${reqId} model=${this.model} maxTokens=${this.maxTokens} stream=${this.stream}`,
    );
    console.info(
      `[COGNORA][AI][GLM][REQUEST_CONFIG] requestId=${reqId} model=${normalizeWireModel(
        this.model,
      )} baseUrl=${this.baseUrl} stream=${this.stream} reasoningEffort=${
        this.reasoningEffort
      } maxCompletionTokens=${this.maxTokens} temperature=${NVIDIA_DEFAULT_TEMPERATURE} timeoutMs=${
        this.initialTimeoutMs
      } inputCharacters=${inputCharacters} estimatedInputTokens=${estimatedInputTokens} systemPromptCharacters=${systemPromptCharacters} userPromptCharacters=${userPromptCharacters} messageCount=${messageCount}`,
    );
    console.info(
      `[COGNORA][AI][GLM][TIMEOUT_CONFIG] timeoutMs=${this.initialTimeoutMs} streamIdleTimeoutMs=${this.streamIdleTimeoutMs}`,
    );

    // 1. Initial Attempt
    const tBeforeFetch = Date.now();
    const rawContent = await this.executeCompletionCall(
      messages,
      this.initialTimeoutMs,
      reqId,
      estimatedInputTokens,
    );
    const providerResponseMs = Date.now() - tBeforeFetch;

    // 2. Structured JSON Parsing
    console.info(
      `[COGNORA][LESSON][PARSE][START] generationId=${genId} requestId=${reqId} contentLength=${rawContent.length}`,
    );
    const tBeforeParse = Date.now();
    const parsedData = extractJsonFromText(rawContent);
    const parsingMs = Date.now() - tBeforeParse;

    console.info(
      `[COGNORA][AI][GLM][PARSE] requestId=${reqId} answerChars=${rawContent.length} structuredPayloadValid=${Boolean(parsedData)}`,
    );

    if (!parsedData) {
      console.error(
        `[COGNORA][LESSON][PARSE][ERROR] generationId=${genId} requestId=${reqId} stage=JSON reason=model_output_not_json`,
      );
      throw new NvidiaInvalidCompletionError(
        `${this.name} completion could not be parsed as structured JSON.`,
        [
          "Invalid JSON format: model output could not be parsed as structured JSON",
        ],
        this.name,
      );
    }

    console.info(
      `[COGNORA][LESSON][PARSE][SUCCESS] generationId=${genId} requestId=${reqId} durationMs=${parsingMs}`,
    );
    console.info(
      `[COGNORA][AI][NVIDIA][EXTRACTED] requestId=${reqId} isObject=${Boolean(
        parsedData && typeof parsedData === "object",
      )} keys=${Object.keys((parsedData as object) || {}).join(",")}`,
    );

    // NOTE: explanation_steps are NOT clamped. The number of meaningful
    // transformations is dynamic and determined by pedagogical necessity.
    // Complex algorithms (Dijkstra, AVL, Merge Sort) legitimately require
    // many transformations. The only safety limit is MAX_EXPLANATION_STEPS
    // in dsl-validator.ts which is set to a generous 50.

    // 3. Deterministic Normalization
    const tBeforeNorm = Date.now();
    const normalizedData = normalizeTeachingResponse(parsedData) as Record<
      string,
      unknown
    >;
    const normalizationMs = Date.now() - tBeforeNorm;

    // 4. Schema Validation
    console.info(
      `[COGNORA][LESSON][VALIDATION][START] generationId=${genId} requestId=${reqId}`,
    );
    const tBeforeVal = Date.now();
    const normalizedIntent = normalizeUserIntent(request.prompt);
    const validation = validateTeachingResponse(normalizedData, {
      expectedIntent: normalizedIntent,
    });
    const validationMs = Date.now() - tBeforeVal;

    // 5. If valid DSL - return immediately (guarantees exactly 1 request)
    if (validation.valid && validation.data) {
      const totalMs = Date.now() - T0;
      const vData = validation.data as unknown as Record<string, unknown>;
      const vLesson = vData.visualLesson as Record<string, unknown> | undefined;
      const transformationCount = Array.isArray(vLesson?.transformations)
        ? (vLesson.transformations as unknown[]).length
        : validation.data.steps?.length ?? 0;
      const teachingMoments = Array.isArray(validation.data.explanation_steps)
        ? validation.data.explanation_steps.length
        : transformationCount;
      const entityCount = Array.isArray(vLesson?.initialScene)
        ? (vLesson.initialScene as unknown[]).length
        : validation.data.visual_actions?.length ?? 0;

      console.info(
        `[COGNORA][LESSON][VALIDATION][SUCCESS] generationId=${genId} requestId=${reqId} lessonId=${
          vLesson?.id || "unknown"
        } transformations=${transformationCount} entities=${entityCount} durationMs=${validationMs}`,
      );
      console.info(
        `[COGNORA][AI][GLM][SUCCESS] requestId=${reqId} transformations=${transformationCount} teachingMoments=${teachingMoments}`,
      );
      console.info(
        `[COGNORA][AI][NVIDIA][SUCCESS] requestId=${reqId} transformations=${transformationCount} durationMs=${totalMs}`,
      );
      console.info(
        `[COGNORA][PERF] requestId=${reqId} provider=nvidia providerMs=${providerResponseMs}ms parseMs=${parsingMs}ms normMs=${normalizationMs}ms valMs=${validationMs}ms totalMs=${totalMs}ms`,
      );

      return this.finalizeResponse(validation.data, request);
    }

    // 5.5 Deterministic local DSL repair (zero extra HTTP calls) for recoverable alias/structural defects
    const localRepair = attemptDeterministicDslRepair(
      normalizedData,
      validation.errors,
      { expectedIntent: normalizedIntent },
    );
    if (localRepair.repaired && localRepair.data) {
      console.info(
        `[COGNORA][LESSON][RECOVERY][LOCAL] generationId=${genId} requestId=${reqId} repaired=true`,
      );
      return this.finalizeResponse(localRepair.data, request);
    }

    // 6. Schema Failure: Fail fast without second request when called directly (ProviderRouter handles bounded retry)
    const effectiveErrors =
      localRepair.errors.length > 0 ? localRepair.errors : validation.errors;
    const firstErr = effectiveErrors[0] || "schema_validation_failed";
    const intentErr = effectiveErrors.find((e) =>
      e.includes("failed intent integrity check"),
    );
    if (intentErr) {
      console.error(
        `[COGNORA][LESSON][INTENT_MISMATCH] generationId=${genId} requestId=${reqId} reason="${intentErr}"`,
      );
      throw new TeachingIntentMismatchError({
        expected: { intent: normalizedIntent },
        received: { response: normalizedData },
        reason: intentErr,
      });
    }
    const tfIndexMatch = firstErr.match(/(?:transformations|steps)\[(\d+)\]/);
    const tfIndexStr = tfIndexMatch
      ? ` transformationIndex=${tfIndexMatch[1]}`
      : "";
    const entIdMatch = firstErr.match(
      /(?:entity|id|node)[\s"':]+([a-zA-Z0-9_-]+)/i,
    );
    const entIdStr = entIdMatch ? ` entityId=${entIdMatch[1]}` : "";
    const relIdMatch = firstErr.match(
      /(?:relationship|rel|edge)[\s"':]+([a-zA-Z0-9_-]+)/i,
    );
    const relIdStr = relIdMatch ? ` relationshipId=${relIdMatch[1]}` : "";

    console.error(
      `[COGNORA][LESSON][VALIDATION][ERROR] generationId=${genId} requestId=${reqId} failureStage=LESSON_SCHEMA reason=schema_validation_failed field="${firstErr}"${tfIndexStr}${entIdStr}${relIdStr} expected="valid_visual_dsl" received="invalid_dsl" errors="${effectiveErrors.join(
        "; ",
      )}"`,
    );
    throw new ProviderSchemaError(
      `${this.name} generated invalid Visual DSL: ${effectiveErrors.join(
        "; ",
      )}`,
      effectiveErrors,
      this.name,
    );
  }

  /**
   * Bounded single-turn correction recovery invoked by ProviderRouter when initial output
   * had recoverable JSON or Visual DSL schema errors.
   */
  public async recoverSchemaWithCorrection(
    request: TeachingRequest,
    previousErrors: readonly string[],
  ): Promise<TeachingResponse> {
    const classification = classifyValidationFailure(previousErrors);
    if (!classification.providerRetryable) {
      throw new ProviderSchemaError(
        `${this.name} error is unrecoverable: ${classification.summary}`,
        previousErrors,
        this.name,
      );
    }

    const reqId = request.requestId || `COGNORA-REC-${Date.now()}`;
    const formattedPrompt = formatTeachingUserPrompt(request);
    const correctionPrompt = formatCorrectionPrompt(
      request.prompt,
      previousErrors,
    );
    const messages = [
      { role: "system", content: this.systemPrompt },
      { role: "user", content: formattedPrompt },
      { role: "user", content: correctionPrompt },
    ];

    const rawContent = await this.executeCompletionCall(
      messages,
      this.initialTimeoutMs,
      reqId,
      Math.round((this.systemPrompt.length + formattedPrompt.length + correctionPrompt.length) / 4),
    );
    const parsedData = extractJsonFromText(rawContent);
    if (!parsedData) {
      throw new NvidiaInvalidCompletionError(
        `${this.name} correction output could not be parsed as structured JSON.`,
        ["Invalid JSON format after bounded correction retry"],
        this.name,
      );
    }

    const normalizedData = normalizeTeachingResponse(parsedData);
    const normalizedIntent = normalizeUserIntent(request.prompt);
    const validation = validateTeachingResponse(normalizedData, {
      expectedIntent: normalizedIntent,
    });
    if (validation.valid && validation.data) {
      return this.finalizeResponse(validation.data, request);
    }

    const repaired = attemptDeterministicDslRepair(
      normalizedData,
      validation.errors,
      { expectedIntent: normalizedIntent },
    );
    if (repaired.repaired && repaired.data) {
      return this.finalizeResponse(repaired.data, request);
    }

    throw new ProviderSchemaError(
      `${this.name} correction failed Visual DSL validation: ${repaired.errors.join("; ")}`,
      repaired.errors,
      this.name,
    );
  }

  /**
   * Executes a single chat completion HTTP call to NVIDIA NIM with strict timeout.
   */
  private async executeCompletionCall(
    messages: Array<{ role: string; content: string }>,
    timeoutMs: number,
    requestId: string = "unknown",
    estimatedInputTokens: number = 0,
    overrideWireModel?: string,
  ): Promise<string> {
    return executeNvidiaCompletionCall(
      {
        apiKey: this.apiKey,
        model: this.model,
        baseUrl: this.baseUrl,
        maxTokens: this.maxTokens,
        initialTimeoutMs: this.initialTimeoutMs,
        streamIdleTimeoutMs: this.streamIdleTimeoutMs,
        reasoningEffort: this.reasoningEffort,
        reasoningBudget: this.reasoningBudget,
        stream: this.stream,
        sendReasoningBudget: this.sendReasoningBudget,
        fetchFn: this.fetchFn,
        providerName: this.name,
      },
      messages,
      timeoutMs,
      requestId,
      estimatedInputTokens,
      overrideWireModel,
    );
  }

  private finalizeResponse(
    validatedData: TeachingResponse,
    request: TeachingRequest,
  ): TeachingResponse {
    let finalized = { ...validatedData };
    const intent = request.context?.intent as string | undefined;
    const existingIds = (request.context?.existingAIElements as string[]) ?? [];

    if (intent === "coding_problem") {
      finalized = enrichCodingResponse(finalized);
    }

    if (
      finalized.visual_actions &&
      Array.isArray(finalized.visual_actions) &&
      finalized.visual_actions.length > 0
    ) {
      const sorted = repairOrReorderActions(
        finalized.visual_actions,
        existingIds,
      );
      finalized = {
        ...finalized,
        visual_actions: sorted,
      };
    }

    return finalized;
  }
}

export const NvidiaNemotronProvider = NvidiaGLMProvider;
export type NvidiaNemotronProvider = NvidiaGLMProvider;
