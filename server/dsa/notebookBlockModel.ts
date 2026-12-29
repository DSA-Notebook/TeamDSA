/**
 * DSA Notebook — Shared Pure Notebook Block Model & MCP Operations
 *
 * Pure, DOM-free types, metadata, placement, and AI-safe CRUD helpers shared
 * between the browser whiteboard (`codenora-app/src/notebook/`) and the MCP
 * server (`server/mcp/dsaBridgeHub.ts`).
 */

import { DsaStateError } from "./dsaStateModel";

export type NotebookBlockKind =
  | "heading"
  | "richtext"
  | "sticky"
  | "code"
  | "checklist"
  | "section"
  | "divider"
  | "problem"
  | "comparison"
  | "checkpoint";

export type NotebookBlockAuthor = "user" | "ai";

export type ProblemDifficulty = "easy" | "medium" | "hard";

export interface ProblemExample {
  id: string;
  input: string;
  output: string;
  explanation?: string;
}

export type ApproachStatus =
  | "none"
  | "rough"
  | "failed"
  | "working"
  | "optimal";

export type NoteAttachment =
  | { kind: "pointer"; pointerId: string; pointerName: string }
  | { kind: "structure"; structureId: string; label?: string }
  | {
      kind: "element";
      structureId: string;
      elementId?: string;
      index?: number;
      label?: string;
    }
  | { kind: "node"; nodeId: string; label?: string }
  | { kind: "code_line"; codeBlockId: string; line: number };

export type StickyCategory =
  | "general"
  | "observation"
  | "important"
  | "mistake"
  | "insight"
  | "question"
  | "blank";

export type SectionTint =
  | "neutral"
  | "blue"
  | "green"
  | "amber"
  | "purple"
  | "rose";

export type CodeLanguage =
  | "python"
  | "javascript"
  | "typescript"
  | "cpp"
  | "java"
  | "pseudocode";

export interface ChecklistItem {
  id: string;
  text: string;
  checked: boolean;
}

export interface NotebookBlockBase {
  bookmarked?: boolean;
  id: string;
  kind: NotebookBlockKind;
  x: number;
  y: number;
  width: number;
  height?: number;
  locked?: boolean;
  collapsed?: boolean;
  author?: NotebookBlockAuthor;
  createdAt: number;
  updatedAt: number;
}

export interface HeadingBlock extends NotebookBlockBase {
  kind: "heading";
  level: 1 | 2 | 3;
  text: string;
}

export interface RichTextBlock extends NotebookBlockBase {
  kind: "richtext";
  content: string;
  attachment?: NoteAttachment;
  followOffset?: { dx: number; dy: number };
}

export interface StickyNoteBlock extends NotebookBlockBase {
  kind: "sticky";
  category: StickyCategory;
  title?: string;
  content: string;
  attachment?: NoteAttachment;
  followOffset?: { dx: number; dy: number };
}

export interface CodeCanvasBlock extends NotebookBlockBase {
  kind: "code";
  language: CodeLanguage;
  title?: string;
  code: string;
  highlightedLines?: number[];
}

export interface ChecklistBlock extends NotebookBlockBase {
  kind: "checklist";
  title: string;
  items: ChecklistItem[];
}

export interface ComparisonBlock extends NotebookBlockBase {
  kind:"comparison";
  title:string;
  pageIds:string[];
  ideas?:Record<string,string>;
}

export interface SectionBlock extends NotebookBlockBase {
  groupRole?: "problem" | "approach" | "general";
  solutionHidden?: boolean;
  kind: "section";
  title: string;
  tint: SectionTint;
  height: number;
  orderIndex?: number;
  status?: ApproachStatus;
  timeComplexity?: string;
  spaceComplexity?: string;
}

export interface DividerBlock extends NotebookBlockBase {
  kind: "divider";
  label?: string;
}

export interface ProblemBlock extends NotebookBlockBase {
  status?: "learning" | "needs_revision" | "mastered";
  kind: "problem";
  title: string;
  difficulty: ProblemDifficulty;
  tags: string[];
  sourceUrl?: string;
  statement: string;
  examples: ProblemExample[];
  constraints: string[];
  constraintsCollapsed?: boolean;
  pinned?: boolean;
}

export interface CheckpointBlock extends NotebookBlockBase {
  kind: "checkpoint";
  title?: string;
  layout: "vertical" | "horizontal";
  showDiffs?: boolean;
}

export type NotebookBlock =
  | HeadingBlock
  | RichTextBlock
  | StickyNoteBlock
  | CodeCanvasBlock
  | ChecklistBlock
  | SectionBlock
  | DividerBlock
  | ProblemBlock
  | ComparisonBlock
  | CheckpointBlock;

