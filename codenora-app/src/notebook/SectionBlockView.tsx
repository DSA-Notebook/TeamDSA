import React from "react";
import {
  APPROACH_STATUSES,
  APPROACH_STATUS_META,
  SECTION_TINTS,
  SECTION_TINT_META,
  type ApproachStatus,
  type SectionBlock,
} from "./notebookTypes";
import type { useNotebookInteractions } from "./useNotebookInteractions";
export function SectionBlockView({
  block,
  actions,
}: {
  block: SectionBlock;
  actions: ReturnType<typeof useNotebookInteractions>;
}) {
  const {
    onFocusBlock,
    selectedId,
    setSelectedId,
    editingId,
    setEditingId,
    openPopoverId,
    setOpenPopoverId,
    sectionChildCounts,
    updateBlock,
    deleteBlock,
    duplicateBlock,
    handleWheelPassThrough,
    startDrag,
    startResize,
  } = actions;

  const tint = SECTION_TINT_META[block.tint] ?? SECTION_TINT_META.neutral;
  const isSelected = selectedId === block.id;
  const isEditing = editingId === block.id;
  const count = sectionChildCounts.get(block.id) ?? 0;
  const statusMeta =
    block.status && block.status !== "none"
      ? APPROACH_STATUS_META[block.status]
      : null;

  return (
    <div
      key={block.id}
      data-notebook-block={block.id}
      data-testid={`nb-block-section-${block.id}`}
      data-compact={block.width < 490}
      className={`nb-block nb-block--section ${
        isSelected ? "nb-block--selected" : ""
      } ${block.collapsed ? "nb-block--collapsed" : ""}`}
      style={{
        zIndex: openPopoverId === `bundle:${block.id}` ? 30 : undefined,
        left: block.x,
        top: block.y,
        width: block.width,
        height: block.collapsed ? 36 : block.height,
        backgroundColor: block.collapsed ? tint.headerBg : tint.fill,
        borderColor: isSelected
          ? "#2563eb"
          : statusMeta?.dashed
          ? statusMeta.border
          : tint.border,
        borderStyle: statusMeta?.dashed ? "dashed" : "solid",
      }}
      onWheel={handleWheelPassThrough}
    >
      <div
        className="nb-section-header"
        style={{ backgroundColor: tint.headerBg, color: tint.titleColor }}
        onPointerDown={(e) => startDrag(e, block)}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedId(block.id);
        }}
      >
        <div className="nb-section-title-group">
          <span
            className="nb-section-dot"
            style={{ backgroundColor: tint.dot }}
          />
          {isEditing ? (
            <input
              type="text"
              autoFocus
              data-testid={`nb-section-title-input-${block.id}`}
              className="nb-inline-input nb-inline-input--section"
              value={block.title}
              onChange={(e) => updateBlock(block.id, { title: e.target.value })}
              onBlur={() => setEditingId(null)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "Escape") {
                  setEditingId(null);
                }
              }}
            />
          ) : (
            <span
              className="nb-section-title"
              title="Double-click to rename · Drag header to move section"
              onDoubleClick={(e) => {
                e.stopPropagation();
                setEditingId(block.id);
              }}
            >
              {block.title}
            </span>
          )}
          {(block.collapsed || count > 0) && (
            <span className="nb-section-count">
              {count} {count === 1 ? "item" : "items"}
            </span>
          )}
          {statusMeta && (
            <span
              data-testid={`nb-section-status-${block.id}`}
              data-status={block.status}
              className="nb-section-status"
              style={{
                background: statusMeta.bg,
                borderColor: statusMeta.border,
                color: statusMeta.color,
              }}
            >
              {statusMeta.label}
            </span>
          )}
          {block.timeComplexity && (
            <span className="nb-section-complexity">
              T {block.timeComplexity}
            </span>
          )}
          {block.spaceComplexity && (
            <span className="nb-section-complexity">
              S {block.spaceComplexity}
            </span>
          )}
        </div>

        <div
          className={`nb-section-actions ${
            openPopoverId === `bundle:${block.id}` ||
            openPopoverId === block.id ||
            openPopoverId === `approach:${block.id}`
              ? "nb-section-actions--pinned"
              : ""
          }`}
        >
          <button
            type="button"
            className="nb-icon-btn"
            onClick={() =>
              updateBlock(block.id, {
                solutionHidden: !block.solutionHidden,
                collapsed: false,
              })
            }
            aria-label={
              block.solutionHidden ? "Reveal solution" : "Hide solution"
            }
            title={block.solutionHidden ? "Reveal solution" : "Hide solution"}
          >
            {block.solutionHidden ? "Reveal" : "Hide"}
          </button>
          <button
            type="button"
            data-testid={`nb-section-approach-btn-${block.id}`}
            className="nb-icon-btn"
            title="Set approach status & complexity"
            aria-label="Set approach status and complexity"
            onClick={(e) => {
              e.stopPropagation();
              setOpenPopoverId((p) =>
                p === `approach:${block.id}` ? null : `approach:${block.id}`,
              );
            }}
          >
            O(n)
          </button>
          <button
            type="button"
            className="nb-icon-btn"
            title="Change section color"
            aria-label="Change section color"
            onClick={(e) => {
              e.stopPropagation();
              setOpenPopoverId((p) => (p === block.id ? null : block.id));
            }}
          >
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                background: tint.dot,
                display: "inline-block",
              }}
            />
          </button>
          {onFocusBlock && (
            <button
              type="button"
              className="nb-icon-btn"
              title="Focus section"
              aria-label="Focus section"
              onClick={(e) => {
                e.stopPropagation();
                actions.workspace
                  ? actions.workspace.spotlight(block)
                  : onFocusBlock(block);
              }}
            >
              ⌖
            </button>
          )}
          <button
            type="button"
            className="nb-icon-btn"
            data-testid={`nb-section-collapse-${block.id}`}
            title={block.collapsed ? "Expand section" : "Collapse section"}
            aria-label={block.collapsed ? "Expand section" : "Collapse section"}
            onClick={(e) => {
              e.stopPropagation();
              updateBlock(block.id, { collapsed: !block.collapsed });
            }}
          >
            {block.collapsed ? "▸" : "▾"}
          </button>
          {actions.workspace ? (
            <button
              type="button"
              title="Section actions"
              aria-label="Section actions"
              className="nb-icon-btn"
              onClick={() =>
                setOpenPopoverId(
                  openPopoverId === `bundle:${block.id}`
                    ? null
                    : `bundle:${block.id}`,
                )
              }
            >
              •••
            </button>
          ) : (
            <button
              type="button"
              className="nb-icon-btn"
              title="Duplicate section"
              aria-label="Duplicate section"
              onClick={(e) => {
                e.stopPropagation();
                duplicateBlock(block);
              }}
            >
              ⧉
            </button>
          )}
          <button
            type="button"
            className={`nb-icon-btn ${
              block.locked ? "nb-icon-btn--active" : ""
            }`}
            title={block.locked ? "Unlock section" : "Lock section"}
            aria-label={block.locked ? "Unlock section" : "Lock section"}
            onClick={(e) => {
              e.stopPropagation();
              updateBlock(block.id, { locked: !block.locked });
            }}
          >
            {block.locked ? "🔒" : "🔓"}
          </button>
          <button
            type="button"
            className="nb-icon-btn nb-icon-btn--danger"
            title="Delete section"
            aria-label="Delete section"
            onClick={(e) => {
              e.stopPropagation();
              deleteBlock(block.id);
            }}
          >
            ×
          </button>
        </div>
      </div>

      {openPopoverId === `bundle:${block.id}` && (
        <div
          className="nb-bundle"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <label>
            Section type
            <select
              value={
                block.groupRole ??
                (block.status || /approach/i.test(block.title)
                  ? "approach"
                  : "general")
              }
              onChange={(e) =>
                updateBlock(block.id, {
                  groupRole: e.target.value as SectionBlock["groupRole"],
                })
              }
            >
              <option value="general">General</option>
              <option value="approach">Approach</option>
              <option value="problem">Problem</option>
            </select>
          </label>
          <button
            onClick={() => {
              setOpenPopoverId(null);
              duplicateBlock(block);
            }}
          >
            Duplicate bundle
          </button>
          <button
            onClick={() => {
              setOpenPopoverId(null);
              actions.workspace?.bundle(block, "reset");
            }}
          >
            Reset DSA state in section
          </button>
          <button
            onClick={() => {
              setOpenPopoverId(null);
              updateBlock(block.id, {
                solutionHidden: !block.solutionHidden,
                collapsed: false,
              });
            }}
          >
            {block.solutionHidden ? "Reveal solution" : "Hide solution"}
          </button>
          <button
            onClick={() => {
              setOpenPopoverId(null);
              actions.workspace?.bundle(block, "export");
            }}
          >
            Export section as Markdown
          </button>
        </div>
      )}
      {openPopoverId === `approach:${block.id}` && (
        <div
          className="nb-approach-popover"
          data-testid={`nb-approach-popover-${block.id}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              color: "#71717a",
              textTransform: "uppercase",
            }}
          >
            Approach status
          </div>
          <div className="nb-approach-statuses">
            {APPROACH_STATUSES.map((st) => {
              const sm = APPROACH_STATUS_META[st];
              const active = (block.status ?? "none") === st;
              return (
                <button
                  key={st}
                  type="button"
                  data-testid={`nb-approach-status-opt-${st}`}
                  className="nb-approach-status-btn"
                  style={
                    active
                      ? {
                          background: sm.bg || "#f4f4f5",
                          borderColor: sm.border,
                          color: sm.color,
                        }
                      : undefined
                  }
                  onClick={() =>
                    updateBlock(block.id, { status: st as ApproachStatus })
                  }
                >
                  {sm.label}
                </button>
              );
            })}
          </div>
          <div className="nb-approach-complexity-row">
            <input
              type="text"
              data-testid={`nb-approach-time-${block.id}`}
              className="nb-approach-complexity-input"
              placeholder="Time O(n)"
              value={block.timeComplexity ?? ""}
              onChange={(e) =>
                updateBlock(block.id, { timeComplexity: e.target.value })
              }
            />
            <input
              type="text"
              data-testid={`nb-approach-space-${block.id}`}
              className="nb-approach-complexity-input"
              placeholder="Space O(1)"
              value={block.spaceComplexity ?? ""}
              onChange={(e) =>
                updateBlock(block.id, { spaceComplexity: e.target.value })
              }
            />
          </div>
        </div>
      )}

      {openPopoverId === block.id && (
        <div
          className="nb-tint-popover"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {SECTION_TINTS.map((t) => (
            <button
              key={t}
              type="button"
              className={`nb-tint-swatch ${
                block.tint === t ? "nb-tint-swatch--active" : ""
              }`}
              style={{ backgroundColor: SECTION_TINT_META[t].dot }}
              aria-label={`${SECTION_TINT_META[t].label} section tint`}
              onClick={() => {
                updateBlock(block.id, { tint: t });
                setOpenPopoverId(null);
              }}
            />
          ))}
        </div>
      )}

      {block.solutionHidden && !block.collapsed && (
        <button
          type="button"
          className="nb-reveal"
          onClick={() =>
            updateBlock(block.id, { solutionHidden: false, collapsed: false })
          }
        >
          Solution hidden — click to reveal
        </button>
      )}
      {!block.collapsed && !block.locked && (
        <div
          className="nb-resize-br"
          title="Resize section"
          onPointerDown={(e) => startResize(e, block, "both")}
        />
      )}
    </div>
  );
}
