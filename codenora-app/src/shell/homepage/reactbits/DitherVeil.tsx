/**
 * Official React Bits Component Reference: DitherVeil
 * Source: Supplied React Bits DitherVeil OGL shader implementation
 *
 * Adapted for SMART ZERO TypeScript architecture:
 * - Derived DOM ownership via `resolveDomOwnership`
 * - Graceful WebGL probe & fallback image preview when WebGL/WebGL2 is unavailable
 * - Supports explicit `paused` gating alongside IntersectionObserver
 */

import React, { useEffect, useRef, useState } from "react";

import { mountDitherVeilEngine } from "./dither-veil/engine";

import "./DitherVeil.css";

import type {
  DitherVeilFit,
  DitherVeilPalette,
  DitherVeilPattern,
  DitherVeilProps,
  VeilSettings,
} from "./dither-veil/types";

export type {
  DitherVeilFit,
  DitherVeilPattern,
  DitherVeilPalette,
  DitherVeilProps,
};

const DitherVeil: React.FC<DitherVeilProps> = ({
  src,
  alt = "Interactive dither reveal diagram",
  fit = "cover",
  pattern = "floyd",
  pixelSize = 2,
  levels = 2,
  palette = "duotone",
  inkColor = "#0b142d",
  paperColor = "#38bdf8",
  contrast = 1.18,
  brightness = 0,
  revealRadius = 190,
  softness = 0.62,
  linger = 1,
  rimColor = "#a78bfa",
  rim = 0.16,
  reverse = false,
  wander = false,
  clickBurst = true,
  paused = false,
  className = "",
  style,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const wakeRef = useRef<() => void>(() => {});
  const [fallbackMode, setFallbackMode] = useState(false);

  const settingsRef = useRef<VeilSettings>({
    fit,
    pattern,
    pixelSize,
    levels,
    palette,
    inkColor,
    paperColor,
    contrast,
    brightness,
    revealRadius,
    softness,
    linger,
    rimColor,
    rim,
    reverse,
    wander,
    clickBurst,
    paused,
  });

  useEffect(() => {
    settingsRef.current = {
      fit,
      pattern,
      pixelSize,
      levels,
      palette,
      inkColor,
      paperColor,
      contrast,
      brightness,
      revealRadius,
      softness,
      linger,
      rimColor,
      rim,
      reverse,
      wander,
      clickBurst,
      paused,
    };
    if (!paused) {
      wakeRef.current();
    }
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return undefined;
    }

    return mountDitherVeilEngine({
      container,
      src,
      settingsRef,
      wakeRef,
      setFallbackMode,
    });
  }, [src]);

  return (
    <div
      ref={containerRef}
      data-reactbits-component="DitherVeil"
      className={`dither-veil ${className}`.trim()}
      style={style}
    >
      {fallbackMode && (
        <img
          src={src}
          alt={alt}
          className="dither-veil-fallback"
          draggable={false}
        />
      )}
    </div>
  );
};

export default DitherVeil;
