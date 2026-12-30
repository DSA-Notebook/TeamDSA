import {
  REST_ANGLE,
  SCAN_FADE,
  TAU,
  clamp,
  resolveFontSize,
  waitForFonts,
} from "./types";

import type {
  Particle,
  ParticleTextIntro,
  ParticleTextShape,
  ResolvedSettings,
} from "./types";

export const drawParticleGroup = (
  target: CanvasRenderingContext2D,
  group: Particle[],
  base: number,
  particleShape: ParticleTextShape,
) => {
  target.beginPath();
  if (particleShape === "line") {
    for (const particle of group) {
      const dx = Math.cos(particle.angle) * particle.length * 0.5;
      const dy = Math.sin(particle.angle) * particle.length * 0.5;
      target.moveTo(particle.x - dx, particle.y - dy);
      target.lineTo(particle.x + dx, particle.y + dy);
    }
    target.stroke();
    return;
  }

  const square = particleShape === "square";
  for (const particle of group) {
    const size = square
      ? base
      : Math.max(0.6, base * (0.75 + particle.weight * 0.45));
    if (square || size <= 2.1) {
      target.rect(particle.x - size / 2, particle.y - size / 2, size, size);
    } else {
      target.moveTo(particle.x + size / 2, particle.y);
      target.arc(particle.x, particle.y, size / 2, 0, TAU);
    }
  }
  target.fill();
};

export const drawScanLine = (
  ctx: CanvasRenderingContext2D,
  now: number,
  gatherStart: number,
  introMode: ParticleTextIntro,
  reducedMotion: boolean,
  scan: {
    from: number;
    to: number;
    top: number;
    bottom: number;
    duration: number;
  },
  accent: { r: number; g: number; b: number },
  glowColor: string,
  dpr: number,
  s: ResolvedSettings,
) => {
  const progress = (now - gatherStart) / scan.duration;
  if (introMode !== "scan" || progress < 0 || progress > 1.3 || reducedMotion) {
    return false;
  }
  const x = scan.from + (scan.to - scan.from) * clamp(progress, 0, 1);
  const alpha =
    clamp(progress / 0.08, 0, 1) * clamp((1.3 - progress) / 0.3, 0, 1);
  const gradient = ctx.createLinearGradient(0, scan.top, 0, scan.bottom);
  SCAN_FADE.forEach((level, i) => {
    gradient.addColorStop(
      i / (SCAN_FADE.length - 1),
      `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${level})`,
    );
  });
  ctx.globalAlpha = alpha * 0.85;
  ctx.fillStyle = gradient;
  if (s.glow) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 8 * dpr;
  }
  ctx.fillRect(x - 0.75, scan.top, 1.5, scan.bottom - scan.top);
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  ctx.globalAlpha = 1;
  return true;
};

export interface SampleParticleResult {
  width: number;
  height: number;
  dpr: number;
  bounds: { left: number; right: number; top: number; bottom: number };
  particles: Particle[];
  label: { font: string; text: string; x: number; y: number };
}

