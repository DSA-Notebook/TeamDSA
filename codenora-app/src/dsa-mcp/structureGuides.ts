import {
  newArrowElement,
  newElement,
  newTextElement,
} from "@excalidraw/element";
import { pointFrom, type LocalPoint } from "@excalidraw/math";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import type {
  DsaStructure,
  DsaNotebookState,
  DsaWindow,
  ArrayStructure,
} from "../../../server/dsa/dsaStateModel";
import { treeInfo, lostNodes } from "../../../server/dsa/structureGuides";

type Box = { x: number; y: number; width: number; height: number };
const tones = {
  blue: ["#1d4ed8", "#eff6ff"],
  green: ["#047857", "#ecfdf5"],
  red: ["#b91c1c", "#fef2f2"],
  slate: ["#475569", "#f1f5f9"],
  amber: ["#92400e", "#fffbeb"],
};
type Tone = keyof typeof tones;
const short = (v: unknown, n = 20) =>
  String(v).length > n ? String(v).slice(0, n - 1) + "…" : String(v);
export function rangeLabel(
  array: ArrayStructure,
  w: DsaWindow,
  lo: number,
  hi: number,
) {
  const slice = array.elements.slice(lo, hi + 1);
  const sum = slice.every((e) => typeof e.value === "number")
    ? slice.reduce((n, e) => n + Number(e.value), 0)
    : null;
  return (
    (w.label || "window") +
    " [" +
    lo +
    ".." +
    hi +
    "]" +
    (sum === null
      ? " · " + slice.length + " items"
      : " · sum " + Number(sum.toPrecision(12)))
  );
}
export function renderGuide(
  s: DsaStructure,
  state: DsaNotebookState,
  x: number,
  y: number,
  cells: Map<string, Box>,
  size: Box,
) {
  const out: ExcalidrawElement[] = [];
  const data = (key: string) => ({
    isDsaMcp: true,
    dsaStructureId: s.id,
    dsaKind: "study_guide",
    dsaKey: "guide:" + s.id + ":" + key,
  });
  function label(
    key: string,
    text: string,
    left: number,
    top: number,
    tone: Tone = "slate",
    width = 0,
    fontSize = 12,
  ) {
    const [ink, bg] = tones[tone];
    const el = newTextElement({
      text,
      x: left + 7,
      y: top + 4,
      fontSize,
      locked: true,
      fontFamily: 3,
      textAlign: "left",
      verticalAlign: "top",
      autoResize: true,
      strokeColor: ink,
      customData: data(key),
    });
    out.push(
      newElement({
        type: "rectangle",
        locked: true,
        x: left,
        y: top,
        width: Math.max(width, el.width + 14),
        height: Math.max(22, el.height + 8),
        strokeColor: "transparent",
        backgroundColor: bg,
        fillStyle: "solid",
        roughness: 0,
        roundness: { type: 3 },
        customData: data(key + ":bg"),
      }),
      el,
    );
  }
  function line(key: string, points: number[][], arrow = true) {
    const [a, b] = points[0];
    out.push(
      newArrowElement({
        type: "arrow",
        locked: true,
        x: a,
        y: b,
        width: 1,
        height: 1,
        points: points.map(([px, py]) => pointFrom<LocalPoint>(px - a, py - b)),
        startArrowhead: null,
        endArrowhead: arrow ? "arrow" : null,
        strokeColor: arrow ? "#4f46e5" : "#94a3b8",
        strokeWidth: arrow ? 2 : 1,
        roughness: 0,
        customData: data(key),
      }),
    );
  }
  if (s.kind === "tree") {
    const info = treeInfo(s);
    if (s.variant === "bst")
      label(
        "bst",
        info.invalid.size ? "BST · FAIL" : "BST · PASS",
        x,
        y - 29,
        info.invalid.size ? "red" : "green",
      );
    if (s.showMetrics)
      label(
        "legend",
        "d depth · h height",
        x + (s.variant === "bst" ? 106 : 0),
        y - 29,
      );
    if (s.showMetrics)
      for (const [id, d] of info.depths) {
        const box = cells.get(id);
        if (box)
          label(
            "metrics:" + id,
            "d" + d + " · h" + info.heights.get(id),
            box.x - 2,
            box.y + box.height + 3,
            "slate",
            0,
            11,
          );
      }
  }
  if (s.kind === "linked_list") {
    const lost = lostNodes(state, s);
    for (const id of lost) {
      const box = cells.get(id);
      if (box)
        label(
          "lost:" + id,
          "Unreachable",
          box.x,
          box.y + box.height + 26,
          "red",
          0,
          11,
        );
    }
    const r = s.relink;
    if (r)
      label(
        "relink",
        "[" +
          r.index +
          "].next   " +
          (r.before === null ? "null" : "[" + r.before + "]") +
          " → " +
          (r.after === null ? "null" : "[" + r.after + "]"),
        x,
        y + 124,
        "blue",
      );
  }
  if (s.kind === "queue" || s.kind === "stack") {
    if (s.lastAction)
      label(
        "last",
        short(s.lastAction, 27),
        x,
        y + (s.kind === "stack" ? size.height - 20 : 118),
        "blue",
      );
    for (const item of s.items) {
      const box = cells.get(item.elementId);
      if (box && item.arrayIndex !== undefined)
        label(
          "source:" + item.elementId,
          "a[" + item.arrayIndex + "]",
          box.x + (s.kind === "stack" ? 76 : 8),
          box.y + (s.kind === "stack" ? 11 : 36),
          "slate",
          0,
          11,
        );
    }
  }
  if (s.kind === "hashmap" && s.feedback) {
    const f = s.feedback;
    const msg =
      f.kind === "update"
        ? short(f.before, 8) + " → " + short(f.after, 8)
        : f.kind === "hit"
        ? "Found" + (s.variant === "map" ? " · " + short(f.after, 10) : "")
        : "Miss";
    const bottom = s.entries.reduce((max, e) => {
      const b = cells.get(e.entryId);
      return b ? Math.max(max, b.y + b.height) : max;
    }, y + 36);
    label(
      "lookup",
      short(f.key, 10) + "   " + msg,
      x,
      bottom + 10,
      f.kind === "miss" ? "amber" : f.kind === "hit" ? "green" : "blue",
    );
  }
  if (s.kind === "graph" && s.guide?.showTable) {
    const left = x + size.width - 284;
    label("cols", "Node    Dist  Parent   State", left, y - 30, "slate", 280);
    Object.values(s.nodes).forEach((node, i) => {
      const v = s.guide!.vertices[node.nodeId];
      const name = short(node.label, 7).padEnd(8);
      const parent = v?.parent ? s.nodes[v.parent]?.label ?? "—" : "—";
      label(
        "row:" + node.nodeId,
        name +
          short(v?.distance ?? "∞", 5).padEnd(6) +
          short(parent, 8).padEnd(9) +
          (v?.state ?? "unvisited"),
        left,
        y + i * 29,
        v?.state === "processed"
          ? "green"
          : v?.state === "discovered"
          ? "blue"
          : "slate",
        280,
      );
    });
    if (s.guide.route.length)
      label(
        "route",
        s.guide.routeKind === "cycle" ? "Cycle" : "Path",
        left,
        y + Object.keys(s.nodes).length * 29 + 2,
        s.guide.routeKind === "cycle" ? "red" : "green",
      );
  }
  if (s.kind === "dp_table" && s.guide) {
    const g = s.guide;
    if (g.meaning)
      label("meaning", g.meaning, x, y - (g.recurrence ? 116 : 86));
    if (g.recurrence) label("recurrence", g.recurrence, x, y - 86, "blue");
    const target =
      g.active && cells.get(s.cells[g.active.row]?.[g.active.col]?.elementId);
    if (target)
      for (const [i, ref] of (g.dependencies ?? []).entries()) {
        const b = cells.get(s.cells[ref.row]?.[ref.col]?.elementId);
        if (!b) continue;
        const dx = target.x - b.x,
          dy = target.y - b.y,
          l = Math.hypot(dx, dy);
        if (l)
          line("dep:" + i, [
            [
              b.x + b.width / 2 + (dx / l) * 13,
              b.y + b.height / 2 + (dy / l) * 13,
            ],
            [
              target.x + target.width / 2 - (dx / l) * 13,
              target.y + target.height / 2 - (dy / l) * 13,
            ],
          ]);
      }
  }
  if (s.kind === "call_stack" && s.showTree !== false) {
    const calls =
      s.calls ??
      s.frames.map((f, depth) => ({
        ...f,
        depth,
        duplicate: false,
        memoized: false,
      }));
    if (!calls.length) return out;
    const left = x + 264;
    label("title", "Recursion tree", left, y - 34, "slate", 244);
    const parents: number[] = [];
    calls.forEach((call, i) => {
      const row = y + i * 34,
        indent = left + call.depth * 20;
      if (call.depth > 0 && parents[call.depth - 1] !== undefined)
        line(
          "branch:" + i,
          [
            [indent - 12, parents[call.depth - 1] + 23],
            [indent - 12, row + 11],
            [indent - 2, row + 11],
          ],
          false,
        );
      parents[call.depth] = row;
      const result =
        call.status === "returned"
          ? " → " +
            (call.returnValue === undefined
              ? "done"
              : short(call.returnValue, 10))
          : call.status === "active"
          ? " · active"
          : "";
      const mark = call.memoized
        ? " · memoized"
        : call.duplicate
        ? " · repeated"
        : "";
      label(
        "call:" + i,
        short(call.fnName, 12) +
          "(" +
          short(call.argsSummary, 16) +
          ")" +
          result +
          mark,
        indent,
        row,
        call.status === "active"
          ? "blue"
          : call.status === "returned"
          ? "green"
          : "slate",
      );
    });
  }
  return out;
}
