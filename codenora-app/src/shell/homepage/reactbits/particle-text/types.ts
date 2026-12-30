import type React from "react";

export type ParticleTextShape = "circle" | "square" | "line";
export type ParticleTextIntro = "gather" | "rain" | "spiral" | "scan";
export type ParticleTextHighlightMode = "motion" | "gradient";
export type ParticleTextTrigger = "mount" | "hover" | "click";

export interface ParticleTextProps {
  text?: string;
  particleSize?: number;
  density?: number;
  color?: string;
  revealColor?: string;
  highlightColor?: string;
  highlightMode?: ParticleTextHighlightMode;
  shape?: ParticleTextShape;
  intro?: ParticleTextIntro;
  scatter?: number;
  gatherDuration?: number;
  stagger?: number;
  clickBurst?: boolean;
  burstStrength?: number;
  pointerRepel?: number;
  repelRadius?: number;
  idleDrift?: number;
  trigger?: ParticleTextTrigger;
  fontSize?: number | string;
  fontWeight?: number | string;
  fontFamily?: string;
  glow?: boolean;
  align?: "left" | "center";
  paused?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export interface Particle {
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  weight: number;
  tone: number;
  seed: number;
  depth: number;
  delay: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  angle: number;
  length: number;
  radius: number;
  heading: number;
  startRadius: number;
  swirl: number;
}

export interface ResolvedSettings {
  text: string;
  particleSize: number;
  density: number;
  color: string;
  revealColor?: string;
  highlightColor: string;
  highlightMode: ParticleTextHighlightMode;
  shape: ParticleTextShape;
  intro: ParticleTextIntro;
  scatter: number;
  gatherDuration: number;
  stagger: number;
  clickBurst: boolean;
  burstStrength: number;
  pointerRepel: number;
  repelRadius: number;
  idleDrift: number;
  trigger: ParticleTextTrigger;
  fontSize: number | string;
  fontWeight: number | string;
  fontFamily: string;
  glow: boolean;
  align: "left" | "center";
  paused: boolean;
}

export const INHERIT = /^(currentcolor|inherit)$/i;
export const TONES = 12;
export const FADES = 8;
export const HEAT_RANGE = 36;
export const HEAT_DEADZONE = 3;
export const TAU = Math.PI * 2;
export const REST_ANGLE = -Math.PI / 4;
export const BURST_SPRING = 18;
export const BURST_DAMPING = 7.5;
export const SCAN_FADE = [0, 0.12, 0.42, 0.78, 1, 0.78, 0.42, 0.12, 0];
export const FADE_FLOOR: Record<ParticleTextIntro, number> = {
  gather: 0,
  rain: 0.55,
  spiral: 0.45,
  scan: 0.35,
};

export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInFall = (t: number) => Math.pow(t, 1.7);
export const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const fadeAlpha = (level: number) => 0.35 + (0.65 * level) / (FADES - 1);
export const wrapHalfTurn = (angle: number) =>
  (((angle % Math.PI) + Math.PI * 1.5) % Math.PI) - Math.PI / 2;

export const resolveFontSize = (
  value: number | string,
  container: HTMLElement,
  fontWeight: number | string,
  fontFamily: string,
  win: Window,
  doc: Document,
) => {
  if (typeof value === "number") {
    return value;
  }

  const probe = doc.createElement("span");
  probe.textContent = "M";
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.pointerEvents = "none";
  probe.style.fontSize = value;
  probe.style.fontWeight = String(fontWeight);
  probe.style.fontFamily = fontFamily;
  container.appendChild(probe);
  const size = parseFloat(win.getComputedStyle(probe).fontSize) || 72;
  probe.remove();
  return size;
};

export const waitForFonts = async (font: string, doc: Document) => {
  if (!doc.fonts) {
    return;
  }
  try {
    await doc.fonts.load(font);
  } catch {
    // Ignore missing font load errors
  }
  await doc.fonts.ready;
};