export const sampleParticleTargets = async (
  s: ResolvedSettings,
  container: HTMLDivElement,
  win: Window,
  doc: Document,
  resolvedFamily: string,
  nextWidth: number,
  nextHeight: number,
  isStale: () => boolean,
): Promise<SampleParticleResult | null> => {
  const nextDpr = Math.min(win.devicePixelRatio || 1, 2);
  let resolvedSize = resolveFontSize(
    s.fontSize,
    container,
    s.fontWeight,
    resolvedFamily,
    win,
    doc,
  );
  let font = `${s.fontWeight} ${resolvedSize}px ${resolvedFamily}`;

  await waitForFonts(font, doc);
  if (isStale()) {
    return null;
  }

  const offscreen = doc.createElement("canvas");
  const offCtx = offscreen.getContext("2d", { willReadFrequently: true });
  if (!offCtx) {
    return null;
  }

  const content = String(s.text || " ");
  const maxTextWidth = nextWidth * 0.94;
  const maxTextHeight = nextHeight * 0.78;
  offCtx.font = font;
  let metrics = offCtx.measureText(content);
  const measuredWidth = Math.max(1, metrics.width);
  const measuredHeight = Math.max(
    1,
    (metrics.actualBoundingBoxAscent || resolvedSize * 0.78) +
      (metrics.actualBoundingBoxDescent || resolvedSize * 0.22),
  );
  const fit = Math.min(
    1,
    maxTextWidth / measuredWidth,
    maxTextHeight / measuredHeight,
  );
  if (fit < 1) {
    resolvedSize = Math.max(18, resolvedSize * fit);
    font = `${s.fontWeight} ${resolvedSize}px ${resolvedFamily}`;
    await waitForFonts(font, doc);
    if (isStale()) {
      return null;
    }
    offCtx.font = font;
    metrics = offCtx.measureText(content);
  }

  const left = Math.ceil(metrics.actualBoundingBoxLeft || 0);
  const right = Math.ceil(metrics.actualBoundingBoxRight || metrics.width);
  const ascent = Math.ceil(
    metrics.actualBoundingBoxAscent || resolvedSize * 0.78,
  );
  const descent = Math.ceil(
    metrics.actualBoundingBoxDescent || resolvedSize * 0.22,
  );
  const padding = Math.max(8, Math.ceil(resolvedSize * 0.08));
  const textWidth = Math.max(1, left + right);
  const textHeight = Math.max(1, ascent + descent);

  offscreen.width = textWidth + padding * 2;
  offscreen.height = textHeight + padding * 2;
  offCtx.clearRect(0, 0, offscreen.width, offscreen.height);
  offCtx.font = font;
  offCtx.textAlign = "left";
  offCtx.textBaseline = "alphabetic";
  offCtx.fillStyle = "#ffffff";
  offCtx.fillText(content, padding - left, padding + ascent);

  let imageData: ImageData;
  try {
    imageData = offCtx.getImageData(0, 0, offscreen.width, offscreen.height);
  } catch {
    return null;
  }

  const targets: Array<{ x: number; y: number; alpha: number }> = [];
  const sampleStep = Math.max(2, Math.floor(s.density));
  const offsetX =
    s.align === "left" ? -padding : nextWidth / 2 - offscreen.width / 2;
  const offsetY = nextHeight / 2 - offscreen.height / 2;

  for (let y = 0; y < offscreen.height; y += sampleStep) {
    for (let x = 0; x < offscreen.width; x += sampleStep) {
      const alpha = imageData.data[(y * offscreen.width + x) * 4 + 3];
      if (alpha > 40) {
        targets.push({
          x: offsetX + x,
          y: offsetY + y,
          alpha: alpha / 255,
        });
      }
    }
  }

  const maxParticles = Math.max(
    900,
    Math.min(5200, Math.floor((nextWidth * nextHeight) / 90)),
  );
  const stride = s.revealColor
    ? 1
    : Math.max(1, Math.ceil(targets.length / maxParticles));
  const selected = targets.filter((_, index) => index % stride === 0);

  const bounds = {
    left: Infinity,
    right: -Infinity,
    top: Infinity,
    bottom: -Infinity,
  };
  for (const target of selected) {
    bounds.left = Math.min(bounds.left, target.x);
    bounds.right = Math.max(bounds.right, target.x);
    bounds.top = Math.min(bounds.top, target.y);
    bounds.bottom = Math.max(bounds.bottom, target.y);
  }
  if (!selected.length) {
    bounds.left = bounds.right = nextWidth / 2;
    bounds.top = bounds.bottom = nextHeight / 2;
  }

  const particles: Particle[] = selected.map((target, index) => {
    const seed = ((index * 9301 + 49297) % 233280) / 233280;
    const depth = 0.45 + (((index * 233 + 97) % 1000) / 1000) * 0.9;

    return {
      x: target.x,
      y: target.y,
      startX: target.x,
      startY: target.y,
      targetX: target.x,
      targetY: target.y,
      weight: target.alpha,
      tone: clamp(
        target.x / Math.max(1, nextWidth) + (seed - 0.5) * 0.35,
        0,
        1,
      ),
      seed,
      depth,
      delay: 0,
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0,
      angle: REST_ANGLE,
      length: 0,
      radius: 0,
      heading: 0,
      startRadius: 0,
      swirl: 0,
    };
  });

  // Reuse the sampling baseline so filling the glyphs never shifts the text.
  const label = {
    font,
    text: content,
    x: offsetX + padding - left,
    y: offsetY + padding + ascent,
  };
  return {
    width: nextWidth,
    height: nextHeight,
    dpr: nextDpr,
    bounds,
    particles,
    label,
  };
};
