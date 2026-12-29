import React from "react";
import { RichTextRenderer } from "./RichTextRenderer";
import { parseDsaExampleInput } from "./exampleInputParser";
import {
  PROBLEM_DIFFICULTY_META,
  type ProblemBlock,
  type ProblemDifficulty,
} from "./notebookTypes";
import type { useNotebookInteractions } from "./useNotebookInteractions";
export function ProblemBlockView({
  block,
  actions,
}: {
  block: ProblemBlock;
  actions: ReturnType<typeof useNotebookInteractions>;
}) {
  const {
    dsaState,
    onExecuteDsaAction,
    onNavigatePageLink,
    selectedId,
    editingId,
    setEditingId,
    multiSelectedIds,
    selectBlock,
    existingPageNames,
    updateBlock,
    deleteBlock,
    handleWheelPassThrough,
    startDrag,
    startResize,
    openConverterForRaw,
    renderConverterPopover,
  } = actions;

  const diff =
    PROBLEM_DIFFICULTY_META[block.difficulty] ?? PROBLEM_DIFFICULTY_META.medium;
  const isSelected = selectedId === block.id;
  const isEditing = editingId === block.id;

  const cycleDifficulty = () => {
    const order: ProblemDifficulty[] = ["easy", "medium", "hard"];
    const next = order[(order.indexOf(block.difficulty) + 1) % order.length];
    updateBlock(block.id, { difficulty: next });
  };

  return (
    <div
      key={block.id}
      data-notebook-block={block.id}
      data-testid={`nb-block-problem-${block.id}`}
      className={`nb-block nb-block--problem ${
        isSelected ? "nb-block--selected" : ""
      } ${
        multiSelectedIds.has(block.id) && multiSelectedIds.size > 1
          ? "nb-block--multi-selected"
          : ""
      } ${block.collapsed ? "nb-block--collapsed" : ""}`}
      style={{ left: block.x, top: block.y, width: block.width }}
      onClick={(e) => {
        e.stopPropagation();
        selectBlock(block.id, e.shiftKey);
      }}
      onWheel={handleWheelPassThrough}
    >
      <div
        className="nb-problem-header"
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
          {isEditing ? (
            <input
              type="text"
              className="nb-inline-input"
              style={{ fontWeight: 700, fontSize: 13.5 }}
              value={block.title}
              onChange={(e) => updateBlock(block.id, { title: e.target.value })}
            />
          ) : (
            <span className="nb-problem-title">{block.title}</span>
          )}
          <button
            type="button"
            data-testid={`nb-problem-diff-${block.id}`}
            data-difficulty={block.difficulty}
            className="nb-difficulty-pill"
            style={{
              background: diff.bg,
              borderColor: diff.border,
              color: diff.color,
            }}
            title="Click to cycle difficulty"
            onClick={(e) => {
              e.stopPropagation();
              cycleDifficulty();
            }}
          >
            {diff.label}
          </button>
        </div>
        <div
          className="nb-card-actions"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 2,
            flexShrink: 0,
          }}
        >
          {actions.workspace && (
            <button
              className="nb-icon-btn"
              type="button"
              title="Focus problem"
              aria-label="Focus problem"
              onClick={() => actions.workspace?.spotlight(block)}
            >
              ⌖
            </button>
          )}
          <button
            type="button"
            data-testid={`nb-problem-pin-${block.id}`}
            className={`nb-icon-btn ${
              block.pinned ? "nb-icon-btn--active" : ""
            }`}
            title={block.pinned ? "Unpin problem bar" : "Pin problem to top"}
            onClick={(e) => {
              e.stopPropagation();
              updateBlock(block.id, { pinned: !block.pinned });
            }}
          >
            {block.pinned ? "Pinned" : "Pin"}
          </button>
          <button
            type="button"
            className={`nb-icon-btn ${isEditing ? "nb-icon-btn--active" : ""}`}
            data-testid={`nb-problem-edit-${block.id}`}
            onClick={(e) => {
              e.stopPropagation();
              setEditingId(isEditing ? null : block.id);
            }}
          >
            {isEditing ? "Done" : "Edit"}
          </button>
          <button
            type="button"
            data-testid={`nb-problem-collapse-${block.id}`}
            className="nb-icon-btn"
            title={block.collapsed ? "Expand problem" : "Collapse problem"}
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
            title="Delete problem"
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
        <div className="nb-problem-body">
          {isEditing ? (
            <>
              <select
                className="nb-progress"
                aria-label="Problem progress"
                value={block.status ?? "learning"}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) =>
                  updateBlock(block.id, {
                    status: e.target.value as ProblemBlock["status"],
                  })
                }
              >
                <option value="learning">Learning</option>
                <option value="needs_revision">Needs revision</option>
                <option value="mastered">Mastered</option>
              </select>
              <input
                type="text"
                className="nb-approach-complexity-input"
                style={{ fontFamily: "inherit" }}
                placeholder="Tags (comma-separated, e.g. Arrays, HashMap)"
                value={block.tags.join(", ")}
                onChange={(e) =>
                  updateBlock(block.id, {
                    tags: e.target.value
                      .split(",")
                      .map((t) => t.trim())
                      .filter(Boolean),
                  })
                }
              />
              <textarea
                className="nb-textarea"
                rows={3}
                style={{
                  border: "1px solid var(--studio-border-strong, #e4e4e7)",
                  borderRadius: 6,
                  padding: "6px 8px",
                  fontSize: 12.5,
                }}
                value={block.statement}
                onChange={(e) =>
                  updateBlock(block.id, { statement: e.target.value })
                }
              />
              {block.examples.map((ex, idx) => (
                <div key={ex.id} className="nb-problem-example">
                  <div className="nb-problem-example-label">
                    Example {idx + 1}
                  </div>
                  <input
                    type="text"
                    className="nb-approach-complexity-input"
                    placeholder="Input (e.g. nums = [2,7,11,15], target = 9)"
                    value={ex.input}
                    onChange={(e) =>
                      updateBlock(block.id, {
                        examples: block.examples.map((it) =>
                          it.id === ex.id
                            ? { ...it, input: e.target.value }
                            : it,
                        ),
                      })
                    }
                  />
                  <input
                    type="text"
                    className="nb-approach-complexity-input"
                    placeholder="Output (e.g. [0, 1])"
                    value={ex.output}
                    onChange={(e) =>
                      updateBlock(block.id, {
                        examples: block.examples.map((it) =>
                          it.id === ex.id
                            ? { ...it, output: e.target.value }
                            : it,
                        ),
                      })
                    }
                  />
                </div>
              ))}
              <textarea
                className="nb-textarea"
                rows={2}
                placeholder="Constraints (one per line)"
                style={{
                  border: "1px solid var(--studio-border-strong, #e4e4e7)",
                  borderRadius: 6,
                  padding: "6px 8px",
                  fontSize: 11.5,
                }}
                value={block.constraints.join("\n")}
                onChange={(e) =>
                  updateBlock(block.id, {
                    constraints: e.target.value
                      .split("\n")
                      .filter((l) => l.trim().length > 0),
                  })
                }
              />
            </>
          ) : (
            <>
              <div className="nb-problem-meta-row">
                {block.tags.length > 0 ? (
                  <div className="nb-problem-tags">
                    {block.tags.map((tag) => (
                      <span key={tag} className="nb-problem-tag">
                        {tag}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span />
                )}
                <select
                  className="nb-progress"
                  aria-label="Problem progress"
                  value={block.status ?? "learning"}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    updateBlock(block.id, {
                      status: e.target.value as ProblemBlock["status"],
                    })
                  }
                >
                  <option value="learning">Learning</option>
                  <option value="needs_revision">Needs revision</option>
                  <option value="mastered">Mastered</option>
                </select>
              </div>

              <RichTextRenderer
                content={block.statement}
                compact
                dsaState={dsaState}
                onNavigatePageLink={onNavigatePageLink}
                existingPageNames={existingPageNames}
              />

              {block.examples.map((ex, idx) => (
                <div key={ex.id} className="nb-problem-example">
                  <div className="nb-problem-example-label">
                    Example {idx + 1}
                  </div>
                  <div className="nb-problem-example-row">
                    <span className="nb-problem-example-key">
                      Input
                    </span>
                    <code>{ex.input}</code>
                  </div>
                  <div className="nb-problem-example-row">
                    <span className="nb-problem-example-key">
                      Output
                    </span>
                    <code>{ex.output}</code>
                  </div>
                  {ex.explanation && (
                    <div className="nb-problem-example-explanation">
                      {ex.explanation}
                    </div>
                  )}
                  {onExecuteDsaAction &&
                    parseDsaExampleInput(ex.input).length > 0 && (
                      <button
                        type="button"
                        data-testid={`nb-problem-create-example-${block.id}-${idx}`}
                        className="nb-problem-create-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          openConverterForRaw(block.id, ex.input);
                        }}
                      >
                        Create example on canvas
                      </button>
                    )}
                </div>
              ))}

              {block.constraints.length > 0 && (
                <div>
                  <button
                    type="button"
                    data-testid={`nb-problem-constraints-toggle-${block.id}`}
                    className="nb-constraints-toggle"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateBlock(block.id, {
                        constraintsCollapsed: !block.constraintsCollapsed,
                      });
                    }}
                  >
                    <span>{block.constraintsCollapsed ? "▸" : "▾"}</span>
                    <span>Constraints ({block.constraints.length})</span>
                  </button>
                  {!block.constraintsCollapsed && (
                    <ul className="nb-constraints-list">
                      {block.constraints.map((c, ci) => (
                        <li key={ci}>
                          <RichTextRenderer content={c} compact />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {renderConverterPopover(block.id)}

      {isSelected && (
        <div
          className="nb-resize-r"
          onPointerDown={(e) => startResize(e, block, "width")}
        />
      )}
    </div>
  );
}
