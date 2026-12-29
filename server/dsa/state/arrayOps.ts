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


export function createArrayImpl(this: DsaStateEngineCtx, input: {
    id?: string;
    label?: string;
    values: DsaPrimitiveValue[];
    overwrite?: boolean;
  }) : {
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

export function getArrayImpl(this: DsaStateEngineCtx, arrayId: string) : {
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

export function updateArrayElementImpl(this: DsaStateEngineCtx, input: {
    arrayId: string;
    index: number;
    value: DsaPrimitiveValue;
  }) : {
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

export function setArrayValuesImpl(this: DsaStateEngineCtx, input: {
    arrayId: string;
    values: DsaPrimitiveValue[];
  }) : {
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

export function renameArrayImpl(this: DsaStateEngineCtx, input: { arrayId: string; label: string }) : {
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

export function duplicateArrayImpl(this: DsaStateEngineCtx, input: {
    arrayId: string;
    newId?: string;
    label?: string;
  }) : {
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

export function removeArrayImpl(this: DsaStateEngineCtx, input: { arrayId: string }) : {
    removedArrayId: string;
  } {
    const array = this.requireArray(input.arrayId);
    this.removeStructureDependents(array.id);
    delete this.state.structures[array.id];
    this.bumpVersion();
    return { removedArrayId: array.id };
  }

export function insertElementImpl(this: DsaStateEngineCtx, input: {
    arrayId: string;
    index: number;
    value: DsaPrimitiveValue;
  }) : {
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

export function removeElementImpl(this: DsaStateEngineCtx, input: {
    arrayId: string;
    index: number;
  }) : {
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

export function swapElementsImpl(this: DsaStateEngineCtx, input: {
    arrayId: string;
    indexA: number;
    indexB: number;
  }) : {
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
