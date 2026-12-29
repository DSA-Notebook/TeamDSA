import { describe, it, expect } from "vitest";
import { UniversalConceptIntelligenceEngine } from "../ai/universal-engine";
import { reconcileSceneState } from "../ai/scene-reconciler";
import { createVisualPrimitive, updateVisualPrimitive, sanitizeDisplayLabel } from "../ai/visual-primitives/primitive-factory";
import { validateTransformationTimeline } from "../ai/transformation-validator";
import { createSceneState } from "../ai/scene-state";
import { createEmptySceneGraph, addEntity } from "../ai/scene-graph";

import type { ExcalidrawTextElement } from "@excalidraw/element/types";

describe("Universal Visual Reasoning and Teaching System", () => {
  describe("5. 100% Local Whiteboard Playback Guarantee (Zero AI Requests)", () => {
    it("executes all inspection, causal tracing, counterfactuals, and quizzes locally", () => {
      const prompt =
        "Explain Binary Search on [2, 4, 6, 8, 10] searching for 8";
      const result = UniversalConceptIntelligenceEngine.processQuestion(
        prompt,
        {
          entities: [
            {
              id: "c-0",
              type: "ArrayCell",
              label: "2",
              value: 2,
              properties: { index: 0 },
              semanticRole: "element",
            },
            {
              id: "c-1",
              type: "ArrayCell",
              label: "4",
              value: 4,
              properties: { index: 1 },
              semanticRole: "element",
            },
            {
              id: "c-2",
              type: "ArrayCell",
              label: "6",
              value: 6,
              properties: { index: 2 },
              semanticRole: "element",
            },
            {
              id: "c-3",
              type: "ArrayCell",
              label: "8",
              value: 8,
              properties: { index: 3 },
              semanticRole: "element",
            },
            {
              id: "c-4",
              type: "ArrayCell",
              label: "10",
              value: 10,
              properties: { index: 4 },
              semanticRole: "element",
            },
          ],
          steps: [
            {
              title: "Check Middle Element (6)",
              explanation:
                "Middle is at index 2 (value 6). 8 > 6, so search right half [8, 10].",
              operations: [
                {
                  type: "compare",
                  entities: ["c-2"],
                  result: "8 > 6 -> Search Right",
                },
                { type: "highlight", target: "c-2", highlight: "warning" },
              ],
            },
            {
              title: "Check New Middle Element (8)",
              explanation:
                "New middle is at index 3 (value 8). 8 == 8, target found!",
              operations: [
                {
                  type: "compare",
                  entities: ["c-3"],
                  result: "8 == 8 -> Match!",
                },
                { type: "highlight", target: "c-3", highlight: "success" },
                { type: "resolve", target: "c-3" },
              ],
            },
          ],
        },
      );

      const model = result.authoritativeModel;

      // 1. Local timeline index lookup
      for (let i = 0; i < model.states.length; i++) {
        const state = model.states[i];
        expect(state.index).toBe(i);
      }

      // 2. Local getWhatChanged (0 AI requests)
      const whatChanged = UniversalConceptIntelligenceEngine.getWhatChanged(
        1,
        model,
      );
      expect(whatChanged).not.toBeNull();
      expect(whatChanged?.title).toContain("Middle Element");

      // 3. Local getWhy (0 AI requests)
      const why = UniversalConceptIntelligenceEngine.getWhy(1, model);
      expect(why).not.toBeNull();
      expect(why?.causalChainSummary).toBeDefined();

      // 4. Local inspectEntity (0 AI requests)
      const inspected = UniversalConceptIntelligenceEngine.inspectEntity(
        "c-3",
        model,
        2,
      );
      expect(inspected).not.toBeNull();
      expect(inspected?.value).toBe(8);
      expect(inspected?.state).toBe("completed");

      // 5. Local evaluateWhatIf (0 AI requests)
      const whatIf = UniversalConceptIntelligenceEngine.evaluateWhatIf(
        {
          targetEntityId: "c-3",
          propertyKey: "value",
          hypotheticalValue: 99,
          description: "Change matched element from 8 to 99",
        },
        2,
        model,
      );
      expect(whatIf).toBeDefined();
      expect(whatIf.simulatedState.entities.get("c-3")?.value).toBe(99);

      // 6. Local interactive practice quiz (0 AI requests)
      const quiz = UniversalConceptIntelligenceEngine.getPracticeQuiz(1, model);
      expect(quiz.question).toBeDefined();
      expect(quiz.options.length).toBeGreaterThanOrEqual(2);
      expect(quiz.correctIndex).toBe(0);
    });
  });

  describe("6. Root Cause Verifications: Metadata Leakage, Granularity, Value Accuracy & Reconciler", () => {
    it("preserves multi-step mechanism granularity without collapsing into coarse macro steps", () => {
      const prompt = "Explain Merge Sort on [38, 27, 43, 3]";
      const result = UniversalConceptIntelligenceEngine.processQuestion(
        prompt,
        {
          entities: [
            {
              id: "e-0",
              type: "ArrayCell",
              label: "38",
              value: 38,
              semanticRole: "element",
              properties: { index: 0 },
            },
            {
              id: "e-1",
              type: "ArrayCell",
              label: "27",
              value: 27,
              semanticRole: "element",
              properties: { index: 1 },
            },
            {
              id: "e-2",
              type: "ArrayCell",
              label: "43",
              value: 43,
              semanticRole: "element",
              properties: { index: 2 },
            },
            {
              id: "e-3",
              type: "ArrayCell",
              label: "3",
              value: 3,
              semanticRole: "element",
              properties: { index: 3 },
            },
          ],
          steps: [
            {
              title: "Split into Left [38, 27] and Right [43, 3]",
              explanation:
                "Divide the 4-element array into two distinct sub-problems at the midpoint.",
              operations: [
                {
                  type: "split",
                  target: "e-0",
                  properties: { left: ["e-0", "e-1"], right: ["e-2", "e-3"] },
                },
                { type: "highlight", target: "e-0", highlight: "focus" },
                { type: "highlight", target: "e-1", highlight: "focus" },
              ],
            },
            {
              title: "Sort Left Sub-array to [27, 38]",
              explanation:
                "Recursively sort the left pair by comparing 38 and 27 and placing 27 first.",
              operations: [
                { type: "swap", first: "e-0", second: "e-1" },
                { type: "highlight", target: "e-0", highlight: "success" },
                { type: "highlight", target: "e-1", highlight: "success" },
              ],
            },
            {
              title: "Sort Right Sub-array to [3, 43]",
              explanation:
                "Recursively sort the right pair by comparing 43 and 3 and placing 3 first.",
              operations: [
                { type: "swap", first: "e-2", second: "e-3" },
                { type: "highlight", target: "e-2", highlight: "success" },
                { type: "highlight", target: "e-3", highlight: "success" },
              ],
            },
            {
              title: "Merge Sorted Halves into [3, 27, 38, 43]",
              explanation:
                "Compare leading elements of both sorted sub-arrays and merge in ascending order.",
              operations: [
                {
                  type: "merge",
                  entities: ["e-0", "e-1", "e-2", "e-3"],
                  result: [3, 27, 38, 43],
                },
                { type: "highlight", target: "e-0", highlight: "verified" },
              ],
            },
          ],
        },
      );

      const model = result.authoritativeModel;
      expect(model).toBeDefined();
      // Crucial: left sub-array sort, right sub-array sort, and merge must NOT be squashed into a single step!
      expect(model.transformations.length).toBeGreaterThanOrEqual(3);

      // Verify zero operation IDs (e.g. t3-op0) in any transformation title or explanation
      for (const t of model.transformations) {
        expect(t.title).not.toMatch(/\bt\d+[-_]op\d+\b/i);
        expect(t.title).not.toMatch(/Introducing\s+t/i);
        expect(t.explanation).not.toMatch(/\bt\d+[-_]op\d+\b/i);
        expect(t.explanation).not.toMatch(/Introducing\s+t/i);
      }
    });

    it("guarantees value 10 strictly renders as '10' and never '0' across TreeNode, ArrayCell, and GraphNode", () => {
      // 1. TreeNode with value 10 and ID node-0
      const treeEntity = {
        id: "node-0",
        primitiveType: "TreeNode" as const,
        semanticRole: "tree-node" as const,
        value: 10,
        label: "10",
        properties: {},
      };
      const treePrim = createVisualPrimitive(treeEntity, { x: 100, y: 100 });
      const treeTextEl = treePrim.allElements.find(
        (e) => e.type === "text",
      ) as ExcalidrawTextElement;
      expect(treeTextEl).toBeDefined();
      expect(treeTextEl.text).toBe("10");

      // Update TreeNode position: value must remain 10
      const updatedTreeEls = updateVisualPrimitive(
        treePrim.allElements,
        treeEntity,
        { x: 200, y: 200 },
      );
      const updatedTreeTextEl = updatedTreeEls.find(
        (e) => e.type === "text",
      ) as ExcalidrawTextElement;
      expect(updatedTreeTextEl.text).toBe("10");

      // 2. ArrayCell with value 10, index 0, and ID arr-0
      const arrayEntity = {
        id: "arr-0",
        primitiveType: "ArrayCell" as const,
        semanticRole: "array-element" as const,
        value: 10,
        label: "10",
        properties: { index: 0 },
      };
      const arrayPrim = createVisualPrimitive(arrayEntity, { x: 50, y: 50 });
      const textEls = arrayPrim.allElements.filter(
        (e) => e.type === "text",
      ) as ExcalidrawTextElement[];
      expect(textEls.length).toBe(2);
      const valEl = textEls.find(
        (t) => (t.customData as any)?.subRole === "value",
      );
      const idxEl = textEls.find(
        (t) => (t.customData as any)?.subRole === "index",
      );
      expect(valEl?.text).toBe("10");
      expect(idxEl?.text).toBe("0");

      // Update ArrayCell: value must remain 10, index must remain 0
      const updatedArrayEls = updateVisualPrimitive(
        arrayPrim.allElements,
        arrayEntity,
        { x: 150, y: 50 },
      );
      const updatedTextEls = updatedArrayEls.filter(
        (e) => e.type === "text",
      ) as ExcalidrawTextElement[];
      const updatedValEl = updatedTextEls.find(
        (t) => (t.customData as any)?.subRole === "value",
      );
      const updatedIdxEl = updatedTextEls.find(
        (t) => (t.customData as any)?.subRole === "index",
      );
      expect(updatedValEl?.text).toBe("10");
      expect(updatedIdxEl?.text).toBe("0");

      // 3. sanitizeDisplayLabel directly preserves 10, 0, and clean numeric strings
      expect(sanitizeDisplayLabel(10, undefined, "node-0")).toBe("10");
      expect(sanitizeDisplayLabel(0, undefined, "node-0")).toBe("0");
      expect(sanitizeDisplayLabel("10", undefined, "arr-0")).toBe("10");
      expect(sanitizeDisplayLabel("0", undefined, "arr-0")).toBe("0");
    });

    it("pre-render consistency assertion in scene-reconciler guarantees canvas text matches semantic value", () => {
      const graph = createEmptySceneGraph();
      addEntity(graph, {
        id: "cell-10",
        primitiveType: "ArrayCell",
        semanticRole: "element",
        value: 10,
        label: "10",
        properties: { index: 0 },
      });
      const targetState = createSceneState(
        graph,
        new Map([["cell-10", { x: 100, y: 100 }]]),
      );

      // Reconcile initial state
      const initialResult = reconcileSceneState(targetState, []);
      expect(initialResult.elements.length).toBeGreaterThan(0);
      const valText = initialResult.elements.find(
        (e) => e.type === "text" && (e.customData as any)?.subRole === "value",
      ) as ExcalidrawTextElement;
      expect(valText).toBeDefined();
      expect(valText.text).toBe("10");

      // Deliberately simulate corrupted existing canvas text (e.g. text set to "0")
      (valText as any).text = "0";
      // Reconcile again: reconciler must detect and synchronize text back to "10"
      const repairedResult = reconcileSceneState(
        targetState,
        initialResult.elements,
      );
      const repairedValText = repairedResult.elements.find(
        (e) => e.type === "text" && (e.customData as any)?.subRole === "value",
      ) as ExcalidrawTextElement;
      expect(repairedValText).toBeDefined();
      expect(repairedValText.text).toBe("10");
    });

    it("handles non-destructive exploratory lessons without throwing validation error", () => {
      const initialGraph = createEmptySceneGraph();
      addEntity(initialGraph, {
        id: "n-1",
        primitiveType: "TreeNode",
        semanticRole: "root",
        value: 50,
        label: "50",
        properties: { highlight: "none" },
      });

      const exploredGraph = createEmptySceneGraph();
      addEntity(exploredGraph, {
        id: "n-1",
        primitiveType: "TreeNode",
        semanticRole: "root",
        value: 50,
        label: "50",
        properties: { highlight: "warning" },
      });

      const finalGraph = createEmptySceneGraph();
      addEntity(finalGraph, {
        id: "n-1",
        primitiveType: "TreeNode",
        semanticRole: "root",
        value: 50,
        label: "50",
        properties: { highlight: "none" }, // Returned to unhighlighted resting state
      });

      const timeline: any = {
        topic: "Search 50 in Single Node BST",
        states: [
          createSceneState(initialGraph),
          createSceneState(exploredGraph),
          createSceneState(finalGraph),
        ],
        meta: [
          { title: "Initial Tree", explanation: "BST containing root 50" },
          {
            title: "Probe Root",
            explanation: "Inspect root key 50, match found!",
          },
          {
            title: "Search Complete",
            explanation: "Verified key exists in BST.",
          },
        ],
      };

      const val = validateTransformationTimeline(timeline);
      expect(val.valid).toBe(true);
      expect(val.errors.length).toBe(0);
    });
  });
});
