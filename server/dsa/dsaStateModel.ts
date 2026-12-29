import {
  pruneGuide,
  lostNodes,
  treeInfo,
  comparePrimitiveValues,
  configureGuide,
  recordCall,
  syncCalls,
  trackListRoots,
  rangeColors,
  type RangeKind,
  type GraphGuide,
  type DpGuide,
  type CallRecord,
} from "./structureGuides";

/**
 * DSA Notebook — Canonical Stateful DSA Model & Engine
 *
 * Single authoritative, coordinate-free state model for Data Structures & Algorithms.
 * Excalidraw elements are a live projection of this state, never the source of truth
 * for semantic structure or pointer bindings.
 */

import {
  createSemanticEntity,
  createSemanticRelationship,
  createSemanticState,
  type Entity,
  type Relationship,
  type SemanticState,
} from "../../codenora-app/ai/semantic-world";
import {
  CANVAS_STRUCTURE_ID,
  pickNextPointerColor,
  stepPointerTarget,
  syncAllPointers,
  syncAllWindows,
  type PointerStepDirection,
} from "./pointerEngine";
import {
  evaluateExpression as evalDsaExpression,
  normalizeVariableExpression,
  recalculateAllVariables,
} from "./variableEngine";
import {
  assembleTemplateFromComponents,
  connectFreeformNodes,
  createFreeformNode,
  disconnectFreeformNodes,
  duplicateFreeformNode,
  moveFreeformNode,
  removeFreeformNode,
  updateFreeformNode,
  type AssembleTemplateKind,
} from "./structureEngine";
import {
  simulateNodeStructure as runNodeSimulation,
  type NodeSimulationOp,
} from "./simulationEngine";

// ============================================================================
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
// Structured Error Class
// ============================================================================

export class DsaStateError extends Error {
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "DsaStateError";
    this.code = code;
    this.details = details;
  }
}

// ============================================================================
// Helpers
// ============================================================================

function cloneValue<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

function slugifyId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function parseEditedPrimitive(
  rawText: string,
  previousValue: DsaPrimitiveValue,
): DsaPrimitiveValue {
  const trimmed = rawText.replace(/\r?\n/g, "").trim();
  if (trimmed === "null") {
    return null;
  }
  if (trimmed === "true") {
    return true;
  }
  if (trimmed === "false") {
    return false;
  }
  if (trimmed !== "" && !Number.isNaN(Number(trimmed))) {
    // Preserve numeric type when edited text is numeric
    if (typeof previousValue === "number" || /^-?\d+(\.\d+)?$/.test(trimmed)) {
      return Number(trimmed);
    }
  }
  return rawText;
}

function evaluateOperator(
  relation: "<" | ">" | "==",
  operator: ComparisonOperator,
): boolean {
  switch (operator) {
    case "<":
      return relation === "<";
    case "<=":
      return relation === "<" || relation === "==";
    case ">":
      return relation === ">";
    case ">=":
      return relation === ">" || relation === "==";
    case "==":
      return relation === "==";
    case "!=":
      return relation !== "==";
  }
}

// ============================================================================
// Canonical Stateful DSA Engine
// ============================================================================

export class DsaStateEngine {
  private state: DsaNotebookState;
  private elementSeq = 0;
  private arraySeq = 0;
  private nodeSeq = 0;
  private edgeSeq = 0;
  private structureSeq = 0;
  private comparisonSeq = 0;

  constructor(notebookId = "default", pageId = "page-1") {
    const now = Date.now();
    this.state = {
      notebookId,
      pageId,
      version: 1,
      updatedAt: now,
      structures: {},
      nodes: {},
      edges: {},
      pointers: {},
      variables: {},
      windows: {},
      highlights: {},
      comparisons: [],
      userAnnotations: [],
      selection: { elementIds: [], dsaTargets: [] },
    };
  }

  public getNotebookId(): string {
    return this.state.notebookId;
  }

  public getPageId(): string {
    return this.state.pageId;
  }

  public isEmpty(): boolean {
    return (
      Object.keys(this.state.structures).length === 0 &&
      Object.keys(this.state.nodes ?? {}).length === 0 &&
      Object.keys(this.state.edges ?? {}).length === 0 &&
      Object.keys(this.state.pointers).length === 0 &&
      Object.keys(this.state.variables).length === 0 &&
      this.state.userAnnotations.length === 0
    );
  }

  public getSnapshot(): DsaNotebookState {
    return cloneValue(this.state);
  }

  public loadSnapshot(snapshot: DsaNotebookState): void {
    const cloned = cloneValue(snapshot);
    if (!cloned.nodes) cloned.nodes = {};
    if (!cloned.edges) cloned.edges = {};
    if (!cloned.windows) cloned.windows = {};
    this.state = cloned;
    syncAllPointers(this.state);
    trackListRoots(this.state);
    syncAllWindows(this.state);
    recalculateAllVariables(this.state);
  }

  private count(operation:keyof OperationCounts, amount=1) {
    const ops = this.state.ops ??= {...zeroOps};
    ops[operation] += amount;
  }

  public configureGuide(tool: string, args: Record<string, unknown>) {
    const result = configureGuide(this.state, tool, args);
    this.bumpVersion(tool === "linked_list_relink" ? "writes" : undefined);
    return cloneValue(result);
  }

  public resetOperations() {
    this.state.ops = {...zeroOps};
    this.bumpVersion();
    return {ops: {...zeroOps}};
  }

  private bumpVersion(operation?:keyof OperationCounts): void {
    if (operation) this.count(operation);
    syncAllPointers(this.state);
    trackListRoots(this.state);
    syncAllWindows(this.state);
    recalculateAllVariables(this.state);
    this.state.version += 1;
    this.state.updatedAt = Date.now();
  }

  private getIdSequences() {
    return {
      nextNodeId: (prefix = "node") => {
        do {
          this.nodeSeq += 1;
        } while (this.state.nodes[`${slugifyId(prefix) || "node"}_${this.nodeSeq}`]);
        return `${slugifyId(prefix) || "node"}_${this.nodeSeq}`;
      },
      nextEdgeId: (prefix = "edge") => {
        do {
          this.edgeSeq += 1;
        } while (this.state.edges[`${slugifyId(prefix) || "edge"}_${this.edgeSeq}`]);
        return `${slugifyId(prefix) || "edge"}_${this.edgeSeq}`;
      },
    };
  }

  private nextElementId(arrayId: string): string {
    const struct = this.state.structures[arrayId];
    const hasId = (candidate: string): boolean => {
      if (!struct) return false;
      if (struct.kind === "array") {
        return struct.elements.some((el) => el.elementId === candidate);
      }
      if (struct.kind === "linked_list") {
        return struct.nodes.some((n) => n.nodeId === candidate);
      }
      if (struct.kind === "stack" || struct.kind === "queue") {
        return struct.items.some((it) => it.elementId === candidate);
      }
      if (struct.kind === "call_stack") {
        return Boolean(struct.calls?.some((f) => f.frameId === candidate));
      }
      return false;
    };
    let candidate: string;
    do {
      this.elementSeq += 1;
      candidate = `${arrayId}_el_${this.elementSeq}`;
    } while (hasId(candidate));
    return candidate;
  }

  private nextNodeId(structureId: string): string {
    this.nodeSeq += 1;
    return `${structureId}_n_${this.nodeSeq}`;
  }

  private nextEdgeId(graphId: string): string {
    this.edgeSeq += 1;
    return `${graphId}_e_${this.edgeSeq}`;
  }

  private resolveStructureId(
    prefix: string,
    id?: string,
    label?: string,
    overwrite?: boolean,
  ): string {
    let resolved = id ? slugifyId(id) : "";
    if (!resolved && label) {
      resolved = slugifyId(label);
    }
    if (!resolved) {
      do {
        this.structureSeq += 1;
        resolved = `${prefix}_${this.structureSeq}`;
      } while (this.state.structures[resolved]);
    }
    if (this.state.structures[resolved] && !overwrite) {
      throw new DsaStateError(
        "STRUCTURE_ALREADY_EXISTS",
        `Structure '${resolved}' already exists. Pass overwrite: true to replace it or choose a different id.`,
        { structureId: resolved },
      );
    }
    if (this.state.structures[resolved] && overwrite) {
      this.removeStructureDependents(resolved);
    }
    return resolved;
  }

  private requireStructure<K extends DsaStructure["kind"]>(
    structureId: string,
    expectedKind?: K,
  ): Extract<DsaStructure, { kind: K }> {
    const structure = this.state.structures[structureId];
    if (!structure) {
      throw new DsaStateError(
        "STRUCTURE_NOT_FOUND",
        `Structure '${structureId}' was not found on the canvas.`,
        {
          structureId,
          availableStructures: Object.keys(this.state.structures),
        },
      );
    }
    if (expectedKind && structure.kind !== expectedKind) {
      throw new DsaStateError(
        "INVALID_STRUCTURE_KIND",
        `Structure '${structureId}' is '${structure.kind}', expected '${expectedKind}'.`,
        { structureId, kind: structure.kind, expectedKind },
      );
    }
    return structure as Extract<DsaStructure, { kind: K }>;
  }

  private getIndexedLength(structure: DsaStructure): number | null {
    switch (structure.kind) {
      case "array":
        return structure.elements.length;
      case "linked_list":
        return structure.nodes.length;
      case "stack":
      case "queue":
        return structure.items.length;
      default:
        return null;
    }
  }

  private resolveTargetNodeInStructure(
    structure: DsaStructure,
    target: { index?: number; nodeId?: string },
  ): { elementId: string; index: number | null; value: DsaPrimitiveValue; displayLabel: string } {
    const structLabel = structure.label || structure.id;
    switch (structure.kind) {
      case "array": {
        if (target.nodeId) {
          const el = structure.elements.find((e) => e.elementId === target.nodeId);
          if (!el) {
            throw new DsaStateError(
              "NODE_NOT_FOUND",
              `Element '${target.nodeId}' was not found in array '${structure.id}'.`,
              { structureId: structure.id, nodeId: target.nodeId },
            );
          }
          return {
            elementId: el.elementId,
            index: el.index,
            value: el.value,
            displayLabel: `${structLabel}[${el.index}]`,
          };
        }
        if (target.index === undefined) {
          throw new DsaStateError(
            "INVALID_INPUT",
            `Targeting array '${structure.id}' requires 'index' or 'nodeId'.`,
          );
        }
        this.validateIndex(structure, target.index, false);
        const el = structure.elements[target.index];
        return {
          elementId: el.elementId,
          index: el.index,
          value: el.value,
          displayLabel: `${structLabel}[${el.index}]`,
        };
      }
      case "linked_list": {
        if (target.nodeId) {
          const idx = structure.nodes.findIndex((n) => n.nodeId === target.nodeId);
          if (idx === -1) {
            throw new DsaStateError(
              "NODE_NOT_FOUND",
              `Node '${target.nodeId}' was not found in linked list '${structure.id}'.`,
              { structureId: structure.id, nodeId: target.nodeId },
            );
          }
          const node = structure.nodes[idx];
          return {
            elementId: node.nodeId,
            index: idx,
            value: node.value,
            displayLabel: `${structLabel}[${idx}]`,
          };
        }
        if (target.index === undefined) {
          throw new DsaStateError(
            "INVALID_INPUT",
            `Targeting linked list '${structure.id}' requires 'index' or 'nodeId'.`,
          );
        }
        if (!Number.isInteger(target.index) || target.index < 0 || target.index >= structure.nodes.length) {
          throw new DsaStateError(
            "INDEX_OUT_OF_BOUNDS",
            `Index ${target.index} is out of bounds for linked list '${structure.id}' (length ${structure.nodes.length}).`,
            { structureId: structure.id, index: target.index, length: structure.nodes.length },
          );
        }
        const node = structure.nodes[target.index];
        return {
          elementId: node.nodeId,
          index: target.index,
          value: node.value,
          displayLabel: `${structLabel}[${target.index}]`,
        };
      }
      case "stack":
      case "queue": {
        const kindLabel = structure.kind === "stack" ? "stack" : "queue";
        if (target.nodeId) {
          const idx = structure.items.findIndex((it) => it.elementId === target.nodeId);
          if (idx === -1) {
            throw new DsaStateError(
              "NODE_NOT_FOUND",
              `Item '${target.nodeId}' was not found in ${kindLabel} '${structure.id}'.`,
              { structureId: structure.id, nodeId: target.nodeId },
            );
          }
          const item = structure.items[idx];
          return {
            elementId: item.elementId,
            index: idx,
            value: item.value,
            displayLabel: `${structLabel}[${idx}]`,
          };
        }
        if (target.index === undefined) {
          throw new DsaStateError(
            "INVALID_INPUT",
            `Targeting ${kindLabel} '${structure.id}' requires 'index' or 'nodeId'.`,
          );
        }
        if (!Number.isInteger(target.index) || target.index < 0 || target.index >= structure.items.length) {
          throw new DsaStateError(
            "INDEX_OUT_OF_BOUNDS",
            `Index ${target.index} is out of bounds for ${kindLabel} '${structure.id}' (size ${structure.items.length}).`,
            { structureId: structure.id, index: target.index, length: structure.items.length },
          );
        }
        const item = structure.items[target.index];
        return {
          elementId: item.elementId,
          index: target.index,
          value: item.value,
          displayLabel: `${structLabel}[${target.index}]`,
        };
      }
      case "tree": {
        let node: TreeNodeData | undefined;
        if (target.nodeId) {
          node = structure.nodes[target.nodeId];
        } else if (target.index !== undefined) {
          const ordered = this.collectTreeLevelOrder(structure);
          node = ordered[target.index];
        } else if (structure.rootId) {
          node = structure.nodes[structure.rootId];
        }
        if (!node) {
          throw new DsaStateError(
            "NODE_NOT_FOUND",
            `Node '${target.nodeId ?? target.index ?? "root"}' was not found in tree '${structure.id}'.`,
            { structureId: structure.id, nodeId: target.nodeId, index: target.index },
          );
        }
        return {
          elementId: node.nodeId,
          index: null,
          value: node.value,
          displayLabel: `${structLabel}(${String(node.value)})`,
        };
      }
      case "graph": {
        let node: GraphNodeData | undefined;
        if (target.nodeId) {
          node = structure.nodes[target.nodeId];
        } else if (target.index !== undefined) {
          node = Object.values(structure.nodes)[target.index];
        }
        if (!node) {
          throw new DsaStateError(
            "NODE_NOT_FOUND",
            `Node '${target.nodeId ?? target.index ?? ""}' was not found in graph '${structure.id}'.`,
            { structureId: structure.id, nodeId: target.nodeId, index: target.index },
          );
        }
        return {
          elementId: node.nodeId,
          index: null,
          value: node.value !== undefined ? node.value : node.label,
          displayLabel: `${structLabel}.${node.label}`,
        };
      }
      case "trie": {
        const node = target.nodeId
          ? structure.nodes[target.nodeId]
          : structure.nodes[structure.rootId];
        if (!node) {
          throw new DsaStateError(
            "NODE_NOT_FOUND",
            `Node '${target.nodeId ?? "root"}' was not found in trie '${structure.id}'.`,
          );
        }
        return {
          elementId: node.nodeId,
          index: null,
          value: node.char || "root",
          displayLabel: `${structLabel}(${node.char || "root"})`,
        };
      }
      case "dp_table": {
        let cell: DpCellData | undefined;
        if (target.nodeId) {
          for (const row of structure.cells) {
            const hit = row.find((c) => c.elementId === target.nodeId);
            if (hit) {
              cell = hit;
              break;
            }
          }
        } else if (target.index !== undefined) {
          const r = Math.floor(target.index / structure.cols);
          const c = target.index % structure.cols;
          cell = structure.cells[r]?.[c];
        }
        if (!cell) {
          throw new DsaStateError(
            "NODE_NOT_FOUND",
            `Cell not found in DP table '${structure.id}'.`,
          );
        }
        return {
          elementId: cell.elementId,
          index: cell.row * structure.cols + cell.col,
          value: cell.value,
          displayLabel: `${structLabel}[${cell.row}][${cell.col}]`,
        };
      }
      case "hashmap": {
        const entry = target.nodeId
          ? structure.entries.find((e) => e.entryId === target.nodeId)
          : target.index !== undefined
            ? structure.entries[target.index]
            : structure.entries[0];
        if (!entry) {
          throw new DsaStateError(
            "NODE_NOT_FOUND",
            `Entry not found in ${structure.variant} '${structure.id}'.`,
          );
        }
        const idx = structure.entries.indexOf(entry);
        return {
          elementId: entry.entryId,
          index: idx,
          value: structure.variant === "set" ? entry.key : entry.value,
          displayLabel: `${structLabel}[${entry.key}]`,
        };
      }
      case "call_stack": {
        const frame = target.nodeId
          ? structure.frames.find((f) => f.frameId === target.nodeId)
          : target.index !== undefined
            ? structure.frames[target.index]
            : structure.frames[structure.frames.length - 1];
        if (!frame) {
          throw new DsaStateError(
            "NODE_NOT_FOUND",
            `Frame not found in call stack '${structure.id}'.`,
          );
        }
        const idx = structure.frames.indexOf(frame);
        return {
          elementId: frame.frameId,
          index: idx,
          value: `${frame.fnName}(${frame.argsSummary})`,
          displayLabel: `${frame.fnName}(${frame.argsSummary})`,
        };
      }
    }
  }

