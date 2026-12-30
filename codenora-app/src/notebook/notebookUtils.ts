import { CODE_FILENAMES, estimateNotebookBlockHeight } from "./notebookTypes";
/**
 * DSA Notebook — Pure Notebook Block Helpers, Outline Builder & Syntax Tokenizer
 */

import type {
  CheckpointBlock,
  CodeCanvasBlock,
  CodeLanguage,
  HeadingBlock,
  NotebookBlock,
  NotebookBlockKind,
  ProblemBlock,
  SectionBlock,
  StickyCategory,
  StickyNoteBlock,
} from "./notebookTypes";
import type { NotebookPageRecord } from "../platform/storage/notebookStore";

export function generateNotebookBlockId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export function createNotebookBlock(
  kind: NotebookBlockKind,
  opts: {
    language?: CodeLanguage;
    x?: number;
    y?: number;
    preset?: string;
    orderIndex?: number;
  } = {},
): NotebookBlock {
  const now = Date.now();
  const x = Math.round(opts.x ?? 120);
  const y = Math.round(opts.y ?? 120);

  switch (kind) {
    case "heading":
      return {
        id: generateNotebookBlockId("hd"),
        kind: "heading",
        level: opts.preset === "h2" ? 2 : opts.preset === "h3" ? 3 : 1,
        text: "Problem Title",
        x,
        y,
        width: 380,
        createdAt: now,
        updatedAt: now,
      };
    case "richtext":
      if (opts.preset === "math") {
        return {
          id: generateNotebookBlockId("note"),
          kind: "richtext",
          content:
            "### Recurrence & Complexity\n\n$$T(n) = 2T(n/2) + n$$\n\nTime complexity is $O(n \\log n)$ and extra space is $O(n)$.",
          x,
          y,
          width: 360,
          createdAt: now,
          updatedAt: now,
        };
      }
      return {
        id: generateNotebookBlockId("note"),
        kind: "richtext",
        content:
          "Write your thoughts, intuition, or complexity notes here.\n\n- Supports **bold**, *italic*, `code`, and math like $O(n)$\n- Double-click to edit",
        x,
        y,
        width: 340,
        createdAt: now,
        updatedAt: now,
      };
    case "sticky": {
      const cat = (opts.preset as StickyCategory) || "general";
      const validCats: StickyCategory[] = [
        "general",
        "observation",
        "important",
        "mistake",
        "insight",
        "question",
        "blank",
      ];
      const category: StickyCategory = validCats.includes(cat)
        ? cat
        : "general";
      return {
        id: generateNotebookBlockId("stk"),
        kind: "sticky",
        category,
        content:
          category === "mistake"
            ? "**Counterexample:** \n\n**Why it failed:** Document what went wrong."
            : category === "insight"
            ? "Key idea that unlocks the optimal solution."
            : category === "observation"
            ? "Pattern or relationship noticed during exploration."
            : category === "question"
            ? "What is still unclear here?"
            : "Capture a quick thought or observation.",
        x,
        y,
        width: 248,
        height: 168,
        createdAt: now,
        updatedAt: now,
      };
    }
    case "code":
      return {
        id: generateNotebookBlockId("code"),
        kind: "code",
        language: opts.language ?? "python",
        title: CODE_FILENAMES[opts.language ?? "python"],
        code:
          opts.language && opts.language !== "python"
            ? ""
            : [
                "def solve(nums):",
                "    # Write your approach here",
                "    for i, x in enumerate(nums):",
                "        pass",
                "    return nums",
              ].join("\n"),
        highlightedLines: [],
        x,
        y,
        width: 360,
        height: 204,
        createdAt: now,
        updatedAt: now,
      };
    case "checklist":
      return {
        id: generateNotebookBlockId("chk"),
        kind: "checklist",
        title: "Edge cases",
        items: [
          {
            id: generateNotebookBlockId("ci"),
            text: "Empty input",
            checked: false,
          },
          {
            id: generateNotebookBlockId("ci"),
            text: "Single element",
            checked: false,
          },
          {
            id: generateNotebookBlockId("ci"),
            text: "Duplicates / negatives",
            checked: false,
          },
        ],
        x,
        y,
        width: 268,
        createdAt: now,
        updatedAt: now,
      };
    case "section":
      return {
        id: generateNotebookBlockId("sec"),
        kind: "section",
        title: "Approach 1",
        tint: "blue",
        x,
        y,
        width: 640,
        height: 400,
        orderIndex: opts.orderIndex,
        createdAt: now,
        updatedAt: now,
      };
    case "divider":
      return {
        id: generateNotebookBlockId("div"),
        kind: "divider",
        label: "",
        x,
        y,
        width: 480,
        createdAt: now,
        updatedAt: now,
      };
    case "problem":
      return {
        id: generateNotebookBlockId("prob"),
        kind: "problem",
        title: "Problem Title",
        difficulty: "medium",
        tags: ["Arrays"],
        statement:
          "Describe the problem statement here. Supports **bold**, `code`, and math like $O(n)$.",
        examples: [
          {
            id: generateNotebookBlockId("ex"),
            input: "nums = [2, 7, 11, 15], target = 9",
            output: "[0, 1]",
          },
        ],
        constraints: ["`1 <= nums.length <= 10^5`"],
        constraintsCollapsed: true,
        pinned: false,
        x,
        y,
        width: 440,
        createdAt: now,
        updatedAt: now,
      };
    case "comparison":
      return {
        id: generateNotebookBlockId("comparison"),
        kind: "comparison",
        pageIds: [],
        title: "Approach comparison",
        x,
        y,
        width: 740,
        height: 462,
        createdAt: now,
        updatedAt: now,
      };
    case "checkpoint":
      return {
        id: generateNotebookBlockId("chkpt"),
        kind: "checkpoint",
        title: "Step-by-Step Checkpoints",
        layout: opts.preset === "horizontal" ? "horizontal" : "vertical",
        showDiffs: true,
        x,
        y,
        width: opts.preset === "horizontal" ? 720 : 560,
        createdAt: now,
        updatedAt: now,
      };
  }
}

