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
  options: { approaches?:boolean; outline?: boolean; panel?: boolean; force?: boolean } = {},
) {
  const view = api.getAppState();
  const compact = view.width <= 980;
  const margin = compact ? 16 : 60;
  const offsets = {
    top: compact ? 150 : 84,
    bottom: compact ? (options.approaches ? 164 : 120) : 100,
    left: options.outline && !compact ? 386 : margin,
    right: options.panel && !compact ? 450 : margin,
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
