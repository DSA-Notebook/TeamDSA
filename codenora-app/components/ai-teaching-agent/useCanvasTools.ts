import { useCallback, useEffect } from "react";
import type React from "react";

import { CaptureUpdateAction } from "@excalidraw/element";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { insertVisualElementToCanvas } from "../../ai/visual-elements/canvas-element-inserter";
import {
  groupElements,
  ungroupElements,
  alignElements,
  distributeElements,
  reorderLayers,
  setElementsLocked,
  duplicateElements,
  deleteElements,
} from "../../ai/canvas-manipulation/canvas-manipulation-engine";
import {
  applyZoomToFit,
  applyZoomToSelection,
  resetCanvasViewport,
} from "../../ai/canvas-performance/viewport-and-scalability";
import { balanceElementPositions } from "../../ai/layout-engine";

import type { DrawingToolType } from "../SmartZeroDrawingToolbar";

export interface UseCanvasToolsParams {
  excalidrawAPI: ExcalidrawImperativeAPI;
  rootContainerRef: React.RefObject<HTMLDivElement | null>;
  getOwnerDoc: () => Document;
  setActiveCanvasTool: React.Dispatch<React.SetStateAction<string>>;
  setIsToolsPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPalettePresentationMode: React.Dispatch<
    React.SetStateAction<"bottom-drawer" | "centered">
  >;
  setViewportVersion: React.Dispatch<React.SetStateAction<number>>;
  setZoomValue: React.Dispatch<React.SetStateAction<number>>;
}

export function useCanvasTools({
  excalidrawAPI,
  rootContainerRef,
  getOwnerDoc,
  setActiveCanvasTool,
  setIsToolsPaletteOpen,
  setPalettePresentationMode,
  setViewportVersion,
  setZoomValue,
}: UseCanvasToolsParams) {
const handleSelectTool = (tool: DrawingToolType) => {
  setActiveCanvasTool(tool);
  if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
    return;
  }

  switch (tool) {
    case "selection":
      excalidrawAPI.setActiveTool({ type: "selection" });
      break;
    case "hand":
      excalidrawAPI.setActiveTool({ type: "hand" });
      break;
    case "rectangle":
      excalidrawAPI.setActiveTool({ type: "rectangle" });
      break;
    case "ellipse":
      excalidrawAPI.setActiveTool({ type: "ellipse" });
      break;
    case "arrow":
      excalidrawAPI.setActiveTool({ type: "arrow" });
      break;
    case "freedraw":
      excalidrawAPI.setActiveTool({ type: "freedraw" });
      break;
    case "text":
      excalidrawAPI.setActiveTool({ type: "text" });
      break;
    case "image":
      excalidrawAPI.setActiveTool({ type: "image" });
      break;
    case "diamond":
      excalidrawAPI.setActiveTool({ type: "diamond" });
      break;
    case "line":
      excalidrawAPI.setActiveTool({ type: "line" });
      break;
    case "eraser":
      excalidrawAPI.setActiveTool({ type: "eraser" });
      break;
    case "frame":
      excalidrawAPI.setActiveTool({ type: "frame" });
      break;
    case "laser":
      excalidrawAPI.setActiveTool({ type: "laser" });
      break;
  }
};

const handlePaletteSelectCanvasTool = (
  tool: DrawingToolType | "diamond" | "line" | "eraser" | "frame",
) => {
  setIsToolsPaletteOpen(false);
  if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
    return;
  }

  if (
    tool === "selection" ||
    tool === "hand" ||
    tool === "rectangle" ||
    tool === "ellipse" ||
    tool === "arrow" ||
    tool === "freedraw" ||
    tool === "text" ||
    tool === "image"
  ) {
    handleSelectTool(tool);
  } else {
    setActiveCanvasTool(tool);
    excalidrawAPI.setActiveTool({ type: tool as any });
  }
};

