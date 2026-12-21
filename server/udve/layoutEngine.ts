/**
 * Universal DSA Visualization Engine (UDVE) — Deterministic Layout Engine
 *
 * Computes collision-free 2D positions from component dimensions and explicit
 * relationships without forcing the AI agent to calculate raw pixel coordinates.
 * Automatically re-anchors connected relationships after arranging components.
 */

import type { RelationshipEngine } from "./relationshipEngine";
import type {
  AlignMode,
  DistributeMode,
  LayoutStrategy,
  Position2D,
  UdveCanvasState,
  VisualComponentInstance,
} from "./types";

export interface ArrangeOptions {
  strategy: LayoutStrategy;
  componentIds?: string[];
  origin?: Position2D;
  spacingX?: number;
  spacingY?: number;
  columns?: number;
  rootId?: string;
  radius?: number;
  iterations?: number;
  respectOverrides?: boolean;
  overrides?: Record<string, Position2D>;
}

export interface FitToViewResult {
  bounds: { x: number; y: number; width: number; height: number };
  recommendedZoom: number;
  recommendedScrollX: number;
  recommendedScrollY: number;
}

function getTargets(
  state: UdveCanvasState,
  componentIds?: string[],
): VisualComponentInstance[] {
  if (componentIds && componentIds.length > 0) {
    return componentIds
      .map((id) => state.instances[id])
      .filter((inst): inst is VisualComponentInstance => Boolean(inst));
  }
  return Object.values(state.instances).sort((a, b) => a.zOrder - b.zOrder);
}

function buildAdjacency(
  state: UdveCanvasState,
  targetIds: Set<string>,
  directed = true,
): {
  children: Map<string, string[]>;
  inDegree: Map<string, number>;
  neighbors: Map<string, string[]>;
} {
  const children = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  const neighbors = new Map<string, string[]>();

  for (const id of targetIds) {
    children.set(id, []);
    inDegree.set(id, 0);
    neighbors.set(id, []);
  }

  for (const rel of Object.values(state.relationships)) {
    if (!targetIds.has(rel.sourceId) || !targetIds.has(rel.targetId)) continue;
    if (rel.sourceId === rel.targetId) continue;

    children.get(rel.sourceId)!.push(rel.targetId);
    inDegree.set(rel.targetId, (inDegree.get(rel.targetId) ?? 0) + 1);

    neighbors.get(rel.sourceId)!.push(rel.targetId);
    if (!directed || rel.direction === "none" || rel.direction === "bidirectional") {
      neighbors.get(rel.targetId)!.push(rel.sourceId);
    } else {
      neighbors.get(rel.targetId)!.push(rel.sourceId);
    }
  }

  return { children, inDegree, neighbors };
}

function pickRoot(
  targets: VisualComponentInstance[],
  inDegree: Map<string, number>,
  requestedRootId?: string,
): string {
  if (requestedRootId && inDegree.has(requestedRootId)) {
    return requestedRootId;
  }
  const sorted = [...targets].sort((a, b) => {
    const degDiff = (inDegree.get(a.id) ?? 0) - (inDegree.get(b.id) ?? 0);
    return degDiff !== 0 ? degDiff : a.zOrder - b.zOrder;
  });
  return sorted[0].id;
}

export class UniversalLayoutEngine {
  constructor(private readonly relationshipEngine: RelationshipEngine) {}

