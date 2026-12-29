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


export function insertNodeIntoTreeInternalImpl(this: DsaStateEngineCtx, tree: TreeStructure,
    value: DsaPrimitiveValue,
    opts?: { parentId?: string; side?: "left" | "right"; nodeId?: string },) : TreeNodeData {
    const newNodeId = opts?.nodeId?.trim() || this.nextNodeId(tree.id);
    if (tree.nodes[newNodeId]) {
      throw new DsaStateError(
        "NODE_ALREADY_EXISTS",
        `Node '${newNodeId}' already exists in tree '${tree.id}'.`,
        { treeId: tree.id, nodeId: newNodeId },
      );
    }

    if (!tree.rootId) {
      const root: TreeNodeData = {
        nodeId: newNodeId,
        value,
        parentId: null,
        leftId: null,
        rightId: null,
      };
      tree.rootId = newNodeId;
      tree.nodes[newNodeId] = root;
      return root;
    }

    if (opts?.parentId) {
      const parent = tree.nodes[opts.parentId];
      if (!parent) {
        throw new DsaStateError(
          "NODE_NOT_FOUND",
          `Parent node '${opts.parentId}' was not found in tree '${tree.id}'.`,
          { treeId: tree.id, parentId: opts.parentId },
        );
      }
      const side =
        opts.side ??
        (parent.leftId === null ? "left" : parent.rightId === null ? "right" : undefined);
      if (!side) {
        throw new DsaStateError(
          "CHILD_SLOT_OCCUPIED",
          `Node '${parent.nodeId}' already has both left and right children.`,
          { treeId: tree.id, parentId: parent.nodeId },
        );
      }
      if (side === "left" && parent.leftId !== null) {
        throw new DsaStateError(
          "CHILD_SLOT_OCCUPIED",
          `Left child of '${parent.nodeId}' is already occupied.`,
          { treeId: tree.id, parentId: parent.nodeId, side },
        );
      }
      if (side === "right" && parent.rightId !== null) {
        throw new DsaStateError(
          "CHILD_SLOT_OCCUPIED",
          `Right child of '${parent.nodeId}' is already occupied.`,
          { treeId: tree.id, parentId: parent.nodeId, side },
        );
      }
      const node: TreeNodeData = {
        nodeId: newNodeId,
        value,
        parentId: parent.nodeId,
        leftId: null,
        rightId: null,
      };
      if (side === "left") parent.leftId = newNodeId;
      else parent.rightId = newNodeId;
      tree.nodes[newNodeId] = node;
      return node;
    }

    if (tree.variant === "bst") {
      let cur = tree.nodes[tree.rootId];
      while (cur) {
        const cmp = comparePrimitiveValues(value, cur.value);
        if (cmp === "<") {
          if (cur.leftId === null) {
            const node: TreeNodeData = {
              nodeId: newNodeId,
              value,
              parentId: cur.nodeId,
              leftId: null,
              rightId: null,
            };
            cur.leftId = newNodeId;
            tree.nodes[newNodeId] = node;
            return node;
          }
          cur = tree.nodes[cur.leftId];
        } else {
          if (cur.rightId === null) {
            const node: TreeNodeData = {
              nodeId: newNodeId,
              value,
              parentId: cur.nodeId,
              leftId: null,
              rightId: null,
            };
            cur.rightId = newNodeId;
            tree.nodes[newNodeId] = node;
            return node;
          }
          cur = tree.nodes[cur.rightId];
        }
      }
    }

    // Binary tree level-order insert
    const bfs: string[] = [tree.rootId];
    while (bfs.length > 0) {
      const curId = bfs.shift()!;
      const cur = tree.nodes[curId];
      if (!cur) continue;
      if (cur.leftId === null) {
        const node: TreeNodeData = {
          nodeId: newNodeId,
          value,
          parentId: cur.nodeId,
          leftId: null,
          rightId: null,
        };
        cur.leftId = newNodeId;
        tree.nodes[newNodeId] = node;
        return node;
      }
      if (cur.rightId === null) {
        const node: TreeNodeData = {
          nodeId: newNodeId,
          value,
          parentId: cur.nodeId,
          leftId: null,
          rightId: null,
        };
        cur.rightId = newNodeId;
        tree.nodes[newNodeId] = node;
        return node;
      }
      bfs.push(cur.leftId, cur.rightId);
    }

    throw new DsaStateError("TREE_INSERT_FAILED", `Failed to insert into tree '${tree.id}'.`);
  }

