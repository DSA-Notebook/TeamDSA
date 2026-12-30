/**
 * Unified Bottom Creation Dock
 * Single FigJam/Canva-style creation bar replacing Excalidraw's 14-icon top
 * toolbar and scattered floating triggers.
 */

import React, { useEffect, useRef, useState } from "react";

import { viewportCoordsToSceneCoords } from "@excalidraw/common";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { shortcutLabels } from "./shortcutLabels";

export type StudioShapeTool =
  | "rectangle"
  | "ellipse"
  | "diamond"
  | "arrow"
  | "line"
  | "text"
  | "image";

export interface UnifiedBottomDockProps {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  activeToolType: string;
  isPaletteOpen: boolean;
  isVarPanelOpen: boolean;
  onTogglePalette: (open: boolean) => void;
  onToggleVarPanel: (open: boolean) => void;
  onStartWriting: () => void;
  onInsertSection: () => void;
  onPlaceWriting: (point: { x: number; y: number }) => void;
  ownerDocument?: Document | null;
  ownerWindow?: Window | null;
}

const INK_SWATCHES = [
  { color: "#111827", label: "Ink" },
  { color: "#2563eb", label: "Cobalt" },
  { color: "#059669", label: "Emerald" },
  { color: "#d97706", label: "Amber" },
  { color: "#dc2626", label: "Rose" },
  { color: "#7c3aed", label: "Violet" },
];

const INK_WIDTHS: Array<{ width: "thin" | "medium" | "bold"; label: string }> =
  [
    { width: "thin", label: "Thin" },
    { width: "medium", label: "Medium" },
    { width: "bold", label: "Bold" },
  ];

const SHAPE_OPTIONS: Array<{
  type: StudioShapeTool;
  label: string;
  shortcut: string;
}> = [
  { type: "rectangle", label: "Rectangle", shortcut: "R" },
  { type: "ellipse", label: "Ellipse", shortcut: "O" },
  { type: "diamond", label: "Diamond", shortcut: "" },
  { type: "arrow", label: "Arrow", shortcut: "A" },
  { type: "line", label: "Line", shortcut: "L" },
  { type: "text", label: "Canvas text", shortcut: "" },
  { type: "image", label: "Image", shortcut: "" },
];

const ShapeIcon: React.FC<{ type: StudioShapeTool }> = ({ type }) => {
  switch (type) {
    case "ellipse":
      return (
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="8" />
        </svg>
      );
    case "diamond":
      return (
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polygon points="12 3 21 12 12 21 3 12" />
        </svg>
      );
    case "arrow":
      return (
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <line x1="5" y1="19" x2="19" y2="5" />
          <polyline points="10 5 19 5 19 14" />
        </svg>
      );
    case "line":
      return (
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <line x1="5" y1="19" x2="19" y2="5" />
        </svg>
      );
    case "text":
      return <strong aria-hidden="true">T</strong>;
    case "image":
      return (
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <circle cx="8.5" cy="9.5" r="1.5" />
          <path d="M21 15l-5-5L5 20" />
        </svg>
      );
    default:
      return (
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="4" y="5" width="16" height="14" rx="2" />
        </svg>
      );
  }
};

const CaretUp = () => (
  <svg
    width="11"
    height="11"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 10l4-4 4 4" />
  </svg>
);

