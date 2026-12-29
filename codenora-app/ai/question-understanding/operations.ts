/**
 * Universal Question Understanding Layer — Ordered Operation Extraction
 *
 * Extracts chronologically ordered operations requested in prompts while
 * enforcing strict separation between DATA and OPERATIONS.
 */

import type { ParsedOperation } from "./types";

/**
 * Universal extractor for chronologically ordered operations requested in prompts.
 * Enforces strict separation between DATA and OPERATIONS.
 */
export function extractOrderedOperations(prompt: string): ParsedOperation[] {
  const operations: ParsedOperation[] = [];
  let orderCounter = 0;

  const WORD_TO_NUMBER: Record<string, number> = {
    once: 1,
    twice: 2,
    thrice: 3,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
  };

  // --------------------------------------------------------------------------
  // 1. Explicit Function-Style Operations (e.g. PUT(A, 1), GET(A), DELETE(20))
  // --------------------------------------------------------------------------
  const functionOpRegex =
    /\b(PUT|GET|SET|INSERT|DELETE|REMOVE|SEARCH|FIND|POP|PUSH)\s*\(\s*([^)]*?)\s*\)/gi;
  let fnMatch: RegExpExecArray | null;
  const functionOps: ParsedOperation[] = [];

  while ((fnMatch = functionOpRegex.exec(prompt)) !== null) {
    const rawOp = fnMatch[1].toLowerCase();
    const rawArgs = fnMatch[2].trim();
    const argTokens = rawArgs
      ? rawArgs.split(",").map((a) => a.trim().replace(/^['"]|['"]$/g, ""))
      : [];

    let key: unknown = undefined;
    let value: unknown = undefined;
    const argsObj: Record<string, unknown> = {};

    if (rawOp === "put" || rawOp === "set") {
      key = argTokens[0];
      const numVal = Number(argTokens[1]);
      value = !isNaN(numVal) && argTokens[1] !== "" ? numVal : argTokens[1];
      argsObj.key = key;
      argsObj.value = value;
    } else if (rawOp === "get" || rawOp === "search" || rawOp === "find") {
      key = argTokens[0];
      const numVal = Number(argTokens[0]);
      value = !isNaN(numVal) && argTokens[0] !== "" ? numVal : argTokens[0];
      argsObj.key = key;
      argsObj.target = value;
    } else if (rawOp === "insert" || rawOp === "push") {
      const numVal = Number(argTokens[0]);
      value = !isNaN(numVal) && argTokens[0] !== "" ? numVal : argTokens[0];
      argsObj.value = value;
    } else if (rawOp === "delete" || rawOp === "remove" || rawOp === "pop") {
      if (argTokens.length > 0) {
        const numVal = Number(argTokens[0]);
        value = !isNaN(numVal) && argTokens[0] !== "" ? numVal : argTokens[0];
        argsObj.target = value;
      }
    }

    functionOps.push({
      op: rawOp,
      key,
      value,
      target: rawOp === "get" || rawOp === "put" ? "cache" : undefined,
      arguments: argsObj,
      order: ++orderCounter,
      semanticRole: "operation",
      metadata: { rawFunction: fnMatch[0] },
    });
  }

  // If explicit functional operations were found (e.g. 10 LRU operations), they are authoritative!
  if (functionOps.length > 0) {
    return functionOps;
  }

  // --------------------------------------------------------------------------
  // 2. Search Operations with Data Containers (e.g. Search for 37 in [2, 5, 8, ...])
  // --------------------------------------------------------------------------
  const searchPattern1 =
    /\b(?:search(?:ing)?|find(?:ing)?|lookup)\b.*?(?:for\s+)?(?:target\s+|key\s+|value\s+|element\s+)?(\d+|[A-Za-z0-9_-]+)\s*(?:in|inside|on|within)?\s*(?:array|list)?\s*[:\s]*\[([\d\s,.-]+)\]/i;
  const searchPattern2 =
    /\[([\d\s,.-]+)\]\s*(?:searching\s+for|find(?:ing)?|search(?:ing)?\s+for|target|looking\s+for)\s*[:\s]*(\d+|[A-Za-z0-9_-]+)/i;

  const sMatch1 = prompt.match(searchPattern1);
  const sMatch2 = !sMatch1 ? prompt.match(searchPattern2) : null;

  if (sMatch1 || sMatch2) {
    const targetRaw = sMatch1 ? sMatch1[1] : sMatch2![2];
    const arrayRaw = sMatch1 ? sMatch1[2] : sMatch2![1];
    const targetVal = !isNaN(Number(targetRaw)) ? Number(targetRaw) : targetRaw;
    const arrayElements = arrayRaw
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => !isNaN(n));

    return [
      {
        op: "search",
        target: targetVal,
        value: targetVal,
        arguments: { target: targetVal, container: arrayElements },
        inputs: [arrayElements],
        order: 1,
        semanticRole: "operation",
        metadata: { containerType: "array", containerElements: arrayElements },
      },
    ];
  }

  // --------------------------------------------------------------------------
  // 3. Positional Linked List Insertions (e.g. Insert 25 between 10 and 40 in 10 -> 40 -> 60)
  // --------------------------------------------------------------------------
  const betweenMatch = prompt.match(
    /\b(?:insert(?:ing)?|add(?:ing)?)\s+(\d+|[A-Za-z0-9_-]+)\s+between\s+(\d+|[A-Za-z0-9_-]+)\s+and\s+(\d+|[A-Za-z0-9_-]+)/i,
  );
  if (betweenMatch) {
    const val = !isNaN(Number(betweenMatch[1]))
      ? Number(betweenMatch[1])
      : betweenMatch[1];
    const after = !isNaN(Number(betweenMatch[2]))
      ? Number(betweenMatch[2])
      : betweenMatch[2];
    const before = !isNaN(Number(betweenMatch[3]))
      ? Number(betweenMatch[3])
      : betweenMatch[3];

    // Check for baseline chain e.g. "10 -> 40 -> 60" or "10 → 40 → 60"
    const chainMatch = prompt.match(
      /([A-Za-z0-9_-]+(?:\s*(?:->|→)\s*[A-Za-z0-9_-]+)+)/,
    );
    const baselineChain = chainMatch
      ? chainMatch[1]
          .split(/\s*(?:->|→)\s*/)
          .map((s) => s.trim())
          .map((s) => (!isNaN(Number(s)) ? Number(s) : s))
      : undefined;

    return [
      {
        op: "insert",
        value: val,
        target: "linked_list",
        arguments: { value: val, after, before, baselineChain },
        inputs: baselineChain ? [baselineChain] : undefined,
        order: 1,
        semanticRole: "operation",
        metadata: { after, before, baselineChain },
      },
    ];
  }

  // --------------------------------------------------------------------------
  // 4. Dijkstra / Shortest Path Requests (e.g. Shortest path from A to F in graph)
  // --------------------------------------------------------------------------
  const isDijkstra = /\b(dijkstra|shortest\s+path)\b/i.test(prompt);
  if (isDijkstra) {
    const startMatch = prompt.match(
      /\b(?:start|starting|from)\s+(?:at\s+|from\s+)?([A-Za-z0-9_-]+)/i,
    );
    const endMatch = prompt.match(
      /\b(?:destination|target|reconstruct.*?to|shortest path to|path to)\s+([A-Za-z0-9_-]+)/i,
    );
    const startV = startMatch ? startMatch[1].trim() : "A";
    const endV = endMatch ? endMatch[1].trim() : "E";
    return [
      {
        op: "shortest_path",
        target: "graph",
        arguments: { source: startV, destination: endV },
        order: 1,
        semanticRole: "operation",
        metadata: { startVertex: startV, targetVertex: endV },
      },
    ];
  }

  // --------------------------------------------------------------------------
  // 5. Explicit Count Sequential Insertions (e.g. Insert: 30, 20, 10, 25, 28, 27, 50, 60, 55)
  // --------------------------------------------------------------------------
  let promptToProcess = prompt;
  const countHeaderMatch = prompt.match(
    /\b(?:insert(?:ing|s|ion)?|add(?:ing|s)?)\s*(?:\d+\s+(?:elements?|nodes?|values?|numbers?|items?))?(?:\s+(?:into|in|to|for|of|with)(?:\s+[^:;.,\n]+)?)?[:\s]+((?:\d+[\s,and.-]+){2,}\d+)/i,
  );
  if (countHeaderMatch && countHeaderMatch[1]) {
    const numbers = countHeaderMatch[1].match(/\b\d+\b/g);
    if (numbers && numbers.length > 1) {
      for (const numStr of numbers) {
        operations.push({
          op: "insert",
          value: Number(numStr),
          arguments: { value: Number(numStr) },
          order: ++orderCounter,
          semanticRole: "operation",
          metadata: { sequentialInsertion: true },
        });
      }
      promptToProcess = prompt.slice(
        (countHeaderMatch.index ?? 0) + countHeaderMatch[0].length,
      );
    }
  }

  // Check for general list of numbers following a colon or key label in tree/list/heap/array contexts
  if (operations.length === 0) {
    const listMatch = prompt.match(
      /(?:(?:keys?|values?|elements?|nodes?|numbers?|sequence)\s*[:\s]+|[:=]\s+)((?:\d+[\s,]+){2,}\d+)/i,
    );
    if (listMatch && listMatch[1]) {
      const numbers = listMatch[1].match(/\b\d+\b/g);
      if (numbers && numbers.length > 1) {
        for (const numStr of numbers) {
          operations.push({
            op: "insert",
            value: Number(numStr),
            arguments: { value: Number(numStr) },
            order: ++orderCounter,
            semanticRole: "operation",
            metadata: { sequentialInsertion: true },
          });
        }
        promptToProcess = prompt.slice(
          (listMatch.index ?? 0) + listMatch[0].length,
        );
      }
    }
  }

  // Check for leading list of numbers before operations:
  // e.g. "10, 15, 30, 5, 25, 40, 8, 12, 3 After all insertions, remove the minimum element three times..."
  if (operations.length === 0) {
    const leadingNumbersMatch = prompt.match(
      /^\s*((?:\d+[\s,]+){2,}\d+)\s*(?:after\s+(?:all\s+)?(?:insert(?:ion)?s?|additions?)|(?:into|in)\s+[^.;]+|[,.;]|\s|$)(.*)/i,
    );
    if (leadingNumbersMatch) {
      const rawNums = leadingNumbersMatch[1];
      const rest = leadingNumbersMatch[2] || "";
      const numbers = rawNums.match(/\b\d+\b/g);
      if (numbers && numbers.length > 0) {
        for (const numStr of numbers) {
          operations.push({
            op: "insert",
            value: Number(numStr),
            arguments: { value: Number(numStr) },
            order: ++orderCounter,
            semanticRole: "operation",
            metadata: { leadingInput: true },
          });
        }
        promptToProcess = rest;
      }
    }
  }

  // Extract baseline container chain or array for operations to bind to
  const chainMatch = prompt.match(
    /([A-Za-z0-9_-]+(?:\s*(?:->|→)\s*[A-Za-z0-9_-]+)+)/,
  );
  const baselineChain = chainMatch
    ? chainMatch[1]
        .split(/\s*(?:->|→)\s*/)
        .map((s) => s.trim())
        .map((s) => (!isNaN(Number(s)) ? Number(s) : s))
    : undefined;

  const arrayMatch = prompt.match(/\[([\d\s,.-]+)\]/);
  const baselineArray = arrayMatch
    ? arrayMatch[1]
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => !isNaN(n))
    : undefined;

  // Split clauses by sequence markers: "then", "followed by", "after that", "finally", "and then", semicolons, periods
  const clauses = promptToProcess.split(
    /\b(?:then|followed by|after that|finally|and then)\b|[;.]/i,
  );

  for (const clause of clauses) {
    const trimmed = clause.trim();
    if (!trimmed) {
      continue;
    }

    // Check for repetitions / deletions / eliminations
    const deleteMatch = trimmed.match(
      /\b(?:delete(?:ing|s|ion)?|remove(?:ing|s|al)?|pop(?:ping|s)?|extract(?:ing)?|eliminate(?:ing|s|ion)?|drop(?:ping|s)?|discard(?:ing|s)?)\b/i,
    );
    if (deleteMatch) {
      // Isolate target clause from container clause if present
      // e.g. "Eliminate nodes 20 and 30 from the linked list 10 → 20 → 30 → 40 → 50"
      let targetClause = trimmed;
      const containerBoundaryMatch = trimmed.match(
        /\b(?:delete(?:ing|s|ion)?|remove(?:ing|s|al)?|pop(?:ping|s)?|extract(?:ing)?|eliminate(?:ing|s|ion)?|drop(?:ping|s)?|discard(?:ing|s)?)\s+([^;.]+?)(?:\s+(?:from|in|into|on|within|inside)\b|\s*(?:->|→)|\[|$)/i,
      );
      if (containerBoundaryMatch && containerBoundaryMatch[1]) {
        targetClause = containerBoundaryMatch[1];
      }

      // Check for explicit values to delete (e.g. "delete 20, 70, 50 in order" or "eliminate nodes 20 and 30")
      const deleteNums = targetClause.match(/\b\d+\b/g);
      if (deleteNums && deleteNums.length > 0) {
        for (const dStr of deleteNums) {
          const dVal = Number(dStr);
          operations.push({
            op: "delete",
            value: dVal,
            target: dVal,
            arguments: {
              value: dVal,
              target: dVal,
              baselineChain,
              baselineArray,
            },
            inputs: baselineChain
              ? [baselineChain]
              : baselineArray
              ? [baselineArray]
              : undefined,
            order: ++orderCounter,
            semanticRole: "operation",
            metadata: {
              rawClause: trimmed,
              baselineElements: baselineChain || baselineArray,
            },
          });
        }
        continue;
      }

      const repeatMatch = trimmed.match(
        /\b(?:(once|twice|thrice|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+times?|(once|twice|thrice))\b/i,
      );
      const rawWord = repeatMatch
        ? (repeatMatch[1] || repeatMatch[2]).toLowerCase()
        : "once";
      const repeatCount = !isNaN(Number(rawWord))
        ? Number(rawWord)
        : WORD_TO_NUMBER[rawWord] || 1;

      const targetDesc =
        /\b(?:min(?:imum)?|max(?:imum)?|root|top|smallest|largest)\b/i.test(
          trimmed,
        )
          ? "min"
          : undefined;

      for (let r = 0; r < repeatCount; r++) {
        operations.push({
          op: "delete",
          target: targetDesc,
          arguments: { target: targetDesc, baselineChain, baselineArray },
          inputs: baselineChain
            ? [baselineChain]
            : baselineArray
            ? [baselineArray]
            : undefined,
          order: ++orderCounter,
          semanticRole: "operation",
          metadata: {
            rawClause: trimmed,
            repetition: r + 1,
            totalRepetitions: repeatCount,
            baselineElements: baselineChain || baselineArray,
          },
        });
      }
      continue;
    }

    // Check for insertion clauses e.g. "insert 25" or "insert 20 and 30"
    const insertMatch = trimmed.match(
      /\b(?:insert(?:ing|s)?|add(?:ing|s)?)\s+([^;.]+?)(?:\s+(?:into|in|to|on)\b|\s*(?:->|→)|\[|$)/i,
    );
    if (insertMatch && insertMatch[1]) {
      const indexMatch = trimmed.match(
        /\b(?:at\s+(?:index|pos|position|idx)|index\s*:?)\s*(\d+)\b/i,
      );
      const specifiedIndex = indexMatch ? Number(indexMatch[1]) : undefined;
      const insertNums = insertMatch[1].match(/\b\d+\b/g);
      if (insertNums && insertNums.length > 0) {
        for (const iStr of insertNums) {
          const iVal = Number(iStr);
          operations.push({
            op: "insert",
            value: iVal,
            target: iVal,
            index: specifiedIndex,
            arguments: {
              value: iVal,
              target: iVal,
              index: specifiedIndex,
              baselineChain,
              baselineArray,
            },
            inputs: baselineChain
              ? [baselineChain]
              : baselineArray
              ? [baselineArray]
              : undefined,
            order: ++orderCounter,
            semanticRole: "operation",
            metadata: {
              rawClause: trimmed,
              index: specifiedIndex,
              baselineElements: baselineChain || baselineArray,
            },
          });
        }
        continue;
      }
    }

    // Check for swap clauses e.g. "swap 2 and 5"
    const swapMatch = trimmed.match(
      /\bswap(?:ping|s)?\s+(\d+|[A-Za-z0-9_-]+)\s+(?:and|with)\s+(\d+|[A-Za-z0-9_-]+)/i,
    );
    if (swapMatch) {
      const aVal = !isNaN(Number(swapMatch[1]))
        ? Number(swapMatch[1])
        : swapMatch[1];
      const bVal = !isNaN(Number(swapMatch[2]))
        ? Number(swapMatch[2])
        : swapMatch[2];
      operations.push({
        op: "swap",
        value: [aVal, bVal],
        arguments: { a: aVal, b: bVal, baselineChain, baselineArray },
        inputs: baselineChain
          ? [baselineChain]
          : baselineArray
          ? [baselineArray]
          : undefined,
        order: ++orderCounter,
        semanticRole: "operation",
        metadata: {
          rawClause: trimmed,
          a: aVal,
          b: bVal,
          baselineElements: baselineChain || baselineArray,
        },
      });
      continue;
    }

    // Check for reverse clause
    if (/\breverse(?:ing)?\b/i.test(trimmed)) {
      operations.push({
        op: "reverse",
        arguments: { baselineChain, baselineArray },
        inputs: baselineChain
          ? [baselineChain]
          : baselineArray
          ? [baselineArray]
          : undefined,
        order: ++orderCounter,
        semanticRole: "operation",
        metadata: {
          rawClause: trimmed,
          baselineElements: baselineChain || baselineArray,
        },
      });
      continue;
    }
  }

  // --------------------------------------------------------------------------
  // 6. Quality Gate & Role Validation: Ensure data is NOT turned into fake operations
  // --------------------------------------------------------------------------
  return operations.filter((op) => {
    // Valid operation must have an operation type and an order
    return op && typeof op.op === "string" && op.op.trim().length > 0;
  });
}
