/**
 * Layered / cyclic graph layout with crossing minimization and dimension-aware relaxation.
 */

import type {
  CollisionBox,
  GraphEdgeInput,
  GraphLayoutResult,
  GraphNodeInput,
  LayoutBounds,
  LayoutPoint,
} from "./types";
import { GRAPH_LAYOUT } from "./constants";
import { resolveLayoutCollisions } from "./collision-and-geometry";

/**
 * Computes deterministic layouts for graphs.
 * Circles small numbers of nodes; uses grid for larger sets.
 *
 * @param nodes List of nodes in the graph
 * @param edges List of edges in the graph
 * @param origin Starting coordinate for the layout
 * @returns GraphLayoutResult containing positions and bounds
 */
export function computeGraphLayout(
  nodes: GraphNodeInput[],
  edges: GraphEdgeInput[],
  origin: LayoutPoint,
  focalNodeId?: string,
): GraphLayoutResult {
  const positions = new Map<string, LayoutPoint>();
  const n = nodes.length;

  if (n === 0) {
    return {
      positions,
      bounds: { x: origin.x, y: origin.y, width: 0, height: 0 },
    };
  }

  const nodeDiameter = GRAPH_LAYOUT.NODE_DIAMETER;

  if (n === 1) {
    positions.set(nodes[0].id, { x: origin.x, y: origin.y });
    return {
      positions,
      bounds: {
        x: origin.x,
        y: origin.y,
        width: nodeDiameter,
        height: nodeDiameter,
      },
    };
  }

  // 1. Build Adjacency & Degree structures with tolerant ID matching
  const inDegree = new Map<string, number>();
  const outDegree = new Map<string, number>();
  const adj = new Map<string, string[]>(); // directed
  const undirectedAdj = new Map<string, string[]>(); // undirected for level assignment

  const nodeById = new Map<string, string>();
  for (const node of nodes) {
    inDegree.set(node.id, 0);
    outDegree.set(node.id, 0);
    adj.set(node.id, []);
    undirectedAdj.set(node.id, []);

    nodeById.set(node.id, node.id);
    nodeById.set(node.id.toLowerCase(), node.id);
    const stripped = node.id.replace(/^node-/, "");
    nodeById.set(stripped, node.id);
    nodeById.set(stripped.toLowerCase(), node.id);
    if (node.label) {
      nodeById.set(node.label, node.id);
      nodeById.set(node.label.toLowerCase(), node.id);
    }
  }

  const resolveNodeId = (rawId: string | undefined): string | undefined => {
    if (!rawId) return undefined;
    return (
      nodeById.get(rawId) ||
      nodeById.get(rawId.toLowerCase()) ||
      nodeById.get(rawId.replace(/^node-/, "")) ||
      nodeById.get(rawId.replace(/^node-/, "").toLowerCase())
    );
  };

  for (const edge of edges) {
    const rawSrc = edge.from || (edge as any).source;
    const rawTgt = edge.to || (edge as any).target;
    const src = resolveNodeId(rawSrc);
    const tgt = resolveNodeId(rawTgt);
    if (src && tgt && inDegree.has(tgt) && outDegree.has(src)) {
      inDegree.set(tgt, (inDegree.get(tgt) || 0) + 1);
      outDegree.set(src, (outDegree.get(src) || 0) + 1);
      adj.get(src)!.push(tgt);
      undirectedAdj.get(src)!.push(tgt);
      undirectedAdj.get(tgt)!.push(src);
    }
  }

  // 2. Identify Root / Source Node(s)
  const resolvedFocal = resolveNodeId(focalNodeId);
  let startNodeId: string | undefined =
    resolvedFocal && inDegree.has(resolvedFocal) ? resolvedFocal : undefined;

  if (!startNodeId) {
    let minIn = Infinity;
    let maxOut = -1;
    for (const node of nodes) {
      const inDeg = inDegree.get(node.id) || 0;
      const outDeg = outDegree.get(node.id) || 0;
      if (inDeg < minIn || (inDeg === minIn && outDeg > maxOut)) {
        minIn = inDeg;
        maxOut = outDeg;
        startNodeId = node.id;
      }
    }
  }

  if (!startNodeId) {
    startNodeId = nodes[0].id;
  }

  // 3. Assign Topological Levels via BFS
  const levels = new Map<string, number>();
  const visited = new Set<string>();
  const queue: string[] = [];

  // Seed with root
  levels.set(startNodeId, 0);
  visited.add(startNodeId);
  queue.push(startNodeId);

  // Also include any other nodes with 0 in-degree at level 0 (e.g. multi-source DAG)
  for (const node of nodes) {
    if (node.id !== startNodeId && (inDegree.get(node.id) || 0) === 0) {
      levels.set(node.id, 0);
      visited.add(node.id);
      queue.push(node.id);
    }
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currLevel = levels.get(curr)!;
    const directedNeighbors = adj.get(curr) || [];
    for (const nxt of directedNeighbors) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        levels.set(nxt, currLevel + 1);
        queue.push(nxt);
      }
    }
  }

  // Expand through undirected neighbors of visited nodes before falling back to disconnected components,
  // preventing undirected or reverse-edge graphs from collapsing into 1-node vertical rows.
  let expandedUndirected = true;
  while (expandedUndirected) {
    expandedUndirected = false;
    for (const vId of Array.from(visited)) {
      const vLvl = levels.get(vId) ?? 0;
      for (const nxt of undirectedAdj.get(vId) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          levels.set(nxt, vLvl + 1);
          queue.push(nxt);
          expandedUndirected = true;
        }
      }
    }
    while (queue.length > 0) {
      const c = queue.shift()!;
      const cLvl = levels.get(c)!;
      for (const nxt of undirectedAdj.get(c) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          levels.set(nxt, cLvl + 1);
          queue.push(nxt);
        }
      }
    }
  }

  // Fallback for any disconnected components
  let currentMaxLevel = 0;
  for (const lvl of levels.values()) {
    currentMaxLevel = Math.max(currentMaxLevel, lvl);
  }
  for (const node of nodes) {
    if (!levels.has(node.id)) {
      currentMaxLevel += 1;
      levels.set(node.id, currentMaxLevel);
    }
  }

  // Group nodes by level
  const levelMap = new Map<number, string[]>();
  for (const [id, lvl] of levels.entries()) {
    const group = levelMap.get(lvl) || [];
    group.push(id);
    levelMap.set(lvl, group);
  }

  const sortedLevels = Array.from(levelMap.keys()).sort((a, b) => a - b);

  // 4. Crossing Minimization (Multi-Pass Barycenter Heuristic)
  for (let sweep = 0; sweep < 4; sweep++) {
    // Forward pass (level 1 to max)
    for (let idx = 1; idx < sortedLevels.length; idx++) {
      const prevLvl = sortedLevels[idx - 1];
      const currLvl = sortedLevels[idx];
      const prevNodes = levelMap.get(prevLvl)!;
      const currNodes = levelMap.get(currLvl)!;

      const prevPosMap = new Map<string, number>();
      prevNodes.forEach((id, pos) => prevPosMap.set(id, pos));

      const barycenters = new Map<string, number>();
      for (const u of currNodes) {
        const nbrs = (undirectedAdj.get(u) || []).filter((v) => prevPosMap.has(v));
        if (nbrs.length > 0) {
          const avg =
            nbrs.reduce((sum, v) => sum + prevPosMap.get(v)!, 0) / nbrs.length;
          barycenters.set(u, avg);
        } else {
          barycenters.set(u, currNodes.indexOf(u));
        }
      }

      currNodes.sort((a, b) => barycenters.get(a)! - barycenters.get(b)!);
    }

    // Backward pass (max - 1 down to 0)
    for (let idx = sortedLevels.length - 2; idx >= 0; idx--) {
      const nextLvl = sortedLevels[idx + 1];
      const currLvl = sortedLevels[idx];
      const nextNodes = levelMap.get(nextLvl)!;
      const currNodes = levelMap.get(currLvl)!;

      const nextPosMap = new Map<string, number>();
      nextNodes.forEach((id, pos) => nextPosMap.set(id, pos));

      const barycenters = new Map<string, number>();
      for (const u of currNodes) {
        const nbrs = (undirectedAdj.get(u) || []).filter((v) => nextPosMap.has(v));
        if (nbrs.length > 0) {
          const avg =
            nbrs.reduce((sum, v) => sum + nextPosMap.get(v)!, 0) / nbrs.length;
          barycenters.set(u, avg);
        } else {
          barycenters.set(u, currNodes.indexOf(u));
        }
      }

      currNodes.sort((a, b) => barycenters.get(a)! - barycenters.get(b)!);
    }
  }

  // Build per-node actual dimensions (defaults to nodeDiameter x nodeDiameter when omitted)
  const nodeSizeMap = new Map<string, { width: number; height: number }>();
  for (const node of nodes) {
    nodeSizeMap.set(node.id, {
      width: Math.max(nodeDiameter, node.width ?? nodeDiameter),
      height: Math.max(nodeDiameter, node.height ?? nodeDiameter),
    });
  }

  // 5. Compute 2D Coordinates with Dimension-Aware Spacing
  // Horizontal edge-to-edge gap between nodes in the same level:
  // For compact 60px nodes: horizontalGap >= 180px (240px center-to-center) for edge labels.
  // For wider cards: edge-to-edge gap >= 72px (or >= 120px when labeled edges exist).
  const hasLabeledEdges = edges.some((e) => Boolean(e.label && e.label.trim()));
  const baseCircularGap = Math.max(180, 240 - Math.min(n, 10) * 6);
  const maxCardW = Math.max(
    nodeDiameter,
    ...Array.from(nodeSizeMap.values()).map((d) => d.width),
  );
  const horizontalGap =
    maxCardW <= 90
      ? baseCircularGap
      : Math.max(72, hasLabeledEdges ? 110 : 72);
  // Vertical gap between levels (edge-to-edge)
  const verticalGap = maxCardW <= 90 ? 140 : 108;

  // Detect single-chain cyclic loops (e.g. 8-16 stage cycles like circulation, water cycle, state loops)
  // that would otherwise collapse into an overly tall 1D vertical strip forcing 20-30% zoom.
  let hasCycle = false;
  const colorMap = new Map<string, 0 | 1 | 2>();
  for (const node of nodes) colorMap.set(node.id, 0);
  const checkCycleDfs = (u: string): void => {
    colorMap.set(u, 1);
    for (const v of adj.get(u) || []) {
      const c = colorMap.get(v) ?? 0;
      if (c === 1) hasCycle = true;
      else if (c === 0) checkCycleDfs(v);
    }
    colorMap.set(u, 2);
  };
  for (const node of nodes) {
    if (colorMap.get(node.id) === 0) checkCycleDfs(node.id);
  }

  const isNarrowCyclicChain =
    hasCycle &&
    nodes.length >= 5 &&
    sortedLevels.length >= 5 &&
    nodes.length / sortedLevels.length <= 1.65;

  if (isNarrowCyclicChain) {
    const isolated = nodes.filter(
      (nd) => (inDegree.get(nd.id) ?? 0) === 0 && (outDegree.get(nd.id) ?? 0) === 0,
    );
    const cycleNodes = nodes.filter((nd) => !isolated.includes(nd));
    const ordered: GraphNodeInput[] = [];
    const seen = new Set<string>();
    const nodeLookup = new Map(cycleNodes.map((nd) => [nd.id, nd]));
    const walk = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      const item = nodeLookup.get(id);
      if (item) ordered.push(item);
      for (const nxt of adj.get(id) || []) {
        if (nodeLookup.has(nxt) && !seen.has(nxt)) walk(nxt);
      }
    };
    if (cycleNodes.length > 0) {
      walk(startNodeId && nodeLookup.has(startNodeId) ? startNodeId : cycleNodes[0].id);
      for (const nd of cycleNodes) {
        if (!seen.has(nd.id)) walk(nd.id);
      }
    }

    const estimateNodeSpan = (nd: GraphNodeInput): number => {
      const raw = String(nd.label || nd.id).trim();
      const wrapped =
        !raw.includes("\n") && raw.length > 16
          ? raw.replace(
              /^(.{8,18}?(?:\s+|\/))(.+)$/,
              (_, a, b) => `${a.trimEnd()}\n${b.trimStart()}`,
            )
          : raw;
      const lines = wrapped.split("\n");
      const maxCh = Math.max(...lines.map((l) => l.length), 1);
      const estW = Math.ceil(maxCh * (15 * 0.62)) + 28;
      const estH = Math.ceil(lines.length * (15 * 1.35)) + 24;
      return Math.max(nodeDiameter, estW, estH);
    };

    const nodeSpans = ordered.map(estimateNodeSpan);
    const maxNodeSpan = Math.max(...nodeSpans, nodeDiameter);
    const totalCircumference = nodeSpans.reduce((s, d) => s + d + 54, 0);
    const rx = Math.max(280, Math.round((totalCircumference / (2 * Math.PI)) * 1.15));
    const ry = Math.max(220, Math.round(rx * 0.74));
    const cx = origin.x + rx + Math.round(maxNodeSpan / 2);
    const cy = origin.y + ry + 50;

    ordered.forEach((nd, i) => {
      const theta = (2 * Math.PI * i) / ordered.length - Math.PI / 2;
      const d = nodeSpans[i];
      positions.set(nd.id, {
        x: Math.round(cx + rx * Math.cos(theta) - d / 2),
        y: Math.round(cy + ry * Math.sin(theta) - d / 2),
      });
    });

    let isoY = origin.y;
    for (const nd of isolated) {
      positions.set(nd.id, {
        x: Math.round(cx + rx + maxNodeSpan + 70),
        y: isoY,
      });
      isoY += 90;
    }

    const allX = Array.from(positions.values()).map((p) => p.x);
    const allY = Array.from(positions.values()).map((p) => p.y);
    return {
      positions,
      bounds: {
        x: Math.min(...allX),
        y: Math.min(...allY),
        width: Math.max(...allX) - Math.min(...allX) + maxNodeSpan,
        height: Math.max(...allY) - Math.min(...allY) + maxNodeSpan,
      },
    };
  }

  let maxLevelWidth = 0;
  const levelWidthMap = new Map<number, number>();
  const levelMaxHeightMap = new Map<number, number>();
  for (const lvl of sortedLevels) {
    const lvlNodes = levelMap.get(lvl)!;
    let wSum = 0;
    let maxH: number = nodeDiameter;
    for (let i = 0; i < lvlNodes.length; i++) {
      const dim = nodeSizeMap.get(lvlNodes[i]) ?? {
        width: nodeDiameter,
        height: nodeDiameter,
      };
      wSum += dim.width + (i > 0 ? horizontalGap : 0);
      maxH = Math.max(maxH, dim.height);
    }
    levelWidthMap.set(lvl, wSum);
    levelMaxHeightMap.set(lvl, maxH);
    maxLevelWidth = Math.max(maxLevelWidth, wSum);
  }

  const centerX = origin.x + maxLevelWidth / 2;

  let currentY = origin.y;
  for (const lvl of sortedLevels) {
    const lvlNodes = levelMap.get(lvl)!;
    const lvlWidth = levelWidthMap.get(lvl) ?? nodeDiameter;
    const lvlMaxH = levelMaxHeightMap.get(lvl) ?? nodeDiameter;
    let currentX = Math.max(origin.x, centerX - lvlWidth / 2);

    for (const nodeId of lvlNodes) {
      const dim = nodeSizeMap.get(nodeId) ?? {
        width: nodeDiameter,
        height: nodeDiameter,
      };
      const nodeY = currentY + Math.round((lvlMaxH - dim.height) / 2);
      positions.set(nodeId, { x: Math.round(currentX), y: Math.round(nodeY) });
      currentX += dim.width + horizontalGap;
    }

    currentY += lvlMaxH + verticalGap;
  }

  // 6. Dimension-Aware Collision Detection & Force Relaxation Pass
  const idealEdgeLength = maxCardW <= 90 ? 215 : Math.max(210, maxCardW + 60);
  const edgeSpringK = 0.035;
  const posArray = Array.from(positions.entries()).map(([id, p]) => {
    const dim = nodeSizeMap.get(id) ?? {
      width: nodeDiameter,
      height: nodeDiameter,
    };
    return {
      id,
      x: p.x,
      y: p.y,
      width: dim.width,
      height: dim.height,
    };
  });

  for (let iter = 0; iter < 24; iter++) {
    let moved = false;

    // Node-Node Repulsion / Overlap Prevention using actual per-pair AABB clearance
    for (let i = 0; i < posArray.length; i++) {
      for (let j = i + 1; j < posArray.length; j++) {
        const pA = posArray[i];
        const pB = posArray[j];
        const cxA = pA.x + pA.width / 2;
        const cyA = pA.y + pA.height / 2;
        const cxB = pB.x + pB.width / 2;
        const cyB = pB.y + pB.height / 2;
        const dx = cxB - cxA;
        const dy = cyB - cyA;

        const minPad = 40;
        const reqX = (pA.width + pB.width) / 2 + minPad;
        const reqY = (pA.height + pB.height) / 2 + minPad;
        const centerDist = Math.hypot(dx, dy);
        const minCircleDist =
          (Math.max(pA.width, pA.height) + Math.max(pB.width, pB.height)) / 2 +
          minPad;

        if (Math.abs(dx) < reqX && Math.abs(dy) < reqY) {
          // True AABB overlap or insufficient clearance
          const penX = reqX - Math.abs(dx);
          const penY = reqY - Math.abs(dy);
          // If nodes are at approximately the same vertical level, resolve purely along X
          if (Math.abs(dy) < 12 || penX <= penY) {
            const dirX = dx >= 0 ? 1 : -1;
            const shift = penX / 2;
            pA.x -= dirX * shift;
            pB.x += dirX * shift;
          } else {
            const dirY = dy >= 0 ? 1 : -1;
            const shift = penY / 2;
            pA.y -= dirY * shift;
            pB.y += dirY * shift;
          }
          moved = true;
        } else if (
          pA.width <= 90 &&
          pB.width <= 90 &&
          centerDist < minCircleDist &&
          centerDist > 0.001
        ) {
          const overlap = (minCircleDist - centerDist) / 2;
          const nx = dx / centerDist;
          const ny = dy / centerDist;
          pA.x -= nx * overlap;
          pA.y -= ny * overlap;
          pB.x += nx * overlap;
          pB.y += ny * overlap;
          moved = true;
        }
      }
    }

    // Edge Spring Attraction: Pull overly distant connected nodes toward ideal length
    // while strictly NEVER pulling nodes closer than their non-overlapping clearance!
    for (const [srcId, targets] of adj.entries()) {
      const pSrc = posArray.find((p) => p.id === srcId);
      if (!pSrc) continue;
      for (const tgtId of targets) {
        const pTgt = posArray.find((p) => p.id === tgtId);
        if (!pTgt) continue;
        const cxS = pSrc.x + pSrc.width / 2;
        const cyS = pSrc.y + pSrc.height / 2;
        const cxT = pTgt.x + pTgt.width / 2;
        const cyT = pTgt.y + pTgt.height / 2;
        const dx = cxT - cxS;
        const dy = cyT - cyS;
        const dist = Math.hypot(dx, dy);
        const isSameLevel = Math.abs(cyT - cyS) < 12;
        const minSafeX =
          (pSrc.width + pTgt.width) / 2 +
          (maxCardW <= 90 ? 185 : isSameLevel ? 72 : 48);
        const targetLen = isSameLevel
          ? Math.max(220, minSafeX)
          : Math.max(idealEdgeLength, minSafeX);
        if (dist > 0.001) {
          const force = (dist - targetLen) * edgeSpringK;
          if (force < 0) {
            // Never push nodes closer together via edge spring attraction
            continue;
          }
          // Only pull horizontally if doing so keeps horizontal separation safe
          if (isSameLevel && Math.abs(dx) - Math.abs((dx / dist) * force * 2) < minSafeX) {
            continue;
          }
          const fx = (dx / dist) * force;
          pSrc.x += fx;
          pTgt.x -= fx;
          moved = true;
        }
      }
    }

    if (!moved) break;
  }

  // Final strict AABB separation guarantee for all graph nodes
  const finalBoxes: CollisionBox[] = posArray.map((item) => ({
    id: item.id,
    x: Math.round(item.x),
    y: Math.round(item.y),
    width: item.width,
    height: item.height,
    fixed: false,
    priority: 5,
  }));
  const resolvedGraphBoxes = resolveLayoutCollisions(finalBoxes, 28);
  for (const item of posArray) {
    const rp = resolvedGraphBoxes.get(item.id);
    if (rp) {
      item.x = rp.x;
      item.y = rp.y;
    }
  }

  // Normalize so minX/minY stay at or right of origin
  const rawMinX = Math.min(...posArray.map((p) => p.x));
  const rawMinY = Math.min(...posArray.map((p) => p.y));
  const shiftOriginX = rawMinX < origin.x ? origin.x - rawMinX : 0;
  const shiftOriginY = rawMinY < origin.y ? origin.y - rawMinY : 0;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const item of posArray) {
    const finalX = Math.round(item.x + shiftOriginX);
    const finalY = Math.round(item.y + shiftOriginY);
    positions.set(item.id, { x: finalX, y: finalY });
    minX = Math.min(minX, finalX);
    maxX = Math.max(maxX, finalX + item.width);
    minY = Math.min(minY, finalY);
    maxY = Math.max(maxY, finalY + item.height);
  }

  return {
    positions,
    bounds: {
      x: minX === Infinity ? origin.x : minX,
      y: minY === Infinity ? origin.y : minY,
      width: maxX === -Infinity ? 0 : maxX - minX,
      height: maxY === -Infinity ? 0 : maxY - minY,
    },
  };
}
