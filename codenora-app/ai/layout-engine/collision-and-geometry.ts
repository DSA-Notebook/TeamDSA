/**
 * Pure geometry, collision detection/resolution, annotation placement,
 * vertical step layout, viewport region calculation, and quality validation.
 */

import type {
  CanvasViewportConstraints,
  CollisionBox,
  LayoutBounds,
  LayoutPoint,
  LayoutQualityReport,
  SceneLayoutNode,
  StepLayoutInput,
  StepLayoutResult,
  UsableCanvasRegion,
  VerticalLessonLayoutResult,
} from "./types";
import { STEP_LAYOUT } from "./constants";

// ==========================================
// Collision & Bounds Helpers
// ==========================================

/**
 * Checks if two bounding boxes overlap.
 * Touching edges do not count as overlap.
 */
export function doRectsOverlap(a: LayoutBounds, b: LayoutBounds): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/**
 * Checks if two bounding boxes overlap with an additional clearance margin.
 */
export function doRectsOverlapWithMargin(
  a: LayoutBounds,
  b: LayoutBounds,
  marginX = 0,
  marginY = 0,
): boolean {
  return (
    a.x < b.x + b.width + marginX &&
    a.x + a.width + marginX > b.x &&
    a.y < b.y + b.height + marginY &&
    a.y + a.height + marginY > b.y
  );
}


export function estimateTextDimensions(
  text: string,
  fontSize = 16,
): { width: number; height: number; lineCount: number } {
  if (!text) {
    return { width: 0, height: 0, lineCount: 0 };
  }
  const lines = text.split("\n");
  const lineCount = lines.length;
  const maxLineLength = Math.max(...lines.map((l) => l.length));
  const charWidth = fontSize * 0.65;
  const lineHeight = fontSize * 1.5;
  const width = Math.ceil(maxLineLength * charWidth);
  const height = Math.ceil(lineCount * lineHeight);
  return { width, height, lineCount };
}

export function computeContainerDimensions(
  text: string,
  baseWidth: number,
  baseHeight: number,
  padding = 20,
): { width: number; height: number } {
  const textDims = estimateTextDimensions(text);
  const width = Math.max(baseWidth, textDims.width + padding * 2);
  const height = Math.max(baseHeight, textDims.height + padding * 2);
  return { width, height };
}

export class PlacementSlotTracker {
  private slots = new Map<string, LayoutBounds>();

  getNextPlacementBounds(
    anchorId: string,
    placement: "below" | "above" | "right_of" | "left_of",
    anchorBounds: LayoutBounds,
  ): LayoutBounds {
    const key = `${anchorId}-${placement}`;
    const recorded = this.slots.get(key);
    if (!recorded) {
      return { ...anchorBounds };
    }
    return { ...recorded };
  }

  record(
    anchorId: string,
    placement: "below" | "above" | "right_of" | "left_of",
    itemBounds: LayoutBounds,
  ): void {
    const key = `${anchorId}-${placement}`;
    const existing = this.slots.get(key);
    if (!existing) {
      const envelopeY =
        itemBounds.y >= 0
          ? Math.min(itemBounds.y, itemBounds.y - 120)
          : itemBounds.y;
      this.slots.set(key, {
        x: itemBounds.x,
        y: envelopeY,
        width: itemBounds.width,
        height: itemBounds.y + itemBounds.height - envelopeY,
      });
    } else {
      const topY = Math.min(existing.y, itemBounds.y);
      const bottomY = Math.max(
        existing.y + existing.height,
        itemBounds.y + itemBounds.height,
      );
      existing.y = topY;
      existing.height = bottomY - topY;
    }
  }
}