export function createTreeImpl(this: DsaStateEngineCtx, input: {
    id?: string;
    label?: string;
    variant?: "binary" | "bst";
    values?: (DsaPrimitiveValue | null)[];
    nodes?: Array<{
      nodeId: string;
      value: DsaPrimitiveValue;
      leftId?: string | null;
      rightId?: string | null;
    }>;
    rootId?: string | null;
    overwrite?: boolean;
  }) : {
    tree: TreeStructure;
  } {
    const variant = input.variant ?? "binary";
    const id = this.resolveStructureId(
      variant === "bst" ? "bst" : "tree",
      input.id,
      input.label,
      input.overwrite,
    );
    const now = Date.now();
    const tree: TreeStructure = {
      kind: "tree",
      id,
      label: input.label ?? id,
      variant,
      rootId: null,
      nodes: {},
      createdAt: now,
      updatedAt: now,
    };

    if (Array.isArray(input.nodes) && input.nodes.length > 0) {
      for (const spec of input.nodes) {
        tree.nodes[spec.nodeId] = {
          nodeId: spec.nodeId,
          value: spec.value,
          parentId: null,
          leftId: spec.leftId ?? null,
          rightId: spec.rightId ?? null,
        };
      }
      for (const node of Object.values(tree.nodes)) {
        if (node.leftId && tree.nodes[node.leftId]) {
          tree.nodes[node.leftId].parentId = node.nodeId;
        }
        if (node.rightId && tree.nodes[node.rightId]) {
          tree.nodes[node.rightId].parentId = node.nodeId;
        }
      }
      tree.rootId = input.rootId ?? input.nodes[0].nodeId;
    } else if (Array.isArray(input.values) && input.values.length > 0) {
      if (variant === "bst") {
        for (const val of input.values) {
          if (val === null) continue;
          this.insertNodeIntoTreeInternal(tree, val);
        }
      } else {
        // Level-order binary tree skipping null slots
        const slotNodes: Array<TreeNodeData | null> = [];
        for (let i = 0; i < input.values.length; i++) {
          const val = input.values[i];
          if (val === null) {
            slotNodes.push(null);
            continue;
          }
          const node: TreeNodeData = {
            nodeId: this.nextNodeId(id),
            value: val,
            parentId: null,
            leftId: null,
            rightId: null,
          };
          tree.nodes[node.nodeId] = node;
          slotNodes.push(node);
          if (i === 0) {
            tree.rootId = node.nodeId;
          } else {
            const parentIdx = Math.floor((i - 1) / 2);
            const parent = slotNodes[parentIdx];
            if (parent) {
              node.parentId = parent.nodeId;
              if (i % 2 === 1) parent.leftId = node.nodeId;
              else parent.rightId = node.nodeId;
            }
          }
        }
      }
    }

    this.state.structures[id] = tree;
    this.bumpVersion();
    return { tree: cloneValue(tree) };
  }

