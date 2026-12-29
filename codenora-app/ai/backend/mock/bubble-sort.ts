/**
 * Mock Teaching Provider — Bubble Sort Fixture Builder
 */

import type { TeachingResponse } from "../../teaching-contract";

export function buildBubbleSortResponse(): TeachingResponse {
  const initialValues = [5, 3, 8, 4, 2];
  const working = [...initialValues];
  const n = working.length;
  const buildArrayAction = (
    arr: number[],
    highlights: Record<number, "warning" | "accent" | "found"> = {},
  ) => ({
    type: "create_array" as const,
    id: "arr",
    label: "Bubble Sort Array",
    elements: arr.map((val, idx) => ({
      value: val,
      highlight: highlights[idx],
    })),
  });

  const initialScene: any[] = [
    buildArrayAction(working),
    {
      type: "annotate_pointer",
      id: "ptr-j",
      target: "arr-0",
      label: "j=0",
      placement: "above",
      color: "warning",
    },
    {
      type: "annotate_pointer",
      id: "ptr-j1",
      target: "arr-1",
      label: "j+1=1",
      placement: "below",
      color: "accent",
    },
  ];

  const transformations: any[] = [];
  let stepCounter = 1;
  let totalComparisons = 0;
  let totalSwaps = 0;
  const settledIndices = new Set<number>();

  for (let pass = 0; pass < n - 1; pass++) {
    let swappedInPass = false;
    for (let j = 0; j < n - 1 - pass; j++) {
      totalComparisons++;
      const valA = working[j];
      const valB = working[j + 1];
      const shouldSwap = valA > valB;

      const compareHighlights: Record<number, "warning" | "accent" | "found"> = {};
      settledIndices.forEach((idx) => {
        compareHighlights[idx] = "found";
      });
      compareHighlights[j] = "warning";
      compareHighlights[j + 1] = "warning";

      transformations.push({
        id: `step-${stepCounter++}`,
        title: `Pass ${pass + 1}: Compare arr[${j}]=${valA} & arr[${j + 1}]=${valB}`,
        explanation: shouldSwap
          ? `Compare arr[${j}] (${valA}) and arr[${j + 1}] (${valB}). Since ${valA} > ${valB}, we swap them.`
          : `Compare arr[${j}] (${valA}) and arr[${j + 1}] (${valB}). Since ${valA} <= ${valB}, no swap is needed.`,
        calculations: `Pass ${pass + 1} | Comparisons: ${totalComparisons} | Swaps: ${totalSwaps}`,
        operations: [
          buildArrayAction([...working], compareHighlights),
          {
            type: "annotate_pointer",
            id: "ptr-j",
            target: `arr-${j}`,
            label: `j=${j}`,
            placement: "above",
            color: "warning",
          },
          {
            type: "annotate_pointer",
            id: "ptr-j1",
            target: `arr-${j + 1}`,
            label: `j+1=${j + 1}`,
            placement: "below",
            color: "accent",
          },
        ],
      });

      if (shouldSwap) {
        working[j] = valB;
        working[j + 1] = valA;
        totalSwaps++;
        swappedInPass = true;

        const swapHighlights: Record<number, "warning" | "accent" | "found"> = {};
        settledIndices.forEach((idx) => {
          swapHighlights[idx] = "found";
        });
        swapHighlights[j] = "accent";
        swapHighlights[j + 1] = "accent";

        transformations.push({
          id: `step-${stepCounter++}`,
          title: `Pass ${pass + 1}: Swap ${valA} and ${valB}`,
          explanation: `Swapped index ${j} and ${j + 1}. Array is now [${working.join(", ")}].`,
          calculations: `Pass ${pass + 1} | Comparisons: ${totalComparisons} | Swaps: ${totalSwaps}`,
          operations: [
            buildArrayAction([...working], swapHighlights),
            {
              type: "annotate_pointer",
              id: "ptr-j",
              target: `arr-${j}`,
              label: `j=${j}`,
              placement: "above",
              color: "accent",
            },
            {
              type: "annotate_pointer",
              id: "ptr-j1",
              target: `arr-${j + 1}`,
              label: `j+1=${j + 1}`,
              placement: "below",
              color: "accent",
            },
          ],
        });
      }
    }
    settledIndices.add(n - 1 - pass);
    if (!swappedInPass) {
      break;
    }
  }

  const finalHighlights: Record<number, "warning" | "accent" | "found"> = {};
  for (let k = 0; k < n; k++) {
    finalHighlights[k] = "found";
  }
  transformations.push({
    id: `step-${stepCounter}`,
    title: "Sorted Array Complete",
    explanation: `Bubble Sort finished! Final sorted array: [${working.join(", ")}]. Time Complexity: O(n²) worst/average, O(n) best; Space Complexity: O(1).`,
    calculations: `Sorted [${working.join(", ")}] | Total Comparisons: ${totalComparisons} | Total Swaps: ${totalSwaps} | Time: O(n²), Space: O(1)`,
    operations: [buildArrayAction([...working], finalHighlights)],
  });

  return {
    topic: "Bubble Sort",
    message: `Bubble Sort repeatedly compares adjacent elements and swaps them if they are out of order, bubbling the largest unsorted element to the end of the array on each pass. Initial: [${initialValues.join(", ")}] -> Sorted: [${working.join(", ")}].`,
    visual_actions: initialScene,
    visualLesson: {
      id: `lesson-bubble-sort-${Date.now()}`,
      title: "Bubble Sort",
      concept: "bubble_sort",
      initialScene,
      transformations,
      capabilities: ["explain", "code", "analyze", "practice"],
    },
    explanation_steps: [
      `Start with unsorted array [${initialValues.join(", ")}].`,
      "Compare adjacent pairs arr[j] and arr[j+1] from left to right.",
      "Swap whenever arr[j] > arr[j+1] so larger values bubble to the right.",
      `After ${totalComparisons} comparisons and ${totalSwaps} swaps, array is sorted: [${working.join(", ")}].`,
    ],
  };
}
