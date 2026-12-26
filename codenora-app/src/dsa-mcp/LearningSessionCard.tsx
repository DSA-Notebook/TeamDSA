import React, { useEffect, useRef, useState } from "react";

import type { DsaNotebookState } from "../../../server/dsa/dsaStateModel";
import type { LearningSessionState } from "../../../server/dsa/learningSessionModel";
import { generateSocraticHint } from "../../../server/dsa/socraticHintEngine";
import { NotebookIcon } from "../notebook/NotebookIcon";
import "./LearningSessionCard.scss";
import { RichTextRenderer } from "../notebook/RichTextRenderer";
import { formatCodeLineLabel } from "../notebook/slashCommands";
import type { LessonLayout } from "../notebook/lessonLayout";
import type { LearningNavigationAction } from "./useDsaMcpBridge";

export interface LearningSessionCardProps {
  layout?: LessonLayout;
  onLayoutChange?: (layout: LessonLayout) => void;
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
  onOffscreenChange?: (offscreen: boolean) => void;
  // Return source for an inline preview when the linked block is too far away.
  onFocusCodeBlock?: (
    codeBlockId?: string | null,
    codeLine?: number | null,
  ) => void | string;
  onOpenExpandedView?: () => void;
  onDismiss?: () => void;
}

function stepTitle(index: number, title: string) {
  const prefix = `Step ${index + 1}: `;
  return title.startsWith(prefix) ? title.slice(prefix.length) : title;
}

