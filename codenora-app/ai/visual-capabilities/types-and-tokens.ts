/**
 * Canonical visual capability tokens, categories, and interfaces.
 */

export type VisualCapabilityCategory =
  | "structural"
  | "relationships"
  | "interaction"
  | "state"
  | "data"
  | "computation"
  | "memory"
  | "mathematics"
  | "science"
  | "timeline"
  | "annotation";

// ============================================================================
// Canonical Visual Capability Tokens (Cognora Universal Capability Registry)
// ============================================================================

export const CAN_RENDER_STRUCTURE = "CAN_RENDER_STRUCTURE";
export const CAN_RENDER_HIERARCHY = "CAN_RENDER_HIERARCHY";
export const CAN_RENDER_TREE = "CAN_RENDER_TREE";
export const CAN_RENDER_GRAPH = "CAN_RENDER_GRAPH";
export const CAN_RENDER_ARRAY = "CAN_RENDER_ARRAY";
export const CAN_RENDER_TABLE = "CAN_RENDER_TABLE";
export const CAN_RENDER_MATRIX = "CAN_RENDER_MATRIX";
export const CAN_RENDER_SEQUENCE = "CAN_RENDER_SEQUENCE";
export const CAN_RENDER_PROCESS = "CAN_RENDER_PROCESS";
export const CAN_RENDER_STATE = "CAN_RENDER_STATE";
export const CAN_RENDER_STATE_TRANSITION = "CAN_RENDER_STATE_TRANSITION";
export const CAN_RENDER_TIMELINE = "CAN_RENDER_TIMELINE";
export const CAN_RENDER_CYCLE = "CAN_RENDER_CYCLE";
export const CAN_RENDER_COMPARISON = "CAN_RENDER_COMPARISON";
export const CAN_RENDER_BEFORE_AFTER = "CAN_RENDER_BEFORE_AFTER";
export const CAN_RENDER_CAUSALITY = "CAN_RENDER_CAUSALITY";
export const CAN_RENDER_DATA_FLOW = "CAN_RENDER_DATA_FLOW";
export const CAN_RENDER_INFORMATION_FLOW = "CAN_RENDER_INFORMATION_FLOW";
export const CAN_RENDER_NETWORK = "CAN_RENDER_NETWORK";
export const CAN_RENDER_ACTOR = "CAN_RENDER_ACTOR";
export const CAN_RENDER_MESSAGE = "CAN_RENDER_MESSAGE";
export const CAN_RENDER_REQUEST = "CAN_RENDER_REQUEST";
export const CAN_RENDER_RESPONSE = "CAN_RENDER_RESPONSE";
export const CAN_RENDER_EQUATION = "CAN_RENDER_EQUATION";
export const CAN_RENDER_VECTOR = "CAN_RENDER_VECTOR";
export const CAN_RENDER_POINT = "CAN_RENDER_POINT";
export const CAN_RENDER_CURVE = "CAN_RENDER_CURVE";
export const CAN_RENDER_MEMORY = "CAN_RENDER_MEMORY";
export const CAN_RENDER_POINTER = "CAN_RENDER_POINTER";
export const CAN_RENDER_REFERENCE = "CAN_RENDER_REFERENCE";
export const CAN_RENDER_RANGE = "CAN_RENDER_RANGE";
export const CAN_RENDER_PATH = "CAN_RENDER_PATH";
export const CAN_RENDER_HIGHLIGHT = "CAN_RENDER_HIGHLIGHT";
export const CAN_RENDER_TRANSFORMATION = "CAN_RENDER_TRANSFORMATION";
export const CAN_RENDER_GROUP = "CAN_RENDER_GROUP";
export const CAN_RENDER_CONTAINER = "CAN_RENDER_CONTAINER";
export const CAN_RENDER_LABEL = "CAN_RENDER_LABEL";
export const CAN_RENDER_ANNOTATION = "CAN_RENDER_ANNOTATION";
export const CAN_RENDER_CODE = "CAN_RENDER_CODE";
export const CAN_RENDER_SPATIAL_RELATIONSHIP =
  "CAN_RENDER_SPATIAL_RELATIONSHIP";

export type VisualCapabilityToken =
  | typeof CAN_RENDER_STRUCTURE
  | typeof CAN_RENDER_HIERARCHY
  | typeof CAN_RENDER_TREE
  | typeof CAN_RENDER_GRAPH
  | typeof CAN_RENDER_ARRAY
  | typeof CAN_RENDER_TABLE
  | typeof CAN_RENDER_MATRIX
  | typeof CAN_RENDER_SEQUENCE
  | typeof CAN_RENDER_PROCESS
  | typeof CAN_RENDER_STATE
  | typeof CAN_RENDER_STATE_TRANSITION
  | typeof CAN_RENDER_TIMELINE
  | typeof CAN_RENDER_CYCLE
  | typeof CAN_RENDER_COMPARISON
  | typeof CAN_RENDER_BEFORE_AFTER
  | typeof CAN_RENDER_CAUSALITY
  | typeof CAN_RENDER_DATA_FLOW
  | typeof CAN_RENDER_INFORMATION_FLOW
  | typeof CAN_RENDER_NETWORK
  | typeof CAN_RENDER_ACTOR
  | typeof CAN_RENDER_MESSAGE
  | typeof CAN_RENDER_REQUEST
  | typeof CAN_RENDER_RESPONSE
  | typeof CAN_RENDER_EQUATION
  | typeof CAN_RENDER_VECTOR
  | typeof CAN_RENDER_POINT
  | typeof CAN_RENDER_CURVE
  | typeof CAN_RENDER_MEMORY
  | typeof CAN_RENDER_POINTER
  | typeof CAN_RENDER_REFERENCE
  | typeof CAN_RENDER_RANGE
  | typeof CAN_RENDER_PATH
  | typeof CAN_RENDER_HIGHLIGHT
  | typeof CAN_RENDER_TRANSFORMATION
  | typeof CAN_RENDER_GROUP
  | typeof CAN_RENDER_CONTAINER
  | typeof CAN_RENDER_LABEL
  | typeof CAN_RENDER_ANNOTATION
  | typeof CAN_RENDER_CODE
  | typeof CAN_RENDER_SPATIAL_RELATIONSHIP;

