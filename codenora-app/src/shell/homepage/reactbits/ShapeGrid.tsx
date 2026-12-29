/**
 * Official React Bits Component Reference: ShapeGrid
 * Source: Supplied React Bits ShapeGrid Canvas implementation
 *
 * Adapted for SMART ZERO TypeScript architecture:
 * - Derived DOM ownership via `resolveDomOwnership`
 * - Safe 2D canvas fallbacks when roundRect/IntersectionObserver are absent
 * - `pointer-events: none` container while staying interactive via `win` pointer listeners
 */

import React, { useEffect, useRef } from "react";

import { mountShapeGridEngine } from "./shape-grid/engine";
import { clamp, fadeMask, lightnessOf } from "./shape-grid/geometry";
import { DIRECTIONS, SHAPES } from "./shape-grid/types";

import "./ShapeGrid.css";

import type {
  ResolvedGridSettings,
  ShapeGridDirection,
  ShapeGridProps,
  ShapeGridShape,
} from "./shape-grid/types";

export type { ShapeGridShape, ShapeGridDirection, ShapeGridProps };

const ShapeGrid: React.FC<ShapeGridProps> = ({
  shape = "square",
  cellSize = 40,
  lineWidth = 1,
  direction = "diagonal",
  speed = 0.5,
  lineColor = "rgba(37, 99, 235, 0.14)",
  hoverColor = "#2563EB",
  hoverFillColor,
  fillOpacity = 0.16,
  rainbow = false,
  tiltX = 0,
  tiltY = 0,
  radius = 1.5,
  trail = 0.6,
  glow = 0.35,
  twinkle = 0,
  fade = 1,
  clickCascade = true,
  intro = true,
  opacity = 1,
  backgroundColor = "transparent",
  paused = false,
  dpr,
  className = "",
  style,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<{ redraw: () => void } | null>(null);

  const settingsRef = useRef<ResolvedGridSettings>({
    shape: SHAPES.includes(shape) ? shape : "square",
    cellSize: Math.max(8, cellSize),
    lineWidth: Math.max(0.25, lineWidth),
    direction: DIRECTIONS[direction] ? direction : "diagonal",
    speed: Math.max(0, speed),
    lineColor,
    hoverColor,
    hoverFillColor: hoverFillColor ?? hoverColor,
    fillOpacity: clamp(fillOpacity, 0, 1),
    rainbow,
    tone: clamp(lightnessOf(hoverColor), 0.45, 0.68),
    tiltX: clamp(tiltX, -70, 70),
    tiltY: clamp(tiltY, -70, 70),
    radius: Math.max(0, radius),
    trail: Math.max(0.05, trail),
    glow: clamp(glow, 0, 1),
    twinkle: clamp(twinkle, 0, 1),
    clickCascade,
    intro,
    paused,
    dpr,
  });

  settingsRef.current = {
    shape: SHAPES.includes(shape) ? shape : "square",
    cellSize: Math.max(8, cellSize),
    lineWidth: Math.max(0.25, lineWidth),
    direction: DIRECTIONS[direction] ? direction : "diagonal",
    speed: Math.max(0, speed),
    lineColor,
    hoverColor,
    hoverFillColor: hoverFillColor ?? hoverColor,
    fillOpacity: clamp(fillOpacity, 0, 1),
    rainbow,
    tone: clamp(lightnessOf(hoverColor), 0.45, 0.68),
    tiltX: clamp(tiltX, -70, 70),
    tiltY: clamp(tiltY, -70, 70),
    radius: Math.max(0, radius),
    trail: Math.max(0.05, trail),
    glow: clamp(glow, 0, 1),
    twinkle: clamp(twinkle, 0, 1),
    clickCascade,
    intro,
    paused,
    dpr,
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) {
      return undefined;
    }

    return mountShapeGridEngine({
      container,
      canvas,
      settingsRef,
      engineRef,
    });
  }, []);

  useEffect(() => {
    engineRef.current?.redraw();
  });

  const mask = fadeMask(clamp(fade, 0, 1));

  return (
    <div
      ref={containerRef}
      data-reactbits-component="ShapeGrid"
      className={`shape-grid ${className}`.trim()}
      aria-hidden="true"
      style={{
        opacity: clamp(opacity, 0, 1),
        backgroundColor,
        ...(mask === "none"
          ? null
          : {
              maskImage: mask,
              WebkitMaskImage: mask,
              maskComposite: "intersect",
              WebkitMaskComposite: "source-in",
            }),
        ...style,
      }}
    >
      <canvas
        ref={canvasRef}
        className="shape-grid-canvas"
        aria-hidden="true"
      />
    </div>
  );
};

export default ShapeGrid;
