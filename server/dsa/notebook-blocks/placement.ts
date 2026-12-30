import type { NotebookBlock } from "./types";

// ============================================================================
// Pure Placement & AI-Safe MCP Helpers
// ============================================================================

export function cloneBlocks<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function makeNotebookBlockId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export interface NotebookPlacementContext {
  obstacles?: Array<{ x: number; y: number; width: number; height: number }>;
  measured?: Record<string, number>;
  reserveDiagramZone?: boolean;
}

export const DEFAULT_DIAGRAM_ZONE = {
  x: 60,
  y: 80,
  width: 760,
  height: 520,
};

export function estimateWrappedLines(
  text: string,
  width: number,
  charWidth = 7.2,
  horizontalPadding = 24,
): number {
  const usable = Math.max(80, width - horizontalPadding);
  const charsPerLine = Math.max(12, Math.floor(usable / charWidth));
  if (!text) {
    return 1;
  }
  return text
    .split("\n")
    .reduce(
      (sum, line) => sum + Math.max(1, Math.ceil(line.length / charsPerLine)),
      0,
    );
}

export function estimateNotebookBlockHeight(block: NotebookBlock): number {
  if (block.collapsed) {
    return 44;
  }
  if (block.kind === "section") {
    return Math.max(120, block.height);
  }
  if (block.height && block.height > 0) {
    return block.height;
  }
  switch (block.kind) {
    case "heading": {
      const charW = block.level === 1 ? 15.5 : block.level === 2 ? 12 : 9.5;
      const lineH = block.level === 1 ? 34 : block.level === 2 ? 28 : 22;
      const rows = estimateWrappedLines(block.text, block.width, charW, 12);
      return Math.max(lineH + 14, rows * lineH + 14);
    }
    case "richtext": {
      const rows = estimateWrappedLines(block.content, block.width, 7.4, 16);
      return Math.max(64, rows * 24 + 28);
    }
    case "sticky": {
      const rows = estimateWrappedLines(block.content, block.width, 7.0, 22);
      return Math.max(168, rows * 20 + 56);
    }
    case "code": {
      const lines = block.code.split("\n").length;
      return Math.max(130, lines * 21 + 56);
    }
    case "checklist": {
      const rows = block.items.reduce(
        (sum, it) =>
          sum + estimateWrappedLines(it.text, block.width - 54, 7.0, 0),
        0,
      );
      return Math.max(96, 56 + rows * 30 + 40);
    }
    case "divider":
      return 28;
    case "problem": {
      const stmtRows = estimateWrappedLines(
        block.statement,
        block.width,
        6.8,
        28,
      );
      const tagRows =
        block.tags.length > 0
          ? Math.max(
              1,
              Math.ceil(
                block.tags.join("   ").length /
                  Math.max(24, (block.width - 28) / 7),
              ),
            )
          : 0;
      const examplesH = block.examples.reduce((sum, ex) => {
        const inRows = estimateWrappedLines(ex.input, block.width - 96, 6.8, 0);
        const outRows = estimateWrappedLines(
          ex.output,
          block.width - 96,
          6.8,
          0,
        );
        const expRows = ex.explanation
          ? estimateWrappedLines(ex.explanation, block.width - 48, 6.6, 0)
          : 0;
        return sum + 68 + (inRows + outRows) * 18 + expRows * 17;
      }, 0);
      const constraintsH = block.constraintsCollapsed
        ? 30
        : 34 +
          block.constraints.reduce(
            (sum, c) =>
              sum + estimateWrappedLines(c, block.width - 48, 6.8, 0) * 19,
            0,
          );
      return Math.max(
        212 +
          block.examples.length * 104 +
          (block.constraintsCollapsed
            ? 32
            : block.constraints.length * 24 + 36),
        92 + tagRows * 24 + stmtRows * 20 + examplesH + constraintsH,
      );
    }
    case "comparison":
      return 462;
    case "checkpoint":
      return 320;
  }
}

function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
  pad = 16,
): boolean {
  return (
    a.x < b.x + b.w + pad &&
    a.x + a.w + pad > b.x &&
    a.y < b.y + b.h + pad &&
    a.y + a.h + pad > b.y
  );
}

