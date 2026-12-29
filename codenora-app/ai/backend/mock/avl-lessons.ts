/**
 * Mock Teaching Provider — AVL Tree Fixtures & Dynamic Builder
 */

import type { TeachingResponse } from "../../teaching-contract";
import type { TeachingStep } from "../../visual-dsl";

export function getAVLSteps(): TeachingStep[] {
  return [
    {
      id: "avl-step-1",
      step_number: 1,
      title: "Case 1: Left-Left (LL) Heavy — Single Right Rotation",
      explanation:
        "When a new node (10) is inserted into the left subtree of the left child (20), node 30 becomes unbalanced with a balance factor of +2. A single clockwise Right Rotation about node 30 elevates node 20 to the root, moving node 30 to its right child and restoring perfect balance.",
      calculations:
        "BF(node) = height(left) - height(right)\nBF(10) = 0 - 0 = 0\nBF(20) = 1 - 0 = +1\nBF(30) = height(20) - height(null) = 2 - 0 = +2 (UNBALANCED)\nAction: Rotate Right about 30 -> 20 becomes root, 10 left, 30 right",
      insight:
        "Rule (LL Case): When Balance Factor > +1 and Left Child Balance Factor >= 0, perform a single Right Rotation around the unbalanced ancestor.",
      visual_actions: [
        {
          type: "create_tree",
          id: "avl-tree-ll",
          root: "n30",
          nodes: [
            { id: "n30", value: 30, left: "n20", highlight: "mid" },
            { id: "n20", value: 20, left: "n10", highlight: "low" },
            { id: "n10", value: 10, highlight: "low" },
          ],
        },
      ],
    },
    {
      id: "avl-step-2",
      step_number: 2,
      title: "Case 2: Right-Right (RR) Heavy — Single Left Rotation",
      explanation:
        "When a new node (30) is inserted into the right subtree of the right child (20), node 10 becomes unbalanced with a balance factor of -2. A single counter-clockwise Left Rotation about node 10 elevates node 20 to the root, placing 10 as its left child and 30 as its right child.",
      calculations:
        "BF(node) = height(left) - height(right)\nBF(30) = 0 - 0 = 0\nBF(20) = 0 - 1 = -1\nBF(10) = height(null) - height(20) = 0 - 2 = -2 (UNBALANCED)\nAction: Rotate Left about 10 -> 20 becomes root, 10 left, 30 right",
      insight:
        "Rule (RR Case): When Balance Factor < -1 and Right Child Balance Factor <= 0, perform a single Left Rotation around the unbalanced ancestor.",
      visual_actions: [
        {
          type: "create_tree",
          id: "avl-tree-rr",
          root: "n10",
          nodes: [
            { id: "n10", value: 10, right: "n20", highlight: "mid" },
            { id: "n20", value: 20, right: "n30", highlight: "low" },
            { id: "n30", value: 30, highlight: "high" },
          ],
        },
      ],
    },
    {
      id: "avl-step-3",
      step_number: 3,
      title:
        "Case 3: Left-Right (LR) Heavy — Double Rotation (Left then Right)",
      explanation:
        "A zig-zag imbalance occurs when node 20 is inserted into the right subtree of left child 10. Node 30 has balance factor +2 while child 10 has -1. A single rotation cannot fix a zig-zag. We first rotate left child 10 Left to transform into a straight LL chain [30 -> 20 -> 10], then rotate root 30 Right.",
      calculations:
        "BF(10) = 0 - 1 = -1 (right-heavy child)\nBF(30) = 2 - 0 = +2 (left-heavy root -> LR Zig-Zag!)\nPhase 1: Rotate Left(10) -> child becomes 20 with left: 10\nPhase 2: Rotate Right(30) -> 20 becomes root, left: 10, right: 30 (all BF = 0)",
      insight:
        "Rule (LR Case): When Balance Factor > +1 and Left Child Balance Factor < 0, perform a Left Rotation on the left child, followed by a Right Rotation on the root.",
      visual_actions: [
        {
          type: "create_tree",
          id: "avl-tree-lr",
          root: "n30",
          nodes: [
            { id: "n30", value: 30, left: "n10", highlight: "mid" },
            { id: "n10", value: 10, right: "n20", highlight: "low" },
            { id: "n20", value: 20, highlight: "mid" },
          ],
        },
      ],
    },
    {
      id: "avl-step-4",
      step_number: 4,
      title:
        "Case 4: Right-Left (RL) Heavy — Double Rotation (Right then Left)",
      explanation:
        "A zag-zig imbalance occurs when node 20 is inserted into the left subtree of right child 30. Node 10 has balance factor -2 while child 30 has +1. We first rotate right child 30 Right to convert into a straight RR chain [10 -> 20 -> 30], then rotate root 10 Left to achieve balance.",
      calculations:
        "BF(30) = 1 - 0 = +1 (left-heavy child)\nBF(10) = 0 - 2 = -2 (right-heavy root -> RL Zag-Zig!)\nPhase 1: Rotate Right(30) -> right child becomes 20 with right: 30\nPhase 2: Rotate Left(10) -> 20 becomes root, left: 10, right: 30 (all BF = 0)",
      insight:
        "Rule (RL Case): When Balance Factor < -1 and Right Child Balance Factor > 0, perform a Right Rotation on the right child, followed by a Left Rotation on the root.",
      visual_actions: [
        {
          type: "create_tree",
          id: "avl-tree-rl",
          root: "n10",
          nodes: [
            { id: "n10", value: 10, right: "n30", highlight: "mid" },
            { id: "n30", value: 30, left: "n20", highlight: "low" },
            { id: "n20", value: 20, highlight: "mid" },
          ],
        },
      ],
    },
  ];
}

