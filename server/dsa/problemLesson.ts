import { z } from "zod";
import {
  DsaStateEngine,
  DsaStateError,
  executeDsaMutation,
  type DsaNotebookState,
} from "./dsaStateModel";
import {
  LearningSessionEngine,
  type LearningSessionState,
} from "./learningSessionModel";
import {
  preferencesSchema,
  type StudentPreferences,
} from "./studentPreferences";
import {
  createMcpNotebookBlock,
  estimateNotebookBlockHeight as height,
  type NotebookBlock,
  type CreateMcpNotebookBlockInput,
} from "./notebookBlockModel";

const text = z.string().trim().min(1);
const operation = z
  .object({ tool: text, args: z.record(z.unknown()) })
  .strict();
const line = z.number().int().positive();
export const lessonSchema = z.object({
  batchId: text
    .optional()
    .describe("Reuse this unique ID on retry to avoid duplicating a lesson."),
  title: text,
  statement: text,
  difficulty: z.enum(["easy", "medium", "hard"]).optional(),
  tags: z.array(text).optional(),
  examples: z
    .array(
      z.object({
        input: z.string(),
        output: z.string(),
        explanation: z.string().optional(),
      }),
    )
    .optional(),
  constraints: z.array(text).optional(),
  pattern: text.optional(),
  teachingStyle: text
    .optional()
    .describe("Use concept for a short explanation without a problem sheet."),
  initialStructures: z
    .array(operation)
    .default([])
    .describe(
      'Ordered create operations, e.g. [{"tool":"create_array","args":{"id":"nums","values":[3,1]}}]. Use unique IDs.',
    ),
  approaches: z
    .array(
      z
        .object({
          title: text,
          keyIdea: text.optional(),
          code: text.optional(),
          language: preferencesSchema.shape.preferredLanguage.optional(),
          timeComplexity: text.optional(),
          spaceComplexity: text.optional(),
        })
        .strict(),
    )
    .default([]),
  checkpoints: z
    .array(
      z
        .object({
          title: text,
          explanation: text,
          operations: z.array(operation).default([]),
          approachIndex: z
            .number()
            .int()
            .nonnegative()
            .optional()
            .describe("Zero-based approach for code links"),
          codeLine: line.optional(),
          codeLines: z.array(line).optional(),
        })
        .strict(),
    )
    .default([])
    .describe(
      "One timeline. Start with an explanation of the initial input. Each step applies its operations before capture. Code lines start at 1.",
    ),
  includeInsights: z.boolean().optional(),
  insights: z.array(text).optional(),
  mistakes: z.array(text).optional(),
});
export type LessonPage = {
  state: DsaNotebookState;
  session: LearningSessionState | null;
  blocks: NotebookBlock[];
};
export function validateLesson({ state, session, blocks }: LessonPage) {
  const checks = [
    "pointerBounds",
    "structureReferences",
    "codeLinks",
    "formulas",
    "overlaps",
    "initialStep",
  ].map((name) => ({ name, ok: true }));
  const errors: { check: string; message: string }[] = [],
    warnings: typeof errors = [];
  function issue(i: number, message: string, warning = false) {
    const check = checks[i];
    if (!warning) check.ok = false;
    (warning ? warnings : errors).push({ check: check.name, message });
  }
  function scan(s: DsaNotebookState, label: string) {
    for (const p of Object.values(s.pointers)) {
      if (p.targetKind === "null") continue;
      if (p.targetKind === "node") {
        if (!s.nodes[p.targetElementId ?? ""] && !s.nodes[p.targetStructureId])
          issue(1, label + ": missing node for " + p.name);
        continue;
      }
      const a = s.structures[p.targetStructureId];
      if (!a) {
        issue(1, label + ": missing structure for " + p.name);
        continue;
      }
      const n =
        a.kind === "array"
          ? a.elements.length
          : a.kind === "linked_list"
          ? a.nodes.length
          : a.kind === "stack" || a.kind === "queue"
          ? a.items.length
          : null;
      if (
        p.detachedReason ||
        (n !== null &&
          (p.targetIndex === null || p.targetIndex < 0 || p.targetIndex >= n))
      )
        issue(0, label + ": invalid pointer " + p.name);
    }
    for (const w of Object.values(s.windows ?? {})) {
      if (!s.structures[w.structureId])
        issue(1, label + ": missing window structure " + w.structureId);
    }
    for (const v of Object.values(s.variables))
      if (v.evaluationError)
        issue(3, label + ": " + v.name + " — " + v.evaluationError);
  }
  scan(state, "Canvas");
  if (
    session &&
    (!session.steps[0]?.initialSnapshot ||
      !session.steps[session.currentStepIndex])
  )
    issue(5, "Timeline has no accessible first or current step");
  if (session && session.currentStepIndex > 0)
    issue(5, "Timeline is currently past the first step", true);
  for (const [i, step] of (session?.steps ?? []).entries()) {
    const label = "Step " + (i + 1);
    if (!step.currentSnapshot || !step.initialSnapshot) {
      issue(5, label + ": missing snapshot");
      continue;
    }
    scan(step.currentSnapshot, label);
    if (step.modifiedByUser) scan(step.initialSnapshot, label + " (original)");
    for (const { args, tool } of step.operations) {
      for (const key of [
        "arrayId",
        "structureId",
        "listId",
        "stackId",
        "queueId",
        "treeId",
        "graphId",
        "trieId",
        "dpId",
        "mapId",
      ]) {
        const id = args[key];
        if (
          typeof id === "string" &&
          !step.currentSnapshot.structures[id] &&
          !step.initialSnapshot.structures[id] &&
          !tool.startsWith("remove_")
        )
          issue(1, label + ": missing " + id);
      }
    }
    const lines = [
      ...(step.codeLines ?? []),
      ...(step.codeLine != null ? [step.codeLine] : []),
    ];
    if (step.codeBlockId || lines.length) {
      const code = blocks.find((b) => b.id === step.codeBlockId);
      if (code?.kind !== "code") issue(2, label + ": code block is missing");
      else
        for (const l of lines)
          if (!Number.isInteger(l) || l < 1 || l > code.code.split("\n").length)
            issue(2, label + ": invalid code line " + l);
    }
  }
  for (const block of blocks) {
    if (block.kind !== "sticky" && block.kind !== "richtext") continue;
    const link = block.attachment;
    if (link?.kind === "code_line") {
      const code = blocks.find((b) => b.id === link.codeBlockId);
      if (
        code?.kind !== "code" ||
        !Number.isInteger(link.line) ||
        link.line < 1 ||
        link.line > code.code.split("\n").length
      )
        issue(2, block.id + ": invalid code attachment");
    }
  }
  for (const [i, a] of blocks.entries())
    for (const b of blocks.slice(i + 1)) {
      if (
        a.x + a.width <= b.x ||
        b.x + b.width <= a.x ||
        a.y + height(a) <= b.y ||
        b.y + height(b) <= a.y
      )
        continue;
      const contains = (s: NotebookBlock, c: NotebookBlock) =>
        s.kind === "section" &&
        c.kind !== "section" &&
        c.x >= s.x &&
        c.y >= s.y &&
        c.x + c.width <= s.x + s.width &&
        c.y + height(c) <= s.y + s.height;
      if (!contains(a, b) && !contains(b, a))
        issue(4, a.id + " overlaps " + b.id, true);
    }
  return { ok: !errors.length, checks, warnings, errors };
}