  public arrange(
    state: UdveCanvasState,
    options: ArrangeOptions,
  ): {
    strategy: LayoutStrategy;
    arrangedIds: string[];
    positions: Record<string, Position2D>;
  } {
    const targets = getTargets(state, options.componentIds);
    if (targets.length === 0) {
      return { strategy: options.strategy, arrangedIds: [], positions: {} };
    }

    const origin: Position2D = options.origin ?? { x: 240, y: 160 };
    const positions = new Map<string, Position2D>();

    switch (options.strategy) {
      case "horizontal":
        this.layoutHorizontal(targets, origin, options.spacingX ?? 48, positions);
        break;
      case "vertical":
        this.layoutVertical(targets, origin, options.spacingY ?? 36, positions);
        break;
      case "memory":
        this.layoutMemory(targets, origin, options.spacingY ?? 18, positions);
        break;
      case "timeline":
        this.layoutHorizontal(targets, origin, options.spacingX ?? 56, positions);
        break;
      case "grid":
      case "dp_table":
        this.layoutGrid(
          targets,
          origin,
          options.columns ?? Math.max(1, Math.ceil(Math.sqrt(targets.length))),
          options.spacingX ?? (options.strategy === "dp_table" ? 12 : 28),
          options.spacingY ?? (options.strategy === "dp_table" ? 12 : 28),
          positions,
        );
        break;
      case "circular":
        this.layoutCircular(targets, origin, options.radius, positions);
        break;
      case "tree":
      case "recursion_tree":
        this.layoutTree(
          state,
          targets,
          origin,
          options.spacingX ?? (options.strategy === "recursion_tree" ? 44 : 38),
          options.spacingY ?? (options.strategy === "recursion_tree" ? 84 : 92),
          options.rootId,
          positions,
        );
        break;
      case "graph":
      case "hierarchical":
        this.layoutLayeredGraph(
          state,
          targets,
          origin,
          options.spacingX ?? 96,
          options.spacingY ?? 116,
          options.rootId,
          positions,
        );
        break;
      case "force_directed":
        this.layoutForceDirected(
          state,
          targets,
          origin,
          options.iterations ?? 60,
          positions,
        );
        break;
    }

    const resultPositions: Record<string, Position2D> = {};
    const now = Date.now();

    for (const inst of targets) {
      const explicitOverride = options.overrides?.[inst.id];
      const existingOverride =
        options.respectOverrides ? state.layout.overrides[inst.id] : undefined;
      const computed = positions.get(inst.id) ?? inst.position;
      const finalPos = explicitOverride ?? existingOverride ?? computed;

      inst.position = {
        x: Math.round(finalPos.x),
        y: Math.round(finalPos.y),
      };
      inst.version += 1;
      inst.updatedAt = now;
      resultPositions[inst.id] = { ...inst.position };

      if (explicitOverride) {
        state.layout.overrides[inst.id] = { ...inst.position };
      } else if (!options.respectOverrides) {
        delete state.layout.overrides[inst.id];
      }
    }

    state.layout.lastStrategy = options.strategy;
    state.layout.origin = { ...origin };
    state.layout.spacingX = options.spacingX;
    state.layout.spacingY = options.spacingY;
    state.layout.updatedAt = now;

    this.relationshipEngine.reanchorForComponent(state);

    return {
      strategy: options.strategy,
      arrangedIds: targets.map((t) => t.id),
      positions: resultPositions,
    };
  }

  private layoutHorizontal(
    targets: VisualComponentInstance[],
    origin: Position2D,
    gapX: number,
    out: Map<string, Position2D>,
  ): void {
    const maxH = Math.max(...targets.map((t) => t.dimensions.height), 0);
    let cursorX = origin.x;
    for (const inst of targets) {
      out.set(inst.id, {
        x: cursorX,
        y: origin.y + (maxH - inst.dimensions.height) / 2,
      });
      cursorX += inst.dimensions.width + gapX;
    }
  }

  private layoutVertical(
    targets: VisualComponentInstance[],
    origin: Position2D,
    gapY: number,
    out: Map<string, Position2D>,
  ): void {
    const maxW = Math.max(...targets.map((t) => t.dimensions.width), 0);
    let cursorY = origin.y;
    for (const inst of targets) {
      out.set(inst.id, {
        x: origin.x + (maxW - inst.dimensions.width) / 2,
        y: cursorY,
      });
      cursorY += inst.dimensions.height + gapY;
    }
  }

