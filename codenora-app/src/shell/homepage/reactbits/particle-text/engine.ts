import { resolveDomOwnership } from "../../../../platform/utils/domOwnership";

import { createBubbleReveal } from "./bubbleReveal";
import {
  drawParticleGroup,
  drawScanLine,
  sampleParticleTargets,
} from "./sampling";
import {
  BURST_DAMPING,
  BURST_SPRING,
  FADES,
  FADE_FLOOR,
  HEAT_DEADZONE,
  HEAT_RANGE,
  INHERIT,
  REST_ANGLE,
  TAU,
  TONES,
  clamp,
  easeInFall,
  easeInOutCubic,
  easeOutCubic,
  fadeAlpha,
  wrapHalfTurn,
} from "./types";

import type { MutableRefObject } from "react";
import type { Particle, ParticleTextIntro, ResolvedSettings } from "./types";

export interface ParticleTextEngineOptions {
  container: HTMLDivElement;
  canvas: HTMLCanvasElement;
  settingsRef: MutableRefObject<ResolvedSettings>;
  wakeRef: MutableRefObject<() => void>;
  setCanvasUnavailable: (unavailable: boolean) => void;
}

export const mountParticleTextEngine = ({
  container,
  canvas,
  settingsRef,
  wakeRef,
  setCanvasUnavailable,
}: ParticleTextEngineOptions): (() => void) | undefined => {
  const { doc, win } = resolveDomOwnership(container);
  if (!win) {
    return undefined;
  }

  const ctx = canvas.getContext("2d");
  const layer = doc.createElement("canvas");
  const layerCtx = layer.getContext("2d");
  const probe = doc.createElement("canvas");
  probe.width = 1;
  probe.height = 1;
  const probeCtx = probe.getContext("2d", { willReadFrequently: true });

  if (!ctx || !layerCtx || !probeCtx) {
    setCanvasUnavailable(true);
    return undefined;
  }

  setCanvasUnavailable(false);
  const motionQuery = win.matchMedia?.("(prefers-reduced-motion: reduce)");
  let reducedMotion = Boolean(motionQuery?.matches);
  let particles: Particle[] = [];
  let raf = 0;
  let sampleFrame = 0;
  let buildId = 0;
  let introPending = true;
  let sampledKey = "";
  let sampledText = "";
  let requestedSize = "";
  let gathering = false;
  let reveal: ReturnType<typeof createBubbleReveal> | undefined;
  let gatherStart = 0;
  let introMode: ParticleTextIntro = "gather";
  let bursting = false;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let last = 0;
  let visible = true;
  let alive = true;
  let colorKey = "";
  let palette: string[] = [];
  let glowColor = "#2563eb";
  let accent = { r: 37, g: 99, b: 235 };
  const bounds = { left: 0, right: 0, top: 0, bottom: 0 };
  const swirl = { x: 0, y: 0, aspect: 1 };
  const scan = { from: 0, to: 0, top: 0, bottom: 0, duration: 1 };
  const buckets: Particle[][] = Array.from({ length: TONES * FADES }, () => []);
  const pointer = { active: false, x: 0, y: 0, smoothX: 0, smoothY: 0 };

  const family = (s: ResolvedSettings) =>
    !s.fontFamily || s.fontFamily === "inherit"
      ? win.getComputedStyle(container).fontFamily || "sans-serif"
      : s.fontFamily;

  const layoutKey = (s: ResolvedSettings) =>
    [s.text, s.fontSize, s.fontWeight, family(s), s.density, s.align].join("|");

  const sizeKey = () => {
    const rect = container.getBoundingClientRect();
    return `${Math.floor(rect.width)}x${Math.floor(rect.height)}@${Math.min(
      win.devicePixelRatio || 1,
      2,
    )}`;
  };

  const toRgb = (value: string) => {
    probeCtx.clearRect(0, 0, 1, 1);
    probeCtx.fillStyle = "#000000";
    probeCtx.fillStyle = value;
    probeCtx.fillRect(0, 0, 1, 1);
    try {
      const [r, g, b] = probeCtx.getImageData(0, 0, 1, 1).data;
      return { r, g, b };
    } catch {
      return { r: 16, g: 24, b: 40 };
    }
  };

  const ensureColors = (s: ResolvedSettings) => {
    const current = win.getComputedStyle(container).color || "#101828";
    const pick = (value: string) =>
      !value || INHERIT.test(String(value).trim()) ? current : value;
    const base = pick(s.color);
    const highlight = pick(s.highlightColor);
    const key = `${base}|${highlight}`;
    if (key === colorKey) {
      return;
    }
    colorKey = key;
    const from = toRgb(base);
    accent = toRgb(highlight);
    glowColor = `rgb(${accent.r}, ${accent.g}, ${accent.b})`;
    palette = Array.from({ length: TONES }, (_, i) => {
      const t = i / (TONES - 1);
      const r = Math.round(from.r + (accent.r - from.r) * t);
      const g = Math.round(from.g + (accent.g - from.g) * t);
      const b = Math.round(from.b + (accent.b - from.b) * t);
      return `rgb(${r}, ${g}, ${b})`;
    });
  };

  const travelTime = (s: ResolvedSettings, particle: Particle) => {
    if (reducedMotion) {
      return 1;
    }
    if (introMode === "scan") {
      return s.gatherDuration * 0.4;
    }
    if (introMode === "rain") {
      return s.gatherDuration * (0.45 + particle.depth * 0.3);
    }
    return s.gatherDuration;
  };

  const startIntro = (initial: boolean) => {
    const s = settingsRef.current;
    if (!particles.length || !s) {
      return;
    }
    introMode = s.intro;
    const spread = reducedMotion ? 0 : s.scatter;
    const tall = Math.max(1, bounds.bottom - bounds.top);
    swirl.x = (bounds.left + bounds.right) / 2;
    swirl.y = (bounds.top + bounds.bottom) / 2;
    swirl.aspect = clamp(width / Math.max(1, height), 1, 2.5);
    scan.from = bounds.left - 24;
    scan.to = bounds.right + 24;
    scan.top = bounds.top - tall * 0.3;
    scan.bottom = bounds.bottom + tall * 0.3;
    scan.duration = Math.max(200, s.gatherDuration * 0.8);
    let reach = 1;

    if (introMode === "spiral") {
      for (const particle of particles) {
        const dx = particle.targetX - swirl.x;
        const dy = (particle.targetY - swirl.y) * swirl.aspect;
        particle.radius = Math.hypot(dx, dy);
        particle.heading = Math.atan2(dy, dx);
        reach = Math.max(reach, particle.radius);
      }
    }

    for (const particle of particles) {
      let delay = particle.seed * s.stagger;
      let startX: number;
      let startY: number;

      if (introMode === "rain") {
        startX = particle.targetX + (particle.depth - 0.9) * 16;
        startY = -12 - particle.depth * 30 - particle.seed * height * 0.22;
        delay = particle.seed * s.stagger * 1.3;
      } else if (introMode === "spiral") {
        particle.startRadius =
          particle.radius * (1.04 + particle.depth * 0.22) +
          spread * 0.3 * particle.seed;
        particle.swirl =
          (1.5 + 2.6 * (1 - particle.radius / reach)) *
          (0.85 + particle.seed * 0.3);
        const angle = particle.heading + particle.swirl;
        startX = swirl.x + Math.cos(angle) * particle.startRadius;
        startY =
          swirl.y + (Math.sin(angle) * particle.startRadius) / swirl.aspect;
        delay = particle.seed * s.stagger;
      } else if (introMode === "scan") {
        const along =
          (particle.targetX - scan.from) / Math.max(1, scan.to - scan.from);
        startX = particle.targetX + 3 + particle.seed * 8;
        startY =
          scan.top +
          ((particle.seed * 7.31 + particle.depth * 3.7) % 1) *
            (scan.bottom - scan.top);
        delay = along * scan.duration + particle.seed * s.stagger * 0.15;
      } else {
        const angle = particle.seed * TAU;
        const distance = spread * (0.35 + particle.depth * 0.75);
        startX =
          particle.targetX +
          Math.cos(angle) * distance +
          (particle.seed - 0.5) * spread * 0.45;
        startY =
          particle.targetY +
          Math.sin(angle) * distance +
          (particle.depth - 0.9) * spread * 0.45;
      }

      particle.startX = startX;
      particle.startY = startY;
      particle.delay = reducedMotion ? 0 : delay;
      if (initial) {
        particle.x = startX;
        particle.y = startY;
      }
    }

    gatherStart = win.performance?.now() ?? Date.now();
    gathering = true;
    wake();
  };

  const burst = (x: number, y: number) => {
    const s = settingsRef.current;
    if (!s || !particles.length) {
      return;
    }
    const strength = Math.max(0, Number(s.burstStrength) || 0);
    if (!strength) {
      return;
    }
    const radius = 90 + 70 * Math.sqrt(strength) + s.repelRadius * 0.25;

    for (const particle of particles) {
      const dx = particle.x - x;
      const dy = particle.y - y;
      const distance = Math.hypot(dx, dy);
      if (distance > radius) {
        continue;
      }
      const falloff = 1 - distance / radius;
      const power =
        950 *
        strength *
        (0.2 + 0.8 * falloff * falloff) *
        (0.65 + particle.depth * 0.45);
      const angle = Math.atan2(dy, dx) + (particle.seed - 0.5) * 0.9;
      particle.vx += Math.cos(angle) * power;
      particle.vy += Math.sin(angle) * power;
    }

    bursting = true;
    wake();
  };

  const step = (now: number) => {
    const s = settingsRef.current;
    if (!s) {
      return false;
    }
    if (reveal) {
      return reveal.draw(ctx, now, reducedMotion);
    }
    const dt = last ? Math.min(0.05, Math.max(0, (now - last) / 1000)) : 1 / 60;
    last = now;
    ensureColors(s);

    const frames = Math.max(dt * 60, 0.001);
    const follow = reducedMotion ? 1 : 1 - Math.pow(0.78, frames);
    const chase = 1 - Math.pow(0.82, frames);
    const turn = 1 - Math.pow(0.72, frames);
    pointer.smoothX += (pointer.x - pointer.smoothX) * chase;
    pointer.smoothY += (pointer.y - pointer.smoothY) * chase;

    const repel =
      pointer.active &&
      !reducedMotion &&
      s.pointerRepel > 0 &&
      s.repelRadius > 0;
    const drift = !reducedMotion && s.idleDrift > 0;
    const motionHeat = s.highlightMode !== "gradient";
    const lines = s.shape === "line";
    const floor = gathering ? FADE_FLOOR[introMode] ?? 0 : 0;
    const time = now * 0.001;
    const sizeBase = Math.max(0.1, Number(s.particleSize) || 0);
    const restLength = Math.max(
      2,
      sizeBase * 0.8 + Math.max(2, Math.floor(Number(s.density) || 0)) * 0.7,
    );
    let complete = true;
    let moving = false;
    let settling = false;

    for (const bucket of buckets) {
      bucket.length = 0;
    }

    for (const particle of particles) {
      let baseX = particle.targetX;
      let baseY = particle.targetY;
      let progress = 1;
      let hidden = false;

      if (gathering) {
        const local =
          (now - gatherStart - particle.delay) /
          Math.max(1, travelTime(s, particle));
        progress = clamp(local, 0, 1);
        if (introMode === "scan" && local < 0) {
          hidden = true;
        }
        if (introMode === "spiral") {
          const eased = easeInOutCubic(progress);
          const radius =
            particle.startRadius +
            (particle.radius - particle.startRadius) * eased;
          const angle = particle.heading + particle.swirl * (1 - eased);
          baseX = swirl.x + Math.cos(angle) * radius;
          baseY = swirl.y + (Math.sin(angle) * radius) / swirl.aspect;
        } else {
          const eased =
            introMode === "rain"
              ? easeInFall(progress)
              : easeOutCubic(progress);
          baseX =
            particle.startX + (particle.targetX - particle.startX) * eased;
          baseY =
            particle.startY + (particle.targetY - particle.startY) * eased;
        }
        if (progress < 1) {
          complete = false;
        }
      } else if (drift) {
        baseX +=
          Math.sin(time * 0.9 + particle.seed * 10) *
          s.idleDrift *
          particle.depth;
        baseY +=
          Math.cos(time * 0.75 + particle.depth * 10) *
          s.idleDrift *
          particle.depth;
      }

      if (bursting) {
        particle.vx +=
          (-BURST_SPRING * particle.ox - BURST_DAMPING * particle.vx) * dt;
        particle.vy +=
          (-BURST_SPRING * particle.oy - BURST_DAMPING * particle.vy) * dt;
        particle.ox += particle.vx * dt;
        particle.oy += particle.vy * dt;
        if (
          Math.abs(particle.ox) + Math.abs(particle.oy) > 0.05 ||
          Math.abs(particle.vx) + Math.abs(particle.vy) > 1
        ) {
          settling = true;
        } else {
          particle.ox = 0;
          particle.oy = 0;
          particle.vx = 0;
          particle.vy = 0;
        }
        baseX += particle.ox;
        baseY += particle.oy;
      }

      if (repel) {
        const dx = baseX - pointer.smoothX;
        const dy = baseY - pointer.smoothY;
        const distance = Math.hypot(dx, dy);
        if (distance > 0 && distance < s.repelRadius) {
          const force =
            Math.pow(1 - distance / s.repelRadius, 2) * s.pointerRepel;
          baseX += (dx / distance) * force;
          baseY += (dy / distance) * force;
        }
      }

      const moveX = (baseX - particle.x) * follow;
      const moveY = (baseY - particle.y) * follow;
      particle.x += moveX;
      particle.y += moveY;
      if (Math.abs(moveX) + Math.abs(moveY) > 0.02) {
        moving = true;
      }

      if (lines) {
        const speed = Math.hypot(moveX, moveY) / frames;
        const aim = speed > 0.3 ? Math.atan2(moveY, moveX) : REST_ANGLE;
        const offset = wrapHalfTurn(aim - particle.angle);
        particle.angle += offset * turn;
        if (Math.abs(offset) > 0.01) {
          moving = true;
        }
        particle.length = restLength + Math.min(restLength * 4, speed * 1.6);
      }

      if (hidden) {
        continue;
      }

      const heat = motionHeat
        ? clamp(
            (Math.hypot(
              particle.x - particle.targetX,
              particle.y - particle.targetY,
            ) -
              HEAT_DEADZONE) /
              HEAT_RANGE,
            0,
            1,
          )
        : particle.tone;
      const tone = Math.round(heat * (TONES - 1));
      const fade = Math.round((floor + (1 - floor) * progress) * (FADES - 1));
      buckets[fade * TONES + tone].push(particle);
    }

    if (gathering && complete) {
      gathering = false;
    }
    if (bursting && !settling) {
      bursting = false;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const strokeWidth = Math.max(1, sizeBase * 0.65);
    if (lines) {
      ctx.lineWidth = strokeWidth;
      ctx.lineCap = "round";
    }

    if (s.glow) {
      layerCtx.setTransform(1, 0, 0, 1, 0, 0);
      layerCtx.clearRect(0, 0, layer.width, layer.height);
      layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layerCtx.fillStyle = glowColor;
      layerCtx.strokeStyle = glowColor;
      layerCtx.lineWidth = strokeWidth;
      layerCtx.lineCap = "round";
      let lit = false;
      for (let fade = 0; fade < FADES; fade++) {
        for (let tone = 1; tone < TONES; tone++) {
          const group = buckets[fade * TONES + tone];
          if (!group.length) {
            continue;
          }
          layerCtx.globalAlpha = (tone / (TONES - 1)) * fadeAlpha(fade);
          drawParticleGroup(layerCtx, group, sizeBase, s.shape);
          lit = true;
        }
      }
      layerCtx.globalAlpha = 1;
      if (lit) {
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = (3 + sizeBase * 1.5) * dpr;
        ctx.drawImage(layer, 0, 0, width, height);
        ctx.shadowBlur = 0;
        ctx.shadowColor = "transparent";
      }
    }

    for (let fade = 0; fade < FADES; fade++) {
      ctx.globalAlpha = fadeAlpha(fade);
      for (let tone = 0; tone < TONES; tone++) {
        const group = buckets[fade * TONES + tone];
        if (!group.length) {
          continue;
        }
        if (lines) {
          ctx.strokeStyle = palette[tone];
        } else {
          ctx.fillStyle = palette[tone];
        }
        drawParticleGroup(ctx, group, sizeBase, s.shape);
      }
    }
    ctx.globalAlpha = 1;

    const scanning = drawScanLine(
      ctx,
      now,
      gatherStart,
      introMode,
      reducedMotion,
      scan,
      accent,
      glowColor,
      dpr,
      s,
    );

    return gathering || moving || repel || drift || bursting || scanning;
  };

  const frame = (now: number) => {
    raf = 0;
    if (!alive || settingsRef.current.paused) {
      return;
    }
    const s = settingsRef.current;
    if (s) {
      const key = layoutKey(s);
      if (key !== sampledKey) {
        queueSample(s.text !== sampledText);
        sampledKey = key;
        sampledText = s.text;
      }
    }
    const busy = step(now);
    if (busy && visible && alive && !s.paused) {
      raf = win.requestAnimationFrame(frame);
    }
  };

  function wake() {
    if (raf || !visible || !alive || settingsRef.current.paused) {
      return;
    }
    last = 0;
    raf = win.requestAnimationFrame(frame);
  }
  wakeRef.current = wake;

  const sampleText = async () => {
    const s = settingsRef.current;
    if (!s) {
      return;
    }
    const currentBuild = ++buildId;
    const rect = container.getBoundingClientRect();
    const nextWidth = Math.floor(rect.width);
    const nextHeight = Math.floor(rect.height);
    requestedSize = sizeKey();
    sampledKey = layoutKey(s);
    sampledText = s.text;

    if (nextWidth <= 0 || nextHeight <= 0) {
      return;
    }

    const result = await sampleParticleTargets(
      s,
      container,
      win,
      doc,
      family(s),
      nextWidth,
      nextHeight,
      () => currentBuild !== buildId || !alive,
    );
    if (!result) {
      return;
    }

    const shouldIntro = introPending && !reducedMotion;
    introPending = false;

    width = result.width;
    height = result.height;
    dpr = result.dpr;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    layer.width = canvas.width;
    layer.height = canvas.height;
    bounds.left = result.bounds.left;
    bounds.right = result.bounds.right;
    bounds.top = result.bounds.top;
    bounds.bottom = result.bounds.bottom;
    ensureColors(s);
    reveal = s.revealColor
      ? createBubbleReveal(result, s.revealColor, palette)
      : undefined;
    if (pointer.active) {
      reveal?.paint(pointer.x, win.performance.now());
    }
    particles = result.particles;
    bursting = false;

    if (!pointer.active) {
      pointer.x = width / 2;
      pointer.y = height / 2;
      pointer.smoothX = pointer.x;
      pointer.smoothY = pointer.y;
    }

    if (shouldIntro && !reveal) {
      startIntro(true);
    } else {
      gathering = false;
    }

    step(win.performance?.now() ?? Date.now());
    wake();
  };

  function queueSample(withIntro: boolean) {
    if (withIntro) {
      introPending = true;
    }
    if (sampleFrame) {
      win.cancelAnimationFrame?.(sampleFrame);
    }
    sampleFrame = win.requestAnimationFrame(() => {
      sampleFrame = 0;
      sampleText();
    });
  }

  const locate = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
  };

  const handlePointerMove = (event: PointerEvent) => {
    locate(event);
    reveal?.paint(pointer.x, win.performance.now());
    if (!pointer.active) {
      pointer.smoothX = pointer.x;
      pointer.smoothY = pointer.y;
    }
    pointer.active = true;
    wake();
  };

  const handlePointerLeave = () => {
    pointer.active = false;
    reveal?.leave(win.performance.now());
    wake();
  };

  const handlePointerEnter = (event: PointerEvent) => {
    handlePointerMove(event);
    if (settingsRef.current?.trigger === "hover") {
      startIntro(false);
    }
  };

  const handlePointerDown = (event: PointerEvent) => {
    const s = settingsRef.current;
    if (!s || s.trigger === "click" || !s.clickBurst || reducedMotion) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    burst(event.clientX - rect.left, event.clientY - rect.top);
  };

  const handleClick = () => {
    if (settingsRef.current?.trigger === "click") {
      startIntro(false);
    }
  };

  const handleReduceMotionChange = (event: MediaQueryListEvent) => {
    reducedMotion = event.matches;
    if (reducedMotion) {
      gathering = false;
      bursting = false;
      particles.forEach((particle) => {
        particle.x = particle.targetX;
        particle.y = particle.targetY;
        particle.ox = 0;
        particle.oy = 0;
        particle.vx = 0;
        particle.vy = 0;
      });
    }
    wake();
  };

  motionQuery?.addEventListener?.("change", handleReduceMotionChange);
  canvas.addEventListener("pointerenter", handlePointerEnter);
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerleave", handlePointerLeave);
  canvas.addEventListener("pointercancel", handlePointerLeave);
  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("click", handleClick);

  const resizeObserver =
    typeof win.ResizeObserver === "function"
      ? new win.ResizeObserver(() => {
          if (sizeKey() !== requestedSize) {
            queueSample(false);
          }
        })
      : null;
  resizeObserver?.observe(container);

  const intersectionObserver =
    typeof win.IntersectionObserver === "function"
      ? new win.IntersectionObserver(([entry]) => {
          visible = Boolean(entry?.isIntersecting);
          wake();
        })
      : null;
  intersectionObserver?.observe(container);

  const themeObserver =
    typeof win.MutationObserver === "function"
      ? new win.MutationObserver(wake)
      : null;
  for (const node of [doc.documentElement, doc.body]) {
    if (node) {
      themeObserver?.observe(node, {
        attributes: true,
        attributeFilter: ["class", "style", "data-theme"],
      });
    }
  }
  const schemeQuery = win.matchMedia?.("(prefers-color-scheme: dark)");
  schemeQuery?.addEventListener?.("change", wake);

  sampleText();

  return () => {
    alive = false;
    buildId += 1;
    wakeRef.current = () => {};
    resizeObserver?.disconnect();
    intersectionObserver?.disconnect();
    themeObserver?.disconnect();
    schemeQuery?.removeEventListener?.("change", wake);
    motionQuery?.removeEventListener?.("change", handleReduceMotionChange);
    canvas.removeEventListener("pointerenter", handlePointerEnter);
    canvas.removeEventListener("pointermove", handlePointerMove);
    canvas.removeEventListener("pointerleave", handlePointerLeave);
    canvas.removeEventListener("pointercancel", handlePointerLeave);
    canvas.removeEventListener("pointerdown", handlePointerDown);
    canvas.removeEventListener("click", handleClick);
    win.cancelAnimationFrame?.(raf);
    win.cancelAnimationFrame?.(sampleFrame);
  };
};
