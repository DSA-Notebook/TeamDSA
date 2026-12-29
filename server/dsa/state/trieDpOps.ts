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


export function insertWordIntoTrieImpl(this: DsaStateEngineCtx, trie: TrieStructure, rawWord: string) : string[] {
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

export function createTrieImpl(this: DsaStateEngineCtx, input: {
    id?: string;
    label?: string;
    words?: string[];
    overwrite?: boolean;
  }) : { trie: TrieStructure } {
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

export function getTrieImpl(this: DsaStateEngineCtx, trieId: string) : { trie: TrieStructure; words: string[] } {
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

export function trieInsertImpl(this: DsaStateEngineCtx, input: { trieId: string; word: string }) : {
    trie: TrieStructure;
    pathNodeIds: string[];
  } {
    const trie = this.requireStructure(input.trieId, "trie");
    const pathNodeIds = this.insertWordIntoTrie(trie, input.word);
    trie.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { trie: cloneValue(trie), pathNodeIds };
  }

export function trieSearchImpl(this: DsaStateEngineCtx, input: {
    trieId: string;
    word: string;
    highlightPath?: boolean;
  }) : {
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

export function createDpTableImpl(this: DsaStateEngineCtx, input: {
    id?: string;
    label?: string;
    rows?: number;
    cols?: number;
    initialValue?: DsaPrimitiveValue;
    values?: DsaPrimitiveValue[][];
    rowLabels?: string[];
    colLabels?: string[];
    overwrite?: boolean;
  }) : { dpTable: DpTableStructure } {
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

export function getDpTableImpl(this: DsaStateEngineCtx, dpId: string) : { dpTable: DpTableStructure } {
    const dpTable = this.requireStructure(dpId, "dp_table");
    return { dpTable: cloneValue(dpTable) };
  }

export function dpSetCellImpl(this: DsaStateEngineCtx, input: {
    dpId: string;
    row: number;
    col: number;
    value: DsaPrimitiveValue;
    highlightStyle?: DsaHighlightStyle;
  }) : { dpTable: DpTableStructure; cell: DpCellData } {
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

export function dpResizeImpl(this: DsaStateEngineCtx, input: {
    dpId: string;
    rows: number;
    cols: number;
    fillValue?: DsaPrimitiveValue;
  }) : { dpTable: DpTableStructure } {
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