  private collectTreeLevelOrder(tree: TreeStructure): TreeNodeData[] {
    if (!tree.rootId || !tree.nodes[tree.rootId]) return [];
    const result: TreeNodeData[] = [];
    const queue: string[] = [tree.rootId];
    const visited = new Set<string>();
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);
      const node = tree.nodes[id];
      if (!node) continue;
      result.push(node);
      if (node.leftId && tree.nodes[node.leftId]) queue.push(node.leftId);
      if (node.rightId && tree.nodes[node.rightId]) queue.push(node.rightId);
    }
    return result;
  }

  private relinkLinkedList(list: LinkedListStructure): void {
    delete list.relink;
    const n = list.nodes.length;
    if (n === 0) {
      list.headId = null;
      list.tailId = null;
      return;
    }
    list.headId = list.nodes[0].nodeId;
    list.tailId = list.nodes[n - 1].nodeId;
    for (let i = 0; i < n; i++) {
      list.nodes[i].nextId = i + 1 < n ? list.nodes[i + 1].nodeId : null;
      if (list.doubly) {
        list.nodes[i].prevId = i > 0 ? list.nodes[i - 1].nodeId : null;
      } else {
        delete list.nodes[i].prevId;
      }
    }
  }

  private resyncSequenceDependents(
    structureId: string,
    orderedIds: string[],
    removedId?: string,
    removedDesc?: string,
  ): DsaPointer[] {
    const indexById = new Map<string, number>();
    orderedIds.forEach((id, idx) => indexById.set(id, idx));

    for (const [hlId, hl] of Object.entries(this.state.highlights)) {
      if (hl.structureId !== structureId) continue;
      const newIdx = indexById.get(hl.elementId);
      if (newIdx === undefined) {
        delete this.state.highlights[hlId];
      } else {
        hl.index = newIdx;
      }
    }

    const updatedPointers: DsaPointer[] = [];
    const now = Date.now();
    for (const ptr of Object.values(this.state.pointers)) {
      if (ptr.targetStructureId !== structureId) continue;
      if (ptr.bindingMode === "element") {
        if (removedId && ptr.targetElementId === removedId) {
          ptr.targetElementId = null;
          ptr.targetIndex = null;
          ptr.detachedReason = removedDesc ?? `Target node '${removedId}' was removed.`;
        } else if (ptr.targetElementId) {
          const newIdx = indexById.get(ptr.targetElementId);
          if (newIdx !== undefined) {
            ptr.targetIndex = newIdx;
            ptr.detachedReason = undefined;
          }
        }
      } else {
        if (ptr.targetIndex !== null) {
          if (ptr.targetIndex < orderedIds.length) {
            ptr.targetElementId = orderedIds[ptr.targetIndex];
            ptr.detachedReason = undefined;
          } else {
            ptr.targetElementId = null;
            ptr.targetIndex = null;
            ptr.detachedReason = `Index is out of bounds (new length ${orderedIds.length}).`;
          }
        }
      }
      ptr.updatedAt = now;
      updatedPointers.push(cloneValue(ptr));
    }
    return updatedPointers;
  }

  private detachPointersForRemovedNodes(
    structureId: string,
    removedIds: Set<string>,
    reason: string,
  ): DsaPointer[] {
    for (const [hlId, hl] of Object.entries(this.state.highlights)) {
      if (hl.structureId === structureId && removedIds.has(hl.elementId)) {
        delete this.state.highlights[hlId];
      }
    }
    const updatedPointers: DsaPointer[] = [];
    const now = Date.now();
    for (const ptr of Object.values(this.state.pointers)) {
      if (ptr.targetStructureId !== structureId) continue;
      if (ptr.targetElementId && removedIds.has(ptr.targetElementId)) {
        ptr.targetElementId = null;
        ptr.targetIndex = null;
        ptr.detachedReason = reason;
        ptr.updatedAt = now;
        updatedPointers.push(cloneValue(ptr));
      }
    }
    return updatedPointers;
  }

  private requireArray(arrayId: string): ArrayStructure {
    const structure = this.state.structures[arrayId];
    if (!structure) {
      throw new DsaStateError(
        "ARRAY_NOT_FOUND",
        `Array '${arrayId}' was not found on the canvas.`,
        {
          arrayId,
          availableArrays: Object.keys(this.state.structures),
        },
      );
    }
    if (structure.kind !== "array") {
      throw new DsaStateError(
        "INVALID_STRUCTURE_KIND",
        `Structure '${arrayId}' is '${structure.kind}', expected 'array'.`,
        { arrayId, kind: structure.kind },
      );
    }
    return structure;
  }

  private validateIndex(
    array: ArrayStructure,
    index: number,
    allowEnd = false,
  ): void {
    const max = allowEnd ? array.elements.length : array.elements.length - 1;
    if (!Number.isInteger(index) || index < 0 || index > max) {
      throw new DsaStateError(
        "INDEX_OUT_OF_BOUNDS",
        `Index ${index} is out of bounds for array '${array.id}' (length ${array.elements.length}).`,
        {
          arrayId: array.id,
          index,
          length: array.elements.length,
          validRange: allowEnd
            ? `0..${array.elements.length}`
            : array.elements.length > 0
              ? `0..${array.elements.length - 1}`
              : "empty",
        },
      );
    }
  }

  private findPointer(pointerIdOrName: string): DsaPointer {
    if (this.state.pointers[pointerIdOrName]) {
      return this.state.pointers[pointerIdOrName];
    }
    const byName = Object.values(this.state.pointers).find(
      (p) => p.name === pointerIdOrName,
    );
    if (byName) {
      return byName;
    }
    throw new DsaStateError(
      "POINTER_NOT_FOUND",
      `Pointer '${pointerIdOrName}' was not found.`,
      {
        pointerId: pointerIdOrName,
        availablePointers: Object.values(this.state.pointers).map((p) => ({
          id: p.id,
          name: p.name,
        })),
      },
    );
  }

  private resyncIndicesAndHighlights(array: ArrayStructure): void {
    const indexByElementId = new Map<string, number>();
    array.elements.forEach((el, idx) => {
      el.index = idx;
      indexByElementId.set(el.elementId, idx);
    });

    for (const [hlId, hl] of Object.entries(this.state.highlights)) {
      if (hl.structureId !== array.id) continue;
      const newIdx = indexByElementId.get(hl.elementId);
      if (newIdx === undefined) {
        delete this.state.highlights[hlId];
      } else {
        hl.index = newIdx;
      }
    }
  }

  // --------------------------------------------------------------------------
  // Array Operations
  // --------------------------------------------------------------------------

  public createArray(input: {
    id?: string;
    label?: string;
    values: DsaPrimitiveValue[];
    overwrite?: boolean;
  }): {
    array: ArrayStructure;
  } {
    if (!Array.isArray(input.values) || input.values.length === 0) {
      throw new DsaStateError(
        "INVALID_VALUES",
        "create_array requires a non-empty 'values' array.",
      );
    }

    let id = input.id ? slugifyId(input.id) : "";
    if (!id && input.label) {
      id = slugifyId(input.label);
    }
    if (!id) {
      this.arraySeq += 1;
      id = `arr_${this.arraySeq}`;
    }

    if (this.state.structures[id] && !input.overwrite) {
      throw new DsaStateError(
        "STRUCTURE_ALREADY_EXISTS",
        `Structure '${id}' already exists. Pass overwrite: true to replace it or choose a different id.`,
        { arrayId: id },
      );
    }

    if (this.state.structures[id] && input.overwrite) {
      this.removeStructureDependents(id);
    }

    const now = Date.now();
    const elements: ArrayElementNode[] = input.values.map((value, index) => ({
      elementId: this.nextElementId(id),
      index,
      value,
    }));

    const array: ArrayStructure = {
      kind: "array",
      id,
      label: input.label ?? id,
      elements,
      createdAt: now,
      updatedAt: now,
    };

    this.state.structures[id] = array;
    this.bumpVersion();

    return { array: cloneValue(array) };
  }

  public getArray(arrayId: string): {
    array: ArrayStructure;
    pointers: DsaPointer[];
    highlights: DsaHighlight[];
  } {
    const array = this.requireArray(arrayId);
    const pointers = Object.values(this.state.pointers).filter(
      (p) => p.targetStructureId === arrayId,
    );
    const highlights = Object.values(this.state.highlights).filter(
      (h) => h.structureId === arrayId,
    );
    return {
      array: cloneValue(array),
      pointers: cloneValue(pointers),
      highlights: cloneValue(highlights),
    };
  }

  public updateArrayElement(input: {
    arrayId: string;
    index: number;
    value: DsaPrimitiveValue;
  }): {
    array: ArrayStructure;
    updatedElement: ArrayElementNode;
  } {
    const array = this.requireArray(input.arrayId);
    this.validateIndex(array, input.index, false);

    const target = array.elements[input.index];
    target.value = input.value;
    array.updatedAt = Date.now();
    this.bumpVersion("writes");

    return {
      array: cloneValue(array),
      updatedElement: cloneValue(target),
    };
  }

  public setArrayValues(input: {
    arrayId: string;
    values: DsaPrimitiveValue[];
  }): {
    array: ArrayStructure;
  } {
    const array = this.requireArray(input.arrayId);
    if (!Array.isArray(input.values) || input.values.length === 0) {
      throw new DsaStateError(
        "INVALID_INPUT",
        "set_array_values requires a non-empty 'values' array.",
      );
    }
    const prevElements = array.elements;
    array.elements = input.values.map((val, idx) => ({
      elementId:
        prevElements[idx]?.elementId ?? this.nextElementId(array.id),
      index: idx,
      value: val,
    }));
    // Clean highlights for removed tail elements if array shrank
    const validIds = new Set(array.elements.map((e) => e.elementId));
    for (const [hlId, hl] of Object.entries(this.state.highlights)) {
      if (hl.structureId === array.id && !validIds.has(hl.elementId)) {
        delete this.state.highlights[hlId];
      }
    }
    // Clamp index-bound pointers if array shrank
    for (const ptr of Object.values(this.state.pointers)) {
      if (ptr.targetStructureId === array.id && ptr.targetKind !== "null") {
        if (ptr.targetElementId && validIds.has(ptr.targetElementId)) {
          const idx = array.elements.findIndex(
            (e) => e.elementId === ptr.targetElementId,
          );
          ptr.targetIndex = idx;
          ptr.resolvedValue = array.elements[idx].value;
        } else {
          const clamped = Math.min(
            Math.max(0, ptr.targetIndex ?? 0),
            array.elements.length - 1,
          );
          ptr.targetIndex = clamped;
          ptr.targetElementId = array.elements[clamped].elementId;
          ptr.resolvedValue = array.elements[clamped].value;
        }
        ptr.detachedReason = undefined;
      }
    }
    array.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { array: cloneValue(array) };
  }

  public renameArray(input: { arrayId: string; label: string }): {
    array: ArrayStructure;
  } {
    const array = this.requireArray(input.arrayId);
    const trimmed = input.label.trim();
    if (!trimmed) {
      throw new DsaStateError("INVALID_INPUT", "Array label must be non-empty.");
    }
    array.label = trimmed;
    array.updatedAt = Date.now();
    this.bumpVersion();
    return { array: cloneValue(array) };
  }

  public duplicateArray(input: {
    arrayId: string;
    newId?: string;
    label?: string;
  }): {
    array: ArrayStructure;
  } {
    const source = this.requireArray(input.arrayId);
    const baseLabel = source.label || source.id;
    return this.createArray({
      id: input.newId,
      label: input.label ?? `${baseLabel}_copy`,
      values: source.elements.map((el) => el.value),
    });
  }

  public removeArray(input: { arrayId: string }): {
    removedArrayId: string;
  } {
    const array = this.requireArray(input.arrayId);
    this.removeStructureDependents(array.id);
    delete this.state.structures[array.id];
    this.bumpVersion();
    return { removedArrayId: array.id };
  }

  public insertElement(input: {
    arrayId: string;
    index: number;
    value: DsaPrimitiveValue;
  }): {
    array: ArrayStructure;
    insertedElement: ArrayElementNode;
    updatedPointers: DsaPointer[];
  } {
    const array = this.requireArray(input.arrayId);
    this.validateIndex(array, input.index, true);

    const insertedElement: ArrayElementNode = {
      elementId: this.nextElementId(array.id),
      index: input.index,
      value: input.value,
    };

    array.elements.splice(input.index, 0, insertedElement);
    this.resyncIndicesAndHighlights(array);

    const indexByElementId = new Map<string, number>();
    for (const el of array.elements) {
      indexByElementId.set(el.elementId, el.index);
    }

    const updatedPointers: DsaPointer[] = [];
    const now = Date.now();
    for (const ptr of Object.values(this.state.pointers)) {
      if (ptr.targetStructureId !== array.id) continue;

      if (ptr.bindingMode === "element") {
        if (ptr.targetElementId) {
          const newIdx = indexByElementId.get(ptr.targetElementId);
          if (newIdx !== undefined) {
            ptr.targetIndex = newIdx;
            ptr.detachedReason = undefined;
          }
        }
      } else {
        // bindingMode === "index": stay pinned to numeric index
        if (ptr.targetIndex !== null && ptr.targetIndex < array.elements.length) {
          ptr.targetElementId = array.elements[ptr.targetIndex].elementId;
          ptr.detachedReason = undefined;
        }
      }
      ptr.updatedAt = now;
      updatedPointers.push(cloneValue(ptr));
    }

    array.updatedAt = now;
    this.bumpVersion("writes");

    return {
      array: cloneValue(array),
      insertedElement: cloneValue(insertedElement),
      updatedPointers,
    };
  }

  public removeElement(input: {
    arrayId: string;
    index: number;
  }): {
    array: ArrayStructure;
    removedElement: ArrayElementNode;
    updatedPointers: DsaPointer[];
  } {
    const array = this.requireArray(input.arrayId);
    this.validateIndex(array, input.index, false);

    const [removedElement] = array.elements.splice(input.index, 1);
    this.resyncIndicesAndHighlights(array);

    const indexByElementId = new Map<string, number>();
    for (const el of array.elements) {
      indexByElementId.set(el.elementId, el.index);
    }

    const updatedPointers: DsaPointer[] = [];
    const now = Date.now();
    for (const ptr of Object.values(this.state.pointers)) {
      if (ptr.targetStructureId !== array.id) continue;

      if (ptr.bindingMode === "element") {
        if (ptr.targetElementId === removedElement.elementId) {
          ptr.targetElementId = null;
          ptr.targetIndex = null;
          ptr.detachedReason = `Element at index ${input.index} (${String(removedElement.value)}) was removed.`;
        } else if (ptr.targetElementId) {
          const newIdx = indexByElementId.get(ptr.targetElementId);
          if (newIdx !== undefined) {
            ptr.targetIndex = newIdx;
          }
        }
      } else {
        // bindingMode === "index"
        if (ptr.targetIndex !== null) {
          if (ptr.targetIndex < array.elements.length) {
            ptr.targetElementId = array.elements[ptr.targetIndex].elementId;
            ptr.detachedReason = undefined;
          } else {
            ptr.targetElementId = null;
            ptr.targetIndex = null;
            ptr.detachedReason = `Index is out of bounds after removing element at index ${input.index} (new length ${array.elements.length}).`;
          }
        }
      }
      ptr.updatedAt = now;
      updatedPointers.push(cloneValue(ptr));
    }

    array.updatedAt = now;
    this.bumpVersion("writes");

    return {
      array: cloneValue(array),
      removedElement: cloneValue(removedElement),
      updatedPointers,
    };
  }

  public swapElements(input: {
    arrayId: string;
    indexA: number;
    indexB: number;
  }): {
    array: ArrayStructure;
    swappedIndices: [number, number];
  } {
    const array = this.requireArray(input.arrayId);
    this.validateIndex(array, input.indexA, false);
    this.validateIndex(array, input.indexB, false);

    if (input.indexA !== input.indexB) {
      const aVal = array.elements[input.indexA].value;
      const bVal = array.elements[input.indexB].value;
      array.elements[input.indexA].value = bVal;
      array.elements[input.indexB].value = aVal;
      array.updatedAt = Date.now();
      this.bumpVersion("swaps");
    }

    return {
      array: cloneValue(array),
      swappedIndices: [input.indexA, input.indexB],
    };
  }

  // --------------------------------------------------------------------------
  // Generic Structure Operations (All 6 Kinds)
  // --------------------------------------------------------------------------

  public renameStructure(input: { structureId: string; label: string }): {
    structure: DsaStructure;
  } {
    const structure = this.requireStructure(input.structureId);
    const trimmed = input.label.trim();
    if (!trimmed) {
      throw new DsaStateError("INVALID_INPUT", "Structure label must be non-empty.");
    }
    structure.label = trimmed;
    structure.updatedAt = Date.now();
    this.bumpVersion();
    return { structure: cloneValue(structure) };
  }

  public removeStructure(input: { structureId: string }): {
    removedStructureId: string;
    kind: DsaStructure["kind"];
  } {
    const structure = this.requireStructure(input.structureId);
    this.removeStructureDependents(structure.id);
    delete this.state.structures[structure.id];
    this.bumpVersion();
    return { removedStructureId: structure.id, kind: structure.kind };
  }

  public duplicateBundle(copies: Array<{
    structureId: string;
    newId: string;
    originX: number;
    originY: number;
  }>) {
    const before = this.getSnapshot();
    try {
      for (const {structureId, newId, originX, originY} of copies) {
        if (!Number.isFinite(originX) || !Number.isFinite(originY)) {
          throw new Error("Missing section coordinates");
        }
        const {structure} = this.duplicateStructure({structureId, newId});
        (this.state.bundleOrigins ??= {})[structure.id] = {originX, originY};
        for (const pointer of Object.values(before.pointers)) {
          if (pointer.targetStructureId === structureId && pointer.targetIndex != null) {
            this.createPointer({
              id: structure.id + "_" + pointer.id,
              name: pointer.name + "_copy",
              structureId: structure.id,
              index: pointer.targetIndex,
              bindingMode: pointer.bindingMode,
              color: pointer.color,
              placement: pointer.placement,
            });
          }
        }
      }
      return {ids: copies.map(copy => copy.newId)};
    } catch (error) {
      this.loadSnapshot(before);
      throw error;
    }
  }

  public duplicateStructure(input: {
    structureId: string;
    newId?: string;
    label?: string;
  }): {
    structure: DsaStructure;
  } {
    const source = this.requireStructure(input.structureId);
    const baseLabel = source.label || source.id;
    const nextLabel = input.label ?? `${baseLabel}_copy`;

    switch (source.kind) {
      case "array": {
        const res = this.createArray({
          id: input.newId,
          label: nextLabel,
          values: source.elements.map((el) => el.value),
        });
        return { structure: res.array };
      }
      case "linked_list": {
        const res = this.createLinkedList({
          id: input.newId,
          label: nextLabel,
          doubly: source.doubly,
          values: source.nodes.map((n) => n.value),
        });
        return { structure: res.linkedList };
      }
      case "stack": {
        const res = this.createStack({
          id: input.newId,
          label: nextLabel,
          capacity: source.capacity,
          values: source.items.map((it) => it.value),
        });
        return { structure: res.stack };
      }
      case "queue": {
        const res = this.createQueue({
          id: input.newId,
          label: nextLabel,
          capacity: source.capacity,
          values: source.items.map((it) => it.value),
        });
        return { structure: res.queue };
      }
      case "tree": {
        const id = this.resolveStructureId("tree", input.newId, nextLabel, false);
        const now = Date.now();
        const idMap = new Map<string, string>();
        for (const oldId of Object.keys(source.nodes)) {
          idMap.set(oldId, this.nextNodeId(id));
        }
        const nodes: Record<string, TreeNodeData> = {};
        for (const [oldId, oldNode] of Object.entries(source.nodes)) {
          const newNodeId = idMap.get(oldId)!;
          nodes[newNodeId] = {
            nodeId: newNodeId,
            value: oldNode.value,
            parentId: oldNode.parentId ? idMap.get(oldNode.parentId) ?? null : null,
            leftId: oldNode.leftId ? idMap.get(oldNode.leftId) ?? null : null,
            rightId: oldNode.rightId ? idMap.get(oldNode.rightId) ?? null : null,
          };
        }
        const tree: TreeStructure = {
          kind: "tree",
          id,
          label: nextLabel,
          variant: source.variant,
          rootId: source.rootId ? idMap.get(source.rootId) ?? null : null,
          nodes,
          createdAt: now,
          updatedAt: now,
        };
        this.state.structures[id] = tree;
        this.bumpVersion();
        return { structure: cloneValue(tree) };
      }
      case "graph": {
        const res = this.createGraph({
          id: input.newId,
          label: nextLabel,
          directed: source.directed,
          weighted: source.weighted,
          nodes: Object.values(source.nodes).map((n) => ({
            nodeId: n.nodeId,
            label: n.label,
            value: n.value,
          })),
          edges: source.edges.map((e) => ({
            from: e.from,
            to: e.to,
            weight: e.weight,
            label: e.label,
          })),
        });
        return { structure: res.graph };
      }
      case "trie": {
        const words: string[] = [];
        const walk = (nid: string, prefix: string) => {
          const n = source.nodes[nid];
          if (!n) return;
          if (n.isEnd && prefix) words.push(prefix);
          for (const [ch, cid] of Object.entries(n.children)) {
            walk(cid, prefix + ch);
          }
        };
        walk(source.rootId, "");
        const res = this.createTrie({
          id: input.newId,
          label: nextLabel,
          words,
        });
        return { structure: res.trie };
      }
      case "dp_table": {
        const res = this.createDpTable({
          id: input.newId,
          label: nextLabel,
          rows: source.rows,
          cols: source.cols,
          values: source.cells.map((row) => row.map((c) => c.value)),
          rowLabels: source.rowLabels,
          colLabels: source.colLabels,
        });
        return { structure: res.dpTable };
      }
      case "hashmap": {
        const res = this.createHashMap({
          id: input.newId,
          label: nextLabel,
          variant: source.variant,
          entries: source.entries.map((e) => ({ key: e.key, value: e.value })),
        });
        return { structure: res.hashmap };
      }
      case "call_stack": {
        const res = this.createCallStack({
          id: input.newId,
          label: nextLabel,
          frames: source.frames.map((f) => ({
            fnName: f.fnName,
            argsSummary: f.argsSummary,
            returnValue: f.returnValue,
            status: f.status,
          })),
        });
        return { structure: res.callStack };
      }
    }
  }

  // --------------------------------------------------------------------------
  // HashMap / HashSet Operations
  // --------------------------------------------------------------------------

  public createHashMap(input: {
    id?: string;
    label?: string;
    variant?: "map" | "set";
    entries?: Array<{ key: string | number; value?: DsaPrimitiveValue }>;
    overwrite?: boolean;
  }): { hashmap: HashMapStructure } {
    const variant = input.variant ?? "map";
    const id = this.resolveStructureId(
      variant === "set" ? "set" : "map",
      input.id,
      input.label,
      input.overwrite,
    );
    const now = Date.now();
    const seenKeys = new Set<string>();
    const entries: HashMapEntry[] = [];
    for (const raw of input.entries ?? []) {
      const k = String(raw.key).trim();
      if (!k || seenKeys.has(k)) continue;
      seenKeys.add(k);
      entries.push({
        entryId: this.nextElementId(id),
        key: k,
        value: variant === "set" ? true : (raw.value ?? 0),
      });
    }
    const hashmap: HashMapStructure = {
      kind: "hashmap",
      id,
      label: input.label?.trim() || (variant === "set" ? "seen" : "freq"),
      variant,
      entries,
      createdAt: now,
      updatedAt: now,
    };
    this.state.structures[id] = hashmap;
    this.bumpVersion();
    return { hashmap: cloneValue(hashmap) };
  }

  public hashMapPut(input: {
    mapId: string;
    key: string | number;
    value?: DsaPrimitiveValue;
    increment?: boolean;
  }): { hashmap: HashMapStructure; entry: HashMapEntry } {
    const map = this.requireStructure(input.mapId, "hashmap");
    const k = String(input.key).trim();
    if (!k) {
      throw new DsaStateError(
        "INVALID_INPUT",
        "HashMap key must be non-empty.",
      );
    }
    let entry = map.entries.find((e) => e.key === k);
    const before = entry?.value;
    if (map.feedback?.kind === "hit") {
      const prior = map.entries.find((e) => e.key === map.feedback?.key);
      if (prior) delete this.state.highlights[prior.entryId];
    }
    delete map.feedback;
    if (entry) {
      if (map.variant === "set") {
        entry.value = true;
      } else if (input.increment) {
        entry.value = (typeof entry.value === "number" ? entry.value : 0) + 1;
      } else {
        entry.value = input.value ?? entry.value;
      }
    } else {
      entry = {
        entryId: this.nextElementId(map.id),
        key: k,
        value:
          map.variant === "set" ? true : input.increment ? 1 : input.value ?? 0,
      };
      map.entries.push(entry);
    }
    if (before !== undefined && map.variant === "map")
      map.feedback = { kind: "update", key: k, before, after: entry.value };
    map.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { hashmap: cloneValue(map), entry: cloneValue(entry) };
  }

  public hashMapDelete(input: {
    mapId: string;
    key: string | number;
  }): { hashmap: HashMapStructure; removed: boolean } {
    const map = this.requireStructure(input.mapId, "hashmap");
    const k = String(input.key).trim();
    const idx = map.entries.findIndex((e) => e.key === k);
    if (idx === -1) {
      return { hashmap: cloneValue(map), removed: false };
    }
    const [removed] = map.entries.splice(idx, 1);
    delete this.state.highlights[removed.entryId];
    delete map.feedback;
    map.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { hashmap: cloneValue(map), removed: true };
  }

  public hashMapLookup(input: {
    mapId: string;
    key: string | number;
  }): { found: boolean; value: DsaPrimitiveValue; entry?: HashMapEntry } {
    const map = this.requireStructure(input.mapId, "hashmap");
    const k = String(input.key).trim();
    const hit = map.entries.find((e) => e.key === k);
    map.feedback={kind:hit?"hit":"miss",key:k,after:hit?.value};
    for (const [hlId, hl] of Object.entries(this.state.highlights)) {
      if (hl.structureId === map.id) delete this.state.highlights[hlId];
    }
    if (hit) {
      this.state.highlights[hit.entryId] = {
        id: hit.entryId,
        structureId: map.id,
        elementId: hit.entryId,
        index: map.entries.indexOf(hit),
        style: "found",
      };
      this.bumpVersion("lookups");
      return {
        found: true,
        value: map.variant === "set" ? true : hit.value,
        entry: cloneValue(hit),
      };
    }
    this.bumpVersion("lookups");
    return { found: false, value: null };
  }

  // --------------------------------------------------------------------------
  // Recursion Call Stack Operations
  // --------------------------------------------------------------------------

  public createCallStack(input: {
    id?: string;
    label?: string;
    frames?: Array<{
      fnName: string;
      argsSummary?: string;
      returnValue?: DsaPrimitiveValue;
      status?: "active" | "waiting" | "returned";
    }>;
    overwrite?: boolean;
  }): { callStack: CallStackStructure } {
    const id = this.resolveStructureId(
      "call_stack",
      input.id,
      input.label,
      input.overwrite,
    );
    const now = Date.now();
    const rawFrames =
      input.frames ?? [{ fnName: "dfs", argsSummary: "root", status: "active" as const }];
    const frames: CallStackFrame[] = rawFrames.map((f, idx) => ({
      frameId: this.nextElementId(id),
      fnName: f.fnName.trim() || "fn",
      argsSummary: f.argsSummary ?? "",
      ...(f.returnValue !== undefined ? { returnValue: f.returnValue } : {}),
      status:
        f.status ??
        (idx === rawFrames.length - 1 ? "active" : "waiting"),
    }));
    const callStack: CallStackStructure = {
      kind: "call_stack",
      id,
      label: input.label?.trim() || "Call Stack",
      frames,
      createdAt: now,
      updatedAt: now,
    };
    callStack.calls=frames.map((f,depth)=>({...f,depth}));
    this.state.structures[id] = callStack;
    this.bumpVersion();
    return { callStack: cloneValue(callStack) };
  }

  public callStackPush(input: {
    memoized?: boolean;
    stackId: string;
    fnName: string;
    argsSummary?: string;
  }): { callStack: CallStackStructure; frame: CallStackFrame } {
    const cs = this.requireStructure(input.stackId, "call_stack");
    for (const f of cs.frames) {
      if (f.status === "active") f.status = "waiting";
    }
    const frame: CallStackFrame = {
      frameId: this.nextElementId(cs.id),
      fnName: input.fnName.trim() || "fn",
      argsSummary: input.argsSummary ?? "",
      status: "active",
    };
    cs.calls ??= cs.frames.map((f, depth) => ({ ...f, depth }));
    cs.frames.push(frame);
    recordCall(cs, frame, input.memoized);
    syncCalls(cs);
    cs.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { callStack: cloneValue(cs), frame: cloneValue(frame) };
  }

  public callStackPop(input: {
    stackId: string;
    returnValue?: DsaPrimitiveValue;
  }): { callStack: CallStackStructure; popped: CallStackFrame | null } {
    const cs = this.requireStructure(input.stackId, "call_stack");
    if (!cs.frames.length) return { callStack: cloneValue(cs), popped: null };
    cs.calls ??= cs.frames.map((f, depth) => ({ ...f, depth }));
    const popped = cs.frames.pop() ?? null;
    if (popped) {
      if (input.returnValue !== undefined)
        popped.returnValue = input.returnValue;
      popped.status = "returned";
    }
    if (cs.frames.length > 0) {
      cs.frames[cs.frames.length - 1].status = "active";
    }
    cs.updatedAt = Date.now();
    this.bumpVersion("writes");
    const record = cs.calls.find((f) => f.frameId === popped?.frameId);
    if (record) {
      record.status = "returned";
      record.returnValue = input.returnValue;
    }
    syncCalls(cs);
    return {
      callStack: cloneValue(cs),
      popped: popped ? cloneValue(popped) : null,
    };
  }

  // --------------------------------------------------------------------------
  // Sliding Window Range Brackets
  // --------------------------------------------------------------------------

  public createWindow(input: {
    rangeKind?: RangeKind;
    id?: string;
    label?: string;
    structureId?: string;
    arrayId?: string;
    startPointerId?: string;
    endPointerId?: string;
    startIndex?: number;
    endIndex?: number;
    color?: string;
  }): { window: DsaWindow } {
    const targetId = input.structureId ?? input.arrayId;
    if (!targetId) {
      throw new DsaStateError(
        "INVALID_INPUT",
        "create_window requires structureId or arrayId.",
      );
    }
    const arr = this.requireArray(targetId);
    if (!this.state.windows) this.state.windows = {};
    let number = Object.keys(this.state.windows).length + 1;
    while (this.state.windows["win_" + arr.id + "_" + number]) number++;
    const id = input.id?.trim() || "win_" + arr.id + "_" + number;
    if (!arr.elements.length)
      throw new DsaStateError(
        "EMPTY_ARRAY",
        "A range needs at least one array element.",
      );
    for (const pointerId of [input.startPointerId, input.endPointerId]) {
      if (!pointerId) continue;
      const ptr =
        this.state.pointers[pointerId] ??
        Object.values(this.state.pointers).find((p) => p.name === pointerId);
      if (!ptr || ptr.targetStructureId !== arr.id || ptr.targetIndex == null)
        throw new DsaStateError(
          "INVALID_POINTER",
          "Use a pointer bound to this array.",
        );
    }
    const maxIdx = Math.max(0, arr.elements.length - 1);
    const win: DsaWindow = {
      id,
      rangeKind: input.rangeKind,
      label: input.label?.trim() || input.rangeKind || "window",
      structureId: arr.id,
      startPointerId: input.startPointerId,
      endPointerId: input.endPointerId,
      startIndex: Math.max(0, Math.min(input.startIndex ?? 0, maxIdx)),
      endIndex: Math.max(0, Math.min(input.endIndex ?? maxIdx, maxIdx)),
      color: input.color || rangeColors[input.rangeKind ?? "window"],
    };
    this.state.windows[id] = win;
    this.bumpVersion();
    return { window: cloneValue(this.state.windows[id]) };
  }

  public removeWindow(input: { windowId: string }): { removed: boolean } {
    if (!this.state.windows || !this.state.windows[input.windowId]) {
      return { removed: false };
    }
    delete this.state.windows[input.windowId];
    this.bumpVersion();
    return { removed: true };
  }

  // --------------------------------------------------------------------------
  // 1-Click Problem-Pattern Starter Templates
  // --------------------------------------------------------------------------

  public loadPattern(input: {
    pattern: DsaPatternId;
    clearExisting?: boolean;
  }): { pattern: DsaPatternId; summary: string } {
    if (!this.isEmpty() && input.clearExisting !== true) {
      throw new DsaStateError(
        "PAGE_NOT_EMPTY",
        "Start the pattern on a blank page. Only pass clearExisting: true for an explicitly requested replacement.",
      );
    }
    if (input.clearExisting === true) {
      this.state.structures = {};
      this.state.nodes = {};
      this.state.edges = {};
      this.state.pointers = {};
      this.state.variables = {};
      this.state.windows = {};
      this.state.highlights = {};
      this.state.comparisons = [];
    }
    switch (input.pattern) {
      case "two_pointers": {
        this.createArray({
          id: "nums",
          label: "nums",
          values: [2, 5, 7, 11, 15],
          overwrite: true,
        });
        this.createPointer({ name: "left", arrayId: "nums", index: 0, overwrite: true });
        this.createPointer({ name: "right", arrayId: "nums", index: 4, overwrite: true });
        this.createVariable({ name: "target", value: 12, overwrite: true });
        this.createVariable({
          name: "sum",
          expression: "nums[left] + nums[right]",
          overwrite: true,
        });
        this.createVariable({
          name: "found",
          expression: "sum == target",
          isGoal: true,
          overwrite: true,
        });
        return { pattern: input.pattern, summary: "Two Pointers (sorted array + sum watcher)" };
      }
      case "binary_search": {
        this.createArray({
          id: "nums",
          label: "nums",
          values: [3, 8, 12, 19, 25, 31, 42],
          overwrite: true,
        });
        this.createPointer({ name: "low", arrayId: "nums", index: 0, overwrite: true });
        this.createPointer({ name: "high", arrayId: "nums", index: 6, overwrite: true });
        this.createVariable({ name: "target", value: 25, overwrite: true });
        this.createVariable({
          name: "mid",
          expression: "floor((low + high) / 2)",
          overwrite: true,
        });
        this.createVariable({
          name: "found",
          expression: "nums[mid] == target",
          isGoal: true,
          overwrite: true,
        });
        return { pattern: input.pattern, summary: "Binary Search (low / mid / high)" };
      }
      case "sliding_window": {
        this.createArray({
          id: "nums",
          label: "nums",
          values: [2, 1, 5, 1, 3, 2],
          overwrite: true,
        });
        this.createPointer({ name: "l", arrayId: "nums", index: 0, overwrite: true });
        this.createPointer({ name: "r", arrayId: "nums", index: 2, overwrite: true });
        this.createWindow({
          id: "win",
          label: "window",
          arrayId: "nums",
          startPointerId: "l",
          endPointerId: "r",
        });
        this.createVariable({
          name: "winSum",
          expression: "sum(nums, l, r)",
          overwrite: true,
        });
        this.createVariable({
          name: "winLen",
          expression: "r - l + 1",
          overwrite: true,
        });
        return { pattern: input.pattern, summary: "Sliding Window (live range + sum)" };
      }
      case "reverse_linked_list": {
        const assembled = this.assembleStructure({
          template: "singly_linked_list",
          values: [10, 20, 30, 40],
        });
        this.createPointer({ name: "prev", isNull: true, overwrite: true });
        this.createPointer({
          name: "curr",
          nodeId: assembled.nodeIds[0],
          overwrite: true,
        });
        this.createPointer({
          name: "next",
          nodeId: assembled.nodeIds[1],
          overwrite: true,
        });
        this.createVariable({
          name: "currVal",
          expression: "curr.val",
          overwrite: true,
        });
        this.createVariable({
          name: "done",
          expression: "curr == null",
          isGoal: true,
          overwrite: true,
        });
        return { pattern: input.pattern, summary: "Reverse Linked List (prev / curr / next)" };
      }
      case "fast_slow_pointers": {
        const assembled = this.assembleStructure({
          template: "singly_linked_list",
          values: [10, 20, 30, 40, 50],
        });
        this.createPointer({
          name: "slow",
          nodeId: assembled.nodeIds[0],
          placement: "above",
          overwrite: true,
        });
        this.createPointer({
          name: "fast",
          nodeId: assembled.nodeIds[0],
          placement: "below",
          overwrite: true,
        });
        this.createVariable({
          name: "slowVal",
          expression: "slow.val",
          overwrite: true,
        });
        this.createVariable({
          name: "fastVal",
          expression: "fast.val",
          overwrite: true,
        });
        return { pattern: input.pattern, summary: "Fast & Slow Pointers (middle / cycle)" };
      }
      case "bfs_graph": {
        this.assembleStructure({
          template: "graph",
          nodes: ["A", "B", "C", "D"],
          directed: false,
        });
        this.createQueue({
          id: "bfs_q",
          label: "queue",
          values: ["A"],
          overwrite: true,
        });
        this.createHashMap({
          id: "visited",
          label: "visited",
          variant: "set",
          entries: [{ key: "A" }],
          overwrite: true,
        });
        return { pattern: input.pattern, summary: "BFS Graph + Queue + Visited Set" };
      }
    }
  }

  // --------------------------------------------------------------------------
  // Linked List Operations
  // --------------------------------------------------------------------------

  public createLinkedList(input: {
    id?: string;
    label?: string;
    values?: DsaPrimitiveValue[];
    doubly?: boolean;
    overwrite?: boolean;
  }): {
    linkedList: LinkedListStructure;
  } {
    const id = this.resolveStructureId("ll", input.id, input.label, input.overwrite);
    const now = Date.now();
    const values = Array.isArray(input.values) ? input.values : [];
    const doubly = Boolean(input.doubly);

    const nodes: LinkedListNode[] = values.map((value) => ({
      nodeId: this.nextNodeId(id),
      value,
      nextId: null,
      ...(doubly ? { prevId: null } : {}),
    }));

    const linkedList: LinkedListStructure = {
      kind: "linked_list",
      id,
      label: input.label ?? id,
      doubly,
      headId: null,
      tailId: null,
      nodes,
      createdAt: now,
      updatedAt: now,
    };
    this.relinkLinkedList(linkedList);

    this.state.structures[id] = linkedList;
    this.bumpVersion();
    return { linkedList: cloneValue(linkedList) };
  }

  public getLinkedList(listId: string): {
    unreachable:string[];
    linkedList: LinkedListStructure;
    pointers: DsaPointer[];
    highlights: DsaHighlight[];
  } {
    const linkedList = this.requireStructure(listId, "linked_list");
    const pointers = Object.values(this.state.pointers).filter(
      (p) => p.targetStructureId === listId,
    );
    const highlights = Object.values(this.state.highlights).filter(
      (h) => h.structureId === listId,
    );
    return {
      linkedList: cloneValue(linkedList),
      unreachable:lostNodes(this.state,linkedList),
      pointers: cloneValue(pointers),
      highlights: cloneValue(highlights),
    };
  }

  public linkedListInsert(input: {
    listId: string;
    value: DsaPrimitiveValue;
    position?: "head" | "tail" | "index";
    index?: number;
  }): {
    linkedList: LinkedListStructure;
    insertedNode: LinkedListNode;
    updatedPointers: DsaPointer[];
  } {
    const list = this.requireStructure(input.listId, "linked_list");
    const pos =
      input.position ?? (input.index !== undefined ? "index" : "tail");

    let insertIdx: number;
    if (pos === "head") {
      insertIdx = 0;
    } else if (pos === "tail") {
      insertIdx = list.nodes.length;
    } else {
      if (
        input.index === undefined ||
        !Number.isInteger(input.index) ||
        input.index < 0 ||
        input.index > list.nodes.length
      ) {
        throw new DsaStateError(
          "INDEX_OUT_OF_BOUNDS",
          `Index ${input.index} is out of bounds for linked list '${list.id}' (length ${list.nodes.length}).`,
          { listId: list.id, index: input.index, validRange: `0..${list.nodes.length}` },
        );
      }
      insertIdx = input.index;
    }

    const insertedNode: LinkedListNode = {
      nodeId: this.nextNodeId(list.id),
      value: input.value,
      nextId: null,
      ...(list.doubly ? { prevId: null } : {}),
    };

    list.nodes.splice(insertIdx, 0, insertedNode);
    this.relinkLinkedList(list);
    const updatedPointers = this.resyncSequenceDependents(
      list.id,
      list.nodes.map((n) => n.nodeId),
    );
    list.updatedAt = Date.now();
    this.bumpVersion("writes");

    return {
      linkedList: cloneValue(list),
      insertedNode: cloneValue(insertedNode),
      updatedPointers,
    };
  }

  public linkedListRemove(input: {
    listId: string;
    nodeId?: string;
    index?: number;
    position?: "head" | "tail" | "index";
  }): {
    linkedList: LinkedListStructure;
    removedNode: LinkedListNode;
    updatedPointers: DsaPointer[];
  } {
    const list = this.requireStructure(input.listId, "linked_list");
    if (list.nodes.length === 0) {
      throw new DsaStateError(
        "LINKED_LIST_EMPTY",
        `Linked list '${list.id}' is empty.`,
        { listId: list.id },
      );
    }

    let removeIdx = -1;
    if (input.nodeId) {
      removeIdx = list.nodes.findIndex((n) => n.nodeId === input.nodeId);
      if (removeIdx === -1) {
        throw new DsaStateError(
          "NODE_NOT_FOUND",
          `Node '${input.nodeId}' was not found in linked list '${list.id}'.`,
          { listId: list.id, nodeId: input.nodeId },
        );
      }
    } else if (input.position === "head") {
      removeIdx = 0;
    } else if (input.position === "tail") {
      removeIdx = list.nodes.length - 1;
    } else if (input.index !== undefined) {
      if (
        !Number.isInteger(input.index) ||
        input.index < 0 ||
        input.index >= list.nodes.length
      ) {
        throw new DsaStateError(
          "INDEX_OUT_OF_BOUNDS",
          `Index ${input.index} is out of bounds for linked list '${list.id}' (length ${list.nodes.length}).`,
          { listId: list.id, index: input.index, length: list.nodes.length },
        );
      }
      removeIdx = input.index;
    } else {
      removeIdx = list.nodes.length - 1;
    }

    const [removedNode] = list.nodes.splice(removeIdx, 1);
    this.relinkLinkedList(list);
    const updatedPointers = this.resyncSequenceDependents(
      list.id,
      list.nodes.map((n) => n.nodeId),
      removedNode.nodeId,
      `Node at index ${removeIdx} (${String(removedNode.value)}) was removed.`,
    );
    list.updatedAt = Date.now();
    this.bumpVersion("writes");

    return {
      linkedList: cloneValue(list),
      removedNode: cloneValue(removedNode),
      updatedPointers,
    };
  }

  public linkedListUpdateNode(input: {
    listId: string;
    nodeId?: string;
    index?: number;
    value: DsaPrimitiveValue;
  }): {
    linkedList: LinkedListStructure;
    updatedNode: LinkedListNode;
  } {
    const list = this.requireStructure(input.listId, "linked_list");
    let target: LinkedListNode | undefined;
    if (input.nodeId) {
      target = list.nodes.find((n) => n.nodeId === input.nodeId);
    } else if (input.index !== undefined) {
      if (
        !Number.isInteger(input.index) ||
        input.index < 0 ||
        input.index >= list.nodes.length
      ) {
        throw new DsaStateError(
          "INDEX_OUT_OF_BOUNDS",
          `Index ${input.index} is out of bounds for linked list '${list.id}' (length ${list.nodes.length}).`,
          { listId: list.id, index: input.index, length: list.nodes.length },
        );
      }
      target = list.nodes[input.index];
    }
    if (!target) {
      throw new DsaStateError(
        "NODE_NOT_FOUND",
        `Target node was not found in linked list '${list.id}'.`,
        { listId: list.id, nodeId: input.nodeId, index: input.index },
      );
    }
    target.value = input.value;
    list.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { linkedList: cloneValue(list), updatedNode: cloneValue(target) };
  }

  public linkedListReverse(input: { listId: string }): {
    linkedList: LinkedListStructure;
  } {
    const list = this.requireStructure(input.listId, "linked_list");
    list.nodes.reverse();
    this.relinkLinkedList(list);
    this.resyncSequenceDependents(
      list.id,
      list.nodes.map((n) => n.nodeId),
    );
    list.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { linkedList: cloneValue(list) };
  }

  // --------------------------------------------------------------------------
  // Stack Operations (LIFO)
  // --------------------------------------------------------------------------

  public createStack(input: {
    id?: string;
    label?: string;
    values?: DsaPrimitiveValue[];
    capacity?: number;
    overwrite?: boolean;
  }): {
    stack: StackStructure;
  } {
    const values = Array.isArray(input.values) ? input.values : [];
    if (
      input.capacity !== undefined &&
      (!Number.isInteger(input.capacity) || input.capacity < 1 || values.length > input.capacity)
    ) {
      throw new DsaStateError(
        "INVALID_CAPACITY",
        `Stack capacity (${input.capacity}) must be a positive integer >= initial size (${values.length}).`,
      );
    }
    const id = this.resolveStructureId("stack", input.id, input.label, input.overwrite);
    const now = Date.now();
    const items: StackItemNode[] = values.map((value, index) => ({
      elementId: this.nextElementId(id),
      index,
      value,
    }));
    const stack: StackStructure = {
      kind: "stack",
      id,
      label: input.label ?? id,
      items,
      ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
      createdAt: now,
      updatedAt: now,
    };
    this.state.structures[id] = stack;
    this.bumpVersion();
    return { stack: cloneValue(stack) };
  }

  public getStack(stackId: string): {
    stack: StackStructure;
    top: StackItemNode | null;
    size: number;
    pointers: DsaPointer[];
    highlights: DsaHighlight[];
  } {
    const stack = this.requireStructure(stackId, "stack");
    const top = stack.items.length > 0 ? stack.items[stack.items.length - 1] : null;
    const pointers = Object.values(this.state.pointers).filter(
      (p) => p.targetStructureId === stackId,
    );
    const highlights = Object.values(this.state.highlights).filter(
      (h) => h.structureId === stackId,
    );
    return {
      stack: cloneValue(stack),
      top: top ? cloneValue(top) : null,
      size: stack.items.length,
      pointers: cloneValue(pointers),
      highlights: cloneValue(highlights),
    };
  }

  public stackPush(input: { arrayIndex?:number; stackId: string; value: DsaPrimitiveValue }): {
    stack: StackStructure;
    pushedItem: StackItemNode;
  } {
    const stack = this.requireStructure(input.stackId, "stack");
    if (stack.capacity !== undefined && stack.items.length >= stack.capacity) {
      throw new DsaStateError(
        "STACK_OVERFLOW",
        `Cannot push onto full stack '${stack.id}' (capacity ${stack.capacity}).`,
        { stackId: stack.id, capacity: stack.capacity },
      );
    }
    const pushedItem: StackItemNode = {
      elementId: this.nextElementId(stack.id),
      index: stack.items.length,
      value: input.value,
    };
    if(input.arrayIndex!==undefined)pushedItem.arrayIndex=input.arrayIndex;
    stack.lastAction="Push · "+String(input.value);
    stack.items.push(pushedItem);
    stack.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { stack: cloneValue(stack), pushedItem: cloneValue(pushedItem) };
  }

  public stackPop(input: { stackId: string }): {
    stack: StackStructure;
    poppedItem: StackItemNode;
    updatedPointers: DsaPointer[];
  } {
    const stack = this.requireStructure(input.stackId, "stack");
    if (stack.items.length === 0) {
      throw new DsaStateError(
        "STACK_UNDERFLOW",
        `Cannot pop from empty stack '${stack.id}'.`,
        { stackId: stack.id },
      );
    }
    const poppedItem = stack.items.pop()!;
    stack.lastAction="Pop · "+String(poppedItem.value);
    const updatedPointers = this.resyncSequenceDependents(
      stack.id,
      stack.items.map((it) => it.elementId),
      poppedItem.elementId,
      `Top item (${String(poppedItem.value)}) was popped from stack.`,
    );
    stack.updatedAt = Date.now();
    this.bumpVersion("writes");
    return {
      stack: cloneValue(stack),
      poppedItem: cloneValue(poppedItem),
      updatedPointers,
    };
  }

  public stackPeek(input: {
    stackId: string;
    highlightStyle?: DsaHighlightStyle;
  }): {
    stack: StackStructure;
    top: StackItemNode;
  } {
    const stack = this.requireStructure(input.stackId, "stack");
    if (stack.items.length === 0) {
      throw new DsaStateError(
        "STACK_UNDERFLOW",
        `Cannot peek empty stack '${stack.id}'.`,
        { stackId: stack.id },
      );
    }
    const top = stack.items[stack.items.length - 1];
    for (const [hlId, hl] of Object.entries(this.state.highlights)) {
      if (hl.structureId === stack.id) {
        delete this.state.highlights[hlId];
      }
    }
    this.state.highlights[top.elementId] = {
      id: top.elementId,
      structureId: stack.id,
      elementId: top.elementId,
      index: top.index,
      style: input.highlightStyle ?? "current",
      label: "top",
    };
    stack.lastAction="Peek · "+String(top.value);
    stack.updatedAt = Date.now();
    this.bumpVersion("lookups");
    return { stack: cloneValue(stack), top: cloneValue(top) };
  }

  // --------------------------------------------------------------------------
  // Queue Operations (FIFO)
  // --------------------------------------------------------------------------

  public createQueue(input: {
    id?: string;
    label?: string;
    values?: DsaPrimitiveValue[];
    capacity?: number;
    overwrite?: boolean;
  }): {
    queue: QueueStructure;
  } {
    const values = Array.isArray(input.values) ? input.values : [];
    if (
      input.capacity !== undefined &&
      (!Number.isInteger(input.capacity) || input.capacity < 1 || values.length > input.capacity)
    ) {
      throw new DsaStateError(
        "INVALID_CAPACITY",
        `Queue capacity (${input.capacity}) must be a positive integer >= initial size (${values.length}).`,
      );
    }
    const id = this.resolveStructureId("queue", input.id, input.label, input.overwrite);
    const now = Date.now();
    const items: QueueItemNode[] = values.map((value, index) => ({
      elementId: this.nextElementId(id),
      index,
      value,
    }));
    const queue: QueueStructure = {
      kind: "queue",
      id,
      label: input.label ?? id,
      items,
      ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
      createdAt: now,
      updatedAt: now,
    };
    this.state.structures[id] = queue;
    this.bumpVersion();
    return { queue: cloneValue(queue) };
  }

  public getQueue(queueId: string): {
    queue: QueueStructure;
    front: QueueItemNode | null;
    rear: QueueItemNode | null;
    size: number;
    pointers: DsaPointer[];
    highlights: DsaHighlight[];
  } {
    const queue = this.requireStructure(queueId, "queue");
    const front = queue.items.length > 0 ? queue.items[0] : null;
    const rear = queue.items.length > 0 ? queue.items[queue.items.length - 1] : null;
    const pointers = Object.values(this.state.pointers).filter(
      (p) => p.targetStructureId === queueId,
    );
    const highlights = Object.values(this.state.highlights).filter(
      (h) => h.structureId === queueId,
    );
    return {
      queue: cloneValue(queue),
      front: front ? cloneValue(front) : null,
      rear: rear ? cloneValue(rear) : null,
      size: queue.items.length,
      pointers: cloneValue(pointers),
      highlights: cloneValue(highlights),
    };
  }

  public queueEnqueue(input: { arrayIndex?:number; queueId: string; value: DsaPrimitiveValue }): {
    queue: QueueStructure;
    enqueuedItem: QueueItemNode;
  } {
    const queue = this.requireStructure(input.queueId, "queue");
    if (queue.capacity !== undefined && queue.items.length >= queue.capacity) {
      throw new DsaStateError(
        "QUEUE_OVERFLOW",
        `Cannot enqueue into full queue '${queue.id}' (capacity ${queue.capacity}).`,
        { queueId: queue.id, capacity: queue.capacity },
      );
    }
    const enqueuedItem: QueueItemNode = {
      elementId: this.nextElementId(queue.id),
      index: queue.items.length,
      value: input.value,
    };
    if(input.arrayIndex!==undefined)enqueuedItem.arrayIndex=input.arrayIndex;
    queue.lastAction="Enqueue · "+String(input.value);
    queue.items.push(enqueuedItem);
    queue.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { queue: cloneValue(queue), enqueuedItem: cloneValue(enqueuedItem) };
  }

  public queueDequeue(input: { queueId: string }): {
    queue: QueueStructure;
    dequeuedItem: QueueItemNode;
    updatedPointers: DsaPointer[];
  } {
    const queue = this.requireStructure(input.queueId, "queue");
    if (queue.items.length === 0) {
      throw new DsaStateError(
        "QUEUE_UNDERFLOW",
        `Cannot dequeue from empty queue '${queue.id}'.`,
        { queueId: queue.id },
      );
    }
    const dequeuedItem = queue.items.shift()!;
    queue.lastAction="Dequeue · "+String(dequeuedItem.value);
    queue.items.forEach((it, idx) => {
      it.index = idx;
    });
    const updatedPointers = this.resyncSequenceDependents(
      queue.id,
      queue.items.map((it) => it.elementId),
      dequeuedItem.elementId,
      `Front item (${String(dequeuedItem.value)}) was dequeued.`,
    );
    queue.updatedAt = Date.now();
    this.bumpVersion("writes");
    return {
      queue: cloneValue(queue),
      dequeuedItem: cloneValue(dequeuedItem),
      updatedPointers,
    };
  }

  public queuePeek(input: {
    queueId: string;
    highlightStyle?: DsaHighlightStyle;
  }): {
    queue: QueueStructure;
    front: QueueItemNode;
    rear: QueueItemNode;
  } {
    const queue = this.requireStructure(input.queueId, "queue");
    if (queue.items.length === 0) {
      throw new DsaStateError(
        "QUEUE_UNDERFLOW",
        `Cannot peek empty queue '${queue.id}'.`,
        { queueId: queue.id },
      );
    }
    const front = queue.items[0];
    const rear = queue.items[queue.items.length - 1];
    for (const [hlId, hl] of Object.entries(this.state.highlights)) {
      if (hl.structureId === queue.id) {
        delete this.state.highlights[hlId];
      }
    }
    this.state.highlights[front.elementId] = {
      id: front.elementId,
      structureId: queue.id,
      elementId: front.elementId,
      index: front.index,
      style: input.highlightStyle ?? "current",
      label: "front",
    };
    queue.lastAction="Peek · "+String(front.value);
    queue.updatedAt = Date.now();
    this.bumpVersion("lookups");
    return {
      queue: cloneValue(queue),
      front: cloneValue(front),
      rear: cloneValue(rear),
    };
  }

  // --------------------------------------------------------------------------
  // Tree / BST Operations
  // --------------------------------------------------------------------------

  private insertNodeIntoTreeInternal(
    tree: TreeStructure,
    value: DsaPrimitiveValue,
    opts?: { parentId?: string; side?: "left" | "right"; nodeId?: string },
  ): TreeNodeData {
    const newNodeId = opts?.nodeId?.trim() || this.nextNodeId(tree.id);
    if (tree.nodes[newNodeId]) {
      throw new DsaStateError(
        "NODE_ALREADY_EXISTS",
        `Node '${newNodeId}' already exists in tree '${tree.id}'.`,
        { treeId: tree.id, nodeId: newNodeId },
      );
    }

    if (!tree.rootId) {
      const root: TreeNodeData = {
        nodeId: newNodeId,
        value,
        parentId: null,
        leftId: null,
        rightId: null,
      };
      tree.rootId = newNodeId;
      tree.nodes[newNodeId] = root;
      return root;
    }

    if (opts?.parentId) {
      const parent = tree.nodes[opts.parentId];
      if (!parent) {
        throw new DsaStateError(
          "NODE_NOT_FOUND",
          `Parent node '${opts.parentId}' was not found in tree '${tree.id}'.`,
          { treeId: tree.id, parentId: opts.parentId },
        );
      }
      const side =
        opts.side ??
        (parent.leftId === null ? "left" : parent.rightId === null ? "right" : undefined);
      if (!side) {
        throw new DsaStateError(
          "CHILD_SLOT_OCCUPIED",
          `Node '${parent.nodeId}' already has both left and right children.`,
          { treeId: tree.id, parentId: parent.nodeId },
        );
      }
      if (side === "left" && parent.leftId !== null) {
        throw new DsaStateError(
          "CHILD_SLOT_OCCUPIED",
          `Left child of '${parent.nodeId}' is already occupied.`,
          { treeId: tree.id, parentId: parent.nodeId, side },
        );
      }
      if (side === "right" && parent.rightId !== null) {
        throw new DsaStateError(
          "CHILD_SLOT_OCCUPIED",
          `Right child of '${parent.nodeId}' is already occupied.`,
          { treeId: tree.id, parentId: parent.nodeId, side },
        );
      }
      const node: TreeNodeData = {
        nodeId: newNodeId,
        value,
        parentId: parent.nodeId,
        leftId: null,
        rightId: null,
      };
      if (side === "left") parent.leftId = newNodeId;
      else parent.rightId = newNodeId;
      tree.nodes[newNodeId] = node;
      return node;
    }

    if (tree.variant === "bst") {
      let cur = tree.nodes[tree.rootId];
      while (cur) {
        const cmp = comparePrimitiveValues(value, cur.value);
        if (cmp === "<") {
          if (cur.leftId === null) {
            const node: TreeNodeData = {
              nodeId: newNodeId,
              value,
              parentId: cur.nodeId,
              leftId: null,
              rightId: null,
            };
            cur.leftId = newNodeId;
            tree.nodes[newNodeId] = node;
            return node;
          }
          cur = tree.nodes[cur.leftId];
        } else {
          if (cur.rightId === null) {
            const node: TreeNodeData = {
              nodeId: newNodeId,
              value,
              parentId: cur.nodeId,
              leftId: null,
              rightId: null,
            };
            cur.rightId = newNodeId;
            tree.nodes[newNodeId] = node;
            return node;
          }
          cur = tree.nodes[cur.rightId];
        }
      }
    }

    // Binary tree level-order insert
    const bfs: string[] = [tree.rootId];
    while (bfs.length > 0) {
      const curId = bfs.shift()!;
      const cur = tree.nodes[curId];
      if (!cur) continue;
      if (cur.leftId === null) {
        const node: TreeNodeData = {
          nodeId: newNodeId,
          value,
          parentId: cur.nodeId,
          leftId: null,
          rightId: null,
        };
        cur.leftId = newNodeId;
        tree.nodes[newNodeId] = node;
        return node;
      }
      if (cur.rightId === null) {
        const node: TreeNodeData = {
          nodeId: newNodeId,
          value,
          parentId: cur.nodeId,
          leftId: null,
          rightId: null,
        };
        cur.rightId = newNodeId;
        tree.nodes[newNodeId] = node;
        return node;
      }
      bfs.push(cur.leftId, cur.rightId);
    }

    throw new DsaStateError("TREE_INSERT_FAILED", `Failed to insert into tree '${tree.id}'.`);
  }

  public createTree(input: {
    id?: string;
    label?: string;
    variant?: "binary" | "bst";
    values?: (DsaPrimitiveValue | null)[];
    nodes?: Array<{
      nodeId: string;
      value: DsaPrimitiveValue;
      leftId?: string | null;
      rightId?: string | null;
    }>;
    rootId?: string | null;
    overwrite?: boolean;
  }): {
    tree: TreeStructure;
  } {
    const variant = input.variant ?? "binary";
    const id = this.resolveStructureId(
      variant === "bst" ? "bst" : "tree",
      input.id,
      input.label,
      input.overwrite,
    );
    const now = Date.now();
    const tree: TreeStructure = {
      kind: "tree",
      id,
      label: input.label ?? id,
      variant,
      rootId: null,
      nodes: {},
      createdAt: now,
      updatedAt: now,
    };

    if (Array.isArray(input.nodes) && input.nodes.length > 0) {
      for (const spec of input.nodes) {
        tree.nodes[spec.nodeId] = {
          nodeId: spec.nodeId,
          value: spec.value,
          parentId: null,
          leftId: spec.leftId ?? null,
          rightId: spec.rightId ?? null,
        };
      }
      for (const node of Object.values(tree.nodes)) {
        if (node.leftId && tree.nodes[node.leftId]) {
          tree.nodes[node.leftId].parentId = node.nodeId;
        }
        if (node.rightId && tree.nodes[node.rightId]) {
          tree.nodes[node.rightId].parentId = node.nodeId;
        }
      }
      tree.rootId = input.rootId ?? input.nodes[0].nodeId;
    } else if (Array.isArray(input.values) && input.values.length > 0) {
      if (variant === "bst") {
        for (const val of input.values) {
          if (val === null) continue;
          this.insertNodeIntoTreeInternal(tree, val);
        }
      } else {
        // Level-order binary tree skipping null slots
        const slotNodes: Array<TreeNodeData | null> = [];
        for (let i = 0; i < input.values.length; i++) {
          const val = input.values[i];
          if (val === null) {
            slotNodes.push(null);
            continue;
          }
          const node: TreeNodeData = {
            nodeId: this.nextNodeId(id),
            value: val,
            parentId: null,
            leftId: null,
            rightId: null,
          };
          tree.nodes[node.nodeId] = node;
          slotNodes.push(node);
          if (i === 0) {
            tree.rootId = node.nodeId;
          } else {
            const parentIdx = Math.floor((i - 1) / 2);
            const parent = slotNodes[parentIdx];
            if (parent) {
              node.parentId = parent.nodeId;
              if (i % 2 === 1) parent.leftId = node.nodeId;
              else parent.rightId = node.nodeId;
            }
          }
        }
      }
    }

    this.state.structures[id] = tree;
    this.bumpVersion();
    return { tree: cloneValue(tree) };
  }

  public getTree(treeId: string): {
    invalidNodes:string[];
    tree: TreeStructure;
    traversals: {
      inorder: DsaPrimitiveValue[];
      preorder: DsaPrimitiveValue[];
      postorder: DsaPrimitiveValue[];
      levelOrder: DsaPrimitiveValue[];
    };
    pointers: DsaPointer[];
    highlights: DsaHighlight[];
  } {
    const tree = this.requireStructure(treeId, "tree");
    const inorder: DsaPrimitiveValue[] = [];
    const preorder: DsaPrimitiveValue[] = [];
    const postorder: DsaPrimitiveValue[] = [];

    const visit = (nodeId: string | null) => {
      if (!nodeId || !tree.nodes[nodeId]) return;
      const n = tree.nodes[nodeId];
      preorder.push(n.value);
      visit(n.leftId);
      inorder.push(n.value);
      visit(n.rightId);
      postorder.push(n.value);
    };
    visit(tree.rootId);
    const levelOrder = this.collectTreeLevelOrder(tree).map((n) => n.value);

    const pointers = Object.values(this.state.pointers).filter(
      (p) => p.targetStructureId === treeId,
    );
    const highlights = Object.values(this.state.highlights).filter(
      (h) => h.structureId === treeId,
    );
    return {
      tree: cloneValue(tree),
      invalidNodes:[...treeInfo(tree).invalid],
      traversals: { inorder, preorder, postorder, levelOrder },
      pointers: cloneValue(pointers),
      highlights: cloneValue(highlights),
    };
  }

  public treeInsertNode(input: {
    treeId: string;
    value: DsaPrimitiveValue;
    parentId?: string;
    side?: "left" | "right";
    nodeId?: string;
  }): {
    tree: TreeStructure;
    insertedNode: TreeNodeData;
  } {
    const tree = this.requireStructure(input.treeId, "tree");
    const insertedNode = this.insertNodeIntoTreeInternal(tree, input.value, {
      parentId: input.parentId,
      side: input.side,
      nodeId: input.nodeId,
    });
    tree.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { tree: cloneValue(tree), insertedNode: cloneValue(insertedNode) };
  }

  public treeRemoveNode(input: {
    treeId: string;
    nodeId: string;
    mode?: "bst" | "subtree";
  }): {
    tree: TreeStructure;
    removedNodeIds: string[];
    updatedPointers: DsaPointer[];
  } {
    const tree = this.requireStructure(input.treeId, "tree");
    const target = tree.nodes[input.nodeId];
    if (!target) {
      throw new DsaStateError(
        "NODE_NOT_FOUND",
        `Node '${input.nodeId}' was not found in tree '${tree.id}'.`,
        { treeId: tree.id, nodeId: input.nodeId },
      );
    }

    const mode = input.mode ?? (tree.variant === "bst" ? "bst" : "subtree");
    const removedNodeIds: string[] = [];

    const spliceSingleChild = (node: TreeNodeData) => {
      const childId = node.leftId ?? node.rightId;
      if (childId && tree.nodes[childId]) {
        tree.nodes[childId].parentId = node.parentId;
      }
      if (!node.parentId) {
        tree.rootId = childId;
      } else {
        const parent = tree.nodes[node.parentId];
        if (parent) {
          if (parent.leftId === node.nodeId) parent.leftId = childId;
          else if (parent.rightId === node.nodeId) parent.rightId = childId;
        }
      }
      delete tree.nodes[node.nodeId];
      removedNodeIds.push(node.nodeId);
    };

    if (mode === "subtree") {
      const collect = (id: string | null) => {
        if (!id || !tree.nodes[id]) return;
        const n = tree.nodes[id];
        removedNodeIds.push(id);
        collect(n.leftId);
        collect(n.rightId);
      };
      collect(target.nodeId);

      if (!target.parentId) {
        tree.rootId = null;
      } else {
        const parent = tree.nodes[target.parentId];
        if (parent) {
          if (parent.leftId === target.nodeId) parent.leftId = null;
          else if (parent.rightId === target.nodeId) parent.rightId = null;
        }
      }
      for (const id of removedNodeIds) {
        delete tree.nodes[id];
      }
    } else {
      // BST removal
      if (target.leftId && target.rightId) {
        let successor = tree.nodes[target.rightId];
        while (successor.leftId && tree.nodes[successor.leftId]) {
          successor = tree.nodes[successor.leftId];
        }
        target.value = successor.value;
        spliceSingleChild(successor);
      } else {
        spliceSingleChild(target);
      }
    }

    if(tree.subtreeRoot&&!tree.nodes[tree.subtreeRoot])delete tree.subtreeRoot;
    const updatedPointers = this.detachPointersForRemovedNodes(
      tree.id,
      new Set(removedNodeIds),
      `Node was removed from tree '${tree.id}'.`,
    );
    tree.updatedAt = Date.now();
    this.bumpVersion("writes");

    return {
      tree: cloneValue(tree),
      removedNodeIds,
      updatedPointers,
    };
  }

  public treeUpdateNode(input: {
    treeId: string;
    nodeId: string;
    value: DsaPrimitiveValue;
  }): {
    tree: TreeStructure;
    updatedNode: TreeNodeData;
  } {
    const tree = this.requireStructure(input.treeId, "tree");
    const node = tree.nodes[input.nodeId];
    if (!node) {
      throw new DsaStateError(
        "NODE_NOT_FOUND",
        `Node '${input.nodeId}' was not found in tree '${tree.id}'.`,
        { treeId: tree.id, nodeId: input.nodeId },
      );
    }
    node.value = input.value;
    tree.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { tree: cloneValue(tree), updatedNode: cloneValue(node) };
  }

  public treeSearch(input: {
    treeId: string;
    value: DsaPrimitiveValue;
    highlightPath?: boolean;
  }): {
    tree: TreeStructure;
    found: boolean;
    nodeId: string | null;
    pathNodeIds: string[];
  } {
    const tree = this.requireStructure(input.treeId, "tree");
    this.count("lookups");
    const pathNodeIds: string[] = [];
    let foundNodeId: string | null = null;

    if (tree.rootId && tree.nodes[tree.rootId]) {
      if (tree.variant === "bst") {
        let cur: TreeNodeData | undefined = tree.nodes[tree.rootId];
        while (cur) {
          pathNodeIds.push(cur.nodeId);
          const cmp = comparePrimitiveValues(input.value, cur.value);
          if (cmp === "==") {
            foundNodeId = cur.nodeId;
            break;
          }
          cur = cmp === "<"
            ? cur.leftId ? tree.nodes[cur.leftId] : undefined
            : cur.rightId ? tree.nodes[cur.rightId] : undefined;
        }
      } else {
        const bfs: string[] = [tree.rootId];
        const visited = new Set<string>();
        while (bfs.length > 0) {
          const curId = bfs.shift()!;
          if (visited.has(curId)) continue;
          visited.add(curId);
          const cur = tree.nodes[curId];
          if (!cur) continue;
          pathNodeIds.push(cur.nodeId);
          if (comparePrimitiveValues(input.value, cur.value) === "==") {
            foundNodeId = cur.nodeId;
            break;
          }
          if (cur.leftId && tree.nodes[cur.leftId]) bfs.push(cur.leftId);
          if (cur.rightId && tree.nodes[cur.rightId]) bfs.push(cur.rightId);
        }
      }
    }

    if (input.highlightPath !== false) {
      for (const [hlId, hl] of Object.entries(this.state.highlights)) {
        if (hl.structureId === tree.id) {
          delete this.state.highlights[hlId];
        }
      }
      for (const nid of pathNodeIds) {
        this.state.highlights[nid] = {
          id: nid,
          structureId: tree.id,
          elementId: nid,
          index: null,
          style: nid === foundNodeId ? "found" : "visited",
          label: nid === foundNodeId ? "found" : undefined,
        };
      }
      this.bumpVersion();
    }

    return {
      tree: cloneValue(tree),
      found: foundNodeId !== null,
      nodeId: foundNodeId,
      pathNodeIds,
    };
  }

  // --------------------------------------------------------------------------
  // Graph Operations
  // --------------------------------------------------------------------------

  public createGraph(input: {
    id?: string;
    label?: string;
    directed?: boolean;
    weighted?: boolean;
    nodes?: Array<
      | string
      | { nodeId?: string; id?: string; label?: string; value?: DsaPrimitiveValue }
    >;
    edges?: Array<{
      edgeId?: string;
      from: string;
      to: string;
      weight?: number;
      label?: string;
    }>;
    overwrite?: boolean;
  }): {
    graph: GraphStructure;
  } {
    const id = this.resolveStructureId("graph", input.id, input.label, input.overwrite);
    const now = Date.now();
    const nodes: Record<string, GraphNodeData> = {};

    if (Array.isArray(input.nodes)) {
      for (const item of input.nodes) {
        if (typeof item === "string") {
          const nid = item.trim();
          if (!nid) continue;
          nodes[nid] = { nodeId: nid, label: nid };
        } else {
          const rawId = (item.nodeId ?? item.id ?? item.label ?? "").trim();
          if (!rawId) continue;
          nodes[rawId] = {
            nodeId: rawId,
            label: (item.label ?? rawId).trim(),
            ...(item.value !== undefined ? { value: item.value } : {}),
          };
        }
      }
    }

    const rawEdges = Array.isArray(input.edges) ? input.edges : [];
    let inferredWeighted = Boolean(input.weighted);
    const edges: GraphEdgeData[] = [];
    for (const e of rawEdges) {
      const from = e.from.trim();
      const to = e.to.trim();
      if (!nodes[from] || !nodes[to]) {
        throw new DsaStateError(
          "NODE_NOT_FOUND",
          `Edge endpoint '${!nodes[from] ? from : to}' was not found in graph '${id}'.`,
          { graphId: id, from, to, availableNodes: Object.keys(nodes) },
        );
      }
      if (e.weight !== undefined) inferredWeighted = true;
      edges.push({
        edgeId: e.edgeId?.trim() || this.nextEdgeId(id),
        from,
        to,
        ...(e.weight !== undefined ? { weight: e.weight } : {}),
        ...(e.label !== undefined ? { label: e.label } : {}),
      });
    }

    const graph: GraphStructure = {
      kind: "graph",
      id,
      label: input.label ?? id,
      directed: Boolean(input.directed),
      weighted: inferredWeighted,
      nodes,
      edges,
      createdAt: now,
      updatedAt: now,
    };

    this.state.structures[id] = graph;
    this.bumpVersion();
    return { graph: cloneValue(graph) };
  }

  public getGraph(graphId: string): {
    graph: GraphStructure;
    adjacencyList: Record<string, Array<{ to: string; edgeId: string; weight?: number }>>;
    pointers: DsaPointer[];
    highlights: DsaHighlight[];
  } {
    const graph = this.requireStructure(graphId, "graph");
    const adjacencyList: Record<
      string,
      Array<{ to: string; edgeId: string; weight?: number }>
    > = {};
    for (const nid of Object.keys(graph.nodes)) {
      adjacencyList[nid] = [];
    }
    for (const edge of graph.edges) {
      adjacencyList[edge.from]?.push({
        to: edge.to,
        edgeId: edge.edgeId,
        ...(edge.weight !== undefined ? { weight: edge.weight } : {}),
      });
      if (!graph.directed && edge.from !== edge.to) {
        adjacencyList[edge.to]?.push({
          to: edge.from,
          edgeId: edge.edgeId,
          ...(edge.weight !== undefined ? { weight: edge.weight } : {}),
        });
      }
    }
    const pointers = Object.values(this.state.pointers).filter(
      (p) => p.targetStructureId === graphId,
    );
    const highlights = Object.values(this.state.highlights).filter(
      (h) => h.structureId === graphId,
    );
    return {
      graph: cloneValue(graph),
      adjacencyList,
      pointers: cloneValue(pointers),
      highlights: cloneValue(highlights),
    };
  }

  public graphAddNode(input: {
    graphId: string;
    nodeId?: string;
    label: string;
    value?: DsaPrimitiveValue;
  }): {
    graph: GraphStructure;
    addedNode: GraphNodeData;
  } {
    const graph = this.requireStructure(input.graphId, "graph");
    const label = input.label.trim();
    if (!label) {
      throw new DsaStateError("INVALID_INPUT", "Graph node label must be non-empty.");
    }
    const nodeId = (input.nodeId ?? label).trim();
    if (graph.nodes[nodeId]) {
      throw new DsaStateError(
        "NODE_ALREADY_EXISTS",
        `Node '${nodeId}' already exists in graph '${graph.id}'.`,
        { graphId: graph.id, nodeId },
      );
    }
    const addedNode: GraphNodeData = {
      nodeId,
      label,
      ...(input.value !== undefined ? { value: input.value } : {}),
    };
    graph.nodes[nodeId] = addedNode;
    graph.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { graph: cloneValue(graph), addedNode: cloneValue(addedNode) };
  }

  public graphRemoveNode(input: { graphId: string; nodeId: string }): {
    graph: GraphStructure;
    removedNodeId: string;
    removedEdgeIds: string[];
    updatedPointers: DsaPointer[];
  } {
    const graph = this.requireStructure(input.graphId, "graph");
    if (!graph.nodes[input.nodeId]) {
      throw new DsaStateError(
        "NODE_NOT_FOUND",
        `Node '${input.nodeId}' was not found in graph '${graph.id}'.`,
        { graphId: graph.id, nodeId: input.nodeId },
      );
    }
    delete graph.nodes[input.nodeId];
    const removedEdgeIds: string[] = [];
    graph.edges = graph.edges.filter((e) => {
      if (e.from === input.nodeId || e.to === input.nodeId) {
        removedEdgeIds.push(e.edgeId);
        return false;
      }
      return true;
    });
    pruneGuide(graph);
    const updatedPointers = this.detachPointersForRemovedNodes(
      graph.id,
      new Set([input.nodeId]),
      `Node '${input.nodeId}' was removed from graph '${graph.id}'.`,
    );
    graph.updatedAt = Date.now();
    this.bumpVersion("writes");
    return {
      graph: cloneValue(graph),
      removedNodeId: input.nodeId,
      removedEdgeIds,
      updatedPointers,
    };
  }

  public graphUpdateNode(input: {
    graphId: string;
    nodeId: string;
    label?: string;
    value?: DsaPrimitiveValue;
  }): {
    graph: GraphStructure;
    updatedNode: GraphNodeData;
  } {
    const graph = this.requireStructure(input.graphId, "graph");
    const node = graph.nodes[input.nodeId];
    if (!node) {
      throw new DsaStateError(
        "NODE_NOT_FOUND",
        `Node '${input.nodeId}' was not found in graph '${graph.id}'.`,
        { graphId: graph.id, nodeId: input.nodeId },
      );
    }
    if (input.label !== undefined) {
      const trimmed = input.label.trim();
      if (!trimmed) {
        throw new DsaStateError("INVALID_INPUT", "Graph node label must be non-empty.");
      }
      node.label = trimmed;
    }
    if (input.value !== undefined) {
      node.value = input.value;
    }
    graph.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { graph: cloneValue(graph), updatedNode: cloneValue(node) };
  }

  private findGraphEdge(
    graph: GraphStructure,
    selector: { edgeId?: string; from?: string; to?: string },
  ): number {
    if (selector.edgeId) {
      return graph.edges.findIndex((e) => e.edgeId === selector.edgeId);
    }
    if (selector.from && selector.to) {
      const from = selector.from.trim();
      const to = selector.to.trim();
      return graph.edges.findIndex((e) =>
        graph.directed
          ? e.from === from && e.to === to
          : (e.from === from && e.to === to) || (e.from === to && e.to === from),
      );
    }
    return -1;
  }

  public graphAddEdge(input: {
    graphId: string;
    from: string;
    to: string;
    weight?: number;
    label?: string;
    overwrite?: boolean;
  }): {
    graph: GraphStructure;
    edge: GraphEdgeData;
  } {
    const graph = this.requireStructure(input.graphId, "graph");
    const from = input.from.trim();
    const to = input.to.trim();
    if (!graph.nodes[from] || !graph.nodes[to]) {
      throw new DsaStateError(
        "NODE_NOT_FOUND",
        `Edge endpoint '${!graph.nodes[from] ? from : to}' was not found in graph '${graph.id}'.`,
        { graphId: graph.id, from, to, availableNodes: Object.keys(graph.nodes) },
      );
    }

    const existingIdx = this.findGraphEdge(graph, { from, to });
    if (existingIdx !== -1 && !input.overwrite) {
      throw new DsaStateError(
        "EDGE_ALREADY_EXISTS",
        `Edge (${from}, ${to}) already exists in graph '${graph.id}'. Pass overwrite: true to update it.`,
        { graphId: graph.id, from, to },
      );
    }

    if (input.weight !== undefined) {
      graph.weighted = true;
    }

    if (existingIdx !== -1 && input.overwrite) {
      const edge = graph.edges[existingIdx];
      edge.weight = input.weight;
      edge.label = input.label;
      graph.updatedAt = Date.now();
      this.bumpVersion("writes");
      return { graph: cloneValue(graph), edge: cloneValue(edge) };
    }

    const edge: GraphEdgeData = {
      edgeId: this.nextEdgeId(graph.id),
      from,
      to,
      ...(input.weight !== undefined ? { weight: input.weight } : {}),
      ...(input.label !== undefined ? { label: input.label } : {}),
    };
    graph.edges.push(edge);
    graph.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { graph: cloneValue(graph), edge: cloneValue(edge) };
  }

  public graphRemoveEdge(input: {
    graphId: string;
    edgeId?: string;
    from?: string;
    to?: string;
  }): {
    graph: GraphStructure;
    removedEdge: GraphEdgeData;
  } {
    const graph = this.requireStructure(input.graphId, "graph");
    const idx = this.findGraphEdge(graph, input);
    if (idx === -1) {
      throw new DsaStateError(
        "EDGE_NOT_FOUND",
        `Edge was not found in graph '${graph.id}'.`,
        { graphId: graph.id, edgeId: input.edgeId, from: input.from, to: input.to },
      );
    }
    const [removedEdge] = graph.edges.splice(idx, 1);
    pruneGuide(graph);
    graph.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { graph: cloneValue(graph), removedEdge: cloneValue(removedEdge) };
  }

  public graphHighlightEdge(input: {
    graphId: string;
    edgeId?: string;
    from?: string;
    to?: string;
    style?: DsaHighlightStyle | null;
  }): {
    graph: GraphStructure;
    edge: GraphEdgeData;
  } {
    const graph = this.requireStructure(input.graphId, "graph");
    const idx = this.findGraphEdge(graph, input);
    if (idx === -1) {
      throw new DsaStateError(
        "EDGE_NOT_FOUND",
        `Edge was not found in graph '${graph.id}'.`,
        { graphId: graph.id, edgeId: input.edgeId, from: input.from, to: input.to },
      );
    }
    const edge = graph.edges[idx];
    if (input.style === null) {
      delete edge.highlight;
    } else {
      edge.highlight = input.style ?? "current";
    }
    graph.updatedAt = Date.now();
    this.bumpVersion();
    return { graph: cloneValue(graph), edge: cloneValue(edge) };
  }

  // --------------------------------------------------------------------------
  // Trie Operations
  // --------------------------------------------------------------------------

  private insertWordIntoTrie(trie: TrieStructure, rawWord: string): string[] {
    const word = rawWord.trim().toLowerCase();
    const pathIds: string[] = [trie.rootId];
    if (!word) return pathIds;
    let cur = trie.nodes[trie.rootId];
    for (const ch of word) {
      let childId = cur.children[ch];
      if (!childId || !trie.nodes[childId]) {
        childId = this.nextNodeId(trie.id);
        trie.nodes[childId] = {
          nodeId: childId,
          char: ch,
          parentId: cur.nodeId,
          children: {},
          isEnd: false,
        };
        cur.children[ch] = childId;
      }
      cur = trie.nodes[childId];
      pathIds.push(childId);
    }
    cur.isEnd = true;
    return pathIds;
  }

  public createTrie(input: {
    id?: string;
    label?: string;
    words?: string[];
    overwrite?: boolean;
  }): { trie: TrieStructure } {
    const id = this.resolveStructureId("trie", input.id, input.label, input.overwrite);
    const now = Date.now();
    const rootId = this.nextNodeId(id);
    const trie: TrieStructure = {
      kind: "trie",
      id,
      label: input.label ?? id,
      rootId,
      nodes: {
        [rootId]: {
          nodeId: rootId,
          char: "",
          parentId: null,
          children: {},
          isEnd: false,
        },
      },
      createdAt: now,
      updatedAt: now,
    };
    if (Array.isArray(input.words)) {
      for (const word of input.words) {
        this.insertWordIntoTrie(trie, word);
      }
    }
    this.state.structures[id] = trie;
    this.bumpVersion();
    return { trie: cloneValue(trie) };
  }

  public getTrie(trieId: string): { trie: TrieStructure; words: string[] } {
    const trie = this.requireStructure(trieId, "trie");
    const words: string[] = [];
    const walk = (nid: string, prefix: string) => {
      const n = trie.nodes[nid];
      if (!n) return;
      if (n.isEnd && prefix) words.push(prefix);
      for (const [ch, cid] of Object.entries(n.children).sort(([a], [b]) => a.localeCompare(b))) {
        walk(cid, prefix + ch);
      }
    };
    walk(trie.rootId, "");
    return { trie: cloneValue(trie), words };
  }

  public trieInsert(input: { trieId: string; word: string }): {
    trie: TrieStructure;
    pathNodeIds: string[];
  } {
    const trie = this.requireStructure(input.trieId, "trie");
    const pathNodeIds = this.insertWordIntoTrie(trie, input.word);
    trie.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { trie: cloneValue(trie), pathNodeIds };
  }

  public trieSearch(input: {
    trieId: string;
    word: string;
    highlightPath?: boolean;
  }): {
    trie: TrieStructure;
    found: boolean;
    isPrefix: boolean;
    pathNodeIds: string[];
  } {
    const trie = this.requireStructure(input.trieId, "trie");
    const word = input.word.trim().toLowerCase();
    this.count("lookups");
    const pathNodeIds: string[] = [trie.rootId];
    let cur: TrieNodeData | undefined = trie.nodes[trie.rootId];
    let matched = true;
    for (const ch of word) {
      const nextId: string | undefined = cur?.children[ch];
      if (!nextId || !trie.nodes[nextId]) {
        matched = false;
        break;
      }
      cur = trie.nodes[nextId];
      pathNodeIds.push(nextId);
    }
    const found = matched && Boolean(cur?.isEnd);
    const isPrefix = matched;
    if (input.highlightPath !== false) {
      for (const [hlId, hl] of Object.entries(this.state.highlights)) {
        if (hl.structureId === trie.id) delete this.state.highlights[hlId];
      }
      pathNodeIds.forEach((nid, idx) => {
        this.state.highlights[nid] = {
          id: nid,
          structureId: trie.id,
          elementId: nid,
          index: null,
          style: found && idx === pathNodeIds.length - 1 ? "found" : "visited",
        };
      });
      this.bumpVersion();
    }
    return { trie: cloneValue(trie), found, isPrefix, pathNodeIds };
  }

  // --------------------------------------------------------------------------
  // Dynamic Programming (DP) Table Operations
  // --------------------------------------------------------------------------

  public createDpTable(input: {
    id?: string;
    label?: string;
    rows?: number;
    cols?: number;
    initialValue?: DsaPrimitiveValue;
    values?: DsaPrimitiveValue[][];
    rowLabels?: string[];
    colLabels?: string[];
    overwrite?: boolean;
  }): { dpTable: DpTableStructure } {
    const rows = input.values?.length || input.rows || 4;
    const cols = input.values?.[0]?.length || input.cols || 5;
    if (rows < 1 || cols < 1) {
      throw new DsaStateError("INVALID_INPUT", "DP table requires rows >= 1 and cols >= 1.");
    }
    const id = this.resolveStructureId("dp", input.id, input.label, input.overwrite);
    const now = Date.now();
    const defaultVal = input.initialValue ?? 0;
    const cells: DpCellData[][] = [];
    for (let r = 0; r < rows; r++) {
      const row: DpCellData[] = [];
      for (let c = 0; c < cols; c++) {
        row.push({
          elementId: this.nextElementId(id),
          row: r,
          col: c,
          value: input.values?.[r]?.[c] ?? defaultVal,
        });
      }
      cells.push(row);
    }
    const dpTable: DpTableStructure = {
      kind: "dp_table",
      id,
      label: input.label ?? id,
      rows,
      cols,
      ...(input.rowLabels ? { rowLabels: [...input.rowLabels] } : {}),
      ...(input.colLabels ? { colLabels: [...input.colLabels] } : {}),
      cells,
      createdAt: now,
      updatedAt: now,
    };
    this.state.structures[id] = dpTable;
    this.bumpVersion();
    return { dpTable: cloneValue(dpTable) };
  }

  public getDpTable(dpId: string): { dpTable: DpTableStructure } {
    const dpTable = this.requireStructure(dpId, "dp_table");
    return { dpTable: cloneValue(dpTable) };
  }

  public dpSetCell(input: {
    dpId: string;
    row: number;
    col: number;
    value: DsaPrimitiveValue;
    highlightStyle?: DsaHighlightStyle;
  }): { dpTable: DpTableStructure; cell: DpCellData } {
    const dp = this.requireStructure(input.dpId, "dp_table");
    const cell = dp.cells[input.row]?.[input.col];
    if (!cell) {
      throw new DsaStateError(
        "INDEX_OUT_OF_BOUNDS",
        `DP cell [${input.row}][${input.col}] is out of bounds (${dp.rows}x${dp.cols}).`,
      );
    }
    cell.value = input.value;
    if (input.highlightStyle) {
      this.state.highlights[cell.elementId] = {
        id: cell.elementId,
        structureId: dp.id,
        elementId: cell.elementId,
        index: cell.row * dp.cols + cell.col,
        style: input.highlightStyle,
      };
    }
    dp.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { dpTable: cloneValue(dp), cell: cloneValue(cell) };
  }

  public dpResize(input: {
    dpId: string;
    rows: number;
    cols: number;
    fillValue?: DsaPrimitiveValue;
  }): { dpTable: DpTableStructure } {
    const dp = this.requireStructure(input.dpId, "dp_table");
    if (input.rows < 1 || input.cols < 1) {
      throw new DsaStateError("INVALID_INPUT", "DP table requires rows >= 1 and cols >= 1.");
    }
    const fill = input.fillValue ?? 0;
    const nextCells: DpCellData[][] = [];
    for (let r = 0; r < input.rows; r++) {
      const row: DpCellData[] = [];
      for (let c = 0; c < input.cols; c++) {
        const existing = dp.cells[r]?.[c];
        row.push(
          existing ?? {
            elementId: this.nextElementId(dp.id),
            row: r,
            col: c,
            value: fill,
          },
        );
      }
      nextCells.push(row);
    }
    dp.rows = input.rows;
    dp.cols = input.cols;
    dp.cells = nextCells;
    pruneGuide(dp);
    dp.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { dpTable: cloneValue(dp) };
  }

  // --------------------------------------------------------------------------
  // Free-Form Building Blocks, Connections, Assembly & Simulation
  // --------------------------------------------------------------------------

  public createNode(input: {
    nodeId?: string;
    kind: DsaNodeKind;
    value?: DsaPrimitiveValue;
    label?: string;
    x?: number;
    y?: number;
    meta?: Record<string, unknown>;
  }): { node: DsaNode } {
    const res = createFreeformNode(this.state, this.getIdSequences(), input);
    this.bumpVersion();
    return { node: cloneValue(res.node) };
  }

  public updateNode(input: {
    nodeId: string;
    value?: DsaPrimitiveValue;
    label?: string;
    meta?: Record<string, unknown>;
  }): { node: DsaNode } {
    const res = updateFreeformNode(this.state, input);
    this.bumpVersion("writes");
    return { node: cloneValue(res.node) };
  }

  public moveNode(input: { nodeId: string; x: number; y: number }): { node: DsaNode } {
    const res = moveFreeformNode(this.state, input);
    this.bumpVersion();
    return { node: cloneValue(res.node) };
  }

  public duplicateNode(input: { nodeId: string; newNodeId?: string }): { node: DsaNode } {
    const res = duplicateFreeformNode(this.state, this.getIdSequences(), input);
    this.bumpVersion();
    return { node: cloneValue(res.node) };
  }

  public removeNode(input: { nodeId: string }): {
    removedNodeId: string;
    removedEdgeIds: string[];
  } {
    const res = removeFreeformNode(this.state, input);
    this.bumpVersion();
    return res;
  }

  public connectNodes(input: {
    fromNodeId: string;
    toNodeId: string | null;
    field?: string;
    directed?: boolean;
    weight?: number;
    label?: string;
    highlight?: DsaHighlightStyle;
  }): {
    mode: "field" | "edge";
    fromNode: DsaNode;
    field?: string;
    edge?: DsaEdge;
  } {
    const res = connectFreeformNodes(this.state, this.getIdSequences(), input);
    this.bumpVersion("writes");
    return cloneValue(res);
  }

  public disconnectNodes(input: {
    fromNodeId?: string;
    field?: string;
    toNodeId?: string;
    edgeId?: string;
  }): {
    removedEdgeIds: string[];
    clearedFields: Array<{ nodeId: string; field: string }>;
  } {
    const res = disconnectFreeformNodes(this.state, input);
    this.bumpVersion("writes");
    return res;
  }

  public assembleStructure(input: {
    template: AssembleTemplateKind;
    values?: DsaPrimitiveValue[];
    words?: string[];
    nodes?: string[];
    edges?: Array<{ from: string; to: string; weight?: number; label?: string }>;
    directed?: boolean;
    originX?: number;
    originY?: number;
  }): {
    template: AssembleTemplateKind;
    nodeIds: string[];
    edgeIds: string[];
    pointerIds: string[];
  } {
    const res = assembleTemplateFromComponents(
      this.state,
      this.getIdSequences(),
      input,
    );
    this.bumpVersion();
    return res;
  }

  public simulateNodeStructure(input: {
    startNodeId: string;
    operation: NodeSimulationOp;
    value?: DsaPrimitiveValue;
    index?: number;
    traversalOrder?: "inorder" | "preorder" | "postorder" | "levelOrder";
  }): Record<string, unknown> {
    const res = runNodeSimulation(this.state, this.getIdSequences(), input);
    this.bumpVersion();
    return cloneValue(res);
  }

  public evaluateExpression(expression: string): {
    expression: string;
    value: DsaPrimitiveValue;
    dependencies: string[];
    error?: string;
  } {
    const res = evalDsaExpression(expression, this.state);
    return { expression, ...res };
  }

  // --------------------------------------------------------------------------
  // Pointer Operations (Semantic References across Structures & Canvas Nodes)
  // --------------------------------------------------------------------------

  public createPointer(input: {
    id?: string;
    name: string;
    arrayId?: string;
    structureId?: string;
    index?: number;
    nodeId?: string | null;
    isNull?: boolean;
    bindingMode?: PointerBindingMode;
    placement?: PointerPlacement;
    color?: string;
    overwrite?: boolean;
  }): {
    pointer: DsaPointer;
  } {
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new DsaStateError(
        "INVALID_POINTER_NAME",
        "Pointer name must be a non-empty string.",
      );
    }

    const id = input.id ? slugifyId(input.id) : slugifyId(trimmedName);
    if (!id) {
      throw new DsaStateError(
        "INVALID_POINTER_ID",
        `Cannot derive valid pointer id from '${input.name}'.`,
      );
    }

    if (this.state.pointers[id] && !input.overwrite) {
      throw new DsaStateError(
        "POINTER_ALREADY_EXISTS",
        `Pointer '${id}' already exists. Use move_pointer to reposition it or pass overwrite: true.`,
        { pointerId: id },
      );
    }

    const targetStructureId = input.structureId ?? input.arrayId;
    const wantsNull =
      Boolean(input.isNull) ||
      (!targetStructureId && input.nodeId === null);
    const isCanvasNodeTarget =
      !wantsNull &&
      (targetStructureId === CANVAS_STRUCTURE_ID ||
        (!targetStructureId &&
          Boolean(input.nodeId) &&
          Boolean(this.state.nodes?.[input.nodeId!])) ||
        (Boolean(input.nodeId) &&
          Boolean(this.state.nodes?.[input.nodeId!]) &&
          !this.state.structures[targetStructureId ?? ""]));

    let pointer: DsaPointer;
    if (wantsNull) {
      pointer = {
        id,
        name: trimmedName,
        targetStructureId: CANVAS_STRUCTURE_ID,
        targetKind: "null",
        targetElementId: null,
        targetIndex: null,
        resolvedValue: null,
        bindingMode: input.bindingMode ?? "element",
        placement: input.placement ?? "above",
        color: input.color ?? pickNextPointerColor(this.state),
        updatedAt: Date.now(),
      };
    } else if (isCanvasNodeTarget && input.nodeId) {
      const node = this.state.nodes?.[input.nodeId];
      if (!node) {
        throw new DsaStateError(
          "NODE_NOT_FOUND",
          `Canvas node '${input.nodeId}' was not found.`,
          { nodeId: input.nodeId },
        );
      }
      pointer = {
        id,
        name: trimmedName,
        targetStructureId: CANVAS_STRUCTURE_ID,
        targetKind: "node",
        targetElementId: node.nodeId,
        targetIndex: null,
        resolvedValue: node.value,
        bindingMode: input.bindingMode ?? "element",
        placement: input.placement ?? "above",
        color: input.color ?? pickNextPointerColor(this.state),
        updatedAt: Date.now(),
      };
    } else {
      if (!targetStructureId) {
        throw new DsaStateError(
          "INVALID_INPUT",
          "create_pointer requires 'structureId' (or 'arrayId') or a free-form 'nodeId'.",
        );
      }
      const structure = this.requireStructure(targetStructureId);
      const resolved = this.resolveTargetNodeInStructure(structure, {
        index: input.index,
        nodeId: input.nodeId ?? undefined,
      });

      pointer = {
        id,
        name: trimmedName,
        targetStructureId: structure.id,
        targetKind: "structure",
        targetElementId: resolved.elementId,
        targetIndex: resolved.index,
        resolvedValue: resolved.value,
        bindingMode: input.bindingMode ?? "element",
        placement: input.placement ?? "above",
        color: input.color ?? pickNextPointerColor(this.state),
        updatedAt: Date.now(),
      };
    }

    this.state.pointers[id] = pointer;
    this.bumpVersion();

    return { pointer: cloneValue(this.state.pointers[id]) };
  }

  public movePointer(input: {
    pointerId: string;
    index?: number;
    nodeId?: string | null;
    isNull?: boolean;
    arrayId?: string;
    structureId?: string;
    placement?: PointerPlacement;
  }): {
    pointer: DsaPointer;
  } {
    const pointer = this.findPointer(input.pointerId);
    const requestedStruct = input.structureId ?? input.arrayId;
    const wantsNull =
      Boolean(input.isNull) ||
      (!requestedStruct && input.nodeId === null);
    const isCanvasNode =
      !wantsNull &&
      (requestedStruct === CANVAS_STRUCTURE_ID ||
        (Boolean(input.nodeId) &&
          Boolean(this.state.nodes?.[input.nodeId!]) &&
          !requestedStruct) ||
        (pointer.targetKind === "node" &&
          !requestedStruct &&
          Boolean(input.nodeId)));

    if (wantsNull) {
      pointer.targetStructureId = CANVAS_STRUCTURE_ID;
      pointer.targetKind = "null";
      pointer.targetElementId = null;
      pointer.targetIndex = null;
      pointer.resolvedValue = null;
    } else if (isCanvasNode && input.nodeId) {
      const node = this.state.nodes?.[input.nodeId];
      if (!node) {
        throw new DsaStateError(
          "NODE_NOT_FOUND",
          `Canvas node '${input.nodeId}' was not found.`,
          { nodeId: input.nodeId },
        );
      }
      pointer.targetStructureId = CANVAS_STRUCTURE_ID;
      pointer.targetKind = "node";
      pointer.targetElementId = node.nodeId;
      pointer.targetIndex = null;
      pointer.resolvedValue = node.value;
    } else {
      const targetStructureId = requestedStruct ?? pointer.targetStructureId;
      const structure = this.requireStructure(targetStructureId);
      const resolved = this.resolveTargetNodeInStructure(structure, {
        index: input.index,
        nodeId: input.nodeId ?? undefined,
      });
      pointer.targetStructureId = structure.id;
      pointer.targetKind = "structure";
      pointer.targetElementId = resolved.elementId;
      pointer.targetIndex = resolved.index;
      pointer.resolvedValue = resolved.value;
    }

    if (input.placement) {
      pointer.placement = input.placement;
    }
    pointer.detachedReason = undefined;
    pointer.updatedAt = Date.now();
    this.bumpVersion("pointerMoves");

    return { pointer: cloneValue(this.state.pointers[pointer.id]) };
  }

  public stepPointer(input: {
    pointerId: string;
    direction: PointerStepDirection;
    allowNull?: boolean;
  }): { pointer: DsaPointer } {
    const ptr = stepPointerTarget(
      this.state,
      input.pointerId,
      input.direction,
      { allowNull: input.allowNull },
    );
    this.bumpVersion("pointerMoves");
    return { pointer: cloneValue(this.state.pointers[ptr.id]) };
  }

  public removePointer(input: { pointerId: string }): {
    removedPointer: DsaPointer;
  } {
    const pointer = this.findPointer(input.pointerId);
    const snapshot = cloneValue(pointer);
    delete this.state.pointers[pointer.id];
    this.bumpVersion();

    return { removedPointer: snapshot };
  }

  public updatePointer(input: {
    pointerId: string;
    name?: string;
    arrayId?: string;
    structureId?: string;
    index?: number;
    nodeId?: string | null;
    isNull?: boolean;
    bindingMode?: PointerBindingMode;
    placement?: PointerPlacement;
    color?: string;
  }): {
    pointer: DsaPointer;
  } {
    const pointer = this.findPointer(input.pointerId);
    const requestedStruct = input.structureId ?? input.arrayId;

    if (input.name !== undefined) {
      const nextName = input.name.trim();
      if (!nextName) {
        throw new DsaStateError("INVALID_INPUT", "Pointer name must be non-empty.");
      }
      pointer.name = nextName;
    }
    if (input.bindingMode !== undefined) {
      pointer.bindingMode = input.bindingMode;
    }
    if (input.placement !== undefined) {
      pointer.placement = input.placement;
    }
    if (input.color !== undefined) {
      pointer.color = input.color;
    }

    const wantsNull =
      Boolean(input.isNull) ||
      (!requestedStruct && input.nodeId === null);
    const isCanvasNode =
      !wantsNull &&
      (requestedStruct === CANVAS_STRUCTURE_ID ||
        (Boolean(input.nodeId) &&
          Boolean(this.state.nodes?.[input.nodeId!]) &&
          !requestedStruct) ||
        (!requestedStruct && pointer.targetKind === "node"));

    if (wantsNull) {
      pointer.targetStructureId = CANVAS_STRUCTURE_ID;
      pointer.targetKind = "null";
      pointer.targetElementId = null;
      pointer.targetIndex = null;
      pointer.resolvedValue = null;
      pointer.detachedReason = undefined;
    } else if (
      !requestedStruct &&
      input.nodeId === undefined &&
      input.index === undefined &&
      pointer.targetKind === "null"
    ) {
      // Updating name/color/placement on an intentional null pointer — keep it null
      pointer.detachedReason = undefined;
    } else if (isCanvasNode) {
      const targetNodeId = input.nodeId ?? pointer.targetElementId;
      if (targetNodeId && this.state.nodes?.[targetNodeId]) {
        pointer.targetStructureId = CANVAS_STRUCTURE_ID;
        pointer.targetKind = "node";
        pointer.targetElementId = targetNodeId;
        pointer.resolvedValue = this.state.nodes[targetNodeId].value;
        pointer.detachedReason = undefined;
      }
    } else {
      const targetStructureId = requestedStruct ?? pointer.targetStructureId;
      const structure = this.requireStructure(targetStructureId);
      const indexedLen = this.getIndexedLength(structure);
      const resolved = this.resolveTargetNodeInStructure(
        structure,
        input.nodeId !== undefined || input.index !== undefined
          ? { index: input.index, nodeId: input.nodeId ?? undefined }
          : indexedLen !== null
            ? {
                index:
                  pointer.targetIndex !== null
                    ? Math.min(pointer.targetIndex, Math.max(0, indexedLen - 1))
                    : 0,
              }
            : { nodeId: pointer.targetElementId ?? undefined },
      );
      pointer.targetStructureId = structure.id;
      pointer.targetKind = "structure";
      pointer.targetElementId = resolved.elementId;
      pointer.targetIndex = resolved.index;
      pointer.resolvedValue = resolved.value;
      pointer.detachedReason = undefined;
    }

    pointer.updatedAt = Date.now();
    this.bumpVersion();

    return { pointer: cloneValue(this.state.pointers[pointer.id]) };
  }

  // --------------------------------------------------------------------------
  // Variable Operations (Literal & Reactive Formula Expressions)
  // --------------------------------------------------------------------------

  public createVariable(input: {
    name: string;
    value?: DsaPrimitiveValue;
    expression?: string;
    isAssertion?: boolean;
    isGoal?: boolean;
    label?: string;
    highlight?: DsaHighlightStyle;
    overwrite?: boolean;
  }): {
    variable: DsaVariable;
  } {
    const name = input.name.trim();
    if (!name) {
      throw new DsaStateError(
        "INVALID_VARIABLE_NAME",
        "Variable name must be non-empty.",
      );
    }

    if (this.state.variables[name] && !input.overwrite) {
      throw new DsaStateError(
        "VARIABLE_ALREADY_EXISTS",
        `Variable '${name}' already exists. Use set_variable to update it or pass overwrite: true.`,
        { name },
      );
    }

    const expr =
      typeof input.expression === "string" &&
      normalizeVariableExpression(input.expression).length > 0
        ? normalizeVariableExpression(input.expression)
        : undefined;

    const variable: DsaVariable = {
      id: `var_${slugifyId(name) || name}`,
      name,
      value: expr ? null : (input.value ?? null),
      ...(expr ? { expression: expr, dependencies: [] } : {}),
      ...(input.isGoal ? { isGoal: true } : {}),
      ...(input.isAssertion !== undefined ? { isAssertion: input.isAssertion } : {}),
      label: input.label,
      highlight: input.highlight,
      updatedAt: Date.now(),
    };

    const replacing = !!this.state.variables[name];
    this.state.variables[name] = variable;
    this.bumpVersion(replacing ? "writes" : "extraVariables");

    return { variable: cloneValue(this.state.variables[name]) };
  }

  public setVariable(input: {
    name: string;
    value?: DsaPrimitiveValue;
    expression?: string | null;
    isAssertion?: boolean;
    highlight?: DsaHighlightStyle;
    createIfMissing?: boolean;
  }): {
    variable: DsaVariable;
    created: boolean;
  } {
    const name = input.name.trim();
    const existing = this.state.variables[name];
    if (!existing) {
      if (input.createIfMissing) {
        const res = this.createVariable({
          name,
          value: input.value,
          expression: input.expression ?? undefined,
          isAssertion: input.isAssertion,
          highlight: input.highlight,
        });
        return { variable: res.variable, created: true };
      }
      throw new DsaStateError(
        "VARIABLE_NOT_FOUND",
        `Variable '${name}' was not found. Call create_variable first or pass createIfMissing: true.`,
        {
          name,
          availableVariables: Object.keys(this.state.variables),
        },
      );
    }

    if (input.isAssertion !== undefined) {
      existing.isAssertion = input.isAssertion;
    }

    if (input.expression === null || input.expression === "") {
      delete existing.expression;
      delete existing.dependencies;
      delete existing.evaluationError;
      if (input.value !== undefined) existing.value = input.value;
    } else if (typeof input.expression === "string") {
      existing.expression = normalizeVariableExpression(input.expression);
    } else if (input.value !== undefined) {
      delete existing.expression;
      delete existing.dependencies;
      delete existing.evaluationError;
      existing.value = input.value;
    }

    if (input.highlight !== undefined) {
      existing.highlight = input.highlight;
    }
    existing.updatedAt = Date.now();
    this.bumpVersion("writes");

    return { variable: cloneValue(this.state.variables[name]), created: false };
  }

  public renameVariable(input: { oldName: string; newName: string }): {
    variable: DsaVariable;
  } {
    const oldName = input.oldName.trim();
    const newName = input.newName.trim();
    const existing = this.state.variables[oldName];
    if (!existing) {
      throw new DsaStateError(
        "VARIABLE_NOT_FOUND",
        `Variable '${oldName}' was not found.`,
      );
    }
    if (!newName) {
      throw new DsaStateError(
        "INVALID_VARIABLE_NAME",
        "Variable name must be non-empty.",
      );
    }
    if (oldName !== newName) {
      if (this.state.variables[newName]) {
        throw new DsaStateError(
          "VARIABLE_ALREADY_EXISTS",
          `Variable '${newName}' already exists.`,
        );
      }
      delete this.state.variables[oldName];
      existing.name = newName;
      existing.id = `var_${slugifyId(newName) || newName}`;
      this.state.variables[newName] = existing;
    }
    existing.updatedAt = Date.now();
    this.bumpVersion();
    return { variable: cloneValue(existing) };
  }

  public removeVariable(input: { name: string }): {
    removedVariableName: string;
  } {
    const name = input.name.trim();
    if (!this.state.variables[name]) {
      throw new DsaStateError(
        "VARIABLE_NOT_FOUND",
        `Variable '${name}' was not found.`,
      );
    }
    delete this.state.variables[name];
    this.state.comparisons = this.state.comparisons.filter(
      (cmp) =>
        !(cmp.left.kind === "variable" && cmp.left.variableName === name) &&
        !(cmp.right.kind === "variable" && cmp.right.variableName === name),
    );
    this.bumpVersion();
    return { removedVariableName: name };
  }

  // --------------------------------------------------------------------------
  // Comparison & Highlight Operations
  // --------------------------------------------------------------------------

  private resolveComparisonOperand(
    ref: ComparisonOperandRef,
  ): ComparisonOperandResolved {
    if (ref.kind === "array_element") {
      const array = this.requireArray(ref.arrayId);
      this.validateIndex(array, ref.index, false);
      const el = array.elements[ref.index];
      return {
        kind: "array_element",
        arrayId: array.id,
        elementId: el.elementId,
        index: ref.index,
        value: el.value,
        displayLabel: `${array.label || array.id}[${ref.index}]`,
      };
    }

    if (ref.kind === "structure_node") {
      const structure = this.requireStructure(ref.structureId);
      const resolved = this.resolveTargetNodeInStructure(structure, {
        nodeId: ref.nodeId,
        index: ref.index,
      });
      return {
        kind: "structure_node",
        structureId: structure.id,
        elementId: resolved.elementId,
        index: resolved.index,
        value: resolved.value,
        displayLabel: resolved.displayLabel,
      };
    }

    const variable = this.state.variables[ref.variableName];
    if (!variable) {
      throw new DsaStateError(
        "VARIABLE_NOT_FOUND",
        `Variable '${ref.variableName}' was not found for comparison.`,
        {
          variableName: ref.variableName,
          availableVariables: Object.keys(this.state.variables),
        },
      );
    }

    return {
      kind: "variable",
      variableName: variable.name,
      value: variable.value,
      displayLabel: variable.name,
    };
  }

  public compareElements(input: {
    left: ComparisonOperandRef;
    right: ComparisonOperandRef;
    operator?: ComparisonOperator;
    label?: string;
    highlightOperands?: boolean;
    append?: boolean;
  }): {
    comparison: DsaComparison;
  } {
    const left = this.resolveComparisonOperand(input.left);
    const right = this.resolveComparisonOperand(input.right);
    const relation = comparePrimitiveValues(left.value, right.value);
    const result = input.operator
      ? evaluateOperator(relation, input.operator)
      : undefined;

    const opText = input.operator ?? relation;
    const resultSuffix = result !== undefined ? ` -> ${result}` : "";
    const summary = `${left.displayLabel} (${String(left.value)}) ${opText} ${right.displayLabel} (${String(right.value)})${resultSuffix}`;

    this.comparisonSeq += 1;
    const comparison: DsaComparison = {
      id: `cmp_${this.comparisonSeq}`,
      left,
      right,
      operator: input.operator,
      relation,
      result,
      label: input.label,
      summary,
      createdAt: Date.now(),
    };

    if (input.append) {
      this.state.comparisons.push(comparison);
    } else {
      this.state.comparisons = [comparison];
    }

    if (input.highlightOperands !== false) {
      if (left.kind === "array_element") {
        this.state.highlights[left.elementId] = {
          id: left.elementId,
          structureId: left.arrayId,
          elementId: left.elementId,
          index: left.index,
          style: "compare",
          label: input.label,
        };
      } else if (left.kind === "structure_node") {
        this.state.highlights[left.elementId] = {
          id: left.elementId,
          structureId: left.structureId,
          elementId: left.elementId,
          index: left.index,
          style: "compare",
          label: input.label,
        };
      }
      if (right.kind === "array_element") {
        this.state.highlights[right.elementId] = {
          id: right.elementId,
          structureId: right.arrayId,
          elementId: right.elementId,
          index: right.index,
          style: "compare",
          label: input.label,
        };
      } else if (right.kind === "structure_node") {
        this.state.highlights[right.elementId] = {
          id: right.elementId,
          structureId: right.structureId,
          elementId: right.elementId,
          index: right.index,
          style: "compare",
          label: input.label,
        };
      }
    }

    this.bumpVersion("comparisons");
    return { comparison: cloneValue(comparison) };
  }

  public highlightElements(input: {
    arrayId?: string;
    structureId?: string;
    indices?: number[];
    nodeIds?: string[];
    style?: DsaHighlightStyle;
    label?: string;
    replace?: boolean;
  }): {
    highlights: DsaHighlight[];
  } {
    const targetId = input.structureId ?? input.arrayId;
    if (
      targetId === CANVAS_STRUCTURE_ID ||
      (!targetId && Array.isArray(input.nodeIds) && input.nodeIds.length > 0)
    ) {
      const nodeIds = input.nodeIds ?? [];
      if (nodeIds.length === 0) {
        throw new DsaStateError(
          "INVALID_INDICES",
          "highlight_elements requires a non-empty 'nodeIds' array for canvas nodes.",
        );
      }
      if (input.replace) {
        for (const [hlId, hl] of Object.entries(this.state.highlights)) {
          if (hl.structureId === CANVAS_STRUCTURE_ID) {
            delete this.state.highlights[hlId];
          }
        }
      }
      const style = input.style ?? "current";
      const updated: DsaHighlight[] = [];
      for (const nid of nodeIds) {
        if (!this.state.nodes?.[nid]) continue;
        const highlight: DsaHighlight = {
          id: nid,
          structureId: CANVAS_STRUCTURE_ID,
          elementId: nid,
          index: null,
          style,
          label: input.label,
        };
        this.state.highlights[nid] = highlight;
        updated.push(highlight);
      }
      this.bumpVersion();
      return { highlights: cloneValue(updated) };
    }
    if (!targetId) {
      throw new DsaStateError(
        "INVALID_INPUT",
        "highlight_elements requires 'structureId' (or 'arrayId').",
      );
    }
    const structure = this.requireStructure(targetId);

    const targets: Array<{ elementId: string; index: number | null }> = [];
    if (Array.isArray(input.nodeIds) && input.nodeIds.length > 0) {
      for (const nid of input.nodeIds) {
        const res = this.resolveTargetNodeInStructure(structure, { nodeId: nid });
        targets.push({ elementId: res.elementId, index: res.index });
      }
    }
    if (Array.isArray(input.indices) && input.indices.length > 0) {
      for (const idx of input.indices) {
        const res = this.resolveTargetNodeInStructure(structure, { index: idx });
        targets.push({ elementId: res.elementId, index: res.index });
      }
    }

    if (targets.length === 0) {
      throw new DsaStateError(
        "INVALID_INDICES",
        "highlight_elements requires a non-empty 'indices' or 'nodeIds' array.",
      );
    }

    if (input.replace) {
      for (const [hlId, hl] of Object.entries(this.state.highlights)) {
        if (hl.structureId === structure.id) {
          delete this.state.highlights[hlId];
        }
      }
    }

    const style = input.style ?? "current";
    const updated: DsaHighlight[] = [];
    for (const t of targets) {
      const highlight: DsaHighlight = {
        id: t.elementId,
        structureId: structure.id,
        elementId: t.elementId,
        index: t.index,
        style,
        label: input.label,
      };
      this.state.highlights[t.elementId] = highlight;
      updated.push(cloneValue(highlight));
    }

    this.bumpVersion();
    return { highlights: updated };
  }

  public clearHighlights(input?: {
    arrayId?: string;
    structureId?: string;
    elementIds?: string[];
    clearComparisons?: boolean;
  }): {
    clearedHighlights: number;
    clearedComparisons: number;
  } {
    let clearedHighlights = 0;
    const targetId = input?.structureId ?? input?.arrayId;
    if (Array.isArray(input?.elementIds) && input.elementIds.length > 0) {
      for (const eid of input.elementIds) {
        if (this.state.highlights[eid]) {
          delete this.state.highlights[eid];
          clearedHighlights += 1;
        }
      }
    } else if (targetId === CANVAS_STRUCTURE_ID) {
      for (const [hlId, hl] of Object.entries(this.state.highlights)) {
        if (hl.structureId === CANVAS_STRUCTURE_ID) {
          delete this.state.highlights[hlId];
          clearedHighlights += 1;
        }
      }
    } else if (targetId) {
      const structure = this.requireStructure(targetId);
      for (const [hlId, hl] of Object.entries(this.state.highlights)) {
        if (hl.structureId === structure.id) {
          delete this.state.highlights[hlId];
          clearedHighlights += 1;
        }
      }
      if (structure.kind === "graph") {
        for (const edge of structure.edges) {
          if (edge.highlight) {
            delete edge.highlight;
            clearedHighlights += 1;
          }
        }
      }
    } else {
      clearedHighlights = Object.keys(this.state.highlights).length;
      this.state.highlights = {};
      for (const struct of Object.values(this.state.structures)) {
        if (struct.kind === "graph") {
          for (const edge of struct.edges) {
            if (edge.highlight) {
              delete edge.highlight;
              clearedHighlights += 1;
            }
          }
        }
      }
    }

    let clearedComparisons = 0;
    if (input?.clearComparisons !== false) {
      clearedComparisons = this.state.comparisons.length;
      this.state.comparisons = [];
    }

    if (clearedHighlights > 0 || clearedComparisons > 0) {
      this.bumpVersion();
    }

    return { clearedHighlights, clearedComparisons };
  }

  // --------------------------------------------------------------------------
  // Inspection & Listing
  // --------------------------------------------------------------------------

  public listStructures(): {
    notebookId: string;
    pageId: string;
    version: number;
    structures: Array<{
      id: string;
      kind: DsaStructure["kind"];
      label?: string;
      length: number;
      values: DsaPrimitiveValue[];
      doubly?: boolean;
      variant?: "binary" | "bst";
      directed?: boolean;
      weighted?: boolean;
      edgeCount?: number;
    }>;
    pointers: Array<{
      id: string;
      name: string;
      targetStructureId: string;
      targetElementId: string | null;
      targetIndex: number | null;
      bindingMode: PointerBindingMode;
      detachedReason?: string;
    }>;
    variables: Array<{
      name: string;
      value: DsaPrimitiveValue;
    }>;
  } {
    return {
      notebookId: this.state.notebookId,
      pageId: this.state.pageId,
      version: this.state.version,
      structures: Object.values(this.state.structures).map((s) => {
        switch (s.kind) {
          case "array":
            return {
              id: s.id,
              kind: s.kind,
              label: s.label,
              length: s.elements.length,
              values: s.elements.map((e) => e.value),
            };
          case "linked_list":
            return {
              id: s.id,
              kind: s.kind,
              label: s.label,
              length: s.nodes.length,
              values: s.nodes.map((n) => n.value),
              doubly: s.doubly,
            };
          case "stack":
          case "queue":
            return {
              id: s.id,
              kind: s.kind,
              label: s.label,
              length: s.items.length,
              values: s.items.map((it) => it.value),
            };
          case "tree": {
            const ordered = this.collectTreeLevelOrder(s);
            return {
              id: s.id,
              kind: s.kind,
              label: s.label,
              length: Object.keys(s.nodes).length,
              values: ordered.map((n) => n.value),
              variant: s.variant,
            };
          }
          case "graph": {
            const nodeList = Object.values(s.nodes);
            return {
              id: s.id,
              kind: s.kind,
              label: s.label,
              length: nodeList.length,
              values: nodeList.map((n) => n.label),
              directed: s.directed,
              weighted: s.weighted,
              edgeCount: s.edges.length,
            };
          }
          case "trie": {
            const nodeList = Object.values(s.nodes);
            return {
              id: s.id,
              kind: s.kind,
              label: s.label,
              length: nodeList.length,
              values: nodeList.map((n) => n.char || "root"),
            };
          }
          case "dp_table": {
            return {
              id: s.id,
              kind: s.kind,
              label: s.label,
              length: s.rows * s.cols,
              values: s.cells.flat().map((c) => c.value),
            };
          }
          case "hashmap": {
            return {
              id: s.id,
              kind: s.kind,
              label: s.label,
              length: s.entries.length,
              values: s.entries.map((e) =>
                s.variant === "set" ? e.key : `${e.key}:${e.value}`,
              ),
            };
          }
          case "call_stack": {
            return {
              id: s.id,
              kind: s.kind,
              label: s.label,
              length: s.frames.length,
              values: s.frames.map((f) => `${f.fnName}(${f.argsSummary})`),
            };
          }
        }
      }),
      pointers: Object.values(this.state.pointers).map((p) => ({
        id: p.id,
        name: p.name,
        targetStructureId: p.targetStructureId,
        targetElementId: p.targetElementId,
        targetIndex: p.targetIndex,
        bindingMode: p.bindingMode,
        detachedReason: p.detachedReason,
      })),
      variables: Object.values(this.state.variables).map((v) => ({
        name: v.name,
        value: v.value,
      })),
    };
  }

  public getCanvasState(): DsaNotebookState {
    return this.getSnapshot();
  }

  // --------------------------------------------------------------------------
  // Manual Browser Canvas Synchronization (Human -> Canonical State)
  // --------------------------------------------------------------------------

  private removeStructureDependents(structureId: string): void {
    if (this.state.bundleOrigins) delete this.state.bundleOrigins[structureId];
    for (const [ptrId, ptr] of Object.entries(this.state.pointers)) {
      if (ptr.targetStructureId === structureId) {
        delete this.state.pointers[ptrId];
      }
    }
    for (const [hlId, hl] of Object.entries(this.state.highlights)) {
      if (hl.structureId === structureId) {
        delete this.state.highlights[hlId];
      }
    }
    this.state.comparisons = this.state.comparisons.filter((cmp) => {
      const leftMatches =
        (cmp.left.kind === "array_element" && cmp.left.arrayId === structureId) ||
        (cmp.left.kind === "structure_node" && cmp.left.structureId === structureId);
      const rightMatches =
        (cmp.right.kind === "array_element" && cmp.right.arrayId === structureId) ||
        (cmp.right.kind === "structure_node" && cmp.right.structureId === structureId);
      return !leftMatches && !rightMatches;
    });
  }

  public applyUserCanvasSync(payload: UserCanvasSyncPayload): {
    semanticChanged: boolean;
    state: DsaNotebookState;
  } {
    let semanticChanged = false;

    if (payload.deletedStructureIds) {
      for (const structureId of payload.deletedStructureIds) {
        if (this.state.structures[structureId]) {
          delete this.state.structures[structureId];
          this.removeStructureDependents(structureId);
          semanticChanged = true;
        }
      }
    }

    if (payload.deletedPointerIds) {
      for (const pointerId of payload.deletedPointerIds) {
        if (this.state.pointers[pointerId]) {
          delete this.state.pointers[pointerId];
          semanticChanged = true;
        }
      }
    }

    if (payload.deletedVariableNames) {
      for (const varName of payload.deletedVariableNames) {
        if (this.state.variables[varName]) {
          delete this.state.variables[varName];
          semanticChanged = true;
        }
      }
    }

    if (payload.elementValueEdits) {
      for (const edit of payload.elementValueEdits) {
        const structureId = edit.structureId ?? edit.arrayId;
        if (!structureId) continue;
        const struct = this.state.structures[structureId];
        if (!struct) continue;

        switch (struct.kind) {
          case "array": {
            const target =
              struct.elements.find((e) => e.elementId === edit.elementId) ??
              (edit.index !== undefined ? struct.elements[edit.index] : undefined);
            if (!target) continue;
            const nextVal = parseEditedPrimitive(edit.value, target.value);
            if (nextVal !== target.value) {
              target.value = nextVal;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "linked_list": {
            const target =
              struct.nodes.find((n) => n.nodeId === edit.elementId) ??
              (edit.index !== undefined ? struct.nodes[edit.index] : undefined);
            if (!target) continue;
            const nextVal = parseEditedPrimitive(edit.value, target.value);
            if (nextVal !== target.value) {
              target.value = nextVal;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "stack":
          case "queue": {
            const target =
              struct.items.find((it) => it.elementId === edit.elementId) ??
              (edit.index !== undefined ? struct.items[edit.index] : undefined);
            if (!target) continue;
            const nextVal = parseEditedPrimitive(edit.value, target.value);
            if (nextVal !== target.value) {
              target.value = nextVal;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "tree": {
            const target = struct.nodes[edit.elementId];
            if (!target) continue;
            const nextVal = parseEditedPrimitive(edit.value, target.value);
            if (nextVal !== target.value) {
              target.value = nextVal;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "graph": {
            const target = struct.nodes[edit.elementId];
            if (!target) continue;
            const nextLabel = edit.value.replace(/\r?\n/g, "").trim();
            if (nextLabel && nextLabel !== target.label) {
              target.label = nextLabel;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "trie": {
            const target = struct.nodes[edit.elementId];
            if (!target) continue;
            const nextChar = edit.value.replace(/\r?\n/g, "").trim();
            if (nextChar !== target.char) {
              target.char = nextChar;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "dp_table": {
            const target =
              (edit.row !== undefined && edit.col !== undefined
                ? struct.cells[edit.row]?.[edit.col]
                : undefined) ??
              struct.cells.flat().find((c) => c.elementId === edit.elementId);
            if (!target) continue;
            const nextVal = parseEditedPrimitive(edit.value, target.value);
            if (nextVal !== target.value) {
              target.value = nextVal;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "hashmap": {
            const target = struct.entries.find((e) => e.entryId === edit.elementId);
            if (!target) continue;
            const nextVal = parseEditedPrimitive(edit.value, target.value);
            if (nextVal !== target.value) {
              target.value = nextVal;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "call_stack":
            break;
        }
      }
    }

    if (payload.deletedNodeIds) {
      for (const nodeId of payload.deletedNodeIds) {
        if (this.state.nodes?.[nodeId]) {
          removeFreeformNode(this.state, { nodeId });
          semanticChanged = true;
        }
      }
    }

    if (payload.deletedEdgeIds) {
      for (const edgeId of payload.deletedEdgeIds) {
        if (this.state.edges?.[edgeId]) {
          delete this.state.edges[edgeId];
          semanticChanged = true;
        }
      }
    }

    if (payload.nodePositionEdits) {
      for (const edit of payload.nodePositionEdits) {
        const node = this.state.nodes?.[edit.nodeId];
        if (!node) continue;
        const nx = Math.round(edit.x);
        const ny = Math.round(edit.y);
        if (node.x !== nx || node.y !== ny) {
          node.x = nx;
          node.y = ny;
          node.updatedAt = Date.now();
          semanticChanged = true;
        }
      }
    }

    if (payload.nodeValueEdits) {
      for (const edit of payload.nodeValueEdits) {
        const node = this.state.nodes?.[edit.nodeId];
        if (!node) continue;
        const nextVal = parseEditedPrimitive(edit.value, node.value);
        if (nextVal !== node.value) {
          node.value = nextVal;
          if (node.kind === "graph_vertex" || node.kind === "trie_node") {
            node.label = String(nextVal ?? "");
          }
          node.updatedAt = Date.now();
          this.count("writes");
          semanticChanged = true;
        }
      }
    }

    if (payload.pointerMoves) {
      for (const mv of payload.pointerMoves) {
        const ptr = this.state.pointers[mv.pointerId];
        if (!ptr) continue;
        if (mv.targetKind === "null") {
          ptr.targetStructureId = CANVAS_STRUCTURE_ID;
          ptr.targetKind = "null";
          ptr.targetElementId = null;
          ptr.targetIndex = null;
          ptr.resolvedValue = null;
          ptr.detachedReason = undefined;
          ptr.updatedAt = Date.now();
          this.count("pointerMoves");
          semanticChanged = true;
        } else if (mv.targetKind === "node" && mv.elementId && this.state.nodes?.[mv.elementId]) {
          const targetNode = this.state.nodes[mv.elementId];
          ptr.targetStructureId = CANVAS_STRUCTURE_ID;
          ptr.targetKind = "node";
          ptr.targetElementId = targetNode.nodeId;
          ptr.targetIndex = null;
          ptr.resolvedValue = targetNode.value;
          ptr.detachedReason = undefined;
          ptr.updatedAt = Date.now();
          this.count("pointerMoves");
          semanticChanged = true;
        } else if (mv.targetKind === "structure" && mv.structureId && this.state.structures[mv.structureId]) {
          const s = this.state.structures[mv.structureId];
          try {
            const resolved = this.resolveTargetNodeInStructure(s, {
              index: mv.index ?? undefined,
              nodeId: mv.elementId ?? undefined,
            });
            ptr.targetStructureId = s.id;
            ptr.targetKind = "structure";
            ptr.targetElementId = resolved.elementId;
            ptr.targetIndex = resolved.index;
            ptr.resolvedValue = resolved.value;
            ptr.detachedReason = undefined;
            ptr.updatedAt = Date.now();
            this.count("pointerMoves");
            semanticChanged = true;
          } catch {
            // Ignore out-of-bounds drag target
          }
        }
      }
    }

    if (payload.structureLabelEdits) {
      for (const edit of payload.structureLabelEdits) {
        const struct = this.state.structures[edit.structureId];
        const nextLabel = edit.label.trim();
        if (!struct || !nextLabel) continue;
        if (struct.label !== nextLabel) {
          struct.label = nextLabel;
          struct.updatedAt = Date.now();
          semanticChanged = true;
        }
      }
    }

    if (payload.variableValueEdits) {
      for (const edit of payload.variableValueEdits) {
        const variable = this.state.variables[edit.name];
        if (!variable) continue;
        const raw = edit.value.trim();
        const lower = raw.toLowerCase();
        const isQuoted =
          (raw.startsWith('"') && raw.endsWith('"')) ||
          (raw.startsWith("'") && raw.endsWith("'"));
        const isLiteral =
          lower === "" ||
          lower === "null" ||
          lower === "true" ||
          lower === "false" ||
          /^-?\d+(\.\d+)?$/.test(raw) ||
          isQuoted;
        const startsWithEq = raw.startsWith("=") && !raw.startsWith("==");
        const looksFormula =
          startsWithEq ||
          (!isLiteral &&
            (/[+\-*/%<>!=&|?:()[\].]/.test(raw) ||
              (Boolean(
                this.state.pointers[raw] ||
                  Object.values(this.state.pointers).some((p) => p.name === raw) ||
                  this.state.structures[raw] ||
                  Object.values(this.state.structures).some(
                    (s) => s.label === raw,
                  ) ||
                  this.state.variables[raw],
              ))));
        if (looksFormula) {
          const expr = normalizeVariableExpression(raw);
          if (expr && variable.expression !== expr) {
            variable.expression = expr;
            variable.dependencies = [];
            delete variable.evaluationError;
            variable.updatedAt = Date.now();
            this.count("writes");
            semanticChanged = true;
          }
        } else {
          const nextVal = parseEditedPrimitive(edit.value, variable.value);
          if (variable.expression || nextVal !== variable.value) {
            delete variable.expression;
            delete variable.dependencies;
            delete variable.evaluationError;
            variable.value = nextVal;
            variable.updatedAt = Date.now();
            this.count("writes");
            semanticChanged = true;
          }
        }
      }
    }

    if (payload.userAnnotations !== undefined) {
      const prevJson = JSON.stringify(this.state.userAnnotations);
      const nextJson = JSON.stringify(payload.userAnnotations);
      if (prevJson !== nextJson) {
        this.state.userAnnotations = cloneValue(payload.userAnnotations);
        semanticChanged = true;
      }
    }

    if (payload.selection !== undefined) {
      const prevSel = JSON.stringify(this.state.selection);
      const nextSel = JSON.stringify(payload.selection);
      if (prevSel !== nextSel) {
        this.state.selection = cloneValue(payload.selection);
        semanticChanged = true;
      }
    }

    if (semanticChanged) {
      this.bumpVersion();
    }

    return {
      semanticChanged,
      state: this.getSnapshot(),
    };
  }

  // --------------------------------------------------------------------------
  // Projection to Existing SemanticWorld Model (codenora-app/ai/semantic-world)
  // --------------------------------------------------------------------------

  public projectToSemanticState(): SemanticState {
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    for (const struct of Object.values(this.state.structures)) {
      switch (struct.kind) {
        case "array": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              "ArrayContainer",
              struct.label || struct.id,
              { length: struct.elements.length },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const el of struct.elements) {
            const hl = this.state.highlights[el.elementId];
            entities.set(
              el.elementId,
              createSemanticEntity(
                el.elementId,
                "ArrayElement",
                String(el.value),
                {
                  index: el.index,
                  containerId: struct.id,
                  highlight: hl?.style,
                },
                {
                  value: el.value,
                  state: hl?.style,
                  semanticRole: "VALUE",
                },
              ),
            );
            relationships.set(
              `contains_${struct.id}_${el.elementId}`,
              createSemanticRelationship(
                `contains_${struct.id}_${el.elementId}`,
                struct.id,
                el.elementId,
                "contains",
              ),
            );
          }
          break;
        }
        case "linked_list": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              "LinkedListContainer",
              struct.label || struct.id,
              { length: struct.nodes.length, doubly: struct.doubly },
              { semanticRole: "CONTAINER" },
            ),
          );
          struct.nodes.forEach((node, idx) => {
            const hl = this.state.highlights[node.nodeId];
            entities.set(
              node.nodeId,
              createSemanticEntity(
                node.nodeId,
                "LinkedListNode",
                String(node.value),
                { index: idx, containerId: struct.id, highlight: hl?.style },
                { value: node.value, state: hl?.style, semanticRole: "VALUE" },
              ),
            );
            relationships.set(
              `contains_${struct.id}_${node.nodeId}`,
              createSemanticRelationship(
                `contains_${struct.id}_${node.nodeId}`,
                struct.id,
                node.nodeId,
                "contains",
              ),
            );
            if (node.nextId) {
              relationships.set(
                `next_${node.nodeId}_${node.nextId}`,
                createSemanticRelationship(
                  `next_${node.nodeId}_${node.nextId}`,
                  node.nodeId,
                  node.nextId,
                  "points-to",
                ),
              );
            }
          });
          break;
        }
        case "stack":
        case "queue": {
          const typeName = struct.kind === "stack" ? "StackContainer" : "QueueContainer";
          const itemType = struct.kind === "stack" ? "StackItem" : "QueueItem";
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              typeName,
              struct.label || struct.id,
              { length: struct.items.length, capacity: struct.capacity },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const it of struct.items) {
            const hl = this.state.highlights[it.elementId];
            entities.set(
              it.elementId,
              createSemanticEntity(
                it.elementId,
                itemType,
                String(it.value),
                { index: it.index, containerId: struct.id, highlight: hl?.style },
                { value: it.value, state: hl?.style, semanticRole: "VALUE" },
              ),
            );
            relationships.set(
              `contains_${struct.id}_${it.elementId}`,
              createSemanticRelationship(
                `contains_${struct.id}_${it.elementId}`,
                struct.id,
                it.elementId,
                "contains",
              ),
            );
          }
          break;
        }
        case "tree": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              "TreeContainer",
              struct.label || struct.id,
              { variant: struct.variant, nodeCount: Object.keys(struct.nodes).length },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const node of Object.values(struct.nodes)) {
            const hl = this.state.highlights[node.nodeId];
            entities.set(
              node.nodeId,
              createSemanticEntity(
                node.nodeId,
                "TreeNode",
                String(node.value),
                { containerId: struct.id, highlight: hl?.style },
                { value: node.value, state: hl?.style, semanticRole: "STATE_NODE" },
              ),
            );
            relationships.set(
              `contains_${struct.id}_${node.nodeId}`,
              createSemanticRelationship(
                `contains_${struct.id}_${node.nodeId}`,
                struct.id,
                node.nodeId,
                "contains",
              ),
            );
            if (node.leftId) {
              relationships.set(
                `left_${node.nodeId}_${node.leftId}`,
                createSemanticRelationship(
                  `left_${node.nodeId}_${node.leftId}`,
                  node.nodeId,
                  node.leftId,
                  "parent-child",
                ),
              );
            }
            if (node.rightId) {
              relationships.set(
                `right_${node.nodeId}_${node.rightId}`,
                createSemanticRelationship(
                  `right_${node.nodeId}_${node.rightId}`,
                  node.nodeId,
                  node.rightId,
                  "parent-child",
                ),
              );
            }
          }
          break;
        }
        case "graph": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              "GraphContainer",
              struct.label || struct.id,
              {
                directed: struct.directed,
                weighted: struct.weighted,
                nodeCount: Object.keys(struct.nodes).length,
                edgeCount: struct.edges.length,
              },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const node of Object.values(struct.nodes)) {
            const hl = this.state.highlights[node.nodeId];
            entities.set(
              node.nodeId,
              createSemanticEntity(
                node.nodeId,
                "GraphNode",
                node.label,
                { containerId: struct.id, highlight: hl?.style },
                {
                  value: node.value ?? node.label,
                  state: hl?.style,
                  semanticRole: "STATE_NODE",
                },
              ),
            );
            relationships.set(
              `contains_${struct.id}_${node.nodeId}`,
              createSemanticRelationship(
                `contains_${struct.id}_${node.nodeId}`,
                struct.id,
                node.nodeId,
                "contains",
              ),
            );
          }
          for (const edge of struct.edges) {
            relationships.set(
              edge.edgeId,
              createSemanticRelationship(
                edge.edgeId,
                edge.from,
                edge.to,
                "connects",
              ),
            );
          }
          break;
        }
        case "trie": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              "TrieContainer",
              struct.label || struct.id,
              { nodeCount: Object.keys(struct.nodes).length },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const node of Object.values(struct.nodes)) {
            entities.set(
              node.nodeId,
              createSemanticEntity(
                node.nodeId,
                "TrieNode",
                node.char || "root",
                { containerId: struct.id, isEnd: node.isEnd },
                { value: node.char, semanticRole: "STATE_NODE" },
              ),
            );
            for (const cid of Object.values(node.children)) {
              relationships.set(
                `trie_${node.nodeId}_${cid}`,
                createSemanticRelationship(`trie_${node.nodeId}_${cid}`, node.nodeId, cid, "parent-child"),
              );
            }
          }
          break;
        }
        case "dp_table": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              "DpTableContainer",
              struct.label || struct.id,
              { rows: struct.rows, cols: struct.cols },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const cell of struct.cells.flat()) {
            entities.set(
              cell.elementId,
              createSemanticEntity(
                cell.elementId,
                "DpCell",
                String(cell.value),
                { containerId: struct.id, row: cell.row, col: cell.col },
                { value: cell.value, semanticRole: "VALUE" },
              ),
            );
          }
          break;
        }
        case "hashmap": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              struct.variant === "set" ? "HashSetContainer" : "HashMapContainer",
              struct.label || struct.id,
              { length: struct.entries.length, variant: struct.variant },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const entry of struct.entries) {
            entities.set(
              entry.entryId,
              createSemanticEntity(
                entry.entryId,
                "HashMapEntry",
                struct.variant === "set"
                  ? entry.key
                  : `${entry.key}: ${String(entry.value)}`,
                { containerId: struct.id, key: entry.key },
                { value: entry.value, semanticRole: "VALUE" },
              ),
            );
          }
          break;
        }
        case "call_stack": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              "CallStackContainer",
              struct.label || struct.id,
              { depth: struct.frames.length },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const frame of struct.frames) {
            entities.set(
              frame.frameId,
              createSemanticEntity(
                frame.frameId,
                "CallStackFrame",
                `${frame.fnName}(${frame.argsSummary})`,
                { containerId: struct.id, status: frame.status },
                { value: frame.returnValue ?? null, semanticRole: "STATE_NODE" },
              ),
            );
          }
          break;
        }
      }
    }

    for (const node of Object.values(this.state.nodes ?? {})) {
      entities.set(
        node.nodeId,
        createSemanticEntity(
          node.nodeId,
          `CanvasNode:${node.kind}`,
          node.label ?? String(node.value),
          { x: node.x, y: node.y, kind: node.kind },
          { value: node.value, semanticRole: "STATE_NODE" },
        ),
      );
      for (const [field, targetId] of Object.entries(node.fields ?? {})) {
        if (targetId) {
          relationships.set(
            `field_${node.nodeId}_${field}_${targetId}`,
            createSemanticRelationship(
              `field_${node.nodeId}_${field}_${targetId}`,
              node.nodeId,
              targetId,
              field,
            ),
          );
        }
      }
    }
    for (const edge of Object.values(this.state.edges ?? {})) {
      relationships.set(
        edge.edgeId,
        createSemanticRelationship(edge.edgeId, edge.fromNodeId, edge.toNodeId, "connects"),
      );
    }

    for (const ptr of Object.values(this.state.pointers)) {
      entities.set(
        ptr.id,
        createSemanticEntity(
          ptr.id,
          "Pointer",
          ptr.name,
          {
            bindingMode: ptr.bindingMode,
            targetStructureId: ptr.targetStructureId,
            targetIndex: ptr.targetIndex ?? undefined,
          },
          {
            value: ptr.targetIndex,
            state: ptr.detachedReason ? "detached" : "bound",
            semanticRole: "REFERENCE",
          },
        ),
      );
      if (ptr.targetElementId) {
        relationships.set(
          `points_${ptr.id}_${ptr.targetElementId}`,
          createSemanticRelationship(
            `points_${ptr.id}_${ptr.targetElementId}`,
            ptr.id,
            ptr.targetElementId,
            "points-to",
          ),
        );
      }
    }

    for (const variable of Object.values(this.state.variables)) {
      entities.set(
        variable.id,
        createSemanticEntity(
          variable.id,
          "Variable",
          `${variable.name} = ${String(variable.value)}`,
          { highlight: variable.highlight },
          {
            value: variable.value,
            semanticRole: "VARIABLE",
          },
        ),
      );
    }

    return createSemanticState(this.state.version, `dsa-state-${this.state.version}`, {
      name: `Notebook ${this.state.notebookId}`,
      entities,
      relationships,
      observations: this.state.comparisons.map((c) => c.summary),
    });
  }
}

