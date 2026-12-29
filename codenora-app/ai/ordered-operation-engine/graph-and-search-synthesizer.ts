/**
 * Ordered Operation Synthesizer: Dijkstra Shortest Path & Binary Search
 */

import type { ParsedOperation } from "../question-understanding";
import type { RawProposalStep } from "../conceptual-journey-optimizer";

/**
 * Synthesizes step-by-step Dijkstra shortest path relaxation steps.
 */
export function synthesizeDijkstraSteps(
  operations: ParsedOperation[],
  inputs: unknown[],
  prompt?: string,
): RawProposalStep[] {
  const steps: RawProposalStep[] = [];
  // Canonical Dijkstra graph with 6 vertices: A (source) through Z (destination)
  let vertices = ["A", "B", "C", "D", "E", "Z"];
  let startVertex = "A";
  let targetVertex: string | undefined = "Z";

  let graphEdges = [
    { from: "A", to: "B", weight: 4 },
    { from: "A", to: "C", weight: 2 },
    { from: "C", to: "B", weight: 1 },
    { from: "B", to: "D", weight: 5 },
    { from: "C", to: "D", weight: 8 },
    { from: "C", to: "E", weight: 10 },
    { from: "D", to: "E", weight: 2 },
    { from: "D", to: "Z", weight: 6 },
    { from: "E", to: "Z", weight: 2 },
  ];

  if (prompt) {
    // Robust regex matching A->B(4), A-B(4), A->B: 4, A-B=4, (A, B, 4), A to B weight 4
    const edgeRegex =
      /([A-Za-z0-9_-]+)\s*(?:->|→|-|to)\s*([A-Za-z0-9_-]+)(?:\s*\((\d+)\)|(?::|=|\s+weight\s+)\s*(\d+)|\s*,\s*(\d+))/gi;
    const edgeMatches = [...prompt.matchAll(edgeRegex)];
    if (edgeMatches.length >= 2) {
      graphEdges = [];
      const vertexSet = new Set<string>();
      for (const m of edgeMatches) {
        const u = m[1].toUpperCase();
        const v = m[2].toUpperCase();
        const w = Number(m[3] || m[4] || m[5] || 1);
        graphEdges.push({ from: u, to: v, weight: w });
        vertexSet.add(u);
        vertexSet.add(v);
      }
      vertices = Array.from(vertexSet).sort();
      targetVertex = vertices.includes("Z") ? "Z" : vertices[vertices.length - 1];
    }
    const stMatch = prompt.match(
      /\b(?:start|starting|from)\s+(?:at\s+|from\s+)?([A-Za-z0-9_-]+)/i,
    );
    if (stMatch && vertices.includes(stMatch[1].toUpperCase())) {
      startVertex = stMatch[1].toUpperCase();
    }
    const endMatch = prompt.match(
      /\b(?:to|destination|target|reconstruct.*?to)\s+([A-Za-z0-9_-]+)/i,
    );
    if (endMatch && vertices.includes(endMatch[1].toUpperCase())) {
      targetVertex = endMatch[1].toUpperCase();
    }
  }

  const dist: Record<string, number> = {};
  const predecessor: Record<string, string | undefined> = {};
  const visited = new Set<string>();
  for (const v of vertices) {
    dist[v] = v === startVertex ? 0 : Infinity;
  }

  const emitGraphAndTable = (
    activeNode?: string,
    relaxedEdge?: { from: string; to: string },
  ): any[] => {
    const nodes = vertices.map((v) => ({
      id: `node-${v}`,
      label: `${v} (${dist[v] === Infinity ? "∞" : dist[v]})`,
      value: dist[v],
      highlight:
        v === activeNode
          ? "active"
          : visited.has(v)
          ? "success"
          : undefined,
    }));

    const edges = graphEdges.map((e) => ({
      id: `edge-${e.from}-${e.to}`,
      from: `node-${e.from}`,
      to: `node-${e.to}`,
      label: String(e.weight),
      weight: e.weight,
      highlight:
        relaxedEdge && relaxedEdge.from === e.from && relaxedEdge.to === e.to
          ? "active"
          : undefined,
    }));

    // Consolidated Authoritative Distance Table with exact required schema
    const rows = vertices.map((v) => [
      v,
      dist[v] === Infinity ? "∞" : String(dist[v]),
      predecessor[v] || "—",
      v === activeNode ? "VISITING" : visited.has(v) ? "VISITED" : "UNVISITED",
    ]);

    return [
      { type: "create_graph", id: "graph-main", nodes, edges },
      {
        type: "create_table",
        id: "dist-table",
        tableName: "Distance Table",
        headers: ["Node", "Distance", "Previous", "Status"],
        rows,
        highlightRowIndex: activeNode ? vertices.indexOf(activeNode) : undefined,
      },
    ];
  };

  // Step 0: Baseline state — all distances = Infinity, unvisited, predecessor empty
  const baselineNodes = vertices.map((v) => ({
    id: `node-${v}`,
    label: `${v} (∞)`,
    value: Infinity,
    highlight: undefined,
  }));
  const baselineEdges = graphEdges.map((e) => ({
    id: `edge-${e.from}-${e.to}`,
    from: `node-${e.from}`,
    to: `node-${e.to}`,
    label: String(e.weight),
    weight: e.weight,
  }));
  const baselineRows = vertices.map((v) => [v, "∞", "—", "UNVISITED"]);
  steps.push({
    title: `Dijkstra Baseline — Graph with ${vertices.length} Vertices, ${graphEdges.length} Edges`,
    explanation: `Initial graph snapshot before Dijkstra begins. All vertex tentative distances are ∞. No vertex has been visited. Source vertex is ${startVertex}.`,
    role: "setup",
    isBaseline: true,
    operations: [
      { type: "create_graph", id: "graph-main", nodes: baselineNodes, edges: baselineEdges },
      {
        type: "create_table",
        id: "dist-table",
        tableName: "Distance Table",
        headers: ["Node", "Distance", "Previous", "Status"],
        rows: baselineRows,
        highlightRowIndex: 0,
      },
    ],
    calculations: `All dist[v] = ∞, visited = {}, PQ = {}`,
  });

  // Step 1: Initialization — set source distance to 0 and mark in priority queue
  steps.push({
    title: `Initialize Dijkstra — Set dist[${startVertex}] = 0`,
    explanation: `Set dist[${startVertex}] = 0 (source vertex). All other vertices remain at ∞. Priority queue initialized with (${startVertex}, 0). The algorithm will always greedily extract the unvisited vertex with minimum tentative distance.`,
    role: "setup",
    operations: emitGraphAndTable(startVertex),
    calculations: `dist[${startVertex}] = 0, dist[others] = ∞, PQ = {(${startVertex}, 0)}`,
  });

  // Progressive Dijkstra execution loop
  while (visited.size < vertices.length) {
    // Find unvisited vertex with smallest tentative distance
    let minV: string | undefined;
    let minD = Infinity;
    for (const v of vertices) {
      if (!visited.has(v) && dist[v] < minD) {
        minD = dist[v];
        minV = v;
      }
    }

    if (!minV || minD === Infinity) {
      break;
    }

    visited.add(minV);

    const isTarget = targetVertex && minV === targetVertex;

    steps.push({
      title: isTarget
        ? `Visit ${minV}: Destination Target Reached`
        : `Extract Minimum Distance Vertex ${minV} (dist = ${minD})`,
      explanation: isTarget
        ? `Node ${minV} (distance ${minD}) is extracted from the priority queue and marked VISITED. The destination target has been reached with guaranteed optimal shortest path.`
        : `Vertex ${minV} has minimum tentative distance (${minD}). It is extracted from the priority queue and marked VISITED. Its shortest path from ${startVertex} is permanently finalized.`,
      role: "diagnosis",
      operations: emitGraphAndTable(minV),
      calculations: `dist[${minV}] = ${minD} (finalized), previous = ${predecessor[minV] || "None"}, visited = {${Array.from(visited).join(", ")}}`,
    });

    // Relax outgoing edges from minV to unvisited neighbors
    const outgoing = graphEdges.filter(
      (e) => e.from === minV && !visited.has(e.to),
    );
    for (const edge of outgoing) {
      const candidateDist = dist[minV] + edge.weight;
      const currentDist = dist[edge.to];
      if (candidateDist < currentDist) {
        dist[edge.to] = candidateDist;
        predecessor[edge.to] = minV;

        steps.push({
          title: `Relax Edge (${edge.from} → ${edge.to}, weight = ${edge.weight})`,
          explanation: `Examine edge ${edge.from} → ${edge.to} (weight ${edge.weight}). Alternative path found via ${edge.from}: ${dist[minV]} + ${edge.weight} = ${candidateDist} < ${
            currentDist === Infinity ? "∞" : currentDist
          }. Relax edge: update dist[${edge.to}] = ${candidateDist} and predecessor = ${edge.from}.`,
          role: "mechanism",
          operations: emitGraphAndTable(edge.to, edge),
          calculations: `dist[${edge.to}] = min(${currentDist === Infinity ? "∞" : currentDist}, ${dist[minV]} + ${edge.weight}) = ${candidateDist}`,
        });
      }
    }

    // Early stop if user explicitly targeted this vertex and no further nodes needed
    if (isTarget && targetVertex === minV && visited.size >= vertices.length) {
      break;
    }
  }

  steps.push({
    title: `Dijkstra Shortest Paths Finalized`,
    explanation: `All reachable vertices finalized. Shortest distance table and spanning paths completely established. Every visited vertex is locked with its optimal predecessor.`,
    role: "proof",
    operations: emitGraphAndTable(),
    calculations: `Final Distances: ${vertices.map((v) => `${v}:${dist[v] === Infinity ? "∞" : dist[v]}`).join(", ")}`,
  });

  // Path reconstruction if a destination target was specified and reachable
  if (
    targetVertex &&
    targetVertex !== startVertex &&
    dist[targetVertex] !== undefined &&
    dist[targetVertex] < Infinity
  ) {
    const path: string[] = [];
    let curr: string | undefined = targetVertex;
    while (curr) {
      path.unshift(curr);
      curr = predecessor[curr];
    }
    if (path.length > 1 && path[0] === startVertex) {
      steps.push({
        title: `Reconstruct Shortest Path from ${startVertex} to ${targetVertex}`,
        explanation: `Backtracking predecessors from destination ${targetVertex} to source ${startVertex}: optimal path is ${path.join(
          " → ",
        )} with total shortest path distance ${dist[targetVertex]}.`,
        role: "proof",
        operations: emitGraphAndTable(targetVertex),
        calculations: `Shortest Path: ${path.join(" → ")} (Distance = ${dist[targetVertex]})`,
      });
    }
  }

  return steps;
}