export function resolveSceneCollisions(
  nodes: SceneLayoutNode[],
  options?: { minGapY?: number },
): {
  nodes: SceneLayoutNode[];
  totalShifts: number;
  shifts: Map<string, { dx: number; dy: number }>;
} {
  const minGapY = options?.minGapY ?? 30;
  const cloned: SceneLayoutNode[] = nodes.map((n) => ({
    ...n,
    bounds: { ...n.bounds },
  }));
  let totalShifts = 0;
  const shiftMap = new Map<string, { dx: number; dy: number }>();
  for (const n of nodes) {
    shiftMap.set(n.id, { dx: 0, dy: 0 });
  }

  const childrenMap = new Map<string, string[]>();
  for (const n of cloned) {
    if (n.relativeTo) {
      const list = childrenMap.get(n.relativeTo) ?? [];
      list.push(n.id);
      childrenMap.set(n.relativeTo, list);
    }
  }

  const shiftNodeAndDescendants = (nodeId: string, dy: number) => {
    const node = cloned.find((n) => n.id === nodeId);
    if (!node) {
      return;
    }
    node.bounds.y += dy;
    totalShifts += Math.abs(dy);
    const curr = shiftMap.get(nodeId) ?? { dx: 0, dy: 0 };
    shiftMap.set(nodeId, { dx: curr.dx, dy: curr.dy + dy });
    const children = childrenMap.get(nodeId) ?? [];
    for (const childId of children) {
      shiftNodeAndDescendants(childId, dy);
    }
  };

  for (let iter = 0; iter < 20; iter++) {
    let hadCollision = false;
    for (let i = 0; i < cloned.length; i++) {
      for (let j = 0; j < cloned.length; j++) {
        if (i === j) {
          continue;
        }
        const a = cloned[i];
        const b = cloned[j];
        if (b.relativeTo === a.id && !doRectsOverlap(a.bounds, b.bounds)) {
          continue;
        }
        if (doRectsOverlapWithMargin(a.bounds, b.bounds, 0, minGapY)) {
          // If b is placed below a or b.y >= a.y
          if (b.bounds.y >= a.bounds.y) {
            const requiredY = a.bounds.y + a.bounds.height + minGapY;
            const shiftY = requiredY - b.bounds.y;
            if (shiftY > 0) {
              hadCollision = true;
              shiftNodeAndDescendants(b.id, shiftY);
            }
          }
        }
      }
    }
    if (!hadCollision) {
      break;
    }
  }

  return { nodes: cloned, totalShifts, shifts: shiftMap };
}

export function balanceElementPositions(
  elements: {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }[],
): Map<string, LayoutPoint> {
  const boxes: CollisionBox[] = elements.map((el) => ({
    id: el.id,
    x: el.x,
    y: el.y,
    width: el.width,
    height: el.height,
  }));
  return resolveLayoutCollisions(boxes, 24);
}

/**
 * Computes the minimum bounding box containing an array of rectangles.
 */
export function computeSceneBounds(rects: LayoutBounds[]): LayoutBounds {
  if (rects.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}


export function computeStepVerticalLayout(
  steps: StepLayoutInput[],
  startX: number = STEP_LAYOUT.START_X,
  startY: number = STEP_LAYOUT.START_Y,
  stepGap: number = STEP_LAYOUT.STEP_GAP,
): VerticalLessonLayoutResult {
  const results: StepLayoutResult[] = [];
  let currentY = startY;

  const minX = startX;
  let maxX = startX + STEP_LAYOUT.MIN_STEP_WIDTH;
  const minY = startY;

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const headerHeight = step.headerHeight ?? STEP_LAYOUT.HEADER_HEIGHT;
    const headerY = currentY;

    const diagramY = headerY + headerHeight + STEP_LAYOUT.DIAGRAM_GAP;
    const diagramH = Math.max(step.diagramBounds.height, 0);
    const diagramW = Math.max(step.diagramBounds.width, 0);

    const explanationY = diagramY + diagramH + STEP_LAYOUT.EXPLANATION_GAP;
    const explanationH = Math.max(step.explanationHeight, 100);

    const stepBottom = explanationY + explanationH;
    const stepHeight = stepBottom - currentY;
    const stepWidth = Math.max(
      diagramW,
      STEP_LAYOUT.MIN_STEP_WIDTH,
      step.diagramBounds.width,
    );

    const stepBounds: LayoutBounds = {
      x: startX,
      y: currentY,
      width: stepWidth,
      height: stepHeight,
    };

    maxX = Math.max(maxX, startX + stepWidth);

    const isLast = i === steps.length - 1;
    const dividerY = isLast
      ? undefined
      : stepBottom + STEP_LAYOUT.DIVIDER_OFFSET;

    results.push({
      stepId: step.stepId,
      stepIndex: step.stepIndex,
      bounds: stepBounds,
      headerY,
      diagramY,
      explanationY,
      dividerY,
    });

    currentY = stepBottom + stepGap;
  }

  const maxY = currentY - stepGap;

  return {
    steps: results,
    totalBounds: {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: Math.max(0, maxY - minY),
    },
  };
}

