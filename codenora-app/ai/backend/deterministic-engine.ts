/**
 * SMART ZERO Deterministic Algorithm Simulation Engine
 *
 * Executes supported data structures & algorithms programmatically with 100%
 * mathematical accuracy, exact state transitions, balance factors, rotations,
 * comparisons, swaps, and pointer tracking — eliminating LLM calculation errors
 * and generation timeouts for algorithmic visualizations.
 *
 * Supported deterministic algorithms:
 * - AVL Tree (insertions, heights, balance factors, LL/RR/LR/RL rotations with before/after states)
 * - Bubble Sort (pass-by-pass comparisons, swaps, pointers, settled elements)
 * - Selection Sort (min scan, swaps, sorted prefix)
 * - Insertion Sort (key selection, shifts, insertion)
 * - Binary Search (LOW, MID, HIGH pointers, half elimination, target match)
 * - Binary Search Tree (BST insertions)
 * - Linked List, Stack, Queue
 */

import { normalizeUserIntent } from "../intelligence/user-intent-normalizer";
import { validateTeachingResponse } from "./dsl-validator";
import { compileAndValidateVisualLesson } from "../transformation-timeline";
import {
  extractNumbersFromPrompt,
  isPurelyConceptualQuestion,
} from "./deterministic-engine/helpers";
import {
  simulateAvlTree,
  simulateBst,
} from "./deterministic-engine/trees";
import {
  simulateBubbleSort,
  simulateSelectionSort,
  simulateInsertionSort,
  simulateBinarySearch,
  simulateMergeSort,
} from "./deterministic-engine/sorting-search";
import {
  simulateDijkstra,
  simulateBfs,
} from "./deterministic-engine/graphs";
import {
  simulateTowerOfHanoi,
  simulateBankersAlgorithm,
  simulateTcpHandshake,
} from "./deterministic-engine/systems-recursion";

import type { TeachingRequest, TeachingResponse } from "../teaching-contract";

export class DeterministicAlgorithmEngine {
  /**
   * Attempts to execute a TeachingRequest deterministically if it maps to a
   * supported algorithm simulation. Returns null if the request should be
   * handled by the LLM provider (e.g. open-ended conceptual, systems, coding).
   */
  public static tryExecute(request: TeachingRequest): TeachingResponse | null {
    const prompt = (request.prompt || "").trim();
    if (!prompt || isPurelyConceptualQuestion(prompt)) {
      return null;
    }

    // Do not hijack contextual follow-up questions on an existing diagram
    if (
      request.context?.intent === "follow_up" ||
      (request.context?.selectedElementsContext &&
        request.context.selectedElementsContext.length > 0)
    ) {
      return null;
    }

    const intent = normalizeUserIntent(prompt);
    const lower = prompt.toLowerCase();

    // 1. AVL Tree (explicit "AVL" or balance-factor + rotation tree prompts)
    if (
      intent.concept === "avl_tree" ||
      /\bavl\b/i.test(lower) ||
      (/\bbalance\s*factors?\b/i.test(lower) && /\brotation/i.test(lower))
    ) {
      // Only handle insertions/rotations/explanation deterministically; custom delete/other ops fall back cleanly if needed
      const extracted = extractNumbersFromPrompt(prompt);
      const uniqueValues = Array.from(new Set(extracted));
      const values =
        uniqueValues.length >= 2
          ? uniqueValues
          : [30, 20, 10, 25, 40, 50, 5];
      return this.validateAndReturn(simulateAvlTree(values), request);
    }

    // 2. Bubble Sort
    // 2. Merge Sort (explicit divide-and-conquer trace + multiset verification)
    if (intent.concept === "merge_sort" || /\bmerge\s*sort\b/i.test(lower)) {
      const nums = extractNumbersFromPrompt(prompt);
      const values = nums.length >= 2 ? nums.slice(0, 12) : [38, 27, 43, 3, 9, 82, 10];
      return this.validateAndReturn(simulateMergeSort(values), request);
    }

    // 2b. Bubble Sort
    if (intent.concept === "bubble_sort" || /\bbubble\s*sort\b/i.test(lower)) {
      const nums = extractNumbersFromPrompt(prompt);
      const values = nums.length >= 2 ? nums.slice(0, 12) : [5, 3, 8, 4, 2];
      return this.validateAndReturn(simulateBubbleSort(values), request);
    }

    // 3. Selection Sort
    if (
      intent.concept === "selection_sort" ||
      /\bselection\s*sort\b/i.test(lower)
    ) {
      const nums = extractNumbersFromPrompt(prompt);
      const values = nums.length >= 2 ? nums.slice(0, 12) : [64, 25, 12, 22, 11];
      return this.validateAndReturn(
        simulateSelectionSort(values),
        request,
      );
    }

    // 4. Insertion Sort
    if (
      intent.concept === "insertion_sort" ||
      /\binsertion\s*sort\b/i.test(lower)
    ) {
      const nums = extractNumbersFromPrompt(prompt);
      const values = nums.length >= 2 ? nums.slice(0, 12) : [12, 11, 13, 5, 6];
      return this.validateAndReturn(
        simulateInsertionSort(values),
        request,
      );
    }

    // 5. Binary Search Tree (BST) — MUST run before linear Binary Search so "Binary Search Tree" is never hijacked
    if (
      intent.concept === "bst" ||
      /\bbinary\s*search\s*tree\b|\bbst\b/i.test(lower)
    ) {
      const searchMatch = prompt.match(
        /(?:search|find|lookup)\s*(?:for\s*)?(-?\d+)/i,
      );
      const searchTarget = searchMatch ? parseInt(searchMatch[1], 10) : undefined;
      // Extract insertion values before any trailing "search for X" clause so search target isn't inserted extra
      const insertClause = searchMatch
        ? prompt.slice(0, searchMatch.index ?? prompt.length)
        : prompt;
      const nums = extractNumbersFromPrompt(insertClause);
      const uniqueValues = Array.from(
        new Set(nums.length > 0 ? nums : extractNumbersFromPrompt(prompt)),
      );
      const values =
        uniqueValues.length >= 2 ? uniqueValues.slice(0, 20) : [50, 30, 70, 20, 40, 60, 80];
      return this.validateAndReturn(simulateBst(values, searchTarget), request);
    }

    // 6. Linear Binary Search on sorted arrays (strictly excluding trees/BST)
    if (
      (intent.concept === "binary_search" || /\bbinary\s*search\b/i.test(lower)) &&
      !/\b(?:binary\s*search\s*tree|bst|tree)\b/i.test(lower)
    ) {
      const nums = extractNumbersFromPrompt(prompt);
      let arrayValues = [10, 20, 30, 40, 50, 60, 70];
      let target = 60;
      const targetMatch = prompt.match(
        /(?:target|find|search(?:\s+for)?|key)\s*(?:=|is|:)?\s*(-?\d+)/i,
      );
      if (targetMatch) {
        target = parseInt(targetMatch[1], 10);
      }
      if (nums.length >= 3) {
        // Filter out target if it was appended at the end after array
        const bracketMatch = prompt.match(/\[([^\]]+)\]/);
        if (bracketMatch) {
          const bracketNums = bracketMatch[1]
            .split(/[,\s]+/)
            .map((s) => parseInt(s, 10))
            .filter((n) => !Number.isNaN(n));
          if (bracketNums.length >= 2) {
            arrayValues = [...bracketNums].sort((a, b) => a - b);
          }
        } else {
          arrayValues = [...nums].sort((a, b) => a - b);
          if (!targetMatch) {
            target = arrayValues[Math.floor((arrayValues.length * 3) / 4)];
          }
        }
      }
      return this.validateAndReturn(
        simulateBinarySearch(arrayValues, target),
        request,
      );
    }