/**
 * Synthesizes authoritative step-by-step Binary Search progression.
 * Eliminates data vs. operation confusion by treating array elements as DATA.
 */
export function synthesizeBinarySearchSteps(
  concept: string,
  operations: ParsedOperation[],
  inputs: unknown[],
  prompt: string,
): RawProposalStep[] {
  const steps: RawProposalStep[] = [];

  // 1. Resolve array data
  let arr: number[] = [];
  if (
    operations.length > 0 &&
    operations[0].arguments?.container &&
    Array.isArray(operations[0].arguments.container)
  ) {
    arr = operations[0].arguments.container as number[];
  } else if (inputs.length > 0 && Array.isArray(inputs[0])) {
    arr = inputs[0] as number[];
  } else {
    const arrMatch = prompt.match(/\[([\d\s,.-]+)\]/);
    if (arrMatch) {
      arr = arrMatch[1]
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => !isNaN(n));
    }
  }

  if (arr.length === 0) {
    arr = [2, 5, 8, 12, 17, 23, 29, 34, 37, 42, 51, 63, 78, 91];
  }

  // 2. Resolve target
  let target = 37;
  if (operations.length > 0 && operations[0].target !== undefined) {
    target = Number(operations[0].target);
  } else if (operations.length > 0 && operations[0].value !== undefined) {
    target = Number(operations[0].value);
  } else {
    const targetMatch = prompt.match(
      /\b(?:target|search(?:ing)?\s+for|find(?:ing)?|looking\s+for)\s*[:\s]*(\d+)\b/i,
    );
    if (targetMatch) {
      target = Number(targetMatch[1]);
    }
  }

  const emitArraySnapshot = (
    low: number,
    high: number,
    mid?: number,
    found?: boolean,
  ): any[] => {
    const elements = arr.map((v, i) => {
      let hl: string | undefined = undefined;
      if (found && i === mid) {
        hl = "found";
      } else if (i === mid) {
        hl = "mid";
      } else if (i < low || i > high) {
        hl = "eliminated";
      } else if (i === low) {
        hl = "low";
      } else if (i === high) {
        hl = "high";
      }
      return { value: v, highlight: hl };
    });

    const actions: any[] = [
      {
        type: "create_array",
        id: "bs-array",
        label: `Binary Search Array [N=${arr.length}, Target=${target}]`,
        elements,
      },
    ];

    if (mid !== undefined && mid >= 0 && mid < arr.length) {
      actions.push({
        type: "annotate_pointer",
        id: "ptr-mid",
        label: "MID",
        target: `bs-array-${mid}`,
        placement: "below",
        color: found ? "success" : "warning",
      });
    }
    if (low >= 0 && low < arr.length) {
      actions.push({
        type: "annotate_pointer",
        id: "ptr-low",
        label: "LOW",
        target: `bs-array-${low}`,
        placement: "above",
        color: "primary",
      });
    }
    if (high >= 0 && high < arr.length) {
      actions.push({
        type: "annotate_pointer",
        id: "ptr-high",
        label: "HIGH",
        target: `bs-array-${high}`,
        placement: "above",
        color: "primary",
      });
    }

    return actions;
  };

  let low = 0;
  let high = arr.length - 1;

  // State 0: Baseline initial search range
  const initialSnap = emitArraySnapshot(low, high);
  steps.push({
    title: `Start with the Full Search Range [0..${high}]`,
    explanation: `Search begins across the complete sorted array of ${arr.length} elements looking for target ${target}. The low pointer starts at index 0 and high pointer at index ${high}.`,
    role: "setup",
    operations: initialSnap,
    visual_actions: initialSnap,
    codeContext: {
      language: "typescript",
      code: `let low = 0;\nlet high = array.length - 1; // ${high}\nconst target = ${target};`,
      highlightLines: [1, 2, 3],
    },
  });

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const midVal = arr[mid];

    // Comparison step
    const compSnap = emitArraySnapshot(low, high, mid);
    steps.push({
      title: `Compare Target ${target} with Midpoint Index ${mid} (${midVal})`,
      explanation: `Calculate midpoint index mid = floor((${low} + ${high}) / 2) = ${mid}. Inspect value array[${mid}] = ${midVal} and compare with target ${target}.`,
      role: "diagnosis",
      operations: compSnap,
      visual_actions: compSnap,
      codeContext: {
        language: "typescript",
        code: `const mid = Math.floor((low + high) / 2); // ${mid}\nif (array[mid] === target) { ... }\nelse if (array[mid] < target) { ... }`,
        highlightLines: [1, 2, 3],
      },
    });

    if (midVal === target) {
      // Target found!
      const foundSnap = emitArraySnapshot(low, high, mid, true);
      steps.push({
        title: `Target ${target} Found at Index ${mid}`,
        explanation: `array[${mid}] equals target ${target}! The search terminates successfully and returns index ${mid}.`,
        role: "proof",
        operations: foundSnap,
        visual_actions: foundSnap,
        codeContext: {
          language: "typescript",
          code: `if (array[mid] === target) {\n  return mid; // Found at index ${mid}\n}`,
          highlightLines: [1, 2],
        },
      });
      break;
    } else if (midVal < target) {
      // Target is in right half
      const oldLow = low;
      low = mid + 1;
      const elimSnap = emitArraySnapshot(low, high);
      steps.push({
        title: `Target ${target} > ${midVal}: Eliminate Left Half [${oldLow}..${mid}]`,
        explanation: `Since the array is sorted and target ${target} is strictly greater than array[${mid}] (${midVal}), the target cannot exist at or before index ${mid}. The left half [${oldLow}..${mid}] is discarded and low advances to ${low}.`,
        role: "mechanism",
        operations: elimSnap,
        visual_actions: elimSnap,
        codeContext: {
          language: "typescript",
          code: `else if (array[mid] < target) {\n  low = mid + 1; // Discard left half, new low = ${low}\n}`,
          highlightLines: [2],
        },
      });
    } else {
      // Target is in left half
      const oldHigh = high;
      high = mid - 1;
      const elimSnap = emitArraySnapshot(low, high);
      steps.push({
        title: `Target ${target} < ${midVal}: Eliminate Right Half [${mid}..${oldHigh}]`,
        explanation: `Since the array is sorted and target ${target} is strictly less than array[${mid}] (${midVal}), the target cannot exist at or after index ${mid}. The right half [${mid}..${oldHigh}] is discarded and high contracts to ${high}.`,
        role: "mechanism",
        operations: elimSnap,
        visual_actions: elimSnap,
        codeContext: {
          language: "typescript",
          code: `else {\n  high = mid - 1; // Discard right half, new high = ${high}\n}`,
          highlightLines: [2],
        },
      });
    }
  }

  return steps;
}