/**
 * Computes the usable free-space canvas rectangle inside active chrome constraints.
 */
export function resolveUsableCanvasRegion(
  viewport?: CanvasViewportConstraints,
  fallbackOrigin: LayoutPoint = { x: 100, y: 100 },
): UsableCanvasRegion {
  if (!viewport || !viewport.viewportWidth || !viewport.viewportHeight) {
    return {
      origin: fallbackOrigin,
      usableWidth: 1120,
      usableHeight: 620,
      aspectRatio: 1120 / 620,
    };
  }
  const topInset = viewport.topInset ?? 148;
  const bottomInset = viewport.bottomInset ?? 220;
  const leftInset = viewport.leftInset ?? 96;
  const rightInset = viewport.rightInset ?? 24;

  const usableWidth = Math.max(460, viewport.viewportWidth - leftInset - rightInset);
  const usableHeight = Math.max(300, viewport.viewportHeight - topInset - bottomInset);
  return {
    origin: {
      x: Math.round(leftInset + 24),
      y: Math.round(topInset + 20),
    },
    usableWidth,
    usableHeight,
    aspectRatio: usableWidth / usableHeight,
  };
}


/**
 * Evaluates candidate positions for annotations/callouts (above, below, right, left, quadrants)
 * to guarantee that the annotation never occludes the primary entity or other canvas obstacles.
 */
export function findBestAnnotationPosition(
  anchorBounds: LayoutBounds,
  annotationBounds: LayoutBounds,
  existingObstacles: LayoutBounds[],
  preferredDirection: "above" | "below" | "right_of" | "left_of" = "above",
  margin = 20,
): LayoutPoint {
  const candidates: Array<{ dir: string; pos: LayoutPoint }> = [];

  const addCand = (dir: string, x: number, y: number) => {
    candidates.push({
      dir,
      pos: { x: Math.max(20, Math.round(x)), y: Math.max(20, Math.round(y)) },
    });
  };

  const cx = anchorBounds.x + (anchorBounds.width - annotationBounds.width) / 2;
  const cy =
    anchorBounds.y + (anchorBounds.height - annotationBounds.height) / 2;

  // 1. Primary cardinal directions
  if (preferredDirection === "above") {
    addCand("above", cx, anchorBounds.y - annotationBounds.height - margin);
    addCand("right_of", anchorBounds.x + anchorBounds.width + margin, cy);
    addCand("below", cx, anchorBounds.y + anchorBounds.height + margin);
    addCand("left_of", anchorBounds.x - annotationBounds.width - margin, cy);
  } else if (preferredDirection === "below") {
    addCand("below", cx, anchorBounds.y + anchorBounds.height + margin);
    addCand("right_of", anchorBounds.x + anchorBounds.width + margin, cy);
    addCand("above", cx, anchorBounds.y - annotationBounds.height - margin);
    addCand("left_of", anchorBounds.x - annotationBounds.width - margin, cy);
  } else if (preferredDirection === "right_of") {
    addCand("right_of", anchorBounds.x + anchorBounds.width + margin, cy);
    addCand("above", cx, anchorBounds.y - annotationBounds.height - margin);
    addCand("below", cx, anchorBounds.y + anchorBounds.height + margin);
    addCand("left_of", anchorBounds.x - annotationBounds.width - margin, cy);
  } else {
    addCand("left_of", anchorBounds.x - annotationBounds.width - margin, cy);
    addCand("above", cx, anchorBounds.y - annotationBounds.height - margin);
    addCand("below", cx, anchorBounds.y + anchorBounds.height + margin);
    addCand("right_of", anchorBounds.x + anchorBounds.width + margin, cy);
  }

  // 2. Diagonal quadrant fallbacks
  addCand(
    "top_right",
    anchorBounds.x + anchorBounds.width + margin,
    anchorBounds.y - annotationBounds.height / 2,
  );
  addCand(
    "top_left",
    anchorBounds.x - annotationBounds.width - margin,
    anchorBounds.y - annotationBounds.height / 2,
  );
  addCand(
    "bottom_right",
    anchorBounds.x + anchorBounds.width + margin,
    anchorBounds.y + anchorBounds.height / 2,
  );
  addCand(
    "bottom_left",
    anchorBounds.x - annotationBounds.width - margin,
    anchorBounds.y + anchorBounds.height / 2,
  );

  // Evaluate candidate with 0 collision against anchor and all obstacles
  const allObstacles = [anchorBounds, ...existingObstacles];

  for (const cand of candidates) {
    const candBounds: LayoutBounds = {
      x: cand.pos.x,
      y: cand.pos.y,
      width: annotationBounds.width,
      height: annotationBounds.height,
    };

    let hasCollision = false;
    for (const obs of allObstacles) {
      if (checkAABBCollision(candBounds, obs, 8)) {
        hasCollision = true;
        break;
      }
    }

    if (!hasCollision) {
      return cand.pos;
    }
  }

  // Fallback: place directly to the right or below anchor with clearance
  return {
    x: Math.max(20, anchorBounds.x + anchorBounds.width + margin),
    y: Math.max(20, anchorBounds.y),
  };
}