  private layoutMemory(
    targets: VisualComponentInstance[],
    origin: Position2D,
    gapY: number,
    out: Map<string, Position2D>,
  ): void {
    let cursorY = origin.y;
    for (const inst of targets) {
      out.set(inst.id, { x: origin.x, y: cursorY });
      cursorY += inst.dimensions.height + gapY;
    }
  }

  private layoutGrid(
    targets: VisualComponentInstance[],
    origin: Position2D,
    columns: number,
    gapX: number,
    gapY: number,
    out: Map<string, Position2D>,
  ): void {
    const cols = Math.max(1, columns);
    const maxW = Math.max(...targets.map((t) => t.dimensions.width), 56);
    const maxH = Math.max(...targets.map((t) => t.dimensions.height), 48);

    // Honor explicit row/col properties when present (ideal for DP tables & matrices)
    const hasExplicitCoords = targets.every(
      (t) => typeof t.properties.row === "number" && typeof t.properties.col === "number",
    );

    targets.forEach((inst, idx) => {
      const r = hasExplicitCoords ? Number(inst.properties.row) : Math.floor(idx / cols);
      const c = hasExplicitCoords ? Number(inst.properties.col) : idx % cols;
      out.set(inst.id, {
        x: origin.x + c * (maxW + gapX) + (maxW - inst.dimensions.width) / 2,
        y: origin.y + r * (maxH + gapY) + (maxH - inst.dimensions.height) / 2,
      });
    });
  }

  private layoutCircular(
    targets: VisualComponentInstance[],
    origin: Position2D,
    requestedRadius: number | undefined,
    out: Map<string, Position2D>,
  ): void {
    const n = targets.length;
    if (n === 1) {
      out.set(targets[0].id, { ...origin });
      return;
    }
    const maxDim = Math.max(
      ...targets.map((t) => Math.max(t.dimensions.width, t.dimensions.height)),
      64,
    );
    const radius = requestedRadius ?? Math.max(120, (n * (maxDim + 40)) / (2 * Math.PI));
    const cx = origin.x + radius;
    const cy = origin.y + radius;

    targets.forEach((inst, idx) => {
      const angle = (2 * Math.PI * idx) / n - Math.PI / 2;
      out.set(inst.id, {
        x: cx + radius * Math.cos(angle) - inst.dimensions.width / 2,
        y: cy + radius * Math.sin(angle) - inst.dimensions.height / 2,
      });
    });
  }

  private layoutTree(
    state: UdveCanvasState,
    targets: VisualComponentInstance[],
    origin: Position2D,
    gapX: number,
    gapY: number,
    rootId: string | undefined,
    out: Map<string, Position2D>,
  ): void {
    const byId = new Map(targets.map((t) => [t.id, t]));
    const targetIds = new Set(byId.keys());
    const { children, inDegree } = buildAdjacency(state, targetIds, true);
    const root = pickRoot(targets, inDegree, rootId);

    // Order forest roots: chosen root first, then remaining unvisited roots
    const visited = new Set<string>();
    const subtreeWidths = new Map<string, number>();

    const measure = (id: string): number => {
      if (visited.has(id)) return 0;
      visited.add(id);
      const inst = byId.get(id)!;
      const kids = (children.get(id) ?? []).filter((k) => !visited.has(k));
      if (kids.length === 0) {
        subtreeWidths.set(id, inst.dimensions.width);
        return inst.dimensions.width;
      }
      let total = 0;
      for (let i = 0; i < kids.length; i += 1) {
        total += measure(kids[i]);
        if (i > 0) total += gapX;
      }
      const w = Math.max(inst.dimensions.width, total);
      subtreeWidths.set(id, w);
      return w;
    };

    const roots: string[] = [root];
    measure(root);
    for (const t of targets) {
      if (!visited.has(t.id)) {
        roots.push(t.id);
        measure(t.id);
      }
    }

    const placed = new Set<string>();
    const place = (id: string, leftX: number, y: number): void => {
      if (placed.has(id)) return;
      placed.add(id);
      const inst = byId.get(id)!;
      const boxW = subtreeWidths.get(id) ?? inst.dimensions.width;
      out.set(id, {
        x: leftX + (boxW - inst.dimensions.width) / 2,
        y,
      });

      const kids = (children.get(id) ?? []).filter((k) => !placed.has(k));
      if (kids.length === 0) return;

      const kidsTotalW =
        kids.reduce((sum, k) => sum + (subtreeWidths.get(k) ?? byId.get(k)!.dimensions.width), 0) +
        gapX * Math.max(0, kids.length - 1);
      let cursorX = leftX + (boxW - kidsTotalW) / 2;
      const nextY = y + inst.dimensions.height + gapY;

      for (const k of kids) {
        const kw = subtreeWidths.get(k) ?? byId.get(k)!.dimensions.width;
        place(k, cursorX, nextY);
        cursorX += kw + gapX;
      }
    };

    let forestX = origin.x;
    for (const r of roots) {
      const rw = subtreeWidths.get(r) ?? byId.get(r)!.dimensions.width;
      place(r, forestX, origin.y);
      forestX += rw + gapX * 1.5;
    }
  }

