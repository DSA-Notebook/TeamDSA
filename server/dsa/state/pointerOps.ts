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


export function createPointerImpl(this: DsaStateEngineCtx, input: {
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
  }) : {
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

export function movePointerImpl(this: DsaStateEngineCtx, input: {
    pointerId: string;
    index?: number;
    nodeId?: string | null;
    isNull?: boolean;
    arrayId?: string;
    structureId?: string;
    placement?: PointerPlacement;
  }) : {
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

export function stepPointerImpl(this: DsaStateEngineCtx, input: {
    pointerId: string;
    direction: PointerStepDirection;
    allowNull?: boolean;
  }) : { pointer: DsaPointer } {
    const ptr = stepPointerTarget(
      this.state,
      input.pointerId,
      input.direction,
      { allowNull: input.allowNull },
    );
    this.bumpVersion("pointerMoves");
    return { pointer: cloneValue(this.state.pointers[ptr.id]) };
  }

export function removePointerImpl(this: DsaStateEngineCtx, input: { pointerId: string }) : {
    removedPointer: DsaPointer;
  } {
    const pointer = this.findPointer(input.pointerId);
    const snapshot = cloneValue(pointer);
    delete this.state.pointers[pointer.id];
    this.bumpVersion();

    return { removedPointer: snapshot };
  }

export function updatePointerImpl(this: DsaStateEngineCtx, input: {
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
  }) : {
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
