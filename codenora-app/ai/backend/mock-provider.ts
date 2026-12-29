/**
 * Mock Teaching Provider
 *
 * Deterministic, offline-capable teaching provider that fulfills the
 * TeachingProvider contract with pedagogical demonstrations for core CS topics
 * and follow-up requests.
 */

import type { TeachingProvider } from "./teaching-provider";
import type { TeachingRequest, TeachingResponse } from "../teaching-contract";
import type { VisualAction, TeachingStep } from "../visual-dsl";
import { composeConceptVisualization } from "../composition/ai-composition-engine";
import {
  getBinarySearchSteps,
  getBinarySearchActions,
} from "./mock/binary-search";
import {
  getAVLSteps,
  buildDynamicAvlLesson,
} from "./mock/avl-lessons";
import { buildBubbleSortResponse } from "./mock/bubble-sort";

export interface MockTeachingProviderOptions {
  simulateDelayMs?: number;
}

export class MockTeachingProvider implements TeachingProvider {
  readonly id = "mock";
  readonly name = "Local Mock Provider";

  private delayMs: number;

  constructor(options?: MockTeachingProviderOptions) {
    this.delayMs = options?.simulateDelayMs ?? 150;
  }

  isConfigured(): boolean {
    return true;
  }

  private getBinarySearchSteps(): TeachingStep[] {
    return getBinarySearchSteps();
  }

  private getAVLSteps(): TeachingStep[] {
    return getAVLSteps();
  }

  private getBinarySearchActions(): VisualAction[] {
    return getBinarySearchActions();
  }

  async generateTeachingLesson(
    request: TeachingRequest,
  ): Promise<TeachingResponse> {
    return this.generateTeachingResponse(request);
  }

