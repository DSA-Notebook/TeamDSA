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


export function removeStructureDependentsImpl(this: DsaStateEngineCtx, structureId: string) : void {
    if (this.state.bundleOrigins) delete this.state.bundleOrigins[structureId];
    for (const [ptrId, ptr] of Object.entries(this.state.pointers)) {
      if (ptr.targetStructureId === structureId) {
        delete this.state.pointers[ptrId];
      }
    }
    for (const [hlId, hl] of Object.entries(this.state.highlights)) {
      if (hl.structureId === structureId) {
        delete this.state.highlights[hlId];
      }
    }
    this.state.comparisons = this.state.comparisons.filter((cmp) => {
      const leftMatches =
        (cmp.left.kind === "array_element" && cmp.left.arrayId === structureId) ||
        (cmp.left.kind === "structure_node" && cmp.left.structureId === structureId);
      const rightMatches =
        (cmp.right.kind === "array_element" && cmp.right.arrayId === structureId) ||
        (cmp.right.kind === "structure_node" && cmp.right.structureId === structureId);
      return !leftMatches && !rightMatches;
    });
  }

export function applyUserCanvasSyncImpl(this: DsaStateEngineCtx, payload: UserCanvasSyncPayload) : {
    semanticChanged: boolean;
    state: DsaNotebookState;
  } {
    let semanticChanged = false;

    if (payload.deletedStructureIds) {
      for (const structureId of payload.deletedStructureIds) {
        if (this.state.structures[structureId]) {
          delete this.state.structures[structureId];
          this.removeStructureDependents(structureId);
          semanticChanged = true;
        }
      }
    }

    if (payload.deletedPointerIds) {
      for (const pointerId of payload.deletedPointerIds) {
        if (this.state.pointers[pointerId]) {
          delete this.state.pointers[pointerId];
          semanticChanged = true;
        }
      }
    }

    if (payload.deletedVariableNames) {
      for (const varName of payload.deletedVariableNames) {
        if (this.state.variables[varName]) {
          delete this.state.variables[varName];
          semanticChanged = true;
        }
      }
    }

    if (payload.elementValueEdits) {
      for (const edit of payload.elementValueEdits) {
        const structureId = edit.structureId ?? edit.arrayId;
        if (!structureId) continue;
        const struct = this.state.structures[structureId];
        if (!struct) continue;

        switch (struct.kind) {
          case "array": {
            const target =
              struct.elements.find((e) => e.elementId === edit.elementId) ??
              (edit.index !== undefined ? struct.elements[edit.index] : undefined);
            if (!target) continue;
            const nextVal = parseEditedPrimitive(edit.value, target.value);
            if (nextVal !== target.value) {
              target.value = nextVal;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "linked_list": {
            const target =
              struct.nodes.find((n) => n.nodeId === edit.elementId) ??
              (edit.index !== undefined ? struct.nodes[edit.index] : undefined);
            if (!target) continue;
            const nextVal = parseEditedPrimitive(edit.value, target.value);
            if (nextVal !== target.value) {
              target.value = nextVal;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "stack":
          case "queue": {
            const target =
              struct.items.find((it) => it.elementId === edit.elementId) ??
              (edit.index !== undefined ? struct.items[edit.index] : undefined);
            if (!target) continue;
            const nextVal = parseEditedPrimitive(edit.value, target.value);
            if (nextVal !== target.value) {
              target.value = nextVal;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "tree": {
            const target = struct.nodes[edit.elementId];
            if (!target) continue;
            const nextVal = parseEditedPrimitive(edit.value, target.value);
            if (nextVal !== target.value) {
              target.value = nextVal;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "graph": {
            const target = struct.nodes[edit.elementId];
            if (!target) continue;
            const nextLabel = edit.value.replace(/\r?\n/g, "").trim();
            if (nextLabel && nextLabel !== target.label) {
              target.label = nextLabel;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "trie": {
            const target = struct.nodes[edit.elementId];
            if (!target) continue;
            const nextChar = edit.value.replace(/\r?\n/g, "").trim();
            if (nextChar !== target.char) {
              target.char = nextChar;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "dp_table": {
            const target =
              (edit.row !== undefined && edit.col !== undefined
                ? struct.cells[edit.row]?.[edit.col]
                : undefined) ??
              struct.cells.flat().find((c) => c.elementId === edit.elementId);
            if (!target) continue;
            const nextVal = parseEditedPrimitive(edit.value, target.value);
            if (nextVal !== target.value) {
              target.value = nextVal;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "hashmap": {
            const target = struct.entries.find((e) => e.entryId === edit.elementId);
            if (!target) continue;
            const nextVal = parseEditedPrimitive(edit.value, target.value);
            if (nextVal !== target.value) {
              target.value = nextVal;
              struct.updatedAt = Date.now();
              this.count("writes");
              semanticChanged = true;
            }
            break;
          }
          case "call_stack":
            break;
        }
      }
    }

    if (payload.deletedNodeIds) {
      for (const nodeId of payload.deletedNodeIds) {
        if (this.state.nodes?.[nodeId]) {
          removeFreeformNode(this.state, { nodeId });
          semanticChanged = true;
        }
      }
    }

    if (payload.deletedEdgeIds) {
      for (const edgeId of payload.deletedEdgeIds) {
        if (this.state.edges?.[edgeId]) {
          delete this.state.edges[edgeId];
          semanticChanged = true;
        }
      }
    }

    if (payload.nodePositionEdits) {
      for (const edit of payload.nodePositionEdits) {
        const node = this.state.nodes?.[edit.nodeId];
        if (!node) continue;
        const nx = Math.round(edit.x);
        const ny = Math.round(edit.y);
        if (node.x !== nx || node.y !== ny) {
          node.x = nx;
          node.y = ny;
          node.updatedAt = Date.now();
          semanticChanged = true;
        }
      }
    }

    if (payload.nodeValueEdits) {
      for (const edit of payload.nodeValueEdits) {
        const node = this.state.nodes?.[edit.nodeId];
        if (!node) continue;
        const nextVal = parseEditedPrimitive(edit.value, node.value);
        if (nextVal !== node.value) {
          node.value = nextVal;
          if (node.kind === "graph_vertex" || node.kind === "trie_node") {
            node.label = String(nextVal ?? "");
          }
          node.updatedAt = Date.now();
          this.count("writes");
          semanticChanged = true;
        }
      }
    }

    if (payload.pointerMoves) {
      for (const mv of payload.pointerMoves) {
        const ptr = this.state.pointers[mv.pointerId];
        if (!ptr) continue;
        if (mv.targetKind === "null") {
          ptr.targetStructureId = CANVAS_STRUCTURE_ID;
          ptr.targetKind = "null";
          ptr.targetElementId = null;
          ptr.targetIndex = null;
          ptr.resolvedValue = null;
          ptr.detachedReason = undefined;
          ptr.updatedAt = Date.now();
          this.count("pointerMoves");
          semanticChanged = true;
        } else if (mv.targetKind === "node" && mv.elementId && this.state.nodes?.[mv.elementId]) {
          const targetNode = this.state.nodes[mv.elementId];
          ptr.targetStructureId = CANVAS_STRUCTURE_ID;
          ptr.targetKind = "node";
          ptr.targetElementId = targetNode.nodeId;
          ptr.targetIndex = null;
          ptr.resolvedValue = targetNode.value;
          ptr.detachedReason = undefined;
          ptr.updatedAt = Date.now();
          this.count("pointerMoves");
          semanticChanged = true;
        } else if (mv.targetKind === "structure" && mv.structureId && this.state.structures[mv.structureId]) {
          const s = this.state.structures[mv.structureId];
          try {
            const resolved = this.resolveTargetNodeInStructure(s, {
              index: mv.index ?? undefined,
              nodeId: mv.elementId ?? undefined,
            });
            ptr.targetStructureId = s.id;
            ptr.targetKind = "structure";
            ptr.targetElementId = resolved.elementId;
            ptr.targetIndex = resolved.index;
            ptr.resolvedValue = resolved.value;
            ptr.detachedReason = undefined;
            ptr.updatedAt = Date.now();
            this.count("pointerMoves");
            semanticChanged = true;
          } catch {
            // Ignore out-of-bounds drag target
          }
        }
      }
    }

    if (payload.structureLabelEdits) {
      for (const edit of payload.structureLabelEdits) {
        const struct = this.state.structures[edit.structureId];
        const nextLabel = edit.label.trim();
        if (!struct || !nextLabel) continue;
        if (struct.label !== nextLabel) {
          struct.label = nextLabel;
          struct.updatedAt = Date.now();
          semanticChanged = true;
        }
      }
    }

    if (payload.variableValueEdits) {
      for (const edit of payload.variableValueEdits) {
        const variable = this.state.variables[edit.name];
        if (!variable) continue;
        const raw = edit.value.trim();
        const lower = raw.toLowerCase();
        const isQuoted =
          (raw.startsWith('"') && raw.endsWith('"')) ||
          (raw.startsWith("'") && raw.endsWith("'"));
        const isLiteral =
          lower === "" ||
          lower === "null" ||
          lower === "true" ||
          lower === "false" ||
          /^-?\d+(\.\d+)?$/.test(raw) ||
          isQuoted;
        const startsWithEq = raw.startsWith("=") && !raw.startsWith("==");
        const looksFormula =
          startsWithEq ||
          (!isLiteral &&
            (/[+\-*/%<>!=&|?:()[\].]/.test(raw) ||
              (Boolean(
                this.state.pointers[raw] ||
                  Object.values(this.state.pointers).some((p) => p.name === raw) ||
                  this.state.structures[raw] ||
                  Object.values(this.state.structures).some(
                    (s) => s.label === raw,
                  ) ||
                  this.state.variables[raw],
              ))));
        if (looksFormula) {
          const expr = normalizeVariableExpression(raw);
          if (expr && variable.expression !== expr) {
            variable.expression = expr;
            variable.dependencies = [];
            delete variable.evaluationError;
            variable.updatedAt = Date.now();
            this.count("writes");
            semanticChanged = true;
          }
        } else {
          const nextVal = parseEditedPrimitive(edit.value, variable.value);
          if (variable.expression || nextVal !== variable.value) {
            delete variable.expression;
            delete variable.dependencies;
            delete variable.evaluationError;
            variable.value = nextVal;
            variable.updatedAt = Date.now();
            this.count("writes");
            semanticChanged = true;
          }
        }
      }
    }

    if (payload.userAnnotations !== undefined) {
      const prevJson = JSON.stringify(this.state.userAnnotations);
      const nextJson = JSON.stringify(payload.userAnnotations);
      if (prevJson !== nextJson) {
        this.state.userAnnotations = cloneValue(payload.userAnnotations);
        semanticChanged = true;
      }
    }

    if (payload.selection !== undefined) {
      const prevSel = JSON.stringify(this.state.selection);
      const nextSel = JSON.stringify(payload.selection);
      if (prevSel !== nextSel) {
        this.state.selection = cloneValue(payload.selection);
        semanticChanged = true;
      }
    }

    if (semanticChanged) {
      this.bumpVersion();
    }

    return {
      semanticChanged,
      state: this.getSnapshot(),
    };
  }
