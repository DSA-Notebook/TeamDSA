import React from "react";
import { RichTextRenderer } from "./RichTextRenderer";
import { detectConvertibleSnippet } from "./exampleInputParser";
import {
  STICKY_CATEGORIES,
  STICKY_CATEGORY_META,
  type StickyNoteBlock,
} from "./notebookTypes";
import type { useNotebookInteractions } from "./useNotebookInteractions";
export function StickyBlockView({
  block,
  actions,
}: {
  block: StickyNoteBlock;
  actions: ReturnType<typeof useNotebookInteractions>;
}) {
  const {
    dsaState,
    onExecuteDsaAction,
    onNavigatePageLink,
    selectedId,
    setSelectedId,
    editingId,
    setEditingId,
    openPopoverId,
    setOpenPopoverId,
    setPageLinkQuery,
    setValRefQuery,
    setSlashQuery,
    setTextSelection,
    setSelectionConvertOpen,
    multiSelectedIds,
    selectBlock,
    activeTextareaRef,
    existingPageNames,
    updateBlock,
    deleteBlock,
    duplicateBlock,
    handleWheelPassThrough,
    startDrag,
    startResize,
    openConverterForRaw,
    handleTextareaChangeForPageLinks,
    renderSlashMenu,
    handleNoteKeyDown,
    syncTextareaSelection,
    renderFormatToolbar,
    renderValRefAutocomplete,
    renderAiBadge,
    freezeTokenInBlock,
    renderPageLinkAutocomplete,
    renderConverterPopover,
    renderAttachPopover,
    renderAttachChip,
  } = actions;

  const meta =
    STICKY_CATEGORY_META[block.category] ?? STICKY_CATEGORY_META.general;
  const isSelected = selectedId === block.id;
  const isEditing = editingId === block.id;

  return (
    <div
      key={block.id}
      data-notebook-block={block.id}
      data-category={block.category}
      data-testid={`nb-block-sticky-${block.id}`}
      className={`nb-block nb-block--sticky ${
        isSelected ? "nb-block--selected" : ""
      } ${
        multiSelectedIds.has(block.id) && multiSelectedIds.size > 1
          ? "nb-block--multi-selected"
          : ""
      }`}
      style={{
        left: block.x,
        top: block.y,
        width: block.width,
        minHeight: block.height ?? 160,
        backgroundColor: meta.bg,
        borderColor: meta.border,
      }}
      onClick={(e) => {
        e.stopPropagation();
        selectBlock(block.id, e.shiftKey);
      }}
      onWheel={handleWheelPassThrough}
    >
      {isEditing && renderFormatToolbar(block)}
      <div
        className="nb-sticky-header"
        style={{ backgroundColor: meta.headerBg }}
        onPointerDown={(e) => startDrag(e, block)}
      >
        <div
          style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}
        >
          <button
            type="button"
            className="nb-sticky-cat-btn"
            data-testid={`nb-sticky-cat-btn-${block.id}`}
            style={{ color: meta.accent }}
            title="Change sticky note category"
            onClick={(e) => {
              e.stopPropagation();
              setOpenPopoverId((p) => (p === block.id ? null : block.id));
            }}
          >
            {meta.badge ? <span>{meta.badge}</span> : null}
            <span>{meta.label}</span>
            <span style={{ fontSize: 9 }}>▾</span>
          </button>
          {renderAiBadge(block)}
        </div>

        <div className="nb-card-actions" style={{ display: "flex", alignItems: "center", gap: 1, flexShrink: 0 }}>
          <button
            type="button"
            data-testid={`nb-attach-btn-${block.id}`}
            className={`nb-icon-btn ${
              block.attachment ? "nb-icon-btn--active" : ""
            }`}
            title="Attach sticky note to DSA pointer, element, or code line"
            onClick={(e) => {
              e.stopPropagation();
              setOpenPopoverId((p) =>
                p === `attach:${block.id}` ? null : `attach:${block.id}`,
              );
            }}
          >
            Link
          </button>
          {onExecuteDsaAction && detectConvertibleSnippet(block.content) && (
            <button
              type="button"
              data-testid={`nb-convert-to-dsa-${block.id}`}
              className="nb-icon-btn"
              title="Convert written example into interactive DSA structure"
              onClick={(e) => {
                e.stopPropagation();
                openConverterForRaw(block.id, block.content);
              }}
            >
              →
            </button>
          )}
          <button
            type="button"
            className="nb-icon-btn"
            title="Duplicate"
            onClick={(e) => {
              e.stopPropagation();
              duplicateBlock(block);
            }}
          >
            ⧉
          </button>
          <button
            type="button"
            className="nb-icon-btn nb-icon-btn--danger"
            title="Delete"
            onClick={(e) => {
              e.stopPropagation();
              deleteBlock(block.id);
            }}
          >
            ×
          </button>
        </div>
      </div>

      {openPopoverId === block.id && (
        <div
          className="nb-cat-popover"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {STICKY_CATEGORIES.map((cat) => {
            const cm = STICKY_CATEGORY_META[cat];
            return (
              <button
                key={cat}
                type="button"
                data-testid={`nb-sticky-cat-opt-${cat}`}
                className="nb-cat-option"
                onClick={() => {
                  updateBlock(block.id, { category: cat });
                  setOpenPopoverId(null);
                }}
              >
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 3,
                    background: cm.headerBg,
                    border: `1px solid ${cm.border}`,
                    flexShrink: 0,
                  }}
                />
                <span>{cm.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {renderAttachPopover(block)}
      {renderConverterPopover(block.id)}

      <div
        className="nb-sticky-body"
        onDoubleClick={(e) => {
          e.stopPropagation();
          setSelectedId(block.id);
          setEditingId(block.id);
        }}
      >
        {isEditing ? (
          <div style={{ position: "relative" }}>
            <textarea
              ref={(el) => {
                activeTextareaRef.current = el;
                if (el) {
                  el.style.height = "auto";
                  el.style.height = `${Math.max(96, el.scrollHeight)}px`;
                }
              }}
              autoFocus
              data-testid={`nb-sticky-input-${block.id}`}
              className="nb-textarea"
              style={{ fontSize: 12.5, lineHeight: 1.48 }}
              value={block.content}
              onChange={(e) => {
                e.target.style.height = "auto";
                e.target.style.height = `${Math.max(
                  96,
                  e.target.scrollHeight,
                )}px`;
                updateBlock(block.id, { content: e.target.value });
                handleTextareaChangeForPageLinks(
                  block.id,
                  e.target.value,
                  e.target.selectionStart,
                );
              }}
              onSelect={(e) => syncTextareaSelection(block.id, e.currentTarget)}
              onMouseUp={(e) =>
                syncTextareaSelection(block.id, e.currentTarget)
              }
              onKeyUp={(e) => syncTextareaSelection(block.id, e.currentTarget)}
              onBlur={() => {
                setEditingId(null);
                setPageLinkQuery(null);
                setValRefQuery(null);
                setSlashQuery(null);
                setTextSelection(null);
                setSelectionConvertOpen(false);
              }}
              onKeyDown={(e) => handleNoteKeyDown(e, block)}
            />
          </div>
        ) : (
          <>
            <RichTextRenderer
              content={block.content}
              compact
              dsaState={dsaState}
              onFreezeLiveRef={(raw, frozen) =>
                freezeTokenInBlock(block, raw, frozen)
              }
              onNavigatePageLink={onNavigatePageLink}
              existingPageNames={existingPageNames}
            />
            {renderAttachChip(block)}
          </>
        )}
      </div>

      {isEditing && renderSlashMenu(block)}
      {isEditing && renderPageLinkAutocomplete(block)}
      {isEditing && renderValRefAutocomplete(block)}

      <div
        className="nb-resize-br"
        title="Resize sticky note"
        onPointerDown={(e) => startResize(e, block, "both")}
      />
    </div>
  );
}
