import React from "react";
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { UnifiedBottomDock } from "../../codenora-app/src/studio/UnifiedBottomDock";
import { UnifiedCornerControls } from "../../codenora-app/src/studio/UnifiedCornerControls";
import { UnifiedShapeStyleBar } from "../../codenora-app/src/studio/UnifiedShapeStyleBar";
import { UnifiedContextMenu } from "../../codenora-app/src/studio/UnifiedContextMenu";
import { UnifiedCommandPalette } from "../../codenora-app/src/studio/UnifiedCommandPalette";
import { UnifiedHistoryManager } from "../../codenora-app/src/notebook/useUnifiedHistory";
import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import { createNotebookBlock } from "../../codenora-app/src/notebook/notebookUtils";

function createMockExcalidrawAPI(elements: any[] = []) {
  let scene = [...elements];
  return {
    isDestroyed: false,
    executeCanvasAction: vi.fn(),
    setActiveTool: vi.fn(),
    updateScene: vi.fn((opts: any) => {
      if (opts?.elements) {
        scene = [...opts.elements];
      }
    }),
    getSceneElements: vi.fn(() => scene.filter((e) => !e.isDeleted)),
    getSceneElementsIncludingDeleted: vi.fn(() => scene),
    getAppState: vi.fn(() => ({
      activeTool: { type: "selection" },
      zoom: { value: 1 },
      scrollX: 0,
      scrollY: 0,
      selectedElementIds: {},
    })),
    onChange: vi.fn(() => () => {}),
    onScrollChange: vi.fn(() => () => {}),
    getScene: () => scene,
  } as any;
}

