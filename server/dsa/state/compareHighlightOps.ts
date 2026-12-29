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


export function resolveComparisonOperandImpl(this: DsaStateEngineCtx, ref: ComparisonOperandRef,) : ComparisonOperandResolved {
    if (ref.kind === "array_element") {
      const array = this.requireArray(ref.arrayId);
      this.validateIndex(array, ref.index, false);
      const el = array.elements[ref.index];
      return {
        kind: "array_element",
        arrayId: array.id,
        elementId: el.elementId,
        index: ref.index,
        value: el.value,
        displayLabel: `${array.label || array.id}[${ref.index}]`,
      };
    }

    if (ref.kind === "structure_node") {
      const structure = this.requireStructure(ref.structureId);
      const resolved = this.resolveTargetNodeInStructure(structure, {
        nodeId: ref.nodeId,
        index: ref.index,
      });
      return {
        kind: "structure_node",
        structureId: structure.id,
        elementId: resolved.elementId,
        index: resolved.index,
        value: resolved.value,
        displayLabel: resolved.displayLabel,
      };
    }

    const variable = this.state.variables[ref.variableName];
    if (!variable) {
      throw new DsaStateError(
        "VARIABLE_NOT_FOUND",
        `Variable '${ref.variableName}' was not found for comparison.`,
        {
          variableName: ref.variableName,
          availableVariables: Object.keys(this.state.variables),
        },
      );
    }

    return {
      kind: "variable",
      variableName: variable.name,
      value: variable.value,
      displayLabel: variable.name,
    };
  }

export function compareElementsImpl(this: DsaStateEngineCtx, input: {
    left: ComparisonOperandRef;
    right: ComparisonOperandRef;
    operator?: ComparisonOperator;
    label?: string;
    highlightOperands?: boolean;
    append?: boolean;
  }) : {
    comparison: DsaComparison;
  } {
    const left = this.resolveComparisonOperand(input.left);
    const right = this.resolveComparisonOperand(input.right);
    const relation = comparePrimitiveValues(left.value, right.value);
    const result = input.operator
      ? evaluateOperator(relation, input.operator)
      : undefined;

    const opText = input.operator ?? relation;
    const resultSuffix = result !== undefined ? ` -> ${result}` : "";
    const summary = `${left.displayLabel} (${String(left.value)}) ${opText} ${right.displayLabel} (${String(right.value)})${resultSuffix}`;

    this.comparisonSeq += 1;
    const comparison: DsaComparison = {
      id: `cmp_${this.comparisonSeq}`,
      left,
      right,
      operator: input.operator,
      relation,
      result,
      label: input.label,
      summary,
      createdAt: Date.now(),
    };

    if (input.append) {
      this.state.comparisons.push(comparison);
    } else {
      this.state.comparisons = [comparison];
    }

    if (input.highlightOperands !== false) {
      if (left.kind === "array_element") {
        this.state.highlights[left.elementId] = {
          id: left.elementId,
          structureId: left.arrayId,
          elementId: left.elementId,
          index: left.index,
          style: "compare",
          label: input.label,
        };
      } else if (left.kind === "structure_node") {
        this.state.highlights[left.elementId] = {
          id: left.elementId,
          structureId: left.structureId,
          elementId: left.elementId,
          index: left.index,
          style: "compare",
          label: input.label,
        };
      }
      if (right.kind === "array_element") {
        this.state.highlights[right.elementId] = {
          id: right.elementId,
          structureId: right.arrayId,
          elementId: right.elementId,
          index: right.index,
          style: "compare",
          label: input.label,
        };
      } else if (right.kind === "structure_node") {
        this.state.highlights[right.elementId] = {
          id: right.elementId,
          structureId: right.structureId,
          elementId: right.elementId,
          index: right.index,
          style: "compare",
          label: input.label,
        };
      }
    }

    this.bumpVersion("comparisons");
    return { comparison: cloneValue(comparison) };
  }

