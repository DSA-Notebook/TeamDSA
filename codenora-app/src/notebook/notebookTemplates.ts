/**
 * DSA Notebook — Optional Problem-Solving Templates (Phase 2)
 *
 * Non-compulsory starter layouts that help learners organize problem solving
 * while staying fully editable on the same infinite canvas.
 */

import type {
  ChecklistBlock,
  CodeCanvasBlock,
  HeadingBlock,
  NotebookBlock,
  ProblemBlock,
  RichTextBlock,
  SectionBlock,
  StickyNoteBlock,
} from "./notebookTypes";
import { generateNotebookBlockId } from "./notebookUtils";

export type NotebookTemplateId = "problem_sheet" | "concept_note" | "rough_work";

export const NOTEBOOK_TEMPLATE_LABELS: Record<NotebookTemplateId, string> = {
  problem_sheet: "Problem sheet",
  concept_note: "Concept",
  rough_work: "Rough work",
};

export function buildNotebookTemplate(
  templateId: NotebookTemplateId,
  origin: { x?: number; y?: number } = {},
): NotebookBlock[] {
  const ox = Math.round(origin.x ?? 80);
  const oy = Math.round(origin.y ?? 80);
  const now = Date.now();

  switch (templateId) {
    case "problem_sheet": {
      const problem: ProblemBlock = {
        id: generateNotebookBlockId("prob"),
        kind: "problem",
        title: "1. Two Sum",
        difficulty: "easy",
        tags: ["Arrays", "HashMap"],
        statement:
          "Given an array of integers `nums` and an integer `target`, return indices of the two numbers such that they add up to `target`.",
        examples: [
          {
            id: generateNotebookBlockId("ex"),
            input: "nums = [2, 7, 11, 15], target = 9",
            output: "[0, 1]",
            explanation: "Because nums[0] + nums[1] == 9.",
          },
        ],
        constraints: [
          "`2 <= nums.length <= 10^4`",
          "Exactly one valid answer exists",
        ],
        constraintsCollapsed: true,
        pinned: false,
        x: ox,
        y: oy,
        width: 440,
        createdAt: now,
        updatedAt: now,
      };

      const bruteSec: SectionBlock = {
        id: generateNotebookBlockId("sec"),
        kind: "section",
        title: "Approach 1 — Brute Force",
        tint: "amber",
        status: "rough",
        timeComplexity: "O(n²)",
        spaceComplexity: "O(1)",
        x: ox + 548,
        y: oy,
        width: 648,
        height: 256,
        orderIndex: 0,
        createdAt: now,
        updatedAt: now,
      };
      const bruteNote: RichTextBlock = {
        id: generateNotebookBlockId("note"),
        kind: "richtext",
        content:
          "Check every pair `(i, j)` with `i < j`.\n\n- Simple baseline to verify understanding\n- **Bottleneck:** repeatedly scans elements we already visited",
        x: bruteSec.x + 20,
        y: bruteSec.y + 52,
        width: 580,
        createdAt: now,
        updatedAt: now,
      };

      const optimalSec: SectionBlock = {
        id: generateNotebookBlockId("sec"),
        kind: "section",
        title: "Approach 2 — Optimal",
        tint: "blue",
        status: "optimal",
        timeComplexity: "O(n)",
        spaceComplexity: "O(n)",
        x: ox + 548,
        y: oy + 292,
        width: 648,
        height: 332,
        orderIndex: 1,
        createdAt: now,
        updatedAt: now,
      };
      const optimalCode: CodeCanvasBlock = {
        id: generateNotebookBlockId("code"),
        kind: "code",
        language: "python",
        title: "two_sum.py",
        code: [
          "def two_sum(nums, target):",
          "    seen = {}",
          "    for i, x in enumerate(nums):",
          "        need = target - x",
          "        if need in seen:",
          "            return [seen[need], i]",
          "        seen[x] = i",
        ].join("\n"),
        highlightedLines: [4, 5],
        x: optimalSec.x + 20,
        y: optimalSec.y + 52,
        width: 344,
        height: 238,
        createdAt: now,
        updatedAt: now,
      };
      const insightSticky: StickyNoteBlock = {
        id: generateNotebookBlockId("stk"),
        kind: "sticky",
        category: "insight",
        content:
          "Store each visited value → index so we can check `target - x` in $O(1)$.",
        x: optimalSec.x + 384,
        y: optimalSec.y + 52,
        width: 244,
        height: 162,
        createdAt: now,
        updatedAt: now,
      };

      const checklist: ChecklistBlock = {
        id: generateNotebookBlockId("chk"),
        kind: "checklist",
        title: "Edge cases",
        items: [
          { id: generateNotebookBlockId("ci"), text: "Duplicate values (e.g. [3,3])", checked: false },
          { id: generateNotebookBlockId("ci"), text: "Negative numbers", checked: false },
          { id: generateNotebookBlockId("ci"), text: "Do not reuse same index", checked: false },
        ],
        x: ox,
        y: oy + 412,
        width: 256,
        createdAt: now,
        updatedAt: now,
      };
      const mistakeSticky: StickyNoteBlock = {
        id: generateNotebookBlockId("stk"),
        kind: "sticky",
        category: "mistake",
        content:
          "**Watch out:** Insert `nums[i]` *after* checking the complement so you never pair an element with itself.",
        x: ox + 276,
        y: oy + 412,
        width: 232,
        height: 164,
        createdAt: now,
        updatedAt: now,
      };

      return [
        problem,
        bruteSec,
        bruteNote,
        optimalSec,
        optimalCode,
        insightSticky,
        checklist,
        mistakeSticky,
      ];
    }

    case "concept_note": {
      const heading: HeadingBlock = {
        id: generateNotebookBlockId("hd"),
        kind: "heading",
        level: 1,
        text: "Pattern / Concept Title",
        x: ox,
        y: oy,
        width: 420,
        createdAt: now,
        updatedAt: now,
      };
      const note: RichTextBlock = {
        id: generateNotebookBlockId("note"),
        kind: "richtext",
        content:
          "### Core Intuition\n\nExplain when this pattern applies and why it beats brute force.\n\n- Time: $O(n)$\n- Space: $O(1)$",
        x: ox,
        y: oy + 62,
        width: 390,
        createdAt: now,
        updatedAt: now,
      };
      const insight: StickyNoteBlock = {
        id: generateNotebookBlockId("stk"),
        kind: "sticky",
        category: "insight",
        content: "Key trigger phrase or invariant to recognize this pattern fast.",
        x: ox + 420,
        y: oy + 62,
        width: 248,
        height: 158,
        createdAt: now,
        updatedAt: now,
      };
      const code: CodeCanvasBlock = {
        id: generateNotebookBlockId("code"),
        kind: "code",
        language: "python",
        title: "template.py",
        code: [
          "def template(nums):",
          "    left = 0",
          "    for right in range(len(nums)):",
          "        # expand / shrink window",
          "        pass",
        ].join("\n"),
        highlightedLines: [],
        x: ox,
        y: oy + 244,
        width: 380,
        height: 196,
        createdAt: now,
        updatedAt: now,
      };
      const mistake: StickyNoteBlock = {
        id: generateNotebookBlockId("stk"),
        kind: "sticky",
        category: "mistake",
        content: "**Common pitfall:** Document the boundary condition or counterexample that breaks this pattern.",
        x: ox + 420,
        y: oy + 244,
        width: 248,
        height: 158,
        createdAt: now,
        updatedAt: now,
      };
      return [heading, note, insight, code, mistake];
    }

    case "rough_work": {
      const sec: SectionBlock = {
        id: generateNotebookBlockId("sec"),
        kind: "section",
        title: "Rough Work",
        tint: "amber",
        status: "rough",
        x: ox,
        y: oy,
        width: 560,
        height: 360,
        orderIndex: 0,
        createdAt: now,
        updatedAt: now,
      };
      const note: RichTextBlock = {
        id: generateNotebookBlockId("note"),
        kind: "richtext",
        content:
          "Brainstorm freely — nothing here has to be polished.\n\n- What if I sort the input first?\n- What information would I lose?\n- Can a HashMap, Stack, or Two Pointers help?",
        x: ox + 24,
        y: oy + 56,
        width: 440,
        createdAt: now,
        updatedAt: now,
      };
      return [sec, note];
    }
  }
}
