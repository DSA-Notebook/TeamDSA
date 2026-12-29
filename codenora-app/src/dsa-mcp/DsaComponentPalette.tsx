import { NotebookIcon } from "../notebook/NotebookIcon";
import React, { useEffect, useMemo, useRef, useState } from "react";

import type {
  ArrayStructure,
  DsaNotebookState,
  DsaPrimitiveValue,
} from "../../../server/dsa/dsaStateModel";
import type { NotebookBlockKind } from "../notebook/notebookTypes";
import {
  NOTEBOOK_TEMPLATE_LABELS,
  type NotebookTemplateId,
} from "../notebook/notebookTemplates";
import type { DsaActionResult } from "./useDsaMcpBridge";

export const DSA_COMPONENT_DRAG_MIME = "application/x-dsa-component";

export interface PaletteDragPayload {
  kind:
    | "array"
    | "array_element"
    | "pointer"
    | "variable"
    | "linked_list"
    | "doubly_linked_list"
    | "circular_linked_list"
    | "stack"
    | "queue"
    | "tree"
    | "graph"
    | "trie"
    | "dp_table"
    | "hashmap"
    | "hashset"
    | "call_stack"
    | "pattern_two_pointers"
    | "pattern_binary_search"
    | "pattern_sliding_window"
    | "pattern_reverse_list"
    | "pattern_fast_slow"
    | "pattern_bfs_graph"
    | "node_list"
    | "node_doubly"
    | "node_tree"
    | "node_trie"
    | "node_graph"
    | "node_null"
    | "node_dp_cell"
    | "note_heading"
    | "note_richtext"
    | "note_sticky"
    | "note_code"
    | "note_checklist"
    | "note_section"
    | "note_math"
    | "note_divider"
    | "note_problem"
    | "note_checkpoint"
    | "note_mistake"
    | "note_observation";
  toolName: string;
  args: Record<string, unknown>;
  notebookKind?: NotebookBlockKind;
  notebookPreset?: string;
}

export interface DsaComponentPaletteProps {
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  hideFloatingTrigger?: boolean;
  dsaState: DsaNotebookState | null;
  onExecuteAction: (
    toolName: string,
    args: Record<string, unknown>,
    dropClientPoint?: { clientX: number; clientY: number },
  ) => DsaActionResult;
  onInsertNotebookBlock?: (
    kind: NotebookBlockKind,
    opts?: {
      preset?: string;
      dropClientPoint?: { clientX: number; clientY: number };
    },
  ) => void;
  onInsertNotebookTemplate?: (templateId: NotebookTemplateId) => void;
  ownerDocument?: Document;
}

export function parsePrimitiveInput(raw: string): DsaPrimitiveValue {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed.toLowerCase() === "null") return null;
  if (trimmed.toLowerCase() === "true") return true;
  if (trimmed.toLowerCase() === "false") return false;
  if (!Number.isNaN(Number(trimmed))) {
    return Number(trimmed);
  }
  return trimmed;
}

export function stripLeadingEquals(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("=") && !trimmed.startsWith("==")) {
    return trimmed.slice(1).trim();
  }
  return trimmed;
}

export function isLikelyFormulaExpression(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("=") && !trimmed.startsWith("==")) {
    return trimmed.slice(1).trim().length > 0;
  }
  const lower = trimmed.toLowerCase();
  if (lower === "null" || lower === "true" || lower === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return false;
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return false;
  }
  // Operators, calls, indexing, member access, or bare identifiers referencing pointers/variables
  if (/[+\-*/%<>!=&|?:()[\].]/.test(trimmed)) return true;
  if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(trimmed)) return true;
  return false;
}

function nextPointerName(dsaState: DsaNotebookState | null): string {
  const existing = new Set(
    Object.values(dsaState?.pointers ?? {}).map((p) => p.name),
  );
  for (const candidate of ["i", "j", "k", "low", "mid", "high"]) {
    if (!existing.has(candidate)) return candidate;
  }
  let idx = existing.size + 1;
  while (existing.has(`p${idx}`)) idx += 1;
  return `p${idx}`;
}

function nextVariableName(dsaState: DsaNotebookState | null): string {
  const existing = new Set(Object.keys(dsaState?.variables ?? {}));
  for (const candidate of ["largest", "temp", "count", "sum", "ans"]) {
    if (!existing.has(candidate)) return candidate;
  }
  let idx = existing.size + 1;
  while (existing.has(`var${idx}`)) idx += 1;
  return `var${idx}`;
}

