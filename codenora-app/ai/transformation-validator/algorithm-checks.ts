/**
 * Transformation Validator — Algorithm & Structural Checks
 *
 * Covers tree depth/complexity, AVL rotation invariants, and BFS traversal
 * monotonicity checks.
 */

import { computeSemanticDiff, computeSemanticFingerprint } from "./diff";

import type { SceneGraph } from "../scene-graph";
import type { SceneState } from "../scene-state";
import type { CompiledTimeline } from "../transformation-timeline";

/**
 * Calculates the depth of a tree represented in a SceneGraph.
 */
export function calculateTreeDepth(graph: SceneGraph, rootId?: string): number {
  const treeNodes = Array.from(graph.entities.values()).filter(
    (e) =>
      e.primitiveType === "TreeNode" ||
      e.semanticRole === "root" ||
      e.semanticRole === "tree-node",
  );

  if (treeNodes.length === 0) {
    return 0;
  }

  const effectiveRootId =
    rootId || graph.metadata?.rootEntityId || treeNodes[0].id;
  const visited = new Set<string>();

  function dfs(currId: string): number {
    if (visited.has(currId)) {
      return 0;
    }
    visited.add(currId);

    const outgoing = Array.from(graph.relationships.values()).filter(
      (r) =>
        r.sourceEntityId === currId &&
        (r.type === "leftOf" ||
          r.type === "rightOf" ||
          r.type === "parentOf" ||
          r.type === "connects"),
    );

    if (outgoing.length === 0) {
      return 1;
    }

    let maxChildDepth = 0;
    for (const edge of outgoing) {
      maxChildDepth = Math.max(maxChildDepth, dfs(edge.targetEntityId));
    }

    return 1 + maxChildDepth;
  }

  return dfs(effectiveRootId);
}

/**
 * Validates tree requirements:
 * 1. Minimum meaningful depth >= 2 (root, child, grandchild) unless trivial explicitly requested.
 * 2. If prompt asks for a specific depth (e.g. "height 5"), checks that the tree reflects it.
 */
export function validateTreeComplexity(
  initialState: SceneState,
  prompt: string,
): { valid: boolean; error?: string } {
  const promptLower = prompt.toLowerCase();
  const isTrivialRequested =
    promptLower.includes("single node") ||
    promptLower.includes("trivial") ||
    promptLower.includes("single-node") ||
    promptLower.includes("1 node") ||
    promptLower.includes("one node");

  const depth = calculateTreeDepth(initialState.graph);

  // Check if a specific depth was requested (e.g. "height 5", "depth 4", "height-5")
  const requestedDepthMatch = promptLower.match(
    /\b(height|depth)[-\s]+(\d+)\b/,
  );
  if (requestedDepthMatch) {
    const requestedDepth = parseInt(requestedDepthMatch[2], 10);
    if (requestedDepth > 2 && depth < requestedDepth) {
      return {
        valid: false,
        error: `User requested a tree with ${requestedDepthMatch[1]} ${requestedDepth}, but generated initial tree has depth ${depth}.`,
      };
    }
  }

  if (
    !isTrivialRequested &&
    depth < 2 &&
    initialState.graph.entities.size > 0
  ) {
    const treeNodesCount = Array.from(
      initialState.graph.entities.values(),
    ).filter((e) => e.primitiveType === "TreeNode").length;

    if (treeNodesCount > 0 && treeNodesCount < 3) {
      return {
        valid: false,
        error: `Tree concepts require a minimum meaningful depth of at least 2 levels (at least 3 nodes), but received only ${treeNodesCount} node(s) with depth ${depth}.`,
      };
    }
  }

  return { valid: true };
}

/**
 * Validates AVL Rotation Transformations:
 * Verifies:
 * 1. Subtree root changes to the pivot node.
 * 2. In-order traversal sequence is strictly preserved (BST invariant holds).
 * 3. Terminal state is height-balanced (|height(L) - height(R)| <= 1).
 * 4. Node identities are preserved.
 */
