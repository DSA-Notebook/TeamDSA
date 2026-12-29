/**
 * Transformation Validator & Semantic Fingerprinting Engine
 *
 * Enforces lesson correctness, progression monotonicity, and structural validity:
 * 1. Computes deterministic semantic fingerprints (independent of canvas coordinates/IDs).
 * 2. Computes semantic diffs across adjacent states (entities, relationships, states, values).
 * 3. Enforces that previousState != nextState for every transformation.
 * 4. Ensures finalState != initialState (unless pedagogical cycle is explicitly justified).
 * 5. Dynamic tree validation: minimum depth >= 2, respects requested height.
 * 6. AVL rotation validation: verifies pivot becomes root, child pointers reconnect, node IDs preserved.
 * 7. BFS traversal validation: verifies queue, visited set, current node, and traversal sequence evolve monotonically.
 * 8. Universal/arbitrary concept validation: verifies relationship integrity and non-empty diffs.
 * 9. Safe auto-repair: prunes redundant identical transformations.
 */

export type {
  SemanticDiff,
  TransformationValidationResult,
  ValidationOptions,
} from "./transformation-validator/types";
export {
  computeSemanticDiff,
  computeSemanticFingerprint,
} from "./transformation-validator/diff";
export {
  calculateTreeDepth,
  validateAVLRotation,
  validateBFSTraversal,
  validateTreeComplexity,
} from "./transformation-validator/algorithm-checks";
export { validateTransformationTimeline } from "./transformation-validator/timeline-validator";
