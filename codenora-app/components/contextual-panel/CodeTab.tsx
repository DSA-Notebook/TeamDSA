import React from "react";

import type {
  CodeArtifact,
  SupportedLanguage,
} from "../../ai/code-generation/code-artifact-service";

export interface CodeTabProps {
  activeLanguage: SupportedLanguage;
  copied: boolean;
  codeViewMode: "full" | "step";
  onChangeCodeViewMode: (mode: "full" | "step") => void;
  onSelectLanguage: (lang: SupportedLanguage) => void;
  onCopyCode: (e: React.MouseEvent) => void;
  activeStep?: CodeArtifact["stepContexts"][number];
  codeArtifact?: CodeArtifact | null;
  highlightLines: number[];
  activeCode: string;
}

export const CodeTab: React.FC<CodeTabProps> = ({
  activeLanguage,
  copied,
  codeViewMode,
  onChangeCodeViewMode: setCodeViewMode,
  onSelectLanguage: handleSelectLanguage,
  onCopyCode: handleCopyCode,
  activeStep,
  codeArtifact,
  highlightLines,
  activeCode,
}) => {
  return (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                }}
              >
                {/* Language Switcher and Copy Action */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <div style={{ display: "flex", gap: "6px" }}>
                    {(["python", "javascript", "java", "cpp"] as const).map(
                      (lang) => {
                        const isSelected = activeLanguage === lang;
                        const label =
                          lang === "cpp"
                            ? "C++"
                            : lang === "javascript"
                            ? "JavaScript"
                            : lang === "python"
                            ? "Python"
                            : "Java";
                        return (
                          <button
                            key={lang}
                            type="button"
                            style={{
                              background: isSelected ? "#0f172a" : "#f1f5f9",
                              color: isSelected ? "#ffffff" : "#475569",
                              border: isSelected
                                ? "1px solid #0f172a"
                                : "1px solid #e2e8f0",
                              borderRadius: "9999px",
                              padding: "4px 10px",
                              fontSize: "11px",
                              fontWeight: 600,
                              cursor: "pointer",
                              transition: "all 0.15s ease",
                            }}
                            onClick={() => handleSelectLanguage(lang)}
                          >
                            {label}
                          </button>
                        );
                      },
                    )}
                  </div>
                  <button
                    type="button"
                    style={{
                      background: "transparent",
                      border: "none",
                      fontSize: "11px",
                      fontWeight: 600,
                      color: copied ? "#16a34a" : "#2563eb",
                      cursor: "pointer",
                      padding: "4px 6px",
                      borderRadius: "6px",
                      transition: "all 0.15s ease",
                    }}
                    onClick={handleCopyCode}
                  >
                    {copied ? "Copied!" : "Copy Code"}
                  </button>
                </div>

                {/* View Mode Toggle (Full Implementation vs Current Step) */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    background: "rgba(15, 23, 42, 0.04)",
                    borderRadius: "10px",
                    padding: "3px",
                    border: "1px solid rgba(226, 232, 240, 0.8)",
                  }}
                >
                  <button
                    type="button"
                    style={{
                      flex: 1,
                      padding: "5px 8px",
                      fontSize: "11px",
                      fontWeight: 600,
                      borderRadius: "8px",
                      border: "none",
                      background:
                        codeViewMode === "full" ? "#ffffff" : "transparent",
                      color: codeViewMode === "full" ? "#0f172a" : "#64748b",
                      boxShadow:
                        codeViewMode === "full"
                          ? "0 1px 3px rgba(0,0,0,0.08)"
                          : "none",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                    onClick={() => setCodeViewMode("full")}
                  >
                    Full Implementation
                  </button>
                  <button
                    type="button"
                    style={{
                      flex: 1,
                      padding: "5px 8px",
                      fontSize: "11px",
                      fontWeight: 600,
                      borderRadius: "8px",
                      border: "none",
                      background:
                        codeViewMode === "step" ? "#ffffff" : "transparent",
                      color: codeViewMode === "step" ? "#0f172a" : "#64748b",
                      boxShadow:
                        codeViewMode === "step"
                          ? "0 1px 3px rgba(0,0,0,0.08)"
                          : "none",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                    onClick={() => setCodeViewMode("step")}
                  >
                    Current Step
                  </button>
                </div>

                {/* Active Step Subtitle / Banner */}
                {activeStep && (
                  <div
                    style={{
                      background: "rgba(37, 99, 235, 0.06)",
                      border: "1px solid rgba(37, 99, 235, 0.18)",
                      borderRadius: "10px",
                      padding: "7px 11px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "#1e40af",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      Step {(codeArtifact?.activeStepIndex ?? 0) + 1}:{" "}
                      {activeStep.title}
                    </div>
                    {codeViewMode === "full" && highlightLines.length > 0 && (
                      <span
                        style={{
                          fontSize: "10px",
                          fontWeight: 500,
                          color: "#3b82f6",
                          background: "rgba(59, 130, 246, 0.12)",
                          padding: "2px 6px",
                          borderRadius: "6px",
                          whiteSpace: "nowrap",
                        }}
                      >
                        Lines {highlightLines[0]}-
                        {highlightLines[highlightLines.length - 1]}
                      </span>
                    )}
                  </div>
                )}

                <pre
                  style={{
                    background: "#0f172a",
                    color: "#f8fafc",
                    padding: "14px",
                    borderRadius: "18px",
                    fontSize: "11px",
                    fontFamily:
                      'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
                    lineHeight: 1.6,
                    overflowX: "auto",
                    maxHeight: "440px",
                    margin: 0,
                  }}
                >
                  <code>
                    {activeCode.split("\n").map((line: string, idx: number) => {
                      const lineNum = idx + 1;
                      const isHighlighted = highlightLines.includes(lineNum);
                      return (
                        <div
                          key={idx}
                          style={{
                            background: isHighlighted
                              ? "rgba(59, 130, 246, 0.28)"
                              : "transparent",
                            borderLeft: isHighlighted
                              ? "3px solid #3b82f6"
                              : "3px solid transparent",
                            padding: "0 6px",
                            borderRadius: "2px",
                            display: "flex",
                            gap: "10px",
                          }}
                        >
                          <span
                            style={{
                              color: isHighlighted ? "#60a5fa" : "#475569",
                              userSelect: "none",
                              width: "22px",
                              textAlign: "right",
                            }}
                          >
                            {lineNum}
                          </span>
                          <span
                            style={{
                              color: isHighlighted ? "#93c5fd" : "#e2e8f0",
                              fontWeight: isHighlighted ? 600 : 400,
                            }}
                          >
                            {line}
                          </span>
                        </div>
                      );
                    })}
                  </code>
                </pre>
              </div>
  );
};
