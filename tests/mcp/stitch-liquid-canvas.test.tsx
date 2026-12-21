import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import { LearningSessionEngine } from "../../server/dsa/learningSessionModel";
import { DsaNotebookWorkspace } from "../../codenora-app/src/dsa-mcp/DsaNotebookWorkspace";
import { ExecutionControlsBar } from "../../codenora-app/src/dsa-mcp/ExecutionControlsBar";
import { ContextualFormatBar, MATERIAL_VARIANTS } from "../../codenora-app/src/dsa-mcp/ContextualFormatBar";
import { PREMIUM_FONT_LIBRARY, DEFAULT_CANVAS_FONT_NAME, TYPOGRAPHY_SCALE } from "../../codenora-app/src/dsa-mcp/fontLibrary";
import { DEFAULT_ELEMENT_PROPS, DEFAULT_FONT_FAMILY, FONT_FAMILY, ROUGHNESS } from "../../packages/common/src/constants";
import { getFontFamilyString } from "../../packages/common/src/utils";
import { UNIVERSAL_DRAG_MIME } from "../../codenora-app/src/dsa-mcp/UniversalComponentLibrary";
import type { DsaMcpBridgeStatus } from "../../codenora-app/src/dsa-mcp/useDsaMcpBridge";
import type { NotebookRecord } from "../../codenora-app/src/platform/storage/notebookStore";

vi.mock("../../codenora-app/src/components/whiteboard/SharedWhiteboardCanvas", () => ({
  SharedWhiteboardCanvas: () => (
    <div data-testid="mock-excalidraw-canvas">Canvas</div>
  ),
}));

function makeNotebook(): NotebookRecord {
  return {
    id: "nb-stitch-1",
    title: "Notebook 2",
    ownerType: "guest",
    ownerId: null,
    activePageId: "page-1",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    pages: [
      {
        id: "page-1",
        name: "Page 1",
        orderIndex: 0,
        elements: [],
        updatedAt: Date.now(),
      },
    ],
  };
}

function makeMockStatus(
  overrides: Partial<DsaMcpBridgeStatus> = {},
): DsaMcpBridgeStatus {
  const engine = new DsaStateEngine("nb-stitch-1", "page-1");
  return {
    bridgeConnected: true,
    activeMcpClients: 0,
    sessionId: "sess-stitch",
    dsaState: engine.getSnapshot(),
    learningSession: null,
    interactionMode: "teach",
    replayFlashVersion: 0,
    lastToolEvent: null,
    recentToolEvents: [],
    saveStatus: "saved",
    canUndo: false,
    canRedo: false,
    httpEndpointUrl: "http://localhost:3000/mcp",
    setInteractionMode: vi.fn(),
    executeDsaAction: vi.fn().mockReturnValue({ ok: true }),
    executeUdveOperation: vi.fn().mockReturnValue({ ok: true }),
    arrangeUdveLayout: vi.fn().mockReturnValue({ ok: true }),
    controlUdveAnimation: vi.fn().mockReturnValue({ ok: true }),
    setUdveComponentState: vi.fn().mockReturnValue({ ok: true }),
    undoDsa: vi.fn().mockReturnValue(true),
    redoDsa: vi.fn().mockReturnValue(true),
    clearSelection: vi.fn(),
    navigateLearning: vi.fn(),
    submitQuestion: vi.fn().mockReturnValue({ delivered: true }),
    convertClientToScenePoint: vi.fn().mockReturnValue({ x: 300, y: 200 }),
    ...overrides,
  };
}

function makeMockApi() {
  return {
    setActiveTool: vi.fn(),
    updateScene: vi.fn(),
    resetScene: vi.fn(),
    scrollToContent: vi.fn(),
    getSceneElements: vi.fn().mockReturnValue([]),
    getFiles: vi.fn().mockReturnValue({}),
    getAppState: vi.fn().mockReturnValue({
      scrollX: 0,
      scrollY: 0,
      zoom: { value: 1 },
      activeTool: { type: "selection", locked: false },
    }),
    onChange: vi.fn().mockReturnValue(() => {}),
  } as any;
}

