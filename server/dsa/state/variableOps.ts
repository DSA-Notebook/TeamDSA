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


export function createVariableImpl(this: DsaStateEngineCtx, input: {
    name: string;
    value?: DsaPrimitiveValue;
    expression?: string;
    isAssertion?: boolean;
    isGoal?: boolean;
    label?: string;
    highlight?: DsaHighlightStyle;
    overwrite?: boolean;
  }) : {
    variable: DsaVariable;
  } {
    const name = input.name.trim();
    if (!name) {
      throw new DsaStateError(
        "INVALID_VARIABLE_NAME",
        "Variable name must be non-empty.",
      );
    }

    if (this.state.variables[name] && !input.overwrite) {
      throw new DsaStateError(
        "VARIABLE_ALREADY_EXISTS",
        `Variable '${name}' already exists. Use set_variable to update it or pass overwrite: true.`,
        { name },
      );
    }

    const expr =
      typeof input.expression === "string" &&
      normalizeVariableExpression(input.expression).length > 0
        ? normalizeVariableExpression(input.expression)
        : undefined;

    const variable: DsaVariable = {
      id: `var_${slugifyId(name) || name}`,
      name,
      value: expr ? null : (input.value ?? null),
      ...(expr ? { expression: expr, dependencies: [] } : {}),
      ...(input.isGoal ? { isGoal: true } : {}),
      ...(input.isAssertion !== undefined ? { isAssertion: input.isAssertion } : {}),
      label: input.label,
      highlight: input.highlight,
      updatedAt: Date.now(),
    };

    const replacing = !!this.state.variables[name];
    this.state.variables[name] = variable;
    this.bumpVersion(replacing ? "writes" : "extraVariables");

    return { variable: cloneValue(this.state.variables[name]) };
  }

export function setVariableImpl(this: DsaStateEngineCtx, input: {
    name: string;
    value?: DsaPrimitiveValue;
    expression?: string | null;
    isAssertion?: boolean;
    highlight?: DsaHighlightStyle;
    createIfMissing?: boolean;
  }) : {
    variable: DsaVariable;
    created: boolean;
  } {
    const name = input.name.trim();
    const existing = this.state.variables[name];
    if (!existing) {
      if (input.createIfMissing) {
        const res = this.createVariable({
          name,
          value: input.value,
          expression: input.expression ?? undefined,
          isAssertion: input.isAssertion,
          highlight: input.highlight,
        });
        return { variable: res.variable, created: true };
      }
      throw new DsaStateError(
        "VARIABLE_NOT_FOUND",
        `Variable '${name}' was not found. Call create_variable first or pass createIfMissing: true.`,
        {
          name,
          availableVariables: Object.keys(this.state.variables),
        },
      );
    }

    if (input.isAssertion !== undefined) {
      existing.isAssertion = input.isAssertion;
    }

    if (input.expression === null || input.expression === "") {
      delete existing.expression;
      delete existing.dependencies;
      delete existing.evaluationError;
      if (input.value !== undefined) existing.value = input.value;
    } else if (typeof input.expression === "string") {
      existing.expression = normalizeVariableExpression(input.expression);
    } else if (input.value !== undefined) {
      delete existing.expression;
      delete existing.dependencies;
      delete existing.evaluationError;
      existing.value = input.value;
    }

    if (input.highlight !== undefined) {
      existing.highlight = input.highlight;
    }
    existing.updatedAt = Date.now();
    this.bumpVersion("writes");

    return { variable: cloneValue(this.state.variables[name]), created: false };
  }

export function renameVariableImpl(this: DsaStateEngineCtx, input: { oldName: string; newName: string }) : {
    variable: DsaVariable;
  } {
    const oldName = input.oldName.trim();
    const newName = input.newName.trim();
    const existing = this.state.variables[oldName];
    if (!existing) {
      throw new DsaStateError(
        "VARIABLE_NOT_FOUND",
        `Variable '${oldName}' was not found.`,
      );
    }
    if (!newName) {
      throw new DsaStateError(
        "INVALID_VARIABLE_NAME",
        "Variable name must be non-empty.",
      );
    }
    if (oldName !== newName) {
      if (this.state.variables[newName]) {
        throw new DsaStateError(
          "VARIABLE_ALREADY_EXISTS",
          `Variable '${newName}' already exists.`,
        );
      }
      delete this.state.variables[oldName];
      existing.name = newName;
      existing.id = `var_${slugifyId(newName) || newName}`;
      this.state.variables[newName] = existing;
    }
    existing.updatedAt = Date.now();
    this.bumpVersion();
    return { variable: cloneValue(existing) };
  }

export function removeVariableImpl(this: DsaStateEngineCtx, input: { name: string }) : {
    removedVariableName: string;
  } {
    const name = input.name.trim();
    if (!this.state.variables[name]) {
      throw new DsaStateError(
        "VARIABLE_NOT_FOUND",
        `Variable '${name}' was not found.`,
      );
    }
    delete this.state.variables[name];
    this.state.comparisons = this.state.comparisons.filter(
      (cmp) =>
        !(cmp.left.kind === "variable" && cmp.left.variableName === name) &&
        !(cmp.right.kind === "variable" && cmp.right.variableName === name),
    );
    this.bumpVersion();
    return { removedVariableName: name };
  }
