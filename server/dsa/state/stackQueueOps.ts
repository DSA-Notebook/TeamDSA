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


export function createStackImpl(this: DsaStateEngineCtx, input: {
    id?: string;
    label?: string;
    values?: DsaPrimitiveValue[];
    capacity?: number;
    overwrite?: boolean;
  }) : {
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

export function getStackImpl(this: DsaStateEngineCtx, stackId: string) : {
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

export function stackPushImpl(this: DsaStateEngineCtx, input: { arrayIndex?:number; stackId: string; value: DsaPrimitiveValue }) : {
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

export function stackPopImpl(this: DsaStateEngineCtx, input: { stackId: string }) : {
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

export function stackPeekImpl(this: DsaStateEngineCtx, input: {
    stackId: string;
    highlightStyle?: DsaHighlightStyle;
  }) : {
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

export function createQueueImpl(this: DsaStateEngineCtx, input: {
    id?: string;
    label?: string;
    values?: DsaPrimitiveValue[];
    capacity?: number;
    overwrite?: boolean;
  }) : {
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

export function getQueueImpl(this: DsaStateEngineCtx, queueId: string) : {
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

export function queueEnqueueImpl(this: DsaStateEngineCtx, input: { arrayIndex?:number; queueId: string; value: DsaPrimitiveValue }) : {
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

export function queueDequeueImpl(this: DsaStateEngineCtx, input: { queueId: string }) : {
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

export function queuePeekImpl(this: DsaStateEngineCtx, input: {
    queueId: string;
    highlightStyle?: DsaHighlightStyle;
  }) : {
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
