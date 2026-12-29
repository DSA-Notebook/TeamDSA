/**
 * Shared layout geometry, input/output, viewport, and collision types.
 */

export interface EntityVisualBounds {
  width: number;
  height: number;
}

/** Represents a 2D point for layout positioning */
export interface LayoutPoint {
  x: number;
  y: number;
}

/** Represents an axis-aligned bounding box */
export interface LayoutBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

// -- Tree Layout Types --

/** Input representation for a node in a tree layout */
export interface TreeNodeInput {
  id: string;
  value: string | number;
  left?: string; // ID of left child
  right?: string; // ID of right child
  children?: string[]; // For general trees
}

/** Output result of computing a tree layout */
export interface TreeLayoutResult {
  positions: Map<string, LayoutPoint>;
  bounds: LayoutBounds;
  levels: Map<string, number>; // node ID -> depth level
}

// -- Graph Layout Types --

/** Input representation for a node in a graph layout */
export interface GraphNodeInput {
  id: string;
  label: string;
  width?: number;
  height?: number;
}

/** Input representation for an edge in a graph layout */
export interface GraphEdgeInput {
  from: string;
  to: string;
  weight?: number;
  label?: string;
  directed?: boolean;
}

/** Output result of computing a graph layout */
export interface GraphLayoutResult {
  positions: Map<string, LayoutPoint>;
  bounds: LayoutBounds;
}

// -- Grid Layout Types --

/** Output result of computing a grid layout */
export interface GridLayoutResult {
  cellPositions: Map<string, LayoutPoint>; // key: `${row}-${col}`
  bounds: LayoutBounds;
  headerPositions?: {
    rows: Map<number, LayoutPoint>;
    cols: Map<number, LayoutPoint>;
  };
}

export interface SceneLayoutNode {
  id: string;
  bounds: LayoutBounds;
  relativeTo?: string;
  placement?: "below" | "above" | "right_of" | "left_of";
}

export interface StepLayoutInput {
  stepId: string;
  stepIndex: number;
  diagramBounds: LayoutBounds;
  explanationHeight: number;
  headerHeight?: number;
}

export interface StepLayoutResult {
  stepId: string;
  stepIndex: number;
  bounds: LayoutBounds;
  headerY: number;
  diagramY: number;
  explanationY: number;
  dividerY?: number;
}

export interface VerticalLessonLayoutResult {
  steps: StepLayoutResult[];
  totalBounds: LayoutBounds;
}

export interface CanvasViewportConstraints {
  viewportWidth: number;
  viewportHeight: number;
  topInset?: number;
  bottomInset?: number;
  leftInset?: number;
  rightInset?: number;
}

export interface UsableCanvasRegion {
  origin: LayoutPoint;
  usableWidth: number;
  usableHeight: number;
  aspectRatio: number;
}

export interface TextMeasurement {
  width: number;
  height: number;
  lines: string[];
  lineHeight: number;
}

export interface CollisionBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  priority?: number;
  fixed?: boolean;
}

export interface LayoutQualityReport {
  isValid: boolean;
  overlapCount: number;
  edgeCrossingCount: number;
  offscreenCount: number;
  issues: string[];
}
