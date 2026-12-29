/**
 * Cognora Ordered Operation Execution Engine
 *
 * Prevents premature final-state rendering and un-collapses coarse plans into
 * true step-by-step progressive execution.
 *
 * Guarantees:
 * 1. State 0 genuinely represents the initial baseline (e.g. empty tree before insert 1,
 *    or unsorted array before first comparison, or graph with unrelaxed distances).
 * 2. If an upstream proposal skips intermediate operations or provides fewer steps than
 *    the essential operations requested, this engine synthesizes the full ordered sequence.
 * 3. Works universally for any ordered operation sequence (insertions, deletions,
 *    partitioning, relaxations, state transitions).
 */

import type { ParsedOperation } from "./question-understanding";
import type { RawProposalStep } from "./conceptual-journey-optimizer";

import { synthesizeTreeSteps } from "./ordered-operation-engine/tree-synthesizer";
import {
  synthesizeHeapSteps,
  synthesizeQuickSortSteps,
} from "./ordered-operation-engine/heap-and-sort-synthesizer";
import {
  synthesizeBinarySearchSteps,
  synthesizeDijkstraSteps,
} from "./ordered-operation-engine/graph-and-search-synthesizer";
import {
  synthesizeLinearSteps,
  synthesizeLinkedListPositionalSteps,
} from "./ordered-operation-engine/linear-synthesizer";
import {
  synthesizeLruCacheSteps,
  synthesizeUniversalSteps,
} from "./ordered-operation-engine/cache-and-universal-synthesizer";

