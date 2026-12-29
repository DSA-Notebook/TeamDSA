/**
 * Visual Teaching DSL Validator
 *
 * Validates incoming requests and outgoing LLM responses against the
 * Visual Teaching DSL schema before they reach the frontend or canvas.
 */

export {
  MAX_VISUAL_ACTIONS,
  MAX_EXPLANATION_STEPS,
  MAX_LABEL_LENGTH,
} from "./dsl-validator/constants";

export type {
  ValidationResult,
  TeachingResponseValidationOptions,
} from "./dsl-validator/constants";

export {
  normalizeSemanticColor,
  normalizePlacement,
  normalizePointerPlacement,
  normalizeArrowDirection,
  normalizeSemanticSize,
  normalizeSemanticFill,
  normalizeSemanticStrokeStyle,
  normalizeArrayElementHighlight,
} from "./dsl-validator/token-normalizers";

export { normalizeVisualAction } from "./dsl-validator/action-normalizer";
export { normalizeTeachingResponse } from "./dsl-validator/response-normalizer";
export { validateVisualAction } from "./dsl-validator/action-validator";

export {
  validateSingleActionReferences,
  validateActionReferences,
  sortActionsByDependency,
  repairOrReorderActions,
  repairOrReorderActionsDetails,
} from "./dsl-validator/references";

export {
  validateTeachingRequest,
  validateTeachingResponse,
} from "./dsl-validator/response-validator";
