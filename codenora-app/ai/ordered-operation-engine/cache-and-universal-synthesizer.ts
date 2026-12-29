/**
 * Ordered Operation Synthesizer: LRU Cache & Universal Fallback
 */

import type { ParsedOperation } from "../question-understanding";
import type { RawProposalStep } from "../conceptual-journey-optimizer";

/**
 * Synthesizes authoritative LRU Cache steps using HashMap + Doubly Linked List.
 * Tracks recency ordering (MRU -> ... -> LRU) and enforces capacity constraints with eviction.
 */
export function synthesizeLruCacheSteps(
  concept: string,
  operations: ParsedOperation[],
  prompt: string,
): RawProposalStep[] {
  const steps: RawProposalStep[] = [];

  // Extract capacity from prompt (e.g. Capacity = 3, capacity 3)
  const capMatch = prompt.match(/\bcapacity\s*(?:=|:|\s)\s*(\d+)\b/i);
  const capacity = capMatch ? parseInt(capMatch[1], 10) : 3;

  // Filter operations to PUT and GET
  const lruOps = operations.filter(
    (op) => op.op === "put" || op.op === "get",
  );

  // Fallback if operations were not parsed from structured list
  if (lruOps.length === 0) {
    const functionOpRegex = /\b(PUT|GET)\s*\(\s*([^)]*?)\s*\)/gi;
    let fnMatch: RegExpExecArray | null;
    let order = 0;
    while ((fnMatch = functionOpRegex.exec(prompt)) !== null) {
      const rawOp = fnMatch[1].toLowerCase();
      const args = fnMatch[2]
        .split(",")
        .map((s) => s.trim().replace(/^['"]|['"]$/g, ""));
      const key = args[0];
      const val =
        args[1] !== undefined
          ? !isNaN(Number(args[1]))
            ? Number(args[1])
            : args[1]
          : undefined;
      lruOps.push({
        op: rawOp,
        key,
        value: val,
        target: "cache",
        order: ++order,
      });
    }
  }

  const map = new Map<string, unknown>(); // key -> value
  const dll: string[] = []; // MRU at 0, LRU at dll.length - 1

  const emitLruSnapshot = (
    activeKey?: string,
    evictedKey?: string,
    isHit?: boolean,
  ): any[] => {
    const actions: any[] = [];

    // 1. HashMap: create_matrix
    const mapRows: (string | number)[][] = Array.from(map.entries()).map(
      ([k, v]) => [String(k), String(v)],
    );
    if (mapRows.length === 0) {
      mapRows.push(["(empty)", "-"]);
    }

    actions.push({
      type: "create_matrix",
      id: "lru-hashmap",
      label: "HashMap (O(1) Key -> Node Reference)",
      colHeaders: ["Key", "Value"],
      rows: mapRows,
      x: 100,
      y: 100,
      highlights:
        activeKey && map.has(activeKey)
          ? [
              {
                row: Array.from(map.keys()).indexOf(activeKey),
                col: 0,
                color: "success",
              },
            ]
          : undefined,
    });

    // 2. Doubly Linked List: create_linked_list with variant "doubly"
    const listElements = dll.map((k) => {
      let hl: string | undefined = undefined;
      if (k === activeKey) {
        hl = isHit ? "found" : "target";
      } else if (k === evictedKey) {
        hl = "eliminated";
      }
      return {
        value: `${k}:${map.get(k)}`,
        highlight: hl,
      };
    });

    actions.push({
      type: "create_linked_list",
      id: "lru-dll",
      label: `Doubly Linked List (Head: MRU -> Tail: LRU) [Usage: ${dll.length}/${capacity}]`,
      variant: "doubly",
      elements:
        listElements.length > 0 ? listElements : [{ value: "(empty)" }],
      x: 100,
      y: 350,
    });

    return actions;
  };

  // State 0: Baseline empty cache
  const initialSnapshot = emitLruSnapshot();
  steps.push({
    title: `Initial Empty LRU Cache (Capacity = ${capacity})`,
    explanation: `The LRU Cache starts empty with fixed capacity ${capacity}. A HashMap provides O(1) key access, while a Doubly Linked List maintains recency from Most Recently Used (MRU) at the head to Least Recently Used (LRU) at the tail.`,
    role: "setup",
    operations: initialSnapshot,
    visual_actions: initialSnapshot,
  });

  for (let i = 0; i < lruOps.length; i++) {
    const op = lruOps[i];
    const k = String(op.key ?? op.value ?? "");
    const v = op.value !== undefined ? op.value : 1;

    if (op.op === "put") {
      if (map.has(k)) {
        // Update value and move to MRU
        map.set(k, v);
        const oldIdx = dll.indexOf(k);
        if (oldIdx !== -1) {
          dll.splice(oldIdx, 1);
        }
        dll.unshift(k);

        const snap = emitLruSnapshot(k, undefined, true);
        steps.push({
          title: `PUT(${k}, ${v}): Update Existing Key '${k}' and Move to MRU`,
          explanation: `Key '${k}' already exists in the cache. Its value is updated to ${v} in the HashMap and its node is moved to the MRU head of the Doubly Linked List.`,
          role: "mechanism",
          operations: snap,
          visual_actions: snap,
          codeContext: {
            language: "typescript",
            code: `// PUT(${k}, ${v}) - Update existing key\nthis.map.get("${k}").val = ${v};\nthis.dll.moveToHead(this.map.get("${k}"));`,
            highlightLines: [2, 3],
          },
        });
      } else if (dll.length < capacity) {
        // Insert new key with available capacity
        map.set(k, v);
        dll.unshift(k);

        const snap = emitLruSnapshot(k);
        steps.push({
          title: `PUT(${k}, ${v}): Insert New Key '${k}' at MRU (Size ${dll.length}/${capacity})`,
          explanation: `Cache has available capacity (${dll.length}/${capacity}). A new node for key '${k}' with value ${v} is added to the HashMap and linked at the MRU head of the Doubly Linked List.`,
          role: "mechanism",
          operations: snap,
          visual_actions: snap,
          codeContext: {
            language: "typescript",
            code: `// PUT(${k}, ${v}) - Insert with capacity available\nconst node = new Node("${k}", ${v});\nthis.map.set("${k}", node);\nthis.dll.addToHead(node);`,
            highlightLines: [2, 3, 4],
          },
        });
      } else {
        // Capacity exceeded: evict LRU tail
        const evictedKey = dll.pop()!;
        map.delete(evictedKey);

        map.set(k, v);
        dll.unshift(k);

        const snap = emitLruSnapshot(k, evictedKey);
        steps.push({
          title: `PUT(${k}, ${v}): Capacity Exceeded (${capacity}/${capacity}) — Evict LRU Key '${evictedKey}'`,
          explanation: `Cache is at maximum capacity (${capacity}/${capacity}). The Least Recently Used key '${evictedKey}' at the tail of the Doubly Linked List is evicted from both the HashMap and the list. The new key '${k}' is then inserted at the MRU head.`,
          role: "mechanism",
          operations: snap,
          visual_actions: snap,
          codeContext: {
            language: "typescript",
            code: `// PUT(${k}, ${v}) - Evict LRU tail and insert\nconst tail = this.dll.removeTail(); // Evicts '${evictedKey}'\nthis.map.delete(tail.key);\nconst node = new Node("${k}", ${v});\nthis.map.set("${k}", node);\nthis.dll.addToHead(node);`,
            highlightLines: [2, 3, 4, 5, 6],
          },
        });
      }
    } else if (op.op === "get") {
      if (map.has(k)) {
        // Cache hit: move to MRU
        const val = map.get(k);
        const oldIdx = dll.indexOf(k);
        if (oldIdx !== -1) {
          dll.splice(oldIdx, 1);
        }
        dll.unshift(k);

        const snap = emitLruSnapshot(k, undefined, true);
        steps.push({
          title: `GET(${k}): Cache Hit — Return ${val} and Move '${k}' to MRU`,
          explanation: `Key '${k}' is found in the HashMap with value ${val} (O(1) time). Accessing '${k}' marks it as Most Recently Used, promoting its node to the head of the Doubly Linked List.`,
          role: "mechanism",
          operations: snap,
          visual_actions: snap,
          codeContext: {
            language: "typescript",
            code: `// GET(${k}) - Cache Hit\nconst node = this.map.get("${k}");\nthis.dll.moveToHead(node);\nreturn node.val; // returns ${val}`,
            highlightLines: [2, 3, 4],
          },
        });
      } else {
        // Cache miss
        const snap = emitLruSnapshot();
        steps.push({
          title: `GET(${k}): Cache Miss — Key Not Present`,
          explanation: `Key '${k}' does not exist in the HashMap. A cache miss occurs (-1 / null returned), and the Doubly Linked List recency ordering remains unchanged.`,
          role: "diagnosis",
          operations: snap,
          visual_actions: snap,
          codeContext: {
            language: "typescript",
            code: `// GET(${k}) - Cache Miss\nif (!this.map.has("${k}")) {\n  return -1; // Cache miss\n}`,
            highlightLines: [2, 3],
          },
        });
      }
    }
  }

  return steps;
}

/**
 * General fallback for universal operation sequences.
 * Produces clean learner-facing titles without internal implementation IDs.
 */
export function synthesizeUniversalSteps(
  concept: string,
  operations: ParsedOperation[],
): RawProposalStep[] {
  return operations.map((op, idx) => {
    const opName = op.op.charAt(0).toUpperCase() + op.op.slice(1);
    const targetLabel =
      op.value !== undefined
        ? `value ${op.value}`
        : op.target !== undefined
        ? `target ${op.target}`
        : `step ${idx + 1}`;
    return {
      title: `${opName}: Process ${targetLabel}`,
      explanation: `State transformation executing ${op.op} on ${targetLabel} in ${concept}, preserving domain rules and invariant consistency.`,
      role: "mechanism",
      operations: [
        {
          type: "create_entity",
          id: `entity-${op.value ?? idx}`,
          label: String(op.value ?? op.target ?? `Step ${idx + 1}`),
          value: op.value,
          state: "active",
        },
      ],
    };
  });
}
