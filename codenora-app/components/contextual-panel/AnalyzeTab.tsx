import React from "react";

import { SpecializedElementEditor } from "../SpecializedElementEditor";

import type { SpecializedElementEditorData } from "../SpecializedElementEditor";

import type { AnalyzeModel, StepperStep } from "./types";

export interface AnalyzeTabProps {
  analyzeData?: AnalyzeModel;
  steps: StepperStep[];
  currentStepNum: number;
  specializedEditor?: SpecializedElementEditorData | null;
  onApplySpecializedEdit?: (
    semanticId: string,
    elementType: string,
    nextProps: Record<string, any>,
  ) => void;
}

export const AnalyzeTab: React.FC<AnalyzeTabProps> = ({
  analyzeData,
  steps,
  currentStepNum,
  specializedEditor,
  onApplySpecializedEdit,
}) => {
  return (
              <>
                <div>
                  <h3 className="cognora-contextual-panel__section-title">
                    {analyzeData?.title || "Visual Analysis"}
                  </h3>
                  <p className="cognora-contextual-panel__section-desc">
                    {analyzeData?.subtitle ||
                      "Interactive step-by-step state inspection"}
                  </p>
                </div>

                {/* Operation Banner */}
                {analyzeData?.operation && (
                  <div className="cognora-contextual-panel__operation-banner">
                    <div className="operation-tag">
                      {analyzeData.statusBadge || "Active Operation"}
                    </div>
                    <div className="operation-name">
                      {analyzeData.operation}
                    </div>
                  </div>
                )}

                {/* Selected Object Intelligence Quick Actions */}
                {analyzeData?.selectedEntity?.quickActions &&
                  analyzeData.selectedEntity.quickActions.length > 0 && (
                    <div
                      style={{
                        background: "#f8fafc",
                        border: "1px solid #e2e8f0",
                        borderRadius: "12px",
                        padding: "12px",
                        marginBottom: "12px",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                          color: "#64748b",
                          marginBottom: "8px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <span>Focus: {analyzeData.selectedEntity.label}</span>
                        {analyzeData.selectedEntity.role && (
                          <span
                            style={{
                              background: "#e0f2fe",
                              color: "#0369a1",
                              padding: "1px 6px",
                              borderRadius: "4px",
                              fontSize: "10px",
                              textTransform: "none",
                            }}
                          >
                            {analyzeData.selectedEntity.role}
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: "6px",
                        }}
                      >
                        {analyzeData.selectedEntity.quickActions.map((qa) => (
                          <button
                            key={qa.id}
                            type="button"
                            style={{
                              background: "#ffffff",
                              border: "1px solid #cbd5e1",
                              borderRadius: "6px",
                              padding: "4px 8px",
                              fontSize: "11px",
                              fontWeight: 500,
                              color: "#1e293b",
                              cursor: "pointer",
                              transition: "all 0.15s ease",
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.borderColor = "#3b82f6";
                              e.currentTarget.style.color = "#1d4ed8";
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.borderColor = "#cbd5e1";
                              e.currentTarget.style.color = "#1e293b";
                            }}
                            onClick={qa.onClick}
                            title={qa.description}
                          >
                            {qa.label}
                          </button>
                        ))}
                      </div>
                      {analyzeData.selectedEntity.meaning && (
                        <p
                          style={{
                            margin: "8px 0 0",
                            fontSize: "12px",
                            color: "#334155",
                            lineHeight: 1.45,
                          }}
                        >
                          {analyzeData.selectedEntity.meaning}
                        </p>
                      )}
                      {analyzeData.selectedEntity.learningInsights &&
                        analyzeData.selectedEntity.learningInsights.length > 0 && (
                          <ul
                            style={{
                              margin: "6px 0 0",
                              paddingLeft: "16px",
                              fontSize: "11px",
                              color: "#475569",
                            }}
                          >
                            {analyzeData.selectedEntity.learningInsights.map((ins, i) => (
                              <li key={i}>{ins}</li>
                            ))}
                          </ul>
                        )}
                      {analyzeData.selectedEntity.relationships &&
                        analyzeData.selectedEntity.relationships.length > 0 && (
                          <div
                            style={{
                              marginTop: "8px",
                              display: "flex",
                              flexWrap: "wrap",
                              gap: "4px",
                            }}
                          >
                            {analyzeData.selectedEntity.relationships.map((rel) => (
                              <button
                                key={`${rel.direction}-${rel.id}`}
                                type="button"
                                onClick={rel.onNavigate}
                                style={{
                                  background: "#eff6ff",
                                  border: "1px solid #bfdbfe",
                                  borderRadius: "999px",
                                  padding: "2px 8px",
                                  fontSize: "10px",
                                  color: "#1d4ed8",
                                  cursor: rel.onNavigate ? "pointer" : "default",
                                }}
                                title={`Navigate to ${rel.label}`}
                              >
                                {rel.relation}: {rel.label}
                              </button>
                            ))}
                          </div>
                        )}
                    </div>
                  )}

                {/* Specialized Visual Element Interactive Editor */}
                {specializedEditor && onApplySpecializedEdit && (
                  <div
                    style={{
                      background: "#ffffff",
                      border: "1px solid #cbd5e1",
                      borderRadius: "12px",
                      padding: "12px",
                      marginBottom: "12px",
                    }}
                  >
                    <SpecializedElementEditor
                      editorData={specializedEditor}
                      onApplyEdit={onApplySpecializedEdit}
                    />
                  </div>
                )}

                {/* Dynamic Contextual Metrics Grid */}
                {analyzeData?.metrics && analyzeData.metrics.length > 0 && (
                  <div className="cognora-contextual-panel__metrics-grid">
                    {analyzeData.metrics.map((m, idx) => (
                      <div
                        key={idx}
                        className="cognora-contextual-panel__metric-card"
                      >
                        <span className="metric-label">{m.label}</span>
                        <span className="metric-value">{m.value}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Key Properties Card */}
                {analyzeData?.properties && analyzeData.properties.length > 0 && (
                  <div className="cognora-contextual-panel__props-card">
                    {analyzeData.properties.map((p, idx) => (
                      <div
                        key={idx}
                        className="cognora-contextual-panel__props-row"
                      >
                        <span className="label">{p.label}:</span>
                        <span className="val">{p.value}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Contextual Result / Outcome Card */}
                {analyzeData?.resultSummary && (
                  <div className="cognora-contextual-panel__result-card">
                    <div className="cognora-contextual-panel__result-card-title">
                      State & Outcome
                    </div>
                    <div className="cognora-contextual-panel__result-summary">
                      {analyzeData.resultSummary}
                    </div>
                  </div>
                )}

                {/* Context Action Button (if provided) */}
                {analyzeData?.contextAction && (
                  <button
                    type="button"
                    className="cognora-contextual-panel__run-btn"
                    onClick={analyzeData.contextAction.onExecute}
                    disabled={analyzeData.contextAction.enabled === false}
                  >
                    <svg
                      style={{ width: "14px", height: "14px" }}
                      fill="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <polygon points="5 3 19 12 5 21 5 3" />
                    </svg>
                    <span>{analyzeData.contextAction.label}</span>
                  </button>
                )}

                {/* Generic Interactive Parameter Controls */}
                {(analyzeData?.hasInteractiveControls ||
                  analyzeData?.isDijkstra) && (
                  <>
                    <div className="cognora-contextual-panel__inputs-row">
                      <div>
                        <label className="cognora-contextual-panel__field-label">
                          {analyzeData?.startParamLabel || "Source Parameter"}
                        </label>
                        <div className="cognora-contextual-panel__select-wrapper">
                          <select
                            value={analyzeData?.selectedStart || "A"}
                            onChange={(e) =>
                              analyzeData?.onStartChange?.(e.target.value)
                            }
                          >
                            {(
                              analyzeData?.startNodes || [
                                "A",
                                "B",
                                "C",
                                "D",
                                "E",
                                "F",
                              ]
                            ).map((n) => (
                              <option key={n} value={n}>
                                {n}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="cognora-contextual-panel__field-label">
                          {analyzeData?.destParamLabel || "Target Parameter"}
                        </label>
                        <div className="cognora-contextual-panel__select-wrapper">
                          <select
                            value={analyzeData?.selectedDest || "P"}
                            onChange={(e) =>
                              analyzeData?.onDestChange?.(e.target.value)
                            }
                          >
                            {(
                              analyzeData?.destNodes || ["P", "K", "L", "M"]
                            ).map((n) => (
                              <option key={n} value={n}>
                                {n}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="cognora-contextual-panel__run-btn"
                      onClick={analyzeData?.onRunAction}
                    >
                      <svg
                        style={{ width: "14px", height: "14px" }}
                        fill="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <polygon points="5 3 19 12 5 21 5 3" />
                      </svg>
                      <span>
                        {analyzeData?.actionLabel ||
                          "Execute State Transformation"}
                      </span>
                    </button>

                    <div
                      className="cognora-contextual-panel__result-card"
                      data-purpose="algorithm-result-card"
                    >
                      <div className="cognora-contextual-panel__result-card-title">
                        {analyzeData?.resultCardTitle || "Execution Result"}
                      </div>
                      {analyzeData?.resultPath && (
                        <div className="cognora-contextual-panel__result-card-row">
                          <span className="label">Shortest path:</span>
                          <span className="val" style={{ color: "#166534" }}>
                            {analyzeData.resultPath}
                          </span>
                        </div>
                      )}
                      {analyzeData?.resultDistance !== undefined && (
                        <div className="cognora-contextual-panel__result-card-row">
                          <span className="label">Total distance:</span>
                          <span className="val">
                            {analyzeData.resultDistance}
                          </span>
                        </div>
                      )}
                      {analyzeData?.resultEdges !== undefined && (
                        <div className="cognora-contextual-panel__result-card-row">
                          <span className="label">Edges:</span>
                          <span className="val">{analyzeData.resultEdges}</span>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* Stepper Progression List */}
                <div style={{ paddingTop: "4px" }}>
                  <div className="cognora-contextual-panel__stepper-header">
                    <span className="title">Steps</span>
                    <span className="count">
                      {currentStepNum} / {steps.length}
                    </span>
                  </div>
                  <div
                    className="cognora-contextual-panel__stepper-list"
                    style={{ marginTop: "10px" }}
                  >
                    {steps.map((step, idx) => {
                      const stateClass = step.isActive
                        ? "active"
                        : step.isCompleted
                        ? "completed"
                        : "pending";
                      return (
                        <div
                          key={step.stepNumber}
                          className={`cognora-contextual-panel__step-item ${stateClass}`}
                          onClick={() => analyzeData?.onSelectStep?.(idx)}
                        >
                          <div className="badge">
                            {step.isCompleted ? (
                              <svg
                                style={{ width: "12px", height: "12px" }}
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  d="M5 13l4 4L19 7"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth="3"
                                />
                              </svg>
                            ) : step.isActive ? (
                              step.stepNumber
                            ) : null}
                          </div>
                          <span
                            style={{
                              fontWeight: 600,
                              color: step.isActive ? "#1d4ed8" : "#94a3b8",
                              width: "14px",
                            }}
                          >
                            {step.stepNumber}
                          </span>
                          <span
                            style={{
                              flex: 1,
                              fontWeight: step.isActive ? 600 : 500,
                            }}
                          >
                            {step.title}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
  );
};