export interface StickyCategoryMeta {
  label: string;
  badge: string;
  bg: string;
  border: string;
  accent: string;
  headerBg: string;
}

export const STICKY_CATEGORY_META: Record<StickyCategory, StickyCategoryMeta> = {
  general: {
    label: "General",
    badge: "Note",
    bg: "#fefce8",
    border: "#fde047",
    accent: "#854d0e",
    headerBg: "#fef9c3",
  },
  observation: {
    label: "Observation",
    badge: "Obs",
    bg: "#eff6ff",
    border: "#93c5fd",
    accent: "#1d4ed8",
    headerBg: "#dbeafe",
  },
  important: {
    label: "Important",
    badge: "!",
    bg: "#fffbeb",
    border: "#fcd34d",
    accent: "#b45309",
    headerBg: "#fef3c7",
  },
  mistake: {
    label: "Mistake",
    badge: "×",
    bg: "#fef2f2",
    border: "#fca5a5",
    accent: "#b91c1c",
    headerBg: "#fee2e2",
  },
  insight: {
    label: "Key insight",
    badge: "★",
    bg: "#ecfdf5",
    border: "#6ee7b7",
    accent: "#047857",
    headerBg: "#d1fae5",
  },
  question: {
    label: "Question",
    badge: "?",
    bg: "#f5f3ff",
    border: "#c4b5fd",
    accent: "#6d28d9",
    headerBg: "#ede9fe",
  },
  blank: {
    label: "Blank",
    badge: "",
    bg: "#ffffff",
    border: "#e4e4e7",
    accent: "#52525b",
    headerBg: "#fafafa",
  },
};

export const STICKY_CATEGORIES: StickyCategory[] = [
  "general",
  "observation",
  "important",
  "mistake",
  "insight",
  "question",
  "blank",
];

export interface SectionTintMeta {
  label: string;
  fill: string;
  border: string;
  headerBg: string;
  dot: string;
  titleColor: string;
}

export const SECTION_TINT_META: Record<SectionTint, SectionTintMeta> = {
  neutral: {
    label: "Slate",
    fill: "rgba(244, 244, 245, 0.24)",
    border: "#d4d4d8",
    headerBg: "rgba(244, 244, 245, 0.92)",
    dot: "#71717a",
    titleColor: "#18181b",
  },
  blue: {
    label: "Blue",
    fill: "rgba(219, 234, 254, 0.24)",
    border: "#93c5fd",
    headerBg: "rgba(239, 246, 255, 0.94)",
    dot: "#2563eb",
    titleColor: "#1e3a8a",
  },
  green: {
    label: "Green",
    fill: "rgba(209, 250, 229, 0.24)",
    border: "#6ee7b7",
    headerBg: "rgba(236, 253, 245, 0.94)",
    dot: "#059669",
    titleColor: "#065f46",
  },
  amber: {
    label: "Amber",
    fill: "rgba(254, 243, 199, 0.24)",
    border: "#fcd34d",
    headerBg: "rgba(255, 251, 235, 0.94)",
    dot: "#d97706",
    titleColor: "#92400e",
  },
  purple: {
    label: "Purple",
    fill: "rgba(237, 233, 254, 0.24)",
    border: "#c4b5fd",
    headerBg: "rgba(245, 243, 255, 0.94)",
    dot: "#7c3aed",
    titleColor: "#5b21b6",
  },
  rose: {
    label: "Rose",
    fill: "rgba(255, 228, 230, 0.24)",
    border: "#fda4af",
    headerBg: "rgba(255, 241, 242, 0.94)",
    dot: "#e11d48",
    titleColor: "#9f1239",
  },
};

export const SECTION_TINTS: SectionTint[] = [
  "neutral",
  "blue",
  "green",
  "amber",
  "purple",
  "rose",
];

export const CODE_FILENAMES: Record<CodeLanguage,string> = {
  python:"solution.py",javascript:"solution.js",typescript:"solution.ts",
  cpp:"solution.cpp",java:"Solution.java",pseudocode:"pseudocode",
};

export const CODE_LANGUAGE_LABELS: Record<CodeLanguage, string> = {
  python: "Python",
  javascript: "JavaScript",
  typescript: "TypeScript",
  cpp: "C++",
  java: "Java",
  pseudocode: "Pseudocode",
};

export interface ApproachStatusMeta {
  label: string;
  bg: string;
  border: string;
  color: string;
  dashed?: boolean;
}

