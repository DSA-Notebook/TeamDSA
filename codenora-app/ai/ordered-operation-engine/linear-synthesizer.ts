/**
 * Ordered Operation Synthesizer: Linear Data Structures & Positional Linked List Insertion
 */

import type { ParsedOperation } from "../question-understanding";
import type { RawProposalStep } from "../conceptual-journey-optimizer";

/**
 * Synthesizes step-by-step linear data structure operations (Linked List, Array, Stack, Queue).
 * Universally preserves entity conservation and relationship/pointer redirection semantics.
 */
export function synthesizeLinearSteps(
  concept: string,
  operations: ParsedOperation[],
  inputs?: unknown[],
  prompt: string = "",
): RawProposalStep[] {
  const steps: RawProposalStep[] = [];
  const corpus = `${concept} ${prompt}`.toLowerCase();

  // 1. Resolve initial elements
  let elements: number[] = [];
  if (Array.isArray(inputs?.[0]) && inputs[0].length > 0) {
    elements = (inputs[0] as unknown[])
      .map((x) => Number(x))
      .filter((n) => !isNaN(n));
  }

  if (elements.length === 0 && operations.length > 0) {
    const fromOp =
      operations[0].metadata?.baselineElements ||
      operations[0].arguments?.baselineChain ||
      operations[0].arguments?.baselineArray;
    if (Array.isArray(fromOp) && fromOp.length > 0) {
      elements = (fromOp as unknown[])
        .map((x) => Number(x))
        .filter((n) => !isNaN(n));
    }
  }

  if (elements.length === 0) {
    const chainMatch = prompt.match(
      /([A-Za-z0-9_-]+(?:\s*(?:->|→)\s*[A-Za-z0-9_-]+)+)/,
    );
    if (chainMatch) {
      elements = chainMatch[1]
        .split(/\s*(?:->|→)\s*/)
        .map((s) => Number(s.trim()))
        .filter((n) => !isNaN(n));
    }
  }

  if (elements.length === 0) {
    const arrayMatch = prompt.match(/\[([\d\s,.-]+)\]/);
    if (arrayMatch) {
      elements = arrayMatch[1]
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => !isNaN(n));
    }
  }

  // Fallback baseline if operations are deletes and no container was found
  if (elements.length === 0) {
    const deleteVals = operations
      .filter((op) => op.op === "delete" && op.value !== undefined)
      .map((op) => Number(op.value))
      .filter((n) => !isNaN(n));
    if (deleteVals.length > 0) {
      elements = [10, ...deleteVals, 40, 50];
    }
  }

  // Determine visual structure type
  const isArray = corpus.includes("array");
  const isStack = corpus.includes("stack");
  const isQueue = corpus.includes("queue");
  const isLinkedList = !isArray && !isStack && !isQueue;

  const structType = isArray
    ? "create_array"
    : isStack
    ? "create_stack"
    : isQueue
    ? "create_queue"
    : "create_linked_list";
  const structId = isArray
    ? "arr-main"
    : isStack
    ? "stack-main"
    : isQueue
    ? "queue-main"
    : "ll-main";

  // Baseline step (only when no subsequent operation steps are present)
  if (elements.length > 0 && operations.length === 0) {
    steps.push({
      title: `Initial ${concept}`,
      explanation: `Baseline state of the ${concept} with initial elements: [${elements.join(
        ", ",
      )}].`,
      role: "baseline",
      operations: [
        {
          type: structType,
          id: structId,
          elements: elements.map((v) => ({
            id: `node-${v}`,
            value: v,
          })),
        },
      ],
    });
  }

  // Track sequential execution
  for (let i = 0; i < operations.length; i++) {
    const op = operations[i];
    const val = typeof op.value === "number" ? op.value : Number(op.value);

    if (op.op === "delete" && !isNaN(val)) {
      const idx = elements.indexOf(val);
      if (idx !== -1) {
        const pred = idx > 0 ? elements[idx - 1] : undefined;
        const succ =
          idx + 1 < elements.length ? elements[idx + 1] : undefined;

        // MOMENT A: Focus / Identify target element before mutating
        const focusElements = elements.map((v) => ({
          id: `node-${v}`,
          value: v,
          highlight: v === val ? ("warning" as const) : undefined,
        }));

        const focusExplanation =
          isLinkedList && pred !== undefined
            ? `Identify node ${val} for elimination. Predecessor node ${pred} currently points to node ${val}.`
            : isLinkedList && pred === undefined
            ? `Identify head node ${val} for elimination. The head pointer currently references node ${val}.`
            : `Locate element ${val} at index ${idx} for removal from ${concept}.`;

        steps.push({
          title: `Identify Node ${val} for Elimination`,
          explanation: focusExplanation,
          role: "exploration",
          operations: [
            {
              type: structType,
              id: structId,
              elements: focusElements,
            },
          ],
        });

        // MOMENT B: Execute removal & rewire pointers / connectors
        elements.splice(idx, 1);
        const mutatedElements = elements.map((v) => ({
          id: `node-${v}`,
          value: v,
          highlight:
            isLinkedList && succ !== undefined && v === succ
              ? ("success" as const)
              : isLinkedList && pred !== undefined && v === pred
              ? ("success" as const)
              : undefined,
        }));

        const removalExplanation =
          isLinkedList && pred !== undefined && succ !== undefined
            ? `Node ${val} is removed. Node ${pred}'s next pointer is redirected to point directly to node ${succ}.`
            : isLinkedList && pred !== undefined
            ? `Node ${val} is removed. Node ${pred} now points to null (tail).`
            : isLinkedList && succ !== undefined
            ? `Head node ${val} is removed. The list now begins at node ${succ}.`
            : `Element ${val} removed from ${concept}. Remaining elements shifted to maintain continuity.`;

        steps.push({
          title:
            isLinkedList && pred !== undefined && succ !== undefined
              ? `Remove Node ${val}: Pointer ${pred} -> ${succ}`
              : `Remove Element ${val}`,
          explanation: removalExplanation,
          role: "mechanism",
          operations: [
            {
              type: structType,
              id: structId,
              elements: mutatedElements,
            },
          ],
        });
      }
    } else if (op.op === "insert" && !isNaN(val)) {
      const atIdx =
        typeof op.index === "number" &&
        op.index >= 0 &&
        op.index <= elements.length
          ? op.index
          : elements.length;
      elements.splice(atIdx, 0, val);
      steps.push({
        title: `Insert Element ${val}${
          typeof op.index === "number" ? ` at Index ${op.index}` : ""
        }`,
        explanation: `Element ${val} added to ${concept}${
          typeof op.index === "number" ? ` at index ${op.index}` : ""
        }. Structure updated maintaining order.`,
        role: "mechanism",
        operations: [
          {
            type: structType,
            id: structId,
            elements: elements.map((v) => ({
              id: `node-${v}`,
              value: v,
              highlight: v === val ? ("success" as const) : undefined,
            })),
          },
        ],
      });
    } else if (op.op === "swap" && Array.isArray(op.value)) {
      const [a, b] = op.value as [number, number];
      const idxA = elements.indexOf(a);
      const idxB = elements.indexOf(b);
      if (idxA !== -1 && idxB !== -1) {
        elements[idxA] = b;
        elements[idxB] = a;
        steps.push({
          title: `Swap Elements ${a} and ${b}`,
          explanation: `Swapped element ${a} at index ${idxA} with element ${b} at index ${idxB}.`,
          role: "mechanism",
          operations: [
            {
              type: structType,
              id: structId,
              elements: elements.map((v) => ({
                value: v,
                highlight:
                  v === a || v === b ? ("accent" as const) : undefined,
              })),
            },
          ],
        });
      }
    } else if (op.op === "reverse") {
      elements.reverse();
      steps.push({
        title: `Reverse Sequence`,
        explanation: `Reversed all elements in ${concept}, flipping the order of links.`,
        role: "mechanism",
        operations: [
          {
            type: structType,
            id: structId,
            elements: elements.map((v) => ({ value: v })),
          },
        ],
      });
    }
  }

  return steps;
}

