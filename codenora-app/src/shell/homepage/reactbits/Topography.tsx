/**
 * Official React Bits Component Reference: Topography
 * Source: Supplied React Bits Topography WebGL2 implementation
 *
 * Adapted for SMART ZERO TypeScript architecture:
 * - Derived DOM ownership via `resolveDomOwnership` (no raw window/document globals)
 * - Automatic WebGL2 fallback when running in headless/software environments
 * - IntersectionObserver + explicit `paused` prop for off-screen GPU resting
 */

import React, { useEffect, useRef, useState } from "react";

import { mountTopographyEngine } from "./topography/engine";
import { clamp } from "./topography/math";
import { DIRECTIONS, HOVER_EFFECTS, MARKER_STYLES } from "./topography/types";

import "./Topography.css";

import type {
  ResolvedSettings,
  TopographyClickEffect,
  TopographyDirection,
  TopographyHoverEffect,
  TopographyMarkers,
  TopographyProps,
} from "./topography/types";

export type {
  TopographyDirection,
  TopographyHoverEffect,
  TopographyClickEffect,
  TopographyMarkers,
  TopographyProps,
};

const Topography: React.FC<TopographyProps> = ({
  color = "#3b82f6",
  lineCount = 20,
  lineWidth = 1.2,
  majorLines = true,
  elevation = 1,
  foreground = 0.2,
  scale = 1,
  detail = 0.35,
  tilt = 32,
  speed = 0.28,
  direction = "forward",
  morph = 0.22,
  glow = 0.45,
  depthOfField = 0.35,
  fog = 0.38,
  brightness = 1,
  opacity = 1,
  mouseInteraction = true,
  hoverEffect = "lift",
  mouseRadius = 1,
  mouseStrength = 0.65,
  trail = 0.3,
  parallax = 0.45,
  clickEffect = "pulse",
  markers = "none",
  glitch = 0,
  intro = true,
  lightMode = false,
  dpr,
  paused = false,
  className = "",
  style,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wakeRef = useRef<(() => void) | null>(null);
  const releaseRef = useRef<number>(0);
  const [generation, setGeneration] = useState(0);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const settings: ResolvedSettings = {
    color,
    lineCount: clamp(lineCount, 2, 80),
    lineWidth: Math.max(0.2, lineWidth),
    majorLines,
    elevation: clamp(elevation, 0, 3),
    foreground: clamp(foreground, 0, 1),
    scale: clamp(scale, 0.2, 5),
    detail: clamp(detail, 0, 1),
    tilt: clamp(tilt, 12, 90),
    speed,
    direction: DIRECTIONS[direction] ?? DIRECTIONS.forward,
    morph: Math.max(0, morph),
    glow: Math.max(0, glow),
    depthOfField: clamp(depthOfField, 0, 1),
    fog: clamp(fog, 0, 1),
    brightness: Math.max(0, brightness),
    opacity: clamp(opacity, 0, 1),
    mouseInteraction,
    hoverEffect: HOVER_EFFECTS.includes(hoverEffect) ? hoverEffect : "lift",
    mouseRadius: Math.max(0.1, mouseRadius),
    mouseStrength: Math.max(0, mouseStrength),
    trail: clamp(trail, 0, 1),
    parallax: clamp(parallax, 0, 1),
    clickEffect,
    markers: MARKER_STYLES[markers] ?? -1,
    glitch: clamp(glitch, 0, 1),
    intro,
    lightMode,
    dpr,
    paused,
  };

  const settingsRef = useRef<ResolvedSettings>(settings);
  settingsRef.current = settings;

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) {
      return undefined;
    }

    return mountTopographyEngine({
      container,
      canvas,
      settingsRef,
      wakeRef,
      releaseRef,
      setWebglUnavailable,
      onContextRestored: () => setGeneration((value) => value + 1),
    });
  }, [generation]);

  useEffect(() => {
    if (!paused) {
      wakeRef.current?.();
    }
  });

  return (
    <div
      ref={containerRef}
      data-reactbits-component="Topography"
      className={`topography-container ${className}`.trim()}
      style={style}
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        className="topography-canvas"
        aria-hidden="true"
      />
      {webglUnavailable && (
        <div className="topography-fallback" aria-hidden="true" />
      )}
    </div>
  );
};

export default Topography;
