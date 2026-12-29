import { TeachingServiceError } from "../../ai/teaching-contract";

export interface ClassifiedTeachingError {
  errCode: string | null;
  friendlyError: string;
  taxonomyCategory: string;
}

export function classifyTeachingError(
  err: unknown,
  requestId: string,
  duration: number,
): ClassifiedTeachingError {
  const rawMsg = err instanceof Error ? err.message : String(err);

  let errCode: string | null = null;
  if (err instanceof TeachingServiceError) {
    errCode = err.code || null;
  }

  console.error(
    `[COGNORA][UI][ERROR] requestId=${requestId} code=${errCode} duration=${duration}ms error="${rawMsg}"`,
  );
  console.error(
    `[COGNORA][TEACH][ERROR] requestId=${requestId} code=${errCode} duration=${duration}ms error="${rawMsg}"`,
  );

  const isAuth =
    errCode === "AUTHENTICATION_ERROR" ||
    errCode === "AUTH_FAILED" ||
    rawMsg.includes("authentication") ||
    rawMsg.includes("API key") ||
    rawMsg.includes("401") ||
    rawMsg.includes("403");

  const isRateLimit =
    errCode === "RATE_LIMIT" ||
    rawMsg.includes("rate limit") ||
    rawMsg.includes("429");

  const isStructuredOutput =
    errCode === "STRUCTURED_OUTPUT_ERROR" ||
    errCode === "SCHEMA_ERROR" ||
    errCode === "PARSE_ERROR" ||
    errCode === "CONTRACT_ERROR" ||
    errCode === "INVALID_RESPONSE" ||
    rawMsg.includes("Visual DSL") ||
    rawMsg.includes("schema") ||
    rawMsg.includes("Invalid JSON") ||
    rawMsg.includes("parse");

  const isOptimization =
    errCode === "OPTIMIZATION_ERROR" ||
    rawMsg.includes("optimization") ||
    rawMsg.includes("optimizer") ||
    rawMsg.includes("milestone");

  const isSemanticValidation =
    errCode === "SEMANTIC_VALIDATION_ERROR" ||
    rawMsg.includes("invariant") ||
    rawMsg.includes("violates invariant") ||
    rawMsg.includes("Lesson validation failed") ||
    rawMsg.includes("Final scene state is identical") ||
    rawMsg.includes("semantic entities");

  const isTransformation =
    errCode === "TRANSFORMATION_ERROR" ||
    rawMsg.includes("transformation") ||
    rawMsg.includes("operation");

  const isLayout = errCode === "LAYOUT_ERROR" || rawMsg.includes("layout");

  const isVisualProjection =
    errCode === "VISUAL_PROJECTION_ERROR" || rawMsg.includes("projection");

  const isRender =
    errCode === "RENDER_ERROR" ||
    rawMsg.includes("Render invariant failed") ||
    rawMsg.includes("Scene contains 0 rendered elements");

  const isTimeout =
    errCode === "TIMEOUT" ||
    rawMsg.includes("timed out") ||
    rawMsg.includes("timeout") ||
    rawMsg.includes("408");

  const isNetwork =
    errCode === "NETWORK_ERROR" ||
    rawMsg.includes("network") ||
    rawMsg.includes("fetch failed") ||
    rawMsg.includes("ECONNREFUSED");

  const isProviderUnavailable =
    errCode === "PROVIDER_UNAVAILABLE" ||
    errCode === "SERVICE_UNAVAILABLE" ||
    rawMsg.includes("503") ||
    rawMsg.includes("504") ||
    rawMsg.includes("overloaded") ||
    rawMsg.includes("service unavailable");

  const isCreditCapacity =
    errCode === "PROVIDER_CAPACITY" ||
    errCode === "CREDIT_CAPACITY_EXCEEDED" ||
    rawMsg.includes("requires more credits") ||
    rawMsg.includes("can only afford") ||
    rawMsg.includes("quota exceeded");

  const isIntentMismatch =
    errCode === "TEACHING_INTENT_MISMATCH" ||
    rawMsg.includes("intent integrity check") ||
    rawMsg.includes("Teaching plan integrity check failed") ||
    rawMsg.includes("failed intent integrity check");

  const isAlgorithmValidation =
    errCode === "ALGORITHM_VALIDATION_ERROR" ||
    rawMsg.includes("Algorithm invariant validation failed") ||
    rawMsg.includes("invariant validation failed");

  // Part 15 Error Taxonomy Classification
  let taxonomyCategory: string;
  if (isIntentMismatch) {
    taxonomyCategory = "TEACHING_INTENT_MISMATCH";
  } else if (isAlgorithmValidation) {
    taxonomyCategory = "ALGORITHM_VALIDATION_ERROR";
  } else if (
    errCode === "NVIDIA_EMPTY_COMPLETION" ||
    rawMsg.includes("empty completion")
  ) {
    taxonomyCategory = "AI_EMPTY_RESPONSE";
  } else if (
    errCode === "NVIDIA_INCOMPLETE_STREAM" ||
    errCode === "NVIDIA_OUTPUT_TRUNCATED" ||
    rawMsg.includes("stream terminated") ||
    rawMsg.includes("truncated")
  ) {
    taxonomyCategory = "AI_INCOMPLETE_RESPONSE";
  } else if (
    errCode === "NVIDIA_INVALID_COMPLETION" ||
    errCode === "AI_PARSE_ERROR" ||
    rawMsg.includes("could not be parsed as structured JSON") ||
    rawMsg.includes("Invalid JSON")
  ) {
    taxonomyCategory = "AI_PARSE_ERROR";
  } else if (
    errCode === "SCHEMA_ERROR" ||
    errCode === "AI_SCHEMA_ERROR" ||
    errCode === "LESSON_SCHEMA_ERROR" ||
    rawMsg.includes("Visual DSL") ||
    rawMsg.includes("schema")
  ) {
    taxonomyCategory = "LESSON_SCHEMA_ERROR";
  } else if (
    rawMsg.includes("missing entity") ||
    rawMsg.includes("references missing") ||
    rawMsg.includes("dangling entity")
  ) {
    taxonomyCategory = "ENTITY_REFERENCE_ERROR";
  } else if (
    rawMsg.includes("relationship") ||
    rawMsg.includes("references missing entity")
  ) {
    taxonomyCategory = "RELATIONSHIP_ERROR";
  } else if (
    errCode === "TRANSFORMATION_ERROR" ||
    rawMsg.includes("transformation") ||
    rawMsg.includes("operations")
  ) {
    taxonomyCategory = "TRANSFORMATION_ERROR";
  } else if (
    errCode === "SEMANTIC_VALIDATION_ERROR" ||
    rawMsg.includes("invariant") ||
    rawMsg.includes("zero semantic entities")
  ) {
    taxonomyCategory = "LESSON_SEMANTIC_ERROR";
  } else if (
    errCode === "NORMALIZATION_ERROR" ||
    rawMsg.includes("normalization")
  ) {
    taxonomyCategory = "NORMALIZATION_ERROR";
  } else if (
    errCode === "RENDER_ERROR" ||
    rawMsg.includes("render") ||
    rawMsg.includes("Render invariant")
  ) {
    taxonomyCategory = "RENDER_PRECONDITION_ERROR";
  } else if (
    isAuth ||
    isRateLimit ||
    isTimeout ||
    isNetwork ||
    isProviderUnavailable ||
    isCreditCapacity
  ) {
    taxonomyCategory = "AI_REQUEST_ERROR";
  } else {
    taxonomyCategory = "UNKNOWN_ERROR";
  }

  console.error(
    `[COGNORA][ERROR_TAXONOMY] category=${taxonomyCategory} code=${errCode} requestId=${requestId} error="${rawMsg}"`,
  );

  let friendlyError: string;
  if (isIntentMismatch) {
    errCode = "TEACHING_INTENT_MISMATCH";
    friendlyError = `Teaching plan did not match your requested concept or operation: ${rawMsg}`;
  } else if (isAlgorithmValidation) {
    errCode = "ALGORITHM_VALIDATION_ERROR";
    friendlyError = `Algorithm invariant verification failed: ${rawMsg}`;
  } else if (isAuth) {
    errCode = "AUTHENTICATION_ERROR";
    friendlyError =
      "AI provider authentication failed. Check API key configuration.";
  } else if (isRateLimit) {
    errCode = "RATE_LIMIT";
    friendlyError =
      "Rate limit reached. Please wait a moment and try again.";
  } else if (isTimeout) {
    errCode = "TIMEOUT";
    friendlyError = "AI generation timed out. Please try again.";
  } else if (isNetwork) {
    errCode = "NETWORK_ERROR";
    friendlyError =
      "Network connection failed. Please check your internet connection.";
  } else if (isStructuredOutput) {
    errCode = "STRUCTURED_OUTPUT_ERROR";
    friendlyError = "Visual lesson formatting error. Please try again.";
  } else if (isOptimization) {
    errCode = "OPTIMIZATION_ERROR";
    friendlyError = "Visual lesson optimization error. Please try again.";
  } else if (isSemanticValidation) {
    errCode = "SEMANTIC_VALIDATION_ERROR";
    friendlyError = "Visual lesson validation error. Please try again.";
  } else if (isTransformation) {
    errCode = "TRANSFORMATION_ERROR";
    friendlyError = "Transformation sequence error. Please try again.";
  } else if (isLayout) {
    errCode = "LAYOUT_ERROR";
    friendlyError = "Visual lesson layout error. Please try again.";
  } else if (isVisualProjection) {
    errCode = "VISUAL_PROJECTION_ERROR";
    friendlyError = "Visual lesson projection error. Please try again.";
  } else if (isRender) {
    errCode = "RENDER_ERROR";
    friendlyError = "Canvas render error. Please try again.";
  } else if (isProviderUnavailable) {
    errCode = "PROVIDER_UNAVAILABLE";
    friendlyError =
      "NVIDIA AI provider is temporarily unavailable. Please try again in a moment.";
  } else if (isCreditCapacity) {
    errCode = "PROVIDER_CAPACITY";
    friendlyError =
      "AI provider credit limit or quota reached. Please check your account.";
  } else {
    errCode = errCode || "UNKNOWN_PROVIDER_ERROR";
    friendlyError =
      rawMsg && rawMsg.length < 120
        ? rawMsg
        : "Your visual lesson could not be generated. Please try again.";
  }

  return { errCode, friendlyError, taxonomyCategory };
}
