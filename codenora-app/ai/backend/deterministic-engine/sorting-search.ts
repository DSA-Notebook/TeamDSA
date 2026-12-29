/**
 * SMART ZERO Deterministic Engine — Sorting & Search Simulators
 */

import { verifySortingResult } from "../../architecture/deterministic-verifier";

import type { TeachingResponse } from "../../teaching-contract";

// ==========================================================================
// 2. Bubble Sort Simulator
// ==========================================================================
export function simulateBubbleSort(initialValues: number[]): TeachingResponse {
  const working = [...initialValues];
  const n = working.length;
  const buildArray = (
    arr: number[],
    highlights: Record<number, "warning" | "accent" | "found"> = {},
  ) => ({
    type: "create_array" as const,
    id: "arr",
    label: "Bubble Sort Array",
    elements: arr.map((val, idx) => ({ value: val, highlight: highlights[idx] })),
  });

  const initialScene: any[] = [
    buildArray(working),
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
  let step = 1;
  let comparisons = 0;
  let swaps = 0;
  const settled = new Set<number>();

  for (let pass = 0; pass < n - 1; pass++) {
    let swappedInPass = false;
    for (let j = 0; j < n - 1 - pass; j++) {
      comparisons++;
      const a = working[j];
      const b = working[j + 1];
      const shouldSwap = a > b;

      const cmpHighlights: Record<number, "warning" | "accent" | "found"> = {};
      settled.forEach((idx) => {
        cmpHighlights[idx] = "found";
      });
      cmpHighlights[j] = "warning";
      cmpHighlights[j + 1] = "warning";

      transformations.push({
        id: `bs-cmp-${step++}`,
        title: `Pass ${pass + 1}: Compare arr[${j}]=${a} & arr[${j + 1}]=${b}`,
        explanation: shouldSwap
          ? `Compare arr[${j}] (${a}) and arr[${j + 1}] (${b}). Since ${a} > ${b}, swap them.`
          : `Compare arr[${j}] (${a}) and arr[${j + 1}] (${b}). Since ${a} <= ${b}, keep order.`,
        calculations: `Pass ${pass + 1} | Comparisons: ${comparisons} | Swaps: ${swaps}`,
        operations: [
          buildArray([...working], cmpHighlights),
          { type: "annotate_pointer", id: "ptr-j", target: `arr-${j}`, label: `j=${j}`, placement: "above", color: "warning" },
          { type: "annotate_pointer", id: "ptr-j1", target: `arr-${j + 1}`, label: `j+1=${j + 1}`, placement: "below", color: "accent" },
        ],
      });

      if (shouldSwap) {
        working[j] = b;
        working[j + 1] = a;
        swaps++;
        swappedInPass = true;

        const swapHighlights: Record<number, "warning" | "accent" | "found"> = {};
        settled.forEach((idx) => {
          swapHighlights[idx] = "found";
        });
        swapHighlights[j] = "accent";
        swapHighlights[j + 1] = "accent";

        transformations.push({
          id: `bs-swp-${step++}`,
          title: `Pass ${pass + 1}: Swap ${a} and ${b}`,
          explanation: `Swapped index ${j} and ${j + 1}. Array is now [${working.join(", ")}].`,
          calculations: `Pass ${pass + 1} | Comparisons: ${comparisons} | Swaps: ${swaps}`,
          operations: [
            buildArray([...working], swapHighlights),
            { type: "annotate_pointer", id: "ptr-j", target: `arr-${j}`, label: `j=${j}`, placement: "above", color: "accent" },
            { type: "annotate_pointer", id: "ptr-j1", target: `arr-${j + 1}`, label: `j+1=${j + 1}`, placement: "below", color: "accent" },
          ],
        });
      }
    }
    settled.add(n - 1 - pass);
    if (!swappedInPass) break;
  }

  const doneHighlights: Record<number, "warning" | "accent" | "found"> = {};
  for (let k = 0; k < n; k++) doneHighlights[k] = "found";

  transformations.push({
    id: `bs-done-${step}`,
    title: "Sorted Array Complete",
    explanation: `Bubble Sort finished! Sorted array: [${working.join(", ")}]. Time Complexity: O(n²) worst/avg, O(n) best; Space Complexity: O(1).`,
    calculations: `Sorted [${working.join(", ")}] | Comparisons: ${comparisons} | Swaps: ${swaps} | Time: O(n²), Space: O(1)`,
    operations: [buildArray([...working], doneHighlights)],
  });

  return {
    topic: "Bubble Sort",
    message: `Bubble Sort sorted [${initialValues.join(", ")}] into [${working.join(", ")}] in ${comparisons} comparisons and ${swaps} swaps.`,
    visual_actions: initialScene,
    visualLesson: {
      id: `bubble-deterministic-${Date.now()}`,
      title: "Bubble Sort",
      concept: "bubble_sort",
      initialScene,
      transformations,
      capabilities: ["explain", "code", "analyze", "practice"],
    },
    explanation_steps: [
      `Start with [${initialValues.join(", ")}].`,
      `Perform ${comparisons} adjacent comparisons and ${swaps} swaps.`,
      `Final sorted array: [${working.join(", ")}].`,
    ],
  };
}

// ==========================================================================
// 3. Selection Sort Simulator
// ==========================================================================
export function simulateSelectionSort(initialValues: number[]): TeachingResponse {
  const working = [...initialValues];
  const n = working.length;
  const buildArray = (
    arr: number[],
    highlights: Record<number, "warning" | "accent" | "found"> = {},
  ) => ({
    type: "create_array" as const,
    id: "arr",
    label: "Selection Sort Array",
    elements: arr.map((val, idx) => ({ value: val, highlight: highlights[idx] })),
  });

  const initialScene: any[] = [buildArray(working)];
  const transformations: any[] = [];
  let comparisons = 0;
  let swaps = 0;

  for (let i = 0; i < n - 1; i++) {
    let minIdx = i;
    for (let j = i + 1; j < n; j++) {
      comparisons++;
      if (working[j] < working[minIdx]) minIdx = j;
    }
    const highlights: Record<number, "warning" | "accent" | "found"> = {};
    for (let k = 0; k < i; k++) highlights[k] = "found";
    highlights[i] = "warning";
    highlights[minIdx] = "accent";

    if (minIdx !== i) {
      const tmp = working[i];
      working[i] = working[minIdx];
      working[minIdx] = tmp;
      swaps++;
    }

    transformations.push({
      id: `ss-step-${i + 1}`,
      title: `Pass ${i + 1}: Place ${working[i]} at index ${i}`,
      explanation: `Selected minimum value ${working[i]} for index ${i}. Array: [${working.join(", ")}].`,
      calculations: `Pass ${i + 1}/${n - 1} | Comparisons: ${comparisons} | Swaps: ${swaps}`,
      operations: [
        buildArray([...working], highlights),
        { type: "annotate_pointer", id: "ptr-i", target: `arr-${i}`, label: `i=${i}`, placement: "above", color: "accent" },
      ],
    });
  }

  const doneHighlights: Record<number, "warning" | "accent" | "found"> = {};
  for (let k = 0; k < n; k++) doneHighlights[k] = "found";
  transformations.push({
    id: "ss-done",
    title: "Selection Sort Complete",
    explanation: `Sorted array: [${working.join(", ")}]. Time Complexity: O(n²), Space Complexity: O(1).`,
    calculations: `Sorted [${working.join(", ")}] | Time: O(n²), Space: O(1)`,
    operations: [buildArray([...working], doneHighlights)],
  });

  return {
    topic: "Selection Sort",
    message: `Selection Sort sorted [${initialValues.join(", ")}] into [${working.join(", ")}].`,
    visual_actions: initialScene,
    visualLesson: {
      id: `selection-deterministic-${Date.now()}`,
      title: "Selection Sort",
      concept: "selection_sort",
      initialScene,
      transformations,
      capabilities: ["explain", "code", "analyze", "practice"],
    },
    explanation_steps: [`Sorted [${initialValues.join(", ")}] -> [${working.join(", ")}].`],
  };
}

// ==========================================================================
// 4. Insertion Sort Simulator
// ==========================================================================
export function simulateInsertionSort(initialValues: number[]): TeachingResponse {
  const working = [...initialValues];
  const n = working.length;
  const buildArray = (
    arr: number[],
    highlights: Record<number, "warning" | "accent" | "found"> = {},
  ) => ({
    type: "create_array" as const,
    id: "arr",
    label: "Insertion Sort Array",
    elements: arr.map((val, idx) => ({ value: val, highlight: highlights[idx] })),
  });

  const initialScene: any[] = [buildArray(working)];
  const transformations: any[] = [];

  for (let i = 1; i < n; i++) {
    const key = working[i];
    let j = i - 1;
    while (j >= 0 && working[j] > key) {
      working[j + 1] = working[j];
      j--;
    }
    working[j + 1] = key;

    const highlights: Record<number, "warning" | "accent" | "found"> = {};
    for (let k = 0; k <= i; k++) highlights[k] = "found";
    highlights[j + 1] = "accent";

    transformations.push({
      id: `is-step-${i}`,
      title: `Insert key ${key} at index ${j + 1}`,
      explanation: `Inserted ${key} into its sorted position at index ${j + 1}. Array: [${working.join(", ")}].`,
      calculations: `Sorted prefix 0..${i}`,
      operations: [
        buildArray([...working], highlights),
        { type: "annotate_pointer", id: "ptr-key", target: `arr-${j + 1}`, label: `key=${key}`, placement: "above", color: "accent" },
      ],
    });
  }

  const doneHighlights: Record<number, "warning" | "accent" | "found"> = {};
  for (let k = 0; k < n; k++) doneHighlights[k] = "found";
  transformations.push({
    id: "is-done",
    title: "Insertion Sort Complete",
    explanation: `Sorted array: [${working.join(", ")}]. Time Complexity: O(n²) worst, O(n) best; Space: O(1).`,
    calculations: `Sorted [${working.join(", ")}] | Time: O(n²), Space: O(1)`,
    operations: [buildArray([...working], doneHighlights)],
  });

  return {
    topic: "Insertion Sort",
    message: `Insertion Sort sorted [${initialValues.join(", ")}] into [${working.join(", ")}].`,
    visual_actions: initialScene,
    visualLesson: {
      id: `insertion-deterministic-${Date.now()}`,
      title: "Insertion Sort",
      concept: "insertion_sort",
      initialScene,
      transformations,
      capabilities: ["explain", "code", "analyze", "practice"],
    },
    explanation_steps: [`Sorted [${initialValues.join(", ")}] -> [${working.join(", ")}].`],
  };
}

// ==========================================================================
// 5. Binary Search Simulator
// ==========================================================================
export function simulateBinarySearch(
  arr: number[],
  target: number,
): TeachingResponse {
  const buildArray = (
    highlights: Record<number, "low" | "mid" | "high" | "found" | "eliminated"> = {},
  ) => ({
    type: "create_array" as const,
    id: "bsa",
    label: `Sorted Array (Target = ${target})`,
    elements: arr.map((val, idx) => ({ value: val, highlight: highlights[idx] })),
  });

  let low = 0;
  let high = arr.length - 1;
  const initialScene: any[] = [
    buildArray({ [low]: "low", [high]: "high" }),
    { type: "annotate_pointer", id: "ptr-low", target: `bsa-${low}`, label: "LOW", placement: "above", color: "accent" },
    { type: "annotate_pointer", id: "ptr-high", target: `bsa-${high}`, label: "HIGH", placement: "below", color: "accent" },
  ];

  const transformations: any[] = [];
  const eliminated = new Set<number>();
  let foundIdx = -1;
  let step = 1;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const midVal = arr[mid];

    const h: Record<number, "low" | "mid" | "high" | "found" | "eliminated"> = {};
    eliminated.forEach((idx) => {
      h[idx] = "eliminated";
    });
    h[low] = "low";
    h[high] = "high";
    h[mid] = midVal === target ? "found" : "mid";

    if (midVal === target) {
      foundIdx = mid;
      transformations.push({
        id: `bs-found-${step++}`,
        title: `Found Target ${target} at Index ${mid}`,
        explanation: `Midpoint arr[${mid}] = ${midVal} matches target ${target}! Time Complexity: O(log n), Space: O(1).`,
        calculations: `low=${low}, high=${high}, mid=${mid} -> Match!`,
        operations: [
          buildArray(h),
          { type: "annotate_pointer", id: "ptr-mid", target: `bsa-${mid}`, label: "FOUND", placement: "above", color: "success" },
        ],
      });
      break;
    }

    if (midVal < target) {
      for (let k = low; k <= mid; k++) eliminated.add(k);
      transformations.push({
        id: `bs-step-${step++}`,
        title: `Check mid=${mid} (${midVal}) < ${target}`,
        explanation: `arr[${mid}]=${midVal} < ${target}. Eliminate left half [${low}..${mid}] and set low = ${mid + 1}.`,
        calculations: `mid = floor((${low}+${high})/2) = ${mid} | ${midVal} < ${target}`,
        operations: [
          buildArray(h),
          { type: "annotate_pointer", id: "ptr-low", target: `bsa-${low}`, label: "LOW", placement: "above", color: "accent" },
          { type: "annotate_pointer", id: "ptr-mid", target: `bsa-${mid}`, label: "MID", placement: "above", color: "warning" },
          { type: "annotate_pointer", id: "ptr-high", target: `bsa-${high}`, label: "HIGH", placement: "below", color: "accent" },
        ],
      });
      low = mid + 1;
    } else {
      for (let k = mid; k <= high; k++) eliminated.add(k);
      transformations.push({
        id: `bs-step-${step++}`,
        title: `Check mid=${mid} (${midVal}) > ${target}`,
        explanation: `arr[${mid}]=${midVal} > ${target}. Eliminate right half [${mid}..${high}] and set high = ${mid - 1}.`,
        calculations: `mid = floor((${low}+${high})/2) = ${mid} | ${midVal} > ${target}`,
        operations: [
          buildArray(h),
          { type: "annotate_pointer", id: "ptr-low", target: `bsa-${low}`, label: "LOW", placement: "above", color: "accent" },
          { type: "annotate_pointer", id: "ptr-mid", target: `bsa-${mid}`, label: "MID", placement: "above", color: "warning" },
          { type: "annotate_pointer", id: "ptr-high", target: `bsa-${high}`, label: "HIGH", placement: "below", color: "accent" },
        ],
      });
      high = mid - 1;
    }
  }

  if (foundIdx === -1) {
    const h: Record<number, "low" | "mid" | "high" | "found" | "eliminated"> = {};
    for (let k = 0; k < arr.length; k++) h[k] = "eliminated";
    transformations.push({
      id: `bs-not-found-${step}`,
      title: `Target ${target} Not Found`,
      explanation: `Search window exhausted (low > high). Target ${target} is not in [${arr.join(", ")}]. Time: O(log n).`,
      calculations: `low=${low} > high=${high} | Not found`,
      operations: [buildArray(h)],
    });
  }

  return {
    topic: "Binary Search",
    message:
      foundIdx >= 0
        ? `Binary Search found target ${target} at index ${foundIdx} in [${arr.join(", ")}].`
        : `Binary Search completed: target ${target} was not found in [${arr.join(", ")}].`,
    visual_actions: initialScene,
    visualLesson: {
      id: `bs-deterministic-${Date.now()}`,
      title: "Binary Search",
      concept: "binary_search",
      initialScene,
      transformations,
      capabilities: ["explain", "code", "analyze", "practice"],
    },
    explanation_steps: [
      `Search for ${target} in sorted array [${arr.join(", ")}].`,
      foundIdx >= 0 ? `Found at index ${foundIdx}.` : `Target not present.`,
    ],
  };
}

