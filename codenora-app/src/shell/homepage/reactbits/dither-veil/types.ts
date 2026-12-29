import type React from "react";

export type DitherVeilFit = "contain" | "cover";
export type DitherVeilPattern =
  | "bayer"
  | "noise"
  | "atkinson"
  | "floyd"
  | "lines";
export type DitherVeilPalette = "duotone" | "rgb";

export interface DitherVeilProps {
  src: string;
  alt?: string;
  fit?: DitherVeilFit;
  pattern?: DitherVeilPattern;
  pixelSize?: number;
  levels?: number;
  palette?: DitherVeilPalette;
  inkColor?: string;
  paperColor?: string;
  contrast?: number;
  brightness?: number;
  revealRadius?: number;
  softness?: number;
  linger?: number;
  rimColor?: string;
  rim?: number;
  reverse?: boolean;
  wander?: boolean;
  clickBurst?: boolean;
  paused?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export interface VeilSettings {
  fit: DitherVeilFit;
  pattern: DitherVeilPattern;
  pixelSize: number;
  levels: number;
  palette: DitherVeilPalette;
  inkColor: string;
  paperColor: string;
  contrast: number;
  brightness: number;
  revealRadius: number;
  softness: number;
  linger: number;
  rimColor: string;
  rim: number;
  reverse: boolean;
  wander: boolean;
  clickBurst: boolean;
  paused: boolean;
}

export const ORDERED: Record<string, number> = { bayer: 0, noise: 1, lines: 2 };

export const KERNELS: Record<string, Array<[number, number, number]>> = {
  atkinson: [
    [1, 0, 1 / 8],
    [2, 0, 1 / 8],
    [-1, 1, 1 / 8],
    [0, 1, 1 / 8],
    [1, 1, 1 / 8],
    [0, 2, 1 / 8],
  ],
  floyd: [
    [1, 0, 7 / 16],
    [-1, 1, 3 / 16],
    [0, 1, 5 / 16],
    [1, 1, 1 / 16],
  ],
};

export const MASK_SCALE = 0.5;
export const MAX_BURSTS = 4;
export const BURST_SECONDS = 1.2;
export const HOLD = 1.6;
export const INTRO_MS = 1100;
