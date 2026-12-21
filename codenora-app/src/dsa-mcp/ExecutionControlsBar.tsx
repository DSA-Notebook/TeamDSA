/**
 * DSA Notebook — Minimal Floating Execution Controls
 *
 * Strictly TWO primary controls matching the Stitch design:
 *   1. Play / Pause — automatically steps through the algorithm
 *   2. Next Step — advances exactly one meaningful step
 *
 * No timeline, no progress bar, no step counter, no execution log.
 */

import React from "react";

import { SZ_LAYERS } from "../platform/constants/layers";
import { IconNextStep, IconPause, IconPlay } from "./DsaIcons";
import { useLiquidGlass, useLiquidPressSpring } from "./useLiquidGlass";

export interface ExecutionControlsBarProps {
  isPlaying: boolean;
  canPlay: boolean;
  canNext: boolean;
  isProcessing?: boolean;
  onTogglePlay: () => void;
  onNextStep: () => void;
}

export const ExecutionControlsBar: React.FC<ExecutionControlsBarProps> = ({
  isPlaying,
  canPlay,
  canNext,
  isProcessing = false,
  onTogglePlay,
  onNextStep,
}) => {
  const barGlassRef = useLiquidGlass<HTMLDivElement>("capsuleBar");
  const playPress = useLiquidPressSpring<HTMLButtonElement>();
  const nextPress = useLiquidPressSpring<HTMLButtonElement>();
  const playDisabled = isProcessing || (!canPlay && !isPlaying);
  const nextDisabled = isProcessing || isPlaying || !canNext;

  return (
    <div
      ref={barGlassRef}
      role="group"
      aria-label="Algorithm execution controls"
      data-testid="execution-controls-bar"
      className="dsa-liquid-glass dsa-liquid-glass--capsule"
      style={{
        position: "absolute",
        left: "16px",
        bottom: "16px",
        padding: "4px",
        display: "flex",
        alignItems: "center",
        gap: "4px",
        borderRadius: "9999px",
        zIndex: SZ_LAYERS.FLOATING_CONTROLS + 10,
        pointerEvents: "auto",
      }}
    >
      <button
        ref={playPress.ref}
        type="button"
        data-testid="execution-play-btn"
        aria-label={isPlaying ? "Pause algorithm" : "Play algorithm"}
        aria-pressed={isPlaying}
        title={isPlaying ? "Pause" : "Play"}
        disabled={playDisabled}
        onClick={onTogglePlay}
        {...playPress.handlers}
        className={`dsa-glass-btn${isPlaying ? " is-playing" : ""}`}
        style={{
          width: "36px",
          height: "36px",
          borderRadius: "50%",
          color: isPlaying
            ? "var(--dsa-primary)"
            : playDisabled
              ? "var(--dsa-on-surface-secondary)"
              : "var(--dsa-on-surface)",
        }}
      >
        <span key={isPlaying ? "pause" : "play"} className="dsa-icon-swap">
          {isPlaying ? <IconPause size={18} /> : <IconPlay size={18} />}
        </span>
      </button>

      <button
        ref={nextPress.ref}
        type="button"
        data-testid="execution-next-btn"
        aria-label="Next step"
        title="Next Step"
        disabled={nextDisabled}
        onClick={onNextStep}
        {...nextPress.handlers}
        className="dsa-glass-btn"
        style={{
          width: "36px",
          height: "36px",
          borderRadius: "50%",
          color: nextDisabled
            ? "var(--dsa-on-surface-secondary)"
            : "var(--dsa-on-surface)",
        }}
      >
        <IconNextStep size={18} />
      </button>
    </div>
  );
};