export const LearningSessionCard: React.FC<LearningSessionCardProps> = ({
  session,
  replayFlashVersion,
  layout,
  onLayoutChange,
  onOffscreenChange,
  onNavigate,
  onRecordStep,
  onUpdateStep,
  onFocusCodeBlock,
  onOpenExpandedView,
  onDismiss,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const isCollapsed = layout?.minimized ?? collapsed;
  const attached = layout?.placement === "attached" && !isCollapsed;
  const setIsCollapsed = (minimized: boolean) => {
    if (layout && onLayoutChange) onLayoutChange({ ...layout, minimized });
    else setCollapsed(minimized);
  };
  const [draft, setDraft] = useState<LessonLayout>();
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [confirmResetLesson, setConfirmResetLesson] = useState(false);
  const [replayPulse, setReplayPulse] = useState(false);
  const [isEditingStep, setIsEditingStep] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftExplanation, setDraftExplanation] = useState("");

  const [showHint, setShowHint] = useState(false);
  const [preview, setPreview] = useState("");
  useEffect(() => {
    const card = cardRef.current;
    const Observer = card?.ownerDocument.defaultView?.IntersectionObserver;
    if (!card || !attached || !Observer || !onOffscreenChange) return;
    const observer = new Observer(
      ([entry]) => {
        onOffscreenChange(entry.intersectionRatio < 0.5);
      },
      { threshold: 0.5 },
    );
    observer.observe(card);
    return () => {
      observer.disconnect();
      onOffscreenChange(false);
    };
  }, [attached, onOffscreenChange, session?.id]);

  const trackRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const track = trackRef.current;
    const active = track?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!track || !active) return;
    const bounds = track.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    if (item.left < bounds.left || item.right > bounds.right) {
      track.scrollLeft +=
        item.left - bounds.left - (track.clientWidth - item.width) / 2;
    }
  }, [
    session?.id,
    session?.currentStepIndex,
    session?.steps.length,
    isCollapsed,
  ]);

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
    setPreview("");
    setShowHint(false);
    setConfirmResetLesson(false);
  }, [session?.id, session?.currentStepIndex]);

  const handleLessonKey = (e: React.KeyboardEvent<HTMLElement>) => {
    if (
      !session ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.shiftKey ||
      e.defaultPrevented ||
      e.nativeEvent.isComposing
    )
      return;
    const target = e.target as HTMLElement;
    if (target.isContentEditable || target.closest("input,textarea,select"))
      return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "ArrowLeft" && session.currentStepIndex > 0)
      onNavigate("previous");
    if (
      e.key === "ArrowRight" &&
      session.currentStepIndex < session.steps.length - 1
    )
      onNavigate("next");
  };

  const startGesture = (e: React.PointerEvent<HTMLElement>, resize = false) => {
    if (
      e.button !== 0 ||
      (!resize && (e.target as HTMLElement).closest("button,details"))
    )
      return;
    const card = cardRef.current;
    if (!card) return;
    e.stopPropagation();
    const handle = e.currentTarget;
    const scale = attached
      ? card.getBoundingClientRect().width / card.offsetWidth || 1
      : 1;
    const { clientX, clientY } = e;
    let next: LessonLayout | undefined;
    handle.setPointerCapture(e.pointerId);
    handle.onpointermove = (event) => {
      const dx = Math.round((event.clientX - clientX) / scale);
      const dy = Math.round((event.clientY - clientY) / scale);
      if (!next && Math.hypot(dx, dy) < 3) return;
      if (attached && layout) {
        next = resize
          ? {
              ...layout,
              width: Math.max(320, layout.width + dx),
              height: Math.max(250, layout.height + dy),
            }
          : { ...layout, x: layout.x + dx, y: layout.y + dy };
        setDraft(next);
      } else setDragOffset({ x: dragOffset.x + dx, y: dragOffset.y + dy });
    };
    handle.onlostpointercapture = () => {
      handle.onpointermove = null;
      handle.onlostpointercapture = null;
      if (next) onLayoutChange?.({ ...next, automaticFor: undefined });
      setDraft(undefined);
    };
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
  const hint =
    showHint && currentStep
      ? generateSocraticHint(
          currentStep.currentSnapshot,
          undefined,
          session.title,
        )
      : null;
  const stepNumber = currentStep ? activeIndex + 1 : 0;
  const canPrev = activeIndex > 0;
  const canNext = activeIndex >= 0 && activeIndex < totalSteps - 1;

  const restart = !canNext && canPrev;
  const navigation = (
    <>
      <button
        type="button"
        data-testid="lesson-prev-btn"
        aria-label="Previous step"
        title="Previous step (←)"
        disabled={!canPrev}
        onClick={() => onNavigate("previous")}
      >
        <NotebookIcon name="prev" />
        {!isCollapsed && "Back"}
      </button>
      <button
        type="button"
        className="lesson-primary"
        data-testid="lesson-next-btn"
        disabled={!canNext && !canPrev}
        title={restart ? "Restart lesson" : "Next step (→)"}
        onClick={() => (restart ? onNavigate("goto", 0) : onNavigate("next"))}
      >
        {restart ? "Restart" : "Next"}
        <NotebookIcon name={restart ? "replay" : "next"} />
      </button>
    </>
  );
  const dismiss = onDismiss && (
    <button
      type="button"
      data-testid="lesson-dismiss-btn"
      aria-label="Hide timeline"
      title="Hide timeline"
      onClick={onDismiss}
    >
      <NotebookIcon name="close" />
    </button>
  );
  const counter = (
    <span className="lesson-count" data-testid="lesson-step-counter">
      Step {stepNumber} / {totalSteps}
    </span>
  );
  const position = {
    transform: `translate(calc(-50% + ${dragOffset.x}px), ${dragOffset.y}px)`,
  };
  const dragProps = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => startGesture(e),
    onDoubleClick: (e: React.MouseEvent<HTMLDivElement>) => {
      if (!(e.target as HTMLElement).closest("button,details"))
        setDragOffset({ x: 0, y: 0 });
    },
    title: attached
      ? "Drag to move on canvas"
      : "Drag to reposition · Double-click to recenter",
  };
  const title = (
    <span
      className="lesson-title"
      data-testid="lesson-title"
      title={session.title}
    >
      {session.title}
    </span>
  );
  if (isCollapsed)
    return (
      <div
        ref={cardRef}
        tabIndex={0}
        onKeyDown={handleLessonKey}
        data-testid="learning-session-card-collapsed"
        className="lesson-card lesson-mini"
        style={position}
        {...dragProps}
      >
        {title}
        {counter}
        {navigation}
        <button
          type="button"
          data-testid="lesson-expand-btn"
          aria-label="Expand timeline"
          title="Expand lesson"
          onClick={() => setIsCollapsed(false)}
        >
          <NotebookIcon name="up" />
        </button>
        {dismiss}
      </div>
    );

  return (
    <section
      ref={cardRef}
      tabIndex={0}
      onKeyDown={handleLessonKey}
      data-testid="learning-session-card"
      aria-label="Checkpoint timeline"
      aria-live="polite"
      className={
        attached ? "lesson-card lesson-attached nb-block" : "lesson-card"
      }
      data-placement={layout?.placement ?? "floating"}
      data-replay={replayPulse}
      style={
        attached && layout
          ? {
              left: (draft ?? layout).x,
              top: (draft ?? layout).y,
              width: (draft ?? layout).width,
              height: (draft ?? layout).height,
            }
          : position
      }
    >
      <div className="lesson-head" {...dragProps}>
        <span className="lesson-grip" aria-hidden="true" />
        {title}
        <details
          className="lesson-more"
          key={currentStep?.id}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget))
              e.currentTarget.open = false;
          }}
          onToggle={(e) => {
            if (!e.currentTarget.open) setConfirmResetLesson(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.currentTarget.open = false;
              e.currentTarget.querySelector("summary")?.focus();
              e.stopPropagation();
            }
          }}
        >
          <summary aria-label="Lesson options" title="Lesson options">
            <NotebookIcon name="more" size={20} />
          </summary>
          <div
            className="lesson-options"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest("button")) {
                const menu = e.currentTarget.closest("details");
                if (menu) menu.open = false;
              }
            }}
          >
            {layout && onLayoutChange && (
              <button
                type="button"
                data-testid="lesson-placement-btn"
                onClick={() =>
                  onLayoutChange({
                    ...layout,
                    placement: attached ? "floating" : "attached",
                  })
                }
              >
                {attached ? "Float over canvas" : "Attach to canvas"}
              </button>
            )}
            {onOpenExpandedView && (
              <button
                type="button"
                data-testid="lesson-expanded-view-btn"
                onClick={onOpenExpandedView}
              >
                View all steps
              </button>
            )}
            {onRecordStep && (
              <button
                type="button"
                data-testid="lesson-record-step-btn"
                onClick={onRecordStep}
              >
                Record a step
              </button>
            )}
            {currentStep?.modifiedByUser && (
              <button
                type="button"
                data-testid="lesson-reset-step-btn"
                onClick={() => onNavigate("reset_step", activeIndex)}
              >
                Reset step
              </button>
            )}
            <button
              type="button"
              className="lesson-danger"
              data-testid="lesson-reset-all-btn"
              onClick={(e) => {
                if (!confirmResetLesson) {
                  e.stopPropagation();
                  setConfirmResetLesson(true);
                  return;
                }
                setConfirmResetLesson(false);
                onNavigate("reset_lesson");
              }}
            >
              {confirmResetLesson ? "Confirm Reset?" : "Reset timeline"}
            </button>
          </div>
        </details>
        <button
          type="button"
          data-testid="lesson-collapse-btn"
          aria-label="Collapse timeline"
          title="Switch to mini player"
          onClick={() => setIsCollapsed(true)}
        >
          <NotebookIcon name="down" />
        </button>
        {dismiss}
      </div>
      <div className="lesson-body" key={currentStep?.id}>
        {!currentStep ? (
          <p>Record a step to save your current canvas.</p>
        ) : (
          <>
            <div className="lesson-meta">
              {counter}
              <span data-testid="lesson-step-source-badge">
                {currentStep.source === "user" ? "Manual" : "AI"}
              </span>
              {currentStep.modifiedByUser && (
                <span data-testid="lesson-modified-badge">Modified by you</span>
              )}
              {session.isPaused && (
                <span data-testid="lesson-paused-badge">Paused</span>
              )}
              {canNext && (
                <button
                  type="button"
                  data-testid="lesson-hint-btn"
                  aria-expanded={showHint}
                  onClick={() => {
                    setPreview("");
                    setShowHint(!showHint);
                  }}
                >
                  {showHint ? "Hide hint" : "Hint"}
                </button>
              )}
              {(currentStep.codeLine != null ||
                !!currentStep.codeLines?.length) && (
                <button
                  type="button"
                  data-testid="lesson-code-line-badge"
                  title="Show linked code"
                  disabled={!onFocusCodeBlock}
                  aria-expanded={preview ? true : undefined}
                  onClick={() => {
                    setShowHint(false);
                    if (preview) return setPreview("");
                    const source = onFocusCodeBlock?.(
                      currentStep.codeBlockId,
                      currentStep.codeLine,
                    );
                    if (typeof source !== "string") return;
                    const lines = currentStep.codeLines?.length
                      ? currentStep.codeLines
                      : [currentStep.codeLine];
                    setPreview(
                      source
                        .split("\n")
                        .flatMap((line, index) =>
                          lines.includes(index + 1)
                            ? [`${index + 1}  ${line}`]
                            : [],
                        )
                        .join("\n") || source,
                    );
                  }}
                >
                  <NotebookIcon name="code" />
                  Code ·{" "}
                  {formatCodeLineLabel(
                    currentStep.codeLine,
                    currentStep.codeLines,
                  )}
                </button>
              )}
            </div>
            {hint && (
              <div className="lesson-hint" data-testid="lesson-hint">
                {hint.hint} <strong>{hint.guidingQuestion}</strong>
              </div>
            )}
            {preview && <pre className="lesson-preview">{preview}</pre>}
            {isEditingStep ? (
              <div className="lesson-editor">
                <input
                  aria-label="Step title"
                  data-testid="lesson-edit-title-input"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                />
                <textarea
                  aria-label="Step explanation"
                  rows={3}
                  data-testid="lesson-edit-explanation-input"
                  value={draftExplanation}
                  onChange={(e) => setDraftExplanation(e.target.value)}
                />
                <button type="button" onClick={() => setIsEditingStep(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="lesson-primary"
                  data-testid="lesson-save-step-btn"
                  onClick={() => {
                    onUpdateStep?.({
                      stepIndex: activeIndex,
                      title: draftTitle.trim() || undefined,
                      explanation: draftExplanation.trim() || undefined,
                    });
                    setIsEditingStep(false);
                  }}
                >
                  Save
                </button>
              </div>
            ) : (
              <>
                <div className="lesson-heading">
                  <h3 data-testid="lesson-step-title" data-sz-heading-ignore="true">
                    {stepTitle(activeIndex, currentStep.title)}
                  </h3>
                  {onUpdateStep && (
                    <button
                      type="button"
                      data-testid="lesson-edit-step-btn"
                      title="Edit step"
                      aria-label="Edit step"
                      onClick={() => {
                        setDraftTitle(currentStep.title);
                        setDraftExplanation(currentStep.explanation);
                        setIsEditingStep(true);
                      }}
                    >
                      <NotebookIcon name="write" size={14} />
                    </button>
                  )}
                </div>
                <div data-testid="lesson-step-explanation">
                  <RichTextRenderer
                    content={currentStep.explanation}
                    compact
                    dsaState={currentStep.currentSnapshot}
                  />
                </div>
              </>
            )}
            {activeIndex > 0 && !!currentStep.diffs.length && (
              <div className="lesson-changes" data-testid="lesson-step-diffs">
                Changes{" "}
                {currentStep.diffs.map((diff) => (
                  <span
                    key={diff.id}
                    data-action={diff.action}
                    title={diff.detail}
                  >
                    {diff.label}
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      {totalSteps > 0 && (
        <div
          ref={trackRef}
          className="lesson-track"
          role="group"
          aria-label="Checkpoint steps"
        >
          {session.steps.map((s, idx) => {
            const label = `${idx + 1}: ${stepTitle(idx, s.title)}`;
            return (
              <button
                type="button"
                key={s.id}
                data-testid={`lesson-dot-${idx}`}
                aria-label={`Go to step ${label}`}
                title={`Step ${label}`}
                aria-current={idx === activeIndex ? "step" : undefined}
                data-complete={idx < activeIndex}
                onClick={() => onNavigate("goto", idx)}
              />
            );
          })}
        </div>
      )}
      <div className="lesson-actions">
        <button
          type="button"
          title="Restore this step"
          aria-label="Replay step"
          data-testid="lesson-replay-btn"
          disabled={!currentStep}
          onClick={() => onNavigate("replay")}
        >
          <NotebookIcon name="replay" />
          <span>Replay</span>
        </button>
        <button
          type="button"
          title={session.isPaused ? "Resume lesson" : "Pause lesson"}
          aria-label={session.isPaused ? "Resume" : "Pause"}
          data-testid="lesson-pause-btn"
          disabled={!currentStep}
          onClick={() => onNavigate(session.isPaused ? "resume" : "pause")}
        >
          <NotebookIcon name={session.isPaused ? "play" : "pause"} />
          <span>{session.isPaused ? "Resume" : "Pause"}</span>
        </button>
        {navigation}
      </div>
      {attached && layout && (
        <button
          type="button"
          className="lesson-resize"
          title="Drag to resize or use arrow keys"
          aria-label="Resize lesson card"
          onPointerDown={(e) => startGesture(e, true)}
          onKeyDown={(e) => {
            if (
              !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                e.key,
              )
            )
              return;
            e.preventDefault();
            e.stopPropagation();
            onLayoutChange?.({
              ...layout,
              automaticFor: undefined,
              width: Math.max(
                320,
                layout.width +
                  (e.key === "ArrowLeft"
                    ? -16
                    : e.key === "ArrowRight"
                    ? 16
                    : 0),
              ),
              height: Math.max(
                250,
                layout.height +
                  (e.key === "ArrowUp" ? -16 : e.key === "ArrowDown" ? 16 : 0),
              ),
            });
          }}
        />
      )}
    </section>
  );
};
