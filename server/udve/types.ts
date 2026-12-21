/**
 * Universal DSA Visualization Engine (UDVE) — Canonical Types
 *
 * Domain-independent, coordinate-capable, schema-validated types separating
 * immutable component definitions from mutable runtime instances, explicit
 * relationships, layouts, animations, and visualization sessions.
 */

// ============================================================================
// Categories, States & Relationship Kinds
// ============================================================================

export type VisualComponentCategory =
  | "primitive"
  | "data"
  | "node"
  | "connection"
  | "container"
  | "indicator";

export type VisualStateKind =
  | "default"
  | "current"
  | "visited"
  | "unvisited"
  | "active"
  | "compared"
  | "swapped"
  | "selected"
  | "sorted"
  | "boundary"
  | "pivot"
  | "min"
  | "max"
  | "source"
  | "destination"
  | "shortest_path"
  | "recursion_level"
  | "dp_state"
  | "dependency"
  | "target"
  | "found"
  | "warning"
  | "error"
  | "eliminated"
  | "pruned";

export type RelationshipKind =
  | "parent_child"
  | "next"
  | "previous"
  | "pointer"
  | "directed_edge"
  | "undirected_edge"
  | "curved_edge"
  | "weighted_edge"
  | "bidirectional_edge"
  | "dependency"
  | "ownership"
  | "containment";

export type RelationshipDirection = "forward" | "backward" | "bidirectional" | "none";

export type LayoutStrategy =
  | "horizontal"
  | "vertical"
  | "grid"
  | "dp_table"
  | "tree"
  | "graph"
  | "circular"
  | "hierarchical"
  | "force_directed"
  | "timeline"
  | "memory"
  | "recursion_tree";

export type AlignMode = "left" | "center" | "right" | "top" | "middle" | "bottom";
export type DistributeMode = "horizontal" | "vertical";

export interface Position2D {
  x: number;
  y: number;
}

export interface Dimensions2D {
  width: number;
  height: number;
}

// ============================================================================
// Component Definition & Discovery Metadata
// ============================================================================

export type PropertyFieldType =
  | "string"
  | "number"
  | "boolean"
  | "array"
  | "object"
  | "color"
  | "enum"
  | "any";

export interface PropertyFieldSpec {
  type: PropertyFieldType;
  description: string;
  required?: boolean;
  default?: unknown;
  enumValues?: readonly (string | number | boolean)[];
}

export interface VisualComponentMetadata {
  type: string;
  category: VisualComponentCategory;
  version: string;
  displayName: string;
  description: string;
  defaultDimensions: Dimensions2D;
  defaultProperties: Record<string, unknown>;
  requiredProperties: string[];
  propertySchema: Record<string, PropertyFieldSpec>;
  supportedOperations: string[];
  supportedVisualStates: VisualStateKind[];
  relationshipCapabilities: {
    canBeSource: boolean;
    canBeTarget: boolean;
    canContain: boolean;
    recommendedRelationships: RelationshipKind[];
  };
  tags: string[];
}