export function getTreeImpl(this: DsaStateEngineCtx, treeId: string) : {
    invalidNodes:string[];
    tree: TreeStructure;
    traversals: {
      inorder: DsaPrimitiveValue[];
      preorder: DsaPrimitiveValue[];
      postorder: DsaPrimitiveValue[];
      levelOrder: DsaPrimitiveValue[];
    };
    pointers: DsaPointer[];
    highlights: DsaHighlight[];
  } {
    const tree = this.requireStructure(treeId, "tree");
    const inorder: DsaPrimitiveValue[] = [];
    const preorder: DsaPrimitiveValue[] = [];
    const postorder: DsaPrimitiveValue[] = [];

    const visit = (nodeId: string | null) => {
      if (!nodeId || !tree.nodes[nodeId]) return;
      const n = tree.nodes[nodeId];
      preorder.push(n.value);
      visit(n.leftId);
      inorder.push(n.value);
      visit(n.rightId);
      postorder.push(n.value);
    };
    visit(tree.rootId);
    const levelOrder = this.collectTreeLevelOrder(tree).map((n) => n.value);

    const pointers = Object.values(this.state.pointers).filter(
      (p) => p.targetStructureId === treeId,
    );
    const highlights = Object.values(this.state.highlights).filter(
      (h) => h.structureId === treeId,
    );
    return {
      tree: cloneValue(tree),
      invalidNodes:[...treeInfo(tree).invalid],
      traversals: { inorder, preorder, postorder, levelOrder },
      pointers: cloneValue(pointers),
      highlights: cloneValue(highlights),
    };
  }

export function treeInsertNodeImpl(this: DsaStateEngineCtx, input: {
    treeId: string;
    value: DsaPrimitiveValue;
    parentId?: string;
    side?: "left" | "right";
    nodeId?: string;
  }) : {
    tree: TreeStructure;
    insertedNode: TreeNodeData;
  } {
    const tree = this.requireStructure(input.treeId, "tree");
    const insertedNode = this.insertNodeIntoTreeInternal(tree, input.value, {
      parentId: input.parentId,
      side: input.side,
      nodeId: input.nodeId,
    });
    tree.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { tree: cloneValue(tree), insertedNode: cloneValue(insertedNode) };
  }

export function treeRemoveNodeImpl(this: DsaStateEngineCtx, input: {
    treeId: string;
    nodeId: string;
    mode?: "bst" | "subtree";
  }) : {
    tree: TreeStructure;
    removedNodeIds: string[];
    updatedPointers: DsaPointer[];
  } {
    const tree = this.requireStructure(input.treeId, "tree");
    const target = tree.nodes[input.nodeId];
    if (!target) {
      throw new DsaStateError(
        "NODE_NOT_FOUND",
        `Node '${input.nodeId}' was not found in tree '${tree.id}'.`,
        { treeId: tree.id, nodeId: input.nodeId },
      );
    }

    const mode = input.mode ?? (tree.variant === "bst" ? "bst" : "subtree");
    const removedNodeIds: string[] = [];

    const spliceSingleChild = (node: TreeNodeData) => {
      const childId = node.leftId ?? node.rightId;
      if (childId && tree.nodes[childId]) {
        tree.nodes[childId].parentId = node.parentId;
      }
      if (!node.parentId) {
        tree.rootId = childId;
      } else {
        const parent = tree.nodes[node.parentId];
        if (parent) {
          if (parent.leftId === node.nodeId) parent.leftId = childId;
          else if (parent.rightId === node.nodeId) parent.rightId = childId;
        }
      }
      delete tree.nodes[node.nodeId];
      removedNodeIds.push(node.nodeId);
    };

    if (mode === "subtree") {
      const collect = (id: string | null) => {
        if (!id || !tree.nodes[id]) return;
        const n = tree.nodes[id];
        removedNodeIds.push(id);
        collect(n.leftId);
        collect(n.rightId);
      };
      collect(target.nodeId);

      if (!target.parentId) {
        tree.rootId = null;
      } else {
        const parent = tree.nodes[target.parentId];
        if (parent) {
          if (parent.leftId === target.nodeId) parent.leftId = null;
          else if (parent.rightId === target.nodeId) parent.rightId = null;
        }
      }
      for (const id of removedNodeIds) {
        delete tree.nodes[id];
      }
    } else {
      // BST removal
      if (target.leftId && target.rightId) {
        let successor = tree.nodes[target.rightId];
        while (successor.leftId && tree.nodes[successor.leftId]) {
          successor = tree.nodes[successor.leftId];
        }
        target.value = successor.value;
        spliceSingleChild(successor);
      } else {
        spliceSingleChild(target);
      }
    }

    if(tree.subtreeRoot&&!tree.nodes[tree.subtreeRoot])delete tree.subtreeRoot;
    const updatedPointers = this.detachPointersForRemovedNodes(
      tree.id,
      new Set(removedNodeIds),
      `Node was removed from tree '${tree.id}'.`,
    );
    tree.updatedAt = Date.now();
    this.bumpVersion("writes");

    return {
      tree: cloneValue(tree),
      removedNodeIds,
      updatedPointers,
    };
  }