export class OrderedOperationEngine {
  /**
   * Determines if the current steps represent a collapsed plan that needs ordered synthesis.
   */
  public static shouldSynthesize(
    parsedOperations: ParsedOperation[],
    existingSteps: any[],
    concept: string,
    prompt: string = "",
  ): boolean {
    const corpus = `${concept} ${prompt}`.toLowerCase();

    // 1. Check for LRU Cache operations
    if (
      corpus.includes("lru") ||
      parsedOperations.some((op) => op.op === "put" || op.op === "get")
    ) {
      if (
        !existingSteps ||
        existingSteps.length < Math.max(4, parsedOperations.length)
      ) {
        return true;
      }
    }

    // 2. Check for Binary Search on Array/Container (explicitly excluding graph/tree traversals & puzzles)
    if (
      !corpus.includes("tree") &&
      !corpus.includes("bst") &&
      !corpus.includes("binary search tree") &&
      !corpus.includes("bfs") &&
      !corpus.includes("dfs") &&
      !corpus.includes("breadth") &&
      !corpus.includes("depth") &&
      !corpus.includes("graph") &&
      !corpus.includes("dijkstra") &&
      !corpus.includes("hanoi") &&
      (corpus.includes("binary search") ||
        parsedOperations.some((op) => op.op === "search"))
    ) {
      const hasRealBinarySearchSteps =
        existingSteps &&
        existingSteps.length >= 2 &&
        existingSteps.some(
          (s: any) =>
            /\b(mid|middle|midpoint|low|high|binary search|halv|discard|subarray|search range)\b/i.test(
              `${s.title || ""} ${s.explanation || ""}`,
            ),
        ) &&
        !existingSteps.some((s: any) =>
          /\b(linked list|node [a-z0-9_-]+\.next)\b/i.test(
            `${s.title || ""} ${s.explanation || ""}`,
          ),
        );
      if (hasRealBinarySearchSteps) {
        return false;
      }
      return true;
    }

    // 3. Check for Positional Linked List Insertion
    if (
      (corpus.includes("between") ||
        corpus.includes("linked list") ||
        /->|→/.test(prompt)) &&
      (parsedOperations.some((op) => op.op === "insert") ||
        corpus.includes("insert"))
    ) {
      const hasRealLinkedListSteps =
        existingSteps &&
        existingSteps.length >= 5 &&
        existingSteps.some(
          (s: any) =>
            /\b(predecessor|successor|rewire|allocate node)\b/i.test(
              `${s.title || ""} ${s.explanation || ""}`,
            ),
        );
      if (hasRealLinkedListSteps) {
        return false;
      }
      return true;
    }

    // 4. Check for Dijkstra specifically
    if (corpus.includes("dijkstra") || corpus.includes("shortest path")) {
      const hasRelaxSteps =
        existingSteps &&
        existingSteps.some((s: any) =>
          /\b(relax|relaxation|distance table|finalized)\b/i.test(
            `${s.title || ""} ${s.explanation || ""}`,
          ),
        );
      const edgeMatches = prompt.match(
        /([A-Za-z0-9_-]+)\s*(->|→|-)\s*([A-Za-z0-9_-]+)/g,
      );
      const minRequired =
        edgeMatches && edgeMatches.length >= 4
          ? Math.max(8, edgeMatches.length + 2)
          : 6;
      if (!hasRelaxSteps || !existingSteps || existingSteps.length < minRequired) {
        return true;
      }
    }

    // 5. Check for Partitioning / Quick Sort (do NOT hijack merge/bubble/selection/insertion sorts)
    const isNonQuickSort =
      corpus.includes("merge") ||
      corpus.includes("bubble") ||
      corpus.includes("selection") ||
      corpus.includes("insertion") ||
      corpus.includes("heap");
    if (
      !isNonQuickSort &&
      (corpus.includes("quick") ||
        corpus.includes("lomuto") ||
        corpus.includes("hoare") ||
        corpus.includes("partition") ||
        parsedOperations.some((op) => op.op === "partition" || op.op === "sort"))
    ) {
      if (!existingSteps || existingSteps.length < 6) {
        return true;
      }
    }

    // 6. Check for AVL / Self-Balancing Tree operations
    if (
      corpus.includes("avl") ||
      (corpus.includes("balance") && corpus.includes("tree"))
    ) {
      const hasRotationSteps =
        existingSteps &&
        existingSteps.some((s: any) =>
          /\b(rotat|rotate|rotation|imbalance|balance factor)\b/i.test(
            `${s.title || ""} ${s.explanation || ""}`,
          ),
        );
      const promptNums = prompt.match(/\b\d+\b/g);
      const hasOperationsToSynthesize =
        parsedOperations.some(
          (op) =>
            op.op === "insert" || op.op === "delete" || op.op === "rotate",
        ) || (promptNums && promptNums.length >= 2);

      if (hasRotationSteps) {
        return false;
      }
      if (hasOperationsToSynthesize) {
        return true;
      }
    }

    // 7. Check for Heap (Min-Heap / Max-Heap / Priority Queue)
    if (
      corpus.includes("heap") ||
      corpus.includes("priority queue") ||
      parsedOperations.some(
        (op) => op.metadata?.target === "min" || op.metadata?.target === "max",
      )
    ) {
      const hasHeapTreeSteps =
        existingSteps &&
        existingSteps.some((s: any) =>
          (s.operations || s.visual_actions || []).some(
            (op: any) => op.type === "create_tree",
          ),
        );
      const minExpected = Math.max(4, Math.min(parsedOperations.length, 8));
      if (!existingSteps || existingSteps.length < minExpected || !hasHeapTreeSteps) {
        return true;
      }
    }

    if (!parsedOperations || parsedOperations.length < 1) {
      return false;
    }

    if (parsedOperations.length === 1) {
      const singleOp = parsedOperations[0];
      if (
        (singleOp.op === "insert" ||
          singleOp.op === "delete" ||
          singleOp.op === "swap") &&
        (!existingSteps || existingSteps.length < 2)
      ) {
        return true;
      }
      return false;
    }

    // If existing steps are too coarse compared to the operations requested
    // (e.g. 2 deletions collapsed into 1 step, or 9 inserts into 2 steps)
    const minExpectedSteps = Math.min(parsedOperations.length, 8);
    if (!existingSteps || existingSteps.length < minExpectedSteps) {
      return true;
    }

    // If existing steps collapse multiple deletions into a single step
    const deleteOps = parsedOperations.filter((op) => op.op === "delete");
    if (deleteOps.length >= 2) {
      const distinctDeleteSteps = existingSteps.filter((s) =>
        /\b(delete|remove|popped|eliminate|elimination|discard)\b/i.test(
          `${s.title || ""} ${s.explanation || ""}`,
        ),
      );
      if (distinctDeleteSteps.length < deleteOps.length) {
        return true;
      }
    } else if (deleteOps.length === 1) {
      const stepsMentionDelete = existingSteps.some((s) =>
        /\b(delete|remove|popped|eliminate|elimination|discard)\b/i.test(
          `${s.title || ""} ${s.explanation || ""}`,
        ),
      );
      if (!stepsMentionDelete) {
        return true;
      }
    }

    return false;
  }

