import React from "react";
import { type DividerBlock } from "./notebookTypes";
import type { useNotebookInteractions } from "./useNotebookInteractions";
export function DividerBlockView({
  block,
  actions,
}: {
  block: DividerBlock;
  actions: ReturnType<typeof useNotebookInteractions>;
}) {
  const {
    selectedId,
    editingId,
    setEditingId,
    multiSelectedIds,
    selectBlock,
    updateBlock,
    deleteBlock,
    startDrag,
    startResize,
  } = actions;

  const isSelected = selectedId === block.id;
  const isEditing = editingId === block.id;

  return (
    <div
      key={block.id}
      data-notebook-block={block.id}
      data-testid={`nb-block-divider-${block.id}`}
      className={`nb-block nb-block--divider ${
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
        setEditingId(block.id);
      }}
    >
      <div className="nb-divider-line" />
      {isEditing ? (
        <input
          type="text"
          autoFocus
          className="nb-inline-input"
          style={{
            width: 120,
            textAlign: "center",
            fontSize: 11,
            fontWeight: 600,
          }}
          value={block.label || ""}
          placeholder="Label"
          onChange={(e) => updateBlock(block.id, { label: e.target.value })}
          onBlur={() => setEditingId(null)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "Escape") setEditingId(null);
          }}
        />
      ) : block.label ? (
        <span className="nb-divider-label">{block.label}</span>
      ) : null}
      <div className="nb-divider-line" />

      {isSelected && !isEditing && (
        <div
          className="nb-mini-toolbar"
          style={{ right: 0, left: "auto" }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="nb-icon-btn"
            onClick={() => setEditingId(block.id)}
          >
            Label
          </button>
          <button
            type="button"
            className="nb-icon-btn nb-icon-btn--danger"
            onClick={() => deleteBlock(block.id)}
          >
            ×
          </button>
        </div>
      )}
      {isSelected && (
        <div
          className="nb-resize-r"
          onPointerDown={(e) => startResize(e, block, "width")}
        />
      )}
    </div>
  );
}
