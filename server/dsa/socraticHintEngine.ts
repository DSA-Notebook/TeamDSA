/**
 * DSA Notebook — Socratic Hint Engine ("Hint Without Spoiling")
 *
 * Inspects the live canonical whiteboard state (structures, pointers, reactive
 * variables, invariants, windows, and free-form nodes) to generate targeted,
 * non-spoiling Socratic questions that nudge the learner to the next insight.
 */

import type {
  ArrayStructure,
  DsaNotebookState,
  DsaPointer,
} from "./dsaStateModel";

export interface SocraticHintResult {
  title: string;
  hint: string;
  guidingQuestion: string;
  contextSummary: string;
  relatedIds?: string[];
}

function isArraySorted(arr: ArrayStructure): boolean {
  const nums = arr.elements.map((e) => e.value);
  if (nums.length < 2 || !nums.every((v) => typeof v === "number")) return false;
  for (let i = 1; i < nums.length; i++) {
    if ((nums[i] as number) < (nums[i - 1] as number)) return false;
  }
  return true;
}

export function generateSocraticHint(
  state: DsaNotebookState,
  learnerQuestion?: string,
): SocraticHintResult {
  const structures = Object.values(state.structures);
  const pointers = Object.values(state.pointers);
  const variables = Object.values(state.variables);
  const nodes = Object.values(state.nodes ?? {});
  const windows = Object.values(state.windows ?? {});

  const contextSummary = `${structures.length} structure(s), ${nodes.length} node(s), ${pointers.length} pointer(s), ${variables.length} variable(s)`;

  // 1. Empty canvas
  if (structures.length === 0 && nodes.length === 0) {
    return {
      title: "Start by putting your input on the board",
      hint: "Before writing code, make the sample input concrete. Insert an Array, Linked List, or pick a Pattern from the + Insert menu.",
      guidingQuestion:
        "What is the smallest non-trivial test case (4–6 elements) that captures your problem's edge cases?",
      contextSummary,
    };
  }

  // 2. Check for formula errors first
  const erroredVar = variables.find((v) => Boolean(v.evaluationError));
  if (erroredVar) {
    return {
      title: `Check variable '${erroredVar.name}'`,
      hint: `Your formula '${erroredVar.expression}' currently has an evaluation error (${erroredVar.evaluationError}). That often mirrors a null-dereference or index-out-of-bounds edge case in code!`,
      guidingQuestion: `What guard condition should protect '${erroredVar.expression}' before evaluating it in your loop?`,
      contextSummary,
    };
  }

  // 3. Check failing Live Invariants / Assertions
  const failingInvariant = variables.find(
    (v) => v.isAssertion && !v.evaluationError && !Boolean(v.value),
  );
  const passingInvariant = variables.find(
    (v) => v.isAssertion && !v.evaluationError && Boolean(v.value),
  );

  // 4. Two Pointers / Binary Search on an Array
  const firstArray = structures.find(
    (s): s is ArrayStructure => s.kind === "array",
  );
  if (firstArray) {
    const arrPtrs = pointers.filter(
      (p) => p.targetStructureId === firstArray.id && p.targetIndex !== null,
    );
    const sorted = isArraySorted(firstArray);
    const targetVar = variables.find(
      (v) => v.name.toLowerCase() === "target" && typeof v.value === "number",
    );
    const sumVar = variables.find(
      (v) =>
        (v.name.toLowerCase() === "sum" ||
          v.name.toLowerCase() === "winsum" ||
          v.name.toLowerCase() === "cursum") &&
        typeof v.value === "number",
    );

    // Binary search pattern: low, high, mid
    const lowPtr = arrPtrs.find((p) => p.name.toLowerCase() === "low" || p.name.toLowerCase() === "l");
    const highPtr = arrPtrs.find((p) => p.name.toLowerCase() === "high" || p.name.toLowerCase() === "r");
    const midVar = variables.find((v) => v.name.toLowerCase() === "mid" && typeof v.value === "number");
    if (lowPtr && highPtr && midVar && targetVar && sorted) {
      const midIdx = Math.trunc(midVar.value as number);
      const midEl = firstArray.elements[midIdx];
      if (midEl && typeof midEl.value === "number") {
        if (midEl.value === targetVar.value) {
          return {
            title: "Target located at mid!",
            hint: `Look at ${firstArray.label || firstArray.id}[${midIdx}] = ${midEl.value}, which equals target = ${targetVar.value}.`,
            guidingQuestion:
              "Check your loop termination: if the target were missing, when should `low` and `high` stop?",
            contextSummary,
          };
        }
        const dir = midEl.value < (targetVar.value as number) ? "smaller" : "larger";
        return {
          title: `Compare mid value (${midEl.value}) with target (${targetVar.value})`,
          hint: `${firstArray.label || firstArray.id}[mid] = ${midEl.value} is ${dir} than target = ${targetVar.value}, and the array is sorted.`,
          guidingQuestion: "Which indices can you rule out, and should the midpoint still be in your next search range?",
          contextSummary,
        };
      }
    }

    // Two Sum / Opposite-ends Two Pointers on sorted array
    if (arrPtrs.length >= 2 && targetVar && sumVar && sorted) {
      const sVal = sumVar.value as number;
      const tVal = targetVar.value as number;
      if (sVal === tVal) {
        return {
          title: "Condition satisfied!",
          hint: `Your current pair reaches ${sumVar.name} = ${sVal} == target (${tVal}). Highlight the matching cells and record this step in Trace.`,
          guidingQuestion:
            "What is the time and space complexity of moving each pointer at most once across the array?",
          contextSummary,
        };
      }
      const relation = sVal > tVal ? "greater than" : "less than";
      return {
        title: `Current ${sumVar.name} (${sVal}) is ${relation} target (${tVal})`,
        hint: `Because '${firstArray.label || firstArray.id}' is sorted, moving the left pointer right increases the sum and moving the right pointer left decreases it.`,
        guidingQuestion:
          sVal > tVal
            ? "Which single pointer move is guaranteed to reduce the sum without skipping a valid pair?"
            : "Which single pointer move is guaranteed to increase the sum without skipping a valid pair?",
        contextSummary,
      };
    }

    // Sliding Window active
    if (windows.length > 0) {
      const w = windows[0];
      const len = Math.max(0, w.endIndex - w.startIndex + 1);
      return {
        title: `Inspect window [${w.startIndex}..${w.endIndex}] (size ${len})`,
        hint: "In a sliding window, expand the right boundary to explore new elements and shrink the left boundary only when the window constraint is violated.",
        guidingQuestion:
          "Does your current window satisfy the problem's constraint? If yes, update your best answer; if not, which element leaves when you advance the left pointer?",
        contextSummary,
      };
    }
  }

  // 5. Free-form Linked List (Reverse / Fast & Slow)
  const listNodes = nodes.filter(
    (n) => n.kind === "list_node" || n.kind === "doubly_list_node",
  );
  if (listNodes.length > 0) {
    const prevPtr = pointers.find((p) => p.name.toLowerCase() === "prev");
    const currPtr = pointers.find((p) => p.name.toLowerCase() === "curr" || p.name.toLowerCase() === "cur");
    const nextPtr = pointers.find((p) => p.name.toLowerCase() === "next");
    const slowPtr = pointers.find((p) => p.name.toLowerCase() === "slow");
    const fastPtr = pointers.find((p) => p.name.toLowerCase() === "fast");

    if (prevPtr && currPtr) {
      if (currPtr.targetKind === "null") {
        return {
          title: "Traversal reached null!",
          hint: "`curr` is now `null`, which means every link has been processed.",
          guidingQuestion:
            "Which pointer now holds the new head of the reversed list (`prev` or `curr`), and why?",
          contextSummary,
        };
      }
      const currNode = currPtr.targetElementId
        ? state.nodes[currPtr.targetElementId]
        : null;
      const savedNext =
        nextPtr &&
        currNode &&
        nextPtr.targetElementId === currNode.fields?.next;
      if (currNode && !savedNext && currNode.fields?.next) {
        return {
          title: "Protect the rest of the list before rewiring",
          hint: `You're looking at node ${String(currNode.value)}. Right now its 'next' link is the only reference to the remaining nodes.`,
          guidingQuestion:
            "Before redirecting `curr.next` to `prev`, where must you store `curr.next` so you don't drop the tail?",
          contextSummary,
        };
      }
      return {
        title: "Rewire one link, then advance in order",
        hint: "Drag the node's `•` next port onto `prev` (or empty space for `null`), then advance `prev = curr` before `curr = next`.",
        guidingQuestion:
          "What would break if you updated `curr = next` before updating `prev = curr`?",
        contextSummary,
      };
    }

    if (slowPtr && fastPtr) {
      return {
        title: "Track the relative speed of slow vs fast",
        hint: "Move `slow` by 1 step (`▶`) and `fast` by 2 steps (`▶ ▶`) each iteration, and record each step in `Trace`.",
        guidingQuestion:
          "When `fast` or `fast.next` reaches `null`, where is `slow` positioned—and what if there's a cycle instead?",
        contextSummary,
      };
    }
  }

  // 6. Failing invariant generic nudge
  if (failingInvariant) {
    return {
      title: `Invariant '${failingInvariant.name}' is currently false`,
      hint: `Your watcher '${failingInvariant.expression}' evaluates to false right now.`,
      guidingQuestion:
        "Is this an expected intermediate state inside the loop body, or does it reveal an off-by-one condition?",
      contextSummary,
    };
  }

  if (passingInvariant) {
    return {
      title: `Invariant '${passingInvariant.name}' holds!`,
      hint: `Your watcher '${passingInvariant.expression}' is currently true. Try testing a tricky boundary case (empty, single element, duplicates, or already-sorted input).`,
      guidingQuestion:
        "Can you construct a small counterexample on the canvas that breaks this invariant?",
      contextSummary,
    };
  }

  // 7. Generic Socratic nudge
  const qNote = learnerQuestion?.trim()
    ? ` For "${learnerQuestion.trim()}":`
    : "";
  return {
    title: "Make your state visible before coding",
    hint: `Attach pointers for every index/node reference your algorithm tracks, add reactive formulas (e.g. sum, mid, curr.val) in fx, and step through 2–3 iterations in Trace.${qNote}`,
    guidingQuestion:
      "What invariant stays true at the start of every single loop iteration?",
    contextSummary,
  };
}