export const APPROACH_STATUS_META: Record<ApproachStatus, ApproachStatusMeta> = {
  none: {
    label: "Plain",
    bg: "transparent",
    border: "#e4e4e7",
    color: "#52525b",
  },
  rough: {
    label: "Rough Work",
    bg: "#fffbeb",
    border: "#fcd34d",
    color: "#b45309",
    dashed: true,
  },
  failed: {
    label: "Did not work",
    bg: "#fef2f2",
    border: "#fca5a5",
    color: "#b91c1c",
  },
  working: {
    label: "Working",
    bg: "#eff6ff",
    border: "#93c5fd",
    color: "#1d4ed8",
  },
  optimal: {
    label: "Optimal",
    bg: "#ecfdf5",
    border: "#6ee7b7",
    color: "#047857",
  },
};

export const APPROACH_STATUSES: ApproachStatus[] = [
  "none",
  "rough",
  "failed",
  "working",
  "optimal",
];

export interface ProblemDifficultyMeta {
  label: string;
  bg: string;
  border: string;
  color: string;
}

export const PROBLEM_DIFFICULTY_META: Record<
  ProblemDifficulty,
  ProblemDifficultyMeta
> = {
  easy: {
    label: "Easy",
    bg: "#ecfdf5",
    border: "#a7f3d0",
    color: "#047857",
  },
  medium: {
    label: "Medium",
    bg: "#fffbeb",
    border: "#fde68a",
    color: "#b45309",
  },
  hard: {
    label: "Hard",
    bg: "#fef2f2",
    border: "#fecaca",
    color: "#b91c1c",
  },
};

// ============================================================================
// Pure Placement & AI-Safe MCP Helpers
// ============================================================================

function cloneBlocks<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function makeNotebookBlockId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export interface NotebookPlacementContext {
  obstacles?: Array<{ x: number; y: number; width: number; height: number }>;
  measured?: Record<string, number>;
  reserveDiagramZone?: boolean;
}

export const DEFAULT_DIAGRAM_ZONE = {
  x: 60,
  y: 80,
  width: 760,
  height: 520,
};

function estimateWrappedLines(
  text: string,
  width: number,
  charWidth = 7.2,
  horizontalPadding = 24,
): number {
  const usable = Math.max(80, width - horizontalPadding);
  const charsPerLine = Math.max(12, Math.floor(usable / charWidth));
  if (!text) return 1;
  return text
    .split("\n")
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
}

export function estimateNotebookBlockHeight(block: NotebookBlock): number {
  if (block.collapsed) return 44;
  if (block.kind === "section") return Math.max(120, block.height);
  if (block.height && block.height > 0) return block.height;
  switch (block.kind) {
    case "heading": {
      const charW = block.level === 1 ? 15.5 : block.level === 2 ? 12 : 9.5;
      const lineH = block.level === 1 ? 34 : block.level === 2 ? 28 : 22;
      const rows = estimateWrappedLines(block.text, block.width, charW, 12);
      return Math.max(lineH + 14, rows * lineH + 14);
    }
    case "richtext": {
      const rows = estimateWrappedLines(block.content, block.width, 7.4, 16);
      return Math.max(64, rows * 22 + 28);
    }
    case "sticky": {
      const rows = estimateWrappedLines(block.content, block.width, 7.0, 22);
      return Math.max(164, rows * 20 + 56);
    }
    case "code": {
      const lines = block.code.split("\n").length;
      return Math.max(130, lines * 21 + 56);
    }
    case "checklist": {
      const rows = block.items.reduce(
        (sum, it) => sum + estimateWrappedLines(it.text, block.width - 54, 7.0, 0),
        0,
      );
      return Math.max(96, 56 + rows * 26 + 40);
    }
    case "divider":
      return 28;
    case "problem": {
      const stmtRows = estimateWrappedLines(block.statement, block.width, 6.8, 28);
      const tagRows =
        block.tags.length > 0
          ? Math.max(1, Math.ceil(block.tags.join("   ").length / Math.max(24, (block.width - 28) / 7)))
          : 0;
      const examplesH = block.examples.reduce((sum, ex) => {
        const inRows = estimateWrappedLines(ex.input, block.width - 96, 6.8, 0);
        const outRows = estimateWrappedLines(ex.output, block.width - 96, 6.8, 0);
        const expRows = ex.explanation
          ? estimateWrappedLines(ex.explanation, block.width - 48, 6.6, 0)
          : 0;
        return sum + 68 + (inRows + outRows) * 18 + expRows * 17;
      }, 0);
      const constraintsH = block.constraintsCollapsed
        ? 30
        : 34 +
          block.constraints.reduce(
            (sum, c) => sum + estimateWrappedLines(c, block.width - 48, 6.8, 0) * 19,
            0,
          );
      return 92 + tagRows * 24 + stmtRows * 20 + examplesH + constraintsH;
    }
    case "comparison":
      return 420;
    case "checkpoint":
      return 320;
  }
}

