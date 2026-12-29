/**
 * Reingold-Tilford inspired tree layout and uniform grid layout algorithms.
 */

import type {
  GridLayoutResult,
  LayoutBounds,
  LayoutPoint,
  TreeLayoutResult,
  TreeNodeInput,
} from "./types";
import { GRID_LAYOUT, TREE_LAYOUT } from "./constants";

/**
 * Computes a Reingold-Tilford inspired layout for trees.
 *
 * @param nodes List of nodes in the tree
 * @param rootId ID of the root node
 * @param origin Starting coordinate for the layout
 * @returns TreeLayoutResult containing positions, bounds, and level assignments
 */
export function computeTreeLayout(
  nodes: TreeNodeInput[],
  rootId: string,
  origin: LayoutPoint,
): TreeLayoutResult {
  const nodeMap = new Map<string, TreeNodeInput>();
  for (const n of nodes) {
    nodeMap.set(n.id, n);
  }

  const positions = new Map<string, LayoutPoint>();
  const levels = new Map<string, number>();

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  interface LayoutNode {
    id: string;
    width: number;
    children: LayoutNode[];
    isLeft?: boolean;
    isRight?: boolean;
  }

  // 1. Build tree structure and compute subtree widths (bottom-up)
  function buildTree(id: string, depth: number): LayoutNode | null {
    if (depth >= 15) {
      return null;
    } // Generous depth guard against cycles

    const node = nodeMap.get(id);
    if (!node) {
      return null;
    }

    levels.set(id, depth);

    const children: LayoutNode[] = [];
    let width = 0;

    if (node.left || node.right) {
      // Explicit binary tree handling
      let leftNode: LayoutNode | null = null;
      let rightNode: LayoutNode | null = null;

      if (node.left) {
        leftNode = buildTree(node.left, depth + 1);
        if (leftNode) {
          leftNode.isLeft = true;
          children.push(leftNode);
        }
      }
      if (node.right) {
        rightNode = buildTree(node.right, depth + 1);
        if (rightNode) {
          rightNode.isRight = true;
          children.push(rightNode);
        }
      }

      if (leftNode && rightNode) {
        width = leftNode.width + TREE_LAYOUT.SUBTREE_GAP + rightNode.width;
      } else if (leftNode) {
        width = Math.max(
          TREE_LAYOUT.NODE_DIAMETER,
          leftNode.width + TREE_LAYOUT.SUBTREE_GAP + TREE_LAYOUT.NODE_DIAMETER,
        );
      } else if (rightNode) {
        width = Math.max(
          TREE_LAYOUT.NODE_DIAMETER,
          rightNode.width + TREE_LAYOUT.SUBTREE_GAP + TREE_LAYOUT.NODE_DIAMETER,
        );
      }
    } else if (node.children && node.children.length === 2) {
      // Binary branching via 2-element children array
      const leftNode = buildTree(node.children[0], depth + 1);
      const rightNode = buildTree(node.children[1], depth + 1);
      if (leftNode) {
        leftNode.isLeft = true;
        children.push(leftNode);
      }
      if (rightNode) {
        rightNode.isRight = true;
        children.push(rightNode);
      }
      if (leftNode && rightNode) {
        width = leftNode.width + TREE_LAYOUT.SUBTREE_GAP + rightNode.width;
      } else if (leftNode) {
        width = Math.max(
          TREE_LAYOUT.NODE_DIAMETER,
          leftNode.width + TREE_LAYOUT.SUBTREE_GAP + TREE_LAYOUT.NODE_DIAMETER,
        );
      } else if (rightNode) {
        width = Math.max(
          TREE_LAYOUT.NODE_DIAMETER,
          rightNode.width + TREE_LAYOUT.SUBTREE_GAP + TREE_LAYOUT.NODE_DIAMETER,
        );
      }
    } else if (node.children && node.children.length === 1) {
      // Single child in binary tree / heap: assign as left child by default
      const singleChild = buildTree(node.children[0], depth + 1);
      if (singleChild) {
        if (!singleChild.isRight) {
          singleChild.isLeft = true;
        }
        children.push(singleChild);
        width = Math.max(
          TREE_LAYOUT.NODE_DIAMETER,
          singleChild.width +
            TREE_LAYOUT.SUBTREE_GAP +
            TREE_LAYOUT.NODE_DIAMETER,
        );
      }
    } else if (node.children && node.children.length > 0) {
      // General tree handling
      for (const childId of node.children) {
        const childNode = buildTree(childId, depth + 1);
        if (childNode) {
          children.push(childNode);
          width += childNode.width;
        }
      }
      if (children.length > 1) {
        width += (children.length - 1) * TREE_LAYOUT.SIBLING_GAP;
      }
    }

    return {
      id,
      width: Math.max(width, TREE_LAYOUT.NODE_DIAMETER),
      children,
    };
  }

  const root = buildTree(rootId, 0);

  // 2. Position nodes (top-down)
  function positionTree(node: LayoutNode, x: number, y: number) {
    positions.set(node.id, { x, y });

    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x + TREE_LAYOUT.NODE_DIAMETER);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y + TREE_LAYOUT.NODE_DIAMETER);

    if (node.children.length === 0) {
      return;
    }

    if (
      node.children.length === 2 &&
      node.children[0].isLeft &&
      node.children[1].isRight
    ) {
      // Explicit binary placement (both left and right present)
      const left = node.children[0];
      const right = node.children[1];
      const totalWidth = left.width + TREE_LAYOUT.SUBTREE_GAP + right.width;

      const startX = x + TREE_LAYOUT.NODE_DIAMETER / 2 - totalWidth / 2;

      const leftX = startX + left.width / 2 - TREE_LAYOUT.NODE_DIAMETER / 2;
      positionTree(left, leftX, y + TREE_LAYOUT.LEVEL_GAP);

      const rightX =
        startX +
        left.width +
        TREE_LAYOUT.SUBTREE_GAP +
        right.width / 2 -
        TREE_LAYOUT.NODE_DIAMETER / 2;
      positionTree(right, rightX, y + TREE_LAYOUT.LEVEL_GAP);
    } else if (
      node.children.length === 1 &&
      (node.children[0].isLeft || !node.children[0].isRight)
    ) {
      // Single left child in binary tree/heap: position strictly to the left of parent
      const left = node.children[0];
      const offset = Math.max(
        TREE_LAYOUT.NODE_DIAMETER,
        left.width / 2 + TREE_LAYOUT.SUBTREE_GAP / 2,
      );
      const leftX = x - offset;
      positionTree(left, leftX, y + TREE_LAYOUT.LEVEL_GAP);
    } else if (node.children.length === 1 && node.children[0].isRight) {
      // Single right child in binary tree: position strictly to the right of parent
      const right = node.children[0];
      const offset = Math.max(
        TREE_LAYOUT.NODE_DIAMETER,
        right.width / 2 + TREE_LAYOUT.SUBTREE_GAP / 2,
      );
      const rightX = x + offset;
      positionTree(right, rightX, y + TREE_LAYOUT.LEVEL_GAP);
    } else {
      // Linear or general children placement
      let totalWidth = 0;
      for (const child of node.children) {
        totalWidth += child.width;
      }
      totalWidth +=
        Math.max(0, node.children.length - 1) * TREE_LAYOUT.SIBLING_GAP;

      let currentX = x + TREE_LAYOUT.NODE_DIAMETER / 2 - totalWidth / 2;
      for (const child of node.children) {
        const childX =
          currentX + child.width / 2 - TREE_LAYOUT.NODE_DIAMETER / 2;
        positionTree(child, childX, y + TREE_LAYOUT.LEVEL_GAP);
        currentX += child.width + TREE_LAYOUT.SIBLING_GAP;
      }
    }
  }

  if (root) {
    positionTree(root, origin.x, origin.y);
  }

  return {
    positions,
    bounds: {
      x: minX === Infinity ? origin.x : minX,
      y: minY === Infinity ? origin.y : minY,
      width: maxX === -Infinity ? 0 : maxX - minX,
      height: maxY === -Infinity ? 0 : maxY - minY,
    },
    levels,
  };
}

