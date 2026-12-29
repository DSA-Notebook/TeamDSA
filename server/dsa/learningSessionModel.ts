/**
 * DSA Notebook — Learning Session Engine
 *
 * Facade re-exporting learning session types, state diff helpers, and engine
 * from `./learning-session/*`.
 */

export * from "./learning-session/types";
export {
  computeDsaStateDiff,
  hasDsaSemanticDelta,
  mergeSnapshotPreservingAnnotations,
} from "./learning-session/stateDiff";
export { LearningSessionEngine } from "./learning-session/engine";