export const UnifiedBottomDock: React.FC<UnifiedBottomDockProps> = ({
  excalidrawAPI,
  activeToolType,
  isPaletteOpen,
  isVarPanelOpen,
  onTogglePalette,
  onToggleVarPanel,
  onStartWriting,
  onInsertSection,
  onPlaceWriting,
  ownerWindow,
  ownerDocument,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const placementRef = useRef<HTMLDivElement>(null);
  const [openFlyout, setOpenFlyout] = useState<
    "none" | "ink" | "shapes" | "write" | "more"
  >("none");
  const [lastShape, setLastShape] = useState<StudioShapeTool>("rectangle");
  const [inkColor, setInkColor] = useState<string>("#2563eb");
  const [inkWidth, setInkWidth] = useState<"thin" | "medium" | "bold">(
    "medium",
  );

  const placingNote = openFlyout === "write";
  const isInkActive =
    activeToolType === "freedraw" || activeToolType === "eraser";
  const isShapeActive = SHAPE_OPTIONS.some((o) => o.type === activeToolType);

  const setTool = (
    type: StudioShapeTool | "selection" | "hand" | "freedraw" | "eraser",
  ) => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
      return;
    }
    if (type === "freedraw") {
      excalidrawAPI.updateScene({
        appState: {
          currentItemStrokeColor: inkColor,
          currentItemStrokeWidthKey: inkWidth,
        },
      });
    }
    excalidrawAPI.setActiveTool({ type });
  };

  // Dismiss open flyout on outside click or Escape
  useEffect(() => {
    const doc = ownerDocument ?? wrapRef.current?.ownerDocument;
    if (openFlyout === "none" || !doc) {
      return;
    }
    const onPointerDown = (e: PointerEvent) => {
      if (
        !wrapRef.current?.contains(e.target as Node) &&
        !placementRef.current?.contains(e.target as Node)
      ) {
        setOpenFlyout("none");
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenFlyout("none");
      }
    };
    doc.addEventListener("pointerdown", onPointerDown);
    doc.addEventListener("keydown", onKeyDown);
    return () => {
      doc.removeEventListener("pointerdown", onPointerDown);
      doc.removeEventListener("keydown", onKeyDown);
    };
  }, [openFlyout, ownerDocument]);

  // Unified single-key studio shortcuts
  useEffect(() => {
    const doc = ownerDocument ?? wrapRef.current?.ownerDocument;
    if (!doc) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.shiftKey
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target?.closest?.(
          "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='dialog'], .excalidraw-textEditorContainer",
        ) ||
        doc.querySelector("[role='dialog'][aria-modal='true']")
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (placingNote && key !== "t" && /^[a-z0-9]$/.test(key)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (key === "v") {
        setTool("selection");
      } else if (key === "h") {
        setTool("hand");
      } else if (key === "p") {
        setTool("freedraw");
      } else if (key === "e") {
        setTool("eraser");
      } else if (key === "r") {
        setLastShape("rectangle");
        setTool("rectangle");
      } else if (key === "o") {
        setLastShape("ellipse");
        setTool("ellipse");
      } else if (key === "a") {
        setLastShape("arrow");
        setTool("arrow");
      } else if (key === "l") {
        setLastShape("line");
        setTool("line");
      } else if (key === "t") {
        onStartWriting();
      } else if (key === "s") {
        onInsertSection();
      } else if (key === "d") {
        onTogglePalette(!isPaletteOpen);
      } else if (key === "f") {
        onToggleVarPanel(!isVarPanelOpen);
      } else {
        return;
      }
      setOpenFlyout("none");
      // Consume studio shortcuts before the editor maps the same key to a tool.
      e.preventDefault();
      e.stopPropagation();
    };
    doc.addEventListener("keydown", onKeyDown, true);
    return () => doc.removeEventListener("keydown", onKeyDown, true);
  }, [
    ownerDocument,
    placingNote,
    excalidrawAPI,
    inkColor,
    inkWidth,
    isPaletteOpen,
    isVarPanelOpen,
    onStartWriting,
    onInsertSection,
    onTogglePalette,
    onToggleVarPanel,
  ]);

  const applyInkColor = (color: string) => {
    setInkColor(color);
    if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
      excalidrawAPI.updateScene({
        appState: { currentItemStrokeColor: color },
      });
      if (activeToolType !== "freedraw") {
        excalidrawAPI.setActiveTool({ type: "freedraw" });
      }
    }
  };

  const applyInkWidth = (width: "thin" | "medium" | "bold") => {
    setInkWidth(width);
    if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
      excalidrawAPI.updateScene({
        appState: { currentItemStrokeWidthKey: width },
      });
      if (activeToolType !== "freedraw") {
        excalidrawAPI.setActiveTool({ type: "freedraw" });
      }
    }
  };

  return (
    <>
      {placingNote && (
        <div
          ref={placementRef}
          className="studio-place-note"
          data-testid="studio-place-note"
          onClick={(event) => {
            if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
              return;
            }
            event.stopPropagation();
            setOpenFlyout("none");
            onPlaceWriting(
              viewportCoordsToSceneCoords(event, excalidrawAPI.getAppState()),
            );
          }}
        />
      )}
      <div
        ref={wrapRef}
        className="studio-dock-wrap"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {placingNote && (
          <div className="studio-place-hint" role="status">
            Click or tap to place a note
            <button
              type="button"
              title="Cancel (Esc)"
              onClick={() => setOpenFlyout("none")}
            >
              Cancel
            </button>
          </div>
        )}
        {openFlyout === "more" && (
          <div
            className="studio-dock-flyout"
            role="dialog"
            aria-label="More tools"
          >
            <button
              type="button"
              className="studio-flyout-item"
              aria-pressed={activeToolType === "hand"}
              onClick={() => {
                setTool("hand");
                setOpenFlyout("none");
              }}
            >
              Hand / Pan <kbd>H</kbd>
            </button>
            <button
              type="button"
              className="studio-flyout-item"
              onClick={() => {
                setOpenFlyout("none");
                onInsertSection();
              }}
            >
              Add section <kbd>S</kbd>
            </button>
            <button
              type="button"
              className="studio-flyout-item"
              onClick={() => setOpenFlyout("ink")}
            >
              Ink options
            </button>
            <button
              type="button"
              className="studio-flyout-item"
              onClick={() => setOpenFlyout("shapes")}
            >
              Shape options
            </button>
          </div>
        )}
        {openFlyout === "ink" && (
          <div
            className="studio-dock-flyout"
            role="dialog"
            aria-label="Ink options"
            data-testid="studio-ink-flyout"
          >
            <div className="studio-flyout-row">
              <button
                type="button"
                className="studio-flyout-item"
                data-testid="studio-ink-pen-btn"
                aria-pressed={activeToolType === "freedraw"}
                onClick={() => {
                  setTool("freedraw");
                  setOpenFlyout("none");
                }}
                style={{ flex: 1 }}
              >
                <span>Pen</span>
                <kbd>P</kbd>
              </button>
              <button
                type="button"
                className="studio-flyout-item"
                data-testid="studio-ink-eraser-btn"
                aria-pressed={activeToolType === "eraser"}
                onClick={() => {
                  setTool("eraser");
                  setOpenFlyout("none");
                }}
                style={{ flex: 1 }}
              >
                <span>Eraser</span>
                <kbd>E</kbd>
              </button>
            </div>
            <div
              className="studio-flyout-row"
              role="group"
              aria-label="Ink color"
            >
              {INK_SWATCHES.map((s) => (
                <button
                  key={s.color}
                  type="button"
                  className="studio-swatch"
                  aria-label={s.label}
                  aria-pressed={inkColor === s.color}
                  style={{ backgroundColor: s.color }}
                  onClick={() => applyInkColor(s.color)}
                />
              ))}
            </div>
            <div
              className="studio-flyout-row"
              role="group"
              aria-label="Stroke width"
            >
              {INK_WIDTHS.map((w) => (
                <button
                  key={w.width}
                  type="button"
                  className="studio-flyout-item"
                  aria-pressed={inkWidth === w.width}
                  onClick={() => applyInkWidth(w.width)}
                  style={{ flex: 1, justifyContent: "center" }}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {openFlyout === "shapes" && (
          <div
            className="studio-dock-flyout"
            role="dialog"
            aria-label="Shapes and connectors"
            data-testid="studio-shapes-flyout"
          >
            <div className="studio-flyout-grid">
              {SHAPE_OPTIONS.map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  className="studio-flyout-item"
                  data-testid={`studio-shape-${opt.type}`}
                  aria-pressed={activeToolType === opt.type}
                  onClick={() => {
                    setLastShape(opt.type);
                    setTool(opt.type);
                    setOpenFlyout("none");
                  }}
                >
                  <ShapeIcon type={opt.type} />
                  <span>{opt.label}</span>
                  {opt.shortcut && <kbd>{opt.shortcut}</kbd>}
                </button>
              ))}
            </div>
          </div>
        )}

        <div
          className="studio-dock"
          role="toolbar"
          aria-label="Canvas tools"
          data-testid="studio-bottom-dock"
        >
          <button
            type="button"
            className="studio-dock-btn is-icon-only"
            data-testid="studio-tool-select"
            aria-label="Select (V)"
            title="Select (V)"
            aria-pressed={!placingNote && activeToolType === "selection"}
            onClick={() => {
              setTool("selection");
              setOpenFlyout("none");
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 3l14 9-6.5 1.5L9 20z" />
            </svg>
          </button>

          <button
            type="button"
            className="studio-dock-btn is-icon-only"
            data-testid="studio-tool-hand"
            aria-label="Hand / Pan (H)"
            title="Hand / Pan (H)"
            aria-pressed={activeToolType === "hand"}
            onClick={() => {
              setTool("hand");
              setOpenFlyout("none");
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 11V6a2 2 0 0 0-4 0v5" />
              <path d="M14 10V4a2 2 0 0 0-4 0v6" />
              <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
              <path d="M18 8a2 2 0 0 1 4 0v6a8 8 0 0 1-8 8h-2a8 8 0 0 1-6.9-4l-2.6-4.5a2 2 0 0 1 3.4-2L6 13" />
            </svg>
          </button>

          <span
            className="studio-dock-sep"
            role="separator"
            aria-orientation="vertical"
          />

          <button
            type="button"
            className="studio-dock-btn"
            data-testid="notebook-write"
            aria-keyshortcuts="T Alt+N"
            title={`Place a note on the canvas. Press T or ${
              shortcutLabels(ownerWindow ?? ownerDocument?.defaultView).alt
            }+N to write immediately.`}
            aria-label="Write a note (T)"
            aria-pressed={placingNote}
            onClick={() => {
              setTool("selection");
              if (isPaletteOpen) {
                onTogglePalette(false);
              }
              if (isVarPanelOpen) {
                onToggleVarPanel(false);
              }
              setOpenFlyout(placingNote ? "none" : "write");
            }}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 7V5h16v2" />
              <path d="M12 5v14" />
              <path d="M9 19h6" />
            </svg>
            <span>Write</span>
          </button>

          <div style={{ display: "inline-flex", alignItems: "center" }}>
            <button
              type="button"
              className="studio-dock-btn is-icon-only"
              data-testid="studio-tool-ink"
              aria-label={
                activeToolType === "eraser" ? "Eraser (E)" : "Pen (P)"
              }
              title={activeToolType === "eraser" ? "Eraser (E)" : "Pen (P)"}
              aria-pressed={isInkActive}
              onClick={() => {
                if (isInkActive) {
                  setOpenFlyout((v) => (v === "ink" ? "none" : "ink"));
                } else {
                  setTool("freedraw");
                  setOpenFlyout("none");
                }
              }}
            >
              {activeToolType === "eraser" ? (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M7 21h12" />
                  <path d="M5.5 14.5l7.8-7.8a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L12.5 19.5a2 2 0 0 1-1.4.6H8.3a2 2 0 0 1-1.4-.6l-1.4-1.4a2 2 0 0 1 0-2.8z" />
                </svg>
              ) : (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              )}
            </button>
            <button
              type="button"
              className="studio-dock-caret"
              data-testid="studio-ink-menu-trigger"
              aria-label="Ink options"
              aria-expanded={openFlyout === "ink"}
              onClick={() =>
                setOpenFlyout((v) => (v === "ink" ? "none" : "ink"))
              }
            >
              <CaretUp />
            </button>
          </div>

          <div style={{ display: "inline-flex", alignItems: "center" }}>
            <button
              type="button"
              className="studio-dock-btn is-icon-only"
              data-testid="studio-tool-shapes"
              aria-label={`Shape: ${
                isShapeActive ? activeToolType : lastShape
              }`}
              title="Shapes & Arrows (R / O / A / L)"
              aria-pressed={isShapeActive}
              onClick={() => {
                if (isShapeActive) {
                  setOpenFlyout((v) => (v === "shapes" ? "none" : "shapes"));
                } else {
                  setTool(lastShape);
                  setOpenFlyout("none");
                }
              }}
            >
              <ShapeIcon
                type={
                  isShapeActive
                    ? (activeToolType as StudioShapeTool)
                    : lastShape
                }
              />
            </button>
            <button
              type="button"
              className="studio-dock-caret"
              data-testid="studio-shapes-menu-trigger"
              aria-label="Shape options"
              aria-expanded={openFlyout === "shapes"}
              onClick={() =>
                setOpenFlyout((v) => (v === "shapes" ? "none" : "shapes"))
              }
            >
              <CaretUp />
            </button>
          </div>

          <button
            type="button"
            className="studio-dock-btn is-icon-only"
            data-testid="studio-tool-section"
            aria-label="Add section (S)"
            title="Add a section to group notes and structures on the canvas (S)"
            onClick={() => {
              setOpenFlyout("none");
              onInsertSection();
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect
                x="3"
                y="4"
                width="18"
                height="16"
                rx="3"
                strokeDasharray="3.5 2.5"
              />
              <line x1="3" y1="9" x2="21" y2="9" />
            </svg>
          </button>

          <span
            className="studio-dock-sep"
            role="separator"
            aria-orientation="vertical"
          />

          <button
            type="button"
            className="studio-dock-btn is-primary"
            data-testid="dsa-palette-toggle"
            aria-label={
              isPaletteOpen ? "Close insert menu" : "Insert DSA component (D)"
            }
            title="Insert DSA structures, notes & patterns (D)"
            aria-expanded={isPaletteOpen}
            onClick={() => {
              setOpenFlyout("none");
              onTogglePalette(!isPaletteOpen);
            }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>Insert</span>
          </button>

          <button
            type="button"
            className="studio-dock-btn"
            data-testid="dsa-var-panel-toggle"
            aria-label={
              isVarPanelOpen
                ? "Close trace panel"
                : "Open trace & variables (F)"
            }
            title="Variables, pointers & trace timeline (F)"
            aria-expanded={isVarPanelOpen}
            onClick={() => {
              setOpenFlyout("none");
              onToggleVarPanel(!isVarPanelOpen);
            }}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 19c1.5 0 2.5-1 3-3.5L10.5 7c.5-2.5 1.5-3.5 3-3.5" />
              <path d="M6 11h6" />
              <path d="M14 13l5 6" />
              <path d="M19 13l-5 6" />
            </svg>
            <span>Trace</span>
          </button>

          <button
            type="button"
            className="studio-dock-btn is-icon-only"
            data-testid="studio-more-tools"
            aria-label="More tools"
            aria-expanded={openFlyout === "more"}
            aria-pressed={activeToolType === "hand"}
            onClick={() =>
              setOpenFlyout(openFlyout === "more" ? "none" : "more")
            }
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <circle cx="5" cy="12" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="19" cy="12" r="2" />
            </svg>
          </button>
        </div>
      </div>
    </>
  );
};
