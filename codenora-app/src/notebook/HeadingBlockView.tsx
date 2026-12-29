import React from "react";
import { type HeadingBlock } from "./notebookTypes";
import type { useNotebookInteractions } from "./useNotebookInteractions";
export function HeadingBlockView({
  block,
  actions,
}: {
  block: HeadingBlock;
  actions: ReturnType<typeof useNotebookInteractions>;
}) {
  const {
    selectedId,
    setSelectedId,
    editingId,
    setEditingId,
    multiSelectedIds,
    selectBlock,
    updateBlock,
    deleteBlock,
    duplicateBlock,
    handleWheelPassThrough,
    startDrag,
    startResize,
  } = actions;

  const isSelected = selectedId === block.id;
  const isEditing = editingId === block.id;

  return (
    <div
      key={block.id}
      data-notebook-block={block.id}
      data-testid={`nb-block-heading-${block.id}`}
      className={`nb-block nb-block--heading ${
        isSelected ? "nb-block--selected" : ""
      } ${
        multiSelectedIds.has(block.id) && multiSelectedIds.size > 1
          ? "nb-block--multi-selected"
          : ""
      }`}
      style={{ left: block.x, top: block.y, width: block.width }}
      onPointerDown={(e) => {
        if (!isEditing) startDrag(e, block);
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
      {isSelected && !isEditing && (
        <div
          className="nb-mini-toolbar"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span
            className="nb-drag-handle"
            onPointerDown={(e) => startDrag(e, block)}
            title="Drag"
          >
            ⋮⋮
          </span>
          {([1, 2, 3] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              className={`nb-icon-btn ${
                block.level === lvl ? "nb-icon-btn--active" : ""
              }`}
              onClick={() => updateBlock(block.id, { level: lvl })}
            >
              H{lvl}
            </button>
          ))}
          <button
            type="button"
            className="nb-icon-btn"
            title="Edit heading"
            onClick={() => setEditingId(block.id)}
          >
            Edit
          </button>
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

      {isEditing ? (
        <input
          type="text"
          autoFocus
          data-testid={`nb-heading-input-${block.id}`}
          className={`nb-inline-input nb-heading-text nb-heading-text--h${block.level}`}
          value={block.text}
          onChange={(e) => updateBlock(block.id, { text: e.target.value })}
          onBlur={() => setEditingId(null)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "Escape") {
              setEditingId(null);
            }
          }}
        />
      ) : (
        <div className={`nb-heading-text nb-heading-text--h${block.level}`}>
          {block.text || "Untitled heading"}
        </div>
      )}

      {isSelected && (
        <div
          className="nb-resize-r"
          title="Adjust width"
          onPointerDown={(e) => startResize(e, block, "width")}
        />
      )}
    </div>
  );
}
