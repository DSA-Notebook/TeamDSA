import type { CallRecord, DpGuide, GraphGuide, RangeKind } from "../structureGuides";

// Core Semantic Types
// ============================================================================

export type DsaPrimitiveValue = string | number | boolean | null;

export interface ArrayElementNode {
  elementId: string;
  index: number;
  value: DsaPrimitiveValue;
}

export interface ArrayStructure {
  kind: "array";
  id: string;
  label?: string;
  elements: ArrayElementNode[];
  createdAt: number;
  updatedAt: number;
}

export interface LinkedListNode {
  nodeId: string;
  value: DsaPrimitiveValue;
  nextId: string | null;
  prevId?: string | null;
}

export interface LinkedListStructure {
  relink?:{index:number;before:number|null;after:number|null};
  kind: "linked_list";
  id: string;
  label?: string;
  doubly: boolean;
  headId: string | null;
  tailId: string | null;
  nodes: LinkedListNode[];
  createdAt: number;
  updatedAt: number;
}

export interface StackItemNode {
  arrayIndex?:number;
  elementId: string;
  index: number;
  value: DsaPrimitiveValue;
}

export interface StackStructure {
  lastAction?:string;
  kind: "stack";
  id: string;
  label?: string;
  items: StackItemNode[];
  capacity?: number;
  createdAt: number;
  updatedAt: number;
}

export interface QueueItemNode {
  arrayIndex?:number;
  elementId: string;
  index: number;
  value: DsaPrimitiveValue;
}

export interface QueueStructure {
  lastAction?:string;
  kind: "queue";
  id: string;
  label?: string;
  items: QueueItemNode[];
  capacity?: number;
  createdAt: number;
  updatedAt: number;
}

export interface TreeNodeData {
  nodeId: string;
  value: DsaPrimitiveValue;
  parentId: string | null;
  leftId: string | null;
  rightId: string | null;
}

export interface TreeStructure {
  showMetrics?:boolean; subtreeRoot?:string|null;
  kind: "tree";
  id: string;
  label?: string;
  variant: "binary" | "bst";
  rootId: string | null;
  nodes: Record<string, TreeNodeData>;
  createdAt: number;
  updatedAt: number;
}

export interface GraphNodeData {
  nodeId: string;
  label: string;
  value?: DsaPrimitiveValue;
}

export interface GraphEdgeData {
  edgeId: string;
  from: string;
  to: string;
  weight?: number;
  label?: string;
  highlight?: DsaHighlightStyle;
}

export interface GraphStructure {
  guide?:GraphGuide;
  kind: "graph";
  id: string;
  label?: string;
  directed: boolean;
  weighted: boolean;
  nodes: Record<string, GraphNodeData>;
  edges: GraphEdgeData[];
  createdAt: number;
  updatedAt: number;
}

export interface TrieNodeData {
  nodeId: string;
  char: string;
  parentId: string | null;
  children: Record<string, string>;
  isEnd: boolean;
}

export interface TrieStructure {
  kind: "trie";
  id: string;
  label?: string;
  rootId: string;
  nodes: Record<string, TrieNodeData>;
  createdAt: number;
  updatedAt: number;
}

export interface DpCellData {
  elementId: string;
  row: number;
  col: number;
  value: DsaPrimitiveValue;
}

export interface DpTableStructure {
  guide?:DpGuide;
  kind: "dp_table";
  id: string;
  label?: string;
  rows: number;
  cols: number;
  rowLabels?: string[];
  colLabels?: string[];
  cells: DpCellData[][];
  createdAt: number;
  updatedAt: number;
}

// ============================================================================
// Free-Form Building Block Nodes & Edges (Node-Based Construction Canvas)
// ============================================================================

export type DsaNodeKind =
  | "list_node"
  | "doubly_list_node"
  | "tree_node"
  | "trie_node"
  | "graph_vertex"
  | "array_cell"
  | "stack_slot"
  | "queue_slot"
  | "dp_cell"
  | "null_node";

export interface DsaNode {
  wasReferenced?:boolean; unreachable?:boolean;
  nodeId: string;
  kind: DsaNodeKind;
  value: DsaPrimitiveValue;
  label?: string;
  x: number;
  y: number;
  /** Structural pointer fields owned by this node (e.g. next, prev, left, right, child:a). */
  fields: Record<string, string | null>;
  meta?: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
}

export interface DsaEdge {
  edgeId: string;
  fromNodeId: string;
  toNodeId: string;
  directed: boolean;
  weight?: number;
  label?: string;
  highlight?: DsaHighlightStyle;
}

export interface HashMapEntry {
  entryId: string;
  key: string;
  value: DsaPrimitiveValue;
  highlight?: DsaHighlightStyle;
}

export interface HashMapStructure {
  feedback?:{kind:"hit"|"miss"|"update";key:string;before?:DsaPrimitiveValue;after?:DsaPrimitiveValue};
  kind: "hashmap";
  id: string;
  label?: string;
  variant: "map" | "set";
  entries: HashMapEntry[];
  createdAt: number;
  updatedAt: number;
}

export interface CallStackFrame {
  frameId: string;
  fnName: string;
  argsSummary: string;
  returnValue?: DsaPrimitiveValue;
  status: "active" | "waiting" | "returned";
}

export interface CallStackStructure {
  calls?:CallRecord[];showTree?:boolean;
  kind: "call_stack";
  id: string;
  label?: string;
  frames: CallStackFrame[];
  createdAt: number;
  updatedAt: number;
}

export interface DsaWindow {
  rangeKind?:RangeKind;
  id: string;
  label?: string;
  structureId: string;
  startPointerId?: string;
  endPointerId?: string;
  startIndex: number;
  endIndex: number;
  color?: string;
}