/**
 * Checks whether two axis-aligned bounding boxes collide or overlap within a margin.
 */
export function checkAABBCollision(
  a: LayoutBounds,
  b: LayoutBounds,
  margin = 16,
): boolean {
  return (
    a.x < b.x + b.width + margin &&
    a.x + a.width + margin > b.x &&
    a.y < b.y + b.height + margin &&
    a.y + a.height + margin > b.y
  );
}

class SpatialGridIndex {
  private readonly cellSize: number;
  private readonly buckets = new Map<string, Set<number>>();

  constructor(cellSize = 180) {
    this.cellSize = cellSize;
  }

  private key(cx: number, cy: number): string {
    return `${cx}:${cy}`;
  }

  private range(box: LayoutBounds, margin: number): [number, number, number, number] {
    const minCx = Math.floor((box.x - margin) / this.cellSize);
    const maxCx = Math.floor((box.x + box.width + margin) / this.cellSize);
    const minCy = Math.floor((box.y - margin) / this.cellSize);
    const maxCy = Math.floor((box.y + box.height + margin) / this.cellSize);
    return [minCx, maxCx, minCy, maxCy];
  }

  insert(index: number, box: LayoutBounds, margin: number): void {
    const [minCx, maxCx, minCy, maxCy] = this.range(box, margin);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const k = this.key(cx, cy);
        let set = this.buckets.get(k);
        if (!set) {
          set = new Set<number>();
          this.buckets.set(k, set);
        }
        set.add(index);
      }
    }
  }

  remove(index: number, box: LayoutBounds, margin: number): void {
    const [minCx, maxCx, minCy, maxCy] = this.range(box, margin);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const set = this.buckets.get(this.key(cx, cy));
        if (set) set.delete(index);
      }
    }
  }

  query(box: LayoutBounds, margin: number): number[] {
    const [minCx, maxCx, minCy, maxCy] = this.range(box, margin);
    const seen = new Set<number>();
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const set = this.buckets.get(this.key(cx, cy));
        if (set) {
          for (const idx of set) seen.add(idx);
        }
      }
    }
    return Array.from(seen);
  }
}

/**
 * Resolves layout collisions by shifting colliding non-fixed items with semantic clearance
 * using a uniform SpatialGridIndex broad-phase and minimum-displacement resolution.
 */
