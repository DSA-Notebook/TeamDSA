import React from "react";

import {
  IconDiamond,
  IconEraser,
  IconFrame,
  IconLaser,
  IconLine,
} from "../SmartZeroIcons";

import type { DrawingToolType } from "../SmartZeroDrawingToolbar";

export interface ShapesTabProps {
  activeTool: string;
  arrowType: "sharp" | "round" | "elbow";
  onSelectTool: (tool: DrawingToolType) => void;
  onClose: () => void;
  onArrowTypeChange: (type: "sharp" | "round" | "elbow") => void;
}

export const ShapesTab: React.FC<ShapesTabProps> = ({
  activeTool,
  arrowType,
  onSelectTool,
  onClose,
  onArrowTypeChange: handleArrowTypeChange,
}) => {
  return (
          <>
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Additional Tools</span>
              </div>
              <div className="cognora-customizer-panel__tools-grid">
                <button
                  type="button"
                  className={`cognora-customizer-panel__tool-card ${
                    activeTool === "diamond" ? "active" : ""
                  }`}
                  onClick={() => {
                    onSelectTool("diamond");
                    onClose();
                  }}
                >
                  <IconDiamond size={16} />
                  <span>Diamond</span>
                </button>

                <button
                  type="button"
                  className={`cognora-customizer-panel__tool-card ${
                    activeTool === "line" ? "active" : ""
                  }`}
                  onClick={() => {
                    onSelectTool("line");
                    onClose();
                  }}
                >
                  <IconLine size={16} />
                  <span>Straight Line</span>
                </button>

                <button
                  type="button"
                  className={`cognora-customizer-panel__tool-card ${
                    activeTool === "eraser" ? "active" : ""
                  }`}
                  onClick={() => {
                    onSelectTool("eraser");
                    onClose();
                  }}
                >
                  <IconEraser size={16} />
                  <span>Eraser</span>
                </button>

                <button
                  type="button"
                  className={`cognora-customizer-panel__tool-card ${
                    activeTool === "frame" ? "active" : ""
                  }`}
                  onClick={() => {
                    onSelectTool("frame");
                    onClose();
                  }}
                >
                  <IconFrame size={16} />
                  <span>Frame</span>
                </button>

                <button
                  type="button"
                  className={`cognora-customizer-panel__tool-card ${
                    activeTool === "laser" ? "active" : ""
                  }`}
                  onClick={() => {
                    onSelectTool("laser");
                    onClose();
                  }}
                  style={{ gridColumn: "span 2" }}
                >
                  <IconLaser size={16} />
                  <span>Laser Pointer</span>
                </button>
              </div>
            </div>

            {/* Arrow Routing */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Arrow Routing</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    arrowType === "sharp" ? "active" : ""
                  }`}
                  onClick={() => handleArrowTypeChange("sharp")}
                >
                  Straight
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    arrowType === "round" ? "active" : ""
                  }`}
                  onClick={() => handleArrowTypeChange("round")}
                >
                  Curved
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    arrowType === "elbow" ? "active" : ""
                  }`}
                  onClick={() => handleArrowTypeChange("elbow")}
                >
                  Elbow (90°)
                </button>
              </div>
            </div>
          </>
  );
};
