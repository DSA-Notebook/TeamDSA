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


export function getNotebookIdImpl(this: DsaStateEngineCtx) : string {
    return this.state.notebookId;
  }

export function getPageIdImpl(this: DsaStateEngineCtx) : string {
    return this.state.pageId;
  }

export function isEmptyImpl(this: DsaStateEngineCtx) : boolean {
    return (
      Object.keys(this.state.structures).length === 0 &&
      Object.keys(this.state.nodes ?? {}).length === 0 &&
      Object.keys(this.state.edges ?? {}).length === 0 &&
      Object.keys(this.state.pointers).length === 0 &&
      Object.keys(this.state.variables).length === 0 &&
      this.state.userAnnotations.length === 0
    );
  }

export function getSnapshotImpl(this: DsaStateEngineCtx) : DsaNotebookState {
    return cloneValue(this.state);
  }

export function loadSnapshotImpl(this: DsaStateEngineCtx, snapshot: DsaNotebookState) : void {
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

export function countImpl(this: DsaStateEngineCtx, operation:keyof OperationCounts, amount=1) {
    const ops = this.state.ops ??= {...zeroOps};
    ops[operation] += amount;
  }

export function configureGuideImpl(this: DsaStateEngineCtx, tool: string, args: Record<string, unknown>) {
    const result = configureGuide(this.state, tool, args);
    this.bumpVersion(tool === "linked_list_relink" ? "writes" : undefined);
    return cloneValue(result);
  }

export function resetOperationsImpl(this: DsaStateEngineCtx) {
    this.state.ops = {...zeroOps};
    this.bumpVersion();
    return {ops: {...zeroOps}};
  }

export function bumpVersionImpl(this: DsaStateEngineCtx, operation?:keyof OperationCounts) : void {
    if (operation) this.count(operation);
    syncAllPointers(this.state);
    trackListRoots(this.state);
    syncAllWindows(this.state);
    recalculateAllVariables(this.state);
    this.state.version += 1;
    this.state.updatedAt = Date.now();
  }

export function getIdSequencesImpl(this: DsaStateEngineCtx) {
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

export function nextElementIdImpl(this: DsaStateEngineCtx, arrayId: string) : string {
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

export function nextNodeIdImpl(this: DsaStateEngineCtx, structureId: string) : string {
    this.nodeSeq += 1;
    return `${structureId}_n_${this.nodeSeq}`;
  }

export function nextEdgeIdImpl(this: DsaStateEngineCtx, graphId: string) : string {
    this.edgeSeq += 1;
    return `${graphId}_e_${this.edgeSeq}`;
  }

export function resolveStructureIdImpl(this: DsaStateEngineCtx, prefix: string,
    id?: string,
    label?: string,
    overwrite?: boolean,) : string {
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

export function requireStructureImpl<K extends DsaStructure["kind"]>(
  this: DsaStateEngineCtx,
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

export function getIndexedLengthImpl(this: DsaStateEngineCtx, structure: DsaStructure) : number | null {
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

export function resolveTargetNodeInStructureImpl(this: DsaStateEngineCtx, structure: DsaStructure,
    target: { index?: number; nodeId?: string },) : { elementId: string; index: number | null; value: DsaPrimitiveValue; displayLabel: string } {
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

export function collectTreeLevelOrderImpl(this: DsaStateEngineCtx, tree: TreeStructure) : TreeNodeData[] {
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

export function relinkLinkedListImpl(this: DsaStateEngineCtx, list: LinkedListStructure) : void {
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

export function resyncSequenceDependentsImpl(this: DsaStateEngineCtx, structureId: string,
    orderedIds: string[],
    removedId?: string,
    removedDesc?: string,) : DsaPointer[] {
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

export function detachPointersForRemovedNodesImpl(this: DsaStateEngineCtx, structureId: string,
    removedIds: Set<string>,
    reason: string,) : DsaPointer[] {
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

export function requireArrayImpl(this: DsaStateEngineCtx, arrayId: string) : ArrayStructure {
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

export function validateIndexImpl(this: DsaStateEngineCtx, array: ArrayStructure,
    index: number,
    allowEnd = false,) : void {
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

export function findPointerImpl(this: DsaStateEngineCtx, pointerIdOrName: string) : DsaPointer {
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

export function resyncIndicesAndHighlightsImpl(this: DsaStateEngineCtx, array: ArrayStructure) : void {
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
