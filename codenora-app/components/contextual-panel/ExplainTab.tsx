import React from "react";

import type { ExplainModel, OverlayDirectionalControls } from "./types";

export interface ExplainTabProps {
  explainData?: ExplainModel;
  overlayControls?: OverlayDirectionalControls;
}

export const ExplainTab: React.FC<ExplainTabProps> = ({
  explainData,
  overlayControls,
}) => {
  return (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "14px",
                }}
              >
                <h3 className="cognora-contextual-panel__section-title">
                  {explainData?.title || "Step Insight"}
                </h3>
                <p
                  style={{
                    fontSize: "12.5px",
                    color: "#475569",
                    lineHeight: 1.6,
                  }}
                >
                  {explainData?.explanation ||
                    "Examine the semantic transition and causal mechanisms driving this state change."}
                </p>

                {explainData?.whatChanged && (
                  <div
                    style={{
                      background: "#f1f5f9",
                      border: "1px solid #e2e8f0",
                      borderRadius: "12px",
                      padding: "12px",
                      fontSize: "12px",
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 700,
                        color: "#0f172a",
                        marginBottom: "4px",
                      }}
                    >
                      What Changed
                    </div>
                    <div style={{ color: "#334155", lineHeight: 1.5 }}>
                      {explainData.whatChanged}
                    </div>
                  </div>
                )}

                {explainData?.consequence && (
                  <div
                    style={{
                      background: "#f0fdf4",
                      border: "1px solid #bbf7d0",
                      borderRadius: "12px",
                      padding: "12px",
                      fontSize: "12px",
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 700,
                        color: "#166534",
                        marginBottom: "4px",
                      }}
                    >
                      Consequence & Invariants
                    </div>
                    <div style={{ color: "#15803d", lineHeight: 1.5 }}>
                      {explainData.consequence}
                    </div>
                  </div>
                )}

                {explainData?.calculations && (
                  <div
                    style={{
                      background: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      borderRadius: "12px",
                      padding: "12px",
                      fontSize: "12px",
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 700,
                        color: "#0f172a",
                        marginBottom: "4px",
                      }}
                    >
                      Calculations
                    </div>
                    <div style={{ color: "#334155", fontFamily: "monospace" }}>
                      {explainData.calculations}
                    </div>
                  </div>
                )}

                {explainData?.insight && (
                  <div
                    style={{
                      background: "#eff6ff",
                      border: "1px solid #dbeafe",
                      borderRadius: "12px",
                      padding: "12px",
                      fontSize: "12px",
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 700,
                        color: "#1d4ed8",
                        marginBottom: "4px",
                      }}
                    >
                      Key Invariant & Rule
                    </div>
                    <div style={{ color: "#1e3a8a", lineHeight: 1.5 }}>
                      {explainData.insight}
                    </div>
                  </div>
                )}

                {/* Contextual Overlay Position Controls (progressive disclosure) */}
                {overlayControls?.canMove && (
                  <div
                    className="cognora-contextual-panel__overlay-section"
                    data-purpose="overlay-position-controls"
                  >
                    <div className="cognora-contextual-panel__overlay-header">
                      <span className="title">Explanation Card Position</span>
                      {overlayControls.isOverridden &&
                        overlayControls.onResetAuto && (
                          <button
                            type="button"
                            className="reset-btn"
                            onClick={overlayControls.onResetAuto}
                            title="Reset to automatic placement"
                            aria-label="Reset explanation position"
                          >
                            Auto Align
                          </button>
                        )}
                    </div>
                    <div
                      className="cognora-overlay-dpad"
                      role="group"
                      aria-label="Explanation overlay position controls"
                    >
                      <div className="cognora-overlay-dpad__row">
                        <button
                          type="button"
                          className="cognora-overlay-dpad__btn"
                          onClick={overlayControls.onMoveUp}
                          title="Move explanation up"
                          aria-label="Move explanation up"
                        >
                          <svg
                            style={{ width: "14px", height: "14px" }}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              d="M5 15l7-7 7 7"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2.4"
                            />
                          </svg>
                        </button>
                      </div>
                      <div className="cognora-overlay-dpad__row">
                        <button
                          type="button"
                          className="cognora-overlay-dpad__btn"
                          onClick={overlayControls.onMoveLeft}
                          title="Move explanation left"
                          aria-label="Move explanation left"
                        >
                          <svg
                            style={{ width: "14px", height: "14px" }}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              d="M15 19l-7-7 7-7"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2.4"
                            />
                          </svg>
                        </button>
                        <button
                          type="button"
                          className="cognora-overlay-dpad__btn cognora-overlay-dpad__btn--center"
                          onClick={overlayControls.onResetAuto}
                          title={
                            overlayControls.isOverridden
                              ? "Reset to automatic placement"
                              : "Overlay is automatically positioned"
                          }
                          aria-label="Reset to automatic placement"
                        >
                          <span className="cognora-overlay-dpad__center-dot" />
                        </button>
                        <button
                          type="button"
                          className="cognora-overlay-dpad__btn"
                          onClick={overlayControls.onMoveRight}
                          title="Move explanation right"
                          aria-label="Move explanation right"
                        >
                          <svg
                            style={{ width: "14px", height: "14px" }}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              d="M9 5l7 7-7 7"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2.4"
                            />
                          </svg>
                        </button>
                      </div>
                      <div className="cognora-overlay-dpad__row">
                        <button
                          type="button"
                          className="cognora-overlay-dpad__btn"
                          onClick={overlayControls.onMoveDown}
                          title="Move explanation down"
                          aria-label="Move explanation down"
                        >
                          <svg
                            style={{ width: "14px", height: "14px" }}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              d="M19 9l-7 7-7-7"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2.4"
                            />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
  );
};
