import { DsaStateError } from "../dsaStateModel";
import { CODE_FILENAMES } from "./metadata";
import type {
  ApproachStatus,
  ChecklistItem,
  CodeCanvasBlock,
  CodeLanguage,
  ComparisonBlock,
  DividerBlock,
  HeadingBlock,
  NotebookBlock,
  NotebookBlockAuthor,
  NotebookBlockKind,
  NoteAttachment,
  ProblemBlock,
  ProblemDifficulty,
  ProblemExample,
  RichTextBlock,
  SectionBlock,
  SectionTint,
  StickyCategory,
  StickyNoteBlock,
  ChecklistBlock,
  CheckpointBlock,
} from "./types";
import {
  cloneBlocks,
  estimateNotebookBlockHeight,
  estimateWrappedLines,
  findOpenNotebookPosition,
  makeNotebookBlockId,
  type NotebookPlacementContext,
} from "./placement";

export interface CreateMcpNotebookBlockInput {
  groupRole?:SectionBlock["groupRole"];
  id?: string;
  kind: NotebookBlockKind;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  nearBlockId?: string;
  sectionId?: string;
  // Kind-specific fields
  title?: string;
  level?: 1 | 2 | 3;
  text?: string;
  content?: string;
  category?: StickyCategory;
  language?: CodeLanguage;
  code?: string;
  highlightedLines?: number[];
  items?: Array<{ text: string; checked?: boolean }>;
  tint?: SectionTint;
  status?: ApproachStatus;
  timeComplexity?: string;
  spaceComplexity?: string;
  difficulty?: ProblemDifficulty;
  tags?: string[];
  statement?: string;
  examples?: Array<{ input: string; output: string; explanation?: string }>;
  constraints?: string[];
  attachment?: NoteAttachment;
  layout?: "vertical" | "horizontal";
  showDiffs?: boolean;
}