interface CatalogItem {
  kind: PaletteDragPayload["kind"];
  testId: string;
  label: string;
  keywords: string;
  category: "structures" | "blocks" | "notes" | "patterns";
  icon: React.ReactNode;
}

const IconArray = () => (
  <svg
    width="20"
    height="14"
    viewBox="0 0 20 14"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="1"
      y="3"
      width="5.5"
      height="8"
      rx="1.5"
      stroke="currentColor"
      strokeWidth="1.25"
    />
    <rect
      x="7.25"
      y="3"
      width="5.5"
      height="8"
      rx="1.5"
      fill="#eff6ff"
      stroke="#2563eb"
      strokeWidth="1.25"
    />
    <rect
      x="13.5"
      y="3"
      width="5.5"
      height="8"
      rx="1.5"
      stroke="currentColor"
      strokeWidth="1.25"
    />
  </svg>
);

const IconList = () => (
  <svg
    width="20"
    height="14"
    viewBox="0 0 20 14"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="1"
      y="3.5"
      width="6.5"
      height="7"
      rx="1.5"
      stroke="currentColor"
      strokeWidth="1.25"
    />
    <path
      d="M7.5 7H12M12 7L10 5M12 7L10 9"
      stroke="#2563eb"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <rect
      x="12.5"
      y="3.5"
      width="6.5"
      height="7"
      rx="1.5"
      stroke="currentColor"
      strokeWidth="1.25"
    />
  </svg>
);

const IconStack = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M3 3V13.5H13V3"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <rect
      x="5"
      y="5"
      width="6"
      height="2.4"
      rx="0.8"
      fill="#eff6ff"
      stroke="#2563eb"
      strokeWidth="1.1"
    />
    <rect
      x="5"
      y="9"
      width="6"
      height="2.4"
      rx="0.8"
      stroke="currentColor"
      strokeWidth="1.1"
    />
  </svg>
);

const IconQueue = () => (
  <svg
    width="18"
    height="14"
    viewBox="0 0 18 14"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M2 3H16M2 11H16"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
    />
    <rect
      x="4"
      y="4.8"
      width="4"
      height="4.4"
      rx="1"
      fill="#ecfdf5"
      stroke="#059669"
      strokeWidth="1.1"
    />
    <rect
      x="10"
      y="4.8"
      width="4"
      height="4.4"
      rx="1"
      stroke="currentColor"
      strokeWidth="1.1"
    />
  </svg>
);

const IconTree = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
  >
    <path d="M8 5L4.5 11M8 5L11.5 11" stroke="currentColor" strokeWidth="1.2" />
    <circle
      cx="8"
      cy="3.5"
      r="2.2"
      fill="#eff6ff"
      stroke="#2563eb"
      strokeWidth="1.2"
    />
    <circle
      cx="4"
      cy="12"
      r="2.2"
      fill="#ffffff"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <circle
      cx="12"
      cy="12"
      r="2.2"
      fill="#ffffff"
      stroke="currentColor"
      strokeWidth="1.2"
    />
  </svg>
);

const IconGraph = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M4 8L11.5 4M4 8L11.5 12M11.5 4V12"
      stroke="currentColor"
      strokeWidth="1.15"
    />
    <circle
      cx="3.5"
      cy="8"
      r="2"
      fill="#ffffff"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <circle
      cx="12"
      cy="3.5"
      r="2"
      fill="#eff6ff"
      stroke="#2563eb"
      strokeWidth="1.2"
    />
    <circle
      cx="12"
      cy="12.5"
      r="2"
      fill="#ffffff"
      stroke="currentColor"
      strokeWidth="1.2"
    />
  </svg>
);

const IconGrid = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="2.5"
      y="2.5"
      width="11"
      height="11"
      rx="1.5"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <path d="M8 2.5V13.5M2.5 8H13.5" stroke="currentColor" strokeWidth="1.1" />
  </svg>
);

const IconBlock = () => (
  <svg
    width="16"
    height="14"
    viewBox="0 0 16 14"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="2"
      y="2"
      width="12"
      height="10"
      rx="2.5"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeDasharray="2.5 1.8"
    />
  </svg>
);

