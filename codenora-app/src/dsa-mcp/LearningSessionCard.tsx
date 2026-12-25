import React, { useEffect, useRef, useState } from "react";

import type { DsaNotebookState } from "../../../server/dsa/dsaStateModel";
import type {
  LearningSessionState,
  LearningStepDiffItem,
} from "../../../server/dsa/learningSessionModel";
import { RichTextRenderer } from "../notebook/RichTextRenderer";
import { formatCodeLineLabel } from "../notebook/slashCommands";
import { resolveDomOwnership } from "../platform/utils/domOwnership";
import type { LearningNavigationAction } from "./useDsaMcpBridge";

export interface LearningSessionCardProps {
  session: LearningSessionState | null;
  replayFlashVersion: number;
  dsaState?: DsaNotebookState | null;
  ownerWindow?: Window | null;
  onNavigate: (action: LearningNavigationAction, stepIndex?: number) => void;
  onRecordStep?: () => void;
  onUpdateStep?: (input: {
    stepIndex: number;
    title?: string;
    explanation?: string;
  }) => void;
  onFocusCodeBlock?: (codeBlockId?: string | null, codeLine?: number | null) => void;
  onOpenExpandedView?: () => void;
  onDismiss?: () => void;
}

function stepTitle(index: number, title: string) {
  const prefix = `Step ${index + 1}: `;
  return title.startsWith(prefix) ? title.slice(prefix.length) : title;
}

function getDiffStyle(action: LearningStepDiffItem["action"]): {
  bg: string;
  border: string;
  color: string;
} {
  if (action === "removed") {
    return { bg: "#fef2f2", border: "#fecaca", color: "#b91c1c" };
  }
  return { bg: "#f4f4f5", border: "#e4e4e7", color: "#3f3f46" };
}

