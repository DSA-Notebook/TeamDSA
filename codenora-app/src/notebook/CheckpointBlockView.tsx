import React from "react";
import { RichTextRenderer } from "./RichTextRenderer";
import { CheckpointMiniPreview } from "./CheckpointMiniPreview";
import { formatCodeLineLabel } from "./slashCommands";
import { type CheckpointBlock } from "./notebookTypes";
import type { useNotebookInteractions } from "./useNotebookInteractions";
export function CheckpointBlockView({
  block,
  actions,
}: {
  block: CheckpointBlock;
  actions: ReturnType<typeof useNotebookInteractions>;
}) {
  const {
    dsaState,
    learningSession,
    onNavigatePageLink,
    onNavigateLearning,
    onRecordCheckpoint,
    onUpdateCheckpointStep,
    onFocusBlock,
    blocksRef,
    selectedId,
    setSelectedId,
    editingStepIdx,
    setEditingStepIdx,
    stepDraftTitle,
    setStepDraftTitle,
    stepDraftExplanation,
    setStepDraftExplanation,
    multiSelectedIds,
    selectBlock,
    existingPageNames,
    updateBlock,
    deleteBlock,
    handleWheelPassThrough,
    startDrag,
    startResize,
    renderAiBadge,
  } = actions;

  const isSelected = selectedId === block.id;
  const steps = learningSession?.steps ?? [];
  const activeIdx = learningSession?.currentStepIndex ?? -1;
  const layout = block.layout === "horizontal" ? "horizontal" : "vertical";

  const focusLinkedCode = (
    codeBlockId?: string | null,
    codeLine?: number | null,
  ) => {
    const target =
      (codeBlockId && blocksRef.current.find((b) => b.id === codeBlockId)) ||
      blocksRef.current.find((b) => b.kind === "code");
    if (target) {
      setSelectedId(target.id);
      onFocusBlock?.(target);
    }
    if (codeLine != null) {
      // Keep focus target selected cleanly
    }
  };

  const startEditStep = (idx: number) => {
    const step = steps[idx];
    if (!step) return;
    setEditingStepIdx(idx);
    setStepDraftTitle(step.title);
    setStepDraftExplanation(step.explanation);
  };

  const saveEditStep = () => {
    if (editingStepIdx === null) return;
    onUpdateCheckpointStep?.({
      stepIndex: editingStepIdx,
      title: stepDraftTitle.trim() || undefined,
      explanation: stepDraftExplanation.trim() || undefined,
    });
    setEditingStepIdx(null);
  };

  return (
    <div
      key={block.id}
      data-notebook-block={block.id}
      data-testid={`nb-block-checkpoint-${block.id}`}
      className={`nb-block nb-block--checkpoint ${
        isSelected ? "nb-block--selected" : ""
      } ${
        multiSelectedIds.has(block.id) && multiSelectedIds.size > 1
          ? "nb-block--multi-selected"
          : ""
      } ${block.collapsed ? "nb-block--collapsed" : ""}`}
      style={{
        left: block.x,
        top: block.y,
        width: block.width,
      }}
      onClick={(e) => {
        e.stopPropagation();
        selectBlock(block.id, e.shiftKey);
      }}
      onWheel={handleWheelPassThrough}
    >
      <div
        className="nb-checkpoint-header"
        onPointerDown={(e) => startDrag(e, block)}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            minWidth: 0,
            flex: 1,
          }}
        >
          <span
            className="nb-drag-handle"
            onPointerDown={(e) => startDrag(e, block)}
          >
            ⋮⋮
          </span>
          <span className="nb-checkpoint-dot" aria-hidden="true">
            ◉
          </span>
          <span className="nb-checkpoint-title">
            {block.title ||
              learningSession?.title ||
              "Step-by-Step Checkpoints"}
          </span>
          <span className="nb-checkpoint-count">
            {steps.length} {steps.length === 1 ? "step" : "steps"}
          </span>
          {renderAiBadge(block)}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 3,
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            data-testid={`nb-checkpoint-layout-toggle-${block.id}`}
            className="nb-icon-btn"
            title={`Switch to ${
              layout === "vertical" ? "horizontal" : "vertical"
            } layout`}
            onClick={(e) => {
              e.stopPropagation();
              updateBlock(block.id, {
                layout: layout === "vertical" ? "horizontal" : "vertical",
                width:
                  layout === "vertical"
                    ? Math.max(block.width, 720)
                    : Math.min(block.width, 580),
              });
            }}
          >
            {layout === "vertical" ? "Horizontal" : "Vertical"}
          </button>
          {onRecordCheckpoint && (
            <button
              type="button"
              data-testid={`nb-checkpoint-record-${block.id}`}
              className="nb-icon-btn nb-icon-btn--active"
              title="Capture current canvas state as next step"
              onClick={(e) => {
                e.stopPropagation();
                onRecordCheckpoint({});
              }}
            >
              + Step
            </button>
          )}
          <button
            type="button"
            className="nb-icon-btn"
            title={
              block.collapsed ? "Expand checkpoints" : "Collapse checkpoints"
            }
            onClick={(e) => {
              e.stopPropagation();
              updateBlock(block.id, { collapsed: !block.collapsed });
            }}
          >
            {block.collapsed ? "▸" : "▾"}
          </button>
          <button
            type="button"
            className="nb-icon-btn nb-icon-btn--danger"
            title="Delete checkpoint block"
            onClick={(e) => {
              e.stopPropagation();
              deleteBlock(block.id);
            }}
          >
            ×
          </button>
        </div>
      </div>

      {!block.collapsed && (
        <div
          className="nb-checkpoint-body"
          style={
            block.height
              ? { maxHeight: block.height - 48, overflowY: "auto" }
              : undefined
          }
        >
          {steps.length === 0 ? (
            <div className="nb-checkpoint-empty">
              <div style={{ fontWeight: 600, color: "var(--studio-text, #18181b)" }}>
                No checkpoints captured yet
              </div>
              <div style={{ fontSize: 11.5, color: "var(--studio-text-secondary, #71717a)" }}>
                Save key moments with explanations, code lines, and live
                interactive snapshots.
              </div>
              {onRecordCheckpoint && (
                <button
                  type="button"
                  className="nb-problem-create-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRecordCheckpoint({ title: "Step 1: Initial state" });
                  }}
                >
                  Capture Step 1
                </button>
              )}
            </div>
          ) : (
            <div
              className={`nb-checkpoint-list nb-checkpoint-list--${layout}`}
              data-testid={`nb-checkpoint-list-${layout}`}
            >
              {steps.map((step, idx) => {
                const isActive = idx === activeIdx;
                const isEditingThis = editingStepIdx === idx;
                return (
                  <div
                    key={step.id}
                    data-testid={`nb-checkpoint-card-${idx}`}
                    className={`nb-checkpoint-card ${
                      isActive ? "nb-checkpoint-card--active" : ""
                    }`}
                  >
                    <div className="nb-checkpoint-card-head">
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 5,
                          minWidth: 0,
                          flex: 1,
                        }}
                      >
                        <span className="nb-checkpoint-step-num">
                          Step {idx + 1}
                        </span>
                        <span className="nb-checkpoint-step-title">
                          {step.title}
                        </span>
                        <span
                          className={`nb-checkpoint-source ${
                            step.source === "user"
                              ? "nb-checkpoint-source--user"
                              : "nb-checkpoint-source--ai"
                          }`}
                        >
                          {step.source === "user" ? "Manual" : "AI"}
                        </span>
                        {(step.codeLine != null ||
                          (step.codeLines?.length ?? 0) > 0) && (
                          <button
                            type="button"
                            className="nb-checkpoint-code-chip"
                            title="Jump to linked code line(s)"
                            onClick={(e) => {
                              e.stopPropagation();
                              focusLinkedCode(step.codeBlockId, step.codeLine);
                            }}
                          >
                            {formatCodeLineLabel(step.codeLine, step.codeLines)}
                          </button>
                        )}
                      </div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 3,
                          flexShrink: 0,
                        }}
                      >
                        {onUpdateCheckpointStep && !isEditingThis && (
                          <button
                            type="button"
                            className="nb-icon-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditStep(idx);
                            }}
                          >
                            Edit
                          </button>
                        )}
                        {onNavigateLearning && (
                          <button
                            type="button"
                            data-testid={`nb-checkpoint-load-${idx}`}
                            className={`nb-icon-btn ${
                              isActive ? "nb-icon-btn--active" : ""
                            }`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onNavigateLearning("goto", idx);
                            }}
                          >
                            {isActive ? "Active" : "Load"}
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditingThis ? (
                      <div
                        className="nb-checkpoint-edit-form"
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          className="nb-inline-input"
                          style={{ fontSize: 12, fontWeight: 600 }}
                          value={stepDraftTitle}
                          onChange={(e) => setStepDraftTitle(e.target.value)}
                        />
                        <textarea
                          className="nb-textarea"
                          style={{ fontSize: 12, minHeight: 54 }}
                          value={stepDraftExplanation}
                          onChange={(e) =>
                            setStepDraftExplanation(e.target.value)
                          }
                        />
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "flex-end",
                            gap: 4,
                          }}
                        >
                          <button
                            type="button"
                            className="nb-icon-btn"
                            onClick={() => setEditingStepIdx(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="nb-icon-btn nb-icon-btn--active"
                            onClick={saveEditStep}
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="nb-checkpoint-explanation">
                        <RichTextRenderer
                          content={step.explanation}
                          compact
                          dsaState={step.currentSnapshot}
                          onNavigatePageLink={onNavigatePageLink}
                          existingPageNames={existingPageNames}
                        />
                      </div>
                    )}

                    <CheckpointMiniPreview state={step.currentSnapshot} />

                    {block.showDiffs !== false && step.diffs.length > 0 && (
                      <div className="nb-checkpoint-diffs">
                        {step.diffs.slice(0, 4).map((d) => (
                          <span
                            key={d.id}
                            className="nb-checkpoint-diff-pill"
                            title={d.detail}
                          >
                            {d.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {!block.collapsed && (
        <div
          className="nb-resize-r"
          title="Adjust width"
          onPointerDown={(e) => startResize(e, block, "width")}
        />
      )}
    </div>
  );
}