const handleInsertVisualElement = useCallback(
  (elementType: string, coords?: { x: number; y: number }) => {
    setIsToolsPaletteOpen(false);
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
      return;
    }
    insertVisualElementToCanvas(excalidrawAPI, elementType, coords);
    excalidrawAPI.setActiveTool({ type: "selection" });
  },
  [excalidrawAPI],
);

const handleAutoAlign = () => {
  if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
    return;
  }
  const elements = excalidrawAPI.getSceneElements();
  if (!elements || elements.length === 0) {
    return;
  }
  const positions = balanceElementPositions(
    elements.map((el) => ({
      id: el.id,
      x: el.x,
      y: el.y,
      width: el.width,
      height: el.height,
    })),
  );
  const updated = elements.map((el) => {
    const pos = positions.get(el.id);
    return pos ? { ...el, x: pos.x, y: pos.y } : el;
  });
  excalidrawAPI.updateScene({
    elements: updated as any,
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  setViewportVersion((v) => v + 1);
};

const handleUndo = () => {
  if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
    return;
  }
  const app = (excalidrawAPI as any).app;
  if (app?.actionManager?.actions?.undo) {
    app.actionManager.executeAction(app.actionManager.actions.undo, "ui");
    return;
  }
  const doc = getOwnerDoc();
  const event = new KeyboardEvent("keydown", {
    key: "z",
    code: "KeyZ",
    ctrlKey: true,
    bubbles: true,
  });
  const target = doc.querySelector(".excalidraw-container") || doc.body;
  target.dispatchEvent(event);
};

const handleRedo = () => {
  if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
    return;
  }
  const app = (excalidrawAPI as any).app;
  if (app?.actionManager?.actions?.redo) {
    app.actionManager.executeAction(app.actionManager.actions.redo, "ui");
    return;
  }
  const doc = getOwnerDoc();
  const event = new KeyboardEvent("keydown", {
    key: "y",
    code: "KeyY",
    ctrlKey: true,
    bubbles: true,
  });
  const target = doc.querySelector(".excalidraw-container") || doc.body;
  target.dispatchEvent(event);
};

