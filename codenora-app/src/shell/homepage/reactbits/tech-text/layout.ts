import { safeMeasure } from "./types";

import type { Art, Glyph, Settings, Shape, Word } from "./types";

export const setFont = (
  target: CanvasRenderingContext2D,
  s: Settings,
  fontFor: (s: Settings, size: number) => string,
  size: number,
) => {
  target.font = fontFor(s, size);
  if ("letterSpacing" in target) {
    (target as any).letterSpacing = `${s.letterSpacing * size}px`;
  }
  target.textAlign = "left";
  target.textBaseline = "alphabetic";
};

export const createSprite = (
  doc: Document,
  s: Settings,
  view: Word,
  glyph: Shape,
  stroke: boolean,
  ink: string,
  dpr: number,
  fontFor: (s: Settings, size: number) => string,
  invalidateLayout: () => void,
): Art => {
  const pad = Math.ceil(s.strokeWidth * 2 + 4);
  const left = glyph.box.x1 - pad;
  const top = glyph.box.y1 - pad;
  const w = Math.max(1, glyph.box.x2 - glyph.box.x1 + pad * 2);
  const h = Math.max(1, glyph.box.y2 - glyph.box.y1 + pad * 2);
  const image = doc.createElement("canvas");
  image.addEventListener("contextrestored", invalidateLayout);
  image.width = Math.max(1, Math.ceil(w * dpr));
  image.height = Math.max(1, Math.ceil(h * dpr));
  const c = image.getContext("2d");
  if (!c) {
    return { image, left, top };
  }
  c.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
  setFont(c, s, fontFor, view.size);
  if (stroke) {
    c.lineJoin = "round";
    c.lineWidth = s.strokeWidth * 2;
    c.lineCap = "butt";
    c.strokeStyle = ink;
    if (s.lineStyle !== "solid" && typeof c.setLineDash === "function") {
      c.setLineDash([Math.max(1, s.dashLength), Math.max(1, s.dashGap)]);
    }
    c.strokeText(glyph.char, glyph.x, view.baseline);
    if (typeof c.setLineDash === "function") {
      c.setLineDash([]);
    }
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = "#000000";
    c.fillText(glyph.char, glyph.x, view.baseline);
    c.globalCompositeOperation = "source-over";
  } else {
    c.fillStyle = ink;
    c.fillText(glyph.char, glyph.x, view.baseline);
  }
  return { image, left, top };
};

export const buildWordLayout = (
  doc: Document,
  probe: CanvasRenderingContext2D,
  s: Settings,
  ink: string,
  width: number,
  height: number,
  dpr: number,
  previous: Glyph[],
  fontFor: (s: Settings, size: number) => string,
  invalidateLayout: () => void,
): { word: Word; glyphs: Glyph[] } => {
  setFont(probe, s, fontFor, s.fontSize);
  let m = safeMeasure(probe, s.text, s.fontSize);
  const fit = Math.min(
    1,
    (width * 0.94) /
      Math.max(m.actualBoundingBoxLeft + m.actualBoundingBoxRight, 1),
    (height * 0.72) /
      Math.max(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, 1),
  );
  const size = Math.max(12, s.fontSize * fit);
  setFont(probe, s, fontFor, size);
  m = safeMeasure(probe, s.text, size);
  const inkWidth = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const inkHeight = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const margin = s.align === "left" ? 0 : width * 0.04;
  const start =
    s.align === "left"
      ? margin
      : s.align === "right"
      ? width - margin - inkWidth
      : (width - inkWidth) / 2;
  const x = start + m.actualBoundingBoxLeft;
  const baseline = (height - inkHeight) / 2 + m.actualBoundingBoxAscent;
  const xHeight =
    baseline - safeMeasure(probe, "x", size).actualBoundingBoxAscent;
  const capHeight =
    baseline - safeMeasure(probe, "H", size).actualBoundingBoxAscent;
  const ascender =
    baseline - safeMeasure(probe, "d", size).actualBoundingBoxAscent;
  const descender =
    baseline + safeMeasure(probe, "p", size).actualBoundingBoxDescent;
  const top = baseline - m.actualBoundingBoxAscent;
  const bottom = baseline + m.actualBoundingBoxDescent;
  const inkTop = Math.min(top, capHeight) - 2;
  const inkBottom = Math.max(bottom, baseline) + 2;
  const word: Word = {
    size,
    baseline,
    left: x - m.actualBoundingBoxLeft,
    right: x + m.actualBoundingBoxRight,
    top,
    bottom,
    lines: [
      { y: baseline, label: "baseline" },
      { y: xHeight, label: "x-height" },
      { y: capHeight, label: "cap height" },
      ...(capHeight - ascender > Math.max(11, size * 0.06)
        ? [{ y: ascender, label: "ascender" }]
        : []),
      { y: descender, label: "descender" },
    ],
    bands: [
      { y0: xHeight, y1: baseline, up: true, order: 0 },
      { y0: capHeight, y1: xHeight, up: true, order: 1 },
      { y0: inkTop, y1: capHeight, up: true, order: 2 },
      { y0: baseline, y1: inkBottom, up: false, order: 1 },
    ].filter((band) => band.y1 - band.y0 > 0.5),
  };

  const chars = Array.from(s.text);
  const glyphs: Glyph[] = [];
  let prefix = "";
  chars.forEach((char, i) => {
    prefix += char;
    const own = safeMeasure(probe, char, size);
    const pref = safeMeasure(probe, prefix, size);
    const gx = x + pref.width - own.width;
    if (!char.trim()) {
      return;
    }
    const base: Shape = {
      char,
      x: gx,
      box: {
        x1: gx - own.actualBoundingBoxLeft,
        y1: baseline - own.actualBoundingBoxAscent,
        x2: gx + own.actualBoundingBoxRight,
        y2: baseline + own.actualBoundingBoxDescent,
      },
    };
    const kept = previous[glyphs.length];
    const sameGlyph = kept?.char === char && kept.index === i;
    glyphs.push({
      ...base,
      offset: sameGlyph ? kept.offset : { x: 0, y: 0 },
      velocity: sameGlyph ? kept.velocity : { x: 0, y: 0 },
      outline: sameGlyph ? kept.outline : 0,
      shown: sameGlyph ? kept.shown : 1,
      cells: null,
      assembled: 0,
      index: i,
      fill: createSprite(
        doc,
        s,
        word,
        base,
        false,
        ink,
        dpr,
        fontFor,
        invalidateLayout,
      ),
      dashes: createSprite(
        doc,
        s,
        word,
        base,
        true,
        ink,
        dpr,
        fontFor,
        invalidateLayout,
      ),
    });
  });

  return { word, glyphs };
};

export const findGlyphAt = (
  word: Word | null,
  glyphs: Glyph[],
  x: number,
  y: number,
) => {
  if (!word || y < word.top - 24 || y > word.bottom + 24) {
    return -1;
  }
  let best = -1;
  let bestDistance = Infinity;
  glyphs.forEach((glyph, i) => {
    const x1 = glyph.box.x1 + glyph.offset.x;
    const x2 = glyph.box.x2 + glyph.offset.x;
    const d = x < x1 ? x1 - x : x > x2 ? x - x2 : 0;
    if (d < bestDistance) {
      bestDistance = d;
      best = i;
    }
  });
  return bestDistance < 28 ? best : -1;
};
