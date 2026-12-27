/**
 * DSA Notebook — Slash Command Registry & Natural Writing Shortcuts (Section 16)
 *
 * Pure, context-aware helpers for `/command` insertion and markdown-style
 * shortcuts inside Rich Text & Sticky notes. Never runs inside code blocks
 * or inline code spans.
 */

import type { CodeLanguage, NotebookBlockKind } from "./notebookTypes";

export type SlashCommandGroup = "Writing" | "Data structures" | "Problem solving";

export interface SlashCommandItem {
  id: string;
  group: SlashCommandGroup;
  label: string;
  description: string;
  icon: string;
  keywords: string[];
  action:
    | { type: "notebook_block"; kind: NotebookBlockKind; preset?: string }
    | { type: "dsa_tool"; toolName: string; args: Record<string, unknown> };
}

export const SLASH_COMMANDS: readonly SlashCommandItem[] = [
  // Writing
  {
    id: "heading",
    group: "Writing",
    label: "Heading",
    description: "Large section heading (H1)",
    icon: "H1",
    keywords: ["heading", "h1", "title"],
    action: { type: "notebook_block", kind: "heading", preset: "h1" },
  },
  {
    id: "subheading",
    group: "Writing",
    label: "Subheading",
    description: "Medium subheading (H2)",
    icon: "H2",
    keywords: ["subheading", "h2", "subtitle"],
    action: { type: "notebook_block", kind: "heading", preset: "h2" },
  },
  {
    id: "text",
    group: "Writing",
    label: "Text note",
    description: "Freeform rich text explanation",
    icon: "¶",
    keywords: ["text", "note", "paragraph", "write"],
    action: { type: "notebook_block", kind: "richtext", preset: "write" },
  },
  {
    id: "checklist",
    group: "Writing",
    label: "Checklist",
    description: "Interactive edge-case checklist",
    icon: "☑",
    keywords: ["checklist", "todo", "task", "edge"],
    action: { type: "notebook_block", kind: "checklist" },
  },
  {
    id: "code",
    group: "Writing",
    label: "Code block",
    description: "Syntax-highlighted code snippet",
    icon: "</>",
    keywords: ["code", "python", "js", "cpp", "java", "snippet"],
    action: { type: "notebook_block", kind: "code" },
  },
  {
    id: "math",
    group: "Writing",
    label: "Math formula",
    description: "KaTeX recurrence or complexity",
    icon: "∑",
    keywords: ["math", "latex", "katex", "formula", "complexity"],
    action: { type: "notebook_block", kind: "richtext", preset: "math" },
  },
  {
    id: "divider",
    group: "Writing",
    label: "Divider",
    description: "Visual horizontal separator",
    icon: "—",
    keywords: ["divider", "line", "separator", "hr"],
    action: { type: "notebook_block", kind: "divider" },
  },

  // Data structures
  {
    id: "array",
    group: "Data structures",
    label: "Array",
    description: "Interactive indexed array",
    icon: "▦",
    keywords: ["array", "nums", "arr", "list"],
    action: { type: "dsa_tool", toolName: "create_array", args: { values: [2, 7, 11, 15], label: "nums" } },
  },
  {
    id: "linked_list",
    group: "Data structures",
    label: "Linked list",
    description: "Singly linked list with nodes",
    icon: "◉",
    keywords: ["linked", "linkedlist", "ll", "list", "node"],
    action: { type: "dsa_tool", toolName: "create_linked_list", args: { values: [1, 2, 3, 4], label: "head" } },
  },
  {
    id: "stack",
    group: "Data structures",
    label: "Stack",
    description: "LIFO stack visualization",
    icon: "▤",
    keywords: ["stack", "lifo"],
    action: { type: "dsa_tool", toolName: "create_stack", args: { values: [10, 20, 30], label: "stack" } },
  },
  {
    id: "queue",
    group: "Data structures",
    label: "Queue",
    description: "FIFO queue visualization",
    icon: "⇄",
    keywords: ["queue", "fifo", "bfs"],
    action: { type: "dsa_tool", toolName: "create_queue", args: { values: [1, 2, 3], label: "queue" } },
  },
  {
    id: "tree",
    group: "Data structures",
    label: "Binary tree",
    description: "BST / binary tree structure",
    icon: "⋔",
    keywords: ["tree", "bst", "binary", "root"],
    action: { type: "dsa_tool", toolName: "create_tree", args: { variant: "bst", values: [10, 5, 15, 3, 7], label: "root" } },
  },
  {
    id: "graph",
    group: "Data structures",
    label: "Graph",
    description: "Directed graph with vertices",
    icon: "◎",
    keywords: ["graph", "vertex", "edge", "dfs", "bfs"],
    action: { type: "dsa_tool", toolName: "create_graph", args: { nodes: ["A", "B", "C", "D"], edges: [{ from: "A", to: "B" }, { from: "A", to: "C" }, { from: "B", to: "D" }], label: "graph" } },
  },
  {
    id: "hashmap",
    group: "Data structures",
    label: "HashMap",
    description: "Key-value frequency map",
    icon: "{}",
    keywords: ["hashmap", "map", "dict", "set", "hash"],
    action: { type: "dsa_tool", toolName: "create_hashmap", args: { variant: "map", entries: [{ key: "2", value: 0 }, { key: "7", value: 1 }], label: "seen" } },
  },
  {
    id: "dp_table",
    group: "Data structures",
    label: "DP Table",
    description: "2D matrix / memoization grid",
    icon: "⊞",
    keywords: ["dp", "matrix", "grid", "table"],
    action: { type: "dsa_tool", toolName: "create_dp_table", args: { rows: 3, cols: 4, label: "dp" } },
  },

  // Problem solving
  {
    id: "problem",
    group: "Problem solving",
    label: "Problem statement",
    description: "Structured prompt with examples",
    icon: "Q",
    keywords: ["problem", "prompt", "question", "leetcode"],
    action: { type: "notebook_block", kind: "problem" },
  },
  {
    id: "section",
    group: "Problem solving",
    label: "New approach",
    description: "Named section frame to group work",
    icon: "◇",
    keywords: ["approach", "section", "group", "brute", "optimal"],
    action: { type: "notebook_block", kind: "section" },
  },
  {
    id: "checkpoint",
    group: "Problem solving",
    label: "Checkpoint",
    description: "Expanded step-by-step timeline card",
    icon: "⚑",
    keywords: ["checkpoint", "step", "trace", "timeline", "dryrun"],
    action: { type: "notebook_block", kind: "checkpoint" },
  },
  {
    id: "insight",
    group: "Problem solving",
    label: "Key insight",
    description: "Green sticky for breakthroughs",
    icon: "✦",
    keywords: ["insight", "idea", "aha", "key", "sticky"],
    action: { type: "notebook_block", kind: "sticky", preset: "insight" },
  },
  {
    id: "mistake",
    group: "Problem solving",
    label: "Mistake",
    description: "Red sticky for traps & counterexamples",
    icon: "×",
    keywords: ["mistake", "bug", "wrong", "trap", "fail", "counterexample"],
    action: { type: "notebook_block", kind: "sticky", preset: "mistake" },
  },
  {
    id: "observation",
    group: "Problem solving",
    label: "Observation",
    description: "Blue sticky for patterns noticed",
    icon: "●",
    keywords: ["observation", "obs", "pattern", "note"],
    action: { type: "notebook_block", kind: "sticky", preset: "observation" },
  },
  {
    id: "doubt",
    group: "Problem solving",
    label: "Open question",
    description: "Purple sticky for unresolved doubts",
    icon: "?",
    keywords: ["question", "doubt", "why", "unsure"],
    action: { type: "notebook_block", kind: "sticky", preset: "question" },
  },
];

