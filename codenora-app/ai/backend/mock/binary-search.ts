/**
 * Mock Teaching Provider — Binary Search Fixtures
 */

import type { VisualAction, TeachingStep } from "../../visual-dsl";

export function getBinarySearchSteps(): TeachingStep[] {
  return [
    {
      id: "bs-step-1",
      step_number: 1,
      title: "Initialize Boundaries & Check Midpoint",
      explanation:
        "We begin with the full sorted array of 7 elements. The search window spans from index 0 to 6. We compute the midpoint: mid = floor((0 + 6) / 2) = index 3 (value 40). We compare 40 against our target value 60.",
      calculations:
        "low = 0, high = 6\nmid = floor((0 + 6) / 2) = 3\narray[mid] = array[3] = 40\nTarget = 60\nComparison: 60 > 40 -> Target must be in the right half",
      insight:
        "Because the array is sorted, any element at or to the left of index 3 is <= 40, so 60 cannot exist in [10, 20, 30, 40]. We eliminate 4 elements instantly!",
      visual_actions: [
        {
          type: "create_text",
          id: "bsa-title-1",
          text: "Binary Search: [10, 20, 30, 40, 50, 60, 70]  |  Target = 60",
          role: "label",
          style: { color: "primary", size: "sm" },
        },
        {
          type: "create_array",
          id: "bsa-step1",
          elements: [
            { value: 10, highlight: "low" },
            { value: 20 },
            { value: 30 },
            { value: 40, highlight: "mid" },
            { value: 50 },
            { value: 60 },
            { value: 70, highlight: "high" },
          ],
        },
        {
          type: "annotate_pointer",
          id: "ptr-low-1",
          label: "LOW (0)",
          target: "bsa-step1-0",
          placement: "above",
          color: "accent",
        },
        {
          type: "annotate_pointer",
          id: "ptr-mid-1",
          label: "MID (3)",
          target: "bsa-step1-3",
          placement: "above",
          color: "warning",
        },
        {
          type: "annotate_pointer",
          id: "ptr-high-1",
          label: "HIGH (6)",
          target: "bsa-step1-6",
          placement: "above",
          color: "accent",
        },
      ],
    },
    {
      id: "bs-step-2",
      step_number: 2,
      title: "Narrow Window & Find Target",
      explanation:
        "Since 60 > 40, we update low to mid + 1 = 4. The search window is now [50, 60, 70] (indices 4..6). We compute the new midpoint: mid = floor((4 + 6) / 2) = index 5 (value 60). Comparing array[5] with 60 gives an exact match!",
      calculations:
        "low = mid + 1 = 3 + 1 = 4, high = 6\nmid = floor((4 + 6) / 2) = 5\narray[mid] = array[5] = 60\nTarget = 60\nComparison: 60 === 60 -> MATCH FOUND at index 5!",
      insight:
        "In just 2 iterations, the search space was reduced from 7 to 3 to 1. The target was found in O(log N) steps instead of scanning every item.",
      visual_actions: [
        {
          type: "create_text",
          id: "bsa-title-2",
          text: "Binary Search: Window [50, 60, 70]  |  Target Found!",
          role: "label",
          style: { color: "success", size: "sm" },
        },
        {
          type: "create_array",
          id: "bsa-step2",
          elements: [
            { value: 10, highlight: "eliminated" },
            { value: 20, highlight: "eliminated" },
            { value: 30, highlight: "eliminated" },
            { value: 40, highlight: "eliminated" },
            { value: 50, highlight: "low" },
            { value: 60, highlight: "found" },
            { value: 70, highlight: "high" },
          ],
        },
        {
          type: "annotate_pointer",
          id: "ptr-low-2",
          label: "LOW (4)",
          target: "bsa-step2-4",
          placement: "above",
          color: "accent",
        },
        {
          type: "annotate_pointer",
          id: "ptr-mid-2",
          label: "MATCH (5)",
          target: "bsa-step2-5",
          placement: "above",
          color: "success",
        },
        {
          type: "annotate_pointer",
          id: "ptr-high-2",
          label: "HIGH (6)",
          target: "bsa-step2-6",
          placement: "above",
          color: "accent",
        },
      ],
    },
    {
      id: "bs-step-3",
      step_number: 3,
      title: "Search Completed & Complexity Analysis",
      explanation:
        "The algorithm terminates successfully and returns index 5. At each iteration, the search interval is halved: N -> N/2 -> N/4 -> ... -> 1. Hence, the maximum number of comparisons for an array of size N is floor(log2(N)) + 1.",
      calculations:
        "Input Size N = 7\nMax Comparisons = floor(log2(7)) + 1 = 3\nActual Comparisons Used = 2\nTime Complexity = O(log N)\nSpace Complexity = O(1) iterative",
      insight:
        "For 1,000,000 items, linear search requires up to 1,000,000 comparisons, whereas binary search requires at most 20 comparisons.",
      visual_actions: [
        {
          type: "create_text",
          id: "bsa-title-3",
          text: "Binary Search Complete — Summary & Complexity",
          role: "label",
          style: { color: "primary", size: "sm" },
        },
        {
          type: "create_array",
          id: "bsa-step3",
          elements: [
            { value: 10, highlight: "eliminated" },
            { value: 20, highlight: "eliminated" },
            { value: 30, highlight: "eliminated" },
            { value: 40, highlight: "eliminated" },
            { value: 50, highlight: "eliminated" },
            { value: 60, highlight: "found" },
            { value: 70, highlight: "eliminated" },
          ],
        },
        {
          type: "annotate_pointer",
          id: "ptr-found-3",
          label: "RETURN 5",
          target: "bsa-step3-5",
          placement: "above",
          color: "success",
        },
      ],
    },
  ];
}

export function getBinarySearchActions(): VisualAction[] {
  return [
    // Title text above the array
    {
      type: "create_text",
      id: "bsa-title",
      text: "Binary Search — [10, 20, 30, 40, 50, 60, 70]  |  Target = 60",
      role: "label",
      style: { color: "primary", size: "sm" },
    },
    // Semantic array — renderer owns ALL layout
    {
      type: "create_array",
      id: "bsa",
      elements: [
        { value: 10, highlight: "low" },
        { value: 20 },
        { value: 30 },
        { value: 40, highlight: "mid" },
        { value: 50 },
        { value: 60 },
        { value: 70, highlight: "high" },
      ],
    },
    // Pointer annotations above their respective elements
    {
      type: "annotate_pointer",
      id: "ptr-low",
      label: "LOW",
      target: "bsa-0",
      placement: "above",
      color: "accent",
    },
    {
      type: "annotate_pointer",
      id: "ptr-mid",
      label: "MID",
      target: "bsa-3",
      placement: "above",
      color: "warning",
    },
    {
      type: "annotate_pointer",
      id: "ptr-high",
      label: "HIGH",
      target: "bsa-6",
      placement: "above",
      color: "accent",
    },
  ];
}