/**
 * Synthesizes step-by-step linked list insertion between two nodes.
 */
export function synthesizeLinkedListPositionalSteps(
  concept: string,
  operations: ParsedOperation[],
  prompt: string,
): RawProposalStep[] {
  const steps: RawProposalStep[] = [];

  // Extract inserted value and boundary values
  const betweenMatch = prompt.match(
    /\b(?:insert(?:ing)?|add(?:ing)?)\s+(?:node\s+)?(\d+|[A-Za-z0-9_-]+)\s+between\s+(\d+|[A-Za-z0-9_-]+)\s+and\s+(\d+|[A-Za-z0-9_-]+)/i,
  );
  const intoMatch = prompt.match(
    /\b(?:insert(?:ing)?|add(?:ing)?)\s+(?:node\s+)?(\d+|[A-Za-z0-9_-]+)\s+into\b/i,
  );

  const chainMatch = prompt.match(
    /([A-Za-z0-9_-]+(?:\s*(?:->|→)\s*[A-Za-z0-9_-]+)+)/,
  );
  const initialNodes = chainMatch
    ? chainMatch[1].split(/->|→/).map((s) => s.trim())
    : ["10", "40", "60"];

  let insertVal = "25";
  let predVal = initialNodes[0] || "10";
  let succVal = initialNodes[1] || "40";

  if (betweenMatch) {
    insertVal = betweenMatch[1];
    predVal = betweenMatch[2];
    succVal = betweenMatch[3];
  } else if (intoMatch) {
    insertVal = intoMatch[1];
    const numInsert = Number(insertVal);
    if (!isNaN(numInsert)) {
      for (let i = 0; i < initialNodes.length; i++) {
        const numCur = Number(initialNodes[i]);
        if (!isNaN(numCur) && numCur < numInsert) {
          predVal = initialNodes[i];
          succVal = initialNodes[i + 1] || initialNodes[i];
        }
      }
    }
  }

  // Step 1: Baseline Initial State
  steps.push({
    title: `Initial Linked List: ${initialNodes.join(" -> ")}`,
    explanation: `The initial linked list consists of nodes ${initialNodes.join(
      ", ",
    )} connected sequentially. Goal is to insert new node ${insertVal} between predecessor ${predVal} and successor ${succVal}.`,
    role: "setup",
    operations: [
      {
        type: "create_linked_list",
        id: "ll-main",
        label: "Linked List (Initial State)",
        elements: initialNodes.map((v) => ({ value: v })),
      },
    ],
  });

  // Step 2: Locate Insertion Point
  steps.push({
    title: `Locate Insertion Point: Predecessor ${predVal} and Successor ${succVal}`,
    explanation: `Traversing from head locates predecessor node ${predVal} and successor node ${succVal} (${predVal} < ${insertVal} < ${succVal}). New node ${insertVal} must be placed between them.`,
    role: "diagnosis",
    operations: [
      {
        type: "create_linked_list",
        id: "ll-main",
        label: "Linked List (Insertion Site Located)",
        elements: initialNodes.map((v) => ({
          value: v,
          highlight:
            v === predVal ? "low" : v === succVal ? "high" : undefined,
        })),
      },
    ],
  });

  // Step 3: Allocate Node in Memory
  steps.push({
    title: `Allocate Node ${insertVal} in Memory`,
    explanation: `New node ${insertVal} is allocated in memory. Its pointer has not yet been linked into the active chain.`,
    role: "mechanism",
    operations: [
      {
        type: "create_linked_list",
        id: "ll-main",
        label: `Linked List (Node ${insertVal} Allocated)`,
        elements: [
          { value: predVal, highlight: "low" },
          { value: insertVal, highlight: "target" },
          { value: succVal, highlight: "high" },
          ...initialNodes
            .filter((v) => v !== predVal && v !== succVal)
            .map((v) => ({ value: v })),
        ],
      },
    ],
  });

  // Step 4: Link to Successor
  steps.push({
    title: `Link to Successor: ${insertVal}.next = ${succVal}`,
    explanation: `To preserve list continuity without losing the reference to node ${succVal}, node ${insertVal}'s next pointer is set to point to successor node ${succVal} before modifying the predecessor.`,
    role: "mechanism",
    operations: [
      {
        type: "create_linked_list",
        id: "ll-main",
        label: `Linked List (Node ${insertVal} Linked to Successor ${succVal})`,
        elements: [
          { value: predVal },
          { value: insertVal, highlight: "target" },
          { value: succVal },
          ...initialNodes
            .filter((v) => v !== predVal && v !== succVal)
            .map((v) => ({ value: v })),
        ],
      },
    ],
  });

  // Step 5: Rewire Predecessor
  const finalNodes: string[] = [];
  for (const v of initialNodes) {
    finalNodes.push(v);
    if (v === predVal) {
      finalNodes.push(insertVal);
    }
  }

  steps.push({
    title: `Rewire Predecessor: ${predVal}.next = ${insertVal}`,
    explanation: `Predecessor node ${predVal}'s next pointer is redirected to point to node ${insertVal}. Both links are established and the list is continuous.`,
    role: "mechanism",
    operations: [
      {
        type: "create_linked_list",
        id: "ll-main",
        label: `Linked List (Predecessor Rewired to ${insertVal})`,
        elements: finalNodes.map((v) => ({
          value: v,
          highlight: v === insertVal ? "inserted" : undefined,
        })),
      },
    ],
  });

  // Step 6: Verify Final State
  steps.push({
    title: `Verify Final State: ${finalNodes.join(" -> ")}`,
    explanation: `All pointer rewirings are complete and verified. The singly linked list successfully becomes: ${finalNodes.join(
      " -> ",
    )}.`,
    role: "proof",
    operations: [
      {
        type: "create_linked_list",
        id: "ll-main",
        label: `Linked List (Final State: ${finalNodes.join(" -> ")})`,
        elements: finalNodes.map((v) => ({
          value: v,
          highlight: v === insertVal ? "success" : undefined,
        })),
      },
    ],
  });

  return steps;
}