export function filterSlashCommands(query: string): SlashCommandItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...SLASH_COMMANDS];
  return SLASH_COMMANDS.filter((cmd) => {
    if (cmd.label.toLowerCase().includes(q)) return true;
    if (cmd.id.includes(q)) return true;
    return cmd.keywords.some((kw) => kw.includes(q));
  });
}

function isInsideBacktickCode(beforeCaret: string): boolean {
  // Check odd number of fenced triple backticks
  const fenceMatches = beforeCaret.match(/```/g);
  if (fenceMatches && fenceMatches.length % 2 === 1) return true;
  // Check odd number of inline backticks on current line
  const lastNewline = beforeCaret.lastIndexOf("\n");
  const curLine = beforeCaret.slice(lastNewline + 1);
  const tickCount = (curLine.match(/`/g) ?? []).length;
  return tickCount % 2 === 1;
}

export interface SlashTriggerMatch {
  query: string;
  startOffset: number;
  endOffset: number;
}

/**
 * Detects a `/command` trigger at the current caret position inside a note.
 * Only triggers at the start of a line or immediately after whitespace, and
 * never inside inline code or fenced code blocks.
 */
export function detectSlashCommand(
  text: string,
  caret: number,
): SlashTriggerMatch | null {
  const before = text.slice(0, caret);
  if (isInsideBacktickCode(before)) return null;
  const lastNewline = before.lastIndexOf("\n");
  const lineBefore = before.slice(lastNewline + 1);
  const match = lineBefore.match(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/);
  if (!match) return null;
  // Skip URLs like `https://` or paths like `foo/bar`
  const token = `/${match[1]}`;
  return {
    query: match[1],
    startOffset: caret - token.length,
    endOffset: caret,
  };
}

