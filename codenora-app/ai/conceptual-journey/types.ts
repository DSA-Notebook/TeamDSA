/**
 * Conceptual Journey Optimizer Types
 */

import type { VisualAction } from "../visual-dsl";
import type { Entity, Relationship } from "../semantic-world";

export type ConceptualRole =
  | "setup" // Initial baseline or environment setup
  | "perturbation" // Input, action, or trigger introducing change
  | "diagnosis" // Evaluation, condition check, imbalance/error detection
  | "decision" // Strategy or case classification (e.g. LL vs LR, branch choice)
  | "mechanism" // Core transformation, restructuring, transmission, calculation
  | "failure" // Conceptual failure state (e.g. transaction error, packet loss, constraint breach)
  | "recovery" // Restorative transition (e.g. rollback, retransmission, rebalance)
  | "verification" // Checking that invariant is being satisfied
  | "proof" // Final goal verified and invariants restored
  | "bookkeeping"; // Minor property update, redundant highlight, decomposed sub-step

export interface RawProposalStep {
  title?: string;
  explanation?: string;
  operations?: any[];
  visual_actions?: VisualAction[];
  calculations?: string;
  insight?: string;
  [key: string]: any;
}

export type GranularityLevel = "MICRO" | "NORMAL" | "MACRO";

export interface TransformationQualityMetrics {
  semanticSignificance: number;
  causalSignificance: number;
  visualObservability: number;
  invariantRelevance: number;
  comprehensionValue: number;
  overallScore: number;
}

export interface ConceptualMilestone {
  title: string;
  explanation: string;
  operations: any[];
  visual_actions: VisualAction[];
  calculations?: string;
  insight?: string;
  conceptualRole: ConceptualRole;
  affectedEntities: string[];
  primaryEntity?: string;
  causalSource?: string;
  causalTarget?: string;
  isProtocolMessage?: boolean;
  createdEntities: string[];
  absorbedStepsCount: number;
  learningValueScore?: number;
  preconditions?: string[];
  postconditions?: string[];
  decision?: any;
  stateType?: any;
  persistence?: any;
  causalRole?: any;
  invariants?: any[];
  failureContext?: any;
  recoveryContext?: any;
  counterfactual?: any;
  transitionId?: string;
  cause?: string;
  visualEvidenceRequired?: string;
  consequence?: string;
  nextDependency?: string;
  granularity?: GranularityLevel;
  qualityScore?: number;
  [key: string]: any;
}

export interface JourneyOptimizationContext {
  concept: string;
  intent?: string;
  targetGoal?: string;
  initialEntities?: Entity[];
  initialRelationships?: Relationship[];
  rawSteps: RawProposalStep[];
}

export interface AnalyzedStep {
  raw: RawProposalStep;
  index: number;
  title: string;
  explanation: string;
  role: ConceptualRole;
  affectedEntities: string[];
  primaryEntity?: string;
  createdEntities: string[];
  hasCompositeAction: boolean;
  isHighlightOnly: boolean;
  isPureBookkeeping: boolean;
  causalSource?: string;
  causalTarget?: string;
  isProtocolMessage?: boolean;
}
