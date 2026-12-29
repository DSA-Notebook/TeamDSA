/**
 * SMART ZERO Deterministic Engine — Graph Simulators (Dijkstra & BFS)
 */

import type { TeachingResponse } from "../../teaching-contract";

// ==========================================================================
// 7. Dijkstra's Shortest Path Simulator (Graph + Distance Table + Priority Queue)
// ==========================================================================
export function simulateDijkstra(prompt: string): TeachingResponse {
  interface EdgeDef {
    from: string;
    to: string;
    weight: number;
  }

  // Attempt to parse explicit weighted edges like "A-B:4", "A->B(4)" (ignore English stop-words)
  const STOP_TOKENS = new Set(["TO", "BY", "IN", "ON", "OF", "AT", "BY", "STEP"]);
  const parsedEdges: EdgeDef[] = [];
  const edgeRegex =
    /\b([A-Z0-9]{1,3})\s*(?:->|--|-)\s*([A-Z0-9]{1,3})\s*(?::|=|\()\s*(\d+)\)?/g;
  let m: RegExpExecArray | null;
  while ((m = edgeRegex.exec(prompt)) !== null) {
    const from = m[1].toUpperCase();
    const to = m[2].toUpperCase();
    const weight = parseInt(m[3], 10);
    if (
      from !== to &&
      !STOP_TOKENS.has(from) &&
      !STOP_TOKENS.has(to) &&
      !Number.isNaN(weight) &&
      weight >= 0
    ) {
      parsedEdges.push({ from, to, weight });
    }
  }

  const edges: EdgeDef[] =
    parsedEdges.length >= 2
      ? parsedEdges
      : [
          { from: "A", to: "B", weight: 4 },
          { from: "A", to: "C", weight: 2 },
          { from: "B", to: "C", weight: 1 },
          { from: "B", to: "D", weight: 5 },
          { from: "C", to: "D", weight: 8 },
          { from: "C", to: "E", weight: 10 },
          { from: "D", to: "E", weight: 2 },
          { from: "D", to: "Z", weight: 6 },
          { from: "E", to: "Z", weight: 3 },
        ];

  const vertexSet = new Set<string>();
  for (const e of edges) {
    vertexSet.add(e.from);
    vertexSet.add(e.to);
  }
  const vertices = Array.from(vertexSet);

  const startMatch = prompt.match(
    /\b(?:from|start(?:ing)?(?:\s+at)?|source)\s+([A-Z0-9]{1,3})\b/i,
  );
  const startNode =
    startMatch && vertexSet.has(startMatch[1].toUpperCase())
      ? startMatch[1].toUpperCase()
      : vertices[0];

  const adj = new Map<string, Array<{ to: string; weight: number }>>();
  for (const v of vertices) adj.set(v, []);
  for (const e of edges) {
    adj.get(e.from)!.push({ to: e.to, weight: e.weight });
    adj.get(e.to)!.push({ to: e.from, weight: e.weight });
  }

  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  const visited = new Set<string>();
  for (const v of vertices) {
    dist.set(v, v === startNode ? 0 : Infinity);
    prev.set(v, null);
  }

  const fmtDist = (d: number) => (d === Infinity ? "∞" : String(d));

  const buildScene = (
    activeNode?: string,
    relaxedTarget?: string,
    activeEdge?: { from: string; to: string },
    finalMode = false,
  ) => {
    const treeEdgeSet = new Set<string>();
    if (finalMode) {
      for (const v of vertices) {
        const p = prev.get(v);
        if (p) {
          treeEdgeSet.add(`${p}->${v}`);
          treeEdgeSet.add(`${v}->${p}`);
        }
      }
    }

    const graphAction = {
      type: "create_graph" as const,
      id: "dijkstra-graph",
      label: `Dijkstra Shortest Path (Source: ${startNode})`,
      directed: false,
      nodes: vertices.map((v) => {
        let highlight: "target" | "mid" | "found" | undefined;
        if (finalMode) {
          highlight = dist.get(v)! < Infinity ? "found" : undefined;
        } else if (v === activeNode) {
          highlight = "mid";
        } else if (v === relaxedTarget) {
          highlight = "target";
        } else if (visited.has(v)) {
          highlight = "found";
        }
        return {
          id: v,
          label: v,
          value: fmtDist(dist.get(v)!),
          highlight,
        };
      }),
      edges: edges.map((e) => {
        const isRelaxedEdge =
          activeEdge &&
          ((e.from === activeEdge.from && e.to === activeEdge.to) ||
            (e.from === activeEdge.to && e.to === activeEdge.from));
        const isTreeEdge = treeEdgeSet.has(`${e.from}->${e.to}`);
        return {
          from: e.from,
          to: e.to,
          weight: e.weight,
          directed: false,
          highlight: isTreeEdge
            ? ("found" as const)
            : isRelaxedEdge
            ? ("target" as const)
            : undefined,
        };
      }),
    };

    const pqItems = vertices
      .filter((v) => !visited.has(v) && dist.get(v)! < Infinity)
      .sort((a, b) => dist.get(a)! - dist.get(b)!)
      .map((v, idx) => ({
        value: `${v}:${dist.get(v)}`,
        highlight:
          idx === 0 && !finalMode ? ("mid" as const) : undefined,
      }));

    const pqAction = {
      type: "create_queue" as const,
      id: "dijkstra-pq",
      label: "Priority Queue (Min-Heap)",
      elements:
        pqItems.length > 0
          ? pqItems
          : [{ value: finalMode ? "Empty (Done)" : "Empty" }],
    };

    const tableRows = vertices.map((v) => [
      v,
      fmtDist(dist.get(v)!),
      prev.get(v) ?? "-",
      visited.has(v) ? "Yes" : "No",
    ]);

    const tableHighlights: Array<{
      row: number;
      col: number;
      color: "target" | "mid" | "found";
    }> = [];
    vertices.forEach((v, idx) => {
      if (v === activeNode) {
        tableHighlights.push({ row: idx, col: 0, color: "mid" });
      } else if (v === relaxedTarget) {
        tableHighlights.push({ row: idx, col: 1, color: "target" });
      } else if (visited.has(v)) {
        tableHighlights.push({ row: idx, col: 3, color: "found" });
      }
    });

    const tableAction = {
      type: "create_matrix" as const,
      id: "dijkstra-table",
      label: "Distance & Predecessor Table",
      colHeaders: ["Node", "Dist", "Prev", "Visited"],
      rows: tableRows,
      highlights: tableHighlights,
    };

    return [graphAction, tableAction, pqAction];
  };

  const initialScene = buildScene();
  const transformations: any[] = [];
  let stepNum = 1;

  while (visited.size < vertices.length) {
    let u: string | null = null;
    let minD = Infinity;
    for (const v of vertices) {
      if (!visited.has(v) && dist.get(v)! < minD) {
        minD = dist.get(v)!;
        u = v;
      }
    }
    if (u === null) break;

    const minCandidatesSummary = vertices
      .filter((v) => !visited.has(v))
      .map((v) => `${v}:${fmtDist(dist.get(v)!)}`)
      .join(", ");

    // Mark u visited BEFORE building step visuals so the PQ pop & Visited='Yes' reflect immediately
    visited.add(u);

    // Step: Select minimum unvisited vertex u
    transformations.push({
      id: `dijkstra-visit-${stepNum++}`,
      title: `Extract Min ${u} (dist=${minD})`,
      explanation: `Pop vertex ${u} with smallest tentative distance ${minD} from Priority Queue and mark it visited.`,
      calculations: `min(${minCandidatesSummary}) = ${u} (${minD})`,
      operations: buildScene(u),
    });

    // Relax all unvisited neighbors
    for (const edge of adj.get(u) || []) {
      const v = edge.to;
      if (visited.has(v)) continue;
      const alt = dist.get(u)! + edge.weight;
      const oldDist = dist.get(v)!;
      if (alt < oldDist) {
        dist.set(v, alt);
        prev.set(v, u);
        transformations.push({
          id: `dijkstra-relax-${stepNum++}`,
          title: `Relax Edge ${u} → ${v} (new dist=${alt})`,
          explanation: `Found shorter path to ${v} via ${u}: ${dist.get(u)!} + ${edge.weight} = ${alt} < ${fmtDist(oldDist)}. Update dist[${v}] = ${alt}, prev[${v}] = ${u}.`,
          calculations: `dist[${u}] + w(${u},${v}) = ${dist.get(u)!} + ${edge.weight} = ${alt} < ${fmtDist(oldDist)}`,
          operations: buildScene(u, v, { from: u, to: v }),
        });
      }
    }
  }

  const summaryPaths = vertices
    .map((v) => `${v}:${fmtDist(dist.get(v)!)}`)
    .join(", ");

  transformations.push({
    id: `dijkstra-complete-${stepNum}`,
    title: "Shortest Paths Complete",
    explanation: `All reachable vertices settled from ${startNode}. Final shortest distances: ${summaryPaths}. Time Complexity: O((V + E) log V), Space: O(V).`,
    calculations: summaryPaths,
    operations: buildScene(undefined, undefined, undefined, true),
  });

  return {
    topic: `Dijkstra's Shortest Path from ${startNode}`,
    message: `Computed shortest paths from ${startNode} across ${vertices.length} vertices: ${summaryPaths}.`,
    visual_actions: initialScene,
    visualLesson: {
      id: `dijkstra-deterministic-${Date.now()}`,
      title: `Dijkstra's Algorithm (Source: ${startNode})`,
      concept: "dijkstra",
      initialScene,
      transformations,
      capabilities: ["explain", "code", "analyze", "practice"],
    },
    explanation_steps: transformations.map((t) => t.title),
  };
}

