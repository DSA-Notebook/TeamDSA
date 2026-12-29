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


export function projectToSemanticStateImpl(this: DsaStateEngineCtx) : SemanticState {
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    for (const struct of Object.values(this.state.structures)) {
      switch (struct.kind) {
        case "array": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              "ArrayContainer",
              struct.label || struct.id,
              { length: struct.elements.length },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const el of struct.elements) {
            const hl = this.state.highlights[el.elementId];
            entities.set(
              el.elementId,
              createSemanticEntity(
                el.elementId,
                "ArrayElement",
                String(el.value),
                {
                  index: el.index,
                  containerId: struct.id,
                  highlight: hl?.style,
                },
                {
                  value: el.value,
                  state: hl?.style,
                  semanticRole: "VALUE",
                },
              ),
            );
            relationships.set(
              `contains_${struct.id}_${el.elementId}`,
              createSemanticRelationship(
                `contains_${struct.id}_${el.elementId}`,
                struct.id,
                el.elementId,
                "contains",
              ),
            );
          }
          break;
        }
        case "linked_list": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              "LinkedListContainer",
              struct.label || struct.id,
              { length: struct.nodes.length, doubly: struct.doubly },
              { semanticRole: "CONTAINER" },
            ),
          );
          struct.nodes.forEach((node, idx) => {
            const hl = this.state.highlights[node.nodeId];
            entities.set(
              node.nodeId,
              createSemanticEntity(
                node.nodeId,
                "LinkedListNode",
                String(node.value),
                { index: idx, containerId: struct.id, highlight: hl?.style },
                { value: node.value, state: hl?.style, semanticRole: "VALUE" },
              ),
            );
            relationships.set(
              `contains_${struct.id}_${node.nodeId}`,
              createSemanticRelationship(
                `contains_${struct.id}_${node.nodeId}`,
                struct.id,
                node.nodeId,
                "contains",
              ),
            );
            if (node.nextId) {
              relationships.set(
                `next_${node.nodeId}_${node.nextId}`,
                createSemanticRelationship(
                  `next_${node.nodeId}_${node.nextId}`,
                  node.nodeId,
                  node.nextId,
                  "points-to",
                ),
              );
            }
          });
          break;
        }
        case "stack":
        case "queue": {
          const typeName = struct.kind === "stack" ? "StackContainer" : "QueueContainer";
          const itemType = struct.kind === "stack" ? "StackItem" : "QueueItem";
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              typeName,
              struct.label || struct.id,
              { length: struct.items.length, capacity: struct.capacity },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const it of struct.items) {
            const hl = this.state.highlights[it.elementId];
            entities.set(
              it.elementId,
              createSemanticEntity(
                it.elementId,
                itemType,
                String(it.value),
                { index: it.index, containerId: struct.id, highlight: hl?.style },
                { value: it.value, state: hl?.style, semanticRole: "VALUE" },
              ),
            );
            relationships.set(
              `contains_${struct.id}_${it.elementId}`,
              createSemanticRelationship(
                `contains_${struct.id}_${it.elementId}`,
                struct.id,
                it.elementId,
                "contains",
              ),
            );
          }
          break;
        }
        case "tree": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              "TreeContainer",
              struct.label || struct.id,
              { variant: struct.variant, nodeCount: Object.keys(struct.nodes).length },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const node of Object.values(struct.nodes)) {
            const hl = this.state.highlights[node.nodeId];
            entities.set(
              node.nodeId,
              createSemanticEntity(
                node.nodeId,
                "TreeNode",
                String(node.value),
                { containerId: struct.id, highlight: hl?.style },
                { value: node.value, state: hl?.style, semanticRole: "STATE_NODE" },
              ),
            );
            relationships.set(
              `contains_${struct.id}_${node.nodeId}`,
              createSemanticRelationship(
                `contains_${struct.id}_${node.nodeId}`,
                struct.id,
                node.nodeId,
                "contains",
              ),
            );
            if (node.leftId) {
              relationships.set(
                `left_${node.nodeId}_${node.leftId}`,
                createSemanticRelationship(
                  `left_${node.nodeId}_${node.leftId}`,
                  node.nodeId,
                  node.leftId,
                  "parent-child",
                ),
              );
            }
            if (node.rightId) {
              relationships.set(
                `right_${node.nodeId}_${node.rightId}`,
                createSemanticRelationship(
                  `right_${node.nodeId}_${node.rightId}`,
                  node.nodeId,
                  node.rightId,
                  "parent-child",
                ),
              );
            }
          }
          break;
        }
        case "graph": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              "GraphContainer",
              struct.label || struct.id,
              {
                directed: struct.directed,
                weighted: struct.weighted,
                nodeCount: Object.keys(struct.nodes).length,
                edgeCount: struct.edges.length,
              },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const node of Object.values(struct.nodes)) {
            const hl = this.state.highlights[node.nodeId];
            entities.set(
              node.nodeId,
              createSemanticEntity(
                node.nodeId,
                "GraphNode",
                node.label,
                { containerId: struct.id, highlight: hl?.style },
                {
                  value: node.value ?? node.label,
                  state: hl?.style,
                  semanticRole: "STATE_NODE",
                },
              ),
            );
            relationships.set(
              `contains_${struct.id}_${node.nodeId}`,
              createSemanticRelationship(
                `contains_${struct.id}_${node.nodeId}`,
                struct.id,
                node.nodeId,
                "contains",
              ),
            );
          }
          for (const edge of struct.edges) {
            relationships.set(
              edge.edgeId,
              createSemanticRelationship(
                edge.edgeId,
                edge.from,
                edge.to,
                "connects",
              ),
            );
          }
          break;
        }
        case "trie": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              "TrieContainer",
              struct.label || struct.id,
              { nodeCount: Object.keys(struct.nodes).length },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const node of Object.values(struct.nodes)) {
            entities.set(
              node.nodeId,
              createSemanticEntity(
                node.nodeId,
                "TrieNode",
                node.char || "root",
                { containerId: struct.id, isEnd: node.isEnd },
                { value: node.char, semanticRole: "STATE_NODE" },
              ),
            );
            for (const cid of Object.values(node.children)) {
              relationships.set(
                `trie_${node.nodeId}_${cid}`,
                createSemanticRelationship(`trie_${node.nodeId}_${cid}`, node.nodeId, cid, "parent-child"),
              );
            }
          }
          break;
        }
        case "dp_table": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              "DpTableContainer",
              struct.label || struct.id,
              { rows: struct.rows, cols: struct.cols },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const cell of struct.cells.flat()) {
            entities.set(
              cell.elementId,
              createSemanticEntity(
                cell.elementId,
                "DpCell",
                String(cell.value),
                { containerId: struct.id, row: cell.row, col: cell.col },
                { value: cell.value, semanticRole: "VALUE" },
              ),
            );
          }
          break;
        }
        case "hashmap": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              struct.variant === "set" ? "HashSetContainer" : "HashMapContainer",
              struct.label || struct.id,
              { length: struct.entries.length, variant: struct.variant },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const entry of struct.entries) {
            entities.set(
              entry.entryId,
              createSemanticEntity(
                entry.entryId,
                "HashMapEntry",
                struct.variant === "set"
                  ? entry.key
                  : `${entry.key}: ${String(entry.value)}`,
                { containerId: struct.id, key: entry.key },
                { value: entry.value, semanticRole: "VALUE" },
              ),
            );
          }
          break;
        }
        case "call_stack": {
          entities.set(
            struct.id,
            createSemanticEntity(
              struct.id,
              "CallStackContainer",
              struct.label || struct.id,
              { depth: struct.frames.length },
              { semanticRole: "CONTAINER" },
            ),
          );
          for (const frame of struct.frames) {
            entities.set(
              frame.frameId,
              createSemanticEntity(
                frame.frameId,
                "CallStackFrame",
                `${frame.fnName}(${frame.argsSummary})`,
                { containerId: struct.id, status: frame.status },
                { value: frame.returnValue ?? null, semanticRole: "STATE_NODE" },
              ),
            );
          }
          break;
        }
      }
    }

    for (const node of Object.values(this.state.nodes ?? {})) {
      entities.set(
        node.nodeId,
        createSemanticEntity(
          node.nodeId,
          `CanvasNode:${node.kind}`,
          node.label ?? String(node.value),
          { x: node.x, y: node.y, kind: node.kind },
          { value: node.value, semanticRole: "STATE_NODE" },
        ),
      );
      for (const [field, targetId] of Object.entries(node.fields ?? {})) {
        if (targetId) {
          relationships.set(
            `field_${node.nodeId}_${field}_${targetId}`,
            createSemanticRelationship(
              `field_${node.nodeId}_${field}_${targetId}`,
              node.nodeId,
              targetId,
              field,
            ),
          );
        }
      }
    }
    for (const edge of Object.values(this.state.edges ?? {})) {
      relationships.set(
        edge.edgeId,
        createSemanticRelationship(edge.edgeId, edge.fromNodeId, edge.toNodeId, "connects"),
      );
    }

    for (const ptr of Object.values(this.state.pointers)) {
      entities.set(
        ptr.id,
        createSemanticEntity(
          ptr.id,
          "Pointer",
          ptr.name,
          {
            bindingMode: ptr.bindingMode,
            targetStructureId: ptr.targetStructureId,
            targetIndex: ptr.targetIndex ?? undefined,
          },
          {
            value: ptr.targetIndex,
            state: ptr.detachedReason ? "detached" : "bound",
            semanticRole: "REFERENCE",
          },
        ),
      );
      if (ptr.targetElementId) {
        relationships.set(
          `points_${ptr.id}_${ptr.targetElementId}`,
          createSemanticRelationship(
            `points_${ptr.id}_${ptr.targetElementId}`,
            ptr.id,
            ptr.targetElementId,
            "points-to",
          ),
        );
      }
    }

    for (const variable of Object.values(this.state.variables)) {
      entities.set(
        variable.id,
        createSemanticEntity(
          variable.id,
          "Variable",
          `${variable.name} = ${String(variable.value)}`,
          { highlight: variable.highlight },
          {
            value: variable.value,
            semanticRole: "VARIABLE",
          },
        ),
      );
    }

    return createSemanticState(this.state.version, `dsa-state-${this.state.version}`, {
      name: `Notebook ${this.state.notebookId}`,
      entities,
      relationships,
      observations: this.state.comparisons.map((c) => c.summary),
    });
  }