export const LearningSessionCard: React.FC<LearningSessionCardProps> = ({
  session,
  replayFlashVersion,
  ownerWindow,
  onNavigate,
  onRecordStep,
  onUpdateStep,
  onFocusCodeBlock,
  onOpenExpandedView,
  onDismiss,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [confirmResetLesson, setConfirmResetLesson] = useState(false);
  const [replayPulse, setReplayPulse] = useState(false);
  const [isEditingStep, setIsEditingStep] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftExplanation, setDraftExplanation] = useState("");

  const dragOriginRef = useRef<{
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
  } | null>(null);

  // Brief visual highlight on Replay
  useEffect(() => {
    if (replayFlashVersion <= 0) return;
    setReplayPulse(true);
    const timer = setTimeout(() => setReplayPulse(false), 650);
    return () => clearTimeout(timer);
  }, [replayFlashVersion]);

  // Auto-cancel 2-click Reset Lesson confirmation
  useEffect(() => {
    if (!confirmResetLesson) return;
    const timer = setTimeout(() => setConfirmResetLesson(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmResetLesson]);

  // Exit inline step editor when navigating to another step
  useEffect(() => {
    setIsEditingStep(false);
  }, [session?.id, session?.currentStepIndex]);

  const handleLessonKey = (e: React.KeyboardEvent<HTMLElement>) => {
    if (!session || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
        e.defaultPrevented || e.nativeEvent.isComposing) return;
    const target = e.target as HTMLElement;
    if (target.isContentEditable || target.closest("input,textarea,select")) return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "ArrowLeft" && session.currentStepIndex > 0) onNavigate("previous");
    if (e.key === "ArrowRight" && session.currentStepIndex < session.steps.length - 1) onNavigate("next");
  };

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("button")) return;
    const { win } = resolveDomOwnership(
      cardRef.current,
      undefined,
      ownerWindow ?? undefined,
    );
    if (!win) return;

    dragOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseX: dragOffset.x,
      baseY: dragOffset.y,
    };

    const handlePointerMove = (moveEvt: PointerEvent) => {
      if (!dragOriginRef.current) return;
      setDragOffset({
        x: dragOriginRef.current.baseX + (moveEvt.clientX - dragOriginRef.current.startX),
        y: dragOriginRef.current.baseY + (moveEvt.clientY - dragOriginRef.current.startY),
      });
    };

    const handlePointerUp = () => {
      dragOriginRef.current = null;
      win.removeEventListener("pointermove", handlePointerMove);
      win.removeEventListener("pointerup", handlePointerUp);
    };

    win.addEventListener("pointermove", handlePointerMove);
    win.addEventListener("pointerup", handlePointerUp);
  };

  if (!session) {
    return null;
  }

  const totalSteps = session.steps.length;
  const activeIndex = session.currentStepIndex;
  const currentStep =
    activeIndex >= 0 && activeIndex < totalSteps
      ? session.steps[activeIndex]
      : null;
  const stepNumber = currentStep ? activeIndex + 1 : 0;
  const progressPct =
    totalSteps > 0 && stepNumber > 0
      ? Math.round((stepNumber / totalSteps) * 100)
      : 0;
  const canPrev = activeIndex > 0;
  const canNext = activeIndex >= 0 && activeIndex < totalSteps - 1;

  if (isCollapsed) {
    return (
      <div
        ref={cardRef} tabIndex={0} onKeyDown={handleLessonKey}
        data-testid="learning-session-card-collapsed"
        className="pointer-events-auto"
        style={{
          position: "absolute",
          bottom: "18px",
          left: "50%",
          transform: `translate(calc(-50% + ${dragOffset.x}px), ${dragOffset.y}px)`,
          zIndex: 25,
          display: "flex",
          alignItems: "center",
          gap: "8px",
          padding: "8px 12px",
          borderRadius: "999px",
          border: "1px solid #e4e4e7",
          background: "#ffffff",
          boxShadow: "0 1px 2px rgba(9, 9, 11, 0.04), 0 8px 24px rgba(9, 9, 11, 0.08)",
          maxWidth: "calc(100vw - 32px)",
        }}
      >
        <span
          style={{
            fontSize: "12px",
            fontWeight: 600,
            color: "#18181b",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            maxWidth: "240px",
          }}
        >
          {session.title}
        </span>
        <span
          style={{
            fontSize: "11px",
            fontWeight: 500,
            color: "#52525b",
            background: "#f4f4f5",
            padding: "2px 8px",
            borderRadius: "999px",
          }}
        >
          Step {stepNumber}/{totalSteps}
        </span>
        <button
          type="button"
          data-testid="lesson-prev-btn"
          disabled={!canPrev}
          onClick={() => onNavigate("previous")}
          style={{
            border: "1px solid #e4e4e7",
            background: "#ffffff",
            color: "#18181b",
            borderRadius: "999px",
            padding: "3px 8px",
            fontSize: "11px",
            cursor: canPrev ? "pointer" : "not-allowed",
            opacity: canPrev ? 1 : 0.45,
          }}
        >
          Prev
        </button>
        <button
          type="button"
          data-testid="lesson-next-btn"
          disabled={!canNext}
          onClick={() => onNavigate("next")}
          style={{
            border: "1px solid #2563eb",
            background: "#2563eb",
            color: "#ffffff",
            borderRadius: "999px",
            padding: "3px 8px",
            fontSize: "11px",
            cursor: canNext ? "pointer" : "not-allowed",
            opacity: canNext ? 1 : 0.45,
          }}
        >
          Next
        </button>
        <button
          type="button"
          data-testid="lesson-expand-btn"
          aria-label="Expand timeline"
          onClick={() => setIsCollapsed(false)}
          style={{
            border: "1px solid #e2e8f0",
            background: "#f8fafc",
            borderRadius: "999px",
            padding: "3px 8px",
            fontSize: "11px",
            cursor: "pointer",
          }}
        >
          ▲
        </button>
        {onDismiss && (
          <button
            type="button"
            data-testid="lesson-dismiss-btn"
            aria-label="Hide timeline"
            title="Hide timeline"
            onClick={onDismiss}
            style={{
              border: "none",
              background: "transparent",
              color: "#71717a",
              borderRadius: "999px",
              width: "22px",
              height: "22px",
              fontSize: "13px",
              cursor: "pointer",
            }}
          >
            ×
          </button>
        )}
      </div>
    );
  }

  return (
    <section
      ref={cardRef} tabIndex={0} onKeyDown={handleLessonKey}
      data-testid="learning-session-card"
      aria-label="Checkpoint timeline"
      className="pointer-events-auto"
      style={{
        position: "absolute",
        bottom: "18px",
        left: "50%",
        transform: `translate(calc(-50% + ${dragOffset.x}px), ${dragOffset.y}px)`,
        width: "min(560px, calc(100vw - 32px))",
        zIndex: 25,
        borderRadius: "12px",
        border: replayPulse ? "1.5px solid #2563eb" : "1px solid #e4e4e7",
        background: "#ffffff",
        boxShadow: replayPulse
          ? "0 8px 24px rgba(37, 99, 235, 0.16)"
          : "0 1px 2px rgba(9, 9, 11, 0.04), 0 10px 28px rgba(9, 9, 11, 0.08)",
        overflow: "hidden",
        transition: "border-color 0.2s ease, box-shadow 0.2s ease",
      }}
    >
      {/* Movable Header */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onDoubleClick={() => setDragOffset({ x: 0, y: 0 })}
        title="Drag to reposition · Double-click to recenter"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          padding: "8px 14px",
          background: "#fafafa",
          borderBottom: "1px solid #f4f4f5",
          cursor: "grab",
          userSelect: "none",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
          <span style={{ color: "#a1a1aa", fontSize: "12px" }}>⋮⋮</span>
          <span
            data-testid="lesson-title"
            style={{
              fontSize: "12.5px",
              fontWeight: 600,
              color: "#18181b",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {session.title}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
          {currentStep && (currentStep.codeLine != null || (currentStep.codeLines?.length ?? 0) > 0) && (
            <button
              type="button"
              data-testid="lesson-code-line-badge"
              title="Focus linked code block on canvas"
              onClick={() => onFocusCodeBlock?.(currentStep.codeBlockId, currentStep.codeLine)}
              style={{
                fontSize: "10.5px",
                fontWeight: 600,
                padding: "2px 6px",
                borderRadius: "999px",
                background: "#eff6ff",
                border: "1px solid #bfdbfe",
                color: "#2563eb",
                fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                cursor: onFocusCodeBlock ? "pointer" : "default",
              }}
            >
              {formatCodeLineLabel(currentStep.codeLine, currentStep.codeLines)}
            </button>
          )}
          {onOpenExpandedView && (
            <button
              type="button"
              data-testid="lesson-expanded-view-btn"
              title="Open expanded step-by-step view on canvas"
              onClick={onOpenExpandedView}
              style={{
                border: "1px solid #e4e4e7",
                background: "#ffffff",
                color: "#3f3f46",
                borderRadius: "6px",
                padding: "2px 7px",
                fontSize: "10.5px",
                fontWeight: 600,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              ⊞ Steps
            </button>
          )}
          {currentStep && session.steps.some((s) => s.source === "user") && (
            <span
              data-testid="lesson-step-source-badge"
              style={{
                fontSize: "10px",
                fontWeight: 600,
                padding: "2px 6px",
                borderRadius: "999px",
                background: currentStep.source === "user" ? "#f4f4f5" : "#eff6ff",
                border:
                  currentStep.source === "user"
                    ? "1px solid #e4e4e7"
                    : "1px solid #bfdbfe",
                color: currentStep.source === "user" ? "#52525b" : "#2563eb",
              }}
            >
              {currentStep.source === "user" ? "Manual" : "AI"}
            </span>
          )}
          {currentStep?.modifiedByUser && (
            <span
              data-testid="lesson-modified-badge"
              style={{
                fontSize: "10.5px",
                fontWeight: 600,
                padding: "2px 7px",
                borderRadius: "999px",
                background: "#fffbeb",
                border: "1px solid #fde68a",
                color: "#b45309",
              }}
            >
              Modified by you
            </span>
          )}
          {session.isPaused && (
            <span
              data-testid="lesson-paused-badge"
              style={{
                fontSize: "10.5px",
                fontWeight: 500,
                padding: "2px 7px",
                borderRadius: "999px",
                background: "#f4f4f5",
                border: "1px solid #e4e4e7",
                color: "#52525b",
              }}
            >
              Paused
            </span>
          )}
          <span
            data-testid="lesson-step-counter"
            style={{
              fontSize: "11px",
              fontWeight: 600,
              padding: "2px 8px",
              borderRadius: "999px",
              background: "#eff6ff",
              color: "#2563eb",
            }}
          >
            Step {stepNumber} / {totalSteps}
          </span>
          <button
            type="button"
            data-testid="lesson-collapse-btn"
            aria-label="Collapse timeline"
            title="Collapse timeline"
            onClick={() => setIsCollapsed(true)}
            style={{
              border: "1px solid transparent",
              background: "transparent",
              color: "#71717a",
              borderRadius: "6px",
              width: "24px",
              height: "24px",
              fontSize: "11px",
              cursor: "pointer",
            }}
          >
            ▼
          </button>
          {onDismiss && (
            <button
              type="button"
              data-testid="lesson-dismiss-btn"
              aria-label="Hide timeline"
              title="Hide timeline"
              onClick={onDismiss}
              style={{
                border: "1px solid transparent",
                background: "transparent",
                color: "#71717a",
                borderRadius: "6px",
                width: "24px",
                height: "24px",
                fontSize: "14px",
                cursor: "pointer",
              }}
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div style={{ height: "2px", width: "100%", background: "#f4f4f5" }}>
        <div
          style={{
            height: "100%",
            width: `${progressPct}%`,
            background: "#2563eb",
            transition: "width 0.25s ease",
          }}
        />
      </div>

      {/* Step Content */}
      <div style={{ padding: "11px 14px" }}>
        {!currentStep ? (
          <div style={{ fontSize: "12.5px", color: "#475569" }}>
            Record a step to save your current canvas.
          </div>
        ) : (
          <>
            {isEditingStep ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <input
                  type="text"
                  data-testid="lesson-edit-title-input"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  style={{
                    fontSize: "12.5px",
                    fontWeight: 700,
                    color: "#1e293b",
                    border: "1px solid #93c5fd",
                    borderRadius: "6px",
                    padding: "4px 8px",
                    outline: "none",
                  }}
                />
                <textarea
                  data-testid="lesson-edit-explanation-input"
                  value={draftExplanation}
                  onChange={(e) => setDraftExplanation(e.target.value)}
                  rows={2}
                  style={{
                    fontSize: "12.5px",
                    lineHeight: 1.45,
                    color: "#334155",
                    border: "1px solid #93c5fd",
                    borderRadius: "6px",
                    padding: "5px 8px",
                    resize: "vertical",
                    outline: "none",
                    fontFamily: "inherit",
                  }}
                />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px" }}>
                  <button
                    type="button"
                    onClick={() => setIsEditingStep(false)}
                    style={{
                      border: "1px solid #e4e4e7",
                      background: "#ffffff",
                      color: "#52525b",
                      borderRadius: "6px",
                      padding: "3px 9px",
                      fontSize: "11px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="lesson-save-step-btn"
                    onClick={() => {
                      onUpdateStep?.({
                        stepIndex: activeIndex,
                        title: draftTitle.trim() || undefined,
                        explanation: draftExplanation.trim() || undefined,
                      });
                      setIsEditingStep(false);
                    }}
                    style={{
                      border: "1px solid #2563eb",
                      background: "#2563eb",
                      color: "#ffffff",
                      borderRadius: "6px",
                      padding: "3px 9px",
                      fontSize: "11px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                    marginBottom: "4px",
                  }}
                >
                  <div
                    data-testid="lesson-step-title"
                    style={{
                      fontSize: "12.5px",
                      fontWeight: 700,
                      color: "#1e293b",
                    }}
                  >
                    {currentStep.title}
                  </div>
                  {onUpdateStep && (
                    <button
                      type="button"
                      data-testid="lesson-edit-step-btn"
                      onClick={() => {
                        setDraftTitle(currentStep.title);
                        setDraftExplanation(currentStep.explanation);
                        setIsEditingStep(true);
                      }}
                      style={{
                        border: "1px solid transparent",
                        background: "transparent",
                        color: "#71717a",
                        borderRadius: "5px",
                        padding: "1px 6px",
                        fontSize: "11px",
                        fontWeight: 600,
                        cursor: "pointer",
                        flexShrink: 0,
                      }}
                    >
                      Edit
                    </button>
                  )}
                </div>
                <div
                  data-testid="lesson-step-explanation"
                  style={{
                    margin: 0,
                    fontSize: "12.5px",
                    lineHeight: 1.48,
                    color: "#334155",
                  }}
                >
                  <RichTextRenderer
                    content={currentStep.explanation}
                    compact
                    dsaState={currentStep.currentSnapshot}
                  />
                </div>
              </>
            )}

            {/* Semantic Diffs: What changed */}
            {currentStep.diffs.length > 0 && (
              <div
                data-testid="lesson-step-diffs"
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: "5px",
                  marginTop: "9px",
                }}
              >
                <span
                  style={{
                    fontSize: "10.5px",
                    fontWeight: 700,
                    color: "#64748b",
                    marginRight: "2px",
                  }}
                >
                  Changed:
                </span>
                {currentStep.diffs.map((diff) => {
                  const style = getDiffStyle(diff.action);
                  return (
                    <span
                      key={diff.id}
                      title={diff.detail}
                      style={{
                        fontSize: "10.5px",
                        fontWeight: 600,
                        padding: "2px 7px",
                        borderRadius: "999px",
                        background: style.bg,
                        border: `1px solid ${style.border}`,
                        color: style.color,
                      }}
                    >
                      {diff.label}
                    </span>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Navigation & Reset Controls */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            marginTop: "11px",
            paddingTop: "9px",
            borderTop: "1px solid #f1f5f9",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <button
              type="button"
              data-testid="lesson-prev-btn"
              disabled={!canPrev}
              onClick={() => onNavigate("previous")}
              style={{
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                color: "#0f172a",
                borderRadius: "8px",
                padding: "5px 10px",
                fontSize: "11.5px",
                fontWeight: 600,
                cursor: canPrev ? "pointer" : "not-allowed",
                opacity: canPrev ? 1 : 0.45,
              }}
            >
              ← Previous
            </button>

            <button
              type="button"
              data-testid="lesson-replay-btn"
              disabled={!currentStep}
              onClick={() => onNavigate("replay")}
              style={{
                border: "1px solid #cbd5e1",
                background: "#f8fafc",
                color: "#334155",
                borderRadius: "8px",
                padding: "5px 9px",
                fontSize: "11.5px",
                fontWeight: 600,
                cursor: currentStep ? "pointer" : "not-allowed",
                opacity: currentStep ? 1 : 0.45,
              }}
            >
              ↻ Replay
            </button>

            <button
              type="button"
              data-testid="lesson-pause-btn"
              disabled={!currentStep}
              onClick={() =>
                onNavigate(session.isPaused ? "resume" : "pause")
              }
              style={{
                border: "1px solid #cbd5e1",
                background: session.isPaused ? "#fef3c7" : "#f8fafc",
                color: session.isPaused ? "#92400e" : "#334155",
                borderRadius: "8px",
                padding: "5px 9px",
                fontSize: "11.5px",
                fontWeight: 600,
                cursor: currentStep ? "pointer" : "not-allowed",
                opacity: currentStep ? 1 : 0.45,
              }}
            >
              {session.isPaused ? "Resume" : "Pause"}
            </button>

            <button
              type="button"
              data-testid="lesson-next-btn"
              disabled={!canNext}
              onClick={() => onNavigate("next")}
              style={{
                border: "1px solid #2563eb",
                background: "#2563eb",
                color: "#ffffff",
                borderRadius: "8px",
                padding: "5px 11px",
                fontSize: "11.5px",
                fontWeight: 600,
                cursor: canNext ? "pointer" : "not-allowed",
                opacity: canNext ? 1 : 0.45,
              }}
            >
              Next →
            </button>

            {onRecordStep && (
              <button
                type="button"
                data-testid="lesson-record-step-btn"
                title="Capture the current canvas state as the next checkpoint on this timeline"
                onClick={onRecordStep}
                style={{
                  border: "1px solid #e4e4e7",
                  background: "#fafafa",
                  color: "#18181b",
                  borderRadius: "8px",
                  padding: "5px 9px",
                  fontSize: "11.5px",
                  fontWeight: 600,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                + Step
              </button>
            )}
          </div>

          {/* Step dots & Reset actions */}
          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
            {totalSteps > 1 && totalSteps <= 12 && (
              <div
                style={{ display: "flex", flexWrap: "wrap", alignItems: "center" }}
                aria-label="Checkpoint steps"
              >
                {session.steps.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    data-testid={`lesson-dot-${idx}`}
                    aria-label={`Go to step ${idx + 1}: ${stepTitle(idx, s.title)}`}
                    title={`Step ${idx + 1}: ${stepTitle(idx, s.title)}`}
                    onClick={() => onNavigate("goto", idx)}
                    style={{
                      width: "24px",
                      height: "24px",
                      backgroundClip: "content-box",
                      borderRadius: "999px",
                      border: "none",
                      padding: idx === activeIndex ? "8px 4px" : "8px",
                      boxSizing: "border-box",
                      cursor: "pointer",
                      backgroundColor:
                        idx === activeIndex
                          ? "#4f46e5"
                          : s.modifiedByUser
                            ? "#f59e0b"
                            : "#cbd5e1",
                      transition: "all 0.2s ease",
                    }}
                  />
                ))}
              </div>
            )}

            {currentStep?.modifiedByUser && (
              <button
                type="button"
                data-testid="lesson-reset-step-btn"
                onClick={() => onNavigate("reset_step", activeIndex)}
                style={{
                  border: "1px solid #fde68a",
                  background: "#fffbeb",
                  color: "#92400e",
                  borderRadius: "7px",
                  padding: "4px 8px",
                  fontSize: "11px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Reset Step
              </button>
            )}

            <button
              type="button"
              data-testid="lesson-reset-all-btn"
              onClick={() => {
                if (!confirmResetLesson) {
                  setConfirmResetLesson(true);
                  return;
                }
                setConfirmResetLesson(false);
                onNavigate("reset_lesson");
              }}
              style={{
                border: confirmResetLesson
                  ? "1px solid #ef4444"
                  : "1px solid #e2e8f0",
                background: confirmResetLesson ? "#fef2f2" : "#ffffff",
                color: confirmResetLesson ? "#b91c1c" : "#64748b",
                borderRadius: "7px",
                padding: "4px 8px",
                fontSize: "11px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {confirmResetLesson ? "Confirm Reset?" : "Reset timeline"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