export { estimateNotebookBlockHeight as getEstimatedBlockHeight };

export function isBlockInsideSection(
  block: NotebookBlock,
  section: SectionBlock,
): boolean {
  if (block.kind === "section" || block.id === section.id) {
    return false;
  }
  const cx = block.x + block.width / 2;
  const cy = block.y + estimateNotebookBlockHeight(block) / 2;
  return (
    cx >= section.x &&
    cx <= section.x + section.width &&
    cy >= section.y &&
    cy <= section.y + section.height
  );
}

export function getBlocksInsideSection(
  blocks: readonly NotebookBlock[],
  sectionId: string,
): NotebookBlock[] {
  const section = blocks.find(
    (b): b is SectionBlock => b.kind === "section" && b.id === sectionId,
  );
  if (!section) {
    return [];
  }
  return blocks.filter((b) => isBlockInsideSection(b, section));
}

export interface OutlineSectionEntry {
  children: NotebookBlock[];
  section: SectionBlock;
  headings: HeadingBlock[];
  itemCount: number;
  mistakeCount: number;
  insightCount: number;
}

export interface PageOutline {
  loose: NotebookBlock[];
  problems: ProblemBlock[];
  sections: OutlineSectionEntry[];
  standaloneHeadings: HeadingBlock[];
  notableBlocks: Array<StickyNoteBlock | CodeCanvasBlock | CheckpointBlock>;
}

export function buildPageOutline(
  blocks: readonly NotebookBlock[],
): PageOutline {
  const problems = blocks
    .filter((b): b is ProblemBlock => b.kind === "problem")
    .sort((a, b) => a.y - b.y || a.x - b.x);

  const sectionBlocks = blocks
    .filter((b): b is SectionBlock => b.kind === "section")
    .sort((a, b) => {
      const oa = a.orderIndex ?? Number.POSITIVE_INFINITY;
      const ob = b.orderIndex ?? Number.POSITIVE_INFINITY;
      if (oa !== ob) {
        return oa - ob;
      }
      return a.y !== b.y ? a.y - b.y : a.x - b.x;
    });

  const claimedIds = new Set<string>();
  const sections: OutlineSectionEntry[] = sectionBlocks.map((section) => {
    const inside = blocks.filter((b) => {
      if (claimedIds.has(b.id)) {
        return false;
      }
      const match = isBlockInsideSection(b, section);
      if (match) {
        claimedIds.add(b.id);
      }
      return match;
    });
    const headings = inside
      .filter((b): b is HeadingBlock => b.kind === "heading")
      .sort((a, b) => a.y - b.y || a.x - b.x);
    const mistakeCount = inside.filter(
      (b) => b.kind === "sticky" && b.category === "mistake",
    ).length;
    const insightCount = inside.filter(
      (b) => b.kind === "sticky" && b.category === "insight",
    ).length;
    return {
      section,
      children: inside
        .filter((b) => b.kind !== "divider")
        .sort((a, b) => a.y - b.y || a.x - b.x),
      headings,
      itemCount: inside.length,
      mistakeCount,
      insightCount,
    };
  });

  const standaloneHeadings = blocks
    .filter(
      (b): b is HeadingBlock => b.kind === "heading" && !claimedIds.has(b.id),
    )
    .sort((a, b) => a.y - b.y || a.x - b.x);

  const notableBlocks = blocks
    .filter(
      (b): b is StickyNoteBlock | CodeCanvasBlock | CheckpointBlock =>
        b.kind === "code" ||
        b.kind === "checkpoint" ||
        (b.kind === "sticky" && b.category !== "blank"),
    )
    .sort((a, b) => a.y - b.y || a.x - b.x);

  const loose = blocks
    .filter(
      (b) =>
        b.kind !== "section" && b.kind !== "divider" && !claimedIds.has(b.id),
    )
    .sort((a, b) => a.y - b.y || a.x - b.x);
  return { loose, problems, sections, standaloneHeadings, notableBlocks };
}