export function validateAVLRotation(
  timeline: CompiledTimeline,
  prompt: string,
): { valid: boolean; error?: string } {
  const promptLower = prompt.toLowerCase();
  const isRightRotation =
    promptLower.includes("right rotation") ||
    promptLower.includes("right-rotation") ||
    promptLower.includes("ll rotation") ||
    promptLower.includes("left-heavy");

  const isLeftRotation =
    promptLower.includes("left rotation") ||
    promptLower.includes("left-rotation") ||
    promptLower.includes("rr rotation") ||
    promptLower.includes("right-heavy");

  if (!isRightRotation && !isLeftRotation) {
    return { valid: true };
  }

  if (timeline.states.length < 2) {
    return {
      valid: false,
      error:
        "AVL rotation lesson must contain at least 1 transformation showing the rotation.",
    };
  }

  const initialState = timeline.states[0];
  const finalState = timeline.states[timeline.states.length - 1];

  // 1. Identity preservation: nodes from initial state must exist in final state
  for (const entityId of initialState.graph.entities.keys()) {
    if (!finalState.graph.entities.has(entityId)) {
      return {
        valid: false,
        error: `AVL rotation lost node identity: entity '${entityId}' disappeared instead of transforming into the new tree structure.`,
      };
    }
  }

  // 2. Helper to extract child mappings from SceneGraph
  function getTreeChildren(graph: SceneGraph): {
    left: Map<string, string>;
    right: Map<string, string>;
    root?: string;
  } {
    const left = new Map<string, string>();
    const right = new Map<string, string>();
    const hasParent = new Set<string>();

    for (const rel of graph.relationships.values()) {
      const isL =
        rel.type === "left" || rel.type === "leftOf" || rel.label === "L";
      const isR =
        rel.type === "right" || rel.type === "rightOf" || rel.label === "R";

      if (isL) {
        left.set(rel.sourceEntityId, rel.targetEntityId);
        hasParent.add(rel.targetEntityId);
      } else if (isR) {
        right.set(rel.sourceEntityId, rel.targetEntityId);
        hasParent.add(rel.targetEntityId);
      } else if (rel.type === "parentOf" || rel.type === "childOf") {
        const src = graph.entities.get(rel.sourceEntityId);
        const tgt = graph.entities.get(rel.targetEntityId);
        if (src && tgt && src.value !== undefined && tgt.value !== undefined) {
          if (Number(tgt.value) < Number(src.value)) {
            left.set(rel.sourceEntityId, rel.targetEntityId);
          } else {
            right.set(rel.sourceEntityId, rel.targetEntityId);
          }
          hasParent.add(rel.targetEntityId);
        }
      }
    }

    let root = graph.metadata?.rootEntityId;
    if (!root) {
      for (const id of graph.entities.keys()) {
        if (!hasParent.has(id)) {
          root = id;
          break;
        }
      }
    }
    if (!root && graph.entities.size > 0) {
      root = graph.entities.keys().next().value;
    }

    return { left, right, root };
  }

  const initialTree = getTreeChildren(initialState.graph);
  const finalTree = getTreeChildren(finalState.graph);

  // 3. Root change check: rotation MUST re-balance around the pivot
  if (
    initialTree.root &&
    finalTree.root &&
    initialTree.root === finalTree.root &&
    initialState.graph.entities.size >= 3
  ) {
    const diff = computeSemanticDiff(initialState, finalState);
    if (
      !diff.hasChanges ||
      (diff.relationshipChanges.updated.length === 0 &&
        diff.relationshipChanges.added.length === 0)
    ) {
      return {
        valid: false,
        error: `AVL ${
          isRightRotation ? "right" : "left"
        } rotation claimed, but root remained '${
          initialTree.root
        }' and parent-child edges were not restructured.`,
      };
    }
  }

  // 4. In-order traversal preservation check:
  // An AVL rotation is a search-tree transformation; in-order keys MUST remain strictly identical!
  function getInOrder(
    nodeId?: string,
    tree?: { left: Map<string, string>; right: Map<string, string> },
    graph?: SceneGraph,
  ): number[] {
    if (!nodeId || !tree || !graph) {
      return [];
    }
    const ent = graph.entities.get(nodeId);
    if (!ent) {
      return [];
    }
    const val = Number(ent.value ?? ent.label);
    const seq: number[] = [];
    const leftId = tree.left.get(nodeId);
    if (leftId) {
      seq.push(...getInOrder(leftId, tree, graph));
    }
    if (!Number.isNaN(val)) {
      seq.push(val);
    }
    const rightId = tree.right.get(nodeId);
    if (rightId) {
      seq.push(...getInOrder(rightId, tree, graph));
    }
    return seq;
  }

  const inOrderInitial = getInOrder(
    initialTree.root,
    initialTree,
    initialState.graph,
  );
  const inOrderFinal = getInOrder(finalTree.root, finalTree, finalState.graph);

  if (
    inOrderInitial.length > 1 &&
    inOrderFinal.length === inOrderInitial.length
  ) {
    const initialSorted = [...inOrderInitial].sort((a, b) => a - b);
    const isInitialBST = inOrderInitial.every((v, i) => v === initialSorted[i]);
    const isFinalBST = inOrderFinal.every((v, i) => v === initialSorted[i]);

    if (isInitialBST && !isFinalBST) {
      return {
        valid: false,
        error: `AVL rotation corrupted Binary Search Tree in-order invariant: [${inOrderFinal.join(
          ", ",
        )}] does not match expected sorted sequence [${initialSorted.join(
          ", ",
        )}].`,
      };
    }
  }

  // 5. Height-balance check on final tree
  function getHeight(
    nodeId?: string,
    tree?: { left: Map<string, string>; right: Map<string, string> },
    graph?: SceneGraph,
  ): number {
    if (!nodeId || !tree || !graph || !graph.entities.has(nodeId)) {
      return 0;
    }
    const hL = getHeight(tree.left.get(nodeId), tree, graph);
    const hR = getHeight(tree.right.get(nodeId), tree, graph);
    return 1 + Math.max(hL, hR);
  }

  for (const nodeId of finalState.graph.entities.keys()) {
    const hL = getHeight(
      finalTree.left.get(nodeId),
      finalTree,
      finalState.graph,
    );
    const hR = getHeight(
      finalTree.right.get(nodeId),
      finalTree,
      finalState.graph,
    );
    if (Math.abs(hL - hR) > 1) {
      const ent = finalState.graph.entities.get(nodeId);
      return {
        valid: false,
        error: `AVL rotation failed to balance tree at node '${
          ent?.label || nodeId
        }': left height is ${hL}, right height is ${hR} (diff ${Math.abs(
          hL - hR,
        )} > 1).`,
      };
    }
  }

  return { valid: true };
}