describe("Stitch Liquid Glass DSA Notebook Redesign", () => {
  it("renders floating sharp navbar without Teach/Practice/Collaborate, empty canvas with NO Question initially, and dot grid", () => {
    const nb = makeNotebook();
    const status = makeMockStatus();
    const api = makeMockApi();
    const anchorRef = React.createRef<HTMLDivElement>();

    render(
      <DsaNotebookWorkspace
        activeNotebook={nb}
        notebooks={[nb]}
        initialElements={[]}
        user={{ id: "u1", name: "Kiran Lee", role: "personal" }}
        dsaMcpStatus={status}
        excalidrawAPI={api}
        onExcalidrawAPI={vi.fn()}
        onSceneChange={vi.fn()}
        onBrandClick={vi.fn()}
        onSelectNotebook={vi.fn()}
        onCreateNotebook={vi.fn()}
        onRenameNotebook={vi.fn()}
        onOpenNotebooksLibrary={vi.fn()}
        onShareNotebook={vi.fn().mockResolvedValue(null)}
        profileAnchorRef={anchorRef}
        isProfileOpen={false}
        onToggleProfile={vi.fn()}
        isMcpModalOpen={false}
        onMcpModalOpenChange={vi.fn()}
        isDevInspectorOpen={false}
        onToggleDevInspector={vi.fn()}
        onCloseDevInspector={vi.fn()}
        ownerDocument={document}
        ownerWindow={window}
      />,
    );

    const navbar = screen.getByTestId("app-shell-navbar");
    expect(navbar).toHaveStyle({ borderRadius: "9999px" });
    expect(navbar).toHaveTextContent("DSA Notebook");
    expect(navbar).toHaveTextContent("Notebook 2");
    expect(navbar).toHaveTextContent("Saved");
    expect(navbar).toHaveTextContent("Share");
    expect(navbar).toHaveTextContent("KL");

    // Removed Teach, Practice, Collaborate from navbar
    expect(screen.queryByTestId("interaction-mode-switcher")).not.toBeInTheDocument();
    expect(screen.queryByText("Teach")).not.toBeInTheDocument();
    expect(screen.queryByText("Practice")).not.toBeInTheDocument();
    expect(screen.queryByText("Collaborate")).not.toBeInTheDocument();

    // Floating drawing toolbar must be completely removed
    expect(screen.queryByTestId("floating-drawing-toolbar")).not.toBeInTheDocument();

    // Cursor-reactive dotted canvas background mounted
    expect(screen.getByTestId("cursor-reactive-dot-grid")).toBeInTheDocument();

    // Floating containers use fully rounded capsule geometry
    expect(screen.getByTestId("execution-controls-bar")).toHaveStyle({
      borderRadius: "9999px",
    });
    expect(screen.getByTestId("floating-zoom-controls")).toHaveStyle({
      borderRadius: "9999px",
    });

    // Standalone icon buttons use circular geometry (border-radius: 50%)
    expect(screen.getByTestId("dsa-palette-toggle")).toHaveStyle({
      borderRadius: "50%",
    });
    expect(screen.getByTestId("execution-play-btn")).toHaveStyle({
      borderRadius: "50%",
    });
    expect(screen.getByTestId("execution-next-btn")).toHaveStyle({
      borderRadius: "50%",
    });
    expect(screen.getByTestId("zoom-out-btn")).toHaveStyle({
      borderRadius: "50%",
    });
    expect(screen.getByTestId("zoom-in-btn")).toHaveStyle({
      borderRadius: "50%",
    });

    // Question element must NOT automatically appear on the canvas
    expect(screen.queryByText("Click to ask")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/Ask a question/i)).not.toBeInTheDocument();

    // Expand Universal Component Library
    fireEvent.click(screen.getByTestId("dsa-palette-toggle"));
    const drawer = screen.getByTestId("dsa-component-palette");
    expect(drawer).toHaveTextContent("Special Elements");
    expect(drawer).toHaveTextContent("Basic Shapes");
    expect(drawer).toHaveTextContent("Lines & Connectors");
    expect(drawer).toHaveTextContent("Drawing");
    expect(drawer).toHaveTextContent("Text & Annotation");
    expect(drawer).toHaveTextContent("Containers & Grids");
    expect(drawer).toHaveTextContent("Media");
    // UDVE DSA items hidden behind collapsed secondary section
    expect(screen.queryByTestId("palette-udve-library")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("palette-udve-toggle"));
    expect(screen.getByTestId("palette-udve-library")).toBeInTheDocument();
  });

  it("supports dragging Question onto canvas, expanding prompt editor, and submitting to MCP bridge", () => {
    window.localStorage.clear();
    const nb = makeNotebook();
    const submitQuestion = vi.fn().mockReturnValue({ delivered: true });
    const status = makeMockStatus({ submitQuestion });
    const api = makeMockApi();
    const anchorRef = React.createRef<HTMLDivElement>();

    render(
      <DsaNotebookWorkspace
        activeNotebook={nb}
        notebooks={[nb]}
        initialElements={[]}
        user={null}
        dsaMcpStatus={status}
        excalidrawAPI={api}
        onExcalidrawAPI={vi.fn()}
        onSceneChange={vi.fn()}
        onBrandClick={vi.fn()}
        onSelectNotebook={vi.fn()}
        onCreateNotebook={vi.fn()}
        onRenameNotebook={vi.fn()}
        onOpenNotebooksLibrary={vi.fn()}
        onShareNotebook={vi.fn().mockResolvedValue(null)}
        profileAnchorRef={anchorRef}
        isProfileOpen={false}
        onToggleProfile={vi.fn()}
        isMcpModalOpen={false}
        onMcpModalOpenChange={vi.fn()}
        isDevInspectorOpen={false}
        onToggleDevInspector={vi.fn()}
        onCloseDevInspector={vi.fn()}
        ownerDocument={document}
        ownerWindow={window}
      />,
    );

    const dropzone = screen.getByTestId("dsa-canvas-dropzone");
    fireEvent.drop(dropzone, {
      clientX: 480,
      clientY: 320,
      dataTransfer: {
        types: [UNIVERSAL_DRAG_MIME],
        getData: (mime: string) =>
          mime === UNIVERSAL_DRAG_MIME
            ? JSON.stringify({ kind: "question" })
            : "",
      },
    });

    // Placed Question card appears in idle state
    const placedCard = screen.getByText("Click to ask").closest("[role='button']")!;
    expect(placedCard).toBeInTheDocument();

    // Clicking (pointerDown + pointerUp without dragging) morphs into prompt editor
    fireEvent.pointerDown(placedCard, { clientX: 480, clientY: 320 });
    fireEvent.pointerUp(window, { clientX: 480, clientY: 320 });

    const input = screen.getByPlaceholderText(
      /Ask a question or describe what you want to visualize/i,
    );
    fireEvent.change(input, {
      target: { value: "Visualize Dijkstra shortest path" },
    });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(submitQuestion).toHaveBeenCalledWith(
      expect.objectContaining({
        prompt: "Visualize Dijkstra shortest path",
      }),
    );
    expect(screen.getByText(/Antigravity Reasoning/i)).toBeInTheDocument();
  });

  it("wires drawing tools inside the left Universal Component Library and keeps collapse button circular", () => {
    const nb = makeNotebook();
    const api = makeMockApi();
    const status = makeMockStatus();

    render(
      <DsaNotebookWorkspace
        activeNotebook={nb}
        notebooks={[nb]}
        initialElements={[]}
        user={null}
        dsaMcpStatus={status}
        excalidrawAPI={api}
        onExcalidrawAPI={vi.fn()}
        onSceneChange={vi.fn()}
        onBrandClick={vi.fn()}
        onSelectNotebook={vi.fn()}
        onCreateNotebook={vi.fn()}
        onRenameNotebook={vi.fn()}
        onOpenNotebooksLibrary={vi.fn()}
        onShareNotebook={vi.fn().mockResolvedValue(null)}
        profileAnchorRef={React.createRef<HTMLDivElement>()}
        isProfileOpen={false}
        onToggleProfile={vi.fn()}
        isMcpModalOpen={false}
        onMcpModalOpenChange={vi.fn()}
        isDevInspectorOpen={false}
        onToggleDevInspector={vi.fn()}
        onCloseDevInspector={vi.fn()}
        ownerDocument={document}
        ownerWindow={window}
      />,
    );

    expect(screen.queryByTestId("floating-drawing-toolbar")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("dsa-palette-toggle"));
    expect(screen.getByTestId("dsa-palette-collapse")).toHaveStyle({
      borderRadius: "50%",
    });

    fireEvent.click(screen.getByTestId("sidebar-tool-rectangle"));
    expect(api.setActiveTool).toHaveBeenCalledWith({ type: "rectangle" });

    fireEvent.click(screen.getByTestId("sidebar-tool-lock"));
    expect(api.setActiveTool).toHaveBeenCalledWith({
      type: "rectangle",
      locked: true,
    });
  });

  it("renders strictly TWO execution controls (Play & Next Step) and canvas-native collapsible Explanation", () => {
    window.localStorage.clear();
    const dsa = new DsaStateEngine("nb-stitch-1", "page-1");
    dsa.createArray({ id: "nums", values: [1, 2, 3] });
    const learning = new LearningSessionEngine();
    learning.createSession({
      title: "Dijkstra",
      initialStepTitle: "Starting at Source Vertex A",
      initialExplanation: "Vertex A starts at distance 0.",
      snapshot: dsa.getSnapshot(),
    });
    learning.addStep({
      title: "Relax Edge A -> B",
      explanation: "Distance to B updated to 4.",
      snapshot: dsa.getSnapshot(),
    });
    learning.goToStep(0, dsa);

    const onNavigate = vi.fn();
    const status = makeMockStatus({
      learningSession: learning.getState(),
      navigateLearning: onNavigate,
    });
    const nb = makeNotebook();

    render(
      <DsaNotebookWorkspace
        activeNotebook={nb}
        notebooks={[nb]}
        initialElements={[]}
        user={null}
        dsaMcpStatus={status}
        excalidrawAPI={makeMockApi()}
        onExcalidrawAPI={vi.fn()}
        onSceneChange={vi.fn()}
        onBrandClick={vi.fn()}
        onSelectNotebook={vi.fn()}
        onCreateNotebook={vi.fn()}
        onRenameNotebook={vi.fn()}
        onOpenNotebooksLibrary={vi.fn()}
        onShareNotebook={vi.fn().mockResolvedValue(null)}
        profileAnchorRef={React.createRef<HTMLDivElement>()}
        isProfileOpen={false}
        onToggleProfile={vi.fn()}
        isMcpModalOpen={false}
        onMcpModalOpenChange={vi.fn()}
        isDevInspectorOpen={false}
        onToggleDevInspector={vi.fn()}
        onCloseDevInspector={vi.fn()}
        ownerDocument={document}
        ownerWindow={window}
      />,
    );

    // Strictly two buttons inside execution bar
    const execBar = screen.getByTestId("execution-controls-bar");
    expect(execBar.querySelectorAll("button")).toHaveLength(2);
    expect(screen.queryByTestId("lesson-step-counter")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("execution-next-btn"));
    expect(onNavigate).toHaveBeenCalledWith("next");

    // Explanation is rendered as an independent collapsible canvas card
    expect(screen.getByText("Starting at Source Vertex A")).toBeInTheDocument();
    const collapseBtn = screen.getByRole("button", {
      name: /Collapse explanation/i,
    });
    fireEvent.click(collapseBtn);
    expect(
      screen.getByRole("button", { name: /Expand explanation/i }),
    ).toBeInTheDocument();
  });

  it("ExecutionControlsBar disables Next while auto-playing", () => {
    const onPlay = vi.fn();
    const onNext = vi.fn();
    render(
      <ExecutionControlsBar
        isPlaying={true}
        canPlay={true}
        canNext={true}
        onTogglePlay={onPlay}
        onNextStep={onNext}
      />,
    );
    expect(screen.getByTestId("execution-play-btn")).toHaveAttribute(
      "aria-label",
      "Pause algorithm",
    );
    expect(screen.getByTestId("execution-next-btn")).toBeDisabled();
  });

  it("uses precise architect geometry (roughness 0) and Inter sans-serif by default", () => {
    expect(DEFAULT_ELEMENT_PROPS.roughness).toBe(ROUGHNESS.architect);
    expect(DEFAULT_ELEMENT_PROPS.roughness).toBe(0);
    expect(DEFAULT_FONT_FAMILY).toBe(FONT_FAMILY.Helvetica);
    expect(getFontFamilyString({ fontFamily: DEFAULT_FONT_FAMILY })).toContain("Inter");
    expect(DEFAULT_CANVAS_FONT_NAME).toBe("Inter");
    expect(PREMIUM_FONT_LIBRARY.length).toBeGreaterThanOrEqual(25);
    expect(TYPOGRAPHY_SCALE.map((s) => s.size)).toEqual([32, 24, 20, 16, 14, 12, 11, 10]);
    expect(MATERIAL_VARIANTS.map((v) => v.id)).toEqual([
      "clear-glass",
      "soft-glass",
      "frosted",
      "solid",
      "outline",
    ]);
  });

  it("ContextualFormatBar stays hidden with no selection, shows 25-font picker for text, and material variants for shapes", () => {
    const emptyApi = makeMockApi();
    const { unmount } = render(
      <ContextualFormatBar excalidrawAPI={emptyApi} ownerDocument={document} ownerWindow={window} />,
    );
    expect(screen.queryByTestId("contextual-format-bar")).not.toBeInTheDocument();
    unmount();

    // Text selected
    const textEl = {
      id: "txt-1",
      type: "text",
      text: "Binary Search",
      fontSize: 16,
      fontFamily: 2,
      textAlign: "left",
      lineHeight: 1.25,
      strokeColor: "#17171C",
      isDeleted: false,
      version: 1,
    };
    const textApi = makeMockApi();
    textApi.getSceneElements.mockReturnValue([textEl]);
    textApi.getAppState.mockReturnValue({
      selectedElementIds: { "txt-1": true },
    });

    const { unmount: unmountText } = render(
      <ContextualFormatBar excalidrawAPI={textApi} ownerDocument={document} ownerWindow={window} />,
    );
    expect(screen.getByTestId("contextual-format-bar")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("font-picker-trigger"));
    expect(screen.getByTestId("font-picker-popover")).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("font-picker-search"), {
      target: { value: "JetBrains" },
    });
    fireEvent.click(screen.getByTestId("font-option-jetbrains-mono"));
    expect(textApi.updateScene).toHaveBeenCalledWith(
      expect.objectContaining({
        elements: expect.arrayContaining([
          expect.objectContaining({
            id: "txt-1",
            customData: expect.objectContaining({
              dsaFontFamily: "JetBrains Mono",
            }),
          }),
        ]),
      }),
    );
    unmountText();

    // Shape selected
    const rectEl = {
      id: "rect-1",
      type: "rectangle",
      roughness: 0,
      backgroundColor: "#ffffff",
      strokeColor: "#17171C",
      strokeWidth: 1.5,
      strokeStyle: "solid",
      roundness: null,
      isDeleted: false,
      version: 1,
    };
    const shapeApi = makeMockApi();
    shapeApi.getSceneElements.mockReturnValue([rectEl]);
    shapeApi.getAppState.mockReturnValue({
      selectedElementIds: { "rect-1": true },
    });

    render(
      <ContextualFormatBar excalidrawAPI={shapeApi} ownerDocument={document} ownerWindow={window} />,
    );
    fireEvent.click(screen.getByTestId("material-picker-trigger"));
    expect(screen.getByTestId("material-picker-popover")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("material-option-soft-glass"));
    expect(shapeApi.updateScene).toHaveBeenCalledWith(
      expect.objectContaining({
        elements: expect.arrayContaining([
          expect.objectContaining({
            id: "rect-1",
            roughness: 0,
            backgroundColor: "rgba(239, 246, 255, 0.58)",
            customData: expect.objectContaining({
              dsaMaterialVariant: "soft-glass",
            }),
          }),
        ]),
      }),
    );
  });
});
