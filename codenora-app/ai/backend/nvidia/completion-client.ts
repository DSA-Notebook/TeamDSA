/**
 * NVIDIA GLM-5.3 Provider — HTTP & SSE Completion Client
 */

import {
  ProviderError,
  ProviderTimeoutError,
  ProviderAuthenticationError,
  ProviderRateLimitError,
  ProviderNetworkError,
  ProviderCreditCapacityError,
  NvidiaEmptyCompletionError,
  NvidiaInvalidCompletionError,
  NvidiaIncompleteStreamError,
  NvidiaOutputTruncatedError,
  NvidiaStreamError,
} from "../provider-errors";
import { isolateMessageContent } from "../response-extractor";
import {
  NVIDIA_FALLBACK_MODEL,
  NVIDIA_DEFAULT_TEMPERATURE,
  normalizeWireModel,
} from "./config";

export interface NvidiaCompletionConfig {
  apiKey: string | null;
  model: string;
  baseUrl: string;
  maxTokens: number;
  initialTimeoutMs: number;
  streamIdleTimeoutMs: number;
  reasoningEffort: string;
  reasoningBudget: number;
  stream: boolean;
  sendReasoningBudget: boolean;
  fetchFn: typeof fetch;
  providerName: string;
}

/**
 * Executes a single chat completion HTTP call to NVIDIA NIM with strict timeout.
 */
