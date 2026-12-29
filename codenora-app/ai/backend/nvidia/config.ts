/**
 * NVIDIA GLM-5.3 Provider — Configuration, Constants & Helpers
 */

export const NVIDIA_DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1";
export const NVIDIA_DEFAULT_MODEL = "nvidia/nemotron-3-ultra-550b-a55b";
export const NVIDIA_DEFAULT_WIRE_MODEL = "nvidia/nemotron-3-ultra-550b-a55b";
export const NVIDIA_FALLBACK_MODEL = "nvidia/nemotron-3-ultra-550b-a55b";
export const GLM_CONTEXT_WINDOW = 1048576;
export const NVIDIA_CONTEXT_WINDOW = 1048576;
export const NVIDIA_DEFAULT_MAX_TOKENS = 64000;
export const NVIDIA_DEFAULT_REASONING_EFFORT = "high";
export const NVIDIA_DEFAULT_TEMPERATURE = 0;
export const NVIDIA_REQUEST_TIMEOUT_MS = 240000;
export const NVIDIA_STREAM_IDLE_TIMEOUT_MS = 90000;
export const NVIDIA_REPAIR_TIMEOUT_MS = 90000;

/**
 * Verifies the model's supported output token capacity instead of blindly
 * forcing 64,000 on models with smaller output ceilings.
 */
export function resolveMaxOutputTokensForModel(
  model: string,
  requestedMaxTokens: number,
): number {
  const lower = (model || "").toLowerCase();
  const supports64k =
    lower.includes("nemotron-3-ultra") ||
    lower.includes("nemotron") ||
    lower.includes("glm-5") ||
    lower.includes("deepseek") ||
    lower.includes("qwen") ||
    lower.includes("llama-3.1") ||
    lower.includes("llama-3.3") ||
    lower.includes("llama-4");

  const modelCap = supports64k ? 64000 : 16384;
  return Math.max(1024, Math.min(requestedMaxTokens, modelCap));
}

export function normalizeWireModel(model: string): string {
  const trimmed = (model || "").trim();
  if (
    !trimmed ||
    trimmed === "z-ai/glm-5-3" ||
    trimmed === "glm-5-3" ||
    trimmed === "glm-5.3" ||
    trimmed === "z-ai/glm-5.3" ||
    trimmed.includes("super-120b")
  ) {
    return NVIDIA_DEFAULT_WIRE_MODEL;
  }
  return trimmed;
}

export function resolveNvidiaMaxTokens(): number {
  if (typeof process !== "undefined") {
    const raw =
      process.env?.NVIDIA_MAX_TOKENS ||
      process.env?.COGNORA_MAX_OUTPUT_TOKENS ||
      process.env?.COGNORA_MAX_TOKENS ||
      process.env?.COGNORA_TEACH_MAX_TOKENS;
    if (raw) {
      const parsed = parseInt(raw, 10);
      if (!Number.isNaN(parsed) && parsed > 0) {
        return parsed;
      }
    }
  }
  return NVIDIA_DEFAULT_MAX_TOKENS;
}

export interface NvidiaProviderOptions {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  maxTokens?: number;
  timeoutMs?: number;
  streamIdleTimeoutMs?: number;
  repairTimeoutMs?: number;
  systemPrompt?: string;
  reasoningEffort?: string;
  reasoningBudget?: number;
  stream?: boolean;
  sendReasoningBudget?: boolean;
  fetchFn?: typeof fetch;
}
