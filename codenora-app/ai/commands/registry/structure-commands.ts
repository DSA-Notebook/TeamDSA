import { SemanticCommandRunner } from "../semantic-command-runner";
import {
  generateArray,
  generateLinkedList,
  generateStack,
  generateQueue,
  generateBinaryTree,
  generateHeap,
  generateGraph,
  generateMatrix,
} from "../command-generators";

import type { CommandDefinition } from "../command-types";

export const STRUCTURE_COMMANDS: CommandDefinition[] = [
  // --------------------------------------------------------------------------
  // 1. CREATE COMMANDS
  // --------------------------------------------------------------------------
  {
    name: "array",
    aliases: ["arr"],
    category: "CREATE",
    executionClass: "SEMANTIC",
    description: "Creates an indexed array with values or a specified size",
    syntax: "/array <count> or /array [val1, val2, ...]",
    examples: ["/array 10", "/array [4, 8, 15, 16, 23, 42]"],
    example: "/array [4, 8, 15, 16, 23, 42]",
    execute: (args, ctx) => SemanticCommandRunner.executeCreate(args, ctx),
    generateActions: generateArray,
    formatSuccessMessage: (args) =>
      args.isSizeOnly
        ? `Created array with ${args.numericArgs[0]} elements.`
        : `Created array with ${
            args.numericArgs.length || args.stringArgs.length
          } elements.`,
  },
  {
    name: "linked-list",
    aliases: ["ll", "linkedlist"],
    category: "CREATE",
    executionClass: "SEMANTIC",
    description: "Creates a linked list structure with directional pointers",
    syntax: "/linked-list [val1, val2, ...] or /ll(10, 20, 30)",
    examples: ["/linked-list [10, 40, 60]", "/ll(1, 2, 3)"],
    example: "/linked-list [10, 40, 60]",
    execute: (args, ctx) => SemanticCommandRunner.executeCreate(args, ctx),
    generateActions: generateLinkedList,
    formatSuccessMessage: (args) =>
      `Created linked list with ${
        args.numericArgs.length || args.stringArgs.length
      } nodes terminating at NULL.`,
  },
  {
    name: "stack",
    aliases: [],
    category: "CREATE",
    executionClass: "SEMANTIC",
    description: "Creates a LIFO stack container with initial elements",
    syntax: "/stack [val1, val2, ...] or /stack 10, 20, 30",
    examples: ["/stack [10, 20, 30]", "/stack(1, 2, 3)"],
    example: "/stack [10, 20, 30]",
    execute: (args, ctx) => SemanticCommandRunner.executeCreate(args, ctx),
    generateActions: generateStack,
    formatSuccessMessage: (args) =>
      `Created a stack with ${
        args.numericArgs.length || args.stringArgs.length
      } elements.`,
  },
  {
    name: "queue",
    aliases: [],
    category: "CREATE",
    executionClass: "SEMANTIC",
    description: "Creates a FIFO queue with Front and Rear indicators",
    syntax: "/queue [val1, val2, ...] or /queue 10, 20, 30",
    examples: ["/queue [10, 20, 30]", "/queue(10, 20, 30)"],
    example: "/queue [10, 20, 30]",
    execute: (args, ctx) => SemanticCommandRunner.executeCreate(args, ctx),
    generateActions: generateQueue,
    formatSuccessMessage: (args) =>
      `Created a queue with ${
        args.numericArgs.length || args.stringArgs.length
      } elements.`,
  },
  {
    name: "binary-tree",
    aliases: ["tree", "bst"],
    category: "CREATE",
    executionClass: "SEMANTIC",
    description: "Creates a binary tree hierarchy from node keys",
    syntax:
      "/binary-tree [val1, val2, ...] or /tree [val1, val2, ...] or /bst [val1, val2, ...]",
    examples: [
      "/binary-tree [50, 30, 70, 20, 40, 60, 80]",
      "/tree [50, 30, 70]",
      "/bst [10, 5, 15]",
    ],
    example: "/binary-tree [50, 30, 70, 20, 40, 60, 80]",
    execute: (args, ctx) => SemanticCommandRunner.executeCreate(args, ctx),
    generateActions: generateBinaryTree,
    formatSuccessMessage: (args) =>
      `Created a binary tree with ${args.numericArgs.length} nodes.`,
  },
  {
    name: "avl",
    aliases: [],
    category: "CREATE",
    executionClass: "SEMANTIC",
    description: "Creates a self-balancing AVL Tree through rotations",
    syntax: "/avl [val1, val2, ...]",
    examples: ["/avl [30, 20, 10, 25, 28, 27]"],
    example: "/avl [30, 20, 10, 25, 28, 27]",
    execute: (args, ctx) => SemanticCommandRunner.executeCreate(args, ctx),
    generateActions: generateBinaryTree,
    formatSuccessMessage: (args) =>
      `Created AVL tree with ${args.numericArgs.length} nodes.`,
  },
  {
    name: "heap",
    aliases: ["minheap", "maxheap"],
    category: "CREATE",
    executionClass: "SEMANTIC",
    description: "Creates a binary Min or Max Heap through sift operations",
    syntax: "/heap [max|min] [val1, val2, ...]",
    examples: [
      "/heap max [15, 10, 20, 8, 25]",
      "/heap min [15, 10, 20, 8, 25]",
    ],
    example: "/heap max [15, 10, 20, 8, 25]",
    execute: (args, ctx) => SemanticCommandRunner.executeCreate(args, ctx),
    generateActions: generateHeap,
    formatSuccessMessage: (args) =>
      `Created a binary heap with ${args.numericArgs.length} elements.`,
  },
  {
    name: "graph",
    aliases: ["dag"],
    category: "CREATE",
    executionClass: "SEMANTIC",
    description: "Creates a graph with weighted/unweighted edges",
    syntax: "/graph A-B A-C B-D or /graph A-B:4 A-C:2 B-D:5",
    examples: ["/graph A-B A-C B-D C-D", "/graph A-B:4 A-C:2 B-D:5 C-D:8"],
    example: "/graph A-B:4 A-C:2 B-D:5",
    execute: (args, ctx) => SemanticCommandRunner.executeCreate(args, ctx),
    generateActions: generateGraph,
    formatSuccessMessage: (args) =>
      `Created a graph with ${args.graphEdges?.length || 5} edges.`,
  },
  {
    name: "matrix",
    aliases: ["table", "grid"],
    category: "CREATE",
    executionClass: "SEMANTIC",
    description: "Creates a 2D matrix or tabular state grid",
    syntax: "/matrix 3 3 or /matrix(1,2,3;4,5,6) or /table 3 3",
    examples: ["/matrix 3 3", "/matrix(1,2,3;4,5,6)", "/table 3 3"],
    example: "/matrix 3 3",
    execute: (args, ctx) => SemanticCommandRunner.executeCreate(args, ctx),
    generateActions: generateMatrix,
    formatSuccessMessage: (args) =>
      args.matrixRows
        ? `Created a ${args.matrixRows.length}×${
            args.matrixRows[0]?.length || 0
          } matrix.`
        : `Created a matrix grid.`,
  },

  // --------------------------------------------------------------------------
  // 2. TRANSFORM COMMANDS
  // --------------------------------------------------------------------------
  {
    name: "insert",
    aliases: ["add", "append"],
    category: "TRANSFORM",
    executionClass: "SEMANTIC",
    description:
      "Inserts a value into the active structure (heap, tree, array, list)",
    syntax: "/insert [target] <value>",
    examples: ["/insert 25", "/insert heap 25", "/insert avl 40"],
    example: "/insert 25",
    execute: (args, ctx) => SemanticCommandRunner.executeTransform(args, ctx),
  },
  {
    name: "delete",
    aliases: ["remove"],
    category: "TRANSFORM",
    executionClass: "SEMANTIC",
    description: "Deletes a value from the active structure",
    syntax: "/delete [target] <value>",
    examples: ["/delete 40", "/delete bst 30"],
    example: "/delete 40",
    execute: (args, ctx) => SemanticCommandRunner.executeTransform(args, ctx),
  },
  {
    name: "push",
    aliases: [],
    category: "TRANSFORM",
    executionClass: "SEMANTIC",
    description: "Pushes a new value onto the active stack",
    syntax: "/push <value>",
    examples: ["/push 40", "/push 100"],
    example: "/push 40",
    execute: (args, ctx) => SemanticCommandRunner.executeTransform(args, ctx),
  },
  {
    name: "pop",
    aliases: [],
    category: "TRANSFORM",
    executionClass: "SEMANTIC",
    description: "Pops the top element from the stack or root from heap",
    syntax: "/pop",
    examples: ["/pop"],
    example: "/pop",
    execute: (args, ctx) => SemanticCommandRunner.executeTransform(args, ctx),
  },
  {
    name: "peek",
    aliases: ["front", "top"],
    category: "TRANSFORM",
    executionClass: "LOCAL",
    description:
      "Inspects and highlights the front or root element without removal",
    syntax: "/peek",
    examples: ["/peek"],
    example: "/peek",
    execute: (_args, ctx) => {
      const target = SemanticCommandRunner.resolveTargetStructure(_args, ctx);
      const topVal =
        target?.elements[target.elements.length - 1] ?? target?.elements[0];
      return {
        status: "success",
        success: true,
        message:
          topVal !== undefined
            ? `Top element: ${topVal}`
            : "Structure is empty.",
        executionClass: "LOCAL",
        commandName: "peek",
        focus: topVal !== undefined ? { entityId: String(topVal) } : undefined,
        actions: [],
      };
    },
  },
  {
    name: "enqueue",
    aliases: [],
    category: "TRANSFORM",
    executionClass: "SEMANTIC",
    description: "Enqueues a value into the active queue",
    syntax: "/enqueue <value>",
    examples: ["/enqueue 40"],
    example: "/enqueue 40",
    execute: (args, ctx) => SemanticCommandRunner.executeTransform(args, ctx),
  },
  {
    name: "dequeue",
    aliases: [],
    category: "TRANSFORM",
    executionClass: "SEMANTIC",
    description: "Dequeues the front element from the queue",
    syntax: "/dequeue",
    examples: ["/dequeue"],
    example: "/dequeue",
    execute: (args, ctx) => SemanticCommandRunner.executeTransform(args, ctx),
  },
  {
    name: "connect",
    aliases: [],
    category: "TRANSFORM",
    executionClass: "SEMANTIC",
    description: "Creates an edge between two graph or tree nodes",
    syntax: "/connect <source> <target> [label]",
    examples: ["/connect A B", "/connect A B 'weight: 5'"],
    example: "/connect A B",
    execute: (args, ctx) => SemanticCommandRunner.executeTransform(args, ctx),
  },
  {
    name: "disconnect",
    aliases: [],
    category: "TRANSFORM",
    executionClass: "SEMANTIC",
    description: "Removes an edge between two graph or tree nodes",
    syntax: "/disconnect <source> <target>",
    examples: ["/disconnect A B"],
    example: "/disconnect A B",
    execute: (args, ctx) => SemanticCommandRunner.executeTransform(args, ctx),
  },
  {
    name: "edge",
    aliases: [],
    category: "TRANSFORM",
    executionClass: "SEMANTIC",
    description: "Creates or updates a weighted graph edge",
    syntax: "/edge <source> <target> [weight]",
    examples: ["/edge A B 5"],
    example: "/edge A B 5",
    execute: (args, ctx) => SemanticCommandRunner.executeTransform(args, ctx),
  },
  {
    name: "rotate",
    aliases: [],
    category: "TRANSFORM",
    executionClass: "SEMANTIC",
    description: "Performs tree rotation around targeted node",
    syntax: "/rotate [left|right] [target]",
    examples: ["/rotate left", "/rotate right node-30"],
    example: "/rotate left",
    execute: (args, ctx) => SemanticCommandRunner.executeTransform(args, ctx),
  },
  {
    name: "reverse",
    aliases: [],
    category: "TRANSFORM",
    executionClass: "SEMANTIC",
    description: "Reverses elements in current array or linked list",
    syntax: "/reverse [target]",
    examples: ["/reverse"],
    example: "/reverse",
    execute: (args, ctx) => SemanticCommandRunner.executeTransform(args, ctx),
  },

  // --------------------------------------------------------------------------
  // 3. RUN ALGORITHM COMMANDS
  // --------------------------------------------------------------------------
  {
    name: "run",
    aliases: [],
    category: "RUN",
    executionClass: "SEMANTIC",
    description: "Executes an algorithm over the active structure",
    syntax: "/run <algorithm> [args]",
    examples: ["/run quick-sort", "/run merge-sort", "/run dijkstra A"],
    example: "/run quick-sort",
    execute: (args, ctx) => SemanticCommandRunner.executeAlgorithm(args, ctx),
  },
  {
    name: "sort",
    aliases: [],
    category: "RUN",
    executionClass: "SEMANTIC",
    description: "Executes sorting algorithm on the active array",
    syntax: "/sort [quick|merge|insertion]",
    examples: ["/sort quick", "/sort merge", "/sort insertion"],
    example: "/sort quick",
    execute: (args, ctx) => SemanticCommandRunner.executeAlgorithm(args, ctx),
  },
  {
    name: "search",
    aliases: [],
    category: "RUN",
    executionClass: "SEMANTIC",
    description: "Searches for a value using binary or linear search",
    syntax: "/search [binary|linear] <value>",
    examples: ["/search binary 23", "/search linear 42"],
    example: "/search binary 23",
    execute: (args, ctx) => SemanticCommandRunner.executeAlgorithm(args, ctx),
  },
  {
    name: "traverse",
    aliases: [],
    category: "RUN",
    executionClass: "SEMANTIC",
    description: "Executes graph or tree traversal (BFS, DFS, Inorder)",
    syntax: "/traverse [bfs|dfs|inorder] [startNode]",
    examples: ["/traverse bfs A", "/traverse dfs root"],
    example: "/traverse bfs A",
    execute: (args, ctx) => SemanticCommandRunner.executeAlgorithm(args, ctx),
  },
];
