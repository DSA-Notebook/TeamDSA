/**
 * SMART ZERO Deterministic Engine — Tree Simulators (AVL & BST)
 */

import type { TeachingResponse } from "../../teaching-contract";

// ==========================================================================
// 1. AVL Tree Simulator (Exact Heights, Balance Factors, Before/After Rotations)
// ==========================================================================
export function simulateAvlTree(values: number[]): TeachingResponse {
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

  const cloneTree = (n: AvlNode | null): AvlNode | null => {
    if (!n) return null;
    return {
      val: n.val,
      height: n.height,
      left: cloneTree(n.left),
      right: cloneTree(n.right),
    };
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
    treeRoot: AvlNode | null,
    highlights: Record<number, "primary" | "warning" | "danger" | "success"> = {},
  ) => {
    if (!treeRoot) return [];
    const nodes: Array<{
      id: string;
      value: number;
      label: string;
      left?: string;
      right?: string;
      highlight?: "primary" | "warning" | "danger" | "success";
    }> = [];

    const visit = (node: AvlNode | null) => {
      if (!node) return;
      const bf = getBalance(node);
      nodes.push({
        id: `n${node.val}`,
        value: node.val,
        label: `${node.val} (bf:${bf >= 0 ? `+${bf}` : bf})`,
        left: node.left ? `n${node.left.val}` : undefined,
        right: node.right ? `n${node.right.val}` : undefined,
        highlight: highlights[node.val],
      });
      visit(node.left);
      visit(node.right);
    };
    visit(treeRoot);

    return [
      {
        type: "create_tree" as const,
        id: "avl-tree",
        root: `n${treeRoot.val}`,
        nodes,
      },
    ];
  };

  // Standard BST insert without rotation (used to capture exact pre-rotation imbalanced state!)
  const bstInsertOnly = (
    node: AvlNode | null,
    val: number,
  ): AvlNode => {
    if (!node) return { val, height: 1, left: null, right: null };
    if (val < node.val) node.left = bstInsertOnly(node.left, val);
    else if (val > node.val) node.right = bstInsertOnly(node.right, val);
    updateHeight(node);
    return node;
  };

  interface RotationEvent {
    caseType: "LL" | "RR" | "LR" | "RL";
    imbalancedVal: number;
    pivotVal: number;
    imbalancedBf: number;
    description: string;
  }

  const avlInsert = (
    node: AvlNode | null,
    val: number,
    events: RotationEvent[],
  ): AvlNode => {
    if (!node) return { val, height: 1, left: null, right: null };
    if (val < node.val) node.left = avlInsert(node.left, val, events);
    else if (val > node.val) node.right = avlInsert(node.right, val, events);
    else return node;

    updateHeight(node);
    const bf = getBalance(node);

    if (bf > 1 && node.left && val < node.left.val) {
      events.push({
        caseType: "LL",
        imbalancedVal: node.val,
        pivotVal: node.left.val,
        imbalancedBf: bf,
        description: `Left-Left (LL) imbalance at ${node.val} (BF=+${bf}). Right rotation around ${node.val} promotes ${node.left.val}.`,
      });
      return rotateRight(node);
    }
    if (bf < -1 && node.right && val > node.right.val) {
      events.push({
        caseType: "RR",
        imbalancedVal: node.val,
        pivotVal: node.right.val,
        imbalancedBf: bf,
        description: `Right-Right (RR) imbalance at ${node.val} (BF=${bf}). Left rotation around ${node.val} promotes ${node.right.val}.`,
      });
      return rotateLeft(node);
    }
    if (bf > 1 && node.left && val > node.left.val) {
      const pivotVal = node.left.right ? node.left.right.val : node.left.val;
      events.push({
        caseType: "LR",
        imbalancedVal: node.val,
        pivotVal,
        imbalancedBf: bf,
        description: `Left-Right (LR) imbalance at ${node.val} (BF=+${bf}). Left-rotate ${node.left.val}, then right-rotate ${node.val} to promote ${pivotVal}.`,
      });
      node.left = rotateLeft(node.left);
      return rotateRight(node);
    }
    if (bf < -1 && node.right && val < node.right.val) {
      const pivotVal = node.right.left ? node.right.left.val : node.right.val;
      events.push({
        caseType: "RL",
        imbalancedVal: node.val,
        pivotVal,
        imbalancedBf: bf,
        description: `Right-Left (RL) imbalance at ${node.val} (BF=${bf}). Right-rotate ${node.right.val}, then left-rotate ${node.val} to promote ${pivotVal}.`,
      });
      node.right = rotateRight(node.right);
      return rotateLeft(node);
    }
    return node;
  };

  let root: AvlNode | null = null;
  let initialScene: any[] = [];
  const transformations: any[] = [];
  const explanationSteps: string[] = [];
  let rotationCount = 0;

  for (let idx = 0; idx < values.length; idx++) {
    const val = values[idx];
    const preRotationTree = bstInsertOnly(cloneTree(root), val);
    const events: RotationEvent[] = [];
    const postRotationTree = avlInsert(root, val, events);
    root = postRotationTree;

    if (idx === 0) {
      initialScene = toTreeAction(root, { [val]: "primary" });
      const stepMsg = `Insert root ${val}. Height=1, BF=0.`;
      explanationSteps.push(stepMsg);
      continue;
    }

    if (events.length === 0) {
      const rootBf = getBalance(root);
      const h = getHeight(root);
      const msg = `Insert ${val} into BST position. All nodes remain balanced (|BF| <= 1). Tree height=${h}, Root BF=${rootBf >= 0 ? `+${rootBf}` : rootBf}.`;
      explanationSteps.push(msg);
      transformations.push({
        id: `avl-insert-${idx}`,
        title: `Insert ${val} (Balanced)`,
        explanation: msg,
        calculations: `Step ${idx + 1}/${values.length} | Height=${h} | Root BF=${rootBf >= 0 ? `+${rootBf}` : rootBf}`,
        operations: toTreeAction(root, { [val]: "primary" }),
      });
    } else {
      rotationCount += events.length;
      const ev = events[0];
      // 1. Pre-rotation imbalanced state
      const preHighlights: Record<number, "primary" | "warning" | "danger" | "success"> = {
        [val]: "primary",
        [ev.imbalancedVal]: "danger",
        [ev.pivotVal]: "warning",
      };
      const preMsg = `Insert ${val} -> Imbalance detected! ${ev.description}`;
      transformations.push({
        id: `avl-imbalance-${idx}`,
        title: `Insert ${val} — ${ev.caseType} Imbalance`,
        explanation: preMsg,
        calculations: `Before Rotation: Node ${ev.imbalancedVal} has BF=${ev.imbalancedBf >= 0 ? `+${ev.imbalancedBf}` : ev.imbalancedBf}`,
        operations: toTreeAction(preRotationTree, preHighlights),
      });

      // 2. Post-rotation balanced state
      const rootBf = getBalance(root);
      const h = getHeight(root);
      const postHighlights: Record<number, "primary" | "warning" | "danger" | "success"> = {
        [ev.pivotVal]: "success",
        [ev.imbalancedVal]: "warning",
      };
      const postMsg = `After ${ev.caseType} rotation: ${ev.pivotVal} is promoted and AVL balance is restored (Height=${h}, Root BF=${rootBf >= 0 ? `+${rootBf}` : rootBf}).`;
      explanationSteps.push(`${preMsg} ${postMsg}`);
      transformations.push({
        id: `avl-rotated-${idx}`,
        title: `Rebalance via ${ev.caseType} Rotation`,
        explanation: postMsg,
        calculations: `After Rotation: Height=${h} | Root BF=${rootBf >= 0 ? `+${rootBf}` : rootBf} | Total Rotations=${rotationCount}`,
        operations: toTreeAction(root, postHighlights),
      });
    }
  }

  const finalRoot = root as AvlNode | null;
  const finalHighlights: Record<number, "primary" | "warning" | "danger" | "success"> = {};
  if (finalRoot) finalHighlights[finalRoot.val] = "success";

  transformations.push({
    id: "avl-complete",
    title: "Final Balanced AVL Tree & Complexity",
    explanation: `All ${values.length} keys [${values.join(", ")}] inserted with ${rotationCount} rotation(s). Every node satisfies |BF| <= 1. Time Complexity: O(log n) per insertion, O(n log n) total. Space Complexity: O(n).`,
    calculations: `Nodes=${values.length} | Height=${getHeight(finalRoot)} | Rotations=${rotationCount} | Time: O(n log n), Space: O(n)`,
    operations: toTreeAction(finalRoot, finalHighlights),
  });

  return {
    topic: `AVL Tree (${values.length} Insertions)`,
    message: `Executed ${values.length} AVL tree insertions [${values.join(", ")}] with exact balance factors and ${rotationCount} rotation(s). Final height is ${getHeight(finalRoot)}.`,
    visual_actions: initialScene,
    visualLesson: {
      id: `avl-deterministic-${Date.now()}`,
      title: `AVL Tree (${values.length} Insertions)`,
      concept: "avl_tree",
      initialScene,
      transformations,
      capabilities: ["explain", "code", "analyze", "practice"],
    },
    explanation_steps: explanationSteps,
  };
}