const CATALOG_ITEMS: CatalogItem[] = [
  // Prebuilt structures (unified shortcuts)
  {
    kind: "array",
    testId: "palette-add-array",
    label: "Array",
    keywords: "array list indexed",
    category: "structures",
    icon: <IconArray />,
  },
  {
    kind: "linked_list",
    testId: "palette-add-linked-list",
    label: "Linked list",
    keywords: "singly linked list nodes",
    category: "structures",
    icon: <IconList />,
  },
  {
    kind: "doubly_linked_list",
    testId: "palette-add-doubly-list",
    label: "Doubly list",
    keywords: "doubly linked list prev next",
    category: "structures",
    icon: <IconList />,
  },
  {
    kind: "circular_linked_list",
    testId: "palette-add-circular-list",
    label: "Circular list",
    keywords: "circular cycle linked list",
    category: "structures",
    icon: <IconList />,
  },
  {
    kind: "stack",
    testId: "palette-add-stack",
    label: "Stack",
    keywords: "stack lifo push pop",
    category: "structures",
    icon: <IconStack />,
  },
  {
    kind: "queue",
    testId: "palette-add-queue",
    label: "Queue",
    keywords: "queue fifo enqueue dequeue",
    category: "structures",
    icon: <IconQueue />,
  },
  {
    kind: "tree",
    testId: "palette-add-tree",
    label: "Tree / BST",
    keywords: "tree bst binary search",
    category: "structures",
    icon: <IconTree />,
  },
  {
    kind: "graph",
    testId: "palette-add-graph",
    label: "Graph",
    keywords: "graph network vertices edges",
    category: "structures",
    icon: <IconGraph />,
  },
  {
    kind: "trie",
    testId: "palette-add-trie",
    label: "Trie",
    keywords: "trie prefix tree words",
    category: "structures",
    icon: <IconTree />,
  },
  {
    kind: "dp_table",
    testId: "palette-add-dp-table",
    label: "DP table",
    keywords: "dp dynamic programming matrix grid table",
    category: "structures",
    icon: <IconGrid />,
  },
  {
    kind: "hashmap",
    testId: "palette-add-hashmap",
    label: "HashMap",
    keywords: "hashmap dict map frequency key value table",
    category: "structures",
    icon: <IconGrid />,
  },
  {
    kind: "hashset",
    testId: "palette-add-hashset",
    label: "HashSet",
    keywords: "hashset set seen visited unique",
    category: "structures",
    icon: <IconBlock />,
  },
  {
    kind: "call_stack",
    testId: "palette-add-call-stack",
    label: "Call stack",
    keywords: "recursion call stack frame dfs backtrack",
    category: "structures",
    icon: <IconStack />,
  },
  // 1-Click DSA Problem-Pattern Starters
  {
    kind: "pattern_two_pointers",
    testId: "palette-pattern-two-pointers",
    label: "Two Pointers",
    keywords: "pattern two sum pointers sorted array target",
    category: "patterns",
    icon: <IconArray />,
  },
  {
    kind: "pattern_binary_search",
    testId: "palette-pattern-binary-search",
    label: "Binary Search",
    keywords: "pattern binary search low mid high sorted",
    category: "patterns",
    icon: <IconArray />,
  },
  {
    kind: "pattern_sliding_window",
    testId: "palette-pattern-sliding-window",
    label: "Sliding Window",
    keywords: "pattern sliding window subarray range sum",
    category: "patterns",
    icon: <IconArray />,
  },
  {
    kind: "pattern_reverse_list",
    testId: "palette-pattern-reverse-list",
    label: "Reverse List",
    keywords: "pattern reverse linked list prev curr next",
    category: "patterns",
    icon: <IconList />,
  },
  {
    kind: "pattern_fast_slow",
    testId: "palette-pattern-fast-slow",
    label: "Fast & Slow",
    keywords: "pattern fast slow pointers middle cycle linked list",
    category: "patterns",
    icon: <IconList />,
  },
  {
    kind: "pattern_bfs_graph",
    testId: "palette-pattern-bfs-graph",
    label: "BFS + Visited",
    keywords: "pattern bfs graph queue visited set",
    category: "patterns",
    icon: <IconGraph />,
  },
  // Atomic building blocks
  {
    kind: "array_element",
    testId: "palette-add-element",
    label: "Array cell",
    keywords: "array element cell box",
    category: "blocks",
    icon: <IconBlock />,
  },
  {
    kind: "node_list",
    testId: "palette-add-node-list",
    label: "List node",
    keywords: "linked list node next",
    category: "blocks",
    icon: <IconList />,
  },
  {
    kind: "node_doubly",
    testId: "palette-add-node-doubly",
    label: "Doubly node",
    keywords: "doubly node prev next",
    category: "blocks",
    icon: <IconList />,
  },
  {
    kind: "node_tree",
    testId: "palette-add-node-tree",
    label: "Tree node",
    keywords: "tree node left right",
    category: "blocks",
    icon: <IconTree />,
  },
  {
    kind: "node_trie",
    testId: "palette-add-node-trie",
    label: "Trie node",
    keywords: "trie char node",
    category: "blocks",
    icon: <IconTree />,
  },
  {
    kind: "node_graph",
    testId: "palette-add-node-graph",
    label: "Vertex",
    keywords: "graph vertex node",
    category: "blocks",
    icon: <IconGraph />,
  },
  {
    kind: "node_dp_cell",
    testId: "palette-add-node-dp-cell",
    label: "DP cell",
    keywords: "dp cell block",
    category: "blocks",
    icon: <IconGrid />,
  },
  {
    kind: "node_null",
    testId: "palette-add-node-null",
    label: "Null",
    keywords: "null terminator empty",
    category: "blocks",
    icon: <IconBlock />,
  },
  // Notebook components (Phase 1)
  {
    kind: "note_problem",
    testId: "palette-note-problem",
    label: "Problem",
    keywords: "note problem statement leetcode example constraints",
    category: "notes",
    icon: <NotebookIcon name="problem" />,
  },
  {
    kind: "note_checkpoint",
    testId: "palette-note-checkpoint",
    label: "Checkpoint",
    keywords: "note checkpoint step dry run timeline replay snapshot",
    category: "notes",
    icon: <NotebookIcon name="checkpoint" />,
  },
  {
    kind: "note_heading",
    testId: "palette-note-heading",
    label: "Heading",
    keywords: "note heading title h1 h2 h3 outline",
    category: "notes",
    icon: <NotebookIcon name="heading" />,
  },
  {
    kind: "note_richtext",
    testId: "palette-note-richtext",
    label: "Text note",
    keywords: "note text paragraph rich markdown explanation",
    category: "notes",
    icon: <NotebookIcon name="richtext" />,
  },
  {
    kind: "note_sticky",
    testId: "palette-note-sticky",
    label: "Sticky note",
    keywords: "note sticky general quick thought",
    category: "notes",
    icon: <NotebookIcon name="sticky" />,
  },
  {
    kind: "note_mistake",
    testId: "palette-note-mistake",
    label: "Mistake",
    keywords: "note mistake failed wrong counterexample trap",
    category: "notes",
    icon: <NotebookIcon name="sticky" />,
  },
  {
    kind: "note_observation",
    testId: "palette-note-observation",
    label: "Observation",
    keywords: "note observation insight pattern discovery",
    category: "notes",
    icon: <NotebookIcon name="sticky" />,
  },
  {
    kind: "note_code",
    testId: "palette-note-code",
    label: "Code block",
    keywords: "note code python js ts cpp java pseudocode snippet",
    category: "notes",
    icon: <NotebookIcon name="code" />,
  },
  {
    kind: "note_checklist",
    testId: "palette-note-checklist",
    label: "Checklist",
    keywords: "note checklist edge cases todo list",
    category: "notes",
    icon: <NotebookIcon name="checklist" />,
  },
  {
    kind: "note_section",
    testId: "palette-note-section",
    label: "Section",
    keywords: "note section group approach frame container",
    category: "notes",
    icon: <NotebookIcon name="section" />,
  },
  {
    kind: "note_math",
    testId: "palette-note-math",
    label: "Math formula",
    keywords: "note math katex latex complexity recurrence equation",
    category: "notes",
    icon: <NotebookIcon name="math" />,
  },
  {
    kind: "note_divider",
    testId: "palette-note-divider",
    label: "Divider",
    keywords: "note divider line separator rule",
    category: "notes",
    icon: <NotebookIcon name="divider" />,
  },
];