export const ALL_CAN_RENDER_CAPABILITIES: readonly VisualCapabilityToken[] = [
  CAN_RENDER_STRUCTURE,
  CAN_RENDER_HIERARCHY,
  CAN_RENDER_TREE,
  CAN_RENDER_GRAPH,
  CAN_RENDER_ARRAY,
  CAN_RENDER_TABLE,
  CAN_RENDER_MATRIX,
  CAN_RENDER_SEQUENCE,
  CAN_RENDER_PROCESS,
  CAN_RENDER_STATE,
  CAN_RENDER_STATE_TRANSITION,
  CAN_RENDER_TIMELINE,
  CAN_RENDER_CYCLE,
  CAN_RENDER_COMPARISON,
  CAN_RENDER_BEFORE_AFTER,
  CAN_RENDER_CAUSALITY,
  CAN_RENDER_DATA_FLOW,
  CAN_RENDER_INFORMATION_FLOW,
  CAN_RENDER_NETWORK,
  CAN_RENDER_ACTOR,
  CAN_RENDER_MESSAGE,
  CAN_RENDER_REQUEST,
  CAN_RENDER_RESPONSE,
  CAN_RENDER_EQUATION,
  CAN_RENDER_VECTOR,
  CAN_RENDER_POINT,
  CAN_RENDER_CURVE,
  CAN_RENDER_MEMORY,
  CAN_RENDER_POINTER,
  CAN_RENDER_REFERENCE,
  CAN_RENDER_RANGE,
  CAN_RENDER_PATH,
  CAN_RENDER_HIGHLIGHT,
  CAN_RENDER_TRANSFORMATION,
  CAN_RENDER_GROUP,
  CAN_RENDER_CONTAINER,
  CAN_RENDER_LABEL,
  CAN_RENDER_ANNOTATION,
  CAN_RENDER_CODE,
  CAN_RENDER_SPATIAL_RELATIONSHIP,
];

export type SupportedLayoutStrategy =
  | "tree"
  | "graph"
  | "dag"
  | "grid"
  | "matrix"
  | "linear"
  | "radial"
  | "cycle"
  | "swimlane"
  | "sequence"
  | "timeline"
  | "flow"
  | "comparison"
  | "hierarchy"
  | "composite"
  | "coordinate"
  | "memory"
  | "table"
  | "hybrid";

export interface DynamicDimensions {
  width: number;
  height: number;
}

export interface ConnectorCapabilities {
  canBeSource: boolean;
  canBeTarget: boolean;
  supportedRoutings: Array<"straight" | "curved" | "elbowed" | "flow">;
  defaultAnchor?: "center" | "top" | "bottom" | "left" | "right" | "perimeter";
}

export interface LayoutRequirements {
  preferredLayout: SupportedLayoutStrategy;
  minWidth: number;
  minHeight: number;
  resizable: boolean;
  aspectRatio?: number;
  margin?: number;
}

export interface VisualCapability {
  /** Unique canonical capability identifier (e.g. 'Node', 'Actor', 'MemoryBlock') */
  id: string;
  /** High-level pedagogical/visual category */
  category: VisualCapabilityCategory;
  /** Formal semantic role and purpose */
  semanticMeaning: string;
  /** Supported styling and state property keys */
  supportedProperties: string[];
  /** Supported child capability types for hierarchical nesting */
  childrenTypes?: string[];
  /** Supported outgoing/incoming relationship capability IDs */
  relationshipTypes?: string[];
  /** Spatial layout constraints and preferences */
  layoutRequirements: LayoutRequirements;
  /** Function computing dynamic bounding box based on entity payload */
  dynamicSizingRules: (content?: any) => DynamicDimensions;
  /** Predefined visual token overrides per semantic state */
  stateStyles?: Record<string, Record<string, any>>;
  /** Semantic animations supported by this visual primitive */
  animationCapabilities: string[];
  /** Connection attachment capabilities and routing styles */
  connectorCapabilities: ConnectorCapabilities;
  /** Screen reader / accessibility description generator */
  accessibilityLabel: (entity?: any) => string;
  /** Interactive behaviors supported on canvas (e.g. inspect, expand, drag) */
  interactionBehavior?: {
    selectable: boolean;
    expandable?: boolean;
    inspectable: boolean;
    clickable?: boolean;
  };
}
