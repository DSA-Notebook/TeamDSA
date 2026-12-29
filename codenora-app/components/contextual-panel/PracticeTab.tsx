import React from "react";

import type { PracticeModel } from "./types";

export interface PracticeTabProps {
  practiceData?: PracticeModel;
}

export const PracticeTab: React.FC<PracticeTabProps> = ({ practiceData }) => {
  return (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "14px",
                }}
              >
                <h3 className="cognora-contextual-panel__section-title">
                  Interactive Quiz
                </h3>
                <p
                  style={{
                    fontSize: "12.5px",
                    color: "#475569",
                    lineHeight: 1.5,
                  }}
                >
                  {practiceData?.question ||
                    "What would be the updated tentative distance to node D if edge (B, D) had weight 10 instead of 3?"}
                </p>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  {(
                    practiceData?.options || [
                      "15 (5 + 10)",
                      "12 (kept previous path)",
                      "Infinity",
                      "8 (no change)",
                    ]
                  ).map((opt, idx) => {
                    const isSelected = practiceData?.selectedOption === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "10px",
                          padding: "10px 14px",
                          borderRadius: "10px",
                          background: isSelected ? "#eff6ff" : "#ffffff",
                          border: isSelected
                            ? "1px solid #3b82f6"
                            : "1px solid #e2e8f0",
                          textAlign: "left",
                          fontSize: "12px",
                          fontWeight: isSelected ? 600 : 500,
                          color: isSelected ? "#1d4ed8" : "#334155",
                          cursor: "pointer",
                          transition: "all 0.15s ease",
                        }}
                        onClick={() => practiceData?.onSelectOption?.(idx)}
                      >
                        <div
                          style={{
                            width: "16px",
                            height: "16px",
                            borderRadius: "9999px",
                            border: isSelected
                              ? "5px solid #2563eb"
                              : "2px solid #cbd5e1",
                            background: "#ffffff",
                          }}
                        />
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>

                {practiceData?.onCheckAnswer && (
                  <button
                    type="button"
                    className="cognora-contextual-panel__run-btn"
                    onClick={practiceData.onCheckAnswer}
                  >
                    Check Answer
                  </button>
                )}

                {practiceData?.feedback && (
                  <div
                    style={{
                      background: practiceData.feedback.isCorrect
                        ? "#f0fdf4"
                        : "#fef2f2",
                      border: practiceData.feedback.isCorrect
                        ? "1px solid #bbf7d0"
                        : "1px solid #fecaca",
                      color: practiceData.feedback.isCorrect
                        ? "#166534"
                        : "#991b1b",
                      padding: "10px 14px",
                      borderRadius: "10px",
                      fontSize: "12px",
                      fontWeight: 500,
                    }}
                  >
                    {practiceData.feedback.message}
                  </div>
                )}
              </div>
  );
};