function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
  pad = 16,
): boolean {
  return (
    a.x < b.x + b.w + pad &&
    a.x + a.w + pad > b.x &&
    a.y < b.y + b.h + pad &&
    a.y + a.h + pad > b.y
  );
}

export function findOpenNotebookPosition(
  existing: readonly NotebookBlock[],
  width: number,
  height: number,
  nearBlockId?: string,
  context?: NotebookPlacementContext,
): { x: number; y: number } {
  const blockObstacles = existing
    .filter((b) => b.kind !== "section" || nearBlockId !== b.id)
    .map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      w: b.width,
      h: Math.max(estimateNotebookBlockHeight(b), context?.measured?.[b.id] ?? 0),
    }));

  const extraObstacles: Array<{ id?: string; x: number; y: number; w: number; h: number }> = [
    ...(context?.obstacles ?? []).map((o) => ({
      x: o.x,
      y: o.y,
      w: o.width,
      h: o.height,
    })),
  ];
  if (context?.reserveDiagramZone) {
    extraObstacles.push({
      x: DEFAULT_DIAGRAM_ZONE.x,
      y: DEFAULT_DIAGRAM_ZONE.y,
      w: DEFAULT_DIAGRAM_ZONE.width,
      h: DEFAULT_DIAGRAM_ZONE.height,
    });
  }

  const obstacles = [...blockObstacles, ...extraObstacles];

  const isFree = (x: number, y: number, ignoreSectionIds?: Set<string>) =>
    !obstacles.some((o) => {
      if (o.id && ignoreSectionIds?.has(o.id)) return false;
      return rectsOverlap({ x, y, w: width, h: height }, o, 24);
    });

  if (nearBlockId) {
    const anchor = existing.find((b) => b.id === nearBlockId);
    if (anchor) {
      const anchorH = Math.max(
        estimateNotebookBlockHeight(anchor),
        context?.measured?.[anchor.id] ?? 0,
      );
      const sectionIds = new Set(
        existing.filter((b) => b.kind === "section").map((b) => b.id),
      );
      const candidates = [
        { x: anchor.x, y: anchor.y + anchorH + 28 },
        { x: anchor.x + anchor.width + 28, y: anchor.y },
        { x: anchor.x - width - 28, y: anchor.y },
      ];
      for (const c of candidates) {
        if (isFree(c.x, c.y, sectionIds)) {
          return { x: Math.round(c.x), y: Math.round(c.y) };
        }
      }
      const maxBelow = obstacles.reduce(
        (m, o) =>
          o.x < anchor.x + width + 24 && o.x + o.w + 24 > anchor.x
            ? Math.max(m, o.y + o.h)
            : m,
        anchor.y + anchorH,
      );
      return {
        x: Math.round(anchor.x),
        y: Math.round(maxBelow + 28),
      };
    }
  }

  // Prefer neatly stacking in an existing left-column note stack (e.g. problem sheet at x < 0)
  const leftBlocks = existing.filter((b) => b.kind !== "section" && b.x < 0);
  if (leftBlocks.length > 0) {
    const leftX = Math.min(...leftBlocks.map((b) => b.x));
    const maxColBottom = Math.max(
      ...leftBlocks.map(
        (b) => b.y + Math.max(estimateNotebookBlockHeight(b), context?.measured?.[b.id] ?? 0),
      ),
    );
    const stackedY = Math.round(maxColBottom + 28);
    if (isFree(leftX, stackedY)) {
      return { x: Math.round(leftX), y: stackedY };
    }
    let tryY = stackedY;
    for (let i = 0; i < 12; i++) {
      tryY += 60;
      if (isFree(leftX, tryY)) return { x: Math.round(leftX), y: Math.round(tryY) };
    }
  }

  const startX = context?.reserveDiagramZone ? -480 : 100;
  let y = 100;
  if (obstacles.length === 0) return { x: startX, y };

  const maxRight = obstacles.reduce((m, o) => Math.max(m, o.x + o.w), 100);
  const candidateXs = [startX, Math.round(maxRight + 48)];
  for (let row = 0; row < 20; row++) {
    for (const cx of candidateXs) {
      if (isFree(cx, y)) return { x: cx, y };
    }
    y += 120;
  }
  const maxBottom = obstacles.reduce((m, o) => Math.max(m, o.y + o.h), 100);
  return { x: startX, y: Math.round(maxBottom + 48) };
}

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