/**

/**
 * Computes coordinates for a 2D grid matrix layout.
 *
 * @param rows Number of rows
 * @param cols Number of columns
 * @param origin Starting coordinate
 * @returns GridLayoutResult with positions for cells and optional headers
 */
export function computeGridLayout(
  rows: number,
  cols: number,
  origin: LayoutPoint,
): GridLayoutResult {
  const cellPositions = new Map<string, LayoutPoint>();
  const rowHeaders = new Map<number, LayoutPoint>();
  const colHeaders = new Map<number, LayoutPoint>();

  const minX = origin.x;
  const minY = origin.y;
  let maxX = origin.x;
  let maxY = origin.y;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x =
        origin.x +
        GRID_LAYOUT.HEADER_OFFSET +
        c * (GRID_LAYOUT.CELL_WIDTH + GRID_LAYOUT.CELL_GAP);
      const y =
        origin.y +
        GRID_LAYOUT.HEADER_OFFSET +
        r * (GRID_LAYOUT.CELL_HEIGHT + GRID_LAYOUT.CELL_GAP);
      cellPositions.set(`${r}-${c}`, { x, y });

      maxX = Math.max(maxX, x + GRID_LAYOUT.CELL_WIDTH);
      maxY = Math.max(maxY, y + GRID_LAYOUT.CELL_HEIGHT);
    }

    const ry =
      origin.y +
      GRID_LAYOUT.HEADER_OFFSET +
      r * (GRID_LAYOUT.CELL_HEIGHT + GRID_LAYOUT.CELL_GAP);
    rowHeaders.set(r, { x: origin.x, y: ry });
  }

  for (let c = 0; c < cols; c++) {
    const cx =
      origin.x +
      GRID_LAYOUT.HEADER_OFFSET +
      c * (GRID_LAYOUT.CELL_WIDTH + GRID_LAYOUT.CELL_GAP);
    colHeaders.set(c, { x: cx, y: origin.y });
  }

  return {
    cellPositions,
    bounds: {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    },
    headerPositions: {
      rows: rowHeaders,
      cols: colHeaders,
    },
  };
}
