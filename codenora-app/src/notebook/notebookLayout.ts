import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { NotebookBlock } from "./notebookTypes";
import { getEstimatedBlockHeight } from "./notebookUtils";

type Rect = { x: number; y: number; width: number; height: number };

export function blockBounds(block: NotebookBlock): Rect {
  return {
    x: block.x,
    y: block.y,
    width: block.width,
    height: getEstimatedBlockHeight(block),
  };
}

// offsetHeight is in scene units even when the notebook stage is scaled.
export function visibleBlockBounds(
  blocks: readonly NotebookBlock[],
  layer: Element | null | undefined,
): Rect[] {
  if (!layer) {
    return blocks.map(blockBounds);
  }
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const boxes: Rect[] = [];
  layer.querySelectorAll<HTMLElement>("[data-notebook-block]").forEach((el) => {
    const block = byId.get(el.dataset.notebookBlock!);
    if (block) {
      boxes.push({
        x: block.x,
        y: block.y,
        width: el.offsetWidth || block.width,
        height: el.offsetHeight || getEstimatedBlockHeight(block),
      });
    }
  });
  return boxes;
}

export function pageBounds(blocks: readonly NotebookBlock[], width: number) {
  const first = blockBounds(blocks[0]);
  const bounds = blocks.reduce((box, block) => {
    const next = blockBounds(block);
    const x = Math.min(box.x, next.x);
    const y = Math.min(box.y, next.y);
    return {
      x, y,
      width: Math.max(box.x + box.width, next.x + next.width) - x,
      height: Math.max(box.y + box.height, next.y + next.height) - y,
    };
  }, first);
  // Open at the first readable note when an overview would make text too small.
  return bounds.width > width * 1.5 || bounds.height > 1100 ? first : bounds;
}

export function revealNotebookArea(
  api: ExcalidrawImperativeAPI,
  target: Rect,
  options: { guided?:boolean; approaches?:boolean; outline?: boolean; panel?: boolean; force?: boolean } = {},
) {
  const view = api.getAppState();
  const compact = view.width <= 980;
  const margin = compact ? 16 : 60;
  const offsets = {
    top: compact ? (options.guided ? 152 : 76) : 64,
    bottom: compact ? (options.approaches ? 168 : 132) : 84,
    left: options.outline && !compact ? 320 : margin,
    right: options.panel && !compact ? 396 : margin,
  };
  const z = view.zoom.value;
  const x = (target.x + view.scrollX) * z;
  const y = (target.y + view.scrollY) * z;
  if (!options.force && x >= offsets.left && y >= offsets.top &&
      x + target.width * z <= view.width - offsets.right &&
      y + target.height * z <= view.height - offsets.bottom) return;
  const fits = target.width * z <= view.width - offsets.left - offsets.right &&
    target.height * z <= view.height - offsets.top - offsets.bottom;
  api.setViewport({
    target, offsets,
    fit: !options.force && fits ? "none" : "scale-down",
  });
}
