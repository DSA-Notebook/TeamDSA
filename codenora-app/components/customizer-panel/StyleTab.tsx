import React from "react";

import { IconPalette } from "../SmartZeroIcons";
import { FILL_COLORS, STROKE_COLORS } from "./constants";

export interface StyleTabProps {
  strokeColor: string;
  fillColor: string;
  fillStyle: "solid" | "hachure" | "cross-hatch";
  strokeWidth: number;
  strokeStyle: "solid" | "dashed" | "dotted";
  roughness: number;
  roundness: "sharp" | "round";
  opacity: number;
  onStrokeColorChange: (color: string) => void;
  onFillColorChange: (color: string) => void;
  onFillStyleChange: (style: "solid" | "hachure" | "cross-hatch") => void;
  onStrokeWidthChange: (width: number) => void;
  onStrokeStyleChange: (style: "solid" | "dashed" | "dotted") => void;
  onRoughnessChange: (rough: number) => void;
  onRoundnessChange: (round: "sharp" | "round") => void;
  onOpacityChange: (val: number) => void;
}

export const StyleTab: React.FC<StyleTabProps> = ({
  strokeColor,
  fillColor,
  fillStyle,
  strokeWidth,
  strokeStyle,
  roughness,
  roundness,
  opacity,
  onStrokeColorChange: handleStrokeColorChange,
  onFillColorChange: handleFillColorChange,
  onFillStyleChange: handleFillStyleChange,
  onStrokeWidthChange: handleStrokeWidthChange,
  onStrokeStyleChange: handleStrokeStyleChange,
  onRoughnessChange: handleRoughnessChange,
  onRoundnessChange: handleRoundnessChange,
  onOpacityChange: handleOpacityChange,
}) => {
  return (
          <>
            {/* Stroke / Pen Color */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Stroke Color</span>
                <span className="cognora-customizer-panel__section-val">{strokeColor}</span>
              </div>
              <div className="cognora-customizer-panel__swatches-row">
                {STROKE_COLORS.map(({ label, color }) => (
                  <button
                    key={color}
                    type="button"
                    className={`cognora-customizer-panel__swatch ${
                      strokeColor.toLowerCase() === color.toLowerCase() ? "active" : ""
                    }`}
                    style={{ backgroundColor: color }}
                    onClick={() => handleStrokeColorChange(color)}
                    title={label}
                  />
                ))}
                {/* Custom Color Pipette */}
                <label
                  className="cognora-customizer-panel__custom-picker-btn"
                  title="Pick custom stroke color"
                >
                  <IconPalette size={13} color="#64748b" />
                  <input
                    type="color"
                    value={strokeColor.startsWith("#") ? strokeColor : "#1e1e1e"}
                    onChange={(e) => handleStrokeColorChange(e.target.value)}
                  />
                </label>
              </div>
            </div>

            {/* Fill Color */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Fill Color</span>
                <span className="cognora-customizer-panel__section-val">
                  {fillColor === "transparent" ? "None" : fillColor}
                </span>
              </div>
              <div className="cognora-customizer-panel__swatches-row">
                {FILL_COLORS.map(({ label, color }) => (
                  <button
                    key={color}
                    type="button"
                    className={`cognora-customizer-panel__swatch ${
                      color === "transparent" ? "transparent" : ""
                    } ${
                      fillColor.toLowerCase() === color.toLowerCase() ? "active" : ""
                    }`}
                    style={{
                      backgroundColor: color === "transparent" ? undefined : color,
                    }}
                    onClick={() => handleFillColorChange(color)}
                    title={label}
                  />
                ))}
                {/* Custom Fill Pipette */}
                <label
                  className="cognora-customizer-panel__custom-picker-btn"
                  title="Pick custom fill color"
                >
                  <IconPalette size={13} color="#64748b" />
                  <input
                    type="color"
                    value={fillColor.startsWith("#") ? fillColor : "#ffffff"}
                    onChange={(e) => handleFillColorChange(e.target.value)}
                  />
                </label>
              </div>
            </div>

            {/* Fill Style */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Fill Style</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fillStyle === "solid" ? "active" : ""
                  }`}
                  onClick={() => handleFillStyleChange("solid")}
                >
                  Solid
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fillStyle === "hachure" ? "active" : ""
                  }`}
                  onClick={() => handleFillStyleChange("hachure")}
                >
                  Hachure
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fillStyle === "cross-hatch" ? "active" : ""
                  }`}
                  onClick={() => handleFillStyleChange("cross-hatch")}
                >
                  Cross-hatch
                </button>
              </div>
            </div>

            {/* Stroke Width */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Stroke Width</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    strokeWidth === 1 ? "active" : ""
                  }`}
                  onClick={() => handleStrokeWidthChange(1)}
                  title="Thin (1px)"
                >
                  <span className="cognora-customizer-panel__line-preview">
                    <svg width="28" height="4"><line x1="0" y1="2" x2="28" y2="2" stroke="currentColor" strokeWidth="1" /></svg>
                  </span>
                  <span>1px</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    strokeWidth === 2 ? "active" : ""
                  }`}
                  onClick={() => handleStrokeWidthChange(2)}
                  title="Normal (2px)"
                >
                  <span className="cognora-customizer-panel__line-preview">
                    <svg width="28" height="4"><line x1="0" y1="2" x2="28" y2="2" stroke="currentColor" strokeWidth="2" /></svg>
                  </span>
                  <span>2px</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    strokeWidth === 4 ? "active" : ""
                  }`}
                  onClick={() => handleStrokeWidthChange(4)}
                  title="Bold (4px)"
                >
                  <span className="cognora-customizer-panel__line-preview">
                    <svg width="28" height="4"><line x1="0" y1="2" x2="28" y2="2" stroke="currentColor" strokeWidth="3.5" /></svg>
                  </span>
                  <span>4px</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    strokeWidth === 8 ? "active" : ""
                  }`}
                  onClick={() => handleStrokeWidthChange(8)}
                  title="Extra Bold (8px)"
                >
                  <span className="cognora-customizer-panel__line-preview">
                    <svg width="28" height="4"><line x1="0" y1="2" x2="28" y2="2" stroke="currentColor" strokeWidth="5.5" /></svg>
                  </span>
                  <span>8px</span>
                </button>
              </div>
            </div>

            {/* Stroke Style */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Stroke Style</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    strokeStyle === "solid" ? "active" : ""
                  }`}
                  onClick={() => handleStrokeStyleChange("solid")}
                >
                  <svg width="32" height="4"><line x1="0" y1="2" x2="32" y2="2" stroke="currentColor" strokeWidth="2" /></svg>
                  <span>Solid</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    strokeStyle === "dashed" ? "active" : ""
                  }`}
                  onClick={() => handleStrokeStyleChange("dashed")}
                >
                  <svg width="32" height="4"><line x1="0" y1="2" x2="32" y2="2" stroke="currentColor" strokeWidth="2" strokeDasharray="5 3" /></svg>
                  <span>Dashed</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    strokeStyle === "dotted" ? "active" : ""
                  }`}
                  onClick={() => handleStrokeStyleChange("dotted")}
                >
                  <svg width="32" height="4"><line x1="0" y1="2" x2="32" y2="2" stroke="currentColor" strokeWidth="2.5" strokeDasharray="2 3" strokeLinecap="round" /></svg>
                  <span>Dotted</span>
                </button>
              </div>
            </div>

            {/* Sloppiness / Roughness */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Roughness</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    roughness === 0 ? "active" : ""
                  }`}
                  onClick={() => handleRoughnessChange(0)}
                >
                  Architect
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    roughness === 1 ? "active" : ""
                  }`}
                  onClick={() => handleRoughnessChange(1)}
                >
                  Artist
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    roughness === 2 ? "active" : ""
                  }`}
                  onClick={() => handleRoughnessChange(2)}
                >
                  Cartoonist
                </button>
              </div>
            </div>

            {/* Corners / Edges */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Corners</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    roundness === "sharp" ? "active" : ""
                  }`}
                  onClick={() => handleRoundnessChange("sharp")}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M4 20V4H20" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" /></svg>
                  <span>Sharp</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    roundness === "round" ? "active" : ""
                  }`}
                  onClick={() => handleRoundnessChange("round")}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M4 20V12C4 7.58 7.58 4 12 4H20" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
                  <span>Round</span>
                </button>
              </div>
            </div>

            {/* Opacity */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Opacity</span>
              </div>
              <div className="cognora-customizer-panel__slider-wrap">
                <input
                  type="range"
                  min="10"
                  max="100"
                  step="5"
                  value={opacity}
                  onChange={(e) => handleOpacityChange(Number(e.target.value))}
                />
                <span className="cognora-customizer-panel__opacity-pill">{opacity}%</span>
              </div>
            </div>
          </>
  );
};
