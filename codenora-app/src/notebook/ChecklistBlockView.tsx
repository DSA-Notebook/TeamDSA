import React from "react";
import { type ChecklistBlock } from "./notebookTypes";
import { generateNotebookBlockId } from "./notebookUtils";
import type { useNotebookInteractions } from "./useNotebookInteractions";
export function ChecklistBlockView({
  block,
  actions,
}: {
  block: ChecklistBlock;
  actions: ReturnType<typeof useNotebookInteractions>;
}) {
  const {
    selectedId,
    editingId,
    setEditingId,
    multiSelectedIds,
    selectBlock,
    pendingItem,
    updateBlock,
    deleteBlock,
    handleWheelPassThrough,
    startDrag,
    startResize,
  } = actions;

  const isSelected = selectedId === block.id;
  const isEditingTitle = editingId === `title:${block.id}`;
  const doneCount = block.items.filter((i) => i.checked).length;

  const updateItem = (
    itemId: string,
    patch: Partial<ChecklistBlock["items"][number]>,
  ) => {
    updateBlock(block.id, {
      items: block.items.map((it) =>
        it.id === itemId ? { ...it, ...patch } : it,
      ),
    });
  };

  const addItem = () => {
    const nextItem = {
      id: generateNotebookBlockId("ci"),
      text: "",
      checked: false,
    };
    pendingItem.current = nextItem.id;
    updateBlock(block.id, { items: [...block.items, nextItem] });
  };

  const removeItem = (itemId: string) => {
    updateBlock(block.id, {
      items: block.items.filter((it) => it.id !== itemId),
    });
  };

  return (
    <div
      key={block.id}
      data-notebook-block={block.id}
      data-testid={`nb-block-checklist-${block.id}`}
      className={`nb-block nb-block--checklist ${
        isSelected ? "nb-block--selected" : ""
      } ${
        multiSelectedIds.has(block.id) && multiSelectedIds.size > 1
          ? "nb-block--multi-selected"
          : ""
      }`}
      style={{ left: block.x, top: block.y, width: block.width }}
      onClick={(e) => {
        e.stopPropagation();
        selectBlock(block.id, e.shiftKey);
      }}
      onWheel={handleWheelPassThrough}
    >
      <div
        className="nb-checklist-header"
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
          {isEditingTitle ? (
            <input
              type="text"
              autoFocus
              className="nb-inline-input"
              style={{ fontWeight: 600, fontSize: 12.5 }}
              value={block.title}
              aria-label="Checklist title"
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
              className="nb-checklist-title"
              title="Double-click to rename · Drag header to move"
              onDoubleClick={(e) => {
                e.stopPropagation();
                setEditingId(`title:${block.id}`);
              }}
            >
              {block.title || "Checklist"}
            </span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
          <span className="nb-checklist-progress">
            {doneCount}/{block.items.length}
          </span>
          <span className="nb-card-actions" style={{ display: "inline-flex", alignItems: "center" }}>
            <button
              type="button"
              className="nb-icon-btn nb-icon-btn--danger"
              title="Delete checklist"
              onClick={(e) => {
                e.stopPropagation();
                deleteBlock(block.id);
              }}
            >
              ×
            </button>
          </span>
        </div>
      </div>

      <div className="nb-checklist-items">
        {block.items.map((item) => (
          <div key={item.id} className="nb-checklist-row">
            <input
              type="checkbox"
              data-testid={`nb-chk-box-${item.id}`}
              checked={item.checked}
              onChange={(e) =>
                updateItem(item.id, { checked: e.target.checked })
              }
              style={{ accentColor: "#059669", cursor: "pointer" }}
            />
            <input
              type="text"
              className={`nb-checklist-input ${
                item.checked ? "nb-checklist-input--done" : ""
              }`}
              value={item.text}
              data-check-item={item.id}
              placeholder="Edge case or item…"
              onChange={(e) => updateItem(item.id, { text: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addItem();
                } else if (
                  e.key === "Backspace" &&
                  !item.text &&
                  block.items.length > 1
                ) {
                  e.preventDefault();
                  pendingItem.current =
                    block.items[block.items.indexOf(item) - 1]?.id ??
                    block.items[1]?.id;
                  removeItem(item.id);
                }
              }}
            />
            <button
              type="button"
              className="nb-icon-btn nb-icon-btn--danger"
              style={{ fontSize: 10, minWidth: 18, height: 18 }}
              aria-label="Remove item"
              onClick={() => removeItem(item.id)}
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="nb-checklist-add"
        data-testid={`nb-chk-add-${block.id}`}
        onClick={addItem}
      >
        + Add item
      </button>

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
