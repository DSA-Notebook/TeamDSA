import {
  estimateNotebookBlockHeight as height,
  type NotebookBlock,
  type SectionBlock,
} from "./notebookBlockModel";

export type LayoutPreset = "grid" | "teaching";
export type Bounds = { x: number; y: number; width: number; height: number };
const gap = 32;
export function inside(item: Bounds, box: Bounds) {
  const x = item.x + item.width / 2,
    y = item.y + item.height / 2;
  return (
    x >= box.x &&
    y >= box.y &&
    x <= box.x + box.width &&
    y <= box.y + box.height
  );
}
function overlaps(a: Bounds, b: Bounds) {
  return (
    a.x < b.x + b.width + gap &&
    b.x < a.x + a.width + gap &&
    a.y < b.y + b.height + gap &&
    b.y < a.y + a.height + gap
  );
}

// Sections form a single packing unit. Keep a bundle anchored when it owns
// a locked note or a drawing, whose coordinates live outside the note layer.
export function arrangeWorkspace(
  blocks: readonly NotebookBlock[],
  preset: LayoutPreset,
  obstacles: Bounds[] = [],
  measured: Record<string, number> = {},
) {
  const size = (b: NotebookBlock) =>
    Math.max(
      height(b),
      measured[b.id] ?? 0,
      b.kind === "section" ? b.height : 0,
    );
  const box = (b: NotebookBlock) => ({ ...b, height: size(b) });
  const claimed = new Set<string>();
  const sections = blocks.filter(
    (b): b is SectionBlock => b.kind === "section",
  );
  const units = sections.map((section) => {
    const children = blocks.filter(
      (b) =>
        b.kind !== "section" && !claimed.has(b.id) && inside(box(b), section),
    );
    children.forEach((b) => claimed.add(b.id));
    return { root: section as NotebookBlock, children };
  });
  for (const b of blocks)
    if (b.kind !== "section" && !claimed.has(b.id))
      units.push({ root: b, children: [] });
  const fixed = [...obstacles];
  const movable = units.filter(({ root, children }) => {
    if (
      root.locked ||
      children.some((b) => b.locked) ||
      (root.kind === "section" && obstacles.some((o) => inside(o, root)))
    ) {
      fixed.push(...[root, ...children].map(box));
      return false;
    }
    return true;
  });
  const rank = (b: NotebookBlock) => {
    const index = [
      "heading",
      "problem",
      "section",
      "code",
      "checkpoint",
      "comparison",
      "divider",
    ].indexOf(b.kind);
    return index < 0 ? 8 : index;
  };
  const order = (a: NotebookBlock, b: NotebookBlock) => a.y - b.y || a.x - b.x;
  movable.sort((a, b) =>
    preset === "grid"
      ? order(a.root, b.root)
      : rank(a.root) - rank(b.root) || order(a.root, b.root),
  );
  // Keep every heading with its following problem. Reserve room for both
  // before choosing a column, even if a fixed diagram blocks one column.
  const pairs = new Map<string, NotebookBlock>();
  const paired = new Set<string>();
  for (const { root } of movable) {
    if (root.kind !== "heading") continue;
    const match = movable.find(
      ({ root: b }) =>
        b.kind === "problem" &&
        !paired.has(b.id) &&
        (b.title === root.text ||
          (b.x === root.x && b.y >= root.y && b.y <= root.y + size(root) + 80)),
    );
    if (match) {
      pairs.set(root.id, match.root);
      paired.add(match.root.id);
    }
  }
  const placed = new Map<string, NotebookBlock>();
  const stride = Math.max(420, ...blocks.map((b) => b.width + 40)) + gap;
  const bottom = [80, 80];
  for (const { root, children } of movable) {
    if (paired.has(root.id)) continue;
    const prompt = pairs.get(root.id);
    const col =
      preset === "grid"
        ? bottom[0] <= bottom[1]
          ? 0
          : 1
        : ["code", "checkpoint", "section", "comparison"].includes(root.kind)
        ? 1
        : 0;
    const x = 72 + col * stride;
    let h = size(root),
      w = root.width;
    if (prompt) {
      w = Math.max(w, prompt.width);
      h += size(prompt) + 16;
    }
    if (root.kind === "section" && children.length) {
      w = Math.max(w, ...children.map((b) => b.width + 40));
      h = Math.max(
        root.height,
        64 + children.reduce((n, b) => n + size(b) + gap, 0),
      );
    }
    const area = { x, y: bottom[col], width: w, height: h };
    for (;;) {
      const hit = fixed.find((b) => overlaps(area, b));
      if (!hit) break;
      area.y = hit.y + hit.height + gap;
    }
    bottom[col] = area.y + h + gap;
    if (prompt)
      placed.set(prompt.id, { ...prompt, x, y: area.y + size(root) + 16 });
    placed.set(root.id, {
      ...root,
      x,
      y: area.y,
      ...(root.kind === "section" ? { width: w, height: h } : {}),
    });
    let y = area.y + 56;
    for (const child of children.sort(order)) {
      placed.set(child.id, { ...child, x: x + 20, y });
      y += size(child) + gap;
    }
  }
  return blocks.map((b) => placed.get(b.id) ?? b);
}

export function restoreLayout(
  blocks: NotebookBlock[],
  before: NotebookBlock[],
) {
  const original = new Map(before.map((b) => [b.id, b]));
  return blocks.map((b) => {
    const old = original.get(b.id);
    if (!old || b.locked) return b;
    return {
      ...b,
      x: old.x,
      y: old.y,
      ...(b.kind === "section" && old.kind === "section"
        ? { width: old.width, height: old.height }
        : {}),
    };
  });
}
