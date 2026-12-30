import React, { useMemo } from "react";

import { useMixedSelection } from "./canvas-state/useMixedSelection";
import { ComparisonView } from "./ApproachViews";
import {
  buildSectionAroundRects,
  computeUnionBounds,
  type Rect,
} from "./noteInteractions";
import { PARSED_TYPE_LABELS } from "./exampleInputParser";
import { SECTION_TINTS, SECTION_TINT_META } from "./notebookTypes";
import {
  generateNotebookBlockId,
  getEstimatedBlockHeight,
} from "./notebookUtils";
import {
  useNotebookInteractions,
  type NotebookCanvasLayerProps,
} from "./useNotebookInteractions";
import { ProblemBlockView } from "./ProblemBlockView";
import { SectionBlockView } from "./SectionBlockView";
import { HeadingBlockView } from "./HeadingBlockView";
import { RichTextBlockView } from "./RichTextBlockView";
import { StickyBlockView } from "./StickyBlockView";
import { CodeBlockView } from "./CodeBlockView";
import { ChecklistBlockView } from "./ChecklistBlockView";
import { CheckpointBlockView } from "./CheckpointBlockView";
import { DividerBlockView } from "./DividerBlockView";
import { listenForNotebookZoom } from "./canvas-state/notebookWheel";
import "./NotebookBlocks.scss";
export type { NotebookCanvasLayerProps } from "./useNotebookInteractions";
export const NotebookCanvasLayer: React.FC<NotebookCanvasLayerProps> = (
  props,
) => {
  const actions = useNotebookInteractions(props);
  const {
    excalidrawAPI,
    blocks,
    lessonCard,
    onChangeBlocks,
    onExecuteDsaAction,
    layerRef,
    panRef,
    stageRef,
    blocksRef,
    selectedId,
    setSelectedId,
    editingId,
    activeTool,
    renderedSelection,
    setRenderedSelection,
    multiSelectedIds,
    setMultiSelectedIds,
    excalidrawSelectedIds,
    showCreateSectionPopover,
    setShowCreateSectionPopover,
    sectionDraftTitle,
    setSectionDraftTitle,
    sectionDraftTint,
    setSectionDraftTint,
    dragAttachHint,
    hiddenByCollapsedSection,
    updateBlock,
    deleteBlocks,
    deleted,
    restoreDeleted,
    handleWheelPassThrough,
    resolveAttachmentAnchor,
    insertDsaItemsBesideBlock,
  } = actions;

  // Compute multi-object selection summary (non-section notebook blocks + distinct Excalidraw objects)
  const multiSelectionInfo = useMemo(() => {
    const rects: Rect[] = [];
    const seenGroups = new Set<string>();
    let count = 0;

    for (const id of multiSelectedIds) {
      const b = blocks.find((blk) => blk.id === id && blk.kind !== "section");
      if (!b) {
        continue;
      }
      count += 1;
      rects.push({
        x: b.x,
        y: b.y,
        width: b.width,
        height: getEstimatedBlockHeight(b),
      });
    }

    if (excalidrawSelectedIds.length > 0 && excalidrawAPI) {
      const selSet = new Set(excalidrawSelectedIds);
      for (const el of excalidrawAPI.getSceneElements()) {
        if (el.isDeleted || !selSet.has(el.id)) {
          continue;
        }
        rects.push({ x: el.x, y: el.y, width: el.width, height: el.height });
        const groupKey = el.customData?.dsaStructureId
          ? `s:${el.customData.dsaStructureId}`
          : el.customData?.dsaNodeId
          ? `n:${el.customData.dsaNodeId}`
          : el.customData?.dsaPointerId
          ? `p:${el.customData.dsaPointerId}`
          : `e:${el.id}`;
        if (!seenGroups.has(groupKey)) {
          seenGroups.add(groupKey);
          count += 1;
        }
      }
    }

    return { count, rects, union: computeUnionBounds(rects) };
  }, [multiSelectedIds, excalidrawSelectedIds, blocks, excalidrawAPI]);

  const mixed = useMixedSelection(props, actions, multiSelectionInfo.count);
  const handleCreateSectionFromSelection = () => {
    const section = buildSectionAroundRects(
      multiSelectionInfo.rects,
      blocksRef.current,
      sectionDraftTitle,
      sectionDraftTint,
      generateNotebookBlockId,
    );
    if (!section) {
      return;
    }
    onChangeBlocks([section, ...blocksRef.current]);
    setSelectedId(section.id);
    setMultiSelectedIds(new Set([section.id]));
    setShowCreateSectionPopover(false);
    setSectionDraftTitle("Approach");
    try {
      excalidrawAPI?.updateScene({
        appState: {
          selectedElementIds: {},
          selectedGroupIds: {},
          editingGroupId: null,
        },
      });
    } catch {}
  };

  React.useEffect(() => {
    const layer = layerRef.current;
    if (layer) {
      return listenForNotebookZoom(layer);
    }
  }, [layerRef]);

  const lesson = lessonCard && (
    <div onWheel={handleWheelPassThrough}>{lessonCard}</div>
  );
  if (blocks.length === 0 && !deleted) {
    return (
      <div
        ref={layerRef}
        data-testid="notebook-canvas-layer"
        className="nb-layer"
      >
        <div key="pan" ref={panRef} className="nb-pan">
          <div ref={stageRef} className="nb-stage">
            {lesson}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={layerRef}
      data-testid="notebook-canvas-layer"
      className={`nb-layer ${mixed.active ? "nb-layer--mixed" : ""} ${
        activeTool !== "selection" ? "nb-layer--passthrough" : ""
      }`}
    >
      {deleted && (
        <div className="nb-delete-notice" role="status">
          {deleted.selectionCount
            ? `${deleted.selectionCount} items deleted`
            : deleted.items.length > 1
            ? `${deleted.items.length} blocks deleted`
            : deleted.items[0]?.block.kind === "section"
            ? "Section removed"
            : "Block deleted"}
          <button
            type="button"
            onClick={restoreDeleted}
            data-testid="nb-undo-delete"
          >
            Undo
          </button>
        </div>
      )}
      {multiSelectedIds.size > 0 &&
        multiSelectionInfo.count >= 2 &&
        !editingId && (
          <div
            role="toolbar"
            aria-label="Selection"
            className="nb-multi-section-bar"
            data-testid="nb-create-section-bar"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {showCreateSectionPopover ? (
              <div className="nb-multi-section-form">
                <input
                  type="text"
                  autoFocus
                  data-testid="nb-create-section-input"
                  className="nb-inline-input"
                  style={{
                    width: 150,
                    fontSize: 12,
                    fontWeight: 600,
                    padding: "2px 6px",
                  }}
                  value={sectionDraftTitle}
                  placeholder="Section name"
                  onChange={(e) => setSectionDraftTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleCreateSectionFromSelection();
                    }
                    if (e.key === "Escape") {
                      setShowCreateSectionPopover(false);
                    }
                  }}
                />
                <div style={{ display: "flex", gap: 3 }}>
                  {SECTION_TINTS.slice(0, 5).map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-label={`${SECTION_TINT_META[t].label} tint`}
                      className={`nb-tint-swatch ${
                        sectionDraftTint === t ? "nb-tint-swatch--active" : ""
                      }`}
                      style={{
                        width: 14,
                        height: 14,
                        backgroundColor: SECTION_TINT_META[t].dot,
                      }}
                      onClick={() => setSectionDraftTint(t)}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  data-testid="nb-create-section-confirm"
                  className="nb-icon-btn nb-icon-btn--active"
                  onClick={handleCreateSectionFromSelection}
                >
                  Create
                </button>
                <button
                  type="button"
                  className="nb-icon-btn"
                  onClick={() => setShowCreateSectionPopover(false)}
                >
                  ×
                </button>
              </div>
            ) : (
              <div
                className="nb-multi-section-form"
                style={{ gap: 4, padding: "3px 6px" }}
              >
                <button
                  type="button"
                  data-testid="nb-create-section-pill"
                  className="nb-multi-section-btn"
                  style={{
                    border: "none",
                    boxShadow: "none",
                    height: 28,
                    padding: "0 10px",
                  }}
                  onClick={() => setShowCreateSectionPopover(true)}
                >
                  <span>◇ Create Section</span>
                  <span className="nb-multi-section-count">
                    {multiSelectionInfo.count} selected
                  </span>
                </button>
                {mixed.active &&
                  (mixed.reason ? (
                    <span role="status">{mixed.reason}</span>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="nb-icon-btn"
                        disabled={mixed.disabled}
                        onClick={mixed.duplicate}
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        className="nb-icon-btn"
                        disabled={mixed.disabled}
                        onClick={mixed.copy}
                      >
                        Copy
                      </button>
                      {mixed.canPaste && (
                        <button
                          type="button"
                          className="nb-icon-btn"
                          onClick={mixed.paste}
                        >
                          Paste
                        </button>
                      )}
                      <button
                        type="button"
                        className="nb-icon-btn"
                        onClick={mixed.toggleLock}
                      >
                        {mixed.locked ? "Unlock" : "Lock"}
                      </button>
                    </>
                  ))}
                {(mixed.active
                  ? !mixed.reason
                  : multiSelectedIds.size >= 2) && (
                  <button
                    type="button"
                    data-testid="nb-multi-delete-btn"
                    className="nb-icon-btn nb-icon-btn--danger"
                    style={{ height: 28, padding: "0 10px", fontSize: 12 }}
                    title="Delete selection (Delete / Backspace)"
                    disabled={mixed.active && mixed.disabled}
                    onClick={
                      mixed.active
                        ? mixed.remove
                        : () => deleteBlocks(Array.from(multiSelectedIds))
                    }
                  >
                    Delete
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      {renderedSelection && !editingId && onExecuteDsaAction && (
        <div
          className="nb-rendered-convert-pill"
          data-testid="nb-rendered-convert-pill"
          onPointerDown={(e) => e.preventDefault()}
        >
          <span className="nb-rendered-convert-label">Convert to:</span>
          {renderedSelection.items[0]?.suggestedTypes.slice(0, 4).map((tp) => (
            <button
              key={tp}
              type="button"
              data-testid={`nb-rendered-convert-${tp}`}
              className="nb-icon-btn nb-icon-btn--convert"
              onClick={() => {
                const anchor = blocksRef.current.find(
                  (b) => b.id === renderedSelection.blockId,
                );
                if (anchor) {
                  insertDsaItemsBesideBlock(
                    anchor,
                    [renderedSelection.items[0]],
                    tp,
                  );
                }
                setRenderedSelection(null);
              }}
            >
              {PARSED_TYPE_LABELS[tp]}
            </button>
          ))}
        </div>
      )}
      <div key="pan" ref={panRef} className="nb-pan">
        <div ref={stageRef} className="nb-stage">
          {lesson}
          {mixed.drag && multiSelectionInfo.union && (
            <div
              className="nb-mixed-drag"
              style={{
                left: multiSelectionInfo.union.x + mixed.drag.dx,
                top: multiSelectionInfo.union.y + mixed.drag.dy,
                width: multiSelectionInfo.union.width,
                height: multiSelectionInfo.union.height,
              }}
            />
          )}
          <svg className="nb-attachments-svg" aria-hidden="true">
            {blocks.map((block) => {
              if (block.kind !== "sticky" && block.kind !== "richtext") {
                return null;
              }
              if (
                props.workspace?.related &&
                !props.workspace.related.has(block.id)
              ) {
                return null;
              }
              if (!block.attachment || hiddenByCollapsedSection.has(block.id)) {
                return null;
              }
              const anchor = resolveAttachmentAnchor(block.attachment);
              if (!anchor) {
                return null;
              }
              const bh = getEstimatedBlockHeight(block);
              const bx = block.x + block.width / 2;
              const by = block.y + bh / 2;
              const startX =
                anchor.x > block.x + block.width
                  ? block.x + block.width
                  : anchor.x < block.x
                  ? block.x
                  : bx;
              const startY =
                anchor.y < block.y
                  ? block.y
                  : anchor.y > block.y + bh
                  ? block.y + bh
                  : by;
              const mx = (startX + anchor.x) / 2;
              return (
                <g key={`att-${block.id}`}>
                  <path
                    d={`M ${startX} ${startY} C ${mx} ${startY}, ${mx} ${anchor.y}, ${anchor.x} ${anchor.y}`}
                    fill="none"
                    stroke="#7c3aed"
                    strokeWidth={1.75}
                    strokeDasharray="5 4"
                    opacity={0.78}
                  />
                  <circle
                    cx={anchor.x}
                    cy={anchor.y}
                    r={4}
                    fill="#7c3aed"
                    opacity={0.9}
                  />
                </g>
              );
            })}
            {dragAttachHint &&
              (() => {
                const db = blocks.find((b) => b.id === dragAttachHint.blockId);
                if (!db) {
                  return null;
                }
                const { anchor } = dragAttachHint.suggestion;
                const bh = getEstimatedBlockHeight(db);
                const sx =
                  anchor.x > db.x + db.width
                    ? db.x + db.width
                    : anchor.x < db.x
                    ? db.x
                    : db.x + db.width / 2;
                const sy =
                  anchor.y < db.y
                    ? db.y
                    : anchor.y > db.y + bh
                    ? db.y + bh
                    : db.y + bh / 2;
                const mx = (sx + anchor.x) / 2;
                return (
                  <g data-testid="nb-drag-attach-preview">
                    <path
                      d={`M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${anchor.y}, ${anchor.x} ${anchor.y}`}
                      fill="none"
                      stroke="#7c3aed"
                      strokeWidth={2.5}
                      strokeDasharray="6 4"
                    />
                    <circle
                      cx={anchor.x}
                      cy={anchor.y}
                      r={6}
                      fill="#7c3aed"
                      opacity={0.95}
                    />
                  </g>
                );
              })()}
          </svg>
          {dragAttachHint && (
            <div
              className="nb-drag-attach-badge"
              data-testid="nb-drag-attach-badge"
              style={{
                left: dragAttachHint.suggestion.anchor.x + 10,
                top: dragAttachHint.suggestion.anchor.y - 26,
              }}
            >
              Attach → {dragAttachHint.suggestion.label}
            </div>
          )}
          {blocks.map(
            (block) =>
              (!props.workspace?.related ||
                props.workspace.related.has(block.id)) &&
              (selectedId === block.id || block.bookmarked) &&
              !hiddenByCollapsedSection.has(block.id) && (
                <button
                  type="button"
                  key={`star-${block.id}`}
                  className="nb-bookmark"
                  style={{ left: block.x - 26, top: block.y }}
                  aria-pressed={!!block.bookmarked}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() =>
                    updateBlock(block.id, { bookmarked: !block.bookmarked })
                  }
                  title={
                    block.bookmarked ? "Remove bookmark" : "Bookmark block"
                  }
                >
                  {block.bookmarked ? "★" : "☆"}
                </button>
              ),
          )}
          {blocks.map((block) => {
            if (
              props.workspace?.related &&
              !props.workspace.related.has(block.id)
            ) {
              return null;
            }
            if (block.kind === "section") {
              return (
                <SectionBlockView
                  key={block.id}
                  block={block}
                  actions={actions}
                />
              );
            }
            if (hiddenByCollapsedSection.has(block.id)) {
              return null;
            }
            switch (block.kind) {
              case "heading":
                return (
                  <HeadingBlockView
                    key={block.id}
                    block={block}
                    actions={actions}
                  />
                );
              case "richtext":
                return (
                  <RichTextBlockView
                    key={block.id}
                    block={block}
                    actions={actions}
                  />
                );
              case "sticky":
                return (
                  <StickyBlockView
                    key={block.id}
                    block={block}
                    actions={actions}
                  />
                );
              case "code":
                return (
                  <CodeBlockView
                    key={block.id}
                    block={block}
                    actions={actions}
                  />
                );
              case "checklist":
                return (
                  <ChecklistBlockView
                    key={block.id}
                    block={block}
                    actions={actions}
                  />
                );
              case "divider":
                return (
                  <DividerBlockView
                    key={block.id}
                    block={block}
                    actions={actions}
                  />
                );
              case "problem":
                return (
                  <ProblemBlockView
                    key={block.id}
                    block={block}
                    actions={actions}
                  />
                );
              case "comparison":
                return (
                  <ComparisonView
                    key={block.id}
                    block={block}
                    actions={actions}
                    pages={props.pages ?? []}
                    go={props.workspace?.go}
                  />
                );
              case "checkpoint":
                return (
                  <CheckpointBlockView
                    key={block.id}
                    block={block}
                    actions={actions}
                  />
                );
            }
          })}
        </div>
      </div>
    </div>
  );
};
