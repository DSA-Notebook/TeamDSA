import React from "react";
import {
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import { LearningSessionEngine } from "../../server/dsa/learningSessionModel";
import { DsaContextualToolbar } from "../../codenora-app/src/dsa-mcp/DsaContextualToolbar";
import { DsaDeveloperInspector } from "../../codenora-app/src/dsa-mcp/DsaDeveloperInspector";
import { DsaVariablePointerPanel } from "../../codenora-app/src/dsa-mcp/DsaVariablePointerPanel";
import { LearningSessionCard } from "../../codenora-app/src/dsa-mcp/LearningSessionCard";
import { McpStatusWidget } from "../../codenora-app/src/dsa-mcp/McpStatusWidget";

import type { DsaMcpBridgeStatus } from "../../codenora-app/src/dsa-mcp/useDsaMcpBridge";

describe("Redesigned Component Library, Contextual Toolbar & Lesson Card", () => {
  it("keeps Developer Inspector hidden unless explicitly opened", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", values: [1, 2, 3] });

    const mockStatus: DsaMcpBridgeStatus = {
      bridgeConnected: true,
      activeMcpClients: 1,
      sessionId: "sess-123",
      dsaState: engine.getSnapshot(),
      learningSession: null,
      replayFlashVersion: 0,
      lastToolEvent: { tool: "create_array", timestamp: Date.now() },
      recentToolEvents: [{ tool: "create_array", timestamp: Date.now() }],
      saveStatus: "saved",
      aiWritesPaused: false,
      canUndo: false,
      canRedo: false,
      httpEndpointUrl: "http://localhost:3001/mcp",
      setAiWritesPaused: vi.fn(),
      executeDsaAction: vi.fn().mockReturnValue({ ok: true }),
      undoDsa: vi.fn().mockReturnValue(false),
      redoDsa: vi.fn().mockReturnValue(false),
      restoreDsaSnapshot: vi.fn(),
      clearSelection: vi.fn(),
      navigateLearning: vi.fn(),
      recordCheckpoint: vi.fn(),
      clearTimeline: vi.fn(),
      shiftRegionDsa: vi.fn(),
      convertClientToScenePoint: vi.fn().mockReturnValue(null),
    };

    const onClose = vi.fn();
    const { rerender } = render(
      <DsaDeveloperInspector isOpen={false} onClose={onClose} status={mockStatus} />,
    );
    expect(screen.queryByTestId("dsa-developer-inspector")).not.toBeInTheDocument();

    rerender(
      <DsaDeveloperInspector isOpen={true} onClose={onClose} status={mockStatus} />,
    );
    expect(screen.getByTestId("dsa-developer-inspector")).toBeInTheDocument();
    expect(screen.getByText("sess-123")).toBeInTheDocument();
    expect(screen.getByText("create_array")).toBeInTheDocument();
  });

  it("keeps the canvas bounds through mini player and floating mode", () => {
    const dsa = new DsaStateEngine("nb", "page");
    const learning = new LearningSessionEngine();
    learning.createSession({
      title: "Scan", initialStepTitle: "Start", initialExplanation: "Read index 0.",
      codeLine: 2, codeBlockId: "example",
      snapshot: dsa.getSnapshot(),
    });
    const initial = {
      x: 220, y: 310, width: 390, height: 320,
      placement: "attached" as const, minimized: false,
    };
    const Player = () => {
      const [layout, save] = React.useState<import("../../codenora-app/src/notebook/lessonLayout").LessonLayout>(initial);
      return <LearningSessionCard layout={layout} onLayoutChange={save}
        onFocusCodeBlock={() => "first line\nsecond line"}
        session={learning.getState()} replayFlashVersion={0} onNavigate={vi.fn()} />;
    };
    render(<Player />);
    const card = () => screen.getByTestId("learning-session-card");
    const switchMode = () => {
      fireEvent.click(screen.getByLabelText("Lesson options"));
      fireEvent.click(screen.getByTestId("lesson-placement-btn"));
    };
    fireEvent.click(screen.getByTestId("lesson-code-line-badge"));
    expect(card()).toHaveTextContent("second line");
    expect(card()).not.toHaveTextContent("first line");
    fireEvent.click(screen.getByTestId("lesson-code-line-badge"));
    expect(card()).not.toHaveTextContent("second line");
    fireEvent.keyDown(screen.getByLabelText("Resize lesson card"), { key: "ArrowRight" });
    fireEvent.click(screen.getByTestId("lesson-collapse-btn"));
    expect(screen.queryByTestId("lesson-step-explanation")).toBeNull();
    fireEvent.click(screen.getByTestId("lesson-expand-btn"));
    expect(card()).toHaveClass("lesson-attached");
    switchMode();
    expect(card()).toHaveAttribute("data-placement", "floating");
    switchMode();
    expect(card()).toHaveStyle({ left: "220px", top: "310px", width: "406px" });
  });

  it("renders floating lesson card with diffs, Modified badge, Prev/Next, and 2-click Reset Lesson", () => {
    const dsa = new DsaStateEngine("nb-1", "page-1");
    const learning = new LearningSessionEngine();
    dsa.createArray({ id: "nums", values: [10, 25] });
    learning.createSession({
      title: "Largest Element Lesson",
      initialStepTitle: "Step 1: Intro",
      initialExplanation: "Start at index 0.",
      snapshot: dsa.getSnapshot(),
    });
    dsa.createPointer({ id: "ptr-i", name: "i", arrayId: "nums", index: 1 });
    learning.addStep({
      title: "Step 2: Scan index 1",
      explanation: "Compare nums[1] = 25.",
      snapshot: dsa.getSnapshot(),
    });
    dsa.updateArrayElement({ arrayId: "nums", index: 1, value: 99 });
    learning.syncUserModification(dsa.getSnapshot());

    const onNavigate = vi.fn();
    const onDismiss = vi.fn();

    render(
      <LearningSessionCard
        session={learning.getState()}
        replayFlashVersion={0}
        ownerWindow={window}
        onNavigate={onNavigate}
        onDismiss={onDismiss}
      />,
    );

    expect(screen.getByTestId("lesson-title")).toHaveTextContent(
      "Largest Element Lesson",
    );
    expect(screen.getByTestId("lesson-step-counter")).toHaveTextContent(
      "Step 2 / 2",
    );
    const card = screen.getByTestId("learning-session-card");
    fireEvent.keyDown(card, { key: "ArrowLeft", altKey: true });
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    expect(onNavigate).not.toHaveBeenCalled();
    fireEvent.keyDown(card, { key: "ArrowLeft" });
    expect(onNavigate).toHaveBeenCalledWith("previous");
    onNavigate.mockClear();
    expect(screen.getByTestId("lesson-dot-0")).toHaveAttribute(
      "title",
      "Step 1: Intro",
    );
    expect(screen.getByTestId("lesson-dot-1")).toHaveAccessibleName(
      "Go to step 2: Scan index 1",
    );
    expect(screen.getByTestId("lesson-modified-badge")).toHaveTextContent(
      "Modified by you",
    );
    expect(screen.getByTestId("lesson-step-diffs")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("lesson-prev-btn"));
    expect(onNavigate).toHaveBeenCalledWith("previous");

    fireEvent.click(screen.getByTestId("lesson-replay-btn"));
    expect(onNavigate).toHaveBeenCalledWith("replay");

    fireEvent.click(screen.getByTestId("lesson-reset-step-btn"));
    expect(onNavigate).toHaveBeenCalledWith("reset_step", 1);

    expect(screen.getByTestId("lesson-dot-1")).toHaveAttribute("aria-current", "step");
    fireEvent.click(screen.getByTestId("lesson-next-btn"));
    expect(onNavigate).toHaveBeenCalledWith("goto", 0);

    const options = screen.getByLabelText("Lesson options");
    fireEvent.click(options);
    const resetLessonBtn = screen.getByTestId("lesson-reset-all-btn");
    fireEvent.click(resetLessonBtn);
    expect(options.closest("details")).toHaveAttribute("open");
    expect(resetLessonBtn).toHaveTextContent("Confirm Reset?");
    expect(onNavigate).not.toHaveBeenCalledWith("reset_lesson");

    fireEvent.click(resetLessonBtn);
    expect(onNavigate).toHaveBeenCalledWith("reset_lesson");

    // Collapse & expand + dismiss in unified workspace
    fireEvent.click(screen.getByTestId("lesson-collapse-btn"));
    expect(screen.getByTestId("learning-session-card-collapsed")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("lesson-dismiss-btn"));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("lesson-expand-btn"));
    expect(screen.getByTestId("learning-session-card")).toBeInTheDocument();
  });

  it("supports Pause AI edits, Restore Lesson, and Socratic Hints in McpStatusWidget", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.loadPattern({ pattern: "two_pointers" });
    const learning = new LearningSessionEngine();
    learning.createSession({
      title: "Two Sum Walkthrough",
      initialExplanation: "Compare sum against target.",
      snapshot: engine.getSnapshot(),
    });

    const setAiWritesPaused = vi.fn();
    const onRestoreLesson = vi.fn();
    const mockStatus: DsaMcpBridgeStatus = {
      bridgeConnected: true,
      activeMcpClients: 1,
      sessionId: "sess-hint",
      dsaState: engine.getSnapshot(),
      learningSession: learning.getState(),
      replayFlashVersion: 0,
      lastToolEvent: null,
      recentToolEvents: [],
      saveStatus: "saved",
      aiWritesPaused: false,
      canUndo: false,
      canRedo: false,
      httpEndpointUrl: "http://localhost:3001/mcp",
      setAiWritesPaused,
      executeDsaAction: vi.fn().mockReturnValue({ ok: true }),
      undoDsa: vi.fn().mockReturnValue(false),
      redoDsa: vi.fn().mockReturnValue(false),
      restoreDsaSnapshot: vi.fn(),
      clearSelection: vi.fn(),
      navigateLearning: vi.fn(),
      recordCheckpoint: vi.fn(),
      clearTimeline: vi.fn(),
      shiftRegionDsa: vi.fn(),
      convertClientToScenePoint: vi.fn().mockReturnValue(null),
    };

    render(
      <McpStatusWidget
        status={mockStatus}
        isOpen={true}
        isLessonDismissed={true}
        onRestoreLesson={onRestoreLesson}
        ownerDocument={document}
        ownerWindow={window}
      />,
    );

    fireEvent.click(screen.getByTestId("mcp-pause-ai-toggle"));
    expect(setAiWritesPaused).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByTestId("mcp-socratic-hint-btn"));
    expect(screen.getByTestId("mcp-socratic-hint-card")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("mcp-restore-lesson-btn"));
    expect(onRestoreLesson).toHaveBeenCalledTimes(1);
  });

  it("shows multi-cell Swap/Compare, HashMap Put/Lookup, and Call Stack Push/Return in DsaContextualToolbar", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", values: [2, 5, 7] });
    const { hashmap } = engine.createHashMap({
      id: "freq",
      label: "freq",
      variant: "map",
      entries: [{ key: "a", value: 1 }],
    });
    engine.createCallStack({
      id: "cs",
      label: "Call Stack",
      frames: [{ fnName: "dfs", argsSummary: "root", status: "active" }],
    });

    const onExecuteAction = vi.fn().mockReturnValue({ ok: true });
    // Multi-select 2 array cells -> Swap & Compare appear
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["c0", "c2"],
        dsaTargets: [
          { kind: "array_element", structureId: "nums", index: 0 },
          { kind: "array_element", structureId: "nums", index: 2 },
        ],
      },
    });
    const { rerender } = render(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={false}
        canRedo={false}
        onExecuteAction={onExecuteAction}
        onUndo={vi.fn().mockReturnValue(false)}
        onRedo={vi.fn().mockReturnValue(false)}
        ownerDocument={document}
      />,
    );
    fireEvent.click(screen.getByTestId("ctx-swap-cells-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("swap_elements", {
      arrayId: "nums",
      indexA: 0,
      indexB: 2,
    });

    // HashMap selected
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["hm-0"],
        dsaTargets: [
          {
            kind: "hashmap_entry",
            structureId: "freq",
            elementId: hashmap.entries[0].entryId,
          },
        ],
      },
    });
    rerender(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={false}
        canRedo={false}
        onExecuteAction={onExecuteAction}
        onUndo={vi.fn().mockReturnValue(false)}
        onRedo={vi.fn().mockReturnValue(false)}
        ownerDocument={document}
      />,
    );
    fireEvent.click(screen.getByTestId("ctx-hm-lookup-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("hashmap_lookup", {
      mapId: "freq",
      key: "a",
    });

    // Call Stack selected
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["cs-0"],
        dsaTargets: [{ kind: "call_frame", structureId: "cs" }],
      },
    });
    rerender(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={false}
        canRedo={false}
        onExecuteAction={onExecuteAction}
        onUndo={vi.fn().mockReturnValue(false)}
        onRedo={vi.fn().mockReturnValue(false)}
        ownerDocument={document}
      />,
    );
    fireEvent.click(screen.getByTestId("ctx-cs-pop-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("call_stack_pop", {
      stackId: "cs",
    });
  });

  it("keeps DsaVariablePointerPanel and LearningSessionCard synchronized on one unified checkpoint timeline", () => {
    const dsa = new DsaStateEngine("nb-1", "page-1");
    const learning = new LearningSessionEngine();
    dsa.createArray({ id: "nums", values: [10, 20, 30] });
    dsa.createPointer({ id: "ptr-i", name: "i", arrayId: "nums", index: 0 });

    const renderBoth = (
      rerender?: ReturnType<typeof render>["rerender"],
    ) => {
      const ui = (
        <div>
          <DsaVariablePointerPanel
            isOpen={true}
            onToggleOpen={vi.fn()}
            dsaState={dsa.getSnapshot()}
            learningSession={learning.getState()}
            onExecuteAction={vi.fn().mockReturnValue({ ok: true })}
            onRecordStep={(input) => {
              learning.recordCheckpoint({
                snapshot: dsa.getSnapshot(),
                ...input,
              });
              renderBoth(r.rerender);
            }}
            onNavigateLearning={(action, stepIndex) => {
              if (action === "goto" && typeof stepIndex === "number") {
                learning.goToStep(stepIndex, dsa);
              } else if (action === "previous") {
                learning.previousStep(dsa);
              } else if (action === "next") {
                learning.nextStep(dsa);
              }
              renderBoth(r.rerender);
            }}
            onClearTimeline={() => {
              learning.clearSession();
              renderBoth(r.rerender);
            }}
            ownerDocument={document}
          />
          <LearningSessionCard
            session={learning.getState()}
            replayFlashVersion={0}
            ownerWindow={window}
            onNavigate={(action, stepIndex) => {
              if (action === "goto" && typeof stepIndex === "number") {
                learning.goToStep(stepIndex, dsa);
              } else if (action === "previous") {
                learning.previousStep(dsa);
              } else if (action === "next") {
                learning.nextStep(dsa);
              }
              renderBoth(r.rerender);
            }}
            onRecordStep={() => {
              learning.recordCheckpoint({ snapshot: dsa.getSnapshot() });
              renderBoth(r.rerender);
            }}
          />
        </div>
      );
      if (rerender) {
        rerender(ui);
      }
      return ui;
    };

    const r = render(<div />);
    renderBoth(r.rerender);

    // 1. Bind Binary Search line 1 in Code tab and click + Step in fx drawer
    fireEvent.click(screen.getByTestId("panel-tab-code"));
    fireEvent.change(screen.getByTestId("panel-code-preset-select"), {
      target: { value: "binary_search" },
    });
    fireEvent.click(screen.getByTestId("panel-code-line-1"));
    fireEvent.click(screen.getByTestId("panel-record-step-btn"));

    // Both LearningSessionCard AND fx Timeline tab update from the same session
    expect(screen.getByTestId("lesson-step-counter")).toHaveTextContent("Step 1 / 1");
    expect(screen.getByTestId("lesson-code-line-badge")).toHaveTextContent("L1");
    expect(screen.getByTestId("lesson-step-source-badge")).toHaveTextContent("Manual");

    fireEvent.click(screen.getByTestId("panel-tab-trace"));
    expect(screen.getByTestId("panel-tab-trace")).toHaveTextContent("Timeline (1)");
    expect(screen.getByTestId("panel-trace-step-1")).toHaveTextContent("L1");
    expect(screen.getByTestId("panel-trace-step-1")).toHaveTextContent("You");

    // 2. AI appends Step 2 onto the exact same timeline
    dsa.movePointer({ pointerId: "ptr-i", index: 1 });
    learning.addStep({
      title: "AI inspects index 1",
      explanation: "Checking nums[1] = 20.",
      snapshot: dsa.getSnapshot(),
      source: "ai",
    });
    renderBoth(r.rerender);

    expect(screen.getByTestId("lesson-step-counter")).toHaveTextContent("Step 2 / 2");
    expect(screen.getByTestId("lesson-step-source-badge")).toHaveTextContent("AI");
    expect(screen.getByTestId("panel-tab-trace")).toHaveTextContent("Timeline (2)");
    expect(screen.getByTestId("panel-trace-step-2")).toHaveTextContent("AI");

    // 3. Clicking Previous in the bottom card syncs pointer back to index 0 and re-highlights L1
    fireEvent.click(screen.getByTestId("lesson-prev-btn"));
    expect(dsa.getSnapshot().pointers["ptr-i"].targetIndex).toBe(0);
    expect(screen.getByTestId("lesson-step-counter")).toHaveTextContent("Step 1 / 2");
    expect(screen.getByTestId("panel-trace-step-1")).toHaveTextContent("Active");

    // 4. Record directly from bottom card + Step, then clear from fx Timeline
    fireEvent.click(screen.getByTestId("lesson-record-step-btn"));
    expect(screen.getByTestId("lesson-step-counter")).toHaveTextContent("Step 3 / 3");
    expect(screen.getByTestId("panel-tab-trace")).toHaveTextContent("Timeline (3)");

    fireEvent.click(screen.getByTestId("panel-trace-clear-btn"));
    expect(screen.queryByTestId("learning-session-card")).toBeNull();
    expect(screen.getByTestId("panel-tab-trace")).toHaveTextContent("Timeline");
  });
});
