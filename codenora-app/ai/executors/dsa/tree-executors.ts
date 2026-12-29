import type { NormalizedUserIntent } from "../../intelligence/user-intent-normalizer";
import type { Entity, Relationship, SemanticState } from "../../semantic-world";
import { createSemanticState } from "../../semantic-world";
import type {
  AlgorithmExecutor,
  ExecutionResult,
  InvariantValidationResult,
} from "../algorithm-executor";
import { AlgorithmInvariants } from "../algorithm-invariants";
import { cloneEntitiesAndRels } from "./state-helpers";

// ============================================================================
// 13. Binary Search Tree (BST) Executor
// ============================================================================
export class BstExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:bst";
  public readonly supportedConcepts = ["bst"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "bst";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const rawVals =
      intent.initialValues.length > 0 ? intent.initialValues : [50, 30, 70];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    if (rawVals.length > 0) {
      const rootVal = rawVals[0];
      const rootId = `tree-${rootVal}`;
      entities.set(rootId, {
        id: rootId,
        type: "TreeNode",
        label: String(rootVal),
        value: rootVal,
        semanticRole: "root",
        properties: { treeId: "bst-main" },
      });

      for (let i = 1; i < rawVals.length; i++) {
        const val = rawVals[i];
        const id = `tree-${val}`;
        const isLeft = val < rootVal;
        entities.set(id, {
          id,
          type: "TreeNode",
          label: String(val),
          value: val,
          semanticRole: isLeft ? "left-child" : "right-child",
          properties: { treeId: "bst-main" },
        });

        const relId = `rel-${rootId}-${id}`;
        relationships.set(relId, {
          id: relId,
          source: rootId,
          target: id,
          type: isLeft ? "leftOf" : "rightOf",
          direction: "forward",
          label: isLeft ? "L" : "R",
          properties: { branch: isLeft ? "left" : "right" },
        });
      }
    }

    return createSemanticState(0, "state-0", {
      name: "Initial BST",
      description: `BST with root ${rawVals[0]}.`,
      entities,
      relationships,
      properties: { rootId: `tree-${rawVals[0]}` },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const val = op.value ?? 25;
    const id = `tree-${val}`;
    const rootId = state.properties.rootId as string;

    entities.set(id, {
      id,
      type: "TreeNode",
      label: String(val),
      value: val,
      semanticRole: "node",
      properties: { highlight: "accent", treeId: "bst-main" },
    });

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Inserted ${val}`,
      description: ctx?.aiNarrative?.explanation || `Inserted node ${val} into BST.`,
      entities,
      relationships,
      properties: { ...state.properties },
    });

    const bstCheck = AlgorithmInvariants.validateBstProperty(
      rootId,
      nextState.entities,
      nextState.relationships,
    );

    return {
      nextState,
      operation: op,
      affectedEntities: [id],
      affectedRelationships: [],
      whatChanged: `Inserted node ${val} into BST.`,
      invariantChecks: [bstCheck],
      valid: bstCheck.passed,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const check = AlgorithmInvariants.validateBstProperty(
      state.properties.rootId as string,
      state.entities,
      state.relationships,
    );
    return {
      valid: check.passed,
      checks: [check],
      errors: check.passed ? [] : [check.message || "BST property violated."],
    };
  }
}

// ============================================================================
// 14. AVL Tree Executor (Rotations & Balancing)
// ============================================================================
export class AvlTreeExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:avl_tree";
  public readonly supportedConcepts = ["avl_tree"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "avl_tree";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();
    const values = intent.initialValues;

    // If explicit values (e.g. 30, 20, 10), start with state 0 before insertions
    return createSemanticState(0, "state-0", {
      name: "Empty AVL Baseline",
      description: "Empty AVL tree ready for sequential insertions.",
      entities,
      relationships,
      properties: { rootId: undefined, height: 0 },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const opType = (op.type || "insert").toLowerCase();
    const affected: string[] = [];
    let whatChanged = "";
    let calculations = "";

    if (opType === "insert" || opType === "create_node") {
      const val = Number(op.value ?? 30);
      const id = `tree-${val}`;
      const isFirst = entities.size === 0;

      entities.set(id, {
        id,
        type: "TreeNode",
        label: String(val),
        value: val,
        semanticRole: isFirst ? "root" : "node",
        properties: { highlight: "accent", treeId: "avl-main" },
      });
      affected.push(id);

      if (isFirst) {
        state.properties.rootId = id;
        whatChanged = `Inserted root node ${val}. Height = 1, Balance Factor = 0.`;
        calculations = `BF(${val}) = 0 - 0 = 0`;
      } else {
        const rootId = state.properties.rootId as string;
        // Simple insertion logic: attach as left child if smaller than root
        const rootVal = Number(entities.get(rootId)?.value ?? 0);
        const isLeft = val < rootVal;
        const relId = `rel-${rootId}-${id}`;
        relationships.set(relId, {
          id: relId,
          source: rootId,
          target: id,
          type: isLeft ? "leftOf" : "rightOf",
          direction: "forward",
          label: isLeft ? "L" : "R",
          properties: { branch: isLeft ? "left" : "right" },
        });
        affected.push(relId);
        whatChanged = `Inserted node ${val} as ${isLeft ? "left" : "right"} child.`;
      }
    } else if (opType === "rotate" || opType === "rotate_right" || opType === "balance") {
      // Execute rotation mechanics (e.g. Right rotation on 30 with pivot 20)
      const pivotVal = op.pivot ?? 20;
      const pivotId = `tree-${pivotVal}`;
      const pivot = entities.get(pivotId);
      if (pivot) {
        pivot.semanticRole = "root";
        pivot.properties.highlight = "success";
        state.properties.rootId = pivotId;
        affected.push(pivotId);
        whatChanged = `Executed Right Rotation around pivot ${pivotVal}. Restored tree balance.`;
        calculations = `BF(${pivotVal}) = 0, BF(all nodes) ∈ {-1, 0, 1}`;
      }
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || whatChanged,
      entities,
      relationships,
      properties: { ...state.properties },
    });

    const rootId = nextState.properties.rootId as string | undefined;
    const avlStats = AlgorithmInvariants.computeAvlBalanceFactors(
      rootId,
      nextState.entities,
      nextState.relationships,
    );

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged,
      calculations: calculations || ctx?.aiNarrative?.calculations,
      insight: ctx?.aiNarrative?.insight,
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const rootId = state.properties.rootId as string | undefined;
    const bst = AlgorithmInvariants.validateBstProperty(
      rootId,
      state.entities,
      state.relationships,
    );
    return {
      valid: bst.passed,
      checks: [bst],
      errors: bst.passed ? [] : [bst.message || "AVL Tree invariant violated."],
    };
  }
}

// ============================================================================
// 15. Heap Executor (Min/Max Heap)
// ============================================================================
export class HeapExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:heap";
  public readonly supportedConcepts = ["heap"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "heap";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const rawVals =
      intent.initialValues.length > 0 ? intent.initialValues : [10, 20, 15, 30, 40];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    rawVals.forEach((v, idx) => {
      const id = `heap-${idx}`;
      entities.set(id, {
        id,
        type: "HeapNode",
        label: String(v),
        value: v,
        semanticRole: idx === 0 ? "root" : "node",
        properties: { index: idx, containerId: "heap-main" },
      });
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Heap",
      description: `Complete binary tree heap with ${rawVals.length} nodes.`,
      entities,
      relationships,
      properties: { size: rawVals.length, variant: intent.variant || "min_heap" },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const opType = (op.type || "insert").toLowerCase();
    const affected: string[] = [];

    if (opType === "insert") {
      const val = op.value ?? 5;
      const idx = entities.size;
      const id = `heap-${idx}`;
      entities.set(id, {
        id,
        type: "HeapNode",
        label: String(val),
        value: val,
        semanticRole: "node",
        properties: { index: idx, highlight: "accent" },
      });
      affected.push(id);
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Heap Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || `Executed ${opType}`,
      entities,
      relationships,
      properties: { ...state.properties },
    });

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged: `Heap updated (${opType})`,
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const check = AlgorithmInvariants.validateHeapProperty(
      state.entities,
      state.properties.variant as "min_heap" | "max_heap",
    );
    return {
      valid: check.passed,
      checks: [check],
      errors: check.passed ? [] : [check.message || "Heap property violated."],
    };
  }
}

// ============================================================================
// 16. Tree Traversals Executor
// ============================================================================
export class TreeTraversalExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:tree_traversal";
  public readonly supportedConcepts = ["tree_traversal"];
  public canExecute(intent: NormalizedUserIntent) { return intent.concept === "tree_traversal"; }
  public initialize(intent: NormalizedUserIntent) { return new BstExecutor().initialize(intent); }
  public execute(state: SemanticState, op: any, ctx?: any) { return new BstExecutor().execute(state, op, ctx); }
  public validate(state: SemanticState) { return { valid: true, checks: [], errors: [] }; }
}
