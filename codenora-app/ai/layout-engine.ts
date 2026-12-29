/**
 * Pure layout computation module for DSA visualization.
 * Computes coordinates and bounds for various data structures without external dependencies.
 *
 * This facade preserves 100% backward-compatible exports while delegating implementation
 * to cohesive submodules under `./layout-engine/`.
 */

export type {
  EntityVisualBounds,
  LayoutPoint,
  LayoutBounds,
  TreeNodeInput,
  TreeLayoutResult,
  GraphNodeInput,
  GraphEdgeInput,
  GraphLayoutResult,
  GridLayoutResult,
  SceneLayoutNode,
  StepLayoutInput,
  StepLayoutResult,
  VerticalLessonLayoutResult,
  CanvasViewportConstraints,
  UsableCanvasRegion,
  TextMeasurement,
  CollisionBox,
  LayoutQualityReport,
} from "./layout-engine/types";

export {
  TREE_LAYOUT,
  GRAPH_LAYOUT,
  GRID_LAYOUT,
  STEP_LAYOUT,
} from "./layout-engine/constants";

export {
  invalidateEntityBoundsCache,
  measureEntityBounds,
  deriveEntityBounds,
} from "./layout-engine/entity-bounds";

export {
  wrapText,
  measureTextBounds,
  computeAdaptiveAnnotationBounds,
  computeTableEntityBounds,
} from "./layout-engine/text-and-table-bounds";

export {
  computeTreeLayout,
  computeGridLayout,
} from "./layout-engine/tree-and-grid-layout";

export { computeGraphLayout } from "./layout-engine/graph-layout";

export {
  doRectsOverlap,
  doRectsOverlapWithMargin,
  estimateTextDimensions,
  computeContainerDimensions,
  PlacementSlotTracker,
  resolveSceneCollisions,
  balanceElementPositions,
  computeSceneBounds,
  computeStepVerticalLayout,
  resolveUsableCanvasRegion,
  findBestAnnotationPosition,
  checkAABBCollision,
  resolveLayoutCollisions,
  validateSceneLayoutQuality,
} from "./layout-engine/collision-and-geometry";

export { computeSceneGraphLayout } from "./layout-engine/scene-layout";
