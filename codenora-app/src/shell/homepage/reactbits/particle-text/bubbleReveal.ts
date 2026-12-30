import { clamp, TAU } from "./types";

import type { SampleParticleResult } from "./sampling";

const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

// Each strip remembers when the pointer reached it. Sweeping between events
// keeps the painted trail continuous even on a fast pass.
export function createBubbleReveal(
  { width, height, dpr, particles, label }: SampleParticleResult,
  color: string,
  palette: string[],
) {
  const count = Math.ceil(width / 3);
  const radius = Math.min(56, height * 0.75);
  const columns = Array.from({ length: count + 1 }, (_, i) => ({
    x: (width * i) / count,
    start: -Infinity,
    strength: 0,
    base: 0,
    fill: 0,
    age: 0,
  }));
  let previous: number | undefined;
  let fadeAt = Infinity;

  function paint(x: number, now: number) {
    const from = previous ?? x;
    previous = x;
    if (now > fadeAt) {
      const remaining = 1 - smooth((now - fadeAt) / 850);
      for (const column of columns) {
        column.strength *= remaining;
        column.base = column.strength;
      }
    }
    fadeAt = Infinity;
    for (const column of columns) {
      const distance = Math.max(
        0,
        Math.min(from, x) - column.x,
        column.x - Math.max(from, x),
      );
      const strength = smooth((radius - distance) / (radius * 0.45));
      if (strength > column.strength) {
        if (column.strength === column.base) {
          column.start = now + distance * 1.7;
        }
        column.strength = strength;
      }
    }
  }

  function leave(now: number) {
    previous = undefined;
    fadeAt = now + 1800;
  }

  function draw(ctx: CanvasRenderingContext2D, now: number, reduced: boolean) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const fade = 1 - smooth((now - fadeAt) / 850);
    const mask = ctx.createLinearGradient(0, 0, width, 0);
    let busy = false;
    for (const c of columns) {
      c.age = now - c.start;
      if (!fade) {
        c.strength = 0;
        c.base = 0;
      }
      c.fill = reduced
        ? 1
        : (c.base + (c.strength - c.base) * smooth((c.age - 100) / 670)) * fade;
      mask.addColorStop(c.x / width, `rgba(0,0,0,${c.fill})`);
      busy ||= c.strength > 0 && (c.age < 770 || fadeAt !== Infinity);
    }

    // Mask the original sampled glyphs so the blue lettering stays registered
    // with the dot grid at every canvas scale.
    ctx.font = label.font;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = color;
    ctx.fillText(label.text, label.x, label.y);
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";

    for (const p of particles) {
      const c =
        columns[clamp(Math.round((p.targetX * count) / width), 0, count)];
      if (c.fill >= 1) {
        continue;
      }
      const phase = clamp((c.age - p.seed * 105) / 440, 0, 1);
      const lift = Math.sin(Math.PI * phase) * (c.strength - c.base);
      const bubble = lift * lift;
      const x = p.targetX + (p.seed - 0.5) * bubble * 6;
      const y = p.targetY - bubble * (5 + p.depth * 8);
      ctx.globalAlpha = (1 - c.fill) * (0.7 + 0.3 * p.weight);
      const heat = Math.max(bubble, c.fill);
      ctx.fillStyle = palette[Math.round(heat * (palette.length - 1))];
      ctx.beginPath();
      ctx.arc(x, y, 1.13 + bubble * p.depth, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    return busy && !reduced;
  }
  return { paint, leave, draw };
}
