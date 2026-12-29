import type { RenderTarget } from "ogl";
import type { CSSProperties } from "react";

export type SwellPreset = "swell" | "tide" | "storm" | "signal";
export type Rgba = [number, number, number, number];

export interface WaveValues {
  scale: number;
  speed: number;
  direction: number;
  chop: number;
  stretch: number;
  glint: number;
  contrast: number;
  perspective: number;
  fog: number;
}

export interface MicroSlatsProps extends Partial<WaveValues> {
  preset?: SwellPreset;
  color?: string;
  glintColor?: string;
  backgroundColor?: string;
  slatWidth?: number;
  slatHeight?: number;
  gap?: number;
  roundness?: number;
  interactive?: boolean;
  cursorStrength?: number;
  cursorSize?: number;
  swirl?: number;
  trail?: number;
  lean?: number;
  intro?: boolean;
  introDuration?: number;
  paused?: boolean;
  className?: string;
  style?: CSSProperties;
}

export interface Settings extends WaveValues {
  color: Rgba;
  glintColor: Rgba;
  backgroundColor: Rgba;
  slatWidth: number;
  slatHeight: number;
  gap: number;
  roundness: number;
  interactive: boolean;
  cursorStrength: number;
  cursorSize: number;
  swirl: number;
  trail: number;
  lean: number;
  intro: boolean;
  introDuration: number;
  paused: boolean;
}

export interface GridLayout {
  slatW: number;
  slatH: number;
  tilt: number;
  grid: number[];
  origin: number[];
}

export interface Pair {
  read: RenderTarget;
  write: RenderTarget;
  swap: () => void;
}

export interface Fluid {
  width: number;
  height: number;
  velocity: Pair;
  ink: Pair;
  pressure: Pair;
  divergence: RenderTarget;
  curl: RenderTarget;
}

export type Splat = [number, number, number, number, number | null];

export const SWELL_PRESETS: Record<SwellPreset, WaveValues> = {
  swell: {
    scale: 1.5,
    speed: 0.6,
    direction: 250,
    chop: 0.55,
    stretch: 0,
    glint: 0.7,
    contrast: 1.25,
    perspective: 0.55,
    fog: 0.55,
  },
  tide: {
    scale: 1.3,
    speed: 0.5,
    direction: 262,
    chop: 0.2,
    stretch: 0.12,
    glint: 0.45,
    contrast: 1.1,
    perspective: 0.5,
    fog: 0.4,
  },
  storm: {
    scale: 0.55,
    speed: 1.6,
    direction: 236,
    chop: 1,
    stretch: 0.3,
    glint: 1.3,
    contrast: 1.8,
    perspective: 0.8,
    fog: 0.35,
  },
  signal: {
    scale: 0.85,
    speed: 1.2,
    direction: 180,
    chop: 0.6,
    stretch: 0.85,
    glint: 0.25,
    contrast: 1.2,
    perspective: 0,
    fog: 0,
  },
};

export const FLUID_SIZE = 96;
export const PRESSURE_STEPS = 16;
export const SPLAT_FORCE = 6900;
export const SPLASH_JETS = 3;
export const PIXEL_BUDGET = 4.5e6;

export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

export const parseColor = (
  value: string,
  fallback: Rgba,
  doc?: Document,
): Rgba => {
  try {
    const trimmed = value.trim();
    if (trimmed === "transparent") {
      return [0, 0, 0, 0];
    }
    if (
      trimmed.startsWith("#") &&
      (trimmed.length === 7 || trimmed.length === 4)
    ) {
      const hex =
        trimmed.length === 4
          ? `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`
          : trimmed;
      const n = parseInt(hex.slice(1), 16);
      return [
        ((n >> 16) & 255) / 255,
        ((n >> 8) & 255) / 255,
        (n & 255) / 255,
        1,
      ];
    }
    const targetDoc =
      doc || (typeof document !== "undefined" ? document : undefined);
    const ctx = targetDoc?.createElement("canvas")?.getContext("2d");
    if (!ctx) {
      return fallback;
    }
    ctx.fillStyle = "#000000";
    ctx.fillStyle = value;
    const resolved = ctx.fillStyle;
    if (resolved.startsWith("#")) {
      const n = parseInt(resolved.slice(1), 16);
      return [
        ((n >> 16) & 255) / 255,
        ((n >> 8) & 255) / 255,
        (n & 255) / 255,
        1,
      ];
    }
    const parts = resolved.match(/[\d.]+/g);
    if (!parts || parts.length < 3) {
      return fallback;
    }
    return [
      Number(parts[0]) / 255,
      Number(parts[1]) / 255,
      Number(parts[2]) / 255,
      parts[3] ? Number(parts[3]) : 1,
    ];
  } catch {
    return fallback;
  }
};