export function createMcpNotebookBlock(
  existing: readonly NotebookBlock[],
  input: CreateMcpNotebookBlockInput,
  context?: NotebookPlacementContext,
): NotebookBlock {
  const now = Date.now();
  const defaultWidth =
    input.kind === "section"
      ? 620
      : input.kind === "checkpoint"
        ? 560
        : input.kind === "problem" || input.kind === "divider"
          ? 440
          : input.kind === "code"
            ? 380
            : input.kind === "sticky" || input.kind === "checklist"
              ? 268
              : 360;
  const width = Math.max(120, Math.round(input.width ?? defaultWidth));
  const estHeight =
    input.height ??
    (input.kind === "section"
      ? 360
      : input.kind === "checkpoint"
        ? 320
        : input.kind === "sticky"
          ? Math.max(
              164,
              estimateWrappedLines(input.content ?? input.text ?? "", width, 7.0, 22) * 20 + 56,
            )
          : input.kind === "code"
            ? Math.max(
                130,
                (input.code ?? input.content ?? "").split("\n").length * 21 + 56,
              )
            : input.kind === "checklist"
              ? Math.max(96, 56 + (input.items?.length ?? 0) * 28 + 40)
              : 120);

  let x = input.x;
  let y = input.y;
  if (x === undefined || y === undefined) {
    if (input.sectionId) {
      const sec = existing.find(
        (b): b is SectionBlock =>
          b.kind === "section" && b.id === input.sectionId,
      );
      if (sec) {
        const children = existing.filter((b) => {
          if (b.kind === "section" || b.id === sec.id) return false;
          const cx = b.x + b.width / 2;
          const cy = b.y + estimateNotebookBlockHeight(b) / 2;
          return (
            cx >= sec.x &&
            cx <= sec.x + sec.width &&
            cy >= sec.y &&
            cy <= sec.y + Math.max(sec.height, 120)
          );
        });
        const maxChildBottom = children.reduce(
          (m, c) =>
            Math.max(
              m,
              c.y + Math.max(estimateNotebookBlockHeight(c), context?.measured?.[c.id] ?? 0),
            ),
          sec.y + 32,
        );
        x = sec.x + 20;
        y = maxChildBottom + 20;
      }
    }
    if (x === undefined || y === undefined) {
      const pos = findOpenNotebookPosition(
        existing,
        width,
        estHeight,
        input.nearBlockId,
        context,
      );
      x = x ?? pos.x;
      y = y ?? pos.y;
    }
  }
  const rx = Math.round(x);
  const ry = Math.round(y);
  const id = input.id?.trim() || makeNotebookBlockId(input.kind.slice(0, 4));

  switch (input.kind) {
    case "heading":
      return {
        id,
        kind: "heading",
        level: input.level ?? 2,
        text: input.text ?? input.title ?? "Heading",
        x: rx,
        y: ry,
        width,
        author: "ai",
        createdAt: now,
        updatedAt: now,
      };
    case "richtext":
      return {
        id,
        kind: "richtext",
        content: input.content ?? input.text ?? "",
        attachment: input.attachment,
        x: rx,
        y: ry,
        width,
        author: "ai",
        createdAt: now,
        updatedAt: now,
      };
    case "sticky":
      return {
        id,
        kind: "sticky",
        category: input.category ?? "observation",
        title: input.title,
        content: input.content ?? input.text ?? "",
        attachment: input.attachment,
        x: rx,
        y: ry,
        width,
        height: input.height ?? 164,
        author: "ai",
        createdAt: now,
        updatedAt: now,
      };
    case "code":
      return {
        id,
        kind: "code",
        language: input.language ?? "python",
        title: input.title ?? CODE_FILENAMES[input.language ?? "python"],
        code: input.code ?? input.content ?? "",
        highlightedLines: input.highlightedLines ?? [],
        x: rx,
        y: ry,
        width,
        height: input.height ?? 210,
        author: "ai",
        createdAt: now,
        updatedAt: now,
      };
    case "checklist":
      return {
        id,
        kind: "checklist",
        title: input.title ?? "Checklist",
        items: (input.items ?? []).map((it) => ({
          id: makeNotebookBlockId("ci"),
          text: it.text,
          checked: Boolean(it.checked),
        })),
        x: rx,
        y: ry,
        width,
        author: "ai",
        createdAt: now,
        updatedAt: now,
      };
    case "section":
      return {
        id,
        kind: "section",
        title: input.title ?? "Section",
        groupRole:input.groupRole,
        tint: input.tint ?? "blue",
        status: input.status,
        timeComplexity: input.timeComplexity,
        spaceComplexity: input.spaceComplexity,
        x: rx,
        y: ry,
        width,
        height: Math.max(120, Math.round(input.height ?? 360)),
        orderIndex: existing.filter((b) => b.kind === "section").length,
        author: "ai",
        createdAt: now,
        updatedAt: now,
      };
    case "divider":
      return {
        id,
        kind: "divider",
        label: input.title ?? input.text ?? "",
        x: rx,
        y: ry,
        width,
        author: "ai",
        createdAt: now,
        updatedAt: now,
      };
    case "problem":
      return {
        id,
        kind: "problem",
        title: input.title ?? "Problem",
        difficulty: input.difficulty ?? "medium",
        tags: input.tags ?? [],
        statement: input.statement ?? input.content ?? "",
        examples: (input.examples ?? []).map((ex) => ({
          id: makeNotebookBlockId("ex"),
          input: ex.input,
          output: ex.output,
          explanation: ex.explanation,
        })),
        constraints: input.constraints ?? [],
        constraintsCollapsed: true,
        pinned: false,
        x: rx,
        y: ry,
        width,
        author: "ai",
        createdAt: now,
        updatedAt: now,
      };
    case "comparison":
      return {id,kind:"comparison",pageIds:[],title:"Approach comparison", x:rx,y:ry,width:740,height:420,createdAt:now,updatedAt:now};
    case "checkpoint":
      return {
        id,
        kind: "checkpoint",
        title: input.title ?? "Step-by-Step Checkpoints",
        layout: input.layout ?? "vertical",
        showDiffs: input.showDiffs ?? true,
        x: rx,
        y: ry,
        width,
        author: "ai",
        createdAt: now,
        updatedAt: now,
      };
  }
}