export function buildLesson(
  page: LessonPage,
  args: Record<string, unknown>,
  prefs: StudentPreferences,
  bounds?: {
    obstacles: import("./workspaceLayout").Bounds[];
    measured: Record<string, number>;
  },
) {
  const plan = lessonSchema.parse(args);
  if (
    plan.approaches.some(
      (a) => !a.keyIdea && !a.code && !a.timeComplexity && !a.spaceComplexity,
    )
  ) {
    throw new DsaStateError(
      "EMPTY_APPROACH",
      "Include a key idea, code or complexity for each approach.",
    );
  }
  if (
    page.session?.steps.length &&
    (plan.checkpoints.length || plan.initialStructures.length)
  )
    throw new DsaStateError(
      "ACTIVE_LESSON",
      "This page already has a timeline. Use another page or extend it with add_learning_step.",
    );
  const { notebookId, pageId } = page.state;
  const engine = new DsaStateEngine(notebookId, pageId);
  engine.loadSnapshot(page.state);
  // Stage every mutation privately. No writes reach the hub until validation succeeds.
  function apply(op: z.infer<typeof operation>, setup = false) {
    if (
      (setup && !op.tool.startsWith("create_")) ||
      op.args.overwrite ||
      ["load_pattern", "duplicate_bundle"].includes(op.tool) ||
      executeDsaMutation(engine, op.tool, op.args) === null
    )
      throw new DsaStateError(
        "INVALID_OPERATION",
        "Unsupported lesson operation: " + op.tool,
      );
  }
  plan.initialStructures.forEach((o) => apply(o, true));
  const blocks = [...page.blocks];
  const width = 484,
    x = -448;
  let y = Math.max(
    84,
    ...[
      ...blocks.map((b) => ({
        ...b,
        height: Math.max(height(b), bounds?.measured[b.id] ?? 0),
      })),
      ...(bounds?.obstacles ?? []),
    ]
      .filter((b) => b.x < x + width + 32 && b.x + b.width > x - 32)
      .map((b) => b.y + b.height + 36),
  );
  function put(input: CreateMcpNotebookBlockInput, indent = 0) {
    const b = createMcpNotebookBlock(blocks, {
      ...input,
      width: width - 2 * indent,
      x: x + indent,
      y,
    });
    if (b.kind === "checkpoint") b.height = 320;
    blocks.push(b);
    // Reserve wrapping space for free-height text. Code and checkpoints scroll internally.
    const rows = (value: string, limit: number) =>
      value
        .split("\n")
        .reduce((n, row) => n + Math.max(1, Math.ceil(row.length / limit)), 0);
    let h = height(b);
    if (b.kind === "heading") h = Math.max(h, 40 * rows(b.text, 25));
    if (b.kind === "richtext") h = Math.max(h, 64 + 24 * rows(b.content, 46));
    if (b.kind === "problem")
      h +=
        Math.max(0, rows(b.statement, 54) - 2) * 24 +
        Math.floor(b.tags.join(" ").length / 42) * 26 +
        b.examples.reduce(
          (n, ex) =>
            n +
            Math.max(
              0,
              rows(ex.input, 40) +
                rows(ex.output, 40) +
                rows(ex.explanation ?? "", 48) -
                3,
            ) *
              22,
          0,
        );
    y += h + 20;
    return b;
  }
  put({ kind: "heading", level: 1, text: plan.title });
  const tags = [
    ...new Set([...(plan.tags ?? []), ...(plan.pattern ? [plan.pattern] : [])]),
  ];
  if (plan.teachingStyle === "concept")
    put({ kind: "richtext", content: plan.statement });
  else
    put({
      kind: "problem",
      title: plan.title,
      statement: plan.statement,
      tags,
      examples: plan.examples,
      constraints: plan.constraints,
      difficulty: plan.difficulty,
    });
  const codeIds = plan.approaches.map((a) => {
    const section = put({
      kind: "section",
      title: a.title,
      groupRole: "approach",
      timeComplexity: a.timeComplexity,
      spaceComplexity: a.spaceComplexity,
    });
    if (section.kind !== "section") throw Error("Invalid section");
    y = section.y + 64;
    if (a.keyIdea) put({ kind: "richtext", content: a.keyIdea }, 18);
    const code = a.code
      ? put(
          {
            kind: "code",
            language: a.language ?? prefs.preferredLanguage,
            code: a.code,
            height: Math.min(
              440,
              Math.max(176, 64 + 22 * a.code.split("\n").length),
            ),
          },
          18,
        )
      : undefined;
    section.height = Math.max(128, y - section.y + 12);
    y = section.y + section.height + 28;
    return code?.id;
  });
  const insights =
    plan.includeInsights === false
      ? []
      : plan.insights ??
        (plan.includeInsights && plan.pattern ? [plan.pattern] : []);
  for (const [category, notes] of [
    ["insight", insights],
    ["mistake", plan.mistakes ?? []],
  ] as const) {
    for (const content of notes) put({ kind: "sticky", category, content });
  }
  let session = page.session;
  if (plan.checkpoints.length) {
    put({ kind: "checkpoint", title: "Walkthrough" });
    const learning = new LearningSessionEngine();
    learning.createSession({ title: plan.title, topic: plan.pattern });
    for (const [index, step] of plan.checkpoints.entries()) {
      if (
        step.approachIndex !== undefined &&
        !plan.approaches[step.approachIndex]
      )
        throw Error("Unknown approach at step " + (index + 1));
      const operations = step.operations.map((op, i) => {
        apply(op);
        return {
          ...op,
          id: "op-" + index + "-" + i,
          timestamp: Date.now(),
          summary: op.tool,
        };
      });
      learning.addStep({
        ...step,
        codeBlockId: codeIds[step.approachIndex ?? 0],
        operations,
        snapshot: engine.getSnapshot(),
      });
    }
    session = learning.getState()!;
    session.currentStepIndex = 0;
    engine.loadSnapshot(session.steps[0].currentSnapshot);
  }
  const next = { state: engine.getSnapshot(), session, blocks };
  const validation = validateLesson(next);
  if (!validation.ok)
    throw new DsaStateError(
      "INVALID_LESSON",
      validation.errors.map((e) => e.message).join(", "),
    );
  return next;
}
