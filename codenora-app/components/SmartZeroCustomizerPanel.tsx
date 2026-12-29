/**
 * Cognora Customizer Panel Component
 *
 * True Liquid Glass Studio expanding from the side navbar.
 * Exposes all customizable features with exquisite typography and spatial balance.
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { newElementWith } from "@excalidraw/element";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  IconClose,
  IconPalette,
  IconTrash,
  IconLayers,
  IconDuplicate,
} from "./SmartZeroIcons";
import { SmartZeroPortal } from "../src/platform/ui/SmartZeroPortal";
import { SZ_LAYERS } from "../src/platform/constants/layers";
import { resolveDomOwnership } from "../src/platform/utils/domOwnership";
import { StyleTab } from "./customizer-panel/StyleTab";
import { ShapesTab } from "./customizer-panel/ShapesTab";
import { TextTab } from "./customizer-panel/TextTab";
import { CanvasTab } from "./customizer-panel/CanvasTab";

import type { DrawingToolType } from "./SmartZeroDrawingToolbar";
import type { CustomizerTab } from "./customizer-panel/constants";

import "./SmartZeroCustomizerPanel.scss";

export interface SmartZeroCustomizerPanelProps {
  excalidrawAPI?: ExcalidrawImperativeAPI | null;
  activeTool: string;
  onSelectTool: (tool: DrawingToolType) => void;
  onClose: () => void;
}

export type CognoraCustomizerPanelProps = SmartZeroCustomizerPanelProps;

export const SmartZeroCustomizerPanel: React.FC<SmartZeroCustomizerPanelProps> = ({
  excalidrawAPI,
  activeTool,
  onSelectTool,
  onClose,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [activeTab, setActiveTab] = useState<CustomizerTab>("style");
  const [panelBounds, setPanelBounds] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  }>({
    top: 76,
    left: 78,
    width: 320,
    maxHeight: 520,
  });

  // Canvas / Element synced state
  const [strokeColor, setStrokeColor] = useState("#1e1e1e");
  const [fillColor, setFillColor] = useState("transparent");
  const [fillStyle, setFillStyle] = useState<"solid" | "hachure" | "cross-hatch">("solid");
  const [strokeWidth, setStrokeWidth] = useState<number>(2);
  const [strokeStyle, setStrokeStyle] = useState<"solid" | "dashed" | "dotted">("solid");
  const [roughness, setRoughness] = useState<number>(1);
  const [roundness, setRoundness] = useState<"sharp" | "round">("round");
  const [opacity, setOpacity] = useState<number>(100);
  const [fontFamily, setFontFamily] = useState<number>(1);
  const [fontSize, setFontSize] = useState<number>(20);
  const [textAlign, setTextAlign] = useState<"left" | "center" | "right">("left");
  const [arrowType, setArrowType] = useState<"sharp" | "round" | "elbow">("round");
  const [gridEnabled, setGridEnabled] = useState(false);
  const [canvasBg, setCanvasBg] = useState("#f8fafc");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [selectedCount, setSelectedCount] = useState<number>(0);

  // Sync state from Excalidraw
  const syncState = useCallback(() => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
    const appState = excalidrawAPI.getAppState();
    const elements = excalidrawAPI.getSceneElements();

    if (appState) {
      if (appState.currentItemStrokeColor) setStrokeColor(appState.currentItemStrokeColor);
      if (appState.currentItemBackgroundColor) setFillColor(appState.currentItemBackgroundColor);
      if (appState.currentItemFillStyle) setFillStyle(appState.currentItemFillStyle as any);
      if ((appState as any).currentItemStrokeWidth) setStrokeWidth((appState as any).currentItemStrokeWidth);
      if (appState.currentItemStrokeStyle) setStrokeStyle(appState.currentItemStrokeStyle as any);
      if (typeof appState.currentItemRoughness === "number") setRoughness(appState.currentItemRoughness);
      if (appState.currentItemRoundness) setRoundness(appState.currentItemRoundness as any);
      if (typeof appState.currentItemOpacity === "number") setOpacity(appState.currentItemOpacity);
      if (appState.currentItemFontFamily) setFontFamily(appState.currentItemFontFamily);
      if (appState.currentItemFontSize) setFontSize(appState.currentItemFontSize);
      if (appState.currentItemTextAlign) setTextAlign(appState.currentItemTextAlign as any);
      if (appState.currentItemArrowType) setArrowType(appState.currentItemArrowType as any);
      if (appState.viewBackgroundColor) setCanvasBg(appState.viewBackgroundColor);
      if (appState.theme) setTheme(appState.theme);
      setGridEnabled(Boolean(appState.gridSize));

      const selectedIds = appState.selectedElementIds || {};
      const count = Object.values(selectedIds).filter(Boolean).length;
      setSelectedCount(count);

      // If elements are selected, sync properties from first selected element
      if (count > 0) {
        const firstSelected = elements.find((el) => selectedIds[el.id]);
        if (firstSelected) {
          if (firstSelected.strokeColor) setStrokeColor(firstSelected.strokeColor);
          if (firstSelected.backgroundColor) setFillColor(firstSelected.backgroundColor);
          if (firstSelected.fillStyle) setFillStyle(firstSelected.fillStyle as any);
          if (firstSelected.strokeWidth) setStrokeWidth(firstSelected.strokeWidth);
          if (firstSelected.strokeStyle) setStrokeStyle(firstSelected.strokeStyle as any);
          if (typeof firstSelected.roughness === "number") setRoughness(firstSelected.roughness);
          if (typeof firstSelected.opacity === "number") setOpacity(firstSelected.opacity);
        }
      }
    }
  }, [excalidrawAPI]);

  useEffect(() => {
    syncState();
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
    const unsub = excalidrawAPI.onChange(() => {
      syncState();
    });
    return () => {
      unsub();
    };
  }, [excalidrawAPI, syncState]);

  // Dynamic viewport and bottom-control boundary positioning
  useEffect(() => {
    const { doc, win } = resolveDomOwnership(panelRef.current);
    if (!doc || !win) return;

    const updateLayoutBounds = () => {
      const vw = win.innerWidth || 1280;
      const vh = win.innerHeight || 800;

      const toolbarEl = doc.querySelector(".cognora-drawing-toolbar") as HTMLElement | null;
      const headerEl = doc.querySelector(
        '[data-testid="app-shell-navbar"], .cognora-header',
      ) as HTMLElement | null;
      const pagesEl = doc.querySelector(".whiteboard-pages-bar-container") as HTMLElement | null;
      const zoomEl = doc.querySelector(".cognora-zoom-controls") as HTMLElement | null;

      const toolbarRect = toolbarEl?.getBoundingClientRect();
      const headerRect = headerEl?.getBoundingClientRect();
      const pagesRect = pagesEl?.getBoundingClientRect();
      const zoomRect = zoomEl?.getBoundingClientRect();

      const width = Math.min(320, Math.max(240, vw - 24));
      const minTop =
        headerRect && headerRect.height > 0 ? Math.round(headerRect.bottom + 10) : 16;
      const top = Math.max(
        minTop,
        toolbarRect && toolbarRect.height > 0 ? Math.round(toolbarRect.top) : 76,
      );

      const rawLeft =
        toolbarRect && toolbarRect.width > 0 ? Math.round(toolbarRect.right + 12) : 78;
      const left = Math.max(12, Math.min(rawLeft, vw - width - 12));

      let bottomLimit = vh - 16;
      if (pagesRect && pagesRect.height > 0 && pagesRect.left < left + width) {
        bottomLimit = Math.min(bottomLimit, Math.round(pagesRect.top - 12));
      }
      if (zoomRect && zoomRect.height > 0 && zoomRect.left < left + width) {
        bottomLimit = Math.min(bottomLimit, Math.round(zoomRect.top - 12));
      }

      const maxHeight = Math.max(220, bottomLimit - top);
      setPanelBounds({ top, left, width, maxHeight });
    };

    updateLayoutBounds();
    win.addEventListener("resize", updateLayoutBounds);
    win.addEventListener("scroll", updateLayoutBounds, true);
    return () => {
      win.removeEventListener("resize", updateLayoutBounds);
      win.removeEventListener("scroll", updateLayoutBounds, true);
    };
  }, [selectedCount, activeTab]);

  // Click outside and Escape handling using app.ownerDocument / ownerWindow per user rules
  useEffect(() => {
    const { doc, win } = resolveDomOwnership(panelRef.current);
    if (!doc || !win) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement;
        if (target.closest(".cognora-drawing-toolbar")) return;
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    doc.addEventListener("pointerdown", handlePointerDown);
    win.addEventListener("keydown", handleKeyDown);
    return () => {
      doc.removeEventListener("pointerdown", handlePointerDown);
      win.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  // Helper to mutate scene properties with undo capture
  const applyProperty = useCallback(
    (
      propKey: string,
      propValue: any,
      appStateKey: string,
      actionName?: string,
    ) => {
      if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
      const appState = excalidrawAPI.getAppState();
      const elements = excalidrawAPI.getSceneElements();
      const selectedIds = appState.selectedElementIds || {};
      const hasSelection = Object.values(selectedIds).some(Boolean);

      let updatedElements = elements;
      if (hasSelection) {
        updatedElements = elements.map((el) => {
          if (selectedIds[el.id]) {
            if (propKey === "roundness") {
              const roundnessVal =
                propValue === "round" ? { type: 3 } : null;
              return newElementWith(el, { roundness: roundnessVal as any });
            }
            return newElementWith(el, { [propKey]: propValue });
          }
          return el;
        });
      }

      excalidrawAPI.updateScene({
        elements: updatedElements,
        appState: {
          [appStateKey]: propValue,
        } as any,
      });

      const app = (excalidrawAPI as any).app;
      if (app && app.actionManager && actionName && app.actionManager.actions[actionName]) {
        try {
          app.actionManager.executeAction(
            app.actionManager.actions[actionName],
            "api",
            { [appStateKey]: propValue },
          );
        } catch {
          // Handled
        }
      }
    },
    [excalidrawAPI],
  );

  // Property handlers
  const handleStrokeColorChange = (color: string) => {
    setStrokeColor(color);
    applyProperty("strokeColor", color, "currentItemStrokeColor", "changeStrokeColor");
  };

  const handleFillColorChange = (color: string) => {
    setFillColor(color);
    applyProperty("backgroundColor", color, "currentItemBackgroundColor", "changeBackgroundColor");
  };

  const handleFillStyleChange = (style: "solid" | "hachure" | "cross-hatch") => {
    setFillStyle(style);
    applyProperty("fillStyle", style, "currentItemFillStyle", "changeFillStyle");
  };

  const handleStrokeWidthChange = (width: number) => {
    setStrokeWidth(width);
    applyProperty("strokeWidth", width, "currentItemStrokeWidth", "changeStrokeWidth");
  };

  const handleStrokeStyleChange = (style: "solid" | "dashed" | "dotted") => {
    setStrokeStyle(style);
    applyProperty("strokeStyle", style, "currentItemStrokeStyle", "changeStrokeStyle");
  };

  const handleRoughnessChange = (rough: number) => {
    setRoughness(rough);
    applyProperty("roughness", rough, "currentItemRoughness", "changeSloppiness");
  };

  const handleRoundnessChange = (round: "sharp" | "round") => {
    setRoundness(round);
    applyProperty("roundness", round, "currentItemRoundness", "changeRoundness");
  };

  const handleOpacityChange = (val: number) => {
    setOpacity(val);
    applyProperty("opacity", val, "currentItemOpacity", "changeOpacity");
  };

  const handleFontFamilyChange = (fam: number) => {
    setFontFamily(fam);
    applyProperty("fontFamily", fam, "currentItemFontFamily", "changeFontFamily");
  };

  const handleFontSizeChange = (size: number) => {
    setFontSize(size);
    applyProperty("fontSize", size, "currentItemFontSize", "changeFontSize");
  };

  const handleTextAlignChange = (align: "left" | "center" | "right") => {
    setTextAlign(align);
    applyProperty("textAlign", align, "currentItemTextAlign", "changeTextAlign");
  };

  const handleArrowTypeChange = (type: "sharp" | "round" | "elbow") => {
    setArrowType(type);
    applyProperty("arrowType", type, "currentItemArrowType", "changeArrowType");
  };

  const handleToggleGrid = () => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
    const next = !gridEnabled;
    setGridEnabled(next);
    excalidrawAPI.updateScene({
      appState: {
        gridSize: next ? 20 : null,
      } as any,
    });
  };

  const handleCanvasBgChange = (color: string) => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
    setCanvasBg(color);
    excalidrawAPI.updateScene({
      appState: {
        viewBackgroundColor: color,
      },
    });
  };

  const handleToggleTheme = () => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    excalidrawAPI.updateScene({
      appState: {
        theme: next,
      },
    });
  };

  const executeExcalidrawAction = (actionName: string) => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
    const app = (excalidrawAPI as any).app;
    if (app && app.actionManager && app.actionManager.actions[actionName]) {
      app.actionManager.executeAction(app.actionManager.actions[actionName], "api");
    }
  };

  const { doc, win } = resolveDomOwnership(panelRef.current);

  const panelNode = (
    <div
      ref={panelRef}
      className="cognora-customizer-panel sz-glass-elevated"
      data-purpose="canvas-customizer-studio"
      role="dialog"
      aria-label="Canvas and Tool Customization Studio"
      style={{
        position: "fixed",
        top: `${panelBounds.top}px`,
        left: `${panelBounds.left}px`,
        width: `${panelBounds.width}px`,
        maxHeight: `${panelBounds.maxHeight}px`,
        zIndex: SZ_LAYERS.PANELS,
        pointerEvents: "auto",
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="cognora-customizer-panel__header">
        <div className="cognora-customizer-panel__title-wrap">
          <IconPalette size={16} color="var(--cognora-accent, #2563eb)" />
          <h3 className="cognora-customizer-panel__title">Canvas Studio</h3>
        </div>
        <button
          type="button"
          className="cognora-customizer-panel__close-btn"
          onClick={onClose}
          title="Close (Esc)"
          aria-label="Close Studio"
        >
          <IconClose size={13} />
        </button>
      </div>

      {/* Contextual Selection Glass Banner */}
      {selectedCount > 0 && (
        <div className="cognora-customizer-panel__selection-banner">
          <div className="cognora-customizer-panel__selection-info">
            <span className="selection-dot" />
            <span>{selectedCount} {selectedCount === 1 ? "element" : "elements"} selected</span>
          </div>
          <div className="cognora-customizer-panel__selection-actions">
            <button
              type="button"
              title="Bring to Front"
              onClick={() => executeExcalidrawAction("bringToFront")}
            >
              <IconLayers size={13} />
            </button>
            <button
              type="button"
              title="Send to Back"
              onClick={() => executeExcalidrawAction("sendToBack")}
            >
              <IconLayers size={13} style={{ transform: "rotate(180deg)" }} />
            </button>
            <button
              type="button"
              title="Duplicate"
              onClick={() => executeExcalidrawAction("duplicateSelection")}
            >
              <IconDuplicate size={13} />
            </button>
            <button
              type="button"
              className="danger"
              title="Delete"
              onClick={() => executeExcalidrawAction("deleteSelectedElements")}
            >
              <IconTrash size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="cognora-customizer-panel__tabs" role="tablist">
        <button
          type="button"
          className={`cognora-customizer-panel__tab-btn ${
            activeTab === "style" ? "active" : ""
          }`}
          onClick={() => setActiveTab("style")}
        >
          Style
        </button>
        <button
          type="button"
          className={`cognora-customizer-panel__tab-btn ${
            activeTab === "shapes" ? "active" : ""
          }`}
          onClick={() => setActiveTab("shapes")}
        >
          Shapes
        </button>
        <button
          type="button"
          className={`cognora-customizer-panel__tab-btn ${
            activeTab === "text" ? "active" : ""
          }`}
          onClick={() => setActiveTab("text")}
        >
          Typography
        </button>
        <button
          type="button"
          className={`cognora-customizer-panel__tab-btn ${
            activeTab === "canvas" ? "active" : ""
          }`}
          onClick={() => setActiveTab("canvas")}
        >
          Canvas
        </button>
      </div>

      {/* Tab Content */}
      <div className="cognora-customizer-panel__content">
        {/* ============================================================== */}
        {/* TAB 1: STYLE */}
        {/* ============================================================== */}
        {activeTab === "style" && (
          <StyleTab
            strokeColor={strokeColor}
            fillColor={fillColor}
            fillStyle={fillStyle}
            strokeWidth={strokeWidth}
            strokeStyle={strokeStyle}
            roughness={roughness}
            roundness={roundness}
            opacity={opacity}
            onStrokeColorChange={handleStrokeColorChange}
            onFillColorChange={handleFillColorChange}
            onFillStyleChange={handleFillStyleChange}
            onStrokeWidthChange={handleStrokeWidthChange}
            onStrokeStyleChange={handleStrokeStyleChange}
            onRoughnessChange={handleRoughnessChange}
            onRoundnessChange={handleRoundnessChange}
            onOpacityChange={handleOpacityChange}
          />
        )}

        {/* ============================================================== */}
        {/* TAB 2: SHAPES & TOOLS */}
        {/* ============================================================== */}
        {activeTab === "shapes" && (
          <ShapesTab
            activeTool={activeTool}
            arrowType={arrowType}
            onSelectTool={onSelectTool}
            onClose={onClose}
            onArrowTypeChange={handleArrowTypeChange}
          />
        )}

        {/* ============================================================== */}
        {/* TAB 3: TYPOGRAPHY */}
        {/* ============================================================== */}
        {activeTab === "text" && (
          <TextTab
            fontFamily={fontFamily}
            fontSize={fontSize}
            textAlign={textAlign}
            onFontFamilyChange={handleFontFamilyChange}
            onFontSizeChange={handleFontSizeChange}
            onTextAlignChange={handleTextAlignChange}
          />
        )}

        {/* ============================================================== */}
        {/* TAB 4: CANVAS */}
        {/* ============================================================== */}
        {activeTab === "canvas" && (
          <CanvasTab
            canvasBg={canvasBg}
            gridEnabled={gridEnabled}
            theme={theme}
            excalidrawAPI={excalidrawAPI}
            onCanvasBgChange={handleCanvasBgChange}
            onToggleGrid={handleToggleGrid}
            onToggleTheme={handleToggleTheme}
            onClose={onClose}
          />
        )}
      </div>
    </div>
  );

  return (
    <SmartZeroPortal ownerDocument={doc} ownerWindow={win}>
      {panelNode}
    </SmartZeroPortal>
  );
};

export const CognoraCustomizerPanel = SmartZeroCustomizerPanel;
export default SmartZeroCustomizerPanel;