const handleCanvasManipulation = useCallback(
  (action: string) => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
    const elements = excalidrawAPI.getSceneElements();
    const appState = excalidrawAPI.getAppState();
    const selectedIds = appState?.selectedElementIds || {};
    let nextElements: readonly any[] = elements;
    let nextSelected = selectedIds;

    switch (action) {
      case "group":
        nextElements = groupElements(elements, selectedIds).elements;
        break;
      case "ungroup":
        nextElements = ungroupElements(elements, selectedIds);
        break;
      case "duplicate": {
        const dup = duplicateElements(elements, selectedIds);
        nextElements = dup.elements;
        if (dup.duplicatedIds.length > 0) {
          nextSelected = Object.fromEntries(dup.duplicatedIds.map((id) => [id, true]));
        }
        break;
      }
      case "delete":
        nextElements = deleteElements(elements, selectedIds);
        nextSelected = {};
        break;
      case "lock":
        nextElements = setElementsLocked(elements, selectedIds, true);
        break;
      case "unlock":
        nextElements = setElementsLocked(elements, selectedIds, false);
        break;
      case "bring_forward":
      case "send_backward":
      case "bring_to_front":
      case "send_to_back":
        nextElements = reorderLayers(elements, selectedIds, action);
        break;
      case "align_left":
        nextElements = alignElements(elements, selectedIds, "left");
        break;
      case "align_center_x":
        nextElements = alignElements(elements, selectedIds, "center_x");
        break;
      case "align_right":
        nextElements = alignElements(elements, selectedIds, "right");
        break;
      case "align_top":
        nextElements = alignElements(elements, selectedIds, "top");
        break;
      case "align_bottom":
        nextElements = alignElements(elements, selectedIds, "bottom");
        break;
      case "distribute_horizontal":
        nextElements = distributeElements(elements, selectedIds, "horizontal");
        break;
      case "distribute_vertical":
        nextElements = distributeElements(elements, selectedIds, "vertical");
        break;
      default:
        return;
    }

    excalidrawAPI.updateScene({
      elements: nextElements as any,
      appState: { selectedElementIds: nextSelected },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  },
  [excalidrawAPI],
);

// Global shortcut: Cmd/Ctrl+K opens centered command palette + Phase V manipulation shortcuts
useEffect(() => {
  const doc =
    rootContainerRef.current?.ownerDocument ||
    (typeof document !== "undefined" ? document : null);
  if (!doc) return;

  const handlePaletteKey = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    const isEditingText =
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable);

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      setPalettePresentationMode("centered");
      setIsToolsPaletteOpen((prev) => !prev);
      return;
    }

    if (isEditingText) return;

    if (e.shiftKey && !e.ctrlKey && !e.metaKey && e.key === "!") {
      e.preventDefault();
      applyZoomToFit(excalidrawAPI);
      return;
    }
    if (e.shiftKey && !e.ctrlKey && !e.metaKey && e.key === "@") {
      e.preventDefault();
      applyZoomToSelection(excalidrawAPI);
      return;
    }

    if (!(e.metaKey || e.ctrlKey)) return;

    const k = e.key.toLowerCase();
    if (k === "0") {
      e.preventDefault();
      resetCanvasViewport(excalidrawAPI);
      setZoomValue(1);
    } else if (k === "g" && e.shiftKey) {
      e.preventDefault();
      handleCanvasManipulation("ungroup");
    } else if (k === "g") {
      e.preventDefault();
      handleCanvasManipulation("group");
    } else if (k === "d") {
      e.preventDefault();
      handleCanvasManipulation("duplicate");
    } else if (k === "l") {
      e.preventDefault();
      handleCanvasManipulation("lock");
    } else if (e.key === "]") {
      e.preventDefault();
      handleCanvasManipulation("bring_forward");
    } else if (e.key === "[") {
      e.preventDefault();
      handleCanvasManipulation("send_backward");
    }
  };

  doc.addEventListener("keydown", handlePaletteKey);
  return () => doc.removeEventListener("keydown", handlePaletteKey);
}, [handleCanvasManipulation]);

const handleZoomIn = () => {
  if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
    return;
  }
  const appState = excalidrawAPI.getAppState();
  const currentZoom = appState.zoom.value;
  const newZoom = Math.min(currentZoom * 1.25, 5);
  excalidrawAPI.updateScene({
    appState: { ...appState, zoom: { value: newZoom as any } },
  });
  setZoomValue(newZoom);
};

const handleZoomOut = () => {
  if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
    return;
  }
  const appState = excalidrawAPI.getAppState();
  const currentZoom = appState.zoom.value;
  const newZoom = Math.max(currentZoom / 1.25, 0.1);
  excalidrawAPI.updateScene({
    appState: { ...appState, zoom: { value: newZoom as any } },
  });
  setZoomValue(newZoom);
};

const handleResetZoom = () => {
  if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
    return;
  }
  const appState = excalidrawAPI.getAppState();
  excalidrawAPI.updateScene({
    appState: { ...appState, zoom: { value: 1 as any } },
  });
  setZoomValue(1);
};

const handleToggleFullscreen = () => {
  const doc = getOwnerDoc();
  if (!doc.fullscreenElement) {
    doc.documentElement.requestFullscreen?.();
  } else {
    doc.exitFullscreen?.();
  }
};

  return {
    handleSelectTool,
    handlePaletteSelectCanvasTool,
    handleInsertVisualElement,
    handleAutoAlign,
    handleUndo,
    handleRedo,
    handleCanvasManipulation,
    handleZoomIn,
    handleZoomOut,
    handleResetZoom,
    handleToggleFullscreen,
  };
}
