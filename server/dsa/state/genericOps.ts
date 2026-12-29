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


export function renameStructureImpl(this: DsaStateEngineCtx, input: { structureId: string; label: string }) : {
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

export function removeStructureImpl(this: DsaStateEngineCtx, input: { structureId: string }) : {
    removedStructureId: string;
    kind: DsaStructure["kind"];
  } {
    const structure = this.requireStructure(input.structureId);
    this.removeStructureDependents(structure.id);
    delete this.state.structures[structure.id];
    this.bumpVersion();
    return { removedStructureId: structure.id, kind: structure.kind };
  }

export function duplicateBundleImpl(this: DsaStateEngineCtx, copies: Array<{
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

export function duplicateStructureImpl(this: DsaStateEngineCtx, input: {
    structureId: string;
    newId?: string;
    label?: string;
  }) : {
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

export function createHashMapImpl(this: DsaStateEngineCtx, input: {
    id?: string;
    label?: string;
    variant?: "map" | "set";
    entries?: Array<{ key: string | number; value?: DsaPrimitiveValue }>;
    overwrite?: boolean;
  }) : { hashmap: HashMapStructure } {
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

export function hashMapPutImpl(this: DsaStateEngineCtx, input: {
    mapId: string;
    key: string | number;
    value?: DsaPrimitiveValue;
    increment?: boolean;
  }) : { hashmap: HashMapStructure; entry: HashMapEntry } {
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

export function hashMapDeleteImpl(this: DsaStateEngineCtx, input: {
    mapId: string;
    key: string | number;
  }) : { hashmap: HashMapStructure; removed: boolean } {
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

export function hashMapLookupImpl(this: DsaStateEngineCtx, input: {
    mapId: string;
    key: string | number;
  }) : { found: boolean; value: DsaPrimitiveValue; entry?: HashMapEntry } {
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

export function createCallStackImpl(this: DsaStateEngineCtx, input: {
    id?: string;
    label?: string;
    frames?: Array<{
      fnName: string;
      argsSummary?: string;
      returnValue?: DsaPrimitiveValue;
      status?: "active" | "waiting" | "returned";
    }>;
    overwrite?: boolean;
  }) : { callStack: CallStackStructure } {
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

export function callStackPushImpl(this: DsaStateEngineCtx, input: {
    memoized?: boolean;
    stackId: string;
    fnName: string;
    argsSummary?: string;
  }) : { callStack: CallStackStructure; frame: CallStackFrame } {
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

export function callStackPopImpl(this: DsaStateEngineCtx, input: {
    stackId: string;
    returnValue?: DsaPrimitiveValue;
  }) : { callStack: CallStackStructure; popped: CallStackFrame | null } {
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

export function createWindowImpl(this: DsaStateEngineCtx, input: {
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
  }) : { window: DsaWindow } {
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

export function removeWindowImpl(this: DsaStateEngineCtx, input: { windowId: string }) : { removed: boolean } {
    if (!this.state.windows || !this.state.windows[input.windowId]) {
      return { removed: false };
    }
    delete this.state.windows[input.windowId];
    this.bumpVersion();
    return { removed: true };
  }