export type OutlineFilter =
  | "all"
  | "mistakes"
  | "insights"
  | "questions"
  | "code"
  | "bookmarks"
  | "problems";

export interface NotebookSearchHit {
  key: string;
  pageId: string;
  pageName: string;
  blockId?: string;
  kind:
    | "page"
    | "problem"
    | "section"
    | "heading"
    | "mistake"
    | "insight"
    | "question"
    | "code"
    | "note";
  label: string;
  snippet?: string;
  badge?: string;
}

export function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\[\[([^\]\n]+)\]\]/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/==([^=]+)==/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\$\$([^$]+)\$\$/g, "$1")
    .replace(/\$([^$]+)\$/g, "$1")
    .replace(/^#{1,3}\s+/, "")
    .trim();
}

export function searchNotebookAcrossPages(
  pages: readonly NotebookPageRecord[],
  query: string,
  filter: OutlineFilter = "all",
): NotebookSearchHit[] {
  const q = query.trim().toLowerCase();
  const hits: NotebookSearchHit[] = [];

  for (const page of pages) {
    const blocks = page.notebookBlocks ?? [];

    if (filter === "all" && q && page.name.toLowerCase().includes(q)) {
      hits.push({
        key: `page:${page.id}`,
        pageId: page.id,
        pageName: page.name,
        kind: "page",
        label: page.name,
      });
    }

    for (const block of blocks) {
      if (filter === "bookmarks") {
        if (!block.bookmarked) {
          continue;
        }
        const label =
          (block.kind === "divider"
            ? block.label
            : block.kind === "heading"
            ? block.text
            : block.kind === "richtext"
            ? block.content
            : block.title ||
              (block.kind === "sticky" ? block.content : block.kind)) ||
          block.kind;
        if (!q || label.toLowerCase().includes(q)) {
          hits.push({
            key: `b:${page.id}:${block.id}`,
            pageId: page.id,
            pageName: page.name,
            blockId: block.id,
            kind: "note",
            label,
            badge: "★",
          });
        }
        continue;
      }
      if (filter === "problems" && block.kind !== "problem") {
        continue;
      }
      if (filter === "mistakes") {
        if (block.kind !== "sticky" || block.category !== "mistake") {
          continue;
        }
      } else if (filter === "insights") {
        if (block.kind !== "sticky" || block.category !== "insight") {
          continue;
        }
      } else if (filter === "questions") {
        if (block.kind !== "sticky" || block.category !== "question") {
          continue;
        }
      } else if (filter === "code") {
        if (block.kind !== "code") {
          continue;
        }
      }

      if (block.kind === "problem") {
        const hay = `${block.title} ${block.statement} ${block.tags.join(
          " ",
        )}`.toLowerCase();
        if (!q || hay.includes(q)) {
          hits.push({
            key: `b:${page.id}:${block.id}`,
            pageId: page.id,
            pageName: page.name,
            blockId: block.id,
            kind: "problem",
            label: block.title,
            badge: block.difficulty,
          });
        }
      } else if (block.kind === "section") {
        const hay = `${block.title} ${block.status ?? ""} ${
          block.timeComplexity ?? ""
        }`.toLowerCase();
        if (!q || hay.includes(q)) {
          hits.push({
            key: `b:${page.id}:${block.id}`,
            pageId: page.id,
            pageName: page.name,
            blockId: block.id,
            kind: "section",
            label: block.title,
            badge:
              block.status === "failed" ? "Did not work" : block.timeComplexity,
          });
        }
      } else if (block.kind === "heading") {
        if (!q || block.text.toLowerCase().includes(q)) {
          hits.push({
            key: `b:${page.id}:${block.id}`,
            pageId: page.id,
            pageName: page.name,
            blockId: block.id,
            kind: "heading",
            label: block.text || "Untitled heading",
          });
        }
      } else if (block.kind === "sticky") {
        const hay = `${block.title ?? ""} ${block.category} ${
          block.content
        }`.toLowerCase();
        if (!q || hay.includes(q)) {
          const kind =
            block.category === "mistake"
              ? "mistake"
              : block.category === "insight"
              ? "insight"
              : block.category === "question"
              ? "question"
              : "note";
          hits.push({
            key: `b:${page.id}:${block.id}`,
            pageId: page.id,
            pageName: page.name,
            blockId: block.id,
            kind,
            label: block.content.split("\n")[0].slice(0, 64) || block.category,
            badge: block.category === "blank" ? undefined : block.category,
          });
        }
      } else if (block.kind === "code") {
        const hay = `${block.title ?? ""} ${block.language} ${
          block.code
        }`.toLowerCase();
        if (!q || hay.includes(q)) {
          hits.push({
            key: `b:${page.id}:${block.id}`,
            pageId: page.id,
            pageName: page.name,
            blockId: block.id,
            kind: "code",
            label: block.title || block.language,
            badge: block.language,
          });
        }
      } else if (block.kind === "checklist" && q) {
        const hay = [block.title, ...block.items.map((item) => item.text)].join(
          " ",
        );
        if (hay.toLowerCase().includes(q)) {
          hits.push({
            key: `b:${page.id}:${block.id}`,
            pageId: page.id,
            pageName: page.name,
            blockId: block.id,
            kind: "note",
            label: block.title || "Checklist",
            badge: "checklist",
          });
        }
      } else if (block.kind === "richtext" && q) {
        if (block.content.toLowerCase().includes(q)) {
          hits.push({
            key: `b:${page.id}:${block.id}`,
            pageId: page.id,
            pageName: page.name,
            blockId: block.id,
            kind: "note",
            label: block.content.split("\n")[0].slice(0, 64),
          });
        }
      } else if (block.kind === "checkpoint" || block.kind === "comparison") {
        const label = block.title || "Step-by-Step Checkpoints";
        if (filter === "all" && (!q || label.toLowerCase().includes(q))) {
          hits.push({
            key: `b:${page.id}:${block.id}`,
            pageId: page.id,
            pageName: page.name,
            blockId: block.id,
            kind: "note",
            label,
            badge: block.kind === "comparison" ? "comparison" : "steps",
          });
        }
      }
    }
  }

  return hits;
}