export function buildDynamicAvlLesson(values: number[]): TeachingResponse {
  interface AvlNode {
    val: number;
    height: number;
    left: AvlNode | null;
    right: AvlNode | null;
  }

  const getHeight = (n: AvlNode | null): number => (n ? n.height : 0);
  const getBalance = (n: AvlNode | null): number =>
    n ? getHeight(n.left) - getHeight(n.right) : 0;
  const updateHeight = (n: AvlNode): void => {
    n.height = 1 + Math.max(getHeight(n.left), getHeight(n.right));
  };

  const rotateRight = (y: AvlNode): AvlNode => {
    const x = y.left!;
    const t2 = x.right;
    x.right = y;
    y.left = t2;
    updateHeight(y);
    updateHeight(x);
    return x;
  };

  const rotateLeft = (x: AvlNode): AvlNode => {
    const y = x.right!;
    const t2 = y.left;
    y.left = x;
    x.right = t2;
    updateHeight(x);
    updateHeight(y);
    return y;
  };

  const toTreeAction = (
    root: AvlNode | null,
    highlightVal?: number,
    highlightColor: "primary" | "warning" | "success" = "primary",
  ) => {
    if (!root) return [];
    const nodes: Array<{
      id: string;
      value: number;
      left?: string;
      right?: string;
      highlight?: "primary" | "warning" | "success";
    }> = [];
    const visit = (node: AvlNode | null) => {
      if (!node) return;
      nodes.push({
        id: `n${node.val}`,
        value: node.val,
        left: node.left ? `n${node.left.val}` : undefined,
        right: node.right ? `n${node.right.val}` : undefined,
        highlight: node.val === highlightVal ? highlightColor : undefined,
      });
      visit(node.left);
      visit(node.right);
    };
    visit(root);
    return [
      {
        type: "create_tree" as const,
        id: "avl-tree",
        root: `n${root.val}`,
        nodes,
      },
    ];
  };

  let root: AvlNode | null = null;
  const transformations: any[] = [];
  let initialScene: any[] = [];
  const explanationSteps: string[] = [];

  const insertNode = (
    node: AvlNode | null,
    val: number,
    rotations: string[],
  ): AvlNode => {
    if (!node) {
      return { val, height: 1, left: null, right: null };
    }
    if (val < node.val) {
      node.left = insertNode(node.left, val, rotations);
    } else if (val > node.val) {
      node.right = insertNode(node.right, val, rotations);
    } else {
      return node;
    }

    updateHeight(node);
    const bf = getBalance(node);

    if (bf > 1 && node.left && val < node.left.val) {
      rotations.push(`LL Right Rotation at ${node.val}`);
      return rotateRight(node);
    }
    if (bf < -1 && node.right && val > node.right.val) {
      rotations.push(`RR Left Rotation at ${node.val}`);
      return rotateLeft(node);
    }
    if (bf > 1 && node.left && val > node.left.val) {
      rotations.push(`LR Double Rotation at ${node.val}`);
      node.left = rotateLeft(node.left);
      return rotateRight(node);
    }
    if (bf < -1 && node.right && val < node.right.val) {
      rotations.push(`RL Double Rotation at ${node.val}`);
      node.right = rotateRight(node.right);
      return rotateLeft(node);
    }
    return node;
  };

  for (let idx = 0; idx < values.length; idx++) {
    const val = values[idx];
    const rotations: string[] = [];
    const currentRoot = insertNode(root, val, rotations);
    root = currentRoot;
    const treeActions = toTreeAction(
      currentRoot,
      val,
      rotations.length > 0 ? "warning" : "primary",
    );
    const rootBf = getBalance(currentRoot);
    const treeHeight = getHeight(currentRoot);

    const rotationNote =
      rotations.length > 0
        ? ` Rebalanced via ${rotations.join(", ")}.`
        : " Tree remains AVL-balanced.";

    const stepExplanation = `Inserted ${val}.${rotationNote} Root=${currentRoot.val}, Height=${treeHeight}, Root BF=${rootBf}.`;
    explanationSteps.push(stepExplanation);

    if (idx === 0) {
      initialScene = treeActions;
    } else {
      transformations.push({
        id: `avl-step-${idx}`,
        title: `Insert ${val}${rotations.length > 0 ? ` (${rotations[0]})` : ""}`,
        explanation: stepExplanation,
        calculations: `Height=${treeHeight} | Root BF=${rootBf}${rotations.length > 0 ? ` | ${rotations.join("; ")}` : ""}`,
        operations: treeActions,
      });
    }
  }

  const finalRoot = root as AvlNode | null;
  const finalScene = toTreeAction(finalRoot, finalRoot?.val, "success");
  transformations.push({
    id: `avl-step-complete`,
    title: "Balanced AVL Tree Complete",
    explanation: `Inserted all ${values.length} keys [${values.join(", ")}]. Every node satisfies |BF| <= 1. Time: O(n log n) total, O(log n) per insertion.`,
    calculations: `Nodes=${values.length} | Height=${getHeight(root)} | Root BF=${getBalance(root)}`,
    operations: finalScene,
  });

  return {
    topic: `AVL Tree (${values.length} Insertions)`,
    message: `Constructed a balanced AVL Tree from [${values.join(", ")}] with automatic LL, RR, LR, and RL rotations.`,
    visual_actions: initialScene,
    visualLesson: {
      id: `lesson-avl-${Date.now()}`,
      title: `AVL Tree (${values.length} Insertions)`,
      concept: "avl_tree",
      initialScene,
      transformations,
      capabilities: ["explain", "code", "analyze", "practice"],
    },
    explanation_steps: explanationSteps,
  };
}
