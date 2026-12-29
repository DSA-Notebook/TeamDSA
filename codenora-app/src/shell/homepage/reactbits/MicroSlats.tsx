/**
 * Official React Bits Component: MicroSlats
 * Source: https://www.reactbits.dev/backgrounds/micro-slats (MicroSlats-TS-CSS)
 *
 * Adapted for SMART ZERO architecture:
 * - Resolves ownerDocument / ownerWindow from mounted container node
 * - Preserves full WebGL2 fluid-coupled micro-slat shaders via `ogl`
 * - Ensures background never traps pointer interactions (`pointer-events: none`)
 * - Adds safe fallback when WebGL2 is unavailable (e.g., JSDOM or disabled GPU)
 */

import { useEffect, useMemo, useRef, useState } from "react";

import { mountMicroSlatsEngine } from "./micro-slats/engine";
import { SWELL_PRESETS, parseColor } from "./micro-slats/types";

import "./MicroSlats.css";

import type {
  MicroSlatsProps,
  Settings,
  WaveValues,
} from "./micro-slats/types";

export type { MicroSlatsProps };

const MicroSlats = ({
  preset = "swell",
  color = "#A855F7",
  glintColor = "#ffffff",
  backgroundColor = "#000000",
  slatWidth = 10,
  slatHeight = 25,
  gap = 3,
  roundness = 0.75,
  scale,
  speed,
  direction,
  chop,
  stretch,
  glint,
  contrast,
  perspective,
  fog,
  interactive = true,
  cursorStrength = 1,
  cursorSize = 40,
  swirl = 0,
  trail = 1.4,
  lean = 0,
  intro = true,
  introDuration = 1.5,
  paused = false,
  className = "",
  style,
}: MicroSlatsProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<Settings | null>(null);
  const wakeRef = useRef<(() => void) | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);

  const base = SWELL_PRESETS[preset] || SWELL_PRESETS.swell;
  const pick = <K extends keyof WaveValues>(
    value: WaveValues[K] | undefined,
    key: K,
  ): WaveValues[K] =>
    value === undefined || value === null ? base[key] : value;

  const colors = useMemo(
    () => ({
      color: parseColor(color, [0.58, 0.77, 0.99, 1]),
      glintColor: parseColor(glintColor, [1, 1, 1, 1]),
      backgroundColor: parseColor(backgroundColor, [0, 0, 0, 0]),
    }),
    [color, glintColor, backgroundColor],
  );

  useEffect(() => {
    settingsRef.current = {
      ...colors,
      slatWidth,
      slatHeight,
      gap,
      roundness,
      scale: pick(scale, "scale"),
      speed: pick(speed, "speed"),
      direction: pick(direction, "direction"),
      chop: pick(chop, "chop"),
      stretch: pick(stretch, "stretch"),
      glint: pick(glint, "glint"),
      contrast: pick(contrast, "contrast"),
      perspective: pick(perspective, "perspective"),
      fog: pick(fog, "fog"),
      interactive,
      cursorStrength,
      cursorSize,
      swirl,
      trail,
      lean,
      intro,
      introDuration,
      paused,
    };
    wakeRef.current?.();
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return undefined;
    }

    return mountMicroSlatsEngine({
      container,
      settingsRef,
      wakeRef,
      setWebglFallback,
    });
  }, []);

  return (
    <div
      ref={containerRef}
      className={`micro-slats ${className}`.trim()}
      style={style}
      data-reactbits-component="MicroSlats"
      aria-hidden="true"
    >
      {webglFallback && <div className="micro-slats-fallback" />}
    </div>
  );
};

export default MicroSlats;