export type CodeTokenType =
  | "keyword"
  | "string"
  | "comment"
  | "number"
  | "builtin"
  | "plain";

export interface CodeToken {
  type: CodeTokenType;
  text: string;
}

const KEYWORDS_BY_LANG: Record<CodeLanguage, Set<string>> = {
  python: new Set([
    "def",
    "return",
    "if",
    "elif",
    "else",
    "for",
    "while",
    "in",
    "not",
    "and",
    "or",
    "break",
    "continue",
    "pass",
    "import",
    "from",
    "as",
    "class",
    "True",
    "False",
    "None",
    "lambda",
    "with",
    "try",
    "except",
    "yield",
    "is",
  ]),
  javascript: new Set([
    "function",
    "const",
    "let",
    "var",
    "return",
    "if",
    "else",
    "for",
    "while",
    "of",
    "in",
    "break",
    "continue",
    "class",
    "new",
    "true",
    "false",
    "null",
    "undefined",
    "import",
    "export",
    "from",
    "try",
    "catch",
    "switch",
    "case",
  ]),
  typescript: new Set([
    "function",
    "const",
    "let",
    "var",
    "return",
    "if",
    "else",
    "for",
    "while",
    "of",
    "in",
    "break",
    "continue",
    "class",
    "new",
    "true",
    "false",
    "null",
    "undefined",
    "import",
    "export",
    "from",
    "interface",
    "type",
    "as",
    "enum",
  ]),
  cpp: new Set([
    "int",
    "long",
    "double",
    "float",
    "bool",
    "char",
    "void",
    "auto",
    "const",
    "return",
    "if",
    "else",
    "for",
    "while",
    "break",
    "continue",
    "class",
    "struct",
    "public",
    "private",
    "true",
    "false",
    "nullptr",
    "vector",
    "string",
    "using",
    "namespace",
    "include",
    "new",
    "delete",
  ]),
  java: new Set([
    "int",
    "long",
    "double",
    "float",
    "boolean",
    "char",
    "void",
    "final",
    "return",
    "if",
    "else",
    "for",
    "while",
    "break",
    "continue",
    "class",
    "public",
    "private",
    "protected",
    "static",
    "new",
    "true",
    "false",
    "null",
    "import",
    "interface",
    "extends",
    "implements",
  ]),
  pseudocode: new Set([
    "function",
    "procedure",
    "return",
    "if",
    "then",
    "elif",
    "else",
    "for",
    "to",
    "downto",
    "while",
    "do",
    "end",
    "and",
    "or",
    "not",
    "true",
    "false",
    "null",
    "repeat",
    "until",
    "each",
    "in",
    "swap",
  ]),
};