  private layoutLayeredGraph(
    state: UdveCanvasState,
    targets: VisualComponentInstance[],
    origin: Position2D,
    gapX: number,
    gapY: number,
    rootId: string | undefined,
    out: Map<string, Position2D>,
  ): void {
    const byId = new Map(targets.map((t) => [t.id, t]));
    const targetIds = new Set(byId.keys());
    const { children, inDegree, neighbors } = buildAdjacency(state, targetIds, true);
    const startId = pickRoot(targets, inDegree, rootId);

    // BFS tier assignment
    const levelOf = new Map<string, number>();
    const queue: string[] = [startId];
    levelOf.set(startId, 0);

    while (queue.length > 0) {
      const u = queue.shift()!;
      const lu = levelOf.get(u)!;
      const nextList = (children.get(u)?.length ? children.get(u)! : neighbors.get(u)) ?? [];
      for (const v of nextList) {
        if (!levelOf.has(v)) {
          levelOf.set(v, lu + 1);
          queue.push(v);
        }
      }
    }

    // Assign disconnected components
    for (const t of targets) {
      if (!levelOf.has(t.id)) {
        levelOf.set(t.id, 0);
      }
    }

    const tiers = new Map<number, string[]>();
    for (const [id, lvl] of levelOf.entries()) {
      const list = tiers.get(lvl) ?? [];
      list.push(id);
      tiers.set(lvl, list);
    }

    const maxLevel = Math.max(...tiers.keys(), 0);

    // Barycentric crossing reduction (1 forward + 1 backward pass)
    const orderIndex = new Map<string, number>();
    const syncOrderIndex = () => {
      for (const list of tiers.values()) {
        list.forEach((id, i) => orderIndex.set(id, i));
      }
    };
    syncOrderIndex();

    for (let lvl = 1; lvl <= maxLevel; lvl += 1) {
      const list = tiers.get(lvl);
      if (!list || list.length <= 1) continue;
      list.sort((a, b) => {
        const score = (id: string) => {
          const adj = (neighbors.get(id) ?? []).filter((n) => (levelOf.get(n) ?? -1) < lvl);
          if (adj.length === 0) return orderIndex.get(id) ?? 0;
          return adj.reduce((s, n) => s + (orderIndex.get(n) ?? 0), 0) / adj.length;
        };
        return score(a) - score(b);
      });
      syncOrderIndex();
    }

    // Compute tier widths and center symmetrically around max width
    const tierWidths = new Map<number, number>();
    let globalMaxW = 0;
    for (let lvl = 0; lvl <= maxLevel; lvl += 1) {
      const list = tiers.get(lvl) ?? [];
      const w =
        list.reduce((sum, id) => sum + byId.get(id)!.dimensions.width, 0) +
        gapX * Math.max(0, list.length - 1);
      tierWidths.set(lvl, w);
      if (w > globalMaxW) globalMaxW = w;
    }

    let cursorY = origin.y;
    for (let lvl = 0; lvl <= maxLevel; lvl += 1) {
      const list = tiers.get(lvl) ?? [];
      const tw = tierWidths.get(lvl) ?? 0;
      let cursorX = origin.x + (globalMaxW - tw) / 2;
      const maxH = Math.max(...list.map((id) => byId.get(id)!.dimensions.height), 60);

      for (const id of list) {
        const inst = byId.get(id)!;
        out.set(id, {
          x: cursorX,
          y: cursorY + (maxH - inst.dimensions.height) / 2,
        });
        cursorX += inst.dimensions.width + gapX;
      }
      cursorY += maxH + gapY;
    }
  }

