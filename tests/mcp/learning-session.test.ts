import { describe, expect, it } from "vitest";

import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import {
  LearningSessionEngine,
  computeDsaStateDiff,
  hasDsaSemanticDelta,
} from "../../server/dsa/learningSessionModel";

describe("LearningSessionEngine", () => {
  it("records multi-step teaching sessions with semantic diffs and restores checkpoints on Prev/Next", () => {
    const dsa = new DsaStateEngine("nb-1", "page-1");
    const learning = new LearningSessionEngine();

    // Step 1: create array and largest=10
    dsa.createArray({ id: "nums", values: [10, 25, 7, 42, 18] });
    dsa.createPointer({ id: "ptr-i", name: "i", arrayId: "nums", index: 0 });
    dsa.createVariable({ name: "largest", value: 10 });

    const session = learning.createSession({
      title: "Finding the Largest Element",
      topic: "Arrays / Linear Scan",
      initialStepTitle: "Initialize largest and pointer i",
      initialExplanation: "Assume nums[0] = 10 is the largest so far.",
      snapshot: dsa.getSnapshot(),
      mode: "teach",
    });

    expect(session.steps).toHaveLength(1);
    expect(session.currentStepIndex).toBe(0);

    // Step 2: advance pointer i -> 1, highlight & update largest -> 25
    dsa.movePointer({ pointerId: "ptr-i", index: 1 });
    dsa.compareElements({
      left: { kind: "array_element", arrayId: "nums", index: 1 },
      right: { kind: "variable", variableName: "largest" },
      operator: ">",
    });
    dsa.setVariable({ name: "largest", value: 25 });

    const step2 = learning.addStep({
      title: "Check index 1 (25)",
      explanation: "25 > 10, so update largest to 25.",
      snapshot: dsa.getSnapshot(),
    });

    expect(step2.index).toBe(1);
    expect(step2.diffs.some((d) => d.kind === "pointer" && d.action === "moved")).toBe(
      true,
    );
    expect(step2.diffs.some((d) => d.kind === "variable" && d.action === "updated")).toBe(
      true,
    );

    // Step 3: advance pointer i -> 2 (7 < 25, keep 25)
    dsa.movePointer({ pointerId: "ptr-i", index: 2 });
    dsa.compareElements({
      left: { kind: "array_element", arrayId: "nums", index: 2 },
      right: { kind: "variable", variableName: "largest" },
      operator: ">",
    });
    const step3 = learning.addStep({
      title: "Check index 2 (7)",
      explanation: "7 is not greater than 25, so keep largest = 25.",
      snapshot: dsa.getSnapshot(),
    });
    expect(step3.index).toBe(2);

    // Navigate backward to Step 1 (index 0) and confirm DSA state reverts cleanly
    const backTo1 = learning.goToStep(0, dsa);
    expect(backTo1.step.index).toBe(0);
    expect(dsa.getSnapshot().pointers["ptr-i"].targetIndex).toBe(0);
    expect(dsa.getSnapshot().variables["largest"].value).toBe(10);

    // Navigate forward to Step 2 (index 1)
    const nextTo2 = learning.nextStep(dsa);
    expect(nextTo2.step.index).toBe(1);
    expect(dsa.getSnapshot().pointers["ptr-i"].targetIndex).toBe(1);
    expect(dsa.getSnapshot().variables["largest"].value).toBe(25);

    // Navigate backward again via previousStep
    const prevTo1 = learning.previousStep(dsa);
    expect(prevTo1.step.index).toBe(0);
    expect(dsa.getSnapshot().variables["largest"].value).toBe(10);
  });

  it("preserves student DSA edits on currentSnapshot across Next -> Previous while keeping handwritten annotations", () => {
    const dsa = new DsaStateEngine("nb-1", "page-1");
    const learning = new LearningSessionEngine();

    dsa.createArray({ id: "nums", values: [10, 25, 7] });
    dsa.createVariable({ name: "largest", value: 10 });
    learning.createSession({
      title: "Max Scan",
      initialExplanation: "Step 1 initial",
      snapshot: dsa.getSnapshot(),
    });

    dsa.updateArrayElement({ arrayId: "nums", index: 1, value: 25 });
    dsa.setVariable({ name: "largest", value: 25 });
    learning.addStep({
      title: "Step 2",
      explanation: "Inspect index 1",
      snapshot: dsa.getSnapshot(),
    });

    // Student edits nums[1] to 99 during Step 2 and adds a handwritten whiteboard annotation
    dsa.updateArrayElement({ arrayId: "nums", index: 1, value: 99 });
    dsa.applyUserCanvasSync({
      userAnnotations: [
        {
          id: "note-1",
          type: "text",
          text: "What if nums[1] is 99?",
          x: 20,
          y: 20,
          width: 140,
          height: 30,
        },
      ],
    });
    const syncRes = learning.syncUserModification(dsa.getSnapshot());
    expect(syncRes.updated).toBe(true);
    expect(syncRes.step?.modifiedByUser).toBe(true);

    // Navigate backward to Step 1 -> student annotation MUST stay intact!
    learning.previousStep(dsa);
    expect(dsa.getSnapshot().userAnnotations).toHaveLength(1);
    expect(dsa.getSnapshot().userAnnotations[0].text).toBe(
      "What if nums[1] is 99?",
    );
    expect(dsa.getSnapshot().structures.nums.elements[1].value).toBe(25);

    // Navigate forward back to Step 2 -> student's 99 edit on Step 2 MUST still be preserved!
    const backTo2 = learning.nextStep(dsa);
    expect(backTo2.step.modifiedByUser).toBe(true);
    expect(dsa.getSnapshot().structures.nums.elements[1].value).toBe(99);
    expect(dsa.getSnapshot().userAnnotations).toHaveLength(1);

    // Explicit Reset Step restores initial teacher value (25) while keeping annotation
    const reset = learning.resetStep(dsa, 1);
    expect(reset.step.modifiedByUser).toBe(false);
    expect(dsa.getSnapshot().structures.nums.elements[1].value).toBe(25);
    expect(dsa.getSnapshot().userAnnotations).toHaveLength(1);
  });

  it("ignores annotation-only updates in semantic delta check and resets full lesson cleanly", () => {
    const dsa = new DsaStateEngine("nb-1", "page-1");
    const learning = new LearningSessionEngine();

    dsa.createArray({ id: "nums", values: [5, 12] });
    learning.createSession({
      title: "Lesson",
      initialExplanation: "Start",
      snapshot: dsa.getSnapshot(),
    });
    dsa.updateArrayElement({ arrayId: "nums", index: 1, value: 15 });
    learning.addStep({
      title: "Update",
      explanation: "Changed index 1 to 15",
      snapshot: dsa.getSnapshot(),
    });

    const beforeAnno = dsa.getSnapshot();
    dsa.applyUserCanvasSync({
      userAnnotations: [
        { id: "anno-a", type: "freedraw", x: 1, y: 2, width: 10, height: 10 },
      ],
    });
    const afterAnno = dsa.getSnapshot();
    expect(hasDsaSemanticDelta(beforeAnno, afterAnno)).toBe(false);

    learning.syncUserModification(afterAnno);
    expect(learning.getCurrentStep()?.modifiedByUser).toBe(false);

    // Now make a real DSA edit, then resetLesson back to step 0
    dsa.updateArrayElement({ arrayId: "nums", index: 0, value: 100 });
    learning.syncUserModification(dsa.getSnapshot());
    expect(learning.getCurrentStep()?.modifiedByUser).toBe(true);

    const resetAll = learning.resetLesson(dsa);
    expect(resetAll.step?.index).toBe(0);
    expect(dsa.getSnapshot().structures.nums.elements[0].value).toBe(5);
    expect(
      computeDsaStateDiff(beforeAnno, resetAll.restoredState).length,
    ).toBeGreaterThan(0);
  });

  it("computes semantic diffs and restores checkpoints across linked lists, stacks, queues, trees, and graphs", () => {
    const dsa = new DsaStateEngine("nb-1", "page-1");
    const learning = new LearningSessionEngine();

    dsa.createLinkedList({ id: "ll", values: [1, 2] });
    dsa.createStack({ id: "st", values: [10] });
    dsa.createQueue({ id: "q", values: ["x"] });
    const { tree } = dsa.createTree({ id: "bst", variant: "bst", values: [50, 30] });
    dsa.createGraph({ id: "g", nodes: ["A", "B"], edges: [{ from: "A", to: "B" }] });
    dsa.createPointer({ name: "p", structureId: "bst", nodeId: tree.rootId! });

    learning.createSession({
      title: "Multi-structure Lesson",
      initialExplanation: "Initial setup",
      snapshot: dsa.getSnapshot(),
    });

    dsa.linkedListInsert({ listId: "ll", value: 3, position: "tail" });
    dsa.stackPush({ stackId: "st", value: 20 });
    dsa.queueEnqueue({ queueId: "q", value: "y" });
    dsa.treeInsertNode({ treeId: "bst", value: 70 });
    dsa.graphHighlightEdge({ graphId: "g", from: "A", to: "B", style: "found" });

    const step2 = learning.addStep({
      title: "Mutate all structures",
      explanation: "Inserted elements and highlighted graph edge.",
      snapshot: dsa.getSnapshot(),
    });
    expect(step2.diffs.filter((d) => d.kind === "structure" && d.action === "updated").length).toBe(5);

    learning.previousStep(dsa);
    expect(dsa.getLinkedList("ll").linkedList.nodes).toHaveLength(2);
    expect(dsa.getStack("st").size).toBe(1);
    expect(dsa.getQueue("q").size).toBe(1);
    expect(Object.keys(dsa.getTree("bst").tree.nodes)).toHaveLength(2);
    expect(dsa.getGraph("g").graph.edges[0].highlight).toBeUndefined();

    learning.nextStep(dsa);
    expect(dsa.getLinkedList("ll").linkedList.nodes).toHaveLength(3);
    expect(dsa.getStack("st").size).toBe(2);
    expect(dsa.getQueue("q").size).toBe(2);
    expect(Object.keys(dsa.getTree("bst").tree.nodes)).toHaveLength(3);
    expect(dsa.getGraph("g").graph.edges[0].highlight).toBe("found");
  });

  it("unifies manual recordCheckpoint steps and AI addStep steps without corrupting prior checkpoints", () => {
    const dsa = new DsaStateEngine("nb-1", "page-1");
    const learning = new LearningSessionEngine();

    // 1. User starts a timeline from scratch via recordCheckpoint
    dsa.createArray({ id: "nums", values: [10, 20, 30] });
    dsa.createPointer({ id: "ptr-i", name: "i", arrayId: "nums", index: 0 });
    const cp1 = learning.recordCheckpoint({
      snapshot: dsa.getSnapshot(),
      codeLine: 1,
      code: "i = 0\nwhile i < len(nums):\n  i += 1",
      codePreset: "custom",
    });

    expect(cp1.session.title).toBe("Checkpoint Timeline");
    expect(cp1.step.source).toBe("user");
    expect(cp1.step.codeLine).toBe(1);
    expect(cp1.step.codePreset).toBe("custom");
    expect(cp1.step.explanation.length).toBeGreaterThan(0);

    // 2. User moves pointer i -> 1 (staged onto Step 1 by syncUserModification), then clicks + Step
    dsa.movePointer({ pointerId: "ptr-i", index: 1 });
    learning.syncUserModification(dsa.getSnapshot());
    expect(learning.getState()?.steps[0].modifiedByUser).toBe(true);

    const cp2 = learning.recordCheckpoint({
      snapshot: dsa.getSnapshot(),
      codeLine: 3,
      code: "i = 0\nwhile i < len(nums):\n  i += 1",
      codePreset: "custom",
    });

    // Step 1 MUST be reverted cleanly back to index 0, NOT left corrupted at index 1!
    expect(cp2.session.steps[0].modifiedByUser).toBe(false);
    expect(cp2.session.steps[0].currentSnapshot.pointers["ptr-i"].targetIndex).toBe(0);
    expect(cp2.step.index).toBe(1);
    expect(cp2.step.source).toBe("user");
    expect(cp2.step.codeLine).toBe(3);
    expect(cp2.step.diffs.some((d) => d.kind === "pointer" && d.action === "moved")).toBe(true);

    // 3. AI adds Step 3 onto the exact same timeline
    dsa.movePointer({ pointerId: "ptr-i", index: 2 });
    const aiStep = learning.addStep({
      title: "AI check index 2",
      explanation: "Checking nums[2] = 30.",
      snapshot: dsa.getSnapshot(),
      source: "ai",
    });
    expect(aiStep.index).toBe(2);
    expect(aiStep.source).toBe("ai");

    // 4. Add a handwritten note and navigate cleanly across manual & AI steps
    dsa.applyUserCanvasSync({
      userAnnotations: [
        { id: "note-u", type: "text", text: "Keep this note", x: 10, y: 10, width: 80, height: 20 },
      ],
    });
    learning.goToStep(0, dsa);
    expect(dsa.getSnapshot().pointers["ptr-i"].targetIndex).toBe(0);
    expect(dsa.getSnapshot().userAnnotations).toHaveLength(1);
    learning.goToStep(2, dsa);
    expect(dsa.getSnapshot().pointers["ptr-i"].targetIndex).toBe(2);
    expect(dsa.getSnapshot().userAnnotations).toHaveLength(1);
  });
});