export function highlightElementsImpl(this: DsaStateEngineCtx, input: {
    arrayId?: string;
    structureId?: string;
    indices?: number[];
    nodeIds?: string[];
    style?: DsaHighlightStyle;
    label?: string;
    replace?: boolean;
  }) : {
    highlights: DsaHighlight[];
  } {
    const targetId = input.structureId ?? input.arrayId;
    if (
      targetId === CANVAS_STRUCTURE_ID ||
      (!targetId && Array.isArray(input.nodeIds) && input.nodeIds.length > 0)
    ) {
      const nodeIds = input.nodeIds ?? [];
      if (nodeIds.length === 0) {
        throw new DsaStateError(
          "INVALID_INDICES",
          "highlight_elements requires a non-empty 'nodeIds' array for canvas nodes.",
        );
      }
      if (input.replace) {
        for (const [hlId, hl] of Object.entries(this.state.highlights)) {
          if (hl.structureId === CANVAS_STRUCTURE_ID) {
            delete this.state.highlights[hlId];
          }
        }
      }
      const style = input.style ?? "current";
      const updated: DsaHighlight[] = [];
      for (const nid of nodeIds) {
        if (!this.state.nodes?.[nid]) continue;
        const highlight: DsaHighlight = {
          id: nid,
          structureId: CANVAS_STRUCTURE_ID,
          elementId: nid,
          index: null,
          style,
          label: input.label,
        };
        this.state.highlights[nid] = highlight;
        updated.push(highlight);
      }
      this.bumpVersion();
      return { highlights: cloneValue(updated) };
    }
    if (!targetId) {
      throw new DsaStateError(
        "INVALID_INPUT",
        "highlight_elements requires 'structureId' (or 'arrayId').",
      );
    }
    const structure = this.requireStructure(targetId);

    const targets: Array<{ elementId: string; index: number | null }> = [];
    if (Array.isArray(input.nodeIds) && input.nodeIds.length > 0) {
      for (const nid of input.nodeIds) {
        const res = this.resolveTargetNodeInStructure(structure, { nodeId: nid });
        targets.push({ elementId: res.elementId, index: res.index });
      }
    }
    if (Array.isArray(input.indices) && input.indices.length > 0) {
      for (const idx of input.indices) {
        const res = this.resolveTargetNodeInStructure(structure, { index: idx });
        targets.push({ elementId: res.elementId, index: res.index });
      }
    }

    if (targets.length === 0) {
      throw new DsaStateError(
        "INVALID_INDICES",
        "highlight_elements requires a non-empty 'indices' or 'nodeIds' array.",
      );
    }

    if (input.replace) {
      for (const [hlId, hl] of Object.entries(this.state.highlights)) {
        if (hl.structureId === structure.id) {
          delete this.state.highlights[hlId];
        }
      }
    }

    const style = input.style ?? "current";
    const updated: DsaHighlight[] = [];
    for (const t of targets) {
      const highlight: DsaHighlight = {
        id: t.elementId,
        structureId: structure.id,
        elementId: t.elementId,
        index: t.index,
        style,
        label: input.label,
      };
      this.state.highlights[t.elementId] = highlight;
      updated.push(cloneValue(highlight));
    }

    this.bumpVersion();
    return { highlights: updated };
  }

export function clearHighlightsImpl(this: DsaStateEngineCtx, input?: {
    arrayId?: string;
    structureId?: string;
    elementIds?: string[];
    clearComparisons?: boolean;
  }) : {
    clearedHighlights: number;
    clearedComparisons: number;
  } {
    let clearedHighlights = 0;
    const targetId = input?.structureId ?? input?.arrayId;
    if (Array.isArray(input?.elementIds) && input.elementIds.length > 0) {
      for (const eid of input.elementIds) {
        if (this.state.highlights[eid]) {
          delete this.state.highlights[eid];
          clearedHighlights += 1;
        }
      }
    } else if (targetId === CANVAS_STRUCTURE_ID) {
      for (const [hlId, hl] of Object.entries(this.state.highlights)) {
        if (hl.structureId === CANVAS_STRUCTURE_ID) {
          delete this.state.highlights[hlId];
          clearedHighlights += 1;
        }
      }
    } else if (targetId) {
      const structure = this.requireStructure(targetId);
      for (const [hlId, hl] of Object.entries(this.state.highlights)) {
        if (hl.structureId === structure.id) {
          delete this.state.highlights[hlId];
          clearedHighlights += 1;
        }
      }
      if (structure.kind === "graph") {
        for (const edge of structure.edges) {
          if (edge.highlight) {
            delete edge.highlight;
            clearedHighlights += 1;
          }
        }
      }
    } else {
      clearedHighlights = Object.keys(this.state.highlights).length;
      this.state.highlights = {};
      for (const struct of Object.values(this.state.structures)) {
        if (struct.kind === "graph") {
          for (const edge of struct.edges) {
            if (edge.highlight) {
              delete edge.highlight;
              clearedHighlights += 1;
            }
          }
        }
      }
    }

    let clearedComparisons = 0;
    if (input?.clearComparisons !== false) {
      clearedComparisons = this.state.comparisons.length;
      this.state.comparisons = [];
    }

    if (clearedHighlights > 0 || clearedComparisons > 0) {
      this.bumpVersion();
    }

    return { clearedHighlights, clearedComparisons };
  }
