import { preferencesSchema } from "../../../server/dsa/studentPreferences";
import type {
  NotebookPageRecord,
  NotebookRecord,
} from "../platform/storage/notebookStore";
import {
  loadAllNotebooks,
  saveAllNotebooks,
  setActiveNotebookId,
} from "../platform/storage/notebookStore";
import type { NotebookBlock } from "./notebookTypes";
import { z } from "zod";

const id = z.string().min(1);
const state = z.object({
  notebookId: id,
  pageId: id,
  structures: z.record(z.object({ kind: id, id })),
  variables: z.record(z.unknown()),
  pointers: z.record(z.unknown()),
  nodes: z.record(z.unknown()),
  edges: z.record(z.unknown()),
  windows: z.record(z.unknown()).optional(),
  highlights: z.record(z.unknown()),
  comparisons: z.array(z.unknown()),
  userAnnotations: z.array(z.unknown()),
  version: z.number(),
});
const base = z.object({
  id,
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  bookmarked: z.boolean().optional(),
});
const text = z.string();
const block = z.discriminatedUnion("kind", [
  base.extend({kind:z.literal("comparison"),title:text,pageIds:z.array(id),ideas:z.record(z.string()).optional()}),
  base.extend({
    kind: z.literal("problem"),
    title: text,
    statement: text,
    difficulty: z.enum(["easy", "medium", "hard"]),
    status: z.enum(["learning", "needs_revision", "mastered"]).optional(),
    tags: z.array(text),
    constraints: z.array(text),
    examples: z.array(z.object({ input: text, output: text })),
  }),
  base.extend({ kind: z.literal("heading"), text }),
  base.extend({ kind: z.literal("richtext"), content: text }),
  base.extend({
    kind: z.literal("sticky"),
    content: text,
    category: z.enum([
      "general",
      "important",
      "observation",
      "question",
      "insight",
      "mistake",
      "blank",
    ]),
  }),
  base.extend({
    kind: z.literal("code"),
    code: text,
    language: preferencesSchema.shape.preferredLanguage,
  }),
  base.extend({
    kind: z.literal("checklist"),
    items: z.array(z.object({ text, checked: z.boolean() })),
  }),
  base.extend({
    kind: z.literal("section"),
    title: text,
    height: z.number(),
    solutionHidden: z.boolean().optional(),
  }),
  base.extend({ kind: z.literal("divider"), label: text.optional() }),
  base.extend({ kind: z.literal("checkpoint") }),
]);
const unique = (items: { id: string }[]) =>
  new Set(items.map((i) => i.id)).size === items.length;
const archive = z.object({
  format: z.literal("dsanb"),
  version: z.literal(1),
  notebook: z
    .object({
      id,
      title: id,
      createdAt: z.number(),
      updatedAt: z.number(),
      activePageId: id,
      preferences: preferencesSchema.optional(),
      pages: z
        .array(
          z.object({
            id,
            name: text,
            lessonId: id,
            orderIndex: z.number(),
            createdAt: z.number(),
            updatedAt: z.number(),
            elements: z.array(z.object({ id, type: id })),
            files: z.record(z.object({ id, dataURL: text })).optional(),
            notebookBlocks: z.array(block).refine(unique).optional(),
            dsaState: state.optional(),
            initialInput:state.optional(),problemGroupId:id.optional(),approachLabel:text.optional(),sharedProblemId:id.optional(),
            learningSession: z
              .object({
                id,
                title: text,
                currentStepIndex: z.number().int().min(-1),
                steps: z.array(
                  z.object({
                    id,
                    title: text,
                    explanation: text,
                    initialSnapshot: state,
                    currentSnapshot: state,
                    diffs: z.array(
                      z.object({ action: id, label: text, detail: text }),
                    ),
                    operations: z.array(z.object({ tool: id })),
                  }),
                ),
              })
              .refine((s) =>
                s.steps.length
                  ? s.currentStepIndex >= 0 &&
                    s.currentStepIndex < s.steps.length
                  : s.currentStepIndex === -1,
              )
              .nullish(),
          }),
        )
        .min(1)
        .refine(unique),
    })
    .refine((n) => n.pages.some((p) => p.id === n.activePageId)),
});