  async generateTeachingResponse(
    request: TeachingRequest,
  ): Promise<TeachingResponse> {
    if (this.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    }

    const lower = request.prompt.toLowerCase();

    // 0. Follow-up: Target 60 in binary search (never hijack AVL/sorting/other prompts containing "60")
    if (
      lower.includes("60") &&
      !lower.includes("avl") &&
      !lower.includes("sort") &&
      (lower.includes("search") || lower.includes("target") || (request.context?.existingAIElements?.length ?? 0) > 0)
    ) {
      const visual_actions: VisualAction[] = [
        // Highlight eliminated left half
        {
          type: "highlight",
          target: "bsa-0",
          color: "neutral",
          message: "Eliminated",
        },
        {
          type: "highlight",
          target: "bsa-1",
          color: "neutral",
          message: "Eliminated",
        },
        {
          type: "highlight",
          target: "bsa-2",
          color: "neutral",
          message: "Eliminated",
        },
        {
          type: "highlight",
          target: "bsa-3",
          color: "neutral",
          message: "40 < 60: Left half eliminated",
        },
        // Highlight the found target
        {
          type: "highlight",
          target: "bsa-5",
          color: "success",
          message: "Found! 60 matches target",
        },
        // Move pointers to second iteration
        {
          type: "annotate_pointer",
          id: "ptr-low-2",
          label: "LOW",
          target: "bsa-4",
          placement: "above",
          color: "accent",
        },
        {
          type: "annotate_pointer",
          id: "ptr-mid-2",
          label: "MID",
          target: "bsa-5",
          placement: "above",
          color: "success",
        },
      ];

      return {
        topic: "Binary Search — Target 60",
        message:
          "When searching for 60, we compare it against the current midpoint (40). Since 60 > 40, the entire left half [10, 20, 30, 40] is eliminated. The search window shrinks to [50, 60, 70], LOW advances to index 4 (50), and 60 becomes the new midpoint — target found in just 2 steps!",
        explanation_steps: [
          "Compare target (60) with midpoint at index 3 (value 40).",
          "60 is greater than 40, so eliminate indices 0 through 3.",
          "Shift LOW to index 4 (element 50); HIGH remains at index 6 (70).",
          "Calculate new midpoint: (4 + 6) / 2 = index 5 (element 60). Target found!",
        ],
        visual_actions,
      };
    }

    // 0b. Follow-up: Highlight middle element
    if (lower.includes("highlight")) {
      const visual_actions: VisualAction[] = [
        {
          type: "highlight",
          target: "bsa-3",
          color: "warning",
          message: "Midpoint: index 3, value 40",
        },
      ];

      return {
        topic: "Highlighting Midpoint",
        message:
          "The middle element at index 3 (value 40) is highlighted. This is the pivotal element tested during this iteration.",
        explanation_steps: [
          "Locate midpoint index: (low + high) / 2 = (0 + 6) / 2 = 3.",
          "Inspect element value (40).",
        ],
        visual_actions,
      };
    }

    // 0c. Follow-up: Remove diagram
    if (
      lower.includes("remove") ||
      lower.includes("clear") ||
      lower.includes("delete")
    ) {
      const existing = request.context?.existingAIElements ?? [];
      const visual_actions: VisualAction[] =
        existing.length > 0
          ? existing.map((id) => ({ type: "delete" as const, target: id }))
          : [{ type: "delete", target: "bsa-title" }];

      return {
        topic: "Remove Diagram",
        message: "Removed the targeted visual element from the canvas.",
        explanation_steps: [
          "Identify AI-owned elements.",
          "Delete targeted element.",
        ],
        visual_actions,
      };
    }

    // 1. AVL Tree Insertions & Rotations (supports custom multi-node sequences e.g. 13 insertions)
    if (
      lower.includes("avl") ||
      (lower.includes("rotation") && lower.includes("tree"))
    ) {
      const numericMatches = request.prompt.match(/-?\d+/g);
      const allNums = numericMatches ? numericMatches.map((n) => parseInt(n, 10)) : [];
      // Skip leading count prefix like "13 insertions: 50, 25, ..." if followed by an explicit list
      const hasCountPrefix =
        /\b\d+\s+(?:insertions?|nodes?|elements?|keys?|values?)\s*:/i.test(request.prompt) &&
        allNums.length > 2;
      const customValues = Array.from(
        new Set(hasCountPrefix ? allNums.slice(1) : allNums),
      );

      // If prompt specifies 2+ explicit values (e.g. 13 AVL insertions), build exact AVL sequence
      if (customValues.length >= 2) {
        return this.buildDynamicAvlLesson(customValues);
      }

      const steps = this.getAVLSteps();
      return {
        topic: "AVL Tree Rotations (All 4 Cases)",
        message:
          "An AVL tree is a self-balancing binary search tree where the heights of the two child subtrees of any node differ by at most one. When an insertion causes an imbalance (balance factor > 1 or < -1), one of four rotation cases is applied: Left-Left (LL), Right-Right (RR), Left-Right (LR), or Right-Left (RL). Here is the complete multi-step lesson covering all 4 rotation cases on the whiteboard.",
        visual_actions: steps[0].visual_actions,
        steps,
        explanation_steps: [
          "Case 1 (LL): Single Right Rotation about unbalanced node.",
          "Case 2 (RR): Single Left Rotation about unbalanced node.",
          "Case 3 (LR): Double Rotation — Left rotate child, then Right rotate root.",
          "Case 4 (RL): Double Rotation — Right rotate child, then Left rotate root.",
        ],
      };
    }

    // 1.5. Bubble Sort (deterministic, exact step-by-step tracking)
    if (lower.includes("bubble sort") || lower.includes("bubblesort")) {
      return buildBubbleSortResponse();
    }

    // 2. Binary Search
    if (
      lower.includes("binary search") ||
      (lower.includes("search") && !lower.includes("tree")) ||
      (lower.includes("binary") && !lower.includes("tree"))
    ) {
      const steps = this.getBinarySearchSteps();
      const visual_actions = this.getBinarySearchActions();

      return {
        message:
          "Binary search finds a target item in a sorted array by repeatedly checking the middle element. If the target is smaller than the middle element, it eliminates the right half; otherwise, it eliminates the left half, achieving O(log N) efficiency.",
        visual_actions,
        steps,
        topic: "Binary Search",
        explanation_steps: [
          "Start with a sorted array of 7 elements [10, 20, 30, 40, 50, 60, 70] and identify search boundaries LOW=0, HIGH=6.",
          "Calculate middle index: mid = Math.floor((0 + 6) / 2) = 3 (value 40).",
          "Compare the target value with the midpoint value (40).",
          "If target < mid, discard the right half; if target > mid, discard the left half.",
          "Repeat on the remaining sub-array until found or boundaries cross.",
        ],
      };
    }

    // 2. Arrays
    if (lower.includes("array")) {
      return {
        message: "An array is a linear data structure...",
        topic: "Array Data Structure",
        visual_actions: [
          {
            type: "create_array",
            id: "arr",
            elements: [
              { value: 42 },
              { value: 87 },
              { value: 15 },
              { value: 99 },
            ],
          },
        ],
      };
    }

    // 3. Linked List
    if (lower.includes("linked list")) {
      return {
        message: "A Linked List is a linear data structure...",
        topic: "Linked List",
        visual_actions: [
          {
            type: "create_linked_list",
            id: "ll",
            elements: [
              { value: 10 },
              { value: 20 },
              { value: 30 },
              { value: 40 },
            ],
          },
        ],
      };
    }

    // 4. Stack
    if (
      lower.includes("stack") &&
      !lower.includes("recursion") &&
      !lower.includes("factorial")
    ) {
      return {
        message: "A Stack is a LIFO data structure...",
        topic: "Stack",
        visual_actions: [
          {
            type: "create_stack",
            id: "stack",
            elements: [
              { value: "Item D" },
              { value: "Item C" },
              { value: "Item B" },
              { value: "Item A" },
            ],
          },
        ],
      };
    }

    // 5. Queue
    if (lower.includes("queue")) {
      return {
        message: "A Queue is a FIFO data structure...",
        topic: "Queue",
        visual_actions: [
          {
            type: "create_array",
            id: "queue-arr",
            elements: [
              { value: "A" },
              { value: "B" },
              { value: "C" },
              { value: "D" },
            ],
          },
          {
            type: "annotate_pointer",
            id: "ptr-head",
            label: "HEAD",
            target: "queue-arr-0",
            placement: "above",
          },
          {
            type: "annotate_pointer",
            id: "ptr-tail",
            label: "TAIL",
            target: "queue-arr-3",
            placement: "above",
          },
        ],
      };
    }

    // 6. Tree / BST
    if (lower.includes("tree") || lower.includes("bst")) {
      return {
        message: "A Binary Search Tree...",
        topic: "Binary Search Tree",
        visual_actions: [
          {
            type: "create_tree",
            id: "bst",
            root: "root",
            nodes: [
              { id: "root", value: 50, left: "left", right: "right" },
              { id: "left", value: 25, left: "ll", right: "lr" },
              { id: "right", value: 75, left: "rl", right: "rr" },
              { id: "ll", value: 10 },
              { id: "lr", value: 30 },
              { id: "rl", value: 60 },
              { id: "rr", value: 80 },
            ],
          },
        ],
      };
    }

    // 7. Heap
    if (lower.includes("heap")) {
      return {
        message: "A Max Heap...",
        topic: "Max Heap",
        visual_actions: [
          {
            type: "create_tree",
            id: "heap",
            root: "root",
            nodes: [
              { id: "root", value: 100, left: "left", right: "right" },
              { id: "left", value: 80, left: "ll", right: "lr" },
              { id: "right", value: 90 },
              { id: "ll", value: 50 },
              { id: "lr", value: 60 },
            ],
          },
        ],
      };
    }

    // 8. Graph / BFS / DFS / Dijkstra
    if (
      lower.includes("graph") ||
      lower.includes("bfs") ||
      lower.includes("dfs") ||
      lower.includes("dijkstra")
    ) {
      return {
        message: "A Graph...",
        topic: "Graph",
        visual_actions: [
          {
            type: "create_graph",
            id: "graph",
            nodes: [
              { id: "A", label: "A" },
              { id: "B", label: "B" },
              { id: "C", label: "C" },
              { id: "D", label: "D" },
              { id: "E", label: "E" },
            ],
            edges: [
              { from: "A", to: "B", weight: 4 },
              { from: "A", to: "C", weight: 2 },
              { from: "B", to: "D", weight: 5 },
              { from: "C", to: "D", weight: 1 },
              { from: "D", to: "E", weight: 3 },
              { from: "C", to: "E", weight: 6 },
            ],
          },
        ],
      };
    }

    // 9. Matrix / DP
    if (
      lower.includes("matrix") ||
      lower.includes("dp") ||
      lower.includes("dynamic programming")
    ) {
      return {
        message: "Dynamic Programming Table...",
        topic: "DP Matrix",
        visual_actions: [
          {
            type: "create_matrix",
            id: "dp-matrix",
            rows: [
              [0, 0, 0, 0],
              [0, 1, 1, 1],
              [0, 1, 2, 3],
              [0, 1, 3, 6],
            ],
            rowHeaders: ["0", "1", "2", "3"],
            colHeaders: ["0", "1", "2", "3"],
          },
        ],
      };
    }

    // 10. Hash Table
    if (lower.includes("hash")) {
      return {
        message: "A Hash Table...",
        topic: "Hash Table",
        visual_actions: [
          {
            type: "create_array",
            id: "hash-buckets",
            elements: [
              { value: "0" },
              { value: "1" },
              { value: "2" },
              { value: "3" },
            ],
          },
          {
            type: "create_linked_list",
            id: "hash-chain-1",
            elements: [{ value: "apple" }, { value: "banana" }],
          },
          {
            type: "move",
            target: "hash-chain-1",
            destination: {
              relativeTo: "hash-buckets-1",
              placement: "right_of",
            },
          },
        ],
      };
    }

    // 11. Recursion
    if (lower.includes("recursion") || lower.includes("factorial")) {
      return {
        message: "Recursion Call Stack...",
        topic: "Recursion",
        visual_actions: [
          {
            type: "create_stack",
            id: "call-stack",
            elements: [
              { value: "fact(1)" },
              { value: "fact(2)" },
              { value: "fact(3)" },
              { value: "fact(4)" },
            ],
          },
        ],
      };
    }

    // 5. Phase IV AI-Native Visual Composition Fallback for arbitrary concepts
    const composed = composeConceptVisualization({ question: request.prompt });
    const topicTitle = composed.lesson.topic || composed.lesson.title || request.prompt;
    return {
      topic: topicTitle,
      message: `Visualizing "${topicTitle}" using ${composed.selection.primary.definition.displayName}.`,
      visual_actions: composed.lesson.initialScene,
      visualLesson: {
        id: composed.lesson.id || `lesson-${Date.now()}`,
        title: topicTitle,
        initialScene: composed.lesson.initialScene,
        transformations: composed.lesson.transformations,
        capabilities: ["explain", "code", "analyze", "practice"],
      },
      explanation_steps: composed.lesson.transformations.map(
        (t) => t.explanation,
      ),
    };
  }

  private buildDynamicAvlLesson(values: number[]): TeachingResponse {
    return buildDynamicAvlLesson(values);
  }
}