// ============================================================================
// Shared Mutation Dispatcher (used by both DsaBridgeHub & useDsaMcpBridge)
// ============================================================================

export function executeDsaMutation(
  engine: DsaStateEngine,
  toolName: string,
  args: Record<string, unknown>,
): Record<string, unknown> | null {
  switch (toolName) {
    case "linked_list_relink":
    case "tree_view":
    case "graph_traversal":
    case "dp_explain":
    case "recursion_view":
      return engine.configureGuide(toolName,args);
    case "duplicate_bundle":
      return engine.duplicateBundle(args.copies as Parameters<DsaStateEngine["duplicateBundle"]>[0]);
    case "reset_operations": return engine.resetOperations();
    // Array
    case "create_array":
      return engine.createArray({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        values: (args.values as DsaPrimitiveValue[]) ?? [10, 20, 30],
        overwrite: args.overwrite as boolean | undefined,
      });
    case "update_array_element":
      return engine.updateArrayElement({
        arrayId: args.arrayId as string,
        index: args.index as number,
        value: args.value as DsaPrimitiveValue,
      });
    case "set_array_values":
      return engine.setArrayValues({
        arrayId: args.arrayId as string,
        values: args.values as DsaPrimitiveValue[],
      });
    case "insert_element":
      return engine.insertElement({
        arrayId: args.arrayId as string,
        index: args.index as number,
        value: args.value as DsaPrimitiveValue,
      });
    case "remove_element":
      return engine.removeElement({
        arrayId: args.arrayId as string,
        index: args.index as number,
      });
    case "swap_elements":
      return engine.swapElements({
        arrayId: args.arrayId as string,
        indexA: args.indexA as number,
        indexB: args.indexB as number,
      });
    case "rename_array":
      return engine.renameArray({
        arrayId: args.arrayId as string,
        label: args.label as string,
      });
    case "duplicate_array":
      return engine.duplicateArray({
        arrayId: args.arrayId as string,
        newId: args.newId as string | undefined,
        label: args.label as string | undefined,
      });
    case "remove_array":
      return engine.removeArray({
        arrayId: args.arrayId as string,
      });

    // Generic structure operations
    case "rename_structure":
      return engine.renameStructure({
        structureId: args.structureId as string,
        label: args.label as string,
      });
    case "duplicate_structure":
      return engine.duplicateStructure({
        structureId: args.structureId as string,
        newId: args.newId as string | undefined,
        label: args.label as string | undefined,
      });
    case "remove_structure":
      return engine.removeStructure({
        structureId: args.structureId as string,
      });

    // Linked List
    case "create_linked_list":
      return engine.createLinkedList({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        values: args.values as DsaPrimitiveValue[] | undefined,
        doubly: args.doubly as boolean | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "linked_list_insert":
      return engine.linkedListInsert({
        listId: args.listId as string,
        value: args.value as DsaPrimitiveValue,
        position: args.position as "head" | "tail" | "index" | undefined,
        index: args.index as number | undefined,
      });
    case "linked_list_remove":
      return engine.linkedListRemove({
        listId: args.listId as string,
        nodeId: args.nodeId as string | undefined,
        index: args.index as number | undefined,
        position: args.position as "head" | "tail" | "index" | undefined,
      });
    case "linked_list_update_node":
      return engine.linkedListUpdateNode({
        listId: args.listId as string,
        nodeId: args.nodeId as string | undefined,
        index: args.index as number | undefined,
        value: args.value as DsaPrimitiveValue,
      });
    case "linked_list_reverse":
      return engine.linkedListReverse({
        listId: args.listId as string,
      });

    // Stack
    case "create_stack":
      return engine.createStack({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        values: args.values as DsaPrimitiveValue[] | undefined,
        capacity: args.capacity as number | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "stack_push":
      return engine.stackPush({
        arrayIndex:args.arrayIndex as number|undefined,
        stackId: args.stackId as string,
        value: args.value as DsaPrimitiveValue,
      });
    case "stack_pop":
      return engine.stackPop({
        stackId: args.stackId as string,
      });
    case "stack_peek":
      return engine.stackPeek({
        stackId: args.stackId as string,
        highlightStyle: args.highlightStyle as DsaHighlightStyle | undefined,
      });

    // Queue
    case "create_queue":
      return engine.createQueue({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        values: args.values as DsaPrimitiveValue[] | undefined,
        capacity: args.capacity as number | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "queue_enqueue":
      return engine.queueEnqueue({
        arrayIndex:args.arrayIndex as number|undefined,
        queueId: args.queueId as string,
        value: args.value as DsaPrimitiveValue,
      });
    case "queue_dequeue":
      return engine.queueDequeue({
        queueId: args.queueId as string,
      });
    case "queue_peek":
      return engine.queuePeek({
        queueId: args.queueId as string,
        highlightStyle: args.highlightStyle as DsaHighlightStyle | undefined,
      });

    // Tree / BST
    case "create_tree":
      return engine.createTree({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        variant: args.variant as "binary" | "bst" | undefined,
        values: args.values as (DsaPrimitiveValue | null)[] | undefined,
        nodes: args.nodes as
          | Array<{
              nodeId: string;
              value: DsaPrimitiveValue;
              leftId?: string | null;
              rightId?: string | null;
            }>
          | undefined,
        rootId: args.rootId as string | null | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "tree_insert_node":
      return engine.treeInsertNode({
        treeId: args.treeId as string,
        value: args.value as DsaPrimitiveValue,
        parentId: args.parentId as string | undefined,
        side: args.side as "left" | "right" | undefined,
        nodeId: args.nodeId as string | undefined,
      });
    case "tree_remove_node":
      return engine.treeRemoveNode({
        treeId: args.treeId as string,
        nodeId: args.nodeId as string,
        mode: args.mode as "bst" | "subtree" | undefined,
      });
    case "tree_update_node":
      return engine.treeUpdateNode({
        treeId: args.treeId as string,
        nodeId: args.nodeId as string,
        value: args.value as DsaPrimitiveValue,
      });
    case "tree_search":
      return engine.treeSearch({
        treeId: args.treeId as string,
        value: args.value as DsaPrimitiveValue,
        highlightPath: args.highlightPath as boolean | undefined,
      });

    // Graph
    case "create_graph":
      return engine.createGraph({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        directed: args.directed as boolean | undefined,
        weighted: args.weighted as boolean | undefined,
        nodes: args.nodes as
          | Array<
              | string
              | { nodeId?: string; id?: string; label?: string; value?: DsaPrimitiveValue }
            >
          | undefined,
        edges: args.edges as
          | Array<{
              edgeId?: string;
              from: string;
              to: string;
              weight?: number;
              label?: string;
            }>
          | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "graph_add_node":
      return engine.graphAddNode({
        graphId: args.graphId as string,
        nodeId: args.nodeId as string | undefined,
        label: args.label as string,
        value: args.value as DsaPrimitiveValue | undefined,
      });
    case "graph_remove_node":
      return engine.graphRemoveNode({
        graphId: args.graphId as string,
        nodeId: args.nodeId as string,
      });
    case "graph_update_node":
      return engine.graphUpdateNode({
        graphId: args.graphId as string,
        nodeId: args.nodeId as string,
        label: args.label as string | undefined,
        value: args.value as DsaPrimitiveValue | undefined,
      });
    case "graph_add_edge":
      return engine.graphAddEdge({
        graphId: args.graphId as string,
        from: args.from as string,
        to: args.to as string,
        weight: args.weight as number | undefined,
        label: args.label as string | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "graph_remove_edge":
      return engine.graphRemoveEdge({
        graphId: args.graphId as string,
        edgeId: args.edgeId as string | undefined,
        from: args.from as string | undefined,
        to: args.to as string | undefined,
      });
    case "graph_highlight_edge":
      return engine.graphHighlightEdge({
        graphId: args.graphId as string,
        edgeId: args.edgeId as string | undefined,
        from: args.from as string | undefined,
        to: args.to as string | undefined,
        style: args.style as DsaHighlightStyle | null | undefined,
      });

    // Trie
    case "create_trie":
      return engine.createTrie({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        words: args.words as string[] | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "trie_insert":
      return engine.trieInsert({
        trieId: args.trieId as string,
        word: args.word as string,
      });
    case "trie_search":
      return engine.trieSearch({
        trieId: args.trieId as string,
        word: args.word as string,
        highlightPath: args.highlightPath as boolean | undefined,
      });

    // DP Table
    case "create_dp_table":
      return engine.createDpTable({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        rows: args.rows as number | undefined,
        cols: args.cols as number | undefined,
        initialValue: args.initialValue as DsaPrimitiveValue | undefined,
        values: args.values as DsaPrimitiveValue[][] | undefined,
        rowLabels: args.rowLabels as string[] | undefined,
        colLabels: args.colLabels as string[] | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "dp_set_cell":
      return engine.dpSetCell({
        dpId: args.dpId as string,
        row: args.row as number,
        col: args.col as number,
        value: args.value as DsaPrimitiveValue,
        highlightStyle: args.highlightStyle as DsaHighlightStyle | undefined,
      });
    case "dp_resize":
      return engine.dpResize({
        dpId: args.dpId as string,
        rows: args.rows as number,
        cols: args.cols as number,
        fillValue: args.fillValue as DsaPrimitiveValue | undefined,
      });

    // Free-form Nodes, Connections, Assembly & Simulation
    case "create_node":
      return engine.createNode({
        nodeId: args.nodeId as string | undefined,
        kind: args.kind as DsaNodeKind,
        value: args.value as DsaPrimitiveValue | undefined,
        label: args.label as string | undefined,
        x: args.x as number | undefined,
        y: args.y as number | undefined,
        meta: args.meta as Record<string, unknown> | undefined,
      });
    case "update_node":
      return engine.updateNode({
        nodeId: args.nodeId as string,
        value: args.value as DsaPrimitiveValue | undefined,
        label: args.label as string | undefined,
        meta: args.meta as Record<string, unknown> | undefined,
      });
    case "move_node":
      return engine.moveNode({
        nodeId: args.nodeId as string,
        x: args.x as number,
        y: args.y as number,
      });
    case "duplicate_node":
      return engine.duplicateNode({
        nodeId: args.nodeId as string,
        newNodeId: args.newNodeId as string | undefined,
      });
    case "remove_node":
      return engine.removeNode({
        nodeId: args.nodeId as string,
      });
    case "connect_nodes":
      return engine.connectNodes({
        fromNodeId: args.fromNodeId as string,
        toNodeId: (args.toNodeId as string | null | undefined) ?? null,
        field: args.field as string | undefined,
        directed: args.directed as boolean | undefined,
        weight: args.weight as number | undefined,
        label: args.label as string | undefined,
        highlight: args.highlight as DsaHighlightStyle | undefined,
      });
    case "disconnect_nodes":
      return engine.disconnectNodes({
        fromNodeId: args.fromNodeId as string | undefined,
        field: args.field as string | undefined,
        toNodeId: args.toNodeId as string | undefined,
        edgeId: args.edgeId as string | undefined,
      });
    case "assemble_structure":
      return engine.assembleStructure({
        template: args.template as AssembleTemplateKind,
        values: args.values as DsaPrimitiveValue[] | undefined,
        words: args.words as string[] | undefined,
        nodes: args.nodes as string[] | undefined,
        edges: args.edges as
          | Array<{ from: string; to: string; weight?: number; label?: string }>
          | undefined,
        directed: args.directed as boolean | undefined,
        originX: args.originX as number | undefined,
        originY: args.originY as number | undefined,
      });
    case "simulate_node_structure":
      return engine.simulateNodeStructure({
        startNodeId: args.startNodeId as string,
        operation: args.operation as NodeSimulationOp,
        value: args.value as DsaPrimitiveValue | undefined,
        index: args.index as number | undefined,
        traversalOrder: args.traversalOrder as
          | "inorder"
          | "preorder"
          | "postorder"
          | "levelOrder"
          | undefined,
      });

    // Pointers
    case "create_pointer":
      return engine.createPointer({
        id: args.id as string | undefined,
        name: args.name as string,
        arrayId: args.arrayId as string | undefined,
        structureId: args.structureId as string | undefined,
        index: args.index as number | undefined,
        nodeId: args.nodeId as string | null | undefined,
        isNull: args.isNull as boolean | undefined,
        bindingMode: args.bindingMode as PointerBindingMode | undefined,
        placement: args.placement as PointerPlacement | undefined,
        color: args.color as string | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "move_pointer":
      return engine.movePointer({
        pointerId: args.pointerId as string,
        index: args.index as number | undefined,
        nodeId: args.nodeId as string | null | undefined,
        isNull: args.isNull as boolean | undefined,
        arrayId: args.arrayId as string | undefined,
        structureId: args.structureId as string | undefined,
        placement: args.placement as PointerPlacement | undefined,
      });
    case "step_pointer":
      return engine.stepPointer({
        pointerId: args.pointerId as string,
        direction: args.direction as PointerStepDirection,
        allowNull: args.allowNull as boolean | undefined,
      });
    case "remove_pointer":
      return engine.removePointer({
        pointerId: args.pointerId as string,
      });
    case "update_pointer":
      return engine.updatePointer({
        pointerId: args.pointerId as string,
        name: args.name as string | undefined,
        arrayId: args.arrayId as string | undefined,
        structureId: args.structureId as string | undefined,
        index: args.index as number | undefined,
        nodeId: args.nodeId as string | null | undefined,
        isNull: args.isNull as boolean | undefined,
        bindingMode: args.bindingMode as PointerBindingMode | undefined,
        placement: args.placement as PointerPlacement | undefined,
        color: args.color as string | undefined,
      });

    // Variables
    case "create_variable":
      return engine.createVariable({
        name: args.name as string,
        value: args.value as DsaPrimitiveValue | undefined,
        expression: args.expression as string | undefined,
        isAssertion: args.isAssertion as boolean | undefined,
        label: args.label as string | undefined,
        highlight: args.highlight as DsaHighlightStyle | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "set_variable":
      return engine.setVariable({
        name: args.name as string,
        value: args.value as DsaPrimitiveValue | undefined,
        expression: args.expression as string | null | undefined,
        isAssertion: args.isAssertion as boolean | undefined,
        highlight: args.highlight as DsaHighlightStyle | undefined,
        createIfMissing: args.createIfMissing as boolean | undefined,
      });
    // HashMap / HashSet
    case "create_hashmap":
      return engine.createHashMap({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        variant: args.variant as "map" | "set" | undefined,
        entries: args.entries as
          | Array<{ key: string | number; value?: DsaPrimitiveValue }>
          | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "hashmap_put":
      return engine.hashMapPut({
        mapId: args.mapId as string,
        key: args.key as string | number,
        value: args.value as DsaPrimitiveValue | undefined,
        increment: args.increment as boolean | undefined,
      });
    case "hashmap_delete":
      return engine.hashMapDelete({
        mapId: args.mapId as string,
        key: args.key as string | number,
      });
    case "hashmap_lookup":
      return engine.hashMapLookup({
        mapId: args.mapId as string,
        key: args.key as string | number,
      });
    // Recursion Call Stack
    case "create_call_stack":
      return engine.createCallStack({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        frames: args.frames as
          | Array<{
              fnName: string;
              argsSummary?: string;
              returnValue?: DsaPrimitiveValue;
              status?: "active" | "waiting" | "returned";
            }>
          | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "call_stack_push":
      return engine.callStackPush({
        memoized:args.memoized as boolean|undefined,
        stackId: args.stackId as string,
        fnName: args.fnName as string,
        argsSummary: args.argsSummary as string | undefined,
      });
    case "call_stack_pop":
      return engine.callStackPop({
        stackId: args.stackId as string,
        returnValue: args.returnValue as DsaPrimitiveValue | undefined,
      });
    // Sliding Windows & Patterns
    case "create_window":
      return engine.createWindow({
        rangeKind:args.rangeKind as RangeKind|undefined,
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        structureId: args.structureId as string | undefined,
        arrayId: args.arrayId as string | undefined,
        startPointerId: args.startPointerId as string | undefined,
        endPointerId: args.endPointerId as string | undefined,
        startIndex: args.startIndex as number | undefined,
        endIndex: args.endIndex as number | undefined,
        color: args.color as string | undefined,
      });
    case "remove_window":
      return engine.removeWindow({
        windowId: args.windowId as string,
      });
    case "load_pattern":
      return engine.loadPattern({
        pattern: args.pattern as DsaPatternId,
        clearExisting: args.clearExisting as boolean | undefined,
      });
    case "rename_variable":
      return engine.renameVariable({
        oldName: args.oldName as string,
        newName: args.newName as string,
      });
    case "remove_variable":
      return engine.removeVariable({
        name: args.name as string,
      });

    // Comparisons & Highlights
    case "compare_elements":
      return engine.compareElements({
        left: args.left as ComparisonOperandRef,
        right: args.right as ComparisonOperandRef,
        operator: args.operator as ComparisonOperator | undefined,
        label: args.label as string | undefined,
        highlightOperands: args.highlightOperands as boolean | undefined,
        append: args.append as boolean | undefined,
      });
    case "highlight_elements":
      return engine.highlightElements({
        arrayId: args.arrayId as string | undefined,
        structureId: args.structureId as string | undefined,
        indices: args.indices as number[] | undefined,
        nodeIds: args.nodeIds as string[] | undefined,
        style: args.style as DsaHighlightStyle | undefined,
        label: args.label as string | undefined,
        replace: args.replace as boolean | undefined,
      });
    case "clear_highlights":
      return engine.clearHighlights({
        arrayId: args.arrayId as string | undefined,
        structureId: args.structureId as string | undefined,
        elementIds: args.elementIds as string[] | undefined,
        clearComparisons: args.clearComparisons as boolean | undefined,
      });

    default:
      return null;
  }
}
