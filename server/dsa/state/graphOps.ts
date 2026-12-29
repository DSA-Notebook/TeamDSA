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


export function createGraphImpl(this: DsaStateEngineCtx, input: {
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
  }) : {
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

export function getGraphImpl(this: DsaStateEngineCtx, graphId: string) : {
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

export function graphAddNodeImpl(this: DsaStateEngineCtx, input: {
    graphId: string;
    nodeId?: string;
    label: string;
    value?: DsaPrimitiveValue;
  }) : {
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

export function graphRemoveNodeImpl(this: DsaStateEngineCtx, input: { graphId: string; nodeId: string }) : {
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

export function graphUpdateNodeImpl(this: DsaStateEngineCtx, input: {
    graphId: string;
    nodeId: string;
    label?: string;
    value?: DsaPrimitiveValue;
  }) : {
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

export function findGraphEdgeImpl(this: DsaStateEngineCtx, graph: GraphStructure,
    selector: { edgeId?: string; from?: string; to?: string },) : number {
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

export function graphAddEdgeImpl(this: DsaStateEngineCtx, input: {
    graphId: string;
    from: string;
    to: string;
    weight?: number;
    label?: string;
    overwrite?: boolean;
  }) : {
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

export function graphRemoveEdgeImpl(this: DsaStateEngineCtx, input: {
    graphId: string;
    edgeId?: string;
    from?: string;
    to?: string;
  }) : {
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

export function graphHighlightEdgeImpl(this: DsaStateEngineCtx, input: {
    graphId: string;
    edgeId?: string;
    from?: string;
    to?: string;
    style?: DsaHighlightStyle | null;
  }) : {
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
