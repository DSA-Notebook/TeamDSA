import React from "react";
import { RichTextRenderer } from "./RichTextRenderer";
import { detectConvertibleSnippet } from "./exampleInputParser";
import { type RichTextBlock } from "./notebookTypes";
import type { useNotebookInteractions } from "./useNotebookInteractions";
export function RichTextBlockView({
  block,
  actions,
}: {
  block: RichTextBlock;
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

  const isSelected = selectedId === block.id;
  const isEditing = editingId === block.id;

  return (
    <div
      key={block.id}
      data-notebook-block={block.id}
      data-testid={`nb-block-richtext-${block.id}`}
      className={`nb-block nb-block--richtext ${
        isSelected ? "nb-block--selected" : ""
      } ${
        multiSelectedIds.has(block.id) && multiSelectedIds.size > 1
          ? "nb-block--multi-selected"
          : ""
      }`}
      style={{ left: block.x, top: block.y, width: block.width }}
      onPointerDown={(e) => {
        if (!isEditing && !e.shiftKey) startDrag(e, block);
      }}
      onClick={(e) => {
        e.stopPropagation();
        selectBlock(block.id, e.shiftKey);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        setSelectedId(block.id);
        setEditingId(block.id);
      }}
      onWheel={handleWheelPassThrough}
    >
      {isEditing && renderFormatToolbar(block)}

      {isSelected && !isEditing && (
        <div
          className="nb-mini-toolbar"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span
            className="nb-drag-handle"
            onPointerDown={(e) => startDrag(e, block)}
          >
            ⋮⋮
          </span>
          {renderAiBadge(block)}
          <button
            type="button"
            className="nb-icon-btn"
            onClick={() => setEditingId(block.id)}
          >
            Edit
          </button>
          <button
            type="button"
            data-testid={`nb-attach-btn-${block.id}`}
            className={`nb-icon-btn ${
              block.attachment ? "nb-icon-btn--active" : ""
            }`}
            title="Attach note to DSA object or code line"
            onClick={() =>
              setOpenPopoverId((p) =>
                p === `attach:${block.id}` ? null : `attach:${block.id}`,
              )
            }
          >
            Link
          </button>
          {onExecuteDsaAction && detectConvertibleSnippet(block.content) && (
            <button
              type="button"
              data-testid={`nb-convert-to-dsa-${block.id}`}
              className="nb-icon-btn"
              title="Convert written example into interactive DSA structure"
              onClick={() => openConverterForRaw(block.id, block.content)}
            >
              → Canvas
            </button>
          )}
          <button
            type="button"
            className="nb-icon-btn"
            title="Duplicate"
            onClick={() => duplicateBlock(block)}
          >
            ⧉
          </button>
          <button
            type="button"
            className="nb-icon-btn nb-icon-btn--danger"
            title="Delete"
            onClick={() => deleteBlock(block.id)}
          >
            ×
          </button>
        </div>
      )}

      {renderAttachPopover(block)}
      {renderConverterPopover(block.id)}

      {isEditing ? (
        <div style={{ position: "relative" }}>
          <textarea
            ref={(el) => {
              activeTextareaRef.current = el;
              if (el) {
                el.style.height = "auto";
                el.style.height = `${Math.max(76, el.scrollHeight)}px`;
              }
            }}
            autoFocus
            data-testid={`nb-richtext-input-${block.id}`}
            className="nb-textarea"
            value={block.content}
            placeholder="Write notes… Try / for commands, # heading, [] checklist, @var"
            onChange={(e) => {
              e.target.style.height = "auto";
              e.target.style.height = `${Math.max(
                76,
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
            onMouseUp={(e) => syncTextareaSelection(block.id, e.currentTarget)}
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
          {renderSlashMenu(block)}
          {renderPageLinkAutocomplete(block)}
          {renderValRefAutocomplete(block)}
        </div>
      ) : (
        <>
          {!isSelected && block.author === "ai" && (
            <div style={{ marginBottom: 4 }}>{renderAiBadge(block)}</div>
          )}
          <RichTextRenderer
            content={block.content}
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

      {isSelected && (
        <div
          className="nb-resize-r"
          title="Adjust note width"
          onPointerDown={(e) => startResize(e, block, "width")}
        />
      )}
    </div>
  );
}