// ==========================================================================
// 10. Merge Sort Simulator (Divide & Conquer Trace + Multiset Verification)
// ==========================================================================
export function simulateMergeSort(initialValues: number[]): TeachingResponse {
  const working = [...initialValues];
  const n = working.length;
  const transformations: any[] = [];
  const explanationSteps: string[] = [];
  let stepNum = 1;
  let comparisons = 0;

  const buildArray = (
    arr: number[],
    highlights: Record<number, "warning" | "accent" | "found" | "mid"> = {},
    label: string = "Merge Sort Array",
  ) => ({
    type: "create_array" as const,
    id: "arr",
    label,
    elements: arr.map((val, idx) => ({ value: val, highlight: highlights[idx] })),
  });

  const initialScene: any[] = [
    buildArray(working, {}, `Merge Sort Input [${working.join(", ")}]`),
    {
      type: "annotate_pointer",
      id: "ptr-left",
      target: "arr-0",
      label: "L=0",
      placement: "above",
      color: "accent",
    },
    {
      type: "annotate_pointer",
      id: "ptr-right",
      target: `arr-${Math.max(0, n - 1)}`,
      label: `R=${Math.max(0, n - 1)}`,
      placement: "below",
      color: "warning",
    },
  ];

  const recordDivide = (l: number, m: number, r: number) => {
    const highlights: Record<number, "warning" | "accent" | "found" | "mid"> = {};
    for (let i = l; i <= m; i++) highlights[i] = "accent";
    for (let i = m + 1; i <= r; i++) highlights[i] = "warning";
    const leftSlice = working.slice(l, m + 1);
    const rightSlice = working.slice(m + 1, r + 1);
    const title = `Split [${l}..${r}] at mid=${m}`;
    explanationSteps.push(title);
    transformations.push({
      id: `merge-divide-${stepNum++}`,
      title,
      explanation: `Divide subarray indices [${l}..${r}] at mid=${m} into Left [${leftSlice.join(", ")}] and Right [${rightSlice.join(", ")}].`,
      calculations: `mid = floor((${l} + ${r}) / 2) = ${m} | Left=[${leftSlice.join(", ")}] | Right=[${rightSlice.join(", ")}]`,
      operations: [
        buildArray(working, highlights, `Divide [${l}..${r}] → [${l}..${m}] | [${m + 1}..${r}]`),
        {
          type: "annotate_pointer",
          id: "ptr-left",
          target: `arr-${l}`,
          label: `L=${l}`,
          placement: "above",
          color: "accent",
        },
        {
          type: "annotate_pointer",
          id: "ptr-mid",
          target: `arr-${m}`,
          label: `M=${m}`,
          placement: "below",
          color: "mid",
        },
        ...(r > l
          ? [
              {
                type: "annotate_pointer",
                id: "ptr-right",
                target: `arr-${r}`,
                label: `R=${r}`,
                placement: "above",
                color: "warning",
              },
            ]
          : []),
      ],
    });
  };

  const mergeSortRange = (l: number, r: number) => {
    if (l >= r) return;
    const m = Math.floor((l + r) / 2);
    recordDivide(l, m, r);
    mergeSortRange(l, m);
    mergeSortRange(m + 1, r);

    const leftArr = working.slice(l, m + 1);
    const rightArr = working.slice(m + 1, r + 1);
    let i = 0;
    let j = 0;
    let k = l;
    const localSorted: number[] = [];

    while (i < leftArr.length && j < rightArr.length) {
      comparisons++;
      if (leftArr[i] <= rightArr[j]) {
        working[k] = leftArr[i];
        localSorted.push(leftArr[i]);
        i++;
      } else {
        working[k] = rightArr[j];
        localSorted.push(rightArr[j]);
        j++;
      }
      k++;
    }
    while (i < leftArr.length) {
      working[k++] = leftArr[i];
      localSorted.push(leftArr[i]);
      i++;
    }
    while (j < rightArr.length) {
      working[k++] = rightArr[j];
      localSorted.push(rightArr[j]);
      j++;
    }

    const highlights: Record<number, "warning" | "accent" | "found" | "mid"> = {};
    for (let idx = l; idx <= r; idx++) highlights[idx] = "found";
    const title = `Merge [${l}..${m}] & [${m + 1}..${r}]`;
    explanationSteps.push(title);
    transformations.push({
      id: `merge-combine-${stepNum++}`,
      title,
      explanation: `Merge sorted halves [${leftArr.join(", ")}] and [${rightArr.join(", ")}] into [${localSorted.join(", ")}] at indices [${l}..${r}].`,
      calculations: `Merged=[${localSorted.join(", ")}] | Cumulative Comparisons=${comparisons}`,
      operations: [
        buildArray(working, highlights, `Merged [${l}..${r}] = [${localSorted.join(", ")}]`),
        {
          type: "annotate_pointer",
          id: "ptr-left",
          target: `arr-${l}`,
          label: `L=${l}`,
          placement: "above",
          color: "found",
        },
        {
          type: "annotate_pointer",
          id: "ptr-right",
          target: `arr-${r}`,
          label: `R=${r}`,
          placement: "below",
          color: "found",
        },
      ],
    });
  };

  mergeSortRange(0, n - 1);

  const verification = verifySortingResult(initialValues, working, "Merge Sort");
  const finalHighlights: Record<number, "found"> = {};
  for (let idx = 0; idx < n; idx++) finalHighlights[idx] = "found";
  const summaryTitle = "Merge Sort Complete";
  explanationSteps.push(summaryTitle);
  transformations.push({
    id: "merge-complete",
    title: summaryTitle,
    explanation: `Sorted array [${working.join(", ")}] in ${comparisons} comparisons. Verified multiset preservation=${verification.verified}. Time Complexity: O(n log n), Space Complexity: O(n).`,
    calculations: `Output=[${working.join(", ")}] | Comparisons=${comparisons} | O(n log n)`,
    operations: [buildArray(working, finalHighlights, `Sorted: [${working.join(", ")}]`)],
  });

  return {
    topic: `Merge Sort (${n} Elements)`,
    message: `Merge Sort sorted [${initialValues.join(", ")}] → [${working.join(", ")}] using recursive divide-and-conquer in ${comparisons} comparisons.`,
    visual_actions: initialScene,
    visualLesson: {
      id: `merge-sort-deterministic-${Date.now()}`,
      title: `Merge Sort [${initialValues.join(", ")}]`,
      concept: "merge_sort",
      initialScene,
      transformations,
      capabilities: ["explain", "code", "analyze", "practice"],
    },
    explanation_steps: explanationSteps,
  };
}