  /**
   * Synthesizes a progressive, step-by-step operational sequence from ordered operations.
   */
  public static synthesizeOrderedSteps(
    concept: string,
    parsedOperations: ParsedOperation[],
    inputs: unknown[],
    prompt: string = "",
  ): RawProposalStep[] {
    const corpus = `${concept} ${prompt}`.toLowerCase();

    // 1. Check for LRU Cache
    if (
      corpus.includes("lru") ||
      parsedOperations.some((op) => op.op === "put" || op.op === "get")
    ) {
      return synthesizeLruCacheSteps(concept, parsedOperations, prompt);
    }

    // 2. Check for Linear Binary Search (strictly excluding trees/BST)
    if (
      !corpus.includes("tree") &&
      !corpus.includes("bst") &&
      !corpus.includes("binary search tree") &&
      (corpus.includes("binary search") ||
        parsedOperations.some((op) => op.op === "search"))
    ) {
      return synthesizeBinarySearchSteps(
        concept,
        parsedOperations,
        inputs,
        prompt,
      );
    }

    // 3. Check for Positional Linked List Insertion
    if (
      (corpus.includes("between") || corpus.includes("linked list") || /->|→/.test(prompt)) &&
      (parsedOperations.some((op) => op.op === "insert") ||
        corpus.includes("insert"))
    ) {
      return synthesizeLinkedListPositionalSteps(
        concept,
        parsedOperations,
        prompt,
      );
    }

    // 4. Check for Partitioning / Quick Sort (excluding other explicit sorting algorithms)
    const isNonQuickSort =
      corpus.includes("merge") ||
      corpus.includes("bubble") ||
      corpus.includes("selection") ||
      corpus.includes("insertion") ||
      corpus.includes("heap");
    if (
      !isNonQuickSort &&
      (corpus.includes("quick") ||
        corpus.includes("lomuto") ||
        corpus.includes("hoare") ||
        parsedOperations.some((op) => op.op === "partition" || op.op === "sort"))
    ) {
      return synthesizeQuickSortSteps(parsedOperations, inputs, prompt);
    }

    // 5. Check for Dijkstra / Shortest Path
    if (
      corpus.includes("dijkstra") ||
      corpus.includes("shortest path") ||
      parsedOperations.some(
        (op) => op.op === "relax" || op.op === "shortest_path",
      )
    ) {
      return synthesizeDijkstraSteps(parsedOperations, inputs, prompt);
    }

    // 6. Check for Heap (Min-Heap / Max-Heap / Priority Queue)
    if (
      corpus.includes("heap") ||
      corpus.includes("priority queue") ||
      parsedOperations.some(
        (op) => op.metadata?.target === "min" || op.metadata?.target === "max",
      )
    ) {
      return synthesizeHeapSteps(concept, parsedOperations, prompt);
    }

    // 7. Check for Tree Operations (AVL / BST / Binary Tree)
    if (
      corpus.includes("tree") ||
      corpus.includes("avl") ||
      corpus.includes("bst")
    ) {
      return synthesizeTreeSteps(concept, parsedOperations, prompt);
    }

    // 8. Check for Linear Sequences (Linked List / Stack / Queue / Array)
    if (
      corpus.includes("list") ||
      corpus.includes("stack") ||
      corpus.includes("queue") ||
      corpus.includes("array") ||
      corpus.includes("chain") ||
      prompt.includes("->") ||
      prompt.includes("→")
    ) {
      return synthesizeLinearSteps(
        concept,
        parsedOperations,
        inputs,
        prompt,
      );
    }

    // 9. Universal General Operations Fallback
    return synthesizeUniversalSteps(concept, parsedOperations);
  }
}