export function backup(book: NotebookRecord) {
  const raw = JSON.stringify({ format: "dsanb", version: 1, notebook: book });
  readBackup(raw);
  return raw;
}

export function readBackup(raw: string): NotebookRecord {
  const parsed = JSON.parse(raw);
  // Validate, then retain extension fields, files, layouts and complete checkpoints.
  if (!archive.safeParse(parsed).success)
    throw new Error("Invalid or unsupported notebook backup.");
  return parsed.notebook;
}

export function rebasePage(
  page: NotebookPageRecord,
  notebookId: string,
  pageId: string,
) {
  page.id = pageId;
  page.lessonId = notebookId;
  const scope = { pageId, notebookId };
  if(page.initialInput)Object.assign(page.initialInput,scope);
  if (page.dsaState) Object.assign(page.dsaState, scope);
  for (const step of page.learningSession?.steps ?? []) {
    Object.assign(step.initialSnapshot, scope);
    Object.assign(step.currentSnapshot, scope);
  }
}

export function importCopy(raw: string, win: Window, userId?: string | null) {
  const book = readBackup(raw);
  book.id = "nb_" + win.crypto.randomUUID();
  book.title += " (imported)";
  book.ownerType = userId ? "user" : "guest";
  book.ownerId = userId || undefined;
  book.updatedAt = Date.now();
  for (const page of book.pages) {
    rebasePage(page, book.id, page.id);
  }
  saveAllNotebooks([book, ...loadAllNotebooks(win)], win);
  setActiveNotebookId(book.id, win);
  return book;
}

// Present the prompt before side-by-side approaches and avoid repeating
// the title when the MCP heading matches the problem card exactly.
function studyOrder(page: NotebookPageRecord) {
  const blocks = [...(page.notebookBlocks ?? [])].sort(
    (a, b) => a.y - b.y || a.x - b.x,
  );
  const titles = new Set(
    blocks.flatMap((b) => (b.kind === "problem" ? [b.title.trim()] : [])),
  );
  const ordered = blocks.filter(
    (b) => b.kind !== "heading" || !titles.has(b.text.trim()),
  );
  if (titles.size === 1) {
    const index = ordered.findIndex((b) => b.kind === "problem");
    const approach = ordered.findIndex(
      (b) => b.kind === "section" || b.kind === "code",
    );
    if (approach >= 0 && index > approach)
      ordered.splice(approach, 0, ...ordered.splice(index, 1));
  }
  return ordered;
}