// ==========================================================================
// 9. Breadth-First Search (BFS) Simulator (Graph + Queue + Traversal Table)
// ==========================================================================
export function simulateBfs(prompt: string): TeachingResponse {
  interface BfsEdge {
    from: string;
    to: string;
  }

  // Dynamically parse explicit graph edges like "A-B", "B->C", "0-1" (ignore hyphenated English prose like "step-by")
  const parsedEdges: BfsEdge[] = [];
  const edgeRegex = /\b([A-Z0-9]{1,2})\s*(?:->|--|-)\s*([A-Z0-9]{1,2})\b/g;
  let m: RegExpExecArray | null;
  while ((m = edgeRegex.exec(prompt)) !== null) {
    const u = m[1].toUpperCase();
    const v = m[2].toUpperCase();
    if (u !== v && !(Number.isNaN(Number(u)) && Number.isNaN(Number(v)) && u.length > 1 && v.length > 1)) {
      parsedEdges.push({ from: u, to: v });
    }
  }

  const edges: BfsEdge[] =
    parsedEdges.length >= 2
      ? parsedEdges
      : [
          { from: "A", to: "B" },
          { from: "A", to: "C" },
          { from: "B", to: "D" },
          { from: "B", to: "E" },
          { from: "C", to: "F" },
          { from: "E", to: "F" },
        ];

  const vertexSet = new Set<string>();
  for (const e of edges) {
    vertexSet.add(e.from);
    vertexSet.add(e.to);
  }
  const vertices = Array.from(vertexSet);

  const startMatch = prompt.match(
    /\b(?:from|start(?:ing)?(?:\s+at)?|root|source)\s+([A-Z0-9]{1,3})\b/i,
  );
  const startNode =
    startMatch && vertexSet.has(startMatch[1].toUpperCase())
      ? startMatch[1].toUpperCase()
      : vertices[0];

  const isDirected = /\bdirected\b/i.test(prompt) || /->/.test(prompt);
  const adj = new Map<string, string[]>();
  for (const v of vertices) adj.set(v, []);
  for (const e of edges) {
    if (!adj.get(e.from)!.includes(e.to)) adj.get(e.from)!.push(e.to);
    if (!isDirected && !adj.get(e.to)!.includes(e.from)) {
      adj.get(e.to)!.push(e.from);
    }
  }

  const discovered = new Set<string>([startNode]);
  const visited = new Set<string>();
  const parent = new Map<string, string | null>([[startNode, null]]);
  const level = new Map<string, number>([[startNode, 0]]);
  for (const v of vertices) {
    if (!parent.has(v)) parent.set(v, null);
  }
  const queue: string[] = [startNode];
  const order: string[] = [];

  const buildScene = (
    activeNode?: string,
    newlyDiscovered: string[] = [],
    finalMode = false,
  ) => {
    const graphAction = {
      type: "create_graph" as const,
      id: "bfs-graph",
      label: `Breadth-First Search (Start: ${startNode})`,
      directed: isDirected,
      nodes: vertices.map((v) => {
        let highlight: "target" | "mid" | "found" | undefined;
        if (finalMode) {
          highlight = visited.has(v) ? "found" : undefined;
        } else if (v === activeNode) {
          highlight = "mid";
        } else if (newlyDiscovered.includes(v)) {
          highlight = "target";
        } else if (visited.has(v)) {
          highlight = "found";
        }
        const lvlStr = level.has(v) ? `L${level.get(v)}` : "unvisited";
        return {
          id: v,
          label: v,
          value: lvlStr,
          highlight,
        };
      }),
      edges: edges.map((e) => {
        const isActiveTreeEdge =
          (activeNode === e.from && newlyDiscovered.includes(e.to)) ||
          (!isDirected &&
            activeNode === e.to &&
            newlyDiscovered.includes(e.from));
        const inTree =
          parent.get(e.to) === e.from ||
          (!isDirected && parent.get(e.from) === e.to);
        return {
          from: e.from,
          to: e.to,
          directed: isDirected,
          highlight: isActiveTreeEdge
            ? ("target" as const)
            : inTree
            ? ("found" as const)
            : undefined,
        };
      }),
    };

    const queueAction = {
      type: "create_queue" as const,
      id: "bfs-queue",
      label: "FIFO Traversal Queue",
      elements:
        queue.length > 0
          ? queue.map((v, idx) => ({
              value: v,
              highlight:
                idx === 0
                  ? ("mid" as const)
                  : newlyDiscovered.includes(v)
                  ? ("target" as const)
                  : undefined,
            }))
          : [{ value: finalMode ? "Empty (Done)" : "Empty", highlight: "eliminated" as const }],
    };

    const tableRows = vertices.map((v) => [
      v,
      visited.has(v) ? "Visited" : discovered.has(v) ? "Queued" : "Unvisited",
      level.has(v) ? String(level.get(v)) : "-",
      parent.get(v) ?? "-",
    ]);

    const tableHighlights: Array<{
      row: number;
      col: number;
      color: "target" | "mid" | "found";
    }> = [];
    vertices.forEach((v, idx) => {
      if (v === activeNode) {
        tableHighlights.push({ row: idx, col: 0, color: "mid" });
      } else if (newlyDiscovered.includes(v)) {
        tableHighlights.push({ row: idx, col: 1, color: "target" });
      } else if (visited.has(v)) {
        tableHighlights.push({ row: idx, col: 1, color: "found" });
      }
    });

    const tableAction = {
      type: "create_matrix" as const,
      id: "bfs-state-table",
      label: "BFS Traversal State",
      colHeaders: ["Node", "State", "Level", "Parent"],
      rows: tableRows,
      highlights: tableHighlights,
    };

    return [graphAction, queueAction, tableAction];
  };

  const initialScene = buildScene(undefined, [startNode]);
  const transformations: any[] = [];
  let stepNum = 1;

  while (queue.length > 0) {
    const u = queue.shift()!;
    visited.add(u);
    order.push(u);

    const newlyDiscovered: string[] = [];
    for (const v of adj.get(u) || []) {
      if (!discovered.has(v)) {
        discovered.add(v);
        parent.set(v, u);
        level.set(v, (level.get(u) ?? 0) + 1);
        queue.push(v);
        newlyDiscovered.push(v);
      }
    }

    transformations.push({
      id: `bfs-step-${stepNum++}`,
      title:
        newlyDiscovered.length > 0
          ? `Visit ${u} & Enqueue [${newlyDiscovered.join(", ")}]`
          : `Visit ${u} (No New Neighbors)`,
      explanation:
        newlyDiscovered.length > 0
          ? `Dequeue ${u} (level ${level.get(u)}), mark it visited, and enqueue unvisited neighbors [${newlyDiscovered.join(", ")}] at level ${(level.get(u) ?? 0) + 1}.`
          : `Dequeue ${u} (level ${level.get(u)}) and mark it visited. All neighbors are already discovered.`,
      calculations: `Visited Order: [${order.join(" → ")}] | Queue: [${queue.join(", ")}]`,
      operations: buildScene(u, newlyDiscovered),
    });
  }

  transformations.push({
    id: `bfs-complete-${stepNum}`,
    title: "BFS Traversal Complete",
    explanation: `Queue is empty. Complete Breadth-First traversal order from ${startNode}: [${order.join(" → ")}]. Time Complexity: O(V + E), Space: O(V).`,
    calculations: `Order: [${order.join(" → ")}]`,
    operations: buildScene(undefined, [], true),
  });

  return {
    topic: `Breadth-First Search from ${startNode}`,
    message: `BFS traversal order from ${startNode}: [${order.join(" → ")}].`,
    visual_actions: initialScene,
    visualLesson: {
      id: `bfs-deterministic-${Date.now()}`,
      title: `Breadth-First Search (Start: ${startNode})`,
      concept: "bfs",
      initialScene,
      transformations,
      capabilities: ["explain", "code", "analyze", "practice"],
    },
    explanation_steps: transformations.map((t) => t.title),
  };
}