export function resolveLayoutCollisions(
  boxes: CollisionBox[],
  clearance = 20,
): Map<string, LayoutPoint> {
  const resolved = new Map<string, LayoutPoint>();
  const currentBoxes = boxes.map((b) => ({ ...b }));

  // Sort boxes by priority (higher priority/fixed stays first)
  currentBoxes.sort((a, b) => {
    if (a.fixed && !b.fixed) {
      return -1;
    }
    if (!a.fixed && b.fixed) {
      return 1;
    }
    return (b.priority ?? 0) - (a.priority ?? 0);
  });

  const grid = new SpatialGridIndex(Math.max(160, clearance * 4));
  for (let i = 0; i < currentBoxes.length; i++) {
    grid.insert(i, currentBoxes[i], clearance);
  }

  const maxPasses = 24;
  for (let pass = 0; pass < maxPasses; pass++) {
    let hadCollision = false;

    for (let i = 0; i < currentBoxes.length; i++) {
      const boxA = currentBoxes[i];
      const neighbors = grid.query(boxA, clearance);

      for (const j of neighbors) {
        if (j <= i) continue;
        const boxB = currentBoxes[j];
        if (boxA.fixed && boxB.fixed) continue;

        if (checkAABBCollision(boxA, boxB, clearance)) {
          hadCollision = true;
          const targetIdx = boxB.fixed && !boxA.fixed ? i : j;
          const targetBox = currentBoxes[targetIdx];
          const anchorBox = targetIdx === j ? boxA : boxB;

          const candMoves: Array<{ x: number; y: number; dist: number }> = [
            {
              x: targetBox.x,
              y: anchorBox.y + anchorBox.height + clearance,
              dist: Math.abs(anchorBox.y + anchorBox.height + clearance - targetBox.y),
            },
            {
              x: anchorBox.x + anchorBox.width + clearance,
              y: targetBox.y,
              dist: Math.abs(anchorBox.x + anchorBox.width + clearance - targetBox.x),
            },
            {
              x: targetBox.x,
              y: anchorBox.y - targetBox.height - clearance,
              dist: Math.abs(anchorBox.y - targetBox.height - clearance - targetBox.y),
            },
            {
              x: anchorBox.x - targetBox.width - clearance,
              y: targetBox.y,
              dist: Math.abs(anchorBox.x - targetBox.width - clearance - targetBox.x),
            },
          ].filter((m) => m.x >= 20 && m.y >= 20);

          let nextX = targetBox.x;
          let nextY = anchorBox.y + anchorBox.height + clearance;

          if (candMoves.length > 0) {
            let bestMove = candMoves[0];
            let bestScore = Infinity;
            for (const m of candMoves) {
              const probe: LayoutBounds = {
                x: m.x,
                y: m.y,
                width: targetBox.width,
                height: targetBox.height,
              };
              let hitCount = 0;
              const probeNeighbors = grid.query(probe, clearance);
              for (const k of probeNeighbors) {
                if (k === targetIdx) continue;
                if (checkAABBCollision(probe, currentBoxes[k], clearance)) {
                  hitCount++;
                }
              }
              const score = hitCount * 100000 + m.dist;
              if (score < bestScore) {
                bestScore = score;
                bestMove = m;
              }
            }
            nextX = bestMove.x;
            nextY = bestMove.y;
          }

          grid.remove(targetIdx, targetBox, clearance);
          targetBox.x = nextX;
          targetBox.y = nextY;
          grid.insert(targetIdx, targetBox, clearance);
        }
      }
    }

    if (!hadCollision) {
      break;
    }
  }

  for (const b of currentBoxes) {
    resolved.set(b.id, { x: b.x, y: b.y });
  }

  return resolved;
}


/**
 * Validates layout geometry quality: checks for overlaps, negative offscreen coordinates, and clearance.
 */
export function validateSceneLayoutQuality(
  positions: Map<string, LayoutPoint>,
  bounds: LayoutBounds,
  entityDimensions?: Map<string, { width: number; height: number }>,
  minSeparation = 16,
): LayoutQualityReport {
  const issues: string[] = [];
  let overlapCount = 0;
  const entries = Array.from(positions.entries());

  for (let i = 0; i < entries.length; i++) {
    const [idA, posA] = entries[i];
    const dimA = entityDimensions?.get(idA) ?? { width: 60, height: 60 };
    const boxA: LayoutBounds = {
      x: posA.x,
      y: posA.y,
      width: dimA.width,
      height: dimA.height,
    };

    for (let j = i + 1; j < entries.length; j++) {
      const [idB, posB] = entries[j];
      const dimB = entityDimensions?.get(idB) ?? { width: 60, height: 60 };
      const boxB: LayoutBounds = {
        x: posB.x,
        y: posB.y,
        width: dimB.width,
        height: dimB.height,
      };

      if (checkAABBCollision(boxA, boxB, minSeparation)) {
        overlapCount++;
        issues.push(`Collision detected between entity '${idA}' and '${idB}'`);
      }
    }
  }

  const offscreenCount = entries.filter(([_, p]) => p.x < 0 || p.y < 0).length;
  if (offscreenCount > 0) {
    issues.push(`${offscreenCount} entities positioned at negative coordinates.`);
  }

  return {
    isValid: overlapCount === 0 && offscreenCount === 0,
    overlapCount,
    edgeCrossingCount: 0,
    offscreenCount,
    issues,
  };
}