export function normalizeCodeLanguage(raw: string): CodeLanguage {
  const s = raw.trim().toLowerCase();
  if (s === "py" || s === "python" || s === "python3") return "python";
  if (s === "js" || s === "javascript") return "javascript";
  if (s === "ts" || s === "typescript") return "typescript";
  if (s === "c++" || s === "cpp" || s === "cc") return "cpp";
  if (s === "java") return "java";
  if (s === "pseudo" || s === "pseudocode") return "pseudocode";
  return "python";
}

export type WritingShortcutResult =
  | { type: "convert_to_heading"; level: 1 | 2 | 3; remainingText: string }
  | { type: "convert_to_checklist"; remainingText: string }
  | { type: "insert_inline_task"; nextContent: string; nextCaret: number }
  | { type: "convert_to_code"; language: CodeLanguage; mode: "replace" | "spawn_below"; nextContent?: string }
  | { type: "convert_to_divider"; mode: "replace" | "spawn_below"; nextContent?: string }
  | { type: "continue_list"; nextContent: string; nextCaret: number }
  | { type: "exit_list"; nextContent: string; nextCaret: number };

/**
 * Evaluates natural writing shortcuts when the user presses Space or Enter
 * inside a Rich Text or Sticky note.
 */
export function evaluateWritingShortcut(
  content: string,
  selectionStart: number,
  selectionEnd: number,
  key: " " | "Enter",
  allowBlockConvert: boolean,
  preferredLanguage: CodeLanguage = "python",
): WritingShortcutResult | null {
  if (selectionStart !== selectionEnd) return null;
  const before = content.slice(0, selectionStart);
  const after = content.slice(selectionEnd);
  const lineStart = before.lastIndexOf("\n") + 1;
  const lineBefore = before.slice(lineStart);
  const lineEndRaw = after.indexOf("\n");
  const lineAfter = lineEndRaw === -1 ? after : after.slice(0, lineEndRaw);
  const restAfterLine = lineEndRaw === -1 ? "" : after.slice(lineEndRaw);
  const isSingleLine = !content.includes("\n");

  if (key === " ") {
    // `# `, `## `, `### ` -> real Heading block when solo line in RichText
    if (allowBlockConvert && isSingleLine) {
      const hMatch = lineBefore.match(/^(#{1,3})$/);
      if (hMatch) {
        return {
          type: "convert_to_heading",
          level: hMatch[1].length as 1 | 2 | 3,
          remainingText: lineAfter.trimStart(),
        };
      }
      if (lineBefore === "[]" || lineBefore === "[ ]") {
        return {
          type: "convert_to_checklist",
          remainingText: lineAfter.trimStart(),
        };
      }
      if (lineBefore === "```") {
        return {
          type: "convert_to_code",
          language: preferredLanguage,
          mode: "replace",
        };
      }
    }

    // Multi-line `[] ` or `[ ] ` -> inline markdown task item `- [ ] `
    if (lineBefore === "[]" || lineBefore === "[ ]") {
      const prefix = "- [ ] ";
      const nextContent = `${content.slice(0, lineStart)}${prefix}${lineAfter.trimStart()}${restAfterLine}`;
      return {
        type: "insert_inline_task",
        nextContent,
        nextCaret: lineStart + prefix.length,
      };
    }

    return null;
  }

  // Enter key shortcuts
  const fullLine = `${lineBefore}${lineAfter}`;
  const fenceMatch = lineBefore.match(/^```([a-zA-Z0-9+#]*)$/);
  if (fenceMatch && lineAfter.trim() === "") {
    const language = fenceMatch[1] ? normalizeCodeLanguage(fenceMatch[1]) : preferredLanguage;
    if (allowBlockConvert && isSingleLine) {
      return { type: "convert_to_code", language, mode: "replace" };
    }
    const trimmedContent = `${content.slice(0, lineStart)}${restAfterLine.replace(/^\n/, "")}`.trimEnd();
    return {
      type: "convert_to_code",
      language,
      mode: "spawn_below",
      nextContent: trimmedContent,
    };
  }

  if (lineBefore === "---" && lineAfter.trim() === "") {
    if (allowBlockConvert && isSingleLine) {
      return { type: "convert_to_divider", mode: "replace" };
    }
    const trimmedContent = `${content.slice(0, lineStart)}${restAfterLine.replace(/^\n/, "")}`.trimEnd();
    return {
      type: "convert_to_divider",
      mode: "spawn_below",
      nextContent: trimmedContent,
    };
  }

  // Task list continuation: `- [ ] ...` or `- [x] ...`
  const taskMatch = fullLine.match(/^(\s*)([-*]\s+\[(?: |x|X)\]\s+)(.*)$/);
  if (taskMatch) {
    if (!taskMatch[3].trim()) {
      const nextContent = `${content.slice(0, lineStart)}${restAfterLine}`;
      return { type: "exit_list", nextContent, nextCaret: lineStart };
    }
    const prefix = `${taskMatch[1]}- [ ] `;
    const nextContent = `${before}\n${prefix}${after}`;
    return {
      type: "continue_list",
      nextContent,
      nextCaret: selectionStart + 1 + prefix.length,
    };
  }

  // Bullet list continuation: `- ...` or `* ...`
  const bulletMatch = fullLine.match(/^(\s*)([-*]\s+)(.*)$/);
  if (bulletMatch) {
    if (!bulletMatch[3].trim()) {
      const nextContent = `${content.slice(0, lineStart)}${restAfterLine}`;
      return { type: "exit_list", nextContent, nextCaret: lineStart };
    }
    const prefix = `${bulletMatch[1]}${bulletMatch[2]}`;
    const nextContent = `${before}\n${prefix}${after}`;
    return {
      type: "continue_list",
      nextContent,
      nextCaret: selectionStart + 1 + prefix.length,
    };
  }

  // Numbered list continuation: `1. ...`
  const numMatch = fullLine.match(/^(\s*)(\d+)\.\s+(.*)$/);
  if (numMatch) {
    if (!numMatch[3].trim()) {
      const nextContent = `${content.slice(0, lineStart)}${restAfterLine}`;
      return { type: "exit_list", nextContent, nextCaret: lineStart };
    }
    const nextNum = Number(numMatch[2]) + 1;
    const prefix = `${numMatch[1]}${nextNum}. `;
    const nextContent = `${before}\n${prefix}${after}`;
    return {
      type: "continue_list",
      nextContent,
      nextCaret: selectionStart + 1 + prefix.length,
    };
  }

  return null;
}

export function formatCodeLineLabel(
  codeLine?: number | null,
  codeLines?: readonly number[] | null,
): string | null {
  const unique = codeLines?.length
    ? Array.from(new Set(codeLines)).sort((a, b) => a - b)
    : codeLine != null
      ? [codeLine]
      : [];
  if (unique.length === 0) return null;
  if (unique.length === 1) return `L${unique[0]}`;
  const isContiguous = unique.every(
    (ln, idx) => idx === 0 || ln === unique[idx - 1] + 1,
  );
  if (isContiguous) return `L${unique[0]}–L${unique[unique.length - 1]}`;
  return `L${unique.slice(0, 3).join(",")}${unique.length > 3 ? "…" : ""}`;
}
