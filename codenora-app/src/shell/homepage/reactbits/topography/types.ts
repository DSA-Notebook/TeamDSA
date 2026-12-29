import type React from "react";

export type TopographyDirection = "forward" | "backward" | "left" | "right";
export type TopographyHoverEffect = "lift" | "trace" | "light";
export type TopographyClickEffect = "pulse" | "peak" | "none";
export type TopographyMarkers = "none" | "plus" | "dots";

export interface TopographyProps {
  color?: string;
  lineCount?: number;
  lineWidth?: number;
  majorLines?: boolean;
  elevation?: number;
  foreground?: number;
  scale?: number;
  detail?: number;
  tilt?: number;
  speed?: number;
  direction?: TopographyDirection;
  morph?: number;
  glow?: number;
  depthOfField?: number;
  fog?: number;
  brightness?: number;
  opacity?: number;
  mouseInteraction?: boolean;
  hoverEffect?: TopographyHoverEffect;
  mouseRadius?: number;
  mouseStrength?: number;
  trail?: number;
  parallax?: number;
  clickEffect?: TopographyClickEffect;
  markers?: TopographyMarkers;
  glitch?: number;
  intro?: boolean;
  lightMode?: boolean;
  dpr?: number;
  paused?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export interface ProgramItem {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

export interface CameraState {
  f: [number, number, number];
  r: [number, number, number];
  u: [number, number, number];
  distance: number;
  eye: [number, number, number];
}

export interface ResolvedSettings {
  color: string;
  lineCount: number;
  lineWidth: number;
  majorLines: boolean;
  elevation: number;
  foreground: number;
  scale: number;
  detail: number;
  tilt: number;
  speed: number;
  direction: [number, number];
  morph: number;
  glow: number;
  depthOfField: number;
  fog: number;
  brightness: number;
  opacity: number;
  mouseInteraction: boolean;
  hoverEffect: TopographyHoverEffect;
  mouseRadius: number;
  mouseStrength: number;
  trail: number;
  parallax: number;
  clickEffect: TopographyClickEffect;
  markers: number;
  glitch: number;
  intro: boolean;
  lightMode: boolean;
  dpr?: number;
  paused: boolean;
}

export interface RenderTargetBox {
  texture: WebGLTexture | null;
  framebuffer: WebGLFramebuffer | null;
  depth: WebGLRenderbuffer | null;
  width: number;
  height: number;
}

export interface FieldTargetBox {
  texture: WebGLTexture | null;
  heights: WebGLTexture | null;
  framebuffer: WebGLFramebuffer | null;
  width: number;
  height: number;
}

export interface SculptTarget {
  texture: WebGLTexture | null;
  framebuffer: WebGLFramebuffer | null;
}

export interface TopographyViewState {
  width: number;
  height: number;
  ratio: number;
  cell: number;
  cellKey: string;
}

export interface TopographyPulse {
  x: number;
  z: number;
  age: number;
}

export interface TopographyGlitchState {
  until: number;
  next: number;
  roll: number;
  seed: number;
}

export interface TopographySimState {
  intro: number;
  rise: number;
  travelX: number;
  travelZ: number;
  morph: number;
  yaw: number;
  pitch: number;
  yawVelocity: number;
  pitchVelocity: number;
  presence: number;
  focus: number;
  hit: { x: number; y: number; z: number; depth: number } | null;
  brushFrom: { x: number; z: number } | null;
  sculptLife: number;
  burst: { x: number; z: number; age: number } | null;
  level: number;
  trace: number;
  clock: number;
  tilt: number;
  elevation: number;
  scale: number;
}

export interface TopographyFootprint {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  near: number;
}

export interface TopographyGridLayout {
  cell: number;
  camX: number;
  camZ: number;
  fracX: number;
  fracZ: number;
  k0: number;
  m0: number;
  columns: number;
  rows: number;
}

export const FOV = 0.32;
export const ORBIT = 9;
export const NEAR = 0.05;
export const FAR = 160;
export const HEIGHT = 1.7;
export const FREQUENCY = 0.45;
export const INTRO_SECONDS = 2.4;
export const MAX_PULSES = 4;
export const BLOOM_LEVELS = 4;
export const SCULPT_SIZE = 256;
export const SCULPT_SPAN = 48;
export const MAX_CELLS = 160000;
export const SUN: [number, number, number] = [-0.81, 0.58, -0.02];

export const DIRECTIONS: Record<TopographyDirection, [number, number]> = {
  forward: [0, 1],
  backward: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};

export const HOVER_EFFECTS: TopographyHoverEffect[] = [
  "lift",
  "trace",
  "light",
];
export const MARKER_STYLES: Record<TopographyMarkers, number> = {
  none: -1,
  plus: 0,
  dots: 1,
};
export const MARKER_SPACING = 1.25;