  private layoutForceDirected(
    state: UdveCanvasState,
    targets: VisualComponentInstance[],
    origin: Position2D,
    iterations: number,
    out: Map<string, Position2D>,
  ): void {
    const n = targets.length;
    if (n <= 2) {
      this.layoutHorizontal(targets, origin, 140, out);
      return;
    }

    // Initialize deterministically on a circle so runs are repeatable
    this.layoutCircular(targets, origin, undefined, out);
    const ids = targets.map((t) => t.id);
    const idSet = new Set(ids);
    const edges = Object.values(state.relationships).filter(
      (r) => idSet.has(r.sourceId) && idSet.has(r.targetId) && r.sourceId !== r.targetId,
    );

    const k = 175;
    const clampedIters = Math.max(10, Math.min(120, iterations));

    for (let iter = 0; iter < clampedIters; iter += 1) {
      const disp = new Map<string, { dx: number; dy: number }>();
      for (const id of ids) disp.set(id, { dx: 0, dy: 0 });

      // Repulsive forces
      for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
          const a = out.get(ids[i])!;
          const b = out.get(ids[j])!;
          const dx = a.x - b.x || 0.5;
          const dy = a.y - b.y || 0.5;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const force = (k * k) / dist;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          disp.get(ids[i])!.dx += fx;
          disp.get(ids[i])!.dy += fy;
          disp.get(ids[j])!.dx -= fx;
          disp.get(ids[j])!.dy -= fy;
        }
      }

      // Attractive forces along relationships
      for (const edge of edges) {
        const a = out.get(edge.sourceId)!;
        const b = out.get(edge.targetId)!;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const force = (dist * dist) / k;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        disp.get(edge.sourceId)!.dx -= fx;
        disp.get(edge.sourceId)!.dy -= fy;
        disp.get(edge.targetId)!.dx += fx;
        disp.get(edge.targetId)!.dy += fy;
      }

