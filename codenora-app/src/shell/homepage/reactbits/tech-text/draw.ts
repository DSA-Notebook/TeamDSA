import {
  FALLOFF_STEPS,
  LABEL_FONT,
  clamp01,
  noise,
  signed,
  smoothstep,
} from "./types";

import type { Art, Cell, FrameState, Glyph, Settings, Word } from "./types";

export const falloff = (
  target: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  strength: number,
  softnessVal: number,
) => {
  const inner = Math.min(1, Math.max(0, 1 - softnessVal));
  const gradient = target.createRadialGradient(cx, cy, 0, cx, cy, radius);
  gradient.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
  if (inner > 0.995) {
    gradient.addColorStop(0.995, `rgba(0, 0, 0, ${strength})`);
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
    return gradient;
  }
  for (let i = 0; i <= FALLOFF_STEPS; i++) {
    const t = i / FALLOFF_STEPS;
    const eased = t * t * (3 - 2 * t);
    gradient.addColorStop(
      inner + (1 - inner) * t,
      `rgba(0, 0, 0, ${strength * (1 - eased)})`,
    );
  }
  return gradient;
};

export const blit = (
  target: CanvasRenderingContext2D,
  art: Art,
  dx: number,
  dy: number,
  originX: number,
  originY: number,
  dpr: number,
) => {
  target.drawImage(
    art.image,
    Math.round((art.left + dx) * dpr - originX),
    Math.round((art.top + dy) * dpr - originY),
  );
};