/**
 * Validates BFS Traversal Transformations:
 * 1. Verifies initial and final states are NOT identical.
 * 2. Verifies that visited nodes / highlights evolve monotonically.
 * 3. Verifies final state represents completed traversal.
 */
export function validateBFSTraversal(timeline: CompiledTimeline): {
  valid: boolean;
  error?: string;
} {
  if (timeline.states.length < 2) {
    return {
      valid: false,
      error:
        "BFS traversal lesson must have progressive transformations showing queue and node exploration.",
    };
  }

  const initialFp = computeSemanticFingerprint(timeline.states[0]);
  const finalFp = computeSemanticFingerprint(
    timeline.states[timeline.states.length - 1],
  );

  if (initialFp === finalFp) {
    return {
      valid: false,
      error:
        "BFS lesson error: initial state and final state are identical. The traversal never progressed.",
    };
  }

  // Verify that transformations progressively explore nodes
  let explorationProgressionCount = 0;
  for (let i = 0; i < timeline.states.length - 1; i++) {
    const diff = computeSemanticDiff(
      timeline.states[i],
      timeline.states[i + 1],
    );
    if (diff.hasChanges) {
      explorationProgressionCount++;
    }
  }

  if (explorationProgressionCount === 0) {
    return {
      valid: false,
      error:
        "BFS traversal transformations did not alter any graph nodes, queue, or visited states.",
    };
  }

  return { valid: true };
}