// ==========================================================================
// 6. Binary Search Tree (BST) Simulator
// ==========================================================================
export function simulateBst(
  values: number[],
  searchTarget?: number,
): TeachingResponse {
  interface BstNode {
    val: number;
    left: BstNode | null;
    right: BstNode | null;
  }

  const insertBst = (node: BstNode | null, val: number): BstNode => {
    if (!node) return { val, left: null, right: null };
    if (val < node.val) node.left = insertBst(node.left, val);
    else if (val > node.val) node.right = insertBst(node.right, val);
    return node;
  };

  const toTree = (
    root: BstNode | null,
    highlights: Record<number, "primary" | "success" | "warning"> = {},
  ) => {
    if (!root) return [];
    const nodes: Array<{
      id: string;
      value: number;
      left?: string;
      right?: string;
      highlight?: "primary" | "success" | "warning";
    }> = [];
    const visit = (n: BstNode | null) => {
      if (!n) return;
      nodes.push({
        id: `n${n.val}`,
        value: n.val,
        left: n.left ? `n${n.left.val}` : undefined,
        right: n.right ? `n${n.right.val}` : undefined,
        highlight: highlights[n.val],
      });
      visit(n.left);
      visit(n.right);
    };
    visit(root);
    return [{ type: "create_tree" as const, id: "bst-tree", root: `n${root.val}`, nodes }];
  };

  let root: BstNode | null = null;
  let initialScene: any[] = [];
  const transformations: any[] = [];

  for (let i = 0; i < values.length; i++) {
    const val = values[i];
    root = insertBst(root, val);
    const actions = toTree(root, { [val]: "primary" });
    if (i === 0) {
      initialScene = actions;
    } else {
      transformations.push({
        id: `bst-step-${i}`,
        title: `Insert ${val}`,
        explanation: `Inserted ${val} following BST ordering (left < parent < right).`,
        operations: actions,
      });
    }
  }

  if (searchTarget !== undefined && root) {
    let curr: BstNode | null = root;
    const visited: number[] = [];
    let found = false;
    while (curr) {
      visited.push(curr.val);
      if (searchTarget === curr.val) {
        found = true;
        break;
      }
      curr = searchTarget < curr.val ? curr.left : curr.right;
    }
    const searchHighlights: Record<number, "primary" | "success" | "warning"> = {};
    for (const v of visited) {
      searchHighlights[v] = v === searchTarget && found ? "success" : "warning";
    }
    transformations.push({
      id: "bst-search-target",
      title: found ? `Search ${searchTarget} — Found` : `Search ${searchTarget} — Not Found`,
      explanation: `Traversed BST path [${visited.join(" -> ")}]: ${
        found
          ? `located ${searchTarget} using BST invariant.`
          : `reached null pointer; ${searchTarget} is not in the BST.`
      }`,
      operations: toTree(root, searchHighlights),
    });
  }

  return {
    topic: `Binary Search Tree (${values.length} Insertions)`,
    message: `Inserted [${values.join(", ")}] into a Binary Search Tree.`,
    visual_actions: initialScene,
    visualLesson: {
      id: `bst-deterministic-${Date.now()}`,
      title: `Binary Search Tree`,
      concept: "bst",
      initialScene,
      transformations,
      capabilities: ["explain", "code", "analyze", "practice"],
    },
    explanation_steps: values.map((v) => `Insert ${v} into BST.`),
  };
}
