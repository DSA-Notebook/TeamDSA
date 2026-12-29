/**
 * Official React Bits Component: TechText
 * Source: https://www.reactbits.dev/text-animations/tech-text (TechText-TS-CSS)
 *
 * Adapted for SMART ZERO architecture:
 * - Resolves ownerDocument / ownerWindow from mounted container node
 * - Preserves full interactive canvas dashed-vector reveal, spring physics, and intro modes
 * - Includes safe JSDOM/fallback metric guards and accessible semantic text
 */

import { useEffect, useRef, useState } from "react";

import { mountTechTextEngine } from "./tech-text/engine";

import "./TechText.css";

import type { Settings, TechTextProps } from "./tech-text/types";

export type { TechTextProps };

const TechText = ({
  text = "React Bits",
  fontFamily = "",
  fontWeight = 600,
  fontSize = 150,
  letterSpacing = -0.05,
  color = "currentColor",
  accentColor = "currentColor",
  align = "center",
  reach = 200,
  softness = 0.7,
  dashLength = 4,
  dashGap = 2,
  strokeWidth = 1.5,
  lineStyle = "dashed",
  reveal = "letter",
  specks = 15,
  selection = true,
  labels = true,
  draggable = true,
  bounce = 0.4,
  sweep = true,
  speed = 1,
  clickKick = true,
  intro = "none",
  introDuration = 2,
  guides = false,
  className = "",
  style,
}: TechTextProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settingsRef = useRef<Settings | null>(null);
  const wakeRef = useRef<() => void>(() => {});
  const [canvasUnavailable, setCanvasUnavailable] = useState(false);

  useEffect(() => {
    settingsRef.current = {
      text,
      fontFamily,
      fontWeight,
      fontSize,
      letterSpacing,
      color,
      accentColor,
      align,
      reach,
      softness,
      dashLength,
      dashGap,
      strokeWidth,
      lineStyle,
      reveal,
      specks,
      selection,
      labels,
      draggable,
      bounce,
      sweep,
      speed,
      clickKick,
      intro,
      introDuration,
      guides,
    };
    wakeRef.current();
  });

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) {
      return undefined;
    }

    return mountTechTextEngine({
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
      className={`tech-text ${className}`.trim()}
      style={style}
      data-reactbits-component="TechText"
      role="img"
      aria-label={text}
    >
      <span className="visually-hidden">{text}</span>
      {canvasUnavailable ? (
        <span
          className="tech-text-fallback"
          style={{
            color,
            fontWeight,
            fontSize: `clamp(28px, 4.4vw, ${fontSize}px)`,
            fontFamily: fontFamily || "inherit",
            justifyContent:
              align === "left"
                ? "flex-start"
                : align === "right"
                ? "flex-end"
                : "center",
          }}
        >
          {text}
        </span>
      ) : (
        <canvas ref={canvasRef} className="tech-text-canvas" />
      )}
    </div>
  );
};

export default TechText;
