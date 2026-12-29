/**
 * Ordered Operation Synthesizer: Heaps & Quick Sort / Partitioning
 */

import type { ParsedOperation } from "../question-understanding";
import type { RawProposalStep } from "../conceptual-journey-optimizer";

/**
 * Synthesizes ordered Min-Heap / Max-Heap steps (insertions, bubble up / sift up, extract min/max, bubble down / sift down).
 */
export function synthesizeHeapSteps(
  concept: string,
  operations: ParsedOperation[],
  prompt: string = "",
): RawProposalStep[] {
  const steps: RawProposalStep[] = [];
  const isMaxHeap = /\b(max-?heap|maximum\s+heap)\b/i.test(
    `${concept} ${prompt}`,
  );
  const heapType = isMaxHeap ? "Max-Heap" : "Min-Heap";

  const heap: number[] = [];

  const emitHeapSnapshot = (
    activeIdx?: number,
    highlightState: string = "active",
    comparisonIdx?: number,
  ): any[] => {
    const actions: any[] = [];
    const arrayElements = heap.map((v, i) => {
      let hl: string | undefined = undefined;
      if (i === activeIdx) {
        hl =
          highlightState === "danger"
            ? "eliminated"
            : highlightState === "warning"
            ? "mid"
            : "target";
      } else if (i === comparisonIdx) {
        hl = "low";
      }
      return { value: v, highlight: hl };
    });

    actions.push({
      type: "create_array",
      id: "heap-array",
      label: `${heapType} Array`,
      elements:
        arrayElements.length > 0 ? arrayElements : [{ value: "(empty)" }],
    });

    if (heap.length > 0) {
      const treeNodes = heap.map((v, i) => {
        const leftIdx = 2 * i + 1;
        const rightIdx = 2 * i + 2;
        let hl: string | undefined = undefined;
        if (i === activeIdx) {
          hl = highlightState;
        } else if (i === comparisonIdx) {
          hl = "warning";
        }
        return {
          id: `hn-${i}`,
          value: v,
          left: leftIdx < heap.length ? `hn-${leftIdx}` : undefined,
          right: rightIdx < heap.length ? `hn-${rightIdx}` : undefined,
          highlight: hl,
        };
      });

      actions.push({
        type: "create_tree",
        id: "heap-tree",
        root: "hn-0",
        nodes: treeNodes,
      });
    }

    return actions;
  };

  // State 0: Empty baseline
  steps.push({
    title: `Empty ${heapType} Baseline`,
    explanation: `Initial empty state. The ${heapType} maintains the invariant where ${
      isMaxHeap
        ? "every parent is ≥ its children"
        : "every parent is ≤ its children"
    }.`,
    role: "setup",
    operations: emitHeapSnapshot(),
  });

  for (let opIdx = 0; opIdx < operations.length; opIdx++) {
    const op = operations[opIdx];

    if (op.op === "insert" || op.op === "add") {
      const val = typeof op.value === "number" ? op.value : Number(op.value);
      if (isNaN(val)) {
        continue;
      }

      let currIdx = heap.length;
      heap.push(val);

      if (currIdx === 0) {
        steps.push({
          title: `Insert Root ${val}`,
          explanation: `Heap was empty. ${val} is inserted at index 0 as the root of the ${heapType}.`,
          role: "setup",
          operations: emitHeapSnapshot(0, "success"),
          calculations: `Index 0: Value ${val} is root`,
        });
        continue;
      }

      const parentIdx = Math.floor((currIdx - 1) / 2);
      const parentVal = heap[parentIdx];
      const violatesInitial = isMaxHeap ? val > parentVal : val < parentVal;

      // Step: Insertion at next available leaf
      steps.push({
        title: `Insert ${val} at Index ${currIdx}`,
        explanation: `Append ${val} at index ${currIdx} (child of parent ${parentVal} at index ${parentIdx}) to preserve complete binary tree structure.`,
        role: "perturbation",
        operations: emitHeapSnapshot(
          currIdx,
          violatesInitial ? "warning" : "active",
          parentIdx,
        ),
        calculations: `Parent index: floor((${currIdx} - 1) / 2) = ${parentIdx}. Parent value: ${parentVal}.`,
      });

      // Bubble up
      let bubbleCount = 0;
      while (currIdx > 0) {
        const pIdx = Math.floor((currIdx - 1) / 2);
        const pVal = heap[pIdx];
        const cVal = heap[currIdx];
        const hasViolation = isMaxHeap ? cVal > pVal : cVal < pVal;

        if (hasViolation) {
          bubbleCount++;
          // Emit violation step
          steps.push({
            title: `Bubble Up: Swap ${cVal} & ${pVal}`,
            explanation: `Heap invariant violated: ${cVal} ${
              isMaxHeap ? ">" : "<"
            } parent ${pVal}. Swap element at index ${currIdx} with parent at index ${pIdx} to restore ${heapType} order.`,
            role: "mechanism",
            operations: emitHeapSnapshot(currIdx, "danger", pIdx),
            calculations: `Swap: heap[${currIdx}] (${cVal}) ↔ heap[${pIdx}] (${pVal})`,
          });

          heap[currIdx] = pVal;
          heap[pIdx] = cVal;
          currIdx = pIdx;
        } else {
          break;
        }
      }

      if (bubbleCount > 0) {
        steps.push({
          title: `Heap Property Restored for ${val}`,
          explanation: `Element ${val} has settled at index ${currIdx}. All parent-child relationships satisfy the ${heapType} property.`,
          role: "verification",
          operations: emitHeapSnapshot(currIdx, "success"),
        });
      }
    } else if (
      op.op === "delete" ||
      op.op === "remove" ||
      op.op === "extract"
    ) {
      if (heap.length === 0) {
        continue;
      }

      if (heap.length === 1) {
        const removed = heap.pop()!;
        steps.push({
          title: `Remove Root Element ${removed}`,
          explanation: `Removed the only element ${removed} from root. The ${heapType} is now empty.`,
          role: "mechanism",
          operations: emitHeapSnapshot(),
        });
        continue;
      }

      const extracted = heap[0];
      const lastVal = heap.pop()!;
      heap[0] = lastVal;

      // Step 1: Extract root and place last element at root
      steps.push({
        title: `Extract ${
          isMaxHeap ? "Max" : "Min"
        } (${extracted}) & Move Last (${lastVal}) to Root`,
        explanation: `Extract root value ${extracted}. Replace root with the last leaf element ${lastVal} (from index ${heap.length}) to preserve the complete binary tree structure.`,
        role: "perturbation",
        operations: emitHeapSnapshot(0, "warning"),
        calculations: `Extracted: ${extracted}. New root candidate: ${lastVal}.`,
      });

      // Bubble down
      let currIdx = 0;
      let siftCount = 0;
      while (true) {
        const leftIdx = 2 * currIdx + 1;
        const rightIdx = 2 * currIdx + 2;
        if (leftIdx >= heap.length) {
          break;
        }

        let targetChildIdx = leftIdx;
        if (rightIdx < heap.length) {
          if (isMaxHeap) {
            if (heap[rightIdx] > heap[leftIdx]) {
              targetChildIdx = rightIdx;
            }
          } else if (heap[rightIdx] < heap[leftIdx]) {
            targetChildIdx = rightIdx;
          }
        }

        const currVal = heap[currIdx];
        const childVal = heap[targetChildIdx];
        const hasViolation = isMaxHeap
          ? currVal < childVal
          : currVal > childVal;

        if (hasViolation) {
          siftCount++;
          steps.push({
            title: `Bubble Down: Swap Root/Parent ${currVal} with Child ${childVal}`,
            explanation: `Invariant violation at index ${currIdx}: ${currVal} ${
              isMaxHeap ? "<" : ">"
            } ${
              isMaxHeap ? "larger" : "smaller"
            } child ${childVal} at index ${targetChildIdx}. Swap them to push ${currVal} downward.`,
            role: "mechanism",
            operations: emitHeapSnapshot(currIdx, "danger", targetChildIdx),
            calculations: `Swap: heap[${currIdx}] (${currVal}) ↔ heap[${targetChildIdx}] (${childVal})`,
          });

          heap[currIdx] = childVal;
          heap[targetChildIdx] = currVal;
          currIdx = targetChildIdx;
        } else {
          break;
        }
      }

      steps.push({
        title: `Restored ${heapType} After Extraction`,
        explanation: `Extraction complete. Current root is now ${
          heap[0]
        }. Full heap array: [${heap.join(", ")}].`,
        role: "proof",
        operations: emitHeapSnapshot(0, "success"),
      });
    }
  }

  return steps;
}

