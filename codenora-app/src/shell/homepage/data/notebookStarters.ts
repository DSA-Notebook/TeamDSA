import { getCommonBounds } from "@excalidraw/element";

import { renderDsaStateToElements } from "../../../dsa-mcp/renderer/renderState";
import { LearningSessionEngine } from "../../../../../server/dsa/learningSessionModel";
import { DsaStateEngine } from "../../../../../server/dsa/dsaStateModel";

import { buildNotebookTemplate } from "../../../notebook/notebookTemplates";
import { createNotebookBlock } from "../../../notebook/notebookUtils";

import type { NotebookBlock } from "../../../notebook/notebookTypes";
import type { NotebookPageRecord } from "../../../platform/storage/notebookStore";
import type { Example } from "./algorithmExamples";

export const templates = [
  [
    "problem",
    "LeetCode Problem Sheet",
    "Compare brute force and a hash map on Two Sum.",
  ],
  [
    "run",
    "Algorithm Dry Run",
    "Track variables, pointers and each change in state.",
  ],
  [
    "interview",
    "Interview Preparation",
    "Collect patterns, mistakes and revision questions.",
  ],
  [
    "structure",
    "Data Structure Notes",
    "Sketch operations and compare their costs.",
  ],
  ["dp", "Dynamic Programming", "Plan the recurrence, base cases and table."],
  ["blank", "Blank Notebook", "Start with an empty canvas."],
] as const;

type TemplateId = typeof templates[number][0];
export type Starter =
  | { template: TemplateId }
  | { example: Example; step: number };

export function starterTitle(starter: Starter) {
  return "example" in starter
    ? starter.example.title
    : templates.find(([id]) => id === starter.template)?.[1];
}

function note(
  content: string,
  x: number,
  y: number,
  width = 380,
): NotebookBlock {
  return {
    ...createNotebookBlock("richtext", { x, y }),
    content,
    width,
  } as NotebookBlock;
}
function heading(text: string): NotebookBlock {
  return {
    ...createNotebookBlock("heading", { x: 80, y: 48 }),
    text,
    width: 630,
  } as NotebookBlock;
}

const prompts = {
  run: [
    "Input and expected output",
    "Variables and pointer positions",
    "Iteration log",
    "Result and edge cases",
  ],
  interview: [
    "Problem and constraints",
    "Pattern and reasoning",
    "Mistakes to revisit",
    "Next practice session",
  ],
  structure: [
    "Representation and invariants",
    "Insert and delete",
    "Search and traversal",
    "Time and space complexity",
  ],
  dp: [
    "State and base cases",
    "Recurrence",
    "Memoization or tabulation",
    "Table and final answer",
  ],
};

export function seedNotebook(
  starter: Starter,
  notebookId: string,
  page: NotebookPageRecord,
  compact = false,
) {
  if ("template" in starter) {
    const id = starter.template;
    if (id === "blank") {
      return;
    }
    if (id === "problem") {
      page.notebookBlocks = buildNotebookTemplate("problem_sheet");
      return;
    }
    page.notebookBlocks = [
      heading(starterTitle(starter)!),
      ...prompts[id].map((label, index) =>
        note(
          `### ${label}\n\nDouble-click to add notes.`,
          80 + (index % 2) * 440,
          156 + Math.floor(index / 2) * 208,
        ),
      ),
    ];
    if (id === "run") {
      page.notebookBlocks.push(createNotebookBlock("code", { x: 80, y: 552 }));
    }
    if (id === "dp") {
      const engine = new DsaStateEngine(notebookId, page.id);
      engine.createDpTable({ label: "dp", rows: 3, cols: 5, initialValue: 0 });
      page.dsaState = engine.getSnapshot();
      page.elements = renderDsaStateToElements(page.dsaState);
      page.starterView = { x: 70, y: 40, width: 840, height: 870 };
      for (const block of page.notebookBlocks.slice(1)) {
        block.y += 440;
      }
    }
    return;
  }
  const { example, step } = starter;
  const frame = example.frames[step];
  const states = example.frames.map((_, index) =>
    buildFrame(example, index, notebookId, page.id),
  );
  page.dsaState = states[step];
  page.elements = renderDsaStateToElements(page.dsaState);
  page.name = example.title;
  // Keep the current step and its code together without covering wider graphs.
  const [, , right, bottom] = getCommonBounds(page.elements);
  const x = compact ? 90 : Math.max(740, right + 56);
  const y = compact ? bottom + 42 : 140;
  const width = compact ? Math.max(480, right - x) : 440;
  const code = createNotebookBlock("code", { x, y });
  if (code.kind !== "code") {
    throw new Error("Expected a code block");
  }
  const lesson = new LearningSessionEngine();
  lesson.createSession({
    id: `playground-${code.id}`,
    title: example.title,
    mode: "practice",
  });
  example.frames.forEach((item, index) => {
    lesson.addStep({
      title: `${example.title} · ${index + 1}`,
      explanation: item.note,
      source: "user",
      codeBlockId: code.id,
      codeLine: item.line,
      snapshot: states[index],
    });
  });
  page.learningSession = lesson.getState()!;
  page.learningSession.currentStepIndex = step;
  page.notebookBlocks = [
    heading(example.task),
    {
      ...code,
      code: example.code,
      highlightedLines: [frame.line],
      width: compact ? code.width : width,
      height: 318,
    },
    note(
      `### Walkthrough\n\n${example.frames
        .map((f, i) => `${i + 1}. ${f.note}`)
        .join("\n")}`,
      x,
      y + 346,
      width,
    ),
  ];
  page.starterView = {
    x: 70,
    y: 40,
    width: x + width - 60,
    height: Math.max(bottom, y + 412 + example.frames.length * 22) - 30,
  };
}

function buildFrame(
  example: Example,
  step: number,
  notebookId: string,
  pageId: string,
) {
  const frame = example.frames[step];
  const values = frame.values ?? example.values;
  const engine = new DsaStateEngine(notebookId, pageId);
  const label = example.title;
  if (example.id === "tree") {
    const { tree } = engine.createTree({ values, label });
    const node = Object.values(tree.nodes).find(
      (n) => n.value === values[frame.active[0]],
    );
    if (node) {
      engine.highlightElements({
        structureId: tree.id,
        nodeIds: [node.nodeId],
      });
    }
  } else if (example.id === "bfs" || example.id === "dfs") {
    const nodes = values.map(String);
    const { graph } = engine.createGraph({
      nodes,
      label,
      directed: true,
      edges: example.edges!.map(([a, b]) => ({ from: nodes[a], to: nodes[b] })),
    });
    engine.highlightElements({
      structureId: graph.id,
      nodeIds: [nodes[frame.active[0]]],
    });
  } else if (example.id === "list") {
    const split = frame.split!;
    if (split) {
      engine.createLinkedList({
        label: "Reversed",
        values: values.slice(0, split),
      });
    }
    if (split < values.length) {
      engine.createLinkedList({
        label: "Remaining",
        values: values.slice(split),
      });
    }
  } else if (example.id === "dp") {
    engine.createDpTable({
      label: "Fibonacci",
      values: [values],
      rows: 1,
      cols: values.length,
    });
  } else {
    const { array } = engine.createArray({ label: "nums", values });
    for (const [name, index] of Object.entries(frame.pointers ?? {})) {
      engine.createPointer({
        name,
        arrayId: array.id,
        index,
        placement: name === "mid" ? "below" : "above",
      });
    }
    engine.highlightElements({ arrayId: array.id, indices: frame.active });
  }
  return engine.getSnapshot();
}