export function findOpenNotebookPosition(
  existing: readonly NotebookBlock[],
  width: number,
  height: number,
  nearBlockId?: string,
  context?: NotebookPlacementContext,
): { x: number; y: number } {
  const blockObstacles = existing
    .filter((b) => b.kind !== "section" || nearBlockId !== b.id)
    .map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      w: b.width,
      h: Math.max(
        estimateNotebookBlockHeight(b),
        context?.measured?.[b.id] ?? 0,
      ),
    }));

  const extraObstacles: Array<{
    id?: string;
    x: number;
    y: number;
    w: number;
    h: number;
  }> = [
    ...(context?.obstacles ?? []).map((o) => ({
      x: o.x,
      y: o.y,
      w: o.width,
      h: o.height,
    })),
  ];
  if (context?.reserveDiagramZone) {
    extraObstacles.push({
      x: DEFAULT_DIAGRAM_ZONE.x,
      y: DEFAULT_DIAGRAM_ZONE.y,
      w: DEFAULT_DIAGRAM_ZONE.width,
      h: DEFAULT_DIAGRAM_ZONE.height,
    });
  }

  const obstacles = [...blockObstacles, ...extraObstacles];

  const isFree = (x: number, y: number, ignoreSectionIds?: Set<string>) =>
    !obstacles.some((o) => {
      if (o.id && ignoreSectionIds?.has(o.id)) {
        return false;
      }
      return rectsOverlap({ x, y, w: width, h: height }, o, 24);
    });

  if (nearBlockId) {
    const anchor = existing.find((b) => b.id === nearBlockId);
    if (anchor) {
      const anchorH = Math.max(
        estimateNotebookBlockHeight(anchor),
        context?.measured?.[anchor.id] ?? 0,
      );
      const sectionIds = new Set(
        existing.filter((b) => b.kind === "section").map((b) => b.id),
      );
      const candidates = [
        { x: anchor.x, y: anchor.y + anchorH + 28 },
        { x: anchor.x + anchor.width + 28, y: anchor.y },
        { x: anchor.x - width - 28, y: anchor.y },
      ];
      for (const c of candidates) {
        if (isFree(c.x, c.y, sectionIds)) {
          return { x: Math.round(c.x), y: Math.round(c.y) };
        }
      }
      const maxBelow = obstacles.reduce(
        (m, o) =>
          o.x < anchor.x + width + 24 && o.x + o.w + 24 > anchor.x
            ? Math.max(m, o.y + o.h)
            : m,
        anchor.y + anchorH,
      );
      return {
        x: Math.round(anchor.x),
        y: Math.round(maxBelow + 28),
      };
    }
  }

  // Prefer neatly stacking in an existing left-column note stack (e.g. problem sheet at x < 0)
  const leftBlocks = existing.filter((b) => b.kind !== "section" && b.x < 0);
  if (leftBlocks.length > 0) {
    const leftX = Math.min(...leftBlocks.map((b) => b.x));
    const maxColBottom = Math.max(
      ...leftBlocks.map(
        (b) =>
          b.y +
          Math.max(
            estimateNotebookBlockHeight(b),
            context?.measured?.[b.id] ?? 0,
          ),
      ),
    );
    const stackedY = Math.round(maxColBottom + 28);
    if (isFree(leftX, stackedY)) {
      return { x: Math.round(leftX), y: stackedY };
    }
    let tryY = stackedY;
    for (let i = 0; i < 12; i++) {
      tryY += 60;
      if (isFree(leftX, tryY)) {
        return { x: Math.round(leftX), y: Math.round(tryY) };
      }
    }
  }

  const startX = context?.reserveDiagramZone ? -480 : 100;
  let y = 100;
  if (obstacles.length === 0) {
    return { x: startX, y };
  }

  const maxRight = obstacles.reduce((m, o) => Math.max(m, o.x + o.w), 100);
  const candidateXs = [startX, Math.round(maxRight + 48)];
  for (let row = 0; row < 20; row++) {
    for (const cx of candidateXs) {
      if (isFree(cx, y)) {
        return { x: cx, y };
      }
    }
    y += 120;
  }
  const maxBottom = obstacles.reduce((m, o) => Math.max(m, o.y + o.h), 100);
  return { x: startX, y: Math.round(maxBottom + 48) };
}