export function treeUpdateNodeImpl(this: DsaStateEngineCtx, input: {
    treeId: string;
    nodeId: string;
    value: DsaPrimitiveValue;
  }) : {
    tree: TreeStructure;
    updatedNode: TreeNodeData;
  } {
    const tree = this.requireStructure(input.treeId, "tree");
    const node = tree.nodes[input.nodeId];
    if (!node) {
      throw new DsaStateError(
        "NODE_NOT_FOUND",
        `Node '${input.nodeId}' was not found in tree '${tree.id}'.`,
        { treeId: tree.id, nodeId: input.nodeId },
      );
    }
    node.value = input.value;
    tree.updatedAt = Date.now();
    this.bumpVersion("writes");
    return { tree: cloneValue(tree), updatedNode: cloneValue(node) };
  }

export function treeSearchImpl(this: DsaStateEngineCtx, input: {
    treeId: string;
    value: DsaPrimitiveValue;
    highlightPath?: boolean;
  }) : {
    tree: TreeStructure;
    found: boolean;
    nodeId: string | null;
    pathNodeIds: string[];
  } {
    const tree = this.requireStructure(input.treeId, "tree");
    this.count("lookups");
    const pathNodeIds: string[] = [];
    let foundNodeId: string | null = null;

    if (tree.rootId && tree.nodes[tree.rootId]) {
      if (tree.variant === "bst") {
        let cur: TreeNodeData | undefined = tree.nodes[tree.rootId];
        while (cur) {
          pathNodeIds.push(cur.nodeId);
          const cmp = comparePrimitiveValues(input.value, cur.value);
          if (cmp === "==") {
            foundNodeId = cur.nodeId;
            break;
          }
          cur = cmp === "<"
            ? cur.leftId ? tree.nodes[cur.leftId] : undefined
            : cur.rightId ? tree.nodes[cur.rightId] : undefined;
        }
      } else {
        const bfs: string[] = [tree.rootId];
        const visited = new Set<string>();
        while (bfs.length > 0) {
          const curId = bfs.shift()!;
          if (visited.has(curId)) continue;
          visited.add(curId);
          const cur = tree.nodes[curId];
          if (!cur) continue;
          pathNodeIds.push(cur.nodeId);
          if (comparePrimitiveValues(input.value, cur.value) === "==") {
            foundNodeId = cur.nodeId;
            break;
          }
          if (cur.leftId && tree.nodes[cur.leftId]) bfs.push(cur.leftId);
          if (cur.rightId && tree.nodes[cur.rightId]) bfs.push(cur.rightId);
        }
      }
    }

    if (input.highlightPath !== false) {
      for (const [hlId, hl] of Object.entries(this.state.highlights)) {
        if (hl.structureId === tree.id) {
          delete this.state.highlights[hlId];
        }
      }
      for (const nid of pathNodeIds) {
        this.state.highlights[nid] = {
          id: nid,
          structureId: tree.id,
          elementId: nid,
          index: null,
          style: nid === foundNodeId ? "found" : "visited",
          label: nid === foundNodeId ? "found" : undefined,
        };
      }
      this.bumpVersion();
    }

    return {
      tree: cloneValue(tree),
      found: foundNodeId !== null,
      nodeId: foundNodeId,
      pathNodeIds,
    };
  }
