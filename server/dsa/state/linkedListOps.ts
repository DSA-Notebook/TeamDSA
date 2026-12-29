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


export function createLinkedListImpl(this: DsaStateEngineCtx, input: {
    id?: string;
    label?: string;
    values?: DsaPrimitiveValue[];
    doubly?: boolean;
    overwrite?: boolean;
  }) : {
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

export function getLinkedListImpl(this: DsaStateEngineCtx, listId: string) : {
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

export function linkedListInsertImpl(this: DsaStateEngineCtx, input: {
    listId: string;
    value: DsaPrimitiveValue;
    position?: "head" | "tail" | "index";
    index?: number;
  }) : {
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

export function linkedListRemoveImpl(this: DsaStateEngineCtx, input: {
    listId: string;
    nodeId?: string;
    index?: number;
    position?: "head" | "tail" | "index";
  }) : {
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

export function linkedListUpdateNodeImpl(this: DsaStateEngineCtx, input: {
    listId: string;
    nodeId?: string;
    index?: number;
    value: DsaPrimitiveValue;
  }) : {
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

export function linkedListReverseImpl(this: DsaStateEngineCtx, input: { listId: string }) : {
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
