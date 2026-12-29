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
} from "../structureGuides";
import {
  createSemanticEntity,
  createSemanticRelationship,
  createSemanticState,
  type Entity,
  type Relationship,
  type SemanticState,
} from "../../../codenora-app/ai/semantic-world";
import {
  CANVAS_STRUCTURE_ID,
  pickNextPointerColor,
  stepPointerTarget,
  syncAllPointers,
  syncAllWindows,
  type PointerStepDirection,
} from "../pointerEngine";
import {
  evaluateExpression as evalDsaExpression,
  normalizeVariableExpression,
  recalculateAllVariables,
} from "../variableEngine";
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
} from "../structureEngine";
import {
  simulateNodeStructure as runNodeSimulation,
  type NodeSimulationOp,
} from "../simulationEngine";
import { DsaStateError } from "./errors";
import {
  cloneValue,
  evaluateOperator,
  parseEditedPrimitive,
  slugifyId,
} from "./helpers";
import type { DsaStateEngineCtx } from "./engineCtx";
import {
  zeroOps,
  type ArrayElementNode,
  type ArrayStructure,
  type CallStackFrame,
  type CallStackStructure,
  type CanvasSelectionSummary,
  type CanvasSelectionTarget,
  type CanvasUserAnnotation,
  type ComparisonOperandRef,
  type ComparisonOperandResolved,
  type ComparisonOperator,
  type DpCellData,
  type DpTableStructure,
  type DsaComparison,
  type DsaEdge,
  type DsaHighlight,
  type DsaHighlightStyle,
  type DsaNode,
  type DsaNodeKind,
  type DsaNotebookState,
  type DsaPatternId,
  type DsaPointer,
  type DsaPrimitiveValue,
  type DsaStructure,
  type DsaVariable,
  type DsaWindow,
  type GraphEdgeData,
  type GraphNodeData,
  type GraphStructure,
  type HashMapEntry,
  type HashMapStructure,
  type LinkedListNode,
  type LinkedListStructure,
  type OperationCounts,
  type PointerBindingMode,
  type PointerPlacement,
  type QueueItemNode,
  type QueueStructure,
  type StackItemNode,
  type StackStructure,
  type TreeNodeData,
  type TreeStructure,
  type TrieNodeData,
  type TrieStructure,
  type UserCanvasSyncPayload,
} from "./types";


export function createNodeImpl(this: DsaStateEngineCtx, input: {
    nodeId?: string;
    kind: DsaNodeKind;
    value?: DsaPrimitiveValue;
    label?: string;
    x?: number;
    y?: number;
    meta?: Record<string, unknown>;
  }) : { node: DsaNode } {
    const res = createFreeformNode(this.state, this.getIdSequences(), input);
    this.bumpVersion();
    return { node: cloneValue(res.node) };
  }

export function updateNodeImpl(this: DsaStateEngineCtx, input: {
    nodeId: string;
    value?: DsaPrimitiveValue;
    label?: string;
    meta?: Record<string, unknown>;
  }) : { node: DsaNode } {
    const res = updateFreeformNode(this.state, input);
    this.bumpVersion("writes");
    return { node: cloneValue(res.node) };
  }

export function moveNodeImpl(this: DsaStateEngineCtx, input: { nodeId: string; x: number; y: number }) : { node: DsaNode } {
    const res = moveFreeformNode(this.state, input);
    this.bumpVersion();
    return { node: cloneValue(res.node) };
  }

export function duplicateNodeImpl(this: DsaStateEngineCtx, input: { nodeId: string; newNodeId?: string }) : { node: DsaNode } {
    const res = duplicateFreeformNode(this.state, this.getIdSequences(), input);
    this.bumpVersion();
    return { node: cloneValue(res.node) };
  }

export function removeNodeImpl(this: DsaStateEngineCtx, input: { nodeId: string }) : {
    removedNodeId: string;
    removedEdgeIds: string[];
  } {
    const res = removeFreeformNode(this.state, input);
    this.bumpVersion();
    return res;
  }

export function connectNodesImpl(this: DsaStateEngineCtx, input: {
    fromNodeId: string;
    toNodeId: string | null;
    field?: string;
    directed?: boolean;
    weight?: number;
    label?: string;
    highlight?: DsaHighlightStyle;
  }) : {
    mode: "field" | "edge";
    fromNode: DsaNode;
    field?: string;
    edge?: DsaEdge;
  } {
    const res = connectFreeformNodes(this.state, this.getIdSequences(), input);
    this.bumpVersion("writes");
    return cloneValue(res);
  }

export function disconnectNodesImpl(this: DsaStateEngineCtx, input: {
    fromNodeId?: string;
    field?: string;
    toNodeId?: string;
    edgeId?: string;
  }) : {
    removedEdgeIds: string[];
    clearedFields: Array<{ nodeId: string; field: string }>;
  } {
    const res = disconnectFreeformNodes(this.state, input);
    this.bumpVersion("writes");
    return res;
  }

export function assembleStructureImpl(this: DsaStateEngineCtx, input: {
    template: AssembleTemplateKind;
    values?: DsaPrimitiveValue[];
    words?: string[];
    nodes?: string[];
    edges?: Array<{ from: string; to: string; weight?: number; label?: string }>;
    directed?: boolean;
    originX?: number;
    originY?: number;
  }) : {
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

export function simulateNodeStructureImpl(this: DsaStateEngineCtx, input: {
    startNodeId: string;
    operation: NodeSimulationOp;
    value?: DsaPrimitiveValue;
    index?: number;
    traversalOrder?: "inorder" | "preorder" | "postorder" | "levelOrder";
  }) : Record<string, unknown> {
    const res = runNodeSimulation(this.state, this.getIdSequences(), input);
    this.bumpVersion();
    return cloneValue(res);
  }

export function evaluateExpressionImpl(this: DsaStateEngineCtx, expression: string) : {
    expression: string;
    value: DsaPrimitiveValue;
    dependencies: string[];
    error?: string;
  } {
    const res = evalDsaExpression(expression, this.state);
    return { expression, ...res };
  }