export function updateMcpNotebookBlock(
  blocks: readonly NotebookBlock[],
  blockId: string,
  patch: Record<string, unknown>,
  force = false,
): { blocks: NotebookBlock[]; updated: NotebookBlock } {
  const idx = blocks.findIndex((b) => b.id === blockId);
  if (idx === -1) {
    throw new DsaStateError(
      "BLOCK_NOT_FOUND",
      `Notebook block '${blockId}' was not found.`,
    );
  }
  const target = blocks[idx];
  if (target.author !== "ai" && !force) {
    throw new DsaStateError(
      "LEARNER_OWNED_BLOCK",
      `Block '${blockId}' was authored by the learner. AI agents cannot overwrite learner-authored notes without explicit consent (force: true). Use annotate_notebook to leave a guiding note beside it instead.`,
    );
  }

  const next = cloneBlocks(blocks) as NotebookBlock[];
  const sanitized: Record<string, unknown> = { ...patch };
  delete sanitized.id;
  delete sanitized.kind;
  delete sanitized.createdAt;
  const updated = {
    ...next[idx],
    ...sanitized,
    updatedAt: Date.now(),
  } as NotebookBlock;
  next[idx] = updated;
  return { blocks: next, updated };
}

export function deleteMcpNotebookBlock(
  blocks: readonly NotebookBlock[],
  blockId: string,
  force = false,
): { blocks: NotebookBlock[]; deletedId: string } {
  const target = blocks.find((b) => b.id === blockId);
  if (!target) {
    throw new DsaStateError(
      "BLOCK_NOT_FOUND",
      `Notebook block '${blockId}' was not found.`,
    );
  }
  if (target.author !== "ai" && !force) {
    throw new DsaStateError(
      "LEARNER_OWNED_BLOCK",
      `Block '${blockId}' was authored by the learner. AI agents cannot delete learner-authored notes without explicit consent (force: true).`,
    );
  }
  return {
    blocks: cloneBlocks(blocks.filter((b) => b.id !== blockId)),
    deletedId: blockId,
  };
}

export function organizeBlocksIntoSection(
  blocks: readonly NotebookBlock[],
  input: {
    title: string;
    blockIds: string[];
    tint?: SectionTint;
    status?: ApproachStatus;
    timeComplexity?: string;
    spaceComplexity?: string;
  },
): { blocks: NotebookBlock[]; section: SectionBlock } {
  const targetIds = new Set(input.blockIds);
  const targets = blocks.filter(
    (b) => targetIds.has(b.id) && b.kind !== "section",
  );
  if (targets.length === 0) {
    throw new DsaStateError(
      "INVALID_INPUT",
      "Provide at least one existing non-section blockId to organize into a section.",
    );
  }

  const minX = Math.min(...targets.map((b) => b.x));
  const minY = Math.min(...targets.map((b) => b.y));
  const maxX = Math.max(...targets.map((b) => b.x + b.width));
  const maxY = Math.max(
    ...targets.map((b) => b.y + estimateNotebookBlockHeight(b)),
  );
  const padX = 24;
  const padTop = 52;
  const padBottom = 24;

  const now = Date.now();
  const section: SectionBlock = {
    id: makeNotebookBlockId("sec"),
    kind: "section",
    title: input.title.trim() || "Organized Section",
    tint: input.tint ?? "blue",
    status: input.status,
    timeComplexity: input.timeComplexity,
    spaceComplexity: input.spaceComplexity,
    x: Math.round(minX - padX),
    y: Math.round(minY - padTop),
    width: Math.max(320, Math.round(maxX - minX + padX * 2)),
    height: Math.max(180, Math.round(maxY - minY + padTop + padBottom)),
    orderIndex: blocks.filter((b) => b.kind === "section").length,
    author: "ai",
    createdAt: now,
    updatedAt: now,
  };

  // Preserve every learner block's text, content, and authorship unchanged.
  const next = cloneBlocks(blocks) as NotebookBlock[];
  return { blocks: [section, ...next], section };
}