/**
 * Synthesizes step-by-step Lomuto Partitioning / Quick Sort steps.
 */
export function synthesizeQuickSortSteps(
  operations: ParsedOperation[],
  inputs: unknown[],
  prompt?: string,
): RawProposalStep[] {
  const steps: RawProposalStep[] = [];

  // Extract numbers array from inputs or operations or prompt
  let arr: number[] = [];
  if (Array.isArray(inputs[0])) {
    arr = (inputs[0] as unknown[]).map(Number).filter((n) => !isNaN(n));
  }
  if (arr.length === 0) {
    arr = operations
      .filter((op) => typeof op.value === "number")
      .map((op) => op.value as number);
  }
  if (arr.length === 0 && prompt) {
    const match = prompt.match(/\[([\d\s,]+)\]/);
    if (match) {
      arr = match[1]
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => !isNaN(n));
    }
  }
  if (arr.length === 0) {
    arr = [38, 27, 43, 3, 9, 82, 10, 19, 50, 61, 72, 15, 4, 33, 8];
  }

  const currentArr = [...arr];
  const n = currentArr.length;
  const low = 0;
  const high = n - 1;
  const pivotVal = currentArr[high];

  // Helper to emit array snapshot
  const emitArraySnapshot = (
    highlightIdxs: Record<number, string> = {},
    iIdx?: number,
    jIdx?: number,
  ): any[] => {
    const elements = currentArr.map((v, idx) => ({
      id: `elem-${idx}`,
      value: v,
      index: idx,
      highlight: highlightIdxs[idx] || (idx === high ? "accent" : undefined),
    }));

    const ops: any[] = [{ type: "create_array", id: "arr-main", elements }];

    if (iIdx !== undefined && iIdx >= 0 && iIdx < n) {
      ops.push({
        type: "create_pointer",
        id: "ptr-i",
        label: "i (boundary)",
        target: `elem-${iIdx}`,
        direction: "down",
      });
    }
    if (jIdx !== undefined && jIdx >= 0 && jIdx < n) {
      ops.push({
        type: "create_pointer",
        id: "ptr-j",
        label: "j (scan)",
        target: `elem-${jIdx}`,
        direction: "down",
      });
    }

    return ops;
  };

  // Step 0: Setup baseline
  steps.push({
    title: `Initialize Lomuto Partition on Array (n = ${n})`,
    explanation: `Lomuto partition chooses rightmost element ${pivotVal} as the pivot. Pointer i is initialized to low - 1 (-1), and pointer j scans from index 0.`,
    role: "setup",
    operations: emitArraySnapshot({ [high]: "accent" }, undefined, 0),
    calculations: `Pivot = ${pivotVal} at index ${high}`,
  });

  let i = low - 1;

  for (let j = low; j < high; j++) {
    const currVal = currentArr[j];
    const isSmaller = currVal <= pivotVal;

    steps.push({
      title: `Compare Element ${currVal} with Pivot ${pivotVal}`,
      explanation: `Inspect A[${j}] = ${currVal} vs Pivot ${pivotVal}. ${
        isSmaller
          ? `${currVal} <= ${pivotVal}: advance pointer i and swap into smaller elements region.`
          : `${currVal} > ${pivotVal}: remains in larger elements partition.`
      }`,
      role: "diagnosis",
      operations: emitArraySnapshot(
        {
          [j]: "warning",
          [high]: "accent",
          ...(i >= 0 ? { [i]: "active" } : {}),
        },
        i >= 0 ? i : undefined,
        j,
      ),
      calculations: `Comparison: ${currVal} ${
        isSmaller ? "<=" : ">"
      } ${pivotVal}`,
    });

    if (isSmaller) {
      i++;
      if (i !== j) {
        const temp = currentArr[i];
        currentArr[i] = currentArr[j];
        currentArr[j] = temp;

        steps.push({
          title: `Swap A[${i}] (${temp}) with A[${j}] (${currentArr[i]})`,
          explanation: `Swapped smaller element ${currentArr[i]} into position i = ${i}, maintaining the partition invariant.`,
          role: "mechanism",
          operations: emitArraySnapshot(
            { [i]: "success", [j]: "success", [high]: "accent" },
            i,
            j,
          ),
        });
      }
    }
  }

  // Place pivot in correct position
  const pivotFinalPos = i + 1;
  const oldValAtPivotPos = currentArr[pivotFinalPos];
  currentArr[pivotFinalPos] = currentArr[high];
  currentArr[high] = oldValAtPivotPos;

  steps.push({
    title: `Finalize Pivot Placement at Index ${pivotFinalPos}`,
    explanation: `Swap pivot ${pivotVal} into its sorted position A[${pivotFinalPos}]. All elements to left are <= ${pivotVal}, and all elements to right are > ${pivotVal}.`,
    role: "equilibrium",
    operations: emitArraySnapshot(
      { [pivotFinalPos]: "success" },
      pivotFinalPos,
    ),
    calculations: `Partition complete at index ${pivotFinalPos}`,
  });

  return steps;
}