      const cooling = Math.max(2, 40 * (1 - iter / clampedIters));
      for (const id of ids) {
        const p = out.get(id)!;
        const d = disp.get(id)!;
        const len = Math.max(1, Math.hypot(d.dx, d.dy));
        p.x += (d.dx / len) * Math.min(len, cooling);
        p.y += (d.dy / len) * Math.min(len, cooling);
      }
    }

    // Shift bounding box cleanly to origin
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    for (const p of out.values()) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
    }
    for (const p of out.values()) {
      p.x = p.x - minX + origin.x;
      p.y = p.y - minY + origin.y;
    }
  }

  public align(
    state: UdveCanvasState,
    componentIds: string[],
    mode: AlignMode,
  ): string[] {
    const targets = getTargets(state, componentIds);
    if (targets.length <= 1) return targets.map((t) => t.id);

    const minX = Math.min(...targets.map((t) => t.position.x));
    const maxX = Math.max(...targets.map((t) => t.position.x + t.dimensions.width));
    const minY = Math.min(...targets.map((t) => t.position.y));
    const maxY = Math.max(...targets.map((t) => t.position.y + t.dimensions.height));
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    const now = Date.now();

    for (const inst of targets) {
      switch (mode) {
        case "left":
          inst.position.x = minX;
          break;
        case "center":
          inst.position.x = Math.round(midX - inst.dimensions.width / 2);
          break;
        case "right":
          inst.position.x = maxX - inst.dimensions.width;
          break;
        case "top":
          inst.position.y = minY;
          break;
        case "middle":
          inst.position.y = Math.round(midY - inst.dimensions.height / 2);
          break;
        case "bottom":
          inst.position.y = maxY - inst.dimensions.height;
          break;
      }
      inst.version += 1;
      inst.updatedAt = now;
      state.layout.overrides[inst.id] = { ...inst.position };
    }

    this.relationshipEngine.reanchorForComponent(state);
    return targets.map((t) => t.id);
  }

  public distribute(
    state: UdveCanvasState,
    componentIds: string[],
    mode: DistributeMode,
  ): string[] {
    const targets = getTargets(state, componentIds);
    if (targets.length <= 2) return targets.map((t) => t.id);

    const now = Date.now();
    if (mode === "horizontal") {
      targets.sort((a, b) => a.position.x - b.position.x);
      const start = targets[0].position.x;
      const last = targets[targets.length - 1];
      const span = last.position.x + last.dimensions.width - start;
      const totalWidth = targets.reduce((s, t) => s + t.dimensions.width, 0);
      const gap = (span - totalWidth) / (targets.length - 1);
      let cursor = start;
      for (const inst of targets) {
        inst.position.x = Math.round(cursor);
        cursor += inst.dimensions.width + gap;
        inst.version += 1;
        inst.updatedAt = now;
        state.layout.overrides[inst.id] = { ...inst.position };
      }
    } else {
      targets.sort((a, b) => a.position.y - b.position.y);
      const start = targets[0].position.y;
      const last = targets[targets.length - 1];
      const span = last.position.y + last.dimensions.height - start;
      const totalHeight = targets.reduce((s, t) => s + t.dimensions.height, 0);
      const gap = (span - totalHeight) / (targets.length - 1);
      let cursor = start;
      for (const inst of targets) {
        inst.position.y = Math.round(cursor);
        cursor += inst.dimensions.height + gap;
        inst.version += 1;
        inst.updatedAt = now;
        state.layout.overrides[inst.id] = { ...inst.position };
      }
    }

    this.relationshipEngine.reanchorForComponent(state);
    return targets.map((t) => t.id);
  }

  public fitToView(
    state: UdveCanvasState,
    viewport = { width: 1280, height: 720, padding: 80 },
  ): FitToViewResult {
    const targets = Object.values(state.instances);
    if (targets.length === 0) {
      return {
        bounds: { x: 0, y: 0, width: 0, height: 0 },
        recommendedZoom: 1,
        recommendedScrollX: 0,
        recommendedScrollY: 0,
      };
    }

    const minX = Math.min(...targets.map((t) => t.position.x));
    const minY = Math.min(...targets.map((t) => t.position.y));
    const maxX = Math.max(...targets.map((t) => t.position.x + t.dimensions.width));
    const maxY = Math.max(...targets.map((t) => t.position.y + t.dimensions.height));
    const width = Math.max(1, maxX - minX);
    const height = Math.max(1, maxY - minY);

    const availW = Math.max(100, viewport.width - viewport.padding * 2);
    const availH = Math.max(100, viewport.height - viewport.padding * 2);
    const zoom = Math.max(0.25, Math.min(1.5, Math.min(availW / width, availH / height)));

    const centerX = minX + width / 2;
    const centerY = minY + height / 2;

    return {
      bounds: { x: Math.round(minX), y: Math.round(minY), width: Math.round(width), height: Math.round(height) },
      recommendedZoom: Math.round(zoom * 100) / 100,
      recommendedScrollX: Math.round(viewport.width / (2 * zoom) - centerX),
      recommendedScrollY: Math.round(viewport.height / (2 * zoom) - centerY),
    };
  }
}
