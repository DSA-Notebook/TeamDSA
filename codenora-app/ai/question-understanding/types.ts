/**
 * Universal Question Understanding Layer — Types
 *
 * Formalizes intent classes, scopes, depth, ambiguities, parsed operations,
 * and structured question understanding output types.
 */

import type { Confidence } from "../confidence-model";

export type IntentClass =
  | "EXPLAIN"
  | "HOW"
  | "WHY"
  | "WHAT"
  | "TRACE"
  | "COMPARE"
  | "DERIVE"
  | "SIMULATE"
  | "DEBUG"
  | "DESIGN"
  | "PROVE"
  | "VISUALIZE"
  | "PREDICT"
  | "COUNTERFACTUAL"
  | "PRACTICE"
  | "DEFINITION"
  | "MECHANISM"
  | "WHY_HOW"
  | "EXAMPLE"
  | "DEMONSTRATION"
  | "IMPLEMENTATION"
  | "PROCESS"
  | "LIFECYCLE"
  | "ARCHITECTURE"
  | "CAUSE_EFFECT"
  | "WHAT_IF"
  | "COUNTEREXAMPLE"
  | "CODE_EXPLANATION"
  | "PROBLEM_SOLVING"
  | "EXAM_PREPARATION"
  | "CONCEPTUAL_REVISION"
  | "SOLVE"
  | "CONSTRUCT"
  | "ANALYZE"
  | "TRANSFORM"
  | "OPTIMIZE"
  | string;

export type QuestionScope =
  | "unit"
  | "system"
  | "interaction"
  | "architecture"
  | "end-to-end";

export type ExplanationDepth =
  | "overview"
  | "standard"
  | "deep_dive"
  | "rigorous";

export interface Ambiguity {
  issue: string;
  alternatives: string[];
  impact: "low" | "medium" | "high";
  resolution?: string;
}

export type SemanticRole =
  | "entity"
  | "value"
  | "key"
  | "index"
  | "operand"
  | "parameter"
  | "operation"
  | "argument"
  | "target"
  | "source"
  | "destination"
  | "constraint"
  | "state"
  | "result";

export interface ParsedOperation {
  op:
    | "insert"
    | "delete"
    | "search"
    | "swap"
    | "update"
    | "partition"
    | "rotate"
    | "relax"
    | "visit"
    | "put"
    | "get"
    | "sort"
    | "shortest_path"
    | string;
  value?: unknown;
  key?: unknown;
  target?: unknown;
  index?: number;
  arguments?: Record<string, unknown>;
  inputs?: unknown[];
  preconditions?: string[];
  effects?: string[];
  semanticRole?: "operation";
  order: number;
  metadata?: Record<string, unknown>;
}

export interface QuestionUnderstandingResult {
  /** Primary intent classification */
  userIntent: IntentClass;
  /** Secondary or compound intents */
  secondaryIntents?: IntentClass[];
  /** Unified list of all recognized intents */
  intents: IntentClass[];
  /** Pedagogical scope */
  scope: QuestionScope;
  /** Core formalized goal */
  goal: string;
  /** Requested pedagogical output format */
  requestedOutput: string;
  /** Core subject or concept identified */
  subject: string;
  /** High-level conceptual domain */
  concept: string;
  /** Extracted key concepts */
  importantConcepts: string[];
  /** Explicit requirements directly stated */
  explicitRequirements: string[];
  /** Implicit requirements inferred from intent and domain constraints */
  implicitRequirements: string[];
  /** Assumed prerequisite knowledge */
  assumedKnowledge: string[];
  /** Specific mathematical, logical, or structural operation requested */
  requestedOperation?: string;
  /** Chronologically ordered operations parsed from the prompt */
  parsedOperations: ParsedOperation[];
  /** Parsed inputs (e.g. initial array, numbers, system parameters) */
  inputs: unknown[];
  /** Target value, state, or goal */
  target?: unknown;
  /** Explicit or inferred constraints */
  constraints: string[];
  /** Expected final result or format */
  expectedResult?: unknown;
  /** Desired depth of explanation */
  desiredExplanationDepth: ExplanationDepth;
  /** Detected ambiguities and their resolutions */
  ambiguity: Ambiguity[];
  /** Alias for ambiguity for pedagogical models */
  potentialAmbiguities: Ambiguity[];
  /** Explicit assumptions made */
  assumptions: string[];
  /** Additional pedagogical context */
  relevantContext?: string;
  /** Whether the concept requires interactive timeline simulation */
  requiresSimulation: boolean;
  /** Whether the concept requires discrete step-by-step state changes */
  requiresStepByStep: boolean;
  /** Original user prompt */
  rawQuestion: string;
  /** Baseline elements extracted from explicit containers or sequences (e.g. linked list chain, array) */
  baselineElements?: unknown[];
  /** Additional metadata including extracted baseline containers */
  metadata?: Record<string, unknown>;
  /** Epistemic confidence in this understanding */
  confidence: Confidence;
}
