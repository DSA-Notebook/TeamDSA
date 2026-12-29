import React from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { IconGrid, IconTheme, IconTrash } from "../SmartZeroIcons";
import { CANVAS_COLORS } from "./constants";

export interface CanvasTabProps {
  canvasBg: string;
  gridEnabled: boolean;
  theme: "light" | "dark";
  excalidrawAPI?: ExcalidrawImperativeAPI | null;
  onCanvasBgChange: (color: string) => void;
  onToggleGrid: () => void;
  onToggleTheme: () => void;
  onClose: () => void;
}

export const CanvasTab: React.FC<CanvasTabProps> = ({
  canvasBg,
  gridEnabled,
  theme,
  excalidrawAPI,
  onCanvasBgChange: handleCanvasBgChange,
  onToggleGrid: handleToggleGrid,
  onToggleTheme: handleToggleTheme,
  onClose,
}) => {
  return (
          <>
            {/* Canvas Surface Color */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Canvas Surface</span>
                <span className="cognora-customizer-panel__section-val">{canvasBg}</span>
              </div>
              <div className="cognora-customizer-panel__swatches-row">
                {CANVAS_COLORS.map(({ label, color }) => (
                  <button
                    key={color}
                    type="button"
                    className={`cognora-customizer-panel__swatch ${
                      canvasBg.toLowerCase() === color.toLowerCase() ? "active" : ""
                    }`}
                    style={{ backgroundColor: color }}
                    onClick={() => handleCanvasBgChange(color)}
                    title={label}
                  />
                ))}
              </div>
            </div>

            {/* Grid & Theme */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Environment</span>
              </div>
              <div className="cognora-customizer-panel__tools-grid">
                <button
                  type="button"
                  className={`cognora-customizer-panel__tool-card ${
                    gridEnabled ? "active" : ""
                  }`}
                  onClick={handleToggleGrid}
                >
                  <IconGrid size={15} />
                  <span>{gridEnabled ? "Grid On" : "Grid Off"}</span>
                </button>

                <button
                  type="button"
                  className="cognora-customizer-panel__tool-card"
                  onClick={handleToggleTheme}
                >
                  <IconTheme size={15} />
                  <span>{theme === "dark" ? "Dark Mode" : "Light Mode"}</span>
                </button>
              </div>
            </div>

            {/* Clear Board */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Canvas Board</span>
              </div>
              <button
                type="button"
                className="cognora-customizer-panel__tool-card"
                style={{ width: "100%", justifyContent: "center", color: "#dc2626" }}
                onClick={() => {
                  if (confirm("Are you sure you want to clear the canvas?")) {
                    excalidrawAPI?.updateScene({ elements: [] });
                    onClose();
                  }
                }}
              >
                <IconTrash size={15} color="#dc2626" />
                <span>Clear Entire Canvas</span>
              </button>
            </div>
          </>
  );
};
