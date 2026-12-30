import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { blockBounds } from "./notebookLayout";

import type { NotebookBlock } from "./notebookTypes";

type Rect = { x: number; y: number; width: number; height: number };
export type LessonLayout = Rect & {
  placement: "attached" | "floating";
  minimized: boolean;
  automaticFor?: "narrow" | "wide";
};

function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

export function linkedCodeArea(
  card: Rect,
  code: Rect,
  width: number,
  height: number,
) {
  const combined = union(card, code);
  const compact = width <= 980;
  // Below this scale the explanation and source are easier to read inline.
  return combined.width * 0.75 <= width - (compact ? 32 : 120) &&
    combined.height * 0.75 <= height - (compact ? 270 : 184)
    ? combined
    : null;
}

export function placeLesson(
  anchor: Rect,
  occupied: Rect[],
  narrow: boolean,
): LessonLayout {
  const width = narrow ? 340 : 390;
  const height = 340;
  const gap = 32;
  const right = { x: anchor.x + anchor.width + gap, y: anchor.y };
  const below = { x: anchor.x, y: anchor.y + anchor.height + gap };
  const above = { x: anchor.x, y: anchor.y - height - gap };
  const left = { x: anchor.x - width - gap, y: anchor.y };
  const maxRight = occupied.reduce(
    (m, r) => Math.max(m, r.x + r.width),
    anchor.x + anchor.width,
  );
  const maxBottom = occupied.reduce(
    (m, r) => Math.max(m, r.y + r.height),
    anchor.y + anchor.height,
  );
  const choices = [
    ...(narrow ? [below, above, right, left] : [right, left, below, above]),
    ...occupied
      .map((r) => ({ x: r.x + r.width + gap, y: anchor.y }))
      .sort((a, b) => a.x - b.x),
    { x: maxRight + gap, y: anchor.y },
    { x: anchor.x, y: maxBottom + gap },
  ];
  const point = choices.find(({ x, y }) =>
    occupied.every(
      (r) =>
        x >= r.x + r.width + gap ||
        y >= r.y + r.height + gap ||
        x + width + gap <= r.x ||
        y + height + gap <= r.y,
    ),
  ) ?? { x: maxRight + gap, y: anchor.y };
  return {
    ...point,
    width,
    height,
    placement: "attached",
    minimized: false,
    automaticFor: narrow ? "narrow" : "wide",
  };
}

export function lessonArea(
  api: ExcalidrawImperativeAPI,
  blocks: readonly NotebookBlock[],
  saved?: LessonLayout,
) {
  const view = api.getAppState();
  const scene = api.getSceneElements();
  const structures = scene.filter((el) => el.customData?.dsaKind);
  const anchor = structures.length
    ? structures.reduce<Rect>(union, structures[0])
    : blocks.length
    ? blockBounds(blocks.find((b) => b.kind === "code") ?? blocks[0])
    : null;
  const narrow = view.width < 760;
  const allObstacles: Rect[] = [...structures, ...blocks.map(blockBounds)];
  const overlapsObstacle =
    saved?.automaticFor &&
    allObstacles.some(
      (r) =>
        saved.x < r.x + r.width &&
        saved.x + saved.width > r.x &&
        saved.y < r.y + r.height &&
        saved.y + saved.height > r.y,
    );
  const keepPosition =
    saved &&
    !overlapsObstacle &&
    (!saved.automaticFor ||
      saved.automaticFor === (narrow ? "narrow" : "wide"));
  const layout = keepPosition
    ? saved
    : placeLesson(
        anchor ?? {
          x: 80 / view.zoom.value - view.scrollX,
          y: 100 / view.zoom.value - view.scrollY,
          width: 0,
          height: 0,
        },
        [...scene, ...blocks.map(blockBounds)],
        narrow,
      );
  const bounds = {
    x: layout.x,
    y: layout.y,
    width: layout.width,
    height: layout.height,
  };
  const combined = anchor ? union(anchor, bounds) : bounds;
  // Frame the most recent problem and its heading alongside the first explanation.
  const problem = [...blocks].reverse().find((b) => b.kind === "problem");
  if (problem && view.width > 980) {
    const heading = blocks.find(
      (b) =>
        b.kind === "heading" &&
        b.x === problem.x &&
        b.y < problem.y &&
        problem.y - b.y <= 100,
    );
    const notes = heading
      ? union(blockBounds(heading), blockBounds(problem))
      : blockBounds(problem);
    const withProblem = union(combined, notes);
    if (
      withProblem.width * 0.75 <= view.width - 120 &&
      withProblem.height * 0.75 <= view.height - 184
    ) {
      return { layout, target: withProblem };
    }
  }
  // Include nearby code when it can share the viewport at a readable scale.
  const code = blocks.find((block) => block.kind === "code");
  if (code && view.width > 980) {
    const withCode = union(combined, blockBounds(code));
    if (
      withCode.width * 0.75 <= view.width - 120 &&
      withCode.height * 0.75 <= view.height - 184
    ) {
      return { layout, target: withCode };
    }
  }
  // Keep a distant, manually placed card readable instead of zooming out across the whole page.
  const target =
    combined.width > view.width * 1.6 || combined.height > view.height * 1.6
      ? bounds
      : combined;
  return { layout, target };
}
