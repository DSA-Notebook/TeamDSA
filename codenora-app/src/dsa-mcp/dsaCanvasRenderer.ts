/**
 * DSA Notebook — Deterministic Excalidraw DSA Renderer & Two-Way Sync
 *
 * Facade re-exporting layout, rendering, reconciliation, and manual edit
 * detection helpers from `./renderer/*`.
 */

export {
  ARRAY_START_X,
  ARRAY_START_Y,
  ARRAY_VERTICAL_SPACING,
  stripStructureTitleSuffix,
  variableLayoutKey,
  type DsaLayoutOverrides,
} from "./renderer/primitives";
export { computeStructureOrigins } from "./renderer/layoutAndPointers";
export { renderDsaStateToElements } from "./renderer/renderState";
export {
  detectManualCanvasEdits,
  reconcileDsaCanvas,
  type ManualCanvasDetectionResult,
} from "./renderer/reconcileAndSync";
