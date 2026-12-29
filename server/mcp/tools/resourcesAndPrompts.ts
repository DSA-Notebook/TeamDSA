import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { optionalBlocks, problemWorkflow } from "./instructions";
import type { DsaToolExecutor } from "./shared";

export function registerResourcesAndPrompts(
  server: McpServer,
  executor: DsaToolExecutor,
): void {

  // 7. MCP Resources
  server.registerResource(
    "canvas-state",
    "dsa://canvas/state",
    {
      title: "Active DSA Whiteboard State",
      description:
        "Canonical JSON snapshot of the active DSA Notebook canvas (structures, pointers, variables, highlights, user annotations, and selection).",
      mimeType: "application/json",
    },
    async () => {
      const stateResult = await executor.executeTool("get_canvas_state", {});
      return {
        contents: [
          {
            uri: "dsa://canvas/state",
            mimeType: "application/json",
            text: JSON.stringify(stateResult, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    "sessions",
    "dsa://sessions",
    {
      title: "Connected Whiteboard Sessions",
      description: "Active browser whiteboard sessions connected to DSA Notebook.",
      mimeType: "application/json",
    },
    async () => {
      const sessionsResult = await executor.executeTool("list_sessions", {});
      return {
        contents: [
          {
            uri: "dsa://sessions",
            mimeType: "application/json",
            text: JSON.stringify(sessionsResult, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    "learning-session",
    "dsa://learning/session",
    {
      title: "Active Learning Session",
      description:
        "Structured step-by-step teaching session, current step explanation, state checkpoints, semantic diffs, and learner progress.",
      mimeType: "application/json",
    },
    async () => {
      const sessionResult = await executor.executeTool(
        "get_learning_session",
        {},
      );
      return {
        contents: [
          {
            uri: "dsa://learning/session",
            mimeType: "application/json",
            text: JSON.stringify(sessionResult, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    "notebook-content",
    "dsa://notebook/content",
    {
      title: "Active Notebook Content",
      description:
        "All notebook blocks (headings, notes, stickies, code blocks, problem statements, sections, checkpoints) on the active page.",
      mimeType: "application/json",
    },
    async () => {
      const contentResult = await executor.executeTool(
        "get_notebook_content",
        {},
      );
      return {
        contents: [
          {
            uri: "dsa://notebook/content",
            mimeType: "application/json",
            text: JSON.stringify(contentResult, null, 2),
          },
        ],
      };
    },
  );

  // 8. MCP Teaching & Coaching Prompts
  server.registerPrompt(
    "teach_concept",
    {
      title: "Teach a DSA Concept Interactively",
      description:
        "Guide an interactive step-by-step DSA Notebook lesson with linked code, invariant sticky, edge-case checklist, checkpoints, and a rewind to Step 1.",
      argsSchema: {
        concept: z.string().min(1).describe("DSA concept to teach, e.g. 'Finding the Largest Element in an Array'."),
        example: z.string().optional().describe("Optional example input, e.g. '[14, 3, 27, 9, 41, 18]'."),
        language: z.string().optional().describe("Optional language override. Defaults to the notebook preference."),
      },
    },
    async ({ concept, example, language }) => ({
      description: `Interactive DSA Notebook lesson for: ${concept}`,
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: [
              `Teach the DSA concept "${concept}" interactively on the live DSA Notebook whiteboard.`,
              example ? `Use example input: ${example}.` : "Choose a small, illustrative example that shows both update and non-update cases (avoid trivial sorted inputs).",
              `Use ${language || "the preferredLanguage from get_notebook_content"} for the linked code block.`,
              "",
              "Follow this workflow:",
              "1. Call list_sessions, then get_canvas_state and get_notebook_content. Keep learner-authored blocks untouched and place new blocks clear of existing ones. Note which sessionId you updated.",
              problemWorkflow,
              "Use teachingStyle concept for a simple concept. Only follow the manual instructions below for incremental edits.",
              optionalBlocks,
              "2. Add linked code. Use a sticky for an insight or a checklist for edge cases only where helpful.",
              "3. Set up the initial data structure, pointers, tracked variables/formulas, and semantic highlights on the canvas. Call create_learning_session with initialExplanation, initialStepTitle, codeBlockId, and 1-based codeLine.",
              "4. Walk through each meaningful iteration incrementally: mutate the canvas (move_pointer, compare_elements with highlightOperands: false when keeping custom highlights, set_variable, highlight_elements), then call add_learning_step linked to the active codeBlockId + codeLine with a clear 'what + why + invariant' explanation.",
              "5. Finish with a clean result checkpoint (clear_highlights with clearComparisons: true, mark processed items 'visited', highlight the answer 'found', and annotate the key element only if useful).",
              "6. Call go_to_learning_step({ stepIndex: 0 }) so the learner starts at Step 1 and can step through with Next/Previous, then verify with get_canvas_state.",
              "7. End with a concise chat summary covering core idea, invariant, matching code, step trace, complexity, edge cases, and blocks added.",
            ].join("\n"),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "walkthrough_algorithm",
    {
      title: "Live Algorithm Walkthrough",
      description:
        "Trace an algorithm on a concrete input step by step with live comparisons, pointer movement, reactive variables, and checkpoints.",
      argsSchema: {
        algorithm: z.string().min(1).describe("Algorithm name, e.g. 'Binary Search' or 'Two Pointers'."),
        input: z.string().optional().describe("Optional input data, e.g. 'nums = [2, 5, 8, 12, 16], target = 12'."),
        language: z.string().optional().describe("Optional language override. Defaults to the notebook preference."),
      },
    },
    async ({ algorithm, input, language }) => ({
      description: `Live algorithm walkthrough for: ${algorithm}`,
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: [
              `Run a live step-by-step walkthrough of "${algorithm}" on the DSA Notebook whiteboard.`,
              input ? `Input: ${input}.` : "Choose a concise input that demonstrates the key decision branches.",
              `Use ${language || "the preferredLanguage from get_notebook_content"} if creating a code block.`,
              "Inspect with list_sessions, get_canvas_state, and get_notebook_content first.",
              problemWorkflow,
              optionalBlocks,
              "Only for manual edits: create a linked code block if none matches, record every meaningful state transition via create_learning_session + add_learning_step (linked via codeBlockId/codeLine), rewind to stepIndex 0, verify with get_canvas_state, and summarize the trace and complexity.",
            ].join("\n"),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "socratic_hint",
    {
      title: "Socratic Hint (No Spoilers)",
      description:
        "Coach the learner from their live whiteboard state using a guiding question without spoiling the final answer.",
      argsSchema: {
        question: z.string().optional().describe("Optional question from the learner."),
      },
    },
    async ({ question }) => ({
      description: "Non-spoiling Socratic hint from the live whiteboard state",
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: [
              "Inspect the live whiteboard using list_sessions, get_canvas_state, get_notebook_content, and get_socratic_hint.",
              question ? `Learner question: "${question}"` : "The learner wants a gentle nudge on their current canvas state.",
              "Do NOT spoil the full solution or overwrite learner work. Ask one crisp Socratic guiding question anchored to the exact structure, pointer, variable, or note on the canvas.",
            ].join("\n"),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "review_notebook",
    {
      title: "Non-Destructive Notebook Review",
      description:
        "Review learner notes, code, and canvas state and attach concise AI sticky annotations without editing learner-authored blocks.",
      argsSchema: {
        focus: z.string().optional().describe("Optional focus area, e.g. 'edge cases', 'time complexity', or 'invariant'."),
      },
    },
    async ({ focus }) => ({
      description: "Non-destructive review of the active DSA Notebook page",
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: [
              "Review the active DSA Notebook page non-destructively.",
              focus ? `Focus on: ${focus}.` : "Check invariants, potential bugs, edge cases, and complexity claims.",
              "Call list_sessions, get_notebook_content, and get_canvas_state first. NEVER modify or delete learner-authored blocks. Use annotate_notebook (question, observation, insight, or mistake) attached to the relevant block, pointer, structure, element, or code line, then summarize your feedback concisely in chat.",
            ].join("\n"),
          },
        },
      ],
    }),
  );
}
