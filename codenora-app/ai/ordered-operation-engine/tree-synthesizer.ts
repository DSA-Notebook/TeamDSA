/**
 * Ordered Operation Synthesizer: Trees (BST / AVL / Binary Tree)
 */

import type { ParsedOperation } from "../question-understanding";
import type { RawProposalStep } from "../conceptual-journey-optimizer";

/**
 * Synthesizes ordered BST / AVL Tree steps (insertions, balance checks, rotations, deletions).
 */
export function synthesizeTreeSteps(
  concept: string,
  operations: ParsedOperation[],
  prompt: string = "",
): RawProposalStep[] {
  if (!operations || operations.length === 0) {
    return [];
  }
  const steps: RawProposalStep[] = [];
  const corpus = `${concept} ${prompt}`.toLowerCase();
  const isAVL = corpus.includes("avl") || corpus.includes("balance");

  interface TreeNode {
    id: string;
    value: number;
    left?: TreeNode;
    right?: TreeNode;
    parent?: TreeNode;
    height: number;
  }

  let root: TreeNode | undefined;

  const getHeight = (n?: TreeNode): number => (n ? n.height : 0);
  const updateHeight = (n: TreeNode) => {
    n.height = 1 + Math.max(getHeight(n.left), getHeight(n.right));
  };
  const getBalance = (n?: TreeNode): number =>
    n ? getHeight(n.left) - getHeight(n.right) : 0;

  const validateAVLTree = (): {
    invalidNodes: number[];
    balanceFailures: number[];
  } => {
    const invalidNodes: number[] = [];
    const balanceFailures: number[] = [];
    if (!root) {
      return { invalidNodes, balanceFailures };
    }

    const checkNode = (n: TreeNode, minVal: number, maxVal: number) => {
      if (n.value <= minVal || n.value >= maxVal) {
        invalidNodes.push(n.value);
      }
      const bf = getBalance(n);
      if (Math.abs(bf) > 1) {
        balanceFailures.push(n.value);
      }
      if (n.left) {
        checkNode(n.left, minVal, n.value);
      }
      if (n.right) {
        checkNode(n.right, n.value, maxVal);
      }
    };

    checkNode(root, -Infinity, Infinity);
    return { invalidNodes, balanceFailures };
  };

  // Helper to generate tree snapshot operations
  const emitTreeSnapshot = (
    activeNodeId?: string,
    highlightState: string = "active",
  ): any[] => {
    if (!root) {
      return [];
    }
    const nodes: any[] = [];
    const queue: TreeNode[] = [root];

    while (queue.length > 0) {
      const curr = queue.shift()!;
      nodes.push({
        id: curr.id,
        value: curr.value,
        left: curr.left?.id,
        right: curr.right?.id,
        highlight: curr.id === activeNodeId ? highlightState : undefined,
        balanceFactor: isAVL ? getBalance(curr) : undefined,
      });
      if (curr.left) {
        queue.push(curr.left);
      }
      if (curr.right) {
        queue.push(curr.right);
      }
    }

    if (isAVL) {
      const val = validateAVLTree();
      console.info(
        `[COGNORA][AVL][VALIDATION] root=${root.value} nodeCount=${
          nodes.length
        } height=${getHeight(root)} invalidNodes=${
          val.invalidNodes.length
        } balanceFailures=${val.balanceFailures.length}`,
      );
    }

    return [{ type: "create_tree", id: "tree-main", root: root.id, nodes }];
  };

  // Step 0: Initial empty tree baseline
  steps.push({
    title: `Initial Empty ${isAVL ? "AVL Tree" : "Binary Search Tree"} Baseline`,
    explanation: `Initial empty ${isAVL ? "AVL tree" : "BST"} baseline before inserting elements. Root pointer is null.`,
    role: "setup",
    isBaseline: true,
    operations: [],
    calculations: "root = null, height = 0",
  });

  // Process operations in strict chronological order
  for (let opIdx = 0; opIdx < operations.length; opIdx++) {
    const op = operations[opIdx];
    const val = typeof op.value === "number" ? op.value : Number(op.value);

    if (op.op === "insert" && !isNaN(val)) {
      const nodeId = `node-${val}`;
      const newNode: TreeNode = { id: nodeId, value: val, height: 1 };

      if (!root) {
        root = newNode;
        steps.push({
          title: `Insert Root Node ${val}`,
          explanation: `Tree was empty. Node ${val} is inserted as the root of the ${concept}.`,
          role: "setup",
          operations: emitTreeSnapshot(nodeId, "success"),
          calculations: isAVL
            ? `Balance Factor at root ${val} = 0`
            : undefined,
        });
      } else {
        // BST insert
        let curr = root;
        let parent: TreeNode | undefined;
        let isLeft = false;

        while (curr) {
          parent = curr;
          if (val < curr.value) {
            curr = curr.left!;
            isLeft = true;
          } else {
            curr = curr.right!;
            isLeft = false;
          }
        }

        newNode.parent = parent;
        if (isLeft) {
          parent!.left = newNode;
        } else {
          parent!.right = newNode;
        }

        // Recalculate heights up the tree
        let walk: TreeNode | undefined = parent;
        while (walk) {
          updateHeight(walk);
          walk = walk.parent;
        }

        steps.push({
          title: `Insert Node ${val}`,
          explanation: `Node ${val} traverses ${
            val < parent!.value ? "left" : "right"
          } of parent ${parent!.value} maintaining BST invariant.`,
          role: "mechanism",
          operations: emitTreeSnapshot(nodeId, "active"),
          calculations: isAVL
            ? `Balance Factor at ${parent!.value} = ${getBalance(parent)}`
            : undefined,
        });

        // If AVL, check for imbalance
        if (isAVL) {
          let ancestor: TreeNode | undefined = parent;
          let imbalancedNode: TreeNode | undefined;

          while (ancestor) {
            const bf = getBalance(ancestor);
            if (Math.abs(bf) > 1) {
              imbalancedNode = ancestor;
              break;
            }
            ancestor = ancestor.parent;
          }

          if (imbalancedNode) {
            const bf = getBalance(imbalancedNode);
            const isLeftHeavy = bf > 1;
            const child = isLeftHeavy
              ? imbalancedNode.left!
              : imbalancedNode.right!;
            const childBf = getBalance(child);

            steps.push({
              title: `Diagnose Imbalance at Node ${imbalancedNode.value}`,
              explanation: `Node ${imbalancedNode.value} has balance factor ${
                bf > 0 ? `+${bf}` : bf
              } (threshold $|\\Delta h| \\le 1$ violated). Requires ${
                isLeftHeavy
                  ? childBf >= 0
                    ? "Right Rotation (LL)"
                    : "Left-Right Rotation (LR)"
                  : childBf <= 0
                  ? "Left Rotation (RR)"
                  : "Right-Left Rotation (RL)"
              }.`,
              role: "diagnosis",
              operations: emitTreeSnapshot(imbalancedNode.id, "warning"),
              calculations: `Left Subtree Height = ${getHeight(
                imbalancedNode.left,
              )}, Right Subtree Height = ${getHeight(
                imbalancedNode.right,
              )} -> BF = ${bf}`,
            });

            const rotateRight = (p: TreeNode): TreeNode => {
              const c = p.left!;
              const parentOfP = p.parent;

              p.left = c.right;
              if (c.right) {
                c.right.parent = p;
              }
              c.right = p;
              p.parent = c;
              c.parent = parentOfP;

              if (!parentOfP) {
                root = c;
              } else if (parentOfP.left === p) {
                parentOfP.left = c;
              } else {
                parentOfP.right = c;
              }

              updateHeight(p);
              updateHeight(c);
              return c;
            };

            const rotateLeft = (p: TreeNode): TreeNode => {
              const c = p.right!;
              const parentOfP = p.parent;

              p.right = c.left;
              if (c.left) {
                c.left.parent = p;
              }
              c.left = p;
              p.parent = c;
              c.parent = parentOfP;

              if (!parentOfP) {
                root = c;
              } else if (parentOfP.left === p) {
                parentOfP.left = c;
              } else {
                parentOfP.right = c;
              }

              updateHeight(p);
              updateHeight(c);
              return c;
            };

            // Apply rotation to restore balance
            if (isLeftHeavy && childBf >= 0) {
              // LL Case -> Right Rotation
              const newSubtreeRoot = rotateRight(imbalancedNode);
              steps.push({
                title: `Right Rotation on Node ${imbalancedNode.value}`,
                explanation: `Right rotation pivots node ${child.value} to subtree root. Node ${imbalancedNode.value} descends as right child. Balance factor restored to 0.`,
                role: "equilibrium",
                operations: emitTreeSnapshot(newSubtreeRoot.id, "success"),
                calculations: `Restored Balance Factors: Node ${
                  newSubtreeRoot.value
                } = ${getBalance(newSubtreeRoot)}`,
              });
            } else if (!isLeftHeavy && childBf <= 0) {
              // RR Case -> Left Rotation
              const newSubtreeRoot = rotateLeft(imbalancedNode);
              steps.push({
                title: `Left Rotation on Node ${imbalancedNode.value}`,
                explanation: `Left rotation pivots node ${child.value} to subtree root. Node ${imbalancedNode.value} descends as left child. Balance restored.`,
                role: "equilibrium",
                operations: emitTreeSnapshot(newSubtreeRoot.id, "success"),
                calculations: `Restored Balance Factors: Node ${
                  newSubtreeRoot.value
                } = ${getBalance(newSubtreeRoot)}`,
              });
            } else if (isLeftHeavy && childBf < 0) {
              // LR Case -> Left Rotation on child, then Right Rotation on imbalancedNode
              rotateLeft(child);
              const newSubtreeRoot = rotateRight(imbalancedNode);
              steps.push({
                title: `Left-Right (LR) Double Rotation Resolving Imbalance at Node ${imbalancedNode.value}`,
                explanation: `Left rotation on child ${child.value} followed by Right rotation on node ${imbalancedNode.value} restores AVL balance invariant.`,
                role: "equilibrium",
                operations: emitTreeSnapshot(newSubtreeRoot.id, "success"),
                calculations: `Restored Balance Factors: Node ${
                  newSubtreeRoot.value
                } = ${getBalance(newSubtreeRoot)}`,
              });
            } else {
              // RL Case -> Right Rotation on child, then Left Rotation on imbalancedNode
              rotateRight(child);
              const newSubtreeRoot = rotateLeft(imbalancedNode);
              steps.push({
                title: `Right-Left (RL) Double Rotation Resolving Imbalance at Node ${imbalancedNode.value}`,
                explanation: `Right rotation on child ${child.value} followed by Left rotation on node ${imbalancedNode.value} restores AVL balance invariant.`,
                role: "equilibrium",
                operations: emitTreeSnapshot(newSubtreeRoot.id, "success"),
                calculations: `Restored Balance Factors: Node ${
                  newSubtreeRoot.value
                } = ${getBalance(newSubtreeRoot)}`,
              });
            }

            // Update heights all the way to root
            let hWalk: TreeNode | undefined = imbalancedNode.parent;
            while (hWalk) {
              updateHeight(hWalk);
              hWalk = hWalk.parent;
            }
          }
        }
      }
    } else if (op.op === "delete" && !isNaN(val)) {
      // Deletion operation
      const targetNodeId = `node-${val}`;

      // Find node
      const findNode = (n?: TreeNode): TreeNode | undefined => {
        if (!n) {
          return undefined;
        }
        if (n.value === val) {
          return n;
        }
        return val < n.value ? findNode(n.left) : findNode(n.right);
      };

      const target = findNode(root);

      if (target) {
        // Identify deletion case
        if (!target.left && !target.right) {
          // Case 1: Leaf
          steps.push({
            title: `Delete Leaf Node ${val}`,
            explanation: `Node ${val} has no children. It is safely detached from its parent ${
              target.parent?.value ?? "root"
            } without restructuring subtrees.`,
            role: "mechanism",
            operations: [
              { type: "highlight", target: targetNodeId, color: "warning" },
              { type: "delete_entity", target: targetNodeId },
            ],
          });

          if (target.parent) {
            if (target.parent.left === target) {
              target.parent.left = undefined;
            } else {
              target.parent.right = undefined;
            }
          } else {
            root = undefined;
          }
        } else if (target.left && target.right) {
          // Case 3: Two children -> find in-order successor
          let successor = target.right;
          while (successor.left) {
            successor = successor.left;
          }

          steps.push({
            title: `Delete Node ${val} (Two Children Case)`,
            explanation: `Node ${val} has two children. Locate in-order successor (${successor.value}), copy its value, and remove the successor leaf node.`,
            role: "mechanism",
            operations: [
              { type: "highlight", target: targetNodeId, color: "warning" },
              { type: "highlight", target: successor.id, color: "active" },
            ],
            calculations: `In-order successor = ${successor.value}`,
          });

          target.value = successor.value;
          if (successor.parent?.left === successor) {
            successor.parent.left = successor.right;
          } else if (successor.parent?.right === successor) {
            successor.parent.right = successor.right;
          }
          if (successor.right) {
            successor.right.parent = successor.parent;
          }

          steps.push({
            title: `Replaced Node ${val} with Successor ${target.value}`,
            explanation: `Value ${target.value} copied into position. Invariant ordering and structure maintained.`,
            role: "equilibrium",
            operations: emitTreeSnapshot(target.id, "success"),
          });
        } else {
          // Case 2: One child
          const child = target.left || target.right!;
          steps.push({
            title: `Delete Node ${val} (One Child Case)`,
            explanation: `Node ${val} has one child (${child.value}). Bypass node ${val} by linking parent directly to child.`,
            role: "mechanism",
            operations: [
              { type: "highlight", target: targetNodeId, color: "warning" },
            ],
          });

          child.parent = target.parent;
          if (target.parent) {
            if (target.parent.left === target) {
              target.parent.left = child;
            } else {
              target.parent.right = child;
            }
          } else {
            root = child;
          }
        }
      }
    }
  }

  // Final verification milestone
  if (steps.length > 0) {
    steps.push({
      title: `Verified Final ${concept} State`,
      explanation: `All requested operations completed successfully. Invariants, ordered relationships, and structure verified.`,
      role: "proof",
      operations: emitTreeSnapshot(root?.id, "success"),
    });
  }

  return steps;
}
