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


export function listStructuresImpl(this: DsaStateEngineCtx) : {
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

export function getCanvasStateImpl(this: DsaStateEngineCtx) : DsaNotebookState {
    return this.getSnapshot();
  }