const NOTE_KIND_MAP: Partial<
  Record<
    PaletteDragPayload["kind"],
    { notebookKind: NotebookBlockKind; notebookPreset?: string }
  >
> = {
  note_problem: { notebookKind: "problem" },
  note_checkpoint: { notebookKind: "checkpoint" },
  note_heading: { notebookKind: "heading" },
  note_richtext: { notebookKind: "richtext" },
  note_sticky: { notebookKind: "sticky" },
  note_mistake: { notebookKind: "sticky", notebookPreset: "mistake" },
  note_observation: { notebookKind: "sticky", notebookPreset: "observation" },
  note_code: { notebookKind: "code" },
  note_checklist: { notebookKind: "checklist" },
  note_section: { notebookKind: "section" },
  note_math: { notebookKind: "richtext", notebookPreset: "math" },
  note_divider: { notebookKind: "divider" },
};

export const DsaComponentPalette: React.FC<DsaComponentPaletteProps> = ({
  isOpen,
  onToggleOpen,
  hideFloatingTrigger = false,
  dsaState,
  onExecuteAction,
  onInsertNotebookBlock,
  onInsertNotebookTemplate,
  ownerDocument,
}) => {
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    "structures" | "blocks" | "notes" | "patterns"
  >("structures");
  const [query, setQuery] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !ownerDocument) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onToggleOpen(false);
    };
    ownerDocument.addEventListener("keydown", onKeyDown);
    return () => ownerDocument.removeEventListener("keydown", onKeyDown);
  }, [isOpen, ownerDocument, onToggleOpen]);

  const arrays = useMemo(
    () =>
      Object.values(dsaState?.structures ?? {}).filter(
        (s): s is ArrayStructure => s.kind === "array",
      ),
    [dsaState],
  );

  const allStructures = useMemo(
    () => Object.values(dsaState?.structures ?? {}),
    [dsaState],
  );

  const selectedArrayTarget = useMemo(() => {
    const hit = dsaState?.selection?.dsaTargets?.find(
      (t) => t.kind === "array_element",
    );
    if (hit?.structureId) {
      return { arrayId: hit.structureId, index: hit.index ?? 0 };
    }
    if (arrays.length > 0) {
      return { arrayId: arrays[0].id, index: 0 };
    }
    return null;
  }, [dsaState, arrays]);

  const selectedPointerTarget = useMemo(() => {
    const hit = dsaState?.selection?.dsaTargets?.find(
      (t) =>
        t.kind === "array_element" ||
        t.kind === "linked_list_node" ||
        t.kind === "stack_item" ||
        t.kind === "queue_item" ||
        t.kind === "tree_node" ||
        t.kind === "graph_node" ||
        t.kind === "canvas_node",
    );
    if (hit?.kind === "canvas_node" && hit.nodeId) {
      return { structureId: "__canvas__", nodeId: hit.nodeId };
    }
    if (hit?.structureId) {
      const struct = dsaState?.structures[hit.structureId];
      if (struct) {
        if (struct.kind === "tree" || struct.kind === "graph") {
          const fallbackNode =
            hit.elementId ??
            (struct.kind === "tree"
              ? struct.rootId
              : Object.keys(struct.nodes)[0]);
          if (fallbackNode) {
            return { structureId: struct.id, nodeId: fallbackNode };
          }
        } else {
          return { structureId: struct.id, index: hit.index ?? 0 };
        }
      }
    }
    if (arrays.length > 0) {
      return { structureId: arrays[0].id, index: 0 };
    }
    for (const s of allStructures) {
      if (s.kind === "linked_list" && s.nodes.length > 0) {
        return { structureId: s.id, index: 0 };
      }
      if ((s.kind === "stack" || s.kind === "queue") && s.items.length > 0) {
        return { structureId: s.id, index: 0 };
      }
      if (s.kind === "tree" && s.rootId) {
        return { structureId: s.id, nodeId: s.rootId };
      }
      if (s.kind === "graph" && Object.keys(s.nodes).length > 0) {
        return { structureId: s.id, nodeId: Object.keys(s.nodes)[0] };
      }
    }
    for (const node of Object.values(dsaState?.nodes ?? {})) {
      return { structureId: "__canvas__", nodeId: node.nodeId };
    }
    return null;
  }, [dsaState, arrays, allStructures]);

  const buildPayload = (
    kind: PaletteDragPayload["kind"],
  ): PaletteDragPayload | null => {
    switch (kind) {
      case "array": {
        const idx = arrays.length + 1;
        return {
          kind,
          toolName: "create_array",
          args: {
            label: idx === 1 ? "nums" : `nums_${idx}`,
            values: [10, 25, 7, 42, 18],
          },
        };
      }
      case "array_element": {
        if (selectedArrayTarget) {
          const targetArr = arrays.find(
            (a) => a.id === selectedArrayTarget.arrayId,
          );
          if (targetArr) {
            return {
              kind,
              toolName: "insert_element",
              args: {
                arrayId: targetArr.id,
                index: targetArr.elements.length,
                value: 30,
              },
            };
          }
        }
        return {
          kind,
          toolName: "create_array",
          args: { label: "nums", values: [30] },
        };
      }
      case "pointer": {
        if (!selectedPointerTarget) return null;
        return {
          kind,
          toolName: "create_pointer",
          args: {
            name: nextPointerName(dsaState),
            structureId: selectedPointerTarget.structureId,
            ...(selectedPointerTarget.nodeId
              ? { nodeId: selectedPointerTarget.nodeId }
              : {
                  arrayId: selectedPointerTarget.structureId,
                  index: selectedPointerTarget.index ?? 0,
                }),
            bindingMode: "element",
            overwrite: true,
          },
        };
      }
      case "linked_list":
        return {
          kind,
          toolName: "assemble_structure",
          args: { template: "singly_linked_list", values: [10, 20, 30, 40] },
        };
      case "doubly_linked_list":
        return {
          kind,
          toolName: "assemble_structure",
          args: { template: "doubly_linked_list", values: [10, 20, 30] },
        };
      case "circular_linked_list":
        return {
          kind,
          toolName: "assemble_structure",
          args: { template: "circular_linked_list", values: [10, 20, 30] },
        };
      case "stack": {
        const count =
          allStructures.filter((s) => s.kind === "stack").length + 1;
        return {
          kind,
          toolName: "create_stack",
          args: {
            label: count === 1 ? "stack" : `stack_${count}`,
            values: [10, 20, 30],
          },
        };
      }
      case "queue": {
        const count =
          allStructures.filter((s) => s.kind === "queue").length + 1;
        return {
          kind,
          toolName: "create_queue",
          args: {
            label: count === 1 ? "queue" : `queue_${count}`,
            values: [10, 20, 30],
          },
        };
      }
      case "tree":
        return {
          kind,
          toolName: "assemble_structure",
          args: { template: "bst", values: [50, 30, 70, 20, 40, 60, 80] },
        };
      case "graph":
        return {
          kind,
          toolName: "assemble_structure",
          args: {
            template: "graph",
            directed: false,
            nodes: ["A", "B", "C", "D"],
            edges: [
              { from: "A", to: "B", weight: 4 },
              { from: "A", to: "C", weight: 2 },
              { from: "B", to: "D", weight: 5 },
              { from: "C", to: "D", weight: 1 },
            ],
          },
        };
      case "trie":
        return {
          kind,
          toolName: "assemble_structure",
          args: { template: "trie", words: ["cat", "car", "dog"] },
        };
      case "dp_table": {
        const count =
          allStructures.filter((s) => s.kind === "dp_table").length + 1;
        return {
          kind,
          toolName: "create_dp_table",
          args: {
            label: count === 1 ? "dp" : `dp_${count}`,
            rows: 4,
            cols: 5,
            initialValue: 0,
          },
        };
      }
      case "hashmap": {
        const count =
          allStructures.filter(
            (s) => s.kind === "hashmap" && s.variant === "map",
          ).length + 1;
        return {
          kind,
          toolName: "create_hashmap",
          args: {
            label: count === 1 ? "freq" : `map_${count}`,
            variant: "map",
            entries: [
              { key: "2", value: 0 },
              { key: "7", value: 1 },
            ],
          },
        };
      }
      case "hashset": {
        const count =
          allStructures.filter(
            (s) => s.kind === "hashmap" && s.variant === "set",
          ).length + 1;
        return {
          kind,
          toolName: "create_hashmap",
          args: {
            label: count === 1 ? "seen" : `set_${count}`,
            variant: "set",
            entries: [{ key: "A" }, { key: "B" }],
          },
        };
      }
      case "call_stack": {
        const count =
          allStructures.filter((s) => s.kind === "call_stack").length + 1;
        return {
          kind,
          toolName: "create_call_stack",
          args: {
            label: count === 1 ? "Call Stack" : `Call Stack ${count}`,
            frames: [
              { fnName: "dfs", argsSummary: "root, 0", status: "waiting" },
              { fnName: "dfs", argsSummary: "left, 1", status: "active" },
            ],
          },
        };
      }
      case "pattern_two_pointers":
        return {
          kind,
          toolName: "load_pattern",
          args: { pattern: "two_pointers" },
        };
      case "pattern_binary_search":
        return {
          kind,
          toolName: "load_pattern",
          args: { pattern: "binary_search" },
        };
      case "pattern_sliding_window":
        return {
          kind,
          toolName: "load_pattern",
          args: { pattern: "sliding_window" },
        };
      case "pattern_reverse_list":
        return {
          kind,
          toolName: "load_pattern",
          args: { pattern: "reverse_linked_list" },
        };
      case "pattern_fast_slow":
        return {
          kind,
          toolName: "load_pattern",
          args: { pattern: "fast_slow_pointers" },
        };
      case "pattern_bfs_graph":
        return {
          kind,
          toolName: "load_pattern",
          args: { pattern: "bfs_graph" },
        };
      case "node_list":
        return {
          kind,
          toolName: "create_node",
          args: { kind: "list_node", value: 10 },
        };
      case "node_doubly":
        return {
          kind,
          toolName: "create_node",
          args: { kind: "doubly_list_node", value: 10 },
        };
      case "node_tree":
        return {
          kind,
          toolName: "create_node",
          args: { kind: "tree_node", value: 50 },
        };
      case "node_trie":
        return {
          kind,
          toolName: "create_node",
          args: { kind: "trie_node", value: "a", label: "a" },
        };
      case "node_graph":
        return {
          kind,
          toolName: "create_node",
          args: { kind: "graph_vertex", value: "A", label: "A" },
        };
      case "node_null":
        return {
          kind,
          toolName: "create_node",
          args: { kind: "null_node", value: null },
        };
      case "node_dp_cell":
        return {
          kind,
          toolName: "create_node",
          args: { kind: "dp_cell", value: 0 },
        };
      case "variable":
        return {
          kind,
          toolName: "create_variable",
          args: {
            name: nextVariableName(dsaState),
            value: 10,
            overwrite: true,
          },
        };
      default: {
        const noteSpec = NOTE_KIND_MAP[kind];
        if (noteSpec) {
          return {
            kind,
            toolName: "__notebook_block__",
            args: {},
            notebookKind: noteSpec.notebookKind,
            notebookPreset: noteSpec.notebookPreset,
          };
        }
        return null;
      }
    }
  };

  const handleDragStart = (
    e: React.DragEvent<HTMLElement>,
    kind: PaletteDragPayload["kind"],
  ) => {
    const payload = buildPayload(kind);
    if (!payload) {
      e.preventDefault();
      setNotice("Add a structure or node first to attach a pointer");
      return;
    }
    setNotice(null);
    e.dataTransfer.setData(DSA_COMPONENT_DRAG_MIME, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "copy";
  };

  const handleInsertClick = (
    kind: PaletteDragPayload["kind"],
    keepOpen = false,
  ) => {
    const noteSpec = NOTE_KIND_MAP[kind];
    if (noteSpec) {
      if (onInsertNotebookBlock) {
        onInsertNotebookBlock(noteSpec.notebookKind, {
          preset: noteSpec.notebookPreset,
        });
        setNotice(null);
        if (!keepOpen) onToggleOpen(false);
      } else {
        setNotice("Notebook blocks are unavailable here");
      }
      return;
    }
    const payload = buildPayload(kind);
    if (!payload) {
      setNotice("Add a structure or node first to attach a pointer");
      return;
    }
    const res = onExecuteAction(payload.toolName, payload.args);
    if (!res.ok) {
      setNotice(res.error || "Could not add component");
    } else {
      setNotice(null);
      if (!keepOpen) {
        onToggleOpen(false);
      }
    }
  };

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      const tools: CatalogItem[] = [
        {
          kind: "pointer",
          testId: "palette-add-pointer",
          label: "Pointer",
          category: "blocks",
          keywords: "pointer index",
          icon: <NotebookIcon name="pointer" />,
        },
        {
          kind: "variable",
          testId: "palette-add-variable",
          label: "Variable",
          category: "blocks",
          keywords: "variable value formula",
          icon: <NotebookIcon name="variable" />,
        },
      ];
      // Prefer the visible tool name over a substring of a keyword such as "leetcode".
      const rank = (item: CatalogItem) => {
        const label = item.label.toLowerCase();
        if (label === q) return 0;
        if (label.startsWith(q)) return 1;
        return label.includes(q) ? 2 : 3;
      };
      return [...CATALOG_ITEMS, ...tools]
        .filter(
          (item) =>
            item.label.toLowerCase().includes(q) || item.keywords.includes(q),
        )
        .sort((a, b) => rank(a) - rank(b));
    }
    return CATALOG_ITEMS.filter((item) => item.category === activeTab);
  }, [query, activeTab]);

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setNotice(null);
    }
  }, [isOpen]);

  return (
    <div ref={panelRef}>
      {!hideFloatingTrigger && (
        <button
          type="button"
          className="book-trigger book-insert"
          data-testid="dsa-palette-toggle"
          aria-label={isOpen ? "Close insert menu" : "Insert structure or block"}
          aria-expanded={isOpen}
          title="Insert structures, blocks, notes or patterns"
          onClick={() => onToggleOpen(!isOpen)}
        >
          <NotebookIcon name="plus" size={21} />
        </button>
      )}
      {isOpen && (
        <aside
          data-testid="dsa-component-palette"
          aria-label="Insert DSA component"
          className="book-panel book-palette"
        >
          <header>
            <NotebookIcon name="insert" size={19} />
            <strong>Insert</strong>
            <button
              type="button"
              data-testid="dsa-palette-collapse"
              aria-label="Close insert menu"
              onClick={() => onToggleOpen(false)}
            >
              <NotebookIcon name="close" />
            </button>
          </header>
          <label className="book-search">
            <NotebookIcon name="search" />
            <input
              type="search"
              autoFocus
              data-testid="palette-search-input"
              aria-label="Search structures and blocks"
              placeholder="Search all tools"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.nativeEvent.isComposing &&
                  visibleItems.length
                )
                  handleInsertClick(visibleItems[0].kind, e.shiftKey);
              }}
            />
          </label>
          <nav className="book-tabs" aria-label="Insert categories">
            {(["structures", "blocks", "notes", "patterns"] as const).map(
              (tab) => (
                <button
                  type="button"
                  key={tab}
                  data-testid={`palette-tab-${tab}`}
                  aria-pressed={!query.trim() && activeTab === tab}
                  onClick={() => {
                    setActiveTab(tab);
                    setQuery("");
                    setNotice(null);
                  }}
                >
                  {tab[0].toUpperCase() + tab.slice(1)}
                </button>
              ),
            )}
          </nav>
          <div className="book-scroll" key={query.trim() || activeTab}>
            <div
              className="book-tools"
              data-testid={
                activeTab === "blocks"
                  ? "palette-building-blocks"
                  : `palette-${activeTab}`
              }
            >
              {visibleItems.map((item) => (
                <button
                  type="button"
                  key={item.kind}
                  data-kind={item.kind}
                  data-testid={item.testId}
                  draggable
                  onDragStart={(e) => handleDragStart(e, item.kind)}
                  onClick={(e) => handleInsertClick(item.kind, e.shiftKey)}
                >
                  <span>{item.icon}</span>
                  {item.label}
                </button>
              ))}
            </div>
            {!visibleItems.length && (
              <p>No matching tools. Try a different name.</p>
            )}
            {!query.trim() &&
              activeTab === "notes" &&
              onInsertNotebookTemplate && (
                <section data-testid="palette-starter-templates">
                  <h3>Starter templates</h3>
                  <div className="book-templates">
                    {(
                      ["problem_sheet", "concept_note", "rough_work"] as const
                    ).map((id) => (
                      <button
                        type="button"
                        key={id}
                        data-testid={`palette-template-${id}`}
                        onClick={() => {
                          onInsertNotebookTemplate(id);
                          onToggleOpen(false);
                        }}
                      >
                        {NOTEBOOK_TEMPLATE_LABELS[id]}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            {!query.trim() &&
              (activeTab === "structures" || activeTab === "blocks") && (
                <section className="book-tools">
                  {(["pointer", "variable"] as const).map((kind) => (
                    <button
                      type="button"
                      key={kind}
                      data-testid={`palette-add-${kind}`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, kind)}
                      onClick={(e) => handleInsertClick(kind, e.shiftKey)}
                    >
                      <span>
                        <NotebookIcon name={kind} />
                      </span>
                      {kind === "pointer" ? "Pointer" : "Variable"}
                    </button>
                  ))}
                </section>
              )}
          </div>
          {notice && <p role="status">{notice}</p>}
        </aside>
      )}
    </div>
  );
};