export interface CreateInstanceInput {
  id?: string;
  type: string;
  position?: Position2D;
  dimensions?: Partial<Dimensions2D>;
  properties?: Record<string, unknown>;
  visualState?: VisualStateKind;
  zOrder?: number;
  groupId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface VisualComponentInstance {
  id: string;
  type: string;
  category: VisualComponentCategory;
  position: Position2D;
  dimensions: Dimensions2D;
  properties: Record<string, unknown>;
  visualState: VisualStateKind;
  zOrder: number;
  groupId: string | null;
  version: number;
  metadata: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
}

export interface VisualComponentDefinition {
  type: string;
  category: VisualComponentCategory;
  version: string;
  defaultProperties: Record<string, unknown>;
  supportedOperations: string[];
  validate(properties: unknown): { valid: boolean; errors: string[] };
  create(input: CreateInstanceInput, resolvedId: string, zOrder: number): VisualComponentInstance;
  getMetadata(): VisualComponentMetadata;
}

// ============================================================================
// Explicit Relationships & Groups
// ============================================================================

export interface AnchorPoint {
  x: number;
  y: number;
}

export interface VisualRelationship {
  id: string;
  kind: RelationshipKind;
  sourceId: string;
  targetId: string;
  label?: string;
  weight?: number | string;
  direction: RelationshipDirection;
  curved?: boolean;
  visualState: VisualStateKind;
  style?: {
    strokeColor?: string;
    strokeWidth?: number;
    strokeStyle?: "solid" | "dashed" | "dotted";
  };
  anchors?: {
    source: AnchorPoint;
    target: AnchorPoint;
  };
  metadata: Record<string, unknown>;
  version: number;
  createdAt: number;
  updatedAt: number;
}

export interface VisualGroup {
  id: string;
  label: string;
  memberIds: string[];
  color?: string;
  backgroundColor?: string;
  padding: number;
  collapsed?: boolean;
  metadata: Record<string, unknown>;
  version: number;
  createdAt: number;
  updatedAt: number;
}

// ============================================================================
// Animation & Simulation Timeline
// ============================================================================

export type AnimationActionKind =
  | "move"
  | "swap"
  | "insert"
  | "delete"
  | "connect"
  | "disconnect"
  | "highlight"
  | "state_transition"
  | "property_update"
  | "parallel";

export interface AnimationAction {
  kind: AnimationActionKind;
  targetIds?: string[];
  relationshipIds?: string[];
  from?: Position2D;
  to?: Position2D;
  visualState?: VisualStateKind;
  properties?: Record<string, unknown>;
  actions?: AnimationAction[]; // For parallel groups
  durationMs?: number;
}

export interface AnimationStepDiff {
  addedComponentIds: string[];
  removedComponentIds: string[];
  updatedComponentIds: string[];
  addedRelationshipIds: string[];
  removedRelationshipIds: string[];
  updatedRelationshipIds: string[];
}

export interface AnimationStep {
  id: string;
  sequenceNumber: number;
  title?: string;
  explanation: string;
  durationMs: number;
  operations: UdveOperation[];
  actions: AnimationAction[];
  highlightedIds: string[];
  diff: AnimationStepDiff;
  snapshot: {
    instances: Record<string, VisualComponentInstance>;
    relationships: Record<string, VisualRelationship>;
    groups: Record<string, VisualGroup>;
  };
  createdAt: number;
}

export type AnimationPlaybackStatus = "idle" | "playing" | "paused" | "completed";

export interface UdveAnimationState {
  status: AnimationPlaybackStatus;
  currentStepIndex: number;
  speed: number; // e.g. 0.5, 1, 1.5, 2
  steps: AnimationStep[];
  updatedAt: number;
}

// ============================================================================
// Generic Operations & History
// ============================================================================

export type UdveOperationName =
  | "create_component"
  | "create_components"
  | "create_container"
  | "create_group"
  | "create_relationship"
  | "update_component"
  | "update_component_properties"
  | "move_component"
  | "resize_component"
  | "update_visual_state"
  | "duplicate_component"
  | "delete_component"
  | "connect_components"
  | "disconnect_components"
  | "update_relationship"
  | "highlight_component"
  | "highlight_group"
  | "clear_highlights"
  | "set_active_component"
  | "set_comparison_state"
  | "set_visited_state"
  | "arrange_components"
  | "arrange_tree"
  | "arrange_graph"
  | "arrange_grid"
  | "align_components"
  | "distribute_components"
  | "fit_to_view";

export interface UdveOperation {
  op: UdveOperationName;
  args: Record<string, unknown>;
}

export interface UdveOperationHistoryEntry {
  id: string;
  op: string;
  summary: string;
  affectedComponentIds: string[];
  affectedRelationshipIds: string[];
  timestamp: number;
}

// ============================================================================
// Layout Metadata, Visualization Sessions & Canonical UDVE Slice
// ============================================================================

export interface UdveLayoutMetadata {
  lastStrategy?: LayoutStrategy;
  origin?: Position2D;
  spacingX?: number;
  spacingY?: number;
  updatedAt: number;
  overrides: Record<string, Position2D>;
}

export interface VisualizationSessionSnapshot {
  id: string;
  name: string;
  domain?: string;
  notebookId: string;
  pageId: string;
  status: "active" | "saved" | "closed";
  version: number;
  componentCount: number;
  relationshipCount: number;
  savedState: {
    instances: Record<string, VisualComponentInstance>;
    relationships: Record<string, VisualRelationship>;
    groups: Record<string, VisualGroup>;
    layout: UdveLayoutMetadata;
    animation: UdveAnimationState;
  };
  metadata: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
}

export interface UdveCanvasState {
  schemaVersion: number;
  instances: Record<string, VisualComponentInstance>;
  relationships: Record<string, VisualRelationship>;
  groups: Record<string, VisualGroup>;
  layout: UdveLayoutMetadata;
  animation: UdveAnimationState;
  history: UdveOperationHistoryEntry[];
  sessions: Record<string, VisualizationSessionSnapshot>;
  activeSessionId: string | null;
  counters: {
    instanceSeq: number;
    relationshipSeq: number;
    groupSeq: number;
    stepSeq: number;
    historySeq: number;
  };
}

export interface UdveUserCanvasSyncPayload {
  movedInstances?: Array<{
    id: string;
    x: number;
    y: number;
    width?: number;
    height?: number;
  }>;
  editedInstances?: Array<{
    id: string;
    text: string;
  }>;
  deletedInstanceIds?: string[];
  deletedRelationshipIds?: string[];
}

export interface UdveValidationErrorDetails extends Record<string, unknown> {
  errors?: string[];
}

export class UdveError extends Error {
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "UdveError";
    this.code = code;
    this.details = details;
  }
}

export function createEmptyUdveState(): UdveCanvasState {
  const now = Date.now();
  return {
    schemaVersion: 1,
    instances: {},
    relationships: {},
    groups: {},
    layout: {
      updatedAt: now,
      overrides: {},
    },
    animation: {
      status: "idle",
      currentStepIndex: -1,
      speed: 1,
      steps: [],
      updatedAt: now,
    },
    history: [],
    sessions: {},
    activeSessionId: null,
    counters: {
      instanceSeq: 0,
      relationshipSeq: 0,
      groupSeq: 0,
      stepSeq: 0,
      historySeq: 0,
    },
  };
}

export function ensureUdveState(state: { udve?: UdveCanvasState }): UdveCanvasState {
  if (!state.udve) {
    state.udve = createEmptyUdveState();
  }
  return state.udve;
}

export const UDVE_SECURITY_LIMITS = {
  MAX_HTTP_BODY_BYTES: 4 * 1024 * 1024,
  MAX_BATCH_OPERATIONS: 100,
  MAX_COMPONENTS_PER_BATCH: 100,
  RATE_LIMIT_WINDOW_MS: 60_000,
  RATE_LIMIT_MAX_REQUESTS: 300,
} as const;

export function cloneUdve<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
