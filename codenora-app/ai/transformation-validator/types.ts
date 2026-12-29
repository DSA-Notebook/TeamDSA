/**
 * Transformation Validator — Types
 */

import type { CompiledTimeline } from "../transformation-timeline";

export interface SemanticDiff {
  hasChanges: boolean;
  entityChanges: {
    added: string[];
    removed: string[];
    updated: string[];
  };
  relationshipChanges: {
    added: string[];
    removed: string[];
    updated: string[];
  };
  annotationChanges: {
    added: string[];
    removed: string[];
    updated: string[];
  };
  summary: string[];
}

export interface TransformationValidationResult {
  valid: boolean;
  repaired: boolean;
  errors: string[];
  warnings: string[];
  timeline: CompiledTimeline;
  fingerprints: string[];
  diffs: SemanticDiff[];
}

export interface ValidationOptions {
  prompt?: string;
  concept?: string;
  allowCycles?: boolean;
  minTreeDepth?: number;
}
