import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import { LearningSessionEngine } from "../../server/dsa/learningSessionModel";
import { DsaBridgeHub } from "../../server/mcp/dsaBridgeHub";
import { createDsaMcpServer } from "../../server/mcp/dsaMcpServer";
import { RichTextRenderer } from "../../codenora-app/src/notebook/RichTextRenderer";
import {
  buildValueRefSuggestions,
  resolveLiveValueRef,
} from "../../codenora-app/src/notebook/noteValueRefs";
import { NotebookCanvasLayer } from "../../codenora-app/src/notebook/NotebookCanvasLayer";
import { LearningSessionCard } from "../../codenora-app/src/dsa-mcp/LearningSessionCard";
import { createNotebookBlock } from "../../codenora-app/src/notebook/notebookUtils";
import type {
  CodeCanvasBlock,
  NotebookBlock,
} from "../../codenora-app/src/notebook/notebookTypes";

function makeTwoSumState() {
  const engine = new DsaStateEngine("nb-test", "p1");
  engine.createArray({ id: "nums", label: "nums", values: [2, 7, 11, 15] });
  engine.createPointer({ name: "i", structureId: "nums", index: 0 });
  engine.createVariable({ name: "target", value: 9 });
  return engine;
}

describe("Phase 3 — Interactive Learning Notebook", () => {
  it("resolves live @vars, @pointers, @{expr}, and ignores unknown prose emails", () => {
    const engine = makeTwoSumState();
    const state = engine.getSnapshot();

    expect(resolveLiveValueRef("target", state)).toMatchObject({
      ok: true,
      valueText: "9",
      isKnownSymbol: true,
    });
    expect(resolveLiveValueRef("i", state)).toMatchObject({
      ok: true,
      valueText: "0",
      isKnownSymbol: true,
    });
    expect(resolveLiveValueRef("nums[i]", state)).toMatchObject({
      ok: true,
      valueText: "2",
      isKnownSymbol: true,
    });
    expect(resolveLiveValueRef("target - nums[i]", state)).toMatchObject({
      ok: true,
      valueText: "7",
      isKnownSymbol: true,
    });
    expect(resolveLiveValueRef("todo", state).isKnownSymbol).toBe(false);

    const suggestions = buildValueRefSuggestions(state, "");
    expect(suggestions.some((s) => s.expr === "target" && s.capturedToken === "@[target=9]")).toBe(true);
    expect(suggestions.some((s) => s.expr === "nums[i]")).toBe(true);

    const onFreeze = vi.fn();
    render(
      <RichTextRenderer
        content="Target is @target, diff is @{target - nums[i]}, pinned @[target=9], contact user@example.com."
        dsaState={state}
        onFreezeLiveRef={onFreeze}
      />,
    );

    const liveRefs = screen.getAllByTestId("nb-live-ref");
    expect(liveRefs).toHaveLength(2);
    expect(liveRefs[0].textContent).toContain("9");
    expect(liveRefs[1].textContent).toContain("7");

    const captured = screen.getByTestId("nb-captured-ref");
    expect(captured.textContent).toContain("9");
    expect(screen.getByText(/user@example\.com/)).toBeInTheDocument();

    fireEvent.click(liveRefs[0]);
    expect(onFreeze).toHaveBeenCalledWith("@target", "@[target=9]");
  });

  it("keeps repeated links in one selectable control per code line", () => {
    const engine = makeTwoSumState();
    const learning = new LearningSessionEngine();
    const block = createNotebookBlock("code", {x:0,y:0}) as CodeCanvasBlock;
    block.code = "total += x";
    for (let i = 0; i < 10; i++) {
      learning.recordCheckpoint({
        snapshot: engine.getSnapshot(), title: "Add " + i,
        codeBlockId: block.id, codeLine: 1,
      });
    }
    const navigate = vi.fn();
    render(<NotebookCanvasLayer excalidrawAPI={null} blocks={[block]}
      learningSession={learning.getState()} onChangeBlocks={vi.fn()} onNavigateLearning={navigate} />);
    const select = screen.getByLabelText("Steps linked to line 1");
    fireEvent.change(select, { target: { value: "4" } });
    expect(navigate).toHaveBeenCalledWith("goto", 4);
  });

  it("links code lines bidirectionally with checkpoints and highlights active line", () => {
    const engine = makeTwoSumState();
    const learning = new LearningSessionEngine();
    const codeBlock = createNotebookBlock("code", { x: 40, y: 40 }) as CodeCanvasBlock;
    codeBlock.id = "code_1";
    codeBlock.title = "two_sum.py";
    codeBlock.code = "def two_sum(nums, target):\n    seen = {}\n    return []";

    learning.recordCheckpoint({
      snapshot: engine.getSnapshot(),
      title: "Init seen map",
      explanation: "Start with empty map and @target.",
      codeBlockId: codeBlock.id,
      codeLine: 2,
    });
    engine.movePointer({ pointerId: "i", index: 1 });
    learning.recordCheckpoint({
      snapshot: engine.getSnapshot(),
      title: "Check second element",
      explanation: "Now checking index @i.",
      codeBlockId: codeBlock.id,
      codeLine: 3,
    });

    const onNavigateLearning = vi.fn();
    const onUpdateCheckpointStep = vi.fn();
    render(
      <NotebookCanvasLayer
        excalidrawAPI={null}
        blocks={[codeBlock]}
        dsaState={engine.getSnapshot()}
        learningSession={learning.getState()}
        onChangeBlocks={vi.fn()}
        onNavigateLearning={onNavigateLearning}
        onUpdateCheckpointStep={onUpdateCheckpointStep}
      />,
    );

    const line2 = screen.getByTestId(`nb-code-line-${codeBlock.id}-2`);
    const line3 = screen.getByTestId(`nb-code-line-${codeBlock.id}-3`);
    expect(line3.className).toContain("nb-code-line--active-step");
    expect(line2.className).not.toContain("nb-code-line--active-step");

    fireEvent.click(screen.getByTestId(`nb-code-step-pill-${codeBlock.id}-2-0`));
    expect(onNavigateLearning).toHaveBeenCalledWith("goto", 0);

    fireEvent.click(screen.getByTestId(`nb-code-link-step-${codeBlock.id}-1`));
    expect(onUpdateCheckpointStep).toHaveBeenCalledWith({
      stepIndex: 1,
      codeBlockId: codeBlock.id,
      codeLine: 1,
      codeLines: [1],
    });
  });

  it("renders expanded CheckpointBlock with mini-previews, layout toggle, and step load", () => {
    const engine = makeTwoSumState();
    const learning = new LearningSessionEngine();
    learning.recordCheckpoint({
      snapshot: engine.getSnapshot(),
      title: "Initial",
      explanation: "Pointer at @i with @target.",
    });
    engine.movePointer({ pointerId: "i", index: 2 });
    learning.recordCheckpoint({
      snapshot: engine.getSnapshot(),
      title: "Advance",
      explanation: "Pointer moved to @i.",
    });

    const cpBlock = createNotebookBlock("checkpoint", { x: 80, y: 80 });
    const onChangeBlocks = vi.fn();
    const onNavigateLearning = vi.fn();

    render(
      <NotebookCanvasLayer
        excalidrawAPI={null}
        blocks={[cpBlock]}
        dsaState={engine.getSnapshot()}
        learningSession={learning.getState()}
        onChangeBlocks={onChangeBlocks}
        onNavigateLearning={onNavigateLearning}
      />,
    );

    expect(screen.getByTestId("nb-checkpoint-list-vertical")).toBeInTheDocument();
    expect(screen.getAllByTestId("nb-checkpoint-mini-preview")).toHaveLength(2);

    // Historical step 1 evaluates @i against step 1's snapshot (0), step 2 against (2)
    const card0 = screen.getByTestId("nb-checkpoint-card-0");
    const card1 = screen.getByTestId("nb-checkpoint-card-1");
    expect(card0.textContent).toContain("0");
    expect(card1.textContent).toContain("2");

    fireEvent.click(screen.getByTestId("nb-checkpoint-load-0"));
    expect(onNavigateLearning).toHaveBeenCalledWith("goto", 0);

    fireEvent.click(screen.getByTestId(`nb-checkpoint-layout-toggle-${cpBlock.id}`));
    expect(onChangeBlocks).toHaveBeenCalledWith([
      expect.objectContaining({ id: cpBlock.id, layout: "horizontal" }),
    ]);
  });

  it("supports inline step editing, clickable L-badge, and expanded view button on LearningSessionCard", () => {
    const engine = makeTwoSumState();
    const learning = new LearningSessionEngine();
    learning.recordCheckpoint({
      snapshot: engine.getSnapshot(),
      title: "Step 1",
      explanation: "Initial check",
      codeBlockId: "code_1",
      codeLine: 4,
    });

    const onUpdateStep = vi.fn();
    const onFocusCodeBlock = vi.fn();
    const onOpenExpandedView = vi.fn();

    render(
      <LearningSessionCard
        session={learning.getState()}
        replayFlashVersion={0}
        onNavigate={vi.fn()}
        onUpdateStep={onUpdateStep}
        onFocusCodeBlock={onFocusCodeBlock}
        onOpenExpandedView={onOpenExpandedView}
      />,
    );

    fireEvent.click(screen.getByTestId("lesson-code-line-badge"));
    expect(onFocusCodeBlock).toHaveBeenCalledWith("code_1", 4);

    fireEvent.click(screen.getByTestId("lesson-expanded-view-btn"));
    expect(onOpenExpandedView).toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("lesson-edit-step-btn"));
    fireEvent.change(screen.getByTestId("lesson-edit-title-input"), {
      target: { value: "Check complement" },
    });
    fireEvent.change(screen.getByTestId("lesson-edit-explanation-input"), {
      target: { value: "We look up `target - x`." },
    });
    fireEvent.click(screen.getByTestId("lesson-save-step-btn"));

    expect(onUpdateStep).toHaveBeenCalledWith({
      stepIndex: 0,
      title: "Check complement",
      explanation: "We look up `target - x`.",
    });
  });

  it("exposes AI-safe notebook MCP tools and guards learner-authored blocks", async () => {
    const hub = new DsaBridgeHub();
    const server = createDsaMcpServer(hub, "core");
    expect(server).toBeDefined();

    // Seed a learner-authored note directly via internal map simulation through create + checking guard
    const createdAi = await hub.executeTool("create_notebook_block", {
      kind: "sticky",
      category: "insight",
      content: "AI observation",
    });
    const aiBlock = createdAi.block as NotebookBlock;
    expect(aiBlock.author).toBe("ai");

    const content = await hub.executeTool("get_notebook_content", {});
    expect(content.blockCount).toBe(1);
    expect((content.summary as { aiAuthored: number }).aiAuthored).toBe(1);

    const annotated = await hub.executeTool("annotate_notebook", {
      content: "What if the array has duplicates?",
      targetBlockId: aiBlock.id,
      category: "question",
    });
    expect((annotated.block as NotebookBlock).author).toBe("ai");

    const organized = await hub.executeTool("organize_notebook_sections", {
      title: "Key Notes",
      blockIds: [aiBlock.id, (annotated.block as NotebookBlock).id],
    });
    expect((organized.section as NotebookBlock).kind).toBe("section");

    // Simulate learner-authored block on the same page
    const learnerBlock = createNotebookBlock("richtext", { x: 40, y: 40 });
    (hub as any).notebookBlocksByPage.set("default::page-1", [
      ...(hub as any).notebookBlocksByPage.get("default::page-1"),
      learnerBlock,
    ]);

    await expect(
      hub.executeTool("update_notebook_block", {
        blockId: learnerBlock.id,
        patch: { content: "overwritten" },
      }),
    ).rejects.toMatchObject({ code: "LEARNER_OWNED_BLOCK" });

    await expect(
      hub.executeTool("delete_notebook_block", {
        blockId: learnerBlock.id,
      }),
    ).rejects.toMatchObject({ code: "LEARNER_OWNED_BLOCK" });

    // Updating AI block works normally
    const updAi = await hub.executeTool("update_notebook_block", {
      blockId: aiBlock.id,
      patch: { content: "Updated AI observation" },
    });
    expect((updAi.block as { content: string }).content).toBe("Updated AI observation");

    hub.close();
  });
});