const BUILTINS = new Set([
  "len",
  "range",
  "max",
  "min",
  "sum",
  "abs",
  "enumerate",
  "zip",
  "sorted",
  "list",
  "dict",
  "set",
  "map",
  "int",
  "str",
  "float",
  "print",
  "append",
  "pop",
  "Math",
  "Array",
  "Object",
  "Map",
  "Set",
  "console",
  "push",
  "shift",
  "length",
  "std",
  "cout",
  "sort",
  "max_element",
  "min_element",
  "HashMap",
  "HashSet",
]);

export function tokenizeCodeLine(
  line: string,
  language: CodeLanguage,
): CodeToken[] {
  if (!line) {
    return [{ type: "plain", text: "" }];
  }
  const tokens: CodeToken[] = [];
  const keywords = KEYWORDS_BY_LANG[language] ?? KEYWORDS_BY_LANG.pseudocode;
  const usesHashComment = language === "python" || language === "pseudocode";

  let i = 0;
  while (i < line.length) {
    const rest = line.slice(i);

    // Comments
    if (
      (usesHashComment && rest.startsWith("#")) ||
      (!usesHashComment && rest.startsWith("//"))
    ) {
      tokens.push({ type: "comment", text: rest });
      break;
    }

    // Strings
    const ch = line[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === "\\" && j + 1 < line.length) {
          j += 2;
          continue;
        }
        if (line[j] === ch) {
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ type: "string", text: line.slice(i, j) });
      i = j;
      continue;
    }

    // Numbers
    const numMatch = rest.match(/^\d+(\.\d+)?/);
    if (numMatch && (i === 0 || !/[a-zA-Z_$]/.test(line[i - 1]))) {
      tokens.push({ type: "number", text: numMatch[0] });
      i += numMatch[0].length;
      continue;
    }

    // Identifiers & keywords
    const wordMatch = rest.match(/^[a-zA-Z_$][a-zA-Z0-9_$]*/);
    if (wordMatch) {
      const word = wordMatch[0];
      const type: CodeTokenType = keywords.has(word)
        ? "keyword"
        : BUILTINS.has(word)
        ? "builtin"
        : "plain";
      tokens.push({ type, text: word });
      i += word.length;
      continue;
    }

    // Punctuation / whitespace batch
    const nextPlain = rest.match(/^[^a-zA-Z0-9_$"'`#/]+/)?.[0] ?? ch;
    tokens.push({ type: "plain", text: nextPlain });
    i += nextPlain.length;
  }

  return tokens;
}

export function maskApproaches(blocks: NotebookBlock[]): NotebookBlock[] {
  const masked = blocks.map((section) => {
    if (section.kind !== "section" || section.solutionHidden) {
      return section;
    }
    const approach = section.groupRole
      ? section.groupRole === "approach"
      : section.status ||
        section.timeComplexity ||
        section.spaceComplexity ||
        /approach|solution/i.test(section.title) ||
        blocks.some(
          (child) =>
            (child.kind === "code" || child.kind === "checkpoint") &&
            isBlockInsideSection(child, section),
        );
    return approach
      ? { ...section, solutionHidden: true, collapsed: false }
      : section;
  });
  return masked.some((b, i) => b !== blocks[i]) ? masked : blocks;
}