export type DsaPatternId =
  | "two_pointers"
  | "binary_search"
  | "sliding_window"
  | "reverse_linked_list"
  | "fast_slow_pointers"
  | "bfs_graph";

/**
 * Union of all supported canonical DSA structures.
 */
export type DsaStructure =
  | ArrayStructure
  | LinkedListStructure
  | StackStructure
  | QueueStructure
  | TreeStructure
  | GraphStructure
  | TrieStructure
  | DpTableStructure
  | HashMapStructure
  | CallStackStructure;

export type PointerBindingMode = "element" | "index";

export type PointerPlacement = "above" | "below";

export interface DsaPointer {
  id: string;
  name: string;
  targetStructureId: string;
  targetKind?: "structure" | "node" | "null";
  targetElementId: string | null;
  targetIndex: number | null;
  resolvedValue?: DsaPrimitiveValue;
  bindingMode: PointerBindingMode;
  placement: PointerPlacement;
  color?: string;
  detachedReason?: string;
  updatedAt: number;
}

export type DsaHighlightStyle =
  | "current"
  | "target"
  | "found"
  | "visited"
  | "compare"
  | "warning"
  | "eliminated"
  | "accent";

export interface DsaVariable {
  id: string;
  name: string;
  value: DsaPrimitiveValue;
  expression?: string;
  dependencies?: string[];
  evaluationError?: string;
  isAssertion?: boolean;
  isGoal?: boolean;
  label?: string;
  highlight?: DsaHighlightStyle;
  updatedAt: number;
}

export interface DsaHighlight {
  id: string;
  structureId: string;
  elementId: string;
  index: number | null;
  style: DsaHighlightStyle;
  label?: string;
}

export type ComparisonOperandRef =
  | {
      kind: "array_element";
      arrayId: string;
      index: number;
    }
  | {
      kind: "structure_node";
      structureId: string;
      nodeId?: string;
      index?: number;
    }
  | {
      kind: "variable";
      variableName: string;
    };

export type ComparisonOperandResolved =
  | {
      kind: "array_element";
      arrayId: string;
      elementId: string;
      index: number;
      value: DsaPrimitiveValue;
      displayLabel: string;
    }
  | {
      kind: "structure_node";
      structureId: string;
      elementId: string;
      index: number | null;
      value: DsaPrimitiveValue;
      displayLabel: string;
    }
  | {
      kind: "variable";
      variableName: string;
      value: DsaPrimitiveValue;
      displayLabel: string;
    };

export type ComparisonOperator = "<" | "<=" | ">" | ">=" | "==" | "!=";

export interface DsaComparison {
  id: string;
  left: ComparisonOperandResolved;
  right: ComparisonOperandResolved;
  operator?: ComparisonOperator;
  relation: "<" | ">" | "==";
  result?: boolean;
  label?: string;
  summary: string;
  createdAt: number;
}

export interface CanvasUserAnnotation {
  id: string;
  type: string;
  text?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasSelectionTarget {
  kind:
    | "array_element"
    | "linked_list_node"
    | "stack_item"
    | "queue_item"
    | "tree_node"
    | "trie_node"
    | "dp_cell"
    | "hashmap_entry"
    | "call_frame"
    | "graph_node"
    | "graph_edge"
    | "canvas_node"
    | "canvas_edge"
    | "pointer"
    | "variable"
    | "annotation";
  structureId?: string;
  elementId?: string;
  nodeId?: string;
  edgeId?: string;
  index?: number;
  row?: number;
  col?: number;
  pointerId?: string;
  variableName?: string;
  annotationId?: string;
}

export interface CanvasSelectionSummary {
  elementIds: string[];
  dsaTargets: CanvasSelectionTarget[];
}

export const zeroOps = { comparisons:0, swaps:0, pointerMoves:0, writes:0, lookups:0, extraVariables:0 };
export type OperationCounts = typeof zeroOps;
export interface DsaNotebookState {
  bundleOrigins?: Record<string, {originX: number; originY: number}>;
  ops?: OperationCounts;
  notebookId: string;
  pageId: string;
  version: number;
  updatedAt: number;
  structures: Record<string, DsaStructure>;
  nodes: Record<string, DsaNode>;
  edges: Record<string, DsaEdge>;
  pointers: Record<string, DsaPointer>;
  variables: Record<string, DsaVariable>;
  windows?: Record<string, DsaWindow>;
  highlights: Record<string, DsaHighlight>;
  comparisons: DsaComparison[];
  userAnnotations: CanvasUserAnnotation[];
  selection: CanvasSelectionSummary;
}

export interface UserCanvasSyncPayload {
  elementValueEdits?: Array<{
    arrayId?: string;
    structureId?: string;
    elementId: string;
    index?: number;
    row?: number;
    col?: number;
    value: string;
  }>;
  variableValueEdits?: Array<{
    name: string;
    value: string;
  }>;
  structureLabelEdits?: Array<{
    structureId: string;
    label: string;
  }>;
  nodePositionEdits?: Array<{
    nodeId: string;
    x: number;
    y: number;
  }>;
  nodeValueEdits?: Array<{
    nodeId: string;
    value: string;
  }>;
  pointerMoves?: Array<{
    pointerId: string;
    targetKind: "structure" | "node" | "null";
    structureId?: string;
    elementId?: string | null;
    index?: number | null;
  }>;
  deletedNodeIds?: string[];
  deletedEdgeIds?: string[];
  deletedStructureIds?: string[];
  deletedPointerIds?: string[];
  deletedVariableNames?: string[];
  userAnnotations?: CanvasUserAnnotation[];
  selection?: CanvasSelectionSummary;
}

// ============================================================================
