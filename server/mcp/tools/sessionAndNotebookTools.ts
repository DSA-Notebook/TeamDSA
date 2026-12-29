import { z } from "zod";

import { lessonSchema } from "../../dsa/problemLesson";
import {
  cellSchema as cell,
  comparisonOperandSchema,
  highlightStyleSchema,
  indexSchema as index,
  primitiveValueSchema,
  structureIdSchema as structureId,
  targetSessionFields,
  type RegisterDsaToolFn,
} from "./shared";

export function registerSessionAndNotebookTools(registerDsaTool: RegisterDsaToolFn): void {
  registerDsaTool(
    "get_canvas_state",
    "Get Canvas State",
    "Read the full canonical DSA whiteboard state (structures, pointers, variables, highlights, comparisons, user-drawn annotations, selection) plus active learningSession and learningProgress. Call before editing and again to verify final state.",
    {
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "list_structures",
    "List Structures",
    "List all DSA structures, pointers, and variables currently on the active whiteboard.",
    {
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "list_sessions",
    "List Sessions",
    "Call this first to list connected whiteboards. Inspect get_notebook_content then use create_problem_lesson for a complete new walkthrough. When multiple sessions are connected, pass the target sessionId explicitly on subsequent tool calls.",
    {},
  );

  // 6. Learning Session & Visual Teaching Tools
  const interactionStyleSchema = z.enum(["teach", "practice", "collaborate"]);

  registerDsaTool(
    "create_learning_session",
    "Create Learning Session",
    "Start the interactive timeline. For a new problem use create_problem_note first. A checkpoint block can display the recorded steps for review. To link steps to code lines, create a 'code' notebook block first and pass its ID as codeBlockId. Supply initialExplanation to capture Step 1 from the current canvas state.",
    {
      title: z.string().min(1).describe("Lesson title shown to the learner, e.g. 'Finding the Largest Element in an Array'."),
      topic: z.string().optional().describe("Optional DSA topic tag, e.g. 'Arrays / Linear Scan'."),
      initialExplanation: z
        .string()
        .optional()
        .describe("Optional Step 1 teaching explanation. When provided, captures the current canvas state as Step 1."),
      initialStepTitle: z
        .string()
        .optional()
        .describe("Optional short title for Step 1 when initialExplanation is provided."),
      mode: interactionStyleSchema
        .optional()
        .describe("(Deprecated / optional) Legacy workspace style hint ('teach' | 'practice' | 'collaborate'); workspace is now unified and modeless."),
      codeBlockId: z
        .string()
        .nullable()
        .optional()
        .describe("Optional canvas code block ID to link with Step 1."),
      codeLine: z
        .number()
        .int()
        .min(1)
        .nullable()
        .optional()
        .describe("Optional 1-based code line to associate with Step 1."),
      codeLines: z
        .array(z.number().int().min(1))
        .nullable()
        .optional()
        .describe("Optional list of 1-based code lines associated with Step 1."),
      code: z
        .string()
        .optional()
        .describe("Optional code snippet to associate with Step 1."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "add_learning_step",
    "Add Learning Step",
    "Record the current whiteboard state as the next checkpoint in the active learning session. Call AFTER mutating the canvas for each meaningful step; explain what changed, why (including invariant/edge-case notes), and pass codeBlockId + 1-based codeLine.",
    {
      title: z
        .string()
        .optional()
        .describe("Short step title, e.g. 'Compare index 1 (25) with largest (10)'."),
      explanation: z
        .string()
        .min(1)
        .describe("Clear teaching explanation describing what happened and why in this step."),
      codeBlockId: z
        .string()
        .nullable()
        .optional()
        .describe("Optional canvas code block ID to link with this step."),
      codeLine: z
        .number()
        .int()
        .min(1)
        .nullable()
        .optional()
        .describe("Optional 1-based code line to highlight when this step is active."),
      codeLines: z
        .array(z.number().int().min(1))
        .nullable()
        .optional()
        .describe("Optional list of 1-based code lines to highlight when this step is active."),
      code: z
        .string()
        .optional()
        .describe("Optional code snippet associated with this step."),
      operations: z
        .array(
          z.object({
            id: z.string(),
            tool: z.string(),
            args: z.record(z.unknown()),
            summary: z.string(),
            timestamp: z.number(),
          }),
        )
        .optional()
        .describe("Optional explicit operation log. If omitted, automatically attaches recent DSA operations performed since the previous step."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "get_learning_session",
    "Get Learning Session",
    "Inspect the active learning session, all recorded steps, diffs, current step index, and whether the learner has modified the current step.",
    {
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "go_to_learning_step",
    "Go To Learning Step",
    "Navigate to a specific zero-based step index in the active learning session and synchronize the whiteboard canvas to that checkpoint while preserving handwritten notes. After recording a full lesson, call with stepIndex: 0 so the learner starts at Step 1.",
    {
      stepIndex: z.number().int().min(0).describe("Zero-based step index to jump to."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "next_learning_step",
    "Next Learning Step",
    "Advance to the next teaching step and update the live whiteboard canvas accordingly.",
    {
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "previous_learning_step",
    "Previous Learning Step",
    "Return to the previous teaching step and restore the whiteboard canvas checkpoint while preserving handwritten annotations.",
    {
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "update_learning_explanation",
    "Update Learning Explanation",
    "Refine or clarify the teaching explanation, title, or linked code line/block for the current or specified learning step.",
    {
      explanation: z.string().min(1).optional().describe("Updated explanation text."),
      title: z.string().optional().describe("Optional updated step title."),
      codeLine: z.number().int().min(1).nullable().optional().describe("Optional 1-based code line link (null to unlink)."),
      codeLines: z.array(z.number().int().min(1)).nullable().optional().describe("Optional list of 1-based code lines (null to unlink)."),
      codeBlockId: z.string().nullable().optional().describe("Optional code block ID link (null to unlink)."),
      stepIndex: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe("Optional zero-based step index; defaults to the current step."),
      ...targetSessionFields,
    },
  );

  // 6c. Notebook Content Tools (Phase 3 — AI-Safe Collaboration)
  const noteAttachmentSchema = z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("pointer"), pointerId: z.string(), pointerName: z.string() }),
    z.object({ kind: z.literal("structure"), structureId: z.string(), label: z.string().optional() }),
    z.object({
      kind: z.literal("element"),
      structureId: z.string(),
      elementId: z.string().optional(),
      index: z.number().int().min(0).optional(),
      label: z.string().optional(),
    }),
    z.object({ kind: z.literal("node"), nodeId: z.string(), label: z.string().optional() }),
    z.object({ kind: z.literal("code_line"), codeBlockId: z.string(), line: z.number().int().min(1) }),
  ]);

  registerDsaTool(
    "create_problem_lesson",
    "Create a complete lesson",
    "Preferred for a new lesson on a page without a timeline. Supply content and ordered {tool,args} DSA operations. No coordinates needed. The first checkpoint is shown immediately. Use teachingStyle concept for short explanations. Validate afterwards. Reuse batchId when retrying.",
    { ...lessonSchema.shape, ...targetSessionFields },
  );
  registerDsaTool(
    "validate_lesson",
    "Check lesson integrity",
    "Read-only checks for pointer bounds, structure references, code links, formulas, overlaps and timeline entry. Review warnings and errors before presenting a lesson.",
    { ...targetSessionFields },
  );
  registerDsaTool(
    "organize_workspace",
    "Organize notebook blocks",
    "Only when requested by the learner. Arrange unlocked blocks using the notebook layout presets. Undo is available on the canvas.",
    {
      preset: z.enum(["grid", "teaching"]).default("teaching"),
      batchId: z.string().trim().min(1).optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool("get_student_preferences", "Get Student Preferences",
    "Read preferred code language, explanation depth, revision and motion preferences for the connected notebook.",
    { ...targetSessionFields },
  );
  registerDsaTool(
    "get_notebook_content",
    "Get Notebook Content",
    "Read student preferences and all notebook blocks on the active page (headings, notes, stickies, code blocks, problems, sections, checklists, checkpoint views) with bounding boxes and author tags. Call before creating blocks so new AI blocks never overlap or overwrite learner work.",
    { ...targetSessionFields },
  );

  registerDsaTool(
    "create_problem_note",
    "Create Problem Heading and Problem Note",
    "Use once for each new DSA problem. Adds a heading above a native problem block in one update. Inspect get_notebook_content first and reuse existing work. Omit coordinates for the column left of the default diagram, or set both at the heading's top left clear of diagrams. Keep the solution in separate blocks.",
    {
      title: z.string().trim().min(1).describe("Problem name, e.g. Minimum Size Subarray Sum."),
      heading: z.string().trim().min(1).optional().describe("Defaults to the title. Can add a topic or problem number."),
      statement: z.string().trim().min(1).describe("State the task, inputs and expected result without giving away the algorithm."),
      difficulty: z.enum(["easy", "medium", "hard"]).optional(),
      tags: z.array(z.string()).optional(),
      examples: z.array(z.object({ input: z.string(), output: z.string(), explanation: z.string().optional() })).optional(),
      constraints: z.array(z.string()).optional(),
      x: z.number().optional(),
      y: z.number().optional(),
      width: z.number().min(320).optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "create_notebook_block",
    "Create Notebook Block",
    "For a new problem use create_problem_note. For individual blocks use heading (text, level), problem (title, statement, examples, constraints), checkpoint (layout, showDiffs), section (title, tint, groupRole), divider (title), richtext, sticky, checklist or code. Omit x/y for automatic placement outside sections. Give explicit positions inside sections. Create code before linking steps.",
    {
      id: z.string().optional(),
      kind: z.enum(["heading", "richtext", "sticky", "code", "checklist", "section", "divider", "problem", "checkpoint"]),
      x: z.number().optional(),
      y: z.number().optional(),
      width: z.number().optional(),
      height: z.number().optional(),
      nearBlockId: z.string().optional().describe("Optional block ID to place beside without overlap."),
      sectionId: z.string().optional().describe("Optional section ID to place inside."),
      groupRole:z.enum(["problem","approach","general"]).optional(),
      title: z.string().optional(),
      level: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
      text: z.string().optional(),
      content: z.string().optional(),
      category: z.enum(["general", "observation", "important", "mistake", "insight", "question", "blank"]).optional(),
      language: z.enum(["python", "javascript", "typescript", "cpp", "java", "pseudocode"]).optional(),
      code: z.string().optional(),
      highlightedLines: z.array(z.number().int().min(1)).optional(),
      items: z.array(z.object({ text: z.string(), checked: z.boolean().optional() })).optional(),
      tint: z.enum(["neutral", "blue", "green", "amber", "purple", "rose"]).optional(),
      status: z.enum(["none", "rough", "failed", "working", "optimal"]).optional(),
      timeComplexity: z.string().optional(),
      spaceComplexity: z.string().optional(),
      difficulty: z.enum(["easy", "medium", "hard"]).optional(),
      tags: z.array(z.string()).optional(),
      statement: z.string().optional(),
      examples: z.array(z.object({ input: z.string(), output: z.string(), explanation: z.string().optional() })).optional(),
      constraints: z.array(z.string()).optional(),
      attachment: noteAttachmentSchema.optional(),
      layout: z.enum(["vertical", "horizontal"]).optional(),
      showDiffs: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "annotate_notebook",
    "Annotate Notebook (Non-Destructive)",
    "Place a concise AI-authored sticky annotation (question, observation, insight, or mistake) beside a target notebook block or attached to a pointer/structure/node/code line without modifying learner notes.",
    {
      content: z.string().min(1),
      category: z.enum(["question", "observation", "insight", "mistake"]).optional(),
      title: z.string().optional(),
      targetBlockId: z.string().optional().describe("Optional block ID to place the annotation beside."),
      attachment: noteAttachmentSchema.optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "update_notebook_block",
    "Update Notebook Block",
    "Update an AI-authored notebook block. Refuses to overwrite learner-authored blocks unless force: true is explicitly requested by the learner.",
    {
      blockId: z.string().min(1),
      patch: z.record(z.unknown()),
      force: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "delete_notebook_block",
    "Delete Notebook Block",
    "Delete an AI-authored notebook block. Refuses to delete learner-authored blocks unless force: true is explicitly requested by the learner.",
    {
      blockId: z.string().min(1),
      force: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "organize_notebook_sections",
    "Organize Blocks Into Section",
    "Wrap existing notebook blocks inside a new AI-created section frame while preserving every learner-authored block's exact text and content.",
    {
      title: z.string().min(1),
      blockIds: z.array(z.string().min(1)).min(1),
      tint: z.enum(["neutral", "blue", "green", "amber", "purple", "rose"]).optional(),
      status: z.enum(["none", "rough", "failed", "working", "optimal"]).optional(),
      timeComplexity: z.string().optional(),
      spaceComplexity: z.string().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "get_learning_progress",
    "Get Learning Progress",
    "Return concise progress metrics (step number, total steps, completion percentage, mode, and user-edit flag) for the active learning session.",
    {
      ...targetSessionFields,
    },
  );

  // 6b. HashMap / HashSet, Call Stack, Sliding Windows, Patterns & Socratic Hints
  registerDsaTool(
    "create_hashmap",
    "Create HashMap / HashSet",
    "Create a live key-value HashMap or HashSet structure on the canvas (accessible in formulas via map[key], has(map, key), map.size).",
    {
      id: z.string().optional(),
      label: z.string().optional(),
      variant: z.enum(["map", "set"]).optional(),
      entries: z
        .array(z.object({ key: z.union([z.string(), z.number()]), value: primitiveValueSchema.optional() }))
        .optional(),
      overwrite: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "hashmap_put",
    "Put HashMap / HashSet Entry",
    "Insert, update, or increment a key in a HashMap or add a key to a HashSet.",
    {
      mapId: z.string().min(1),
      key: z.union([z.string(), z.number()]),
      value: primitiveValueSchema.optional(),
      increment: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "hashmap_delete",
    "Delete HashMap / HashSet Entry",
    "Delete a key from a HashMap or HashSet.",
    {
      mapId: z.string().min(1),
      key: z.union([z.string(), z.number()]),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "hashmap_lookup",
    "Lookup HashMap / HashSet Key",
    "Look up a key in a HashMap or HashSet and highlight the matching entry if found.",
    {
      mapId: z.string().min(1),
      key: z.union([z.string(), z.number()]),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "create_call_stack",
    "Create Recursion Call Stack",
    "Create a visual recursion call stack showing active and waiting function frames with return values. Pass frames: [] for an empty stack. Omission starts with a sample dfs(root) frame.",
    {
      id: z.string().optional(),
      label: z.string().optional(),
      frames: z
        .array(
          z.object({
            fnName: z.string().min(1),
            argsSummary: z.string().optional(),
            returnValue: primitiveValueSchema.optional(),
            status: z.enum(["active", "waiting", "returned"]).optional(),
          }),
        )
        .optional(),
      overwrite: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "call_stack_push",
    "Push Call Stack Frame",
    "Push a new active recursion frame. Set memoized for an actual cached result.",
    {
      memoized:z.boolean().optional(),
      stackId: z.string().min(1),
      fnName: z.string().min(1),
      argsSummary: z.string().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "call_stack_pop",
    "Pop Call Stack Frame",
    "Return from the top active frame of a Call Stack with an optional return value.",
    {
      stackId: z.string().min(1),
      returnValue: primitiveValueSchema.optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "create_window",
    "Create Sliding Window Bracket",
    "Add a named range band between inclusive indices or pointers. Numeric ranges show their live sum.",
    {
      rangeKind:z.enum(["sorted","unsorted","partition","window"]).optional(),
      id: z.string().optional(),
      label: z.string().optional(),
      arrayId: z.string().optional(),
      structureId: z.string().optional(),
      startPointerId: z.string().optional(),
      endPointerId: z.string().optional(),
      startIndex: z.number().int().min(0).optional(),
      endIndex: z.number().int().min(0).optional(),
      color: z.string().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "remove_window",
    "Remove Sliding Window Bracket",
    "Remove a sliding-window range bracket from the canvas.",
    {
      windowId: z.string().min(1),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "load_pattern",
    "Load DSA Pattern Starter",
    "Populate the canvas with a ready-to-solve DSA pattern starter (two_pointers, binary_search, sliding_window, reverse_linked_list, fast_slow_pointers, bfs_graph).",
    {
      pattern: z.enum([
        "two_pointers",
        "binary_search",
        "sliding_window",
        "reverse_linked_list",
        "fast_slow_pointers",
        "bfs_graph",
      ]),
      clearExisting: z.boolean().optional().describe("Only set true when the user explicitly requests replacing existing work. Otherwise use a blank page."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "get_socratic_hint",
    "Get Socratic Hint (No Spoilers)",
    "Inspect the learner's live whiteboard state (arrays, linked lists, pointers, formulas, failing invariants, windows) and return a Socratic guiding question without spoiling the final answer.",
    {
      learnerQuestion: z.string().optional(),
      ...targetSessionFields,
    },
  );

}