export const drawReveal = (
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  scratch: HTMLCanvasElement,
  scratchCtx: CanvasRenderingContext2D,
  glyphs: Glyph[],
  lens: { x: number; y: number },
  presence: number,
  dpr: number,
  s: Settings,
) => {
  const radius = s.reach * dpr;
  const cx = lens.x * dpr;
  const cy = lens.y * dpr;
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = falloff(ctx, cx, cy, radius, presence, s.softness);
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.globalCompositeOperation = "source-over";

  const x0 = Math.max(0, Math.floor(cx - radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const x1 = Math.min(canvas.width, Math.ceil(cx + radius));
  const y1 = Math.min(canvas.height, Math.ceil(cy + radius));
  if (x1 <= x0 || y1 <= y0) {
    return;
  }
  const w = x1 - x0;
  const h = y1 - y0;
  if (scratch.width < w || scratch.height < h) {
    scratch.width = Math.max(scratch.width, w);
    scratch.height = Math.max(scratch.height, h);
  }
  scratchCtx.setTransform(1, 0, 0, 1, 0, 0);
  scratchCtx.globalCompositeOperation = "source-over";
  scratchCtx.clearRect(0, 0, w, h);
  for (const glyph of glyphs) {
    blit(
      scratchCtx,
      glyph.dashes,
      glyph.offset.x,
      glyph.offset.y,
      x0,
      y0,
      dpr,
    );
  }
  scratchCtx.globalCompositeOperation = "destination-in";
  scratchCtx.fillStyle = falloff(
    scratchCtx,
    cx - x0,
    cy - y0,
    radius,
    1,
    s.softness,
  );
  scratchCtx.fillRect(0, 0, w, h);
  scratchCtx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = presence;
  ctx.drawImage(scratch, 0, 0, w, h, x0, y0, w, h);
  ctx.globalAlpha = 1;
};

export const crisp = (value: number, dpr: number) =>
  (Math.round(value * dpr) + 0.5) / dpr;

export const perimeterPoint = (
  frame: FrameState,
  distance: number,
  w: number,
  h: number,
): [number, number, number, number] => {
  let d = ((distance % (2 * (w + h))) + 2 * (w + h)) % (2 * (w + h));
  if (d < w) {
    return [frame.x1 + d, frame.y1, 0, -1];
  }
  d -= w;
  if (d < h) {
    return [frame.x2, frame.y1 + d, 1, 0];
  }
  d -= h;
  if (d < w) {
    return [frame.x2 - d, frame.y2, 0, 1];
  }
  d -= w;
  return [frame.x1, frame.y2 - d, -1, 0];
};

export const drawSpecks = (
  ctx: CanvasRenderingContext2D,
  frame: FrameState,
  pulse: number,
  s: Settings,
  a: number,
  accent: string,
) => {
  const w = frame.x2 - frame.x1;
  const h = frame.y2 - frame.y1;
  if (w < 2 || h < 2) {
    return;
  }
  const perimeter = 2 * (w + h);
  const seed = frame.index + 1;
  const grid = 3;
  ctx.fillStyle = accent;
  ctx.strokeStyle = accent;

  for (let k = 0; k < s.specks; k++) {
    const period = 0.5 + noise(seed, k, 11) * 1.2;
    const t = pulse / period + noise(seed, k, 17);
    const cycle = Math.floor(t);
    const life = t - cycle;
    if (life > 0.7) {
      continue;
    }
    const [px, py, nx, ny] = perimeterPoint(
      frame,
      noise(seed, k, cycle) * perimeter,
      w,
      h,
    );
    const pick = noise(seed, k, cycle, 2);
    const size =
      pick < 0.46
        ? 2
        : pick < 0.7
        ? 3
        : pick < 0.84
        ? 5
        : pick < 0.94
        ? 8
        : 11;
    const large = size >= 8;
    const out =
      (large ? 9 : 4) + Math.floor(noise(seed, k, cycle, 1) * 5) * grid;
    const x = frame.x1 + Math.round((px + nx * out - frame.x1) / grid) * grid;
    const y = frame.y1 + Math.round((py + ny * out - frame.y1) / grid) * grid;
    const tone = noise(seed, k, cycle, 3);
    const blink = life < 0.06 || (life > 0.32 && life < 0.36) ? 0.35 : 1;
    const alpha = a * (large ? 0.3 + 0.4 * tone : 0.3 + 0.6 * tone) * blink;
    const left = Math.round(x - size / 2);
    const top = Math.round(y - size / 2);
    ctx.globalAlpha = alpha;
    if (tone < 0.26 || (large && tone < 0.78)) {
      ctx.strokeRect(left + 0.5, top + 0.5, size, size);
      if (large && tone > 0.5) {
        ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
      }
    } else {
      ctx.fillRect(left, top, size, size);
    }
  }

  for (let j = 0; j < 2; j++) {
    const head = (pulse * 0.42 * s.speed + j * 0.5) * perimeter;
    for (let i = 0; i < 4; i++) {
      const [x, y] = perimeterPoint(frame, head - i * 6, w, h);
      const size = i === 0 ? 3 : 2;
      ctx.globalAlpha = a * [0.95, 0.55, 0.32, 0.16][i];
      ctx.fillRect(
        Math.round(x - size / 2),
        Math.round(y - size / 2),
        size,
        size,
      );
    }
  }
  ctx.globalAlpha = 1;
};

export const drawFrame = (
  ctx: CanvasRenderingContext2D,
  glyphs: Glyph[],
  frame: FrameState,
  pulse: number,
  dpr: number,
  s: Settings,
  accent: string,
) => {
  const glyph = glyphs[frame.index];
  if (!glyph || frame.alpha < 0.01) {
    return;
  }
  const a = frame.alpha;
  const x1 = crisp(frame.x1, dpr);
  const y1 = crisp(frame.y1, dpr);
  const x2 = crisp(frame.x2, dpr);
  const y2 = crisp(frame.y2, dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = accent;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1;

  const moved = Math.hypot(glyph.offset.x, glyph.offset.y);
  if (moved > 1) {
    const hx = (glyph.box.x1 + glyph.box.x2) / 2;
    const hy = (glyph.box.y1 + glyph.box.y2) / 2;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + glyph.offset.x, hy + glyph.offset.y);
    if (typeof ctx.setLineDash === "function") {
      ctx.setLineDash([3, 4]);
    }
    ctx.globalAlpha = 0.45 * a;
    ctx.stroke();
    if (typeof ctx.setLineDash === "function") {
      ctx.setLineDash([]);
    }
    ctx.beginPath();
    ctx.rect(Math.round(hx) - 2, Math.round(hy) - 2, 4, 4);
    ctx.globalAlpha = 0.7 * a;
    ctx.fill();
  }

  ctx.beginPath();
  ctx.rect(x1, y1, x2 - x1, y2 - y1);
  ctx.globalAlpha = 0.5 * a;
  ctx.stroke();

  ctx.beginPath();
  for (const [cx, cy] of [
    [x1, y1],
    [x2, y1],
    [x2, y2],
    [x1, y2],
  ]) {
    ctx.rect(Math.round(cx) - 2, Math.round(cy) - 2, 5, 5);
  }
  ctx.globalAlpha = 0.95 * a;
  ctx.fill();
  ctx.globalAlpha = 1;

  if (s.specks > 0) {
    drawSpecks(ctx, frame, pulse, s, a, accent);
  }

  if (!s.labels) {
    return;
  }
  ctx.font = LABEL_FONT;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.62 * a;
  const label =
    moved > 1
      ? `${signed(Math.round(glyph.offset.x))}, ${signed(
          Math.round(-glyph.offset.y),
        )}`
      : `${glyph.char}  ${Math.round(
          glyph.box.x2 - glyph.box.x1,
        )} × ${Math.round(glyph.box.y2 - glyph.box.y1)}`;
  ctx.fillText(label, Math.round(frame.x1), Math.round(frame.y1) - 7);
  ctx.globalAlpha = 1;
};

export const drawLines = (
  ctx: CanvasRenderingContext2D,
  width: number,
  dpr: number,
  s: Settings,
  view: Word,
  accent: string,
  alpha: number,
  growth: (k: number) => number,
) => {
  const pad = Math.max(12, view.size * 0.12);
  const x1 = Math.round(view.left - pad);
  const x2 = Math.round(view.right + pad);
  const room = width - x2 > x1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;
  ctx.lineWidth = 1;
  ctx.font = LABEL_FONT;
  ctx.textBaseline = "middle";
  ctx.textAlign = room ? "left" : "right";
  view.lines.forEach((line, k) => {
    const grow = growth(k);
    if (grow <= 0.001) {
      return;
    }
    const y = crisp(line.y, dpr);
    const end = x1 + (x2 - x1) * grow;
    ctx.globalAlpha = alpha * 0.4;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(end, y);
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillRect(x1 - 1, Math.round(line.y) - 1, 3, 3);
    ctx.fillRect(Math.round(end) - 1, Math.round(line.y) - 1, 3, 3);
    if (s.labels) {
      ctx.globalAlpha = alpha * 0.62 * smoothstep(0.7, 1, grow);
      ctx.fillText(line.label, room ? x2 + 8 : x1 - 8, Math.round(line.y));
    }
  });
  ctx.textAlign = "left";
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
};

export const ensureCells = (glyph: Glyph, view: Word, dpr: number): Cell[] => {
  if (glyph.cells) {
    return glyph.cells;
  }
  const art = glyph.fill;
  const size = Math.max(3, Math.round(view.size / 26));
  const w = art.image.width;
  const h = art.image.height;
  const source = art.image.getContext("2d");
  const cells: Cell[] = [];
  glyph.cells = cells;
  glyph.assembled = 0;
  if (!source || w < 2 || h < 2) {
    return cells;
  }
  const data = source.getImageData(0, 0, w, h).data;
  const gx = Math.floor(art.left / size) * size;
  const gy = Math.floor(art.top / size) * size;
  const cols = Math.ceil((art.left + w / dpr - gx) / size) + 1;
  const rows = Math.ceil((art.top + h / dpr - gy) / size) + 1;
  const hit = new Uint8Array(cols * rows);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      if (data[(py * w + px) * 4 + 3] < 24) {
        continue;
      }
      const cx = Math.floor((art.left + px / dpr - gx) / size);
      const cy = Math.floor((art.top + py / dpr - gy) / size);
      if (cx >= 0 && cy >= 0 && cx < cols && cy < rows) {
        hit[cy * cols + cx] = 1;
      }
    }
  }
  const center = (glyph.box.x1 + glyph.box.x2) / 2;
  const along = clamp01(
    (center - view.left) / Math.max(1, view.right - view.left),
  );
  for (let k = 0; k < hit.length; k++) {
    if (!hit[k]) {
      continue;
    }
    const angle = noise(glyph.index, k, 1) * Math.PI * 2;
    const distance = view.size * (0.25 + 0.6 * noise(glyph.index, k, 2));
    const start = 0.03 + 0.36 * along + 0.12 * noise(glyph.index, k, 3);
    const land = start + 0.3 + 0.14 * noise(glyph.index, k, 4);
    cells.push({
      x: gx + (k % cols) * size,
      y: gy + Math.floor(k / cols) * size,
      size,
      dx: Math.cos(angle) * distance,
      dy: Math.sin(angle) * distance * 0.7,
      start,
      land,
    });
    glyph.assembled = Math.max(glyph.assembled, land);
  }
  return cells;
};

