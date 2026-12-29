import type React from "react";

export type ShapeGridShape =
  | "square"
  | "tile"
  | "hexagon"
  | "triangle"
  | "diamond"
  | "circle"
  | "cross"
  | "dot";

export type ShapeGridDirection =
  | "right"
  | "left"
  | "up"
  | "down"
  | "diagonal"
  | "none";

export interface ShapeGridProps {
  shape?: ShapeGridShape;
  cellSize?: number;
  lineWidth?: number;
  direction?: ShapeGridDirection;
  speed?: number;
  lineColor?: string;
  hoverColor?: string;
  hoverFillColor?: string;
  fillOpacity?: number;
  rainbow?: boolean;
  tiltX?: number;
  tiltY?: number;
  radius?: number;
  trail?: number;
  glow?: number;
  twinkle?: number;
  fade?: number;
  clickCascade?: boolean;
  intro?: boolean;
  opacity?: number;
  backgroundColor?: string;
  paused?: boolean;
  dpr?: number;
  className?: string;
  style?: React.CSSProperties;
}

export interface ViewTransform {
  x0: number;
  y0: number;
  width: number;
  height: number;
  inverse: number[] | null;
  transform: string;
  mist: [number, number, number, number] | null;
  far: number;
  reach: number;
}

export interface GridLayout {
  stepX: number;
  stepY: number;
  radius?: number;
  side?: number;
}

export interface ResolvedGridSettings {
  shape: ShapeGridShape;
  cellSize: number;
  lineWidth: number;
  direction: ShapeGridDirection;
  speed: number;
  lineColor: string;
  hoverColor: string;
  hoverFillColor: string;
  fillOpacity: number;
  rainbow: boolean;
  tone: number;
  tiltX: number;
  tiltY: number;
  radius: number;
  trail: number;
  glow: number;
  twinkle: number;
  clickCascade: boolean;
  intro: boolean;
  paused: boolean;
  dpr?: number;
}

export const SHAPES: ShapeGridShape[] = [
  "square",
  "tile",
  "hexagon",
  "triangle",
  "diamond",
  "circle",
  "cross",
  "dot",
];

export const DIRECTIONS: Record<ShapeGridDirection, [number, number]> = {
  right: [1, 0],
  left: [-1, 0],
  up: [0, -1],
  down: [0, 1],
  diagonal: [Math.SQRT1_2, -Math.SQRT1_2],
  none: [0, 0],
};

export const SQRT3 = Math.sqrt(3);
export const OFFSET = 32768;
export const FAR = 2.5;
export const MAX_PIXELS = 8e6;
