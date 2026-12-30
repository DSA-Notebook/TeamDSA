/**
 * Official React Bits Component Reference: ParticleText
 * Source: Supplied React Bits ParticleText Canvas implementation
 *
 * Adapted for SMART ZERO TypeScript architecture:
 * - Derived DOM ownership via `resolveDomOwnership`
 * - Added `align` ("left" | "center") and `paused` props for flush layout & GPU rest
 * - Added explicit fallback rendering when 2D canvas is unavailable (headless/constrained envs)
 */

import React, { useEffect, useRef, useState } from "react";

import { mountParticleTextEngine } from "./particle-text/engine";

import "./ParticleText.css";

import type {
  ParticleTextHighlightMode,
  ParticleTextIntro,
  ParticleTextProps,
  ParticleTextShape,
  ParticleTextTrigger,
  ResolvedSettings,
} from "./particle-text/types";

export type {
  ParticleTextShape,
  ParticleTextIntro,
  ParticleTextHighlightMode,
  ParticleTextTrigger,
  ParticleTextProps,
};

const ParticleText: React.FC<ParticleTextProps> = ({
  text = "SMART ZERO",
  particleSize = 2,
  density = 4,
  color = "#101828",
  revealColor,
  highlightColor = "#2563EB",
  highlightMode = "motion",
  shape = "circle",
  intro = "gather",
  scatter = 140,
  gatherDuration = 1400,
  stagger = 360,
  clickBurst = true,
  burstStrength = 0.9,
  pointerRepel = 36,
  repelRadius = 110,
  idleDrift = 0.35,
  trigger = "mount",
  fontSize = "clamp(2.1rem, 4.8vw, 4.4rem)",
  fontWeight = 800,
  fontFamily = "inherit",
  glow = true,
  align = "left",
  paused = false,
  className = "",
  style,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wakeRef = useRef<() => void>(() => {});
  const [canvasUnavailable, setCanvasUnavailable] = useState(false);

  const settingsRef = useRef<ResolvedSettings>({
    text,
    particleSize,
    density,
    color,
    revealColor,
    highlightColor,
    highlightMode,
    shape,
    intro,
    scatter,
    gatherDuration,
    stagger,
    clickBurst,
    burstStrength,
    pointerRepel,
    repelRadius,
    idleDrift,
    trigger,
    fontSize,
    fontWeight,
    fontFamily,
    glow,
    align,
    paused,
  });

  useEffect(() => {
    settingsRef.current = {
      text,
      particleSize,
      density,
      color,
      revealColor,
      highlightColor,
      highlightMode,
      shape,
      intro,
      scatter,
      gatherDuration,
      stagger,
      clickBurst,
      burstStrength,
      pointerRepel,
      repelRadius,
      idleDrift,
      trigger,
      fontSize,
      fontWeight,
      fontFamily,
      glow,
      align,
      paused,
    };
    if (!paused) {
      wakeRef.current();
    }
  });

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) {
      return undefined;
    }

    return mountParticleTextEngine({
      container,
      canvas,
      settingsRef,
      wakeRef,
      setCanvasUnavailable,
    });
  }, []);

  return (
    <div
      ref={containerRef}
      data-reactbits-component="ParticleText"
      role="img"
      aria-label={text}
      className={`particle-text ${className}`.trim()}
      style={style}
    >
      {!canvasUnavailable ? (
        <>
          <canvas
            ref={canvasRef}
            className="particle-text__canvas"
            aria-hidden="true"
          />
          <span className="particle-text__sr">{text}</span>
        </>
      ) : (
        <span
          className="particle-text__fallback"
          style={{
            color,
            fontWeight,
            fontSize: typeof fontSize === "number" ? `${fontSize}px` : fontSize,
            fontFamily,
            justifyContent: align === "left" ? "flex-start" : "center",
          }}
        >
          {text}
        </span>
      )}
    </div>
  );
};

export default ParticleText;
