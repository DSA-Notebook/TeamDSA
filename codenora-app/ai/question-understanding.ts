/**
 * Universal Question Understanding Layer
 *
 * Dynamically analyzes ANY valid educational question to formalize:
 * - Intent class (EXPLAIN, SOLVE, DERIVE, CONSTRUCT, SIMULATE, COMPARE, etc.)
 * - Concept / Subject domain
 * - Requested operation, inputs, targets, and constraints
 * - Desired pedagogical depth and ambiguity resolution
 *
 * Operates without hardcoded topic branching.
 */

export type {
  Ambiguity,
  ExplanationDepth,
  IntentClass,
  ParsedOperation,
  QuestionScope,
  QuestionUnderstandingResult,
  SemanticRole,
} from "./question-understanding/types";
export { understandQuestion } from "./question-understanding/understand";
export { extractOrderedOperations } from "./question-understanding/operations";