export function studyBlock(b: NotebookBlock): string {
  switch (b.kind) {
    case "heading":
      return "### " + b.text;
    case "divider":
      return "---\n\n" + (b.label ?? "");
    case "richtext":
      return b.content;
    case "sticky":
      return (
        "**" +
        [b.category, b.title].filter(Boolean).join(" · ") +
        "**\n\n" +
        b.content
      );
    case "section":
      return [
        "### " + b.title,
        b.timeComplexity && "Time " + b.timeComplexity,
        b.spaceComplexity && "Space " + b.spaceComplexity,
      ]
        .filter(Boolean)
        .join("\n\n");
    case "problem":
      return [
        "### " + b.title + " · " + b.difficulty,
        b.statement,
        ...b.examples.map((e) =>
          ["Input: " + e.input, "Output: " + e.output, e.explanation]
            .filter(Boolean)
            .join("\n\n"),
        ),
        ...b.constraints.map((c) => "- " + c),
      ].join("\n\n");
    case "checklist":
      return [
        b.title,
        ...b.items.map((i) => "- [" + (i.checked ? "x" : " ") + "] " + i.text),
      ].join("\n");
    case "code": {
      const fence = "`".repeat(
        Math.max(3, ...(b.code.match(/`+/g) ?? []).map((t) => t.length + 1)),
      );
      return [b.title, fence + b.language, b.code, fence]
        .filter((v) => v != null)
        .join("\n");
    }
    case "comparison":return ["### "+b.title,...Object.values(b.ideas??{}).filter(Boolean)].join("\n\n");
    case "checkpoint":
      return "### " + (b.title || "Checkpoints");
  }
}
export function studyMarkdown(book: NotebookRecord) {
  return (
    [
      "# " + book.title,
      ...book.pages.flatMap((page) => [
        "## " + page.name,
        ...studyOrder(page).map(studyBlock),
        ...(page.learningSession?.steps ?? []).map((s, i) =>
          [
            "### " + (i + 1) + ". " + s.title,
            s.explanation,
            s.codeLine && "Code line " + s.codeLine,
          ]
            .filter(Boolean)
            .join("\n\n"),
        ),
      ]),
    ]
      .filter(Boolean)
      .join("\n\n") + "\n"
  );
}

export async function printStudy(book: NotebookRecord, win: Window) {
  const popup = win.open("", "_blank");
  if (!popup) throw new Error("Allow the print window and try again.");
  const doc = popup.document;
  doc.title = book.title;
  const style = doc.createElement("style");
  style.textContent = `
    @page{margin:16mm}
    body{font:11pt/1.55 system-ui;color:#17243a;max-width:800px;margin:auto}
    section+section{break-before:page}
    h1,h2,h3{break-after:avoid;line-height:1.25}
    h2{border-bottom:1px solid #bccadb;padding-bottom:8px}
    pre{background:#f1f5f9;padding:12px;font-size:10pt;border-left:3px solid #64748b}
    pre,p,h3{white-space:pre-wrap;overflow-wrap:anywhere}
    p{margin:0 0 8pt}
    img{max-width:100%;max-height:55vh;display:block;object-fit:contain;margin:16pt auto;break-inside:avoid}
  `;
  doc.head.append(style);
  function add(parent: HTMLElement, tag: string, value = "") {
    const node = doc.createElement(tag);
    node.textContent = value;
    parent.append(node);
    return node;
  }
  try {
    add(doc.body, "h1", book.title);
    for (const page of book.pages) {
      const section = add(doc.body, "section");
      add(section, "h2", page.name);
      const elements = page.elements.filter(
        (e): e is typeof e & { isDeleted: false } => !e.isDeleted,
      );
      if (elements.length) {
        const { exportToCanvas } = await import("@excalidraw/excalidraw");
        const canvas = await exportToCanvas({
          elements,
          files: page.files ?? null,
          appState: { exportBackground: true, viewBackgroundColor: "#fff" },
          maxWidthOrHeight: 2400,
        });
        const image = doc.createElement("img");
        image.alt = page.name + " whiteboard";
        image.src = canvas.toDataURL();
        section.append(image);
        await image.decode();
      }
      for (const b of studyOrder(page)) {
        if (b.kind === "code") {
          add(section, "h3", b.title || b.language);
          add(section, "pre", b.code);
        } else if (b.kind === "divider") {
          add(section, "hr");
          if (b.label) add(section, "h3", b.label);
        } else {
          for (const line of studyBlock(b).split(/\n+/)) {
            if (line)
              add(
                section,
                line.startsWith("### ") || line.startsWith("**") ? "h3" : "p",
                line
                  .replace(/^### /, "")
                  .replace(/\*\*/g, "")
                  .replace(/^- \[x\]/, "☑")
                  .replace(/^- \[ \]/, "☐"),
              );
          }
        }
      }
      page.learningSession?.steps.forEach((step, index) => {
        add(
          section,
          "h3",
          index +
            1 +
            ". " +
            step.title +
            (step.codeLine ? " · Line " + step.codeLine : ""),
        );
        add(section, "p", step.explanation);
      });
    }
    popup.print();
  } catch (error) {
    popup.close();
    throw error;
  }
}
