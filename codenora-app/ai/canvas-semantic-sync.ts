/**
 * SMART ZERO — Two-Way Canvas & Authoritative Semantic State Synchronization
 *
 * Maintains a single coherent source of truth between:
 * - Live Excalidraw canvas elements (including manual drags, resizes, text edits,
 *   style edits, deletions, additions, connector edits, and undo/redo)
 * - Specialized VisualElementRegistry structured data (tables, charts, math, science, mind maps, timelines)
 * - CompiledTimeline SceneStates & ManualCanvasOverrides (preserved across playback)
 * - AuthoritativeSemanticModel & SmartZeroWorldModel
 */

export {
  createEmptyManualOverrides,
  getSemanticKey,
} from "./canvas-semantic-sync/types-and-helpers";
export type {
  ManualEntityOverride,
  ManualConnectorOverride,
  ManualCanvasOverrides,
} from "./canvas-semantic-sync/types-and-helpers";
export { syncCanvasChangesToSemanticModel } from "./canvas-semantic-sync/canvas-to-model-sync";
export {
  reconcileWithManualOverrides,
  applySpecializedElementEdit,
} from "./canvas-semantic-sync/override-reconciliation";
export {
  serializeLessonSession,
  ACTIVE_LESSON_SESSION_STORAGE_KEY,
  applyManualOverridesToTimelineAndModel,
  restoreLessonSession,
  persistActiveLessonSession,
  loadSavedLessonSession,
  clearSavedLessonSession,
} from "./canvas-semantic-sync/session-persistence";
export type { SerializedLessonSession } from "./canvas-semantic-sync/session-persistence";