export async function executeNvidiaCompletionCall(
  config: NvidiaCompletionConfig,
  messages: Array<{ role: string; content: string }>,
  timeoutMs: number,
  requestId: string = "unknown",
  estimatedInputTokens: number = 0,
  overrideWireModel?: string,
): Promise<string> {
  const tStart = Date.now();
  let tFirstByte: number | null = null;
  let tFirstToken: number | null = null;
  let tFirstContentToken: number | null = null;
  const wireModel = overrideWireModel || normalizeWireModel(config.model);

  console.info(
    `[COGNORA][AI][NVIDIA][CONFIG] provider=nvidia model=${config.model} maxTokens=${config.maxTokens} reasoningEffort=${config.reasoningEffort} reasoningBudget=${config.reasoningBudget} stream=${config.stream}`,
  );
  console.info(
    `[COGNORA][AI][NVIDIA][START] requestId=${requestId} model=${config.model} maxTokens=${config.maxTokens} stream=${config.stream}`,
  );
  console.info(`Provider: NVIDIA`);
  console.info(`Model: ${config.model}`);
  console.info(`Generation ID: ${requestId}`);
  console.info(`Request started`);

  const endpoint = `${config.baseUrl.replace(/\/+$/, "")}/chat/completions`;

  const bodyObj: Record<string, unknown> = {
    model: wireModel,
    messages,
    temperature: NVIDIA_DEFAULT_TEMPERATURE,
    max_tokens: config.maxTokens,
    stream: config.stream,
    reasoning_effort: config.reasoningEffort,
  };

  if (wireModel.includes("nemotron")) {
    bodyObj.chat_template_kwargs = { enable_thinking: true };
  }

  // NOTE: On NVIDIA NIM with vLLM V2 runner, passing reasoning_budget triggers:
  // "ValueError: thinking_token_budget is not yet supported by the V2 model runner."
  // and returns HTTP 400 or SSE 500 error. Only attach if explicitly enabled.
  if (
    config.sendReasoningBudget ||
    (typeof process !== "undefined" &&
      process.env?.NVIDIA_SEND_REASONING_BUDGET === "true")
  ) {
    bodyObj.reasoning_budget = config.reasoningBudget;
  }

  const controller = new AbortController();
  let isTimeoutAborted = false;
  let abortReason = "";

  let connectionTimeoutId: ReturnType<typeof setTimeout> | null = setTimeout(
    () => {
      isTimeoutAborted = true;
      abortReason = `Request timed out after ${timeoutMs}ms waiting for connection`;
      controller.abort();
    },
    timeoutMs,
  );

  let idleTimeoutId: ReturnType<typeof setTimeout> | null = null;
  const resetIdleTimeout = () => {
    if (idleTimeoutId) clearTimeout(idleTimeoutId);
    idleTimeoutId = setTimeout(() => {
      isTimeoutAborted = true;
      abortReason = `Stream idle timeout after ${config.streamIdleTimeoutMs}ms with no chunks received`;
      controller.abort();
    }, config.streamIdleTimeoutMs);
  };

  let rawResponse: Response;
  try {
    rawResponse = await config.fetchFn(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(bodyObj),
      signal: controller.signal,
    });
    tFirstByte = Date.now() - tStart;
    if (connectionTimeoutId) {
      clearTimeout(connectionTimeoutId);
      connectionTimeoutId = null;
    }
  } catch (err: unknown) {
    if (connectionTimeoutId) {
      clearTimeout(connectionTimeoutId);
      connectionTimeoutId = null;
    }
    if (idleTimeoutId) {
      clearTimeout(idleTimeoutId);
      idleTimeoutId = null;
    }
    if (
      err instanceof TypeError &&
      err.message.includes("Expected signal") &&
      err.message.includes("AbortSignal")
    ) {
      // Fallback for jsdom test runner where jsdom AbortSignal doesn't match Node undici fetch
      rawResponse = await config.fetchFn(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify(bodyObj),
      });
      tFirstByte = Date.now() - tStart;
    } else if (
      (err instanceof Error && err.name === "AbortError") ||
      isTimeoutAborted
    ) {
      const errorMsg = abortReason || `Request timed out after ${timeoutMs}ms`;
      console.error(
        `[COGNORA][AI][NVIDIA][ERROR] requestId=${requestId} error="${errorMsg}"`,
      );
      throw new ProviderTimeoutError(timeoutMs, config.providerName);
    } else {
      const errMessage = err instanceof Error ? err.message : "Network error";
      console.error(
        `[COGNORA][AI][NVIDIA][ERROR] requestId=${requestId} error="Network error: ${errMessage}"`,
      );
      throw new ProviderNetworkError(
        `Failed to connect to NVIDIA NIM: ${errMessage}`,
        config.providerName,
      );
    }
  }

  const durationMs = Date.now() - tStart;
  console.info(
    `[COGNORA][AI][NVIDIA][CONNECTED] requestId=${requestId} status=${rawResponse.status} durationMs=${durationMs} ttfbMs=${tFirstByte}`,
  );

  if (!rawResponse.ok) {
    if (idleTimeoutId) clearTimeout(idleTimeoutId);

    // Automatic fallback if requested model is 410 Gone (EOL) or 404 Not Found
    if (
      (rawResponse.status === 410 || rawResponse.status === 404) &&
      wireModel !== NVIDIA_FALLBACK_MODEL
    ) {
      console.warn(
        `[SMART_ZERO][AI][NVIDIA] Model "${wireModel}" returned HTTP ${rawResponse.status}. Automatically retrying with active production model: "${NVIDIA_FALLBACK_MODEL}"`,
      );
      return executeNvidiaCompletionCall(config, 
        messages,
        timeoutMs,
        requestId,
        estimatedInputTokens,
        NVIDIA_FALLBACK_MODEL,
      );
    }

    let errorMessage = `NVIDIA API returned HTTP ${rawResponse.status}`;
    try {
      const errorJson = (await rawResponse.json()) as {
        error?: { message?: string; code?: unknown };
      };
      if (errorJson?.error?.message) {
        errorMessage = `NVIDIA error: ${errorJson.error.message}`;
      }
    } catch {
      // Fallback to HTTP status
    }

    const sanitized = errorMessage.replace(
      /Bearer\s+[A-Za-z0-9._-]+/gi,
      "Bearer [REDACTED]",
    );

    console.error(
      `[COGNORA][AI][NVIDIA][ERROR] requestId=${requestId} error="${sanitized}"`,
    );

    if (rawResponse.status === 401 || rawResponse.status === 403) {
      throw new ProviderAuthenticationError(sanitized, config.providerName);
    }

    if (rawResponse.status === 408 || rawResponse.status === 504) {
      throw new ProviderTimeoutError(config.initialTimeoutMs, config.providerName);
    }

    const lowerMsg = sanitized.toLowerCase();
    const isCreditCapacity =
      rawResponse.status === 402 ||
      lowerMsg.includes("requires more credits") ||
      lowerMsg.includes("fewer max_tokens") ||
      lowerMsg.includes("can only afford") ||
      lowerMsg.includes("quota exceeded");

    if (isCreditCapacity) {
      const requestedMatch = sanitized.match(/requested up to (\d+) tokens/i);
      const availableMatch = sanitized.match(/can only afford (\d+)/i);
      const requestedTokens = requestedMatch
        ? parseInt(requestedMatch[1], 10)
        : config.maxTokens;
      const availableTokens = availableMatch
        ? parseInt(availableMatch[1], 10)
        : undefined;

      throw new ProviderCreditCapacityError(
        sanitized,
        {
          requestedTokens,
          availableTokens,
          limitSource: "nvidia_credits",
        },
        config.providerName,
      );
    }

    if (rawResponse.status === 429) {
      throw new ProviderRateLimitError(sanitized, config.providerName);
    }

    throw new ProviderError(sanitized, {
      code:
        rawResponse.status >= 500 ? "SERVICE_UNAVAILABLE" : "UNKNOWN_ERROR",
      statusCode: rawResponse.status,
      retryable: rawResponse.status >= 500,
      providerId: config.providerName,
    });
  }

  let content: string | null = null;
  let finishReason: string | null = null;
  let usage: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    reasoning_tokens?: number;
  } | null = null;
  let accumulatedReasoning = "";
  let accumulatedContent = "";
  let eventCount = 0;
  let receivedDone = false;
  let streamError: {
    message?: string;
    code?: unknown;
    type?: string;
  } | null = null;

  const contentType = rawResponse.headers?.get?.("content-type") || "";
  const isSse =
    (contentType.includes("text/event-stream") ||
      contentType.includes("event-stream")) &&
    rawResponse.body &&
    (typeof (rawResponse.body as any).getReader === "function" ||
      typeof (rawResponse.body as any).read === "function");

  const firstChunks: Array<{
    chunkIndex: number;
    hasReasoningContent: boolean;
    hasContent: boolean;
    finishReason: string | null;
  }> = [];
  const recentChunks: Array<{
    chunkIndex: number;
    hasReasoningContent: boolean;
    hasContent: boolean;
    finishReason: string | null;
  }> = [];

  if (isSse) {
    resetIdleTimeout();
    // Streamed SSE parsing from NVIDIA NIM
    const reader =
      typeof (rawResponse.body as any).getReader === "function"
        ? (rawResponse.body as any).getReader()
        : (rawResponse.body as any);
    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        resetIdleTimeout();
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (
            !trimmed ||
            trimmed.startsWith(":") ||
            !trimmed.startsWith("data:")
          ) {
            continue;
          }
          const dataStr = trimmed.slice(5).trim();
          if (dataStr === "[DONE]") {
            receivedDone = true;
            break;
          }

          eventCount++;
          if (!tFirstToken) {
            tFirstToken = Date.now();
          }

          try {
            const chunk = JSON.parse(dataStr);

            // 1. Check for stream-level error payload (e.g. vLLM internal 500)
            if (chunk.error) {
              streamError = chunk.error;
              break;
            }

            if (chunk.usage) {
              usage = chunk.usage;
            }

            const choice = chunk.choices?.[0];
            if (choice?.finish_reason) {
              finishReason = choice.finish_reason;
            }

            const delta = choice?.delta;
            // 2. Accumulate internal reasoning separately (NOT treated as DSL)
            const reasoningChunk =
              delta?.reasoning_content || delta?.reasoning;
            if (reasoningChunk) {
              accumulatedReasoning += reasoningChunk;
            }

            // 3. Accumulate learner-facing Visual DSL content
            if (delta?.content) {
              if (!tFirstContentToken) {
                tFirstContentToken = Date.now();
              }
              accumulatedContent += delta.content;
            }

            // Log chunk inspection
            const chunkDebug = {
              chunkIndex: eventCount,
              hasReasoningContent: Boolean(reasoningChunk),
              hasContent: Boolean(delta?.content),
              finishReason: choice?.finish_reason || null,
            };
            if (firstChunks.length < 3) {
              firstChunks.push(chunkDebug);
              console.info(
                `[COGNORA][AI][GLM][STREAM_DEBUG] chunkIndex=${chunkDebug.chunkIndex} hasReasoningContent=${chunkDebug.hasReasoningContent} hasContent=${chunkDebug.hasContent} finishReason=${chunkDebug.finishReason}`,
              );
            }
            recentChunks.push(chunkDebug);
            if (recentChunks.length > 3) recentChunks.shift();
          } catch {
            // Ignore non-JSON or partial line parse errors within stream
          }
        }

        if (receivedDone || streamError) {
          break;
        }
      }
    } catch (streamReadErr) {
      if (idleTimeoutId) clearTimeout(idleTimeoutId);
      if (isTimeoutAborted) {
        throw new ProviderTimeoutError(config.streamIdleTimeoutMs, config.providerName);
      }
      const msg =
        streamReadErr instanceof Error
          ? streamReadErr.message
          : "Stream read aborted";
      console.error(
        `[COGNORA][AI][NVIDIA][ERROR] requestId=${requestId} stream read error: ${msg}`,
      );
      throw new NvidiaIncompleteStreamError(
        `NVIDIA NIM stream read error: ${msg}`,
        config.providerName,
      );
    } finally {
      if (idleTimeoutId) clearTimeout(idleTimeoutId);
    }

    for (const ch of recentChunks) {
      if (ch.chunkIndex > 3) {
        console.info(
          `[COGNORA][AI][GLM][STREAM_DEBUG] chunkIndex=${ch.chunkIndex} hasReasoningContent=${ch.hasReasoningContent} hasContent=${ch.hasContent} finishReason=${ch.finishReason}`,
        );
      }
    }

    console.info(
      `[COGNORA][AI][NVIDIA][STREAM] requestId=${requestId} eventCount=${eventCount} contentLen=${accumulatedContent.length} reasoningLen=${accumulatedReasoning.length} finishReason=${finishReason} receivedDone=${receivedDone}`,
    );

    if (streamError) {
      const errMsg =
        streamError.message || "NVIDIA NIM internal stream error";
      console.error(
        `[COGNORA][AI][NVIDIA][ERROR] requestId=${requestId} streamError="${errMsg}"`,
      );
      throw new NvidiaStreamError(
        `NVIDIA NIM returned stream error: ${errMsg}`,
        "NVIDIA_STREAM_ERROR",
        typeof streamError.code === "number" ? streamError.code : 502,
        config.providerName,
      );
    }

    if (finishReason === "length") {
      throw new NvidiaOutputTruncatedError(
        "NVIDIA NIM response was truncated because max_tokens ceiling was reached.",
        config.providerName,
      );
    }

    if (!receivedDone && !accumulatedContent.trim()) {
      throw new NvidiaIncompleteStreamError(
        "NVIDIA NIM stream terminated before completion without [DONE].",
        config.providerName,
      );
    }

    content = accumulatedContent.trim() || null;
  } else {
    // Standard JSON parsing (non-streaming and unit-test mock compatibility)
    let completionData: unknown;
    try {
      completionData = await rawResponse.json();
    } catch {
      throw new NvidiaInvalidCompletionError(
        "NVIDIA NIM returned invalid JSON payload.",
        ["Invalid JSON payload from provider"],
        config.providerName,
      );
    }

    const typedCompletion = completionData as {
      error?: { message?: string; code?: unknown };
      choices?: Array<{
        finish_reason?: string | null;
        message?: {
          content?: string | null;
          reasoning?: string | null;
          reasoning_content?: string | null;
        };
        delta?: {
          content?: string | null;
          reasoning_content?: string | null;
        };
      }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
        reasoning_tokens?: number;
      };
    };

    if (typedCompletion?.error) {
      throw new ProviderError(
        typedCompletion.error.message || "NVIDIA NIM error",
        {
          code: "UNKNOWN_PROVIDER_ERROR",
          statusCode: 502,
          retryable: false,
          providerId: config.providerName,
        },
      );
    }

    const choice = typedCompletion?.choices?.[0];
    if (choice?.finish_reason === "length") {
      throw new NvidiaOutputTruncatedError(
        "NVIDIA NIM response was truncated by output token limit.",
        config.providerName,
      );
    }

    const msg = choice?.message;
    if (msg?.reasoning_content || msg?.reasoning) {
      accumulatedReasoning = (
        msg.reasoning_content ||
        msg.reasoning ||
        ""
      ).trim();
    }

    // Isolate content: NEVER treat reasoning as content
    content = isolateMessageContent(msg);
    if (!content && choice?.delta?.content) {
      content = choice.delta.content;
    }
    if (typedCompletion?.usage) {
      usage = typedCompletion.usage;
    }
    if (choice?.finish_reason) {
      finishReason = choice.finish_reason;
    }
    if (!tFirstToken) {
      tFirstToken = Date.now();
    }
    if (!tFirstContentToken) {
      tFirstContentToken = Date.now();
    }
  }

  if (!content || content.trim().length === 0) {
    if (accumulatedReasoning && accumulatedReasoning.includes("{")) {
      console.warn(
        "[COGNORA][AI][NVIDIA] Content was empty, extracting from reasoning_content fallback",
      );
      content = accumulatedReasoning;
    } else {
      throw new NvidiaEmptyCompletionError(
        "NVIDIA NIM returned empty completion content.",
        config.providerName,
      );
    }
  }

  const durationAfter = Date.now() - tStart;
  const timeToFirstByteMs = tFirstByte ?? durationAfter;
  const timeToFirstTokenMs = tFirstToken
    ? tFirstToken - tStart
    : timeToFirstByteMs;
  const timeToFirstContentTokenMs = tFirstContentToken
    ? tFirstContentToken - tStart
    : timeToFirstTokenMs;

  const promptTokens = usage?.prompt_tokens ?? estimatedInputTokens;
  const reasoningTokens =
    usage?.reasoning_tokens ??
    (accumulatedReasoning ? Math.round(accumulatedReasoning.length / 4) : 0);
  const completionTokens =
    usage?.completion_tokens ?? Math.round(content.length / 4);
  const totalTokens =
    usage?.total_tokens ??
    promptTokens + completionTokens + reasoningTokens;

  const reasoningTokensPerSec =
    durationAfter > 0
      ? Number((reasoningTokens / (durationAfter / 1000)).toFixed(2))
      : 0;
  const contentTokensPerSec =
    durationAfter > 0
      ? Number((completionTokens / (durationAfter / 1000)).toFixed(2))
      : 0;

  console.info(
    `[COGNORA][AI][GLM][TTFT] requestId=${requestId} timeToFirstByteMs=${timeToFirstByteMs} timeToFirstTokenMs=${timeToFirstTokenMs} timeToFirstContentTokenMs=${timeToFirstContentTokenMs}`,
  );

  console.info(
    `[COGNORA][AI][GLM][USAGE] requestId=${requestId} promptTokens=${promptTokens} reasoningTokens=${reasoningTokens} completionTokens=${completionTokens} totalTokens=${totalTokens}`,
  );

  console.info(
    `[COGNORA][AI][GLM][PERF] requestId=${requestId} durationMs=${durationAfter} reasoningTokens=${reasoningTokens} contentTokens=${completionTokens} reasoningTokensPerSec=${reasoningTokensPerSec} contentTokensPerSec=${contentTokensPerSec}`,
  );

  console.info(
    `[COGNORA][AI][GLM][RESPONSE] requestId=${requestId} status=${rawResponse.status} durationMs=${durationAfter} timeToFirstTokenMs=${timeToFirstTokenMs} finishReason=${
      finishReason || "stop"
    } promptTokens=${promptTokens} reasoningTokens=${reasoningTokens} completionTokens=${completionTokens} totalTokens=${totalTokens}`,
  );

  const usageStr = usage
    ? ` usagePrompt=${usage.prompt_tokens ?? 0} usageCompletion=${
        usage.completion_tokens ?? 0
      } usageTotal=${usage.total_tokens ?? 0}`
    : "";
  console.info(
    `[COGNORA][AI][NVIDIA][RESPONSE] requestId=${requestId} model=${
      config.model
    } status=${rawResponse.status} finishReason=${
      finishReason || "stop"
    } contentLength=${content.length} reasoningContentLength=${
      accumulatedReasoning.length
    }${usageStr} durationMs=${durationAfter}`,
  );

  return content;
}