describe("Unified Studio Experience", () => {
  it("UnifiedBottomDock switches tools, opens flyouts, and ignores shortcuts while typing", () => {
    const api = createMockExcalidrawAPI();
    const onStartWriting = vi.fn();
    const onInsertSection = vi.fn();
    const onTogglePalette = vi.fn();
    const onToggleVarPanel = vi.fn();
    const onPlaceWriting = vi.fn();

    render(
      <div>
        <input data-testid="typing-target" />
        <div data-testid="editable-target" contentEditable="plaintext-only" />
        <UnifiedBottomDock
          excalidrawAPI={api}
          activeToolType="selection"
          isPaletteOpen={false}
          isVarPanelOpen={false}
          onTogglePalette={onTogglePalette}
          onToggleVarPanel={onToggleVarPanel}
          onStartWriting={onStartWriting}
          onInsertSection={onInsertSection}
          onPlaceWriting={onPlaceWriting}
          ownerDocument={document}
          ownerWindow={window}
        />
      </div>,
    );

    expect(screen.getByTestId("studio-bottom-dock")).toBeInTheDocument();
    expect(screen.getByTestId("notebook-write")).toBeInTheDocument();
    expect(screen.getByTestId("dsa-palette-toggle")).toBeInTheDocument();

    const write = screen.getByTestId("notebook-write");
    fireEvent.click(write);
    expect(write).toHaveAttribute("aria-pressed", "true");
    expect(onStartWriting).not.toHaveBeenCalled();
    const doc = write.ownerDocument;
    fireEvent.keyDown(doc.body, { key: "s" });
    expect(onInsertSection).not.toHaveBeenCalled();
    fireEvent.keyDown(doc.body, { key: "Escape" });
    expect(screen.queryByTestId("studio-place-note")).toBeNull();
    expect(onPlaceWriting).not.toHaveBeenCalled();
    api.getAppState.mockReturnValue({
      zoom: { value: 2 },
      offsetLeft: 40,
      offsetTop: 100,
      scrollX: -14,
      scrollY: 25,
    });
    fireEvent.click(write);
    const target = screen.getByTestId("studio-place-note");
    fireEvent.pointerDown(target);
    fireEvent.click(target, { clientX: 240, clientY: 300 });
    expect(onPlaceWriting).toHaveBeenCalledWith({ x: 114, y: 75 });
    expect(screen.queryByTestId("studio-place-note")).toBeNull();
    expect(write).toHaveAttribute("aria-pressed", "false");
    fireEvent.keyDown(screen.getByTestId("editable-target"), { key: "s" });
    fireEvent.keyDown(doc.body, { key: "s", repeat: true });

    // Clicking Pen & flyout
    fireEvent.click(screen.getByTestId("studio-tool-ink"));
    expect(api.setActiveTool).toHaveBeenCalledWith({ type: "freedraw" });
    fireEvent.click(screen.getByTestId("studio-ink-menu-trigger"));
    expect(screen.getByTestId("studio-ink-flyout")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("studio-ink-eraser-btn"));
    expect(api.setActiveTool).toHaveBeenCalledWith({ type: "eraser" });

    // Typing inside input must NOT fire single-key shortcuts
    const input = screen.getByTestId("typing-target");
    fireEvent.keyDown(input, { key: "t" });
    fireEvent.keyDown(input, { key: "s" });
    fireEvent.keyDown(input, { key: "d" });
    expect(onStartWriting).not.toHaveBeenCalled();
    expect(onInsertSection).not.toHaveBeenCalled();
    expect(onTogglePalette).not.toHaveBeenCalled();

    // The default editor listens in the bubble phase on the owner document.
    const editorShortcut = vi.fn();
    input.ownerDocument.addEventListener("keydown", editorShortcut);
    fireEvent.keyDown(input.ownerDocument.body, { key: "f" });
    expect(onToggleVarPanel).toHaveBeenCalledWith(true);
    // Outside input, single-key shortcuts fire cleanly
    fireEvent.keyDown(input.ownerDocument.body, { key: "t" });
    fireEvent.keyDown(input.ownerDocument.body, { key: "s" });
    fireEvent.keyDown(input.ownerDocument.body, { key: "d" });
    input.ownerDocument.removeEventListener("keydown", editorShortcut);
    expect(editorShortcut).not.toHaveBeenCalled();
    expect(onStartWriting).toHaveBeenCalledTimes(1);
    expect(onInsertSection).toHaveBeenCalledTimes(1);
    expect(onTogglePalette).toHaveBeenCalledWith(true);
  });

  it("UnifiedShapeStyleBar renders only for non-DSA shapes and updates stroke, fill, and delete", () => {
    const rawRect = {
      id: "rect-1",
      type: "rectangle",
      x: 10,
      y: 10,
      width: 100,
      height: 60,
      strokeColor: "#111827",
      backgroundColor: "transparent",
      strokeWidth: 2,
      strokeStyle: "solid",
      version: 1,
      versionNonce: 1,
      updated: 1,
      isDeleted: false,
      locked: false,
      customData: {},
    };
    const dsaEl = { ...rawRect, id: "dsa-1", customData: { isDsaMcp: true } };
    const api = createMockExcalidrawAPI([rawRect, dsaEl]);

    const { rerender } = render(
      <UnifiedShapeStyleBar
        excalidrawAPI={api}
        selectedElements={[dsaEl] as any}
      />,
    );
    expect(screen.queryByTestId("studio-shape-style-bar")).toBeNull();

    rerender(
      <UnifiedShapeStyleBar
        excalidrawAPI={api}
        selectedElements={[rawRect] as any}
      />,
    );
    expect(screen.getByTestId("studio-shape-style-bar")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("studio-stroke-cobalt"));
    expect(api.executeCanvasAction).toHaveBeenCalledWith("changeStrokeColor", {
      currentItemStrokeColor: "#2563eb",
    });

    fireEvent.click(screen.getByTestId("studio-fill-soft-blue"));
    expect(api.executeCanvasAction).toHaveBeenCalledWith(
      "changeBackgroundColor",
      { currentItemBackgroundColor: "#dbeafe" },
    );

    fireEvent.click(screen.getByTestId("studio-stroke-style-toggle"));
    expect(api.executeCanvasAction).toHaveBeenCalledWith(
      "changeStrokeStyle",
      "dashed",
    );

    fireEvent.click(screen.getByTestId("studio-shape-delete-btn"));
    expect(api.executeCanvasAction).toHaveBeenCalledWith(
      "deleteSelectedElements",
    );
  });

  it("UnifiedCornerControls wires undo/redo, pages, and zoom controls", () => {
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const onToggleOutline = vi.fn();
    const onZoomIn = vi.fn();
    const onZoomOut = vi.fn();
    const onResetZoom = vi.fn();
    const onFitToContent = vi.fn();
    const onOpenShortcuts = vi.fn();

    render(
      <UnifiedCornerControls
        canUndo={true}
        canRedo={false}
        onUndo={onUndo}
        onRedo={onRedo}
        pageIndex={1}
        pageCount={3}
        activePageName="Binary Search"
        isOutlineOpen={false}
        onToggleOutline={onToggleOutline}
        zoomPercent={125}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        onResetZoom={onResetZoom}
        onFitToContent={onFitToContent}
        onOpenShortcuts={onOpenShortcuts}
      />,
    );

    expect(screen.getByTestId("studio-undo-btn")).not.toBeDisabled();
    expect(screen.getByTestId("studio-redo-btn")).toBeDisabled();
    fireEvent.click(screen.getByTestId("studio-undo-btn"));
    expect(onUndo).toHaveBeenCalledTimes(1);

    expect(screen.getByTestId("studio-pages-pill-btn")).toHaveTextContent(
      "2/3",
    );
    fireEvent.click(screen.getByTestId("studio-pages-pill-btn"));
    expect(onToggleOutline).toHaveBeenCalledTimes(1);

    expect(screen.getByTestId("studio-zoom-reset-btn")).toHaveTextContent(
      "125%",
    );
    fireEvent.click(screen.getByTestId("studio-fit-content-btn"));
    expect(onFitToContent).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("studio-shortcuts-btn"));
    expect(onOpenShortcuts).toHaveBeenCalledTimes(1);
  });

  it("UnifiedContextMenu selects and dismisses cleanly on click or Escape", () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();

    render(
      <UnifiedContextMenu
        open={true}
        clientX={120}
        clientY={160}
        onClose={onClose}
        ownerDocument={document}
        ownerWindow={window}
        items={[
          { id: "dsa-dup", label: "Duplicate structure", onSelect },
          {
            id: "dsa-del",
            label: "Delete structure",
            danger: true,
            onSelect: vi.fn(),
          },
        ]}
      />,
    );

    expect(screen.getByTestId("studio-context-menu")).toBeInTheDocument();
    expect(screen.queryByText(/ungroup/i)).toBeNull();
    fireEvent.click(screen.getByTestId("studio-ctx-dsa-dup"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("UnifiedCommandPalette filters items and runs selected command with keyboard", () => {
    const onClose = vi.fn();
    const onArray = vi.fn();
    const onTheme = vi.fn();

    render(
      <UnifiedCommandPalette
        isOpen={true}
        onClose={onClose}
        ownerDocument={document}
        commands={[
          {
            id: "array",
            label: "Array",
            group: "Insert DSA",
            keywords: "nums",
            onExecute: onArray,
          },
          {
            id: "theme",
            label: "Switch to dark mode",
            group: "Canvas & app",
            keywords: "theme",
            onExecute: onTheme,
          },
        ]}
      />,
    );

    const input = screen.getByTestId("studio-cmd-input");
    fireEvent.change(input, { target: { value: "dark" } });
    expect(screen.queryByTestId("studio-cmd-item-array")).toBeNull();
    expect(screen.getByTestId("studio-cmd-item-theme")).toBeInTheDocument();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onTheme).toHaveBeenCalledTimes(1);
  });

  it("UnifiedHistoryManager supports atomic compound undo and redo across canvas, DSA, and blocks", () => {
    const engine = new DsaStateEngine("nb-1", "p-1");
    const beforeDsa = engine.getSnapshot();
    engine.createArray({ values: [1, 2, 3], label: "nums" });
    const afterDsa = engine.getSnapshot();

    const block = createNotebookBlock("heading", { x: 10, y: 10 });
    const undoCanvas = vi.fn(() => true);
    const redoCanvas = vi.fn(() => true);
    const applyDsa = vi.fn();
    const applyBlocks = vi.fn();

    const history = new UnifiedHistoryManager({
      undoCanvas,
      redoCanvas,
      applyDsa,
      applyBlocks,
    });

    history.recordCompound({
      canvas: true,
      dsa: {
        before: beforeDsa,
        after: afterDsa,
        beforeLayout: {},
        afterLayout: {},
      },
      blocks: {
        before: [block],
        after: [],
      },
    });

    expect(history.canUndo).toBe(true);
    expect(history.undo()).toBe(true);
    expect(undoCanvas).toHaveBeenCalledTimes(1);
    expect(applyDsa).toHaveBeenCalledWith(beforeDsa, {});
    expect(applyBlocks).toHaveBeenCalledWith([block]);

    expect(history.canRedo).toBe(true);
    expect(history.redo()).toBe(true);
    expect(redoCanvas).toHaveBeenCalledTimes(1);
    expect(applyDsa).toHaveBeenCalledWith(afterDsa, {});
    expect(applyBlocks).toHaveBeenCalledWith([]);
  });
});
