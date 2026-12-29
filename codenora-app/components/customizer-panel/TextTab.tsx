import React from "react";

import {
  IconAlignCenter,
  IconAlignLeft,
  IconAlignRight,
} from "../SmartZeroIcons";

export interface TextTabProps {
  fontFamily: number;
  fontSize: number;
  textAlign: "left" | "center" | "right";
  onFontFamilyChange: (fam: number) => void;
  onFontSizeChange: (size: number) => void;
  onTextAlignChange: (align: "left" | "center" | "right") => void;
}

export const TextTab: React.FC<TextTabProps> = ({
  fontFamily,
  fontSize,
  textAlign,
  onFontFamilyChange: handleFontFamilyChange,
  onFontSizeChange: handleFontSizeChange,
  onTextAlignChange: handleTextAlignChange,
}) => {
  return (
          <>
            {/* Font Family */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Font Family</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontFamily === 1 ? "active" : ""
                  }`}
                  onClick={() => handleFontFamilyChange(1)}
                  style={{ fontFamily: "Virgil, cursive" }}
                >
                  Handwritten
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontFamily === 2 ? "active" : ""
                  }`}
                  onClick={() => handleFontFamilyChange(2)}
                  style={{ fontFamily: "sans-serif" }}
                >
                  Normal
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontFamily === 3 ? "active" : ""
                  }`}
                  onClick={() => handleFontFamilyChange(3)}
                >
                  Heading
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontFamily === 4 ? "active" : ""
                  }`}
                  onClick={() => handleFontFamilyChange(4)}
                  style={{ fontFamily: "monospace" }}
                >
                  Code
                </button>
              </div>
            </div>

            {/* Font Size */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Font Size</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontSize === 16 ? "active" : ""
                  }`}
                  onClick={() => handleFontSizeChange(16)}
                >
                  Small
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontSize === 20 ? "active" : ""
                  }`}
                  onClick={() => handleFontSizeChange(20)}
                >
                  Medium
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontSize === 28 ? "active" : ""
                  }`}
                  onClick={() => handleFontSizeChange(28)}
                >
                  Large
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontSize === 36 ? "active" : ""
                  }`}
                  onClick={() => handleFontSizeChange(36)}
                >
                  X-Large
                </button>
              </div>
            </div>

            {/* Text Alignment */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Alignment</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    textAlign === "left" ? "active" : ""
                  }`}
                  onClick={() => handleTextAlignChange("left")}
                >
                  <IconAlignLeft size={14} />
                  <span>Left</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    textAlign === "center" ? "active" : ""
                  }`}
                  onClick={() => handleTextAlignChange("center")}
                >
                  <IconAlignCenter size={14} />
                  <span>Center</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    textAlign === "right" ? "active" : ""
                  }`}
                  onClick={() => handleTextAlignChange("right")}
                >
                  <IconAlignRight size={14} />
                  <span>Right</span>
                </button>
              </div>
            </div>
          </>
  );
};
