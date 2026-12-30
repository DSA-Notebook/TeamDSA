/**
 * Unified Bottom Corner Controls
 * Left pill: Undo / Redo (UnifiedHistory) + Pages navigator shortcut.
 * Right pill: Live Zoom %, Zoom +/-, Fit to content, Keyboard shortcuts.
 */

import React from "react";

export interface UnifiedCornerControlsProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => boolean | void;
  onRedo: () => boolean | void;
  pageIndex: number;
  pageCount: number;
  activePageName: string;
  isOutlineOpen: boolean;
  onToggleOutline: () => void;
  zoomPercent: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitToContent: React.MouseEventHandler<HTMLButtonElement>;
  onOpenShortcuts: () => void;
}

export const UnifiedCornerControls: React.FC<UnifiedCornerControlsProps> = ({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  pageIndex,
  pageCount,
  activePageName,
  isOutlineOpen,
  onToggleOutline,
  zoomPercent,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitToContent,
  onOpenShortcuts,
}) => {
  return (
    <>
      <div
        className="studio-corner-pill studio-corner-pill--left"
        data-testid="studio-history-pages-pill"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="studio-corner-btn"
          data-testid="studio-undo-btn"
          aria-label="Undo"
          title="Undo (Ctrl/⌘+Z)"
          disabled={!canUndo}
          onClick={() => onUndo()}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 14L4 9l5-5" />
            <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
          </svg>
        </button>

        <button
          type="button"
          className="studio-corner-btn"
          data-testid="studio-redo-btn"
          aria-label="Redo"
          title="Redo (Ctrl/⌘+Shift+Z)"
          disabled={!canRedo}
          onClick={() => onRedo()}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 14l5-5-5-5" />
            <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
          </svg>
        </button>

        <span className="studio-corner-sep" role="separator" aria-orientation="vertical" />

        <button
          type="button"
          className="studio-corner-btn"
          data-testid="studio-pages-pill-btn"
          aria-label={`Pages (${pageIndex + 1} of ${pageCount})`}
          aria-expanded={isOutlineOpen}
          title="Open pages & outline"
          onClick={onToggleOutline}
        >
          <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>
            {pageIndex + 1}/{Math.max(1, pageCount)}
          </span>
          <span className="studio-corner-page-label">{activePageName}</span>
        </button>
      </div>

      <div
        className="studio-corner-pill studio-corner-pill--right"
        data-testid="studio-zoom-pill"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="studio-corner-btn"
          data-testid="studio-zoom-out-btn"
          aria-label="Zoom out"
          title="Zoom out"
          onClick={onZoomOut}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>

        <button
          type="button"
          className="studio-corner-btn"
          data-testid="studio-zoom-reset-btn"
          aria-label={`Zoom ${zoomPercent} percent, click to reset`}
          title="Reset zoom to 100%"
          onClick={onResetZoom}
          style={{ minWidth: "46px", fontVariantNumeric: "tabular-nums" }}
        >
          {zoomPercent}%
        </button>

        <button
          type="button"
          className="studio-corner-btn"
          data-testid="studio-zoom-in-btn"
          aria-label="Zoom in"
          title="Zoom in"
          onClick={onZoomIn}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>

        <span className="studio-corner-sep" role="separator" aria-orientation="vertical" />

        <button
          type="button"
          className="studio-corner-btn"
          data-testid="studio-fit-content-btn"
          aria-label="Fit to content"
          title="Fit all content in view"
          onClick={onFitToContent}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9V5a1 1 0 0 1 1-1h4" />
            <path d="M15 4h4a1 1 0 0 1 1 1v4" />
            <path d="M20 15v4a1 1 0 0 1-1 1h-4" />
            <path d="M9 20H5a1 1 0 0 1-1-1v-4" />
          </svg>
        </button>

        <button
          type="button"
          className="studio-corner-btn"
          data-testid="studio-shortcuts-btn"
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
          onClick={onOpenShortcuts}
        >
          ?
        </button>
      </div>
    </>
  );
};