const cellRect = (
  x: number,
  y: number,
  size: number,
  dpr: number,
): [number, number, number, number] => {
  const left = Math.round(x * dpr);
  const top = Math.round(y * dpr);
  return [
    left,
    top,
    Math.round((x + size) * dpr) - left,
    Math.round((y + size) * dpr) - top,
  ];
};

export const drawAssembling = (
  ctx: CanvasRenderingContext2D,
  glyph: Glyph,
  progress: number,
  accent: string,
  dpr: number,
) => {
  const cells = glyph.cells || [];
  ctx.save();
  ctx.beginPath();
  let landed = 0;
  for (const cell of cells) {
    if (progress < cell.land) {
      continue;
    }
    const [x, y, w, h] = cellRect(cell.x, cell.y, cell.size, dpr);
    ctx.rect(x, y, w, h);
    landed++;
  }
  if (landed) {
    ctx.clip();
    blit(ctx, glyph.fill, 0, 0, 0, 0, dpr);
  }
  ctx.restore();
  ctx.fillStyle = accent;
  for (const cell of cells) {
    if (progress < cell.start || progress >= cell.land) {
      continue;
    }
    const u = (progress - cell.start) / (cell.land - cell.start);
    const eased = 1 - Math.pow(1 - u, 4);
    const size = cell.size * (0.4 + 0.6 * eased);
    const x = cell.x + (cell.size - size) / 2 + cell.dx * (1 - eased);
    const y = cell.y + (cell.size - size) / 2 + cell.dy * (1 - eased);
    const [left, top, w, h] = cellRect(x, y, size, dpr);
    ctx.globalAlpha = Math.min(1, u * 4) * (0.55 + 0.45 * eased);
    ctx.fillRect(left, top, Math.max(1, w), Math.max(1, h));
  }
  ctx.globalAlpha = 1;
};

