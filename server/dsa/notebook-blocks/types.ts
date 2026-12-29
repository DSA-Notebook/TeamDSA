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

