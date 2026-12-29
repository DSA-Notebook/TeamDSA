/**
 * Visual Teaching DSL Validator — Constants & Shared Types
 */

import type { NormalizedUserIntent } from "../../intelligence/user-intent-normalizer";
import type {
  SemanticColor,
  SemanticFill,
  SemanticStrokeStyle,
  SemanticSize,
  LayoutPlacement,
  LayoutAlignment,
  ArrowDirection,
  ArrayElementHighlight,
} from "../../visual-dsl";

export const VALID_ACTION_TYPES = new Set<string>([
  "create_box",
  "create_text",
  "create_circle",
  "create_arrow",
  "connect",
  "disconnect",
  "update",
  "create_array",
  "create_linked_list",
  "create_stack",
  "create_queue",
  "create_tree",
  "create_graph",
  "create_matrix",
  "create_explanation_block",
  "create_divider",
  "create_visual_element",
  "annotate_pointer",
  "highlight",
  "delete",
  "move",
  "resize",
]);

export const VALID_COLORS = new Set<SemanticColor>([
  "default",
  "primary",
  "secondary",
  "accent",
  "neutral",
  "success",
  "warning",
  "danger",
  "info",
]);

export const VALID_SIZES = new Set<SemanticSize>(["xs", "sm", "md", "lg", "xl"]);

export const VALID_PLACEMENTS = new Set<LayoutPlacement>([
  "right_of",
  "left_of",
  "below",
  "above",
  "inside",
  "center",
]);

export const VALID_POINTER_PLACEMENTS = new Set<string>([
  "above",
  "below",
  "left",
  "right",
]);

export const VALID_FILLS = new Set<SemanticFill>([
  "solid",
  "semi",
  "transparent",
  "hachure",
]);

export const VALID_STROKE_STYLES = new Set<SemanticStrokeStyle>([
  "solid",
  "dashed",
  "dotted",
]);

export const VALID_HIGHLIGHTS = new Set<ArrayElementHighlight>([
  "low",
  "mid",
  "high",
  "target",
  "found",
  "eliminated",
]);

export const VALID_ALIGNMENTS = new Set<LayoutAlignment>(["start", "center", "end"]);

export const VALID_DIRECTIONS = new Set<ArrowDirection>([
  "forward",
  "backward",
  "bidirectional",
  "none",
]);

export const MAX_VISUAL_ACTIONS = 150;
export const MAX_EXPLANATION_STEPS = 100;
export const MAX_LABEL_LENGTH = 300;

export interface ValidationResult<T> {
  valid: boolean;
  errors: string[];
  data?: T;
}

export interface TeachingResponseValidationOptions {
  existingIds?: string[];
  validateReferences?: boolean;
  expectedIntent?: NormalizedUserIntent;
}