export const drawFilling = (
  ctx: CanvasRenderingContext2D,
  glyph: Glyph,
  lead: number,
  progress: number,
  view: Word,
  dpr: number,
) => {
  const art = glyph.fill;
  const left = Math.floor(art.left * dpr);
  const w = art.image.width + 2;
  const h = art.image.height + 2;
  const fill = clamp01((progress - 0.24 - 0.28 * lead) / 0.48);
  const rects: [number, number][] = [];
  for (const band of view.bands) {
    const amount = smoothstep(0.3 * band.order, 0.3 * band.order + 0.4, fill);
    if (amount <= 0) {
      continue;
    }
    const span = (band.y1 - band.y0) * amount;
    const y0 = Math.round((band.up ? band.y1 - span : band.y0) * dpr);
    const y1 = Math.round((band.up ? band.y1 : band.y0 + span) * dpr);
    if (y1 > y0) {
      rects.push([y0, y1 - y0]);
    }
  }
  const outline = smoothstep(0.08 + 0.2 * lead, 0.22 + 0.2 * lead, progress);
  if (outline > 0.001) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(left - 2, Math.floor(art.top * dpr) - 2, w + 2, h + 2);
    for (const [y, span] of rects) {
      ctx.rect(left - 2, y, w + 2, span);
    }
    ctx.clip("evenodd");
    ctx.globalAlpha = outline;
    blit(ctx, glyph.dashes, 0, 0, 0, 0, dpr);
    ctx.restore();
  }
  if (rects.length) {
    ctx.save();
    ctx.beginPath();
    for (const [y, span] of rects) {
      ctx.rect(left - 2, y, w + 2, span);
    }
    ctx.clip();
    blit(ctx, glyph.fill, 0, 0, 0, 0, dpr);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
};