    // 7. Dijkstra's Shortest Path
    if (intent.concept === "dijkstra" || /\bdijkstra\b/i.test(lower)) {
      return this.validateAndReturn(simulateDijkstra(prompt), request);
    }

    // 8. Breadth-First Search (BFS)
    if (intent.concept === "bfs" || /\b(?:breadth[\s-]first\s*search|bfs)\b/i.test(lower)) {
      return this.validateAndReturn(simulateBfs(prompt), request);
    }

    // 9. Tower of Hanoi
    if (/\btower\s+of\s+hanoi\b|\bhanoi\b/i.test(lower)) {
      const diskMatch = prompt.match(/\b(\d+)\s*disks?\b|\bn\s*=\s*(\d+)\b/i);
      const rawN = diskMatch
        ? parseInt(diskMatch[1] || diskMatch[2], 10)
        : 4;
      const diskCount = Math.max(2, Math.min(6, Number.isNaN(rawN) ? 4 : rawN));
      return this.validateAndReturn(
        simulateTowerOfHanoi(diskCount),
        request,
      );
    }

    // 10. Banker's Algorithm (Deadlock Avoidance)
    if (
      intent.concept === "bankers_algorithm" ||
      /\b(banker['’]?s?\s*algorithm|deadlock\s*avoidance|safe\s*sequence)\b/i.test(lower)
    ) {
      return this.validateAndReturn(
        simulateBankersAlgorithm(prompt),
        request,
      );
    }

    // 11. TCP Three-Way Handshake (only when focused on handshake, defer broader congestion control prose to planner/LLM)
    if (
      !/\b(congestion\s+control|sliding\s+window|flow\s+control|aimd)\b/i.test(lower) &&
      (intent.concept === "tcp_handshake" ||
        /\b(tcp|three[\s-]way\s*handshake|syn[\s/-]*ack)\b/i.test(lower))
    ) {
      return this.validateAndReturn(
        simulateTcpHandshake(prompt),
        request,
      );
    }

    return null;
  }

  private static validateAndReturn(
    response: TeachingResponse,
    request: TeachingRequest,
  ): TeachingResponse | null {
    if (request.generationId) {
      response.generationId = request.generationId;
    }

    const dslCheck = validateTeachingResponse(response);
    if (!dslCheck.valid || !dslCheck.data) {
      console.warn(
        `[COGNORA][DETERMINISTIC][VALIDATION_WARN] ${dslCheck.errors.join("; ")}`,
      );
      return null;
    }

    if (dslCheck.data.visualLesson) {
      const { validation } = compileAndValidateVisualLesson(
        dslCheck.data.visualLesson,
      );
      if (!validation.valid) {
        console.warn(
          `[COGNORA][DETERMINISTIC][TIMELINE_WARN] ${validation.errors.join("; ")}`,
        );
        return null;
      }
    }

    return dslCheck.data;
  }
}
