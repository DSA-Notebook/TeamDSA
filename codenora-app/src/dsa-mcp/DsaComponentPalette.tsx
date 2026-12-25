import React, { useEffect, useMemo, useRef, useState } from "react";

import type {
  ArrayStructure,
  DsaNotebookState,
  DsaPrimitiveValue,
} from "../../../server/dsa/dsaStateModel";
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
    | "node_dp_cell";
  toolName: string;
  args: Record<string, unknown>;
}

export interface DsaComponentPaletteProps {
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  dsaState: DsaNotebookState | null;
  onExecuteAction: (
    toolName: string,
    args: Record<string, unknown>,
    dropClientPoint?: { clientX: number; clientY: number },
  ) => DsaActionResult;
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

export function isLikelyFormulaExpression(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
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
  category: "structures" | "blocks" | "patterns";
  icon: React.ReactNode;
}

const IconArray = () => (
  <svg width="20" height="14" viewBox="0 0 20 14" fill="none" aria-hidden="true">
    <rect x="1" y="3" width="5.5" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.25" />
    <rect x="7.25" y="3" width="5.5" height="8" rx="1.5" fill="#eff6ff" stroke="#2563eb" strokeWidth="1.25" />
    <rect x="13.5" y="3" width="5.5" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.25" />
  </svg>
);

const IconList = () => (
  <svg width="20" height="14" viewBox="0 0 20 14" fill="none" aria-hidden="true">
    <rect x="1" y="3.5" width="6.5" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.25" />
    <path d="M7.5 7H12M12 7L10 5M12 7L10 9" stroke="#2563eb" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="12.5" y="3.5" width="6.5" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.25" />
  </svg>
);

const IconStack = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M3 3V13.5H13V3" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="5" y="5" width="6" height="2.4" rx="0.8" fill="#eff6ff" stroke="#2563eb" strokeWidth="1.1" />
    <rect x="5" y="9" width="6" height="2.4" rx="0.8" stroke="currentColor" strokeWidth="1.1" />
  </svg>
);

const IconQueue = () => (
  <svg width="18" height="14" viewBox="0 0 18 14" fill="none" aria-hidden="true">
    <path d="M2 3H16M2 11H16" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
    <rect x="4" y="4.8" width="4" height="4.4" rx="1" fill="#ecfdf5" stroke="#059669" strokeWidth="1.1" />
    <rect x="10" y="4.8" width="4" height="4.4" rx="1" stroke="currentColor" strokeWidth="1.1" />
  </svg>
);

const IconTree = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M8 5L4.5 11M8 5L11.5 11" stroke="currentColor" strokeWidth="1.2" />
    <circle cx="8" cy="3.5" r="2.2" fill="#eff6ff" stroke="#2563eb" strokeWidth="1.2" />
    <circle cx="4" cy="12" r="2.2" fill="#ffffff" stroke="currentColor" strokeWidth="1.2" />
    <circle cx="12" cy="12" r="2.2" fill="#ffffff" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

const IconGraph = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M4 8L11.5 4M4 8L11.5 12M11.5 4V12" stroke="currentColor" strokeWidth="1.15" />
    <circle cx="3.5" cy="8" r="2" fill="#ffffff" stroke="currentColor" strokeWidth="1.2" />
    <circle cx="12" cy="3.5" r="2" fill="#eff6ff" stroke="#2563eb" strokeWidth="1.2" />
    <circle cx="12" cy="12.5" r="2" fill="#ffffff" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

const IconGrid = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
    <path d="M8 2.5V13.5M2.5 8H13.5" stroke="currentColor" strokeWidth="1.1" />
  </svg>
);

const IconBlock = () => (
  <svg width="16" height="14" viewBox="0 0 16 14" fill="none" aria-hidden="true">
    <rect x="2" y="2" width="12" height="10" rx="2.5" stroke="currentColor" strokeWidth="1.25" strokeDasharray="2.5 1.8" />
  </svg>
);

const CATALOG_ITEMS: CatalogItem[] = [
  // Prebuilt structures (unified shortcuts)
  { kind: "array", testId: "palette-add-array", label: "Array", keywords: "array list indexed", category: "structures", icon: <IconArray /> },
  { kind: "linked_list", testId: "palette-add-linked-list", label: "Linked list", keywords: "singly linked list nodes", category: "structures", icon: <IconList /> },
  { kind: "doubly_linked_list", testId: "palette-add-doubly-list", label: "Doubly list", keywords: "doubly linked list prev next", category: "structures", icon: <IconList /> },
  { kind: "circular_linked_list", testId: "palette-add-circular-list", label: "Circular list", keywords: "circular cycle linked list", category: "structures", icon: <IconList /> },
  { kind: "stack", testId: "palette-add-stack", label: "Stack", keywords: "stack lifo push pop", category: "structures", icon: <IconStack /> },
  { kind: "queue", testId: "palette-add-queue", label: "Queue", keywords: "queue fifo enqueue dequeue", category: "structures", icon: <IconQueue /> },
  { kind: "tree", testId: "palette-add-tree", label: "Tree / BST", keywords: "tree bst binary search", category: "structures", icon: <IconTree /> },
  { kind: "graph", testId: "palette-add-graph", label: "Graph", keywords: "graph network vertices edges", category: "structures", icon: <IconGraph /> },
  { kind: "trie", testId: "palette-add-trie", label: "Trie", keywords: "trie prefix tree words", category: "structures", icon: <IconTree /> },
  { kind: "dp_table", testId: "palette-add-dp-table", label: "DP table", keywords: "dp dynamic programming matrix grid table", category: "structures", icon: <IconGrid /> },
  { kind: "hashmap", testId: "palette-add-hashmap", label: "HashMap", keywords: "hashmap dict map frequency key value table", category: "structures", icon: <IconGrid /> },
  { kind: "hashset", testId: "palette-add-hashset", label: "HashSet", keywords: "hashset set seen visited unique", category: "structures", icon: <IconBlock /> },
  { kind: "call_stack", testId: "palette-add-call-stack", label: "Call stack", keywords: "recursion call stack frame dfs backtrack", category: "structures", icon: <IconStack /> },
  // 1-Click DSA Problem-Pattern Starters
  { kind: "pattern_two_pointers", testId: "palette-pattern-two-pointers", label: "Two Pointers", keywords: "pattern two sum pointers sorted array target", category: "patterns", icon: <IconArray /> },
  { kind: "pattern_binary_search", testId: "palette-pattern-binary-search", label: "Binary Search", keywords: "pattern binary search low mid high sorted", category: "patterns", icon: <IconArray /> },
  { kind: "pattern_sliding_window", testId: "palette-pattern-sliding-window", label: "Sliding Window", keywords: "pattern sliding window subarray range sum", category: "patterns", icon: <IconArray /> },
  { kind: "pattern_reverse_list", testId: "palette-pattern-reverse-list", label: "Reverse List", keywords: "pattern reverse linked list prev curr next", category: "patterns", icon: <IconList /> },
  { kind: "pattern_fast_slow", testId: "palette-pattern-fast-slow", label: "Fast & Slow", keywords: "pattern fast slow pointers middle cycle linked list", category: "patterns", icon: <IconList /> },
  { kind: "pattern_bfs_graph", testId: "palette-pattern-bfs-graph", label: "BFS + Visited", keywords: "pattern bfs graph queue visited set", category: "patterns", icon: <IconGraph /> },
  // Atomic building blocks
  { kind: "array_element", testId: "palette-add-element", label: "Array cell", keywords: "array element cell box", category: "blocks", icon: <IconBlock /> },
  { kind: "node_list", testId: "palette-add-node-list", label: "List node", keywords: "linked list node next", category: "blocks", icon: <IconList /> },
  { kind: "node_doubly", testId: "palette-add-node-doubly", label: "Doubly node", keywords: "doubly node prev next", category: "blocks", icon: <IconList /> },
  { kind: "node_tree", testId: "palette-add-node-tree", label: "Tree node", keywords: "tree node left right", category: "blocks", icon: <IconTree /> },
  { kind: "node_trie", testId: "palette-add-node-trie", label: "Trie node", keywords: "trie char node", category: "blocks", icon: <IconTree /> },
  { kind: "node_graph", testId: "palette-add-node-graph", label: "Vertex", keywords: "graph vertex node", category: "blocks", icon: <IconGraph /> },
  { kind: "node_dp_cell", testId: "palette-add-node-dp-cell", label: "DP cell", keywords: "dp cell block", category: "blocks", icon: <IconGrid /> },
  { kind: "node_null", testId: "palette-add-node-null", label: "Null", keywords: "null terminator empty", category: "blocks", icon: <IconBlock /> },
];

export const DsaComponentPalette: React.FC<DsaComponentPaletteProps> = ({
  isOpen,
  onToggleOpen,
  dsaState,
  onExecuteAction,
  ownerDocument,
}) => {
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"structures" | "blocks" | "patterns">("structures");
  const [query, setQuery] = useState("");
  const [hoveredKind, setHoveredKind] = useState<string | null>(null);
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
            (struct.kind === "tree" ? struct.rootId : Object.keys(struct.nodes)[0]);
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
          const targetArr = arrays.find((a) => a.id === selectedArrayTarget.arrayId);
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
        const count = allStructures.filter((s) => s.kind === "stack").length + 1;
        return {
          kind,
          toolName: "create_stack",
          args: { label: count === 1 ? "stack" : `stack_${count}`, values: [10, 20, 30] },
        };
      }
      case "queue": {
        const count = allStructures.filter((s) => s.kind === "queue").length + 1;
        return {
          kind,
          toolName: "create_queue",
          args: { label: count === 1 ? "queue" : `queue_${count}`, values: [10, 20, 30] },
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
        const count = allStructures.filter((s) => s.kind === "dp_table").length + 1;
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
        const count = allStructures.filter((s) => s.kind === "hashmap" && s.variant === "map").length + 1;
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
        const count = allStructures.filter((s) => s.kind === "hashmap" && s.variant === "set").length + 1;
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
        const count = allStructures.filter((s) => s.kind === "call_stack").length + 1;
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
        return { kind, toolName: "load_pattern", args: { pattern: "two_pointers" } };
      case "pattern_binary_search":
        return { kind, toolName: "load_pattern", args: { pattern: "binary_search" } };
      case "pattern_sliding_window":
        return { kind, toolName: "load_pattern", args: { pattern: "sliding_window" } };
      case "pattern_reverse_list":
        return { kind, toolName: "load_pattern", args: { pattern: "reverse_linked_list" } };
      case "pattern_fast_slow":
        return { kind, toolName: "load_pattern", args: { pattern: "fast_slow_pointers" } };
      case "pattern_bfs_graph":
        return { kind, toolName: "load_pattern", args: { pattern: "bfs_graph" } };
      case "node_list":
        return { kind, toolName: "create_node", args: { kind: "list_node", value: 10 } };
      case "node_doubly":
        return { kind, toolName: "create_node", args: { kind: "doubly_list_node", value: 10 } };
      case "node_tree":
        return { kind, toolName: "create_node", args: { kind: "tree_node", value: 50 } };
      case "node_trie":
        return { kind, toolName: "create_node", args: { kind: "trie_node", value: "a", label: "a" } };
      case "node_graph":
        return { kind, toolName: "create_node", args: { kind: "graph_vertex", value: "A", label: "A" } };
      case "node_null":
        return { kind, toolName: "create_node", args: { kind: "null_node", value: null } };
      case "node_dp_cell":
        return { kind, toolName: "create_node", args: { kind: "dp_cell", value: 0 } };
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
      return CATALOG_ITEMS.filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.keywords.includes(q),
      );
    }
    return CATALOG_ITEMS.filter((item) => item.category === activeTab);
  }, [query, activeTab]);

  return (
    <div ref={panelRef}>
      {/* Right Dock Rail Trigger (+) — zero collision with Excalidraw's left property bar */}
      <div
        className="pointer-events-auto"
        style={{
          position: "absolute",
          top: "68px",
          right: "14px",
          zIndex: 27,
        }}
      >
        <button
          type="button"
          data-testid="dsa-palette-toggle"
          aria-label={isOpen ? "Close insert menu" : "Insert structure or block"}
          aria-expanded={isOpen}
          title="Insert structure or building block"
          onClick={() => onToggleOpen(!isOpen)}
          style={{
            width: "36px",
            height: "36px",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "10px",
            border: isOpen ? "1px solid #bfdbfe" : "1px solid #e4e4e7",
            background: isOpen ? "#eff6ff" : "#ffffff",
            color: isOpen ? "#2563eb" : "#18181b",
            boxShadow: "0 1px 3px rgba(9, 9, 11, 0.06)",
            cursor: "pointer",
            transition: "background 0.12s ease, border-color 0.12s ease",
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M8 3.2V12.8M3.2 8H12.8"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>

      {/* Figma-Style Searchable Insert Popover (opens leftward from right dock) */}
      {isOpen && (
        <aside
          data-testid="dsa-component-palette"
          aria-label="Insert DSA component"
          className="pointer-events-auto"
          style={{
            position: "absolute",
            top: "108px",
            right: "60px",
            width: "252px",
            maxHeight: "calc(100% - 176px)",
            zIndex: 29,
            display: "flex",
            flexDirection: "column",
            borderRadius: "12px",
            border: "1px solid #e4e4e7",
            background: "#ffffff",
            boxShadow: "0 4px 20px rgba(9, 9, 11, 0.09)",
            overflow: "hidden",
          }}
        >
          {/* Search + Close */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 8px 6px",
            }}
          >
            <input
              type="text"
              autoFocus
              data-testid="palette-search-input"
              aria-label="Search structures and blocks"
              placeholder="Search or drag…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && visibleItems.length > 0) {
                  handleInsertClick(visibleItems[0].kind, e.shiftKey);
                }
              }}
              style={{
                flex: 1,
                minWidth: 0,
                width: "100%",
                height: "28px",
                padding: "0 9px",
                fontSize: "12px",
                borderRadius: "7px",
                border: "1px solid #e4e4e7",
                background: "#fafafa",
                color: "#18181b",
                outline: "none",
              }}
            />
            <button
              type="button"
              data-testid="dsa-palette-collapse"
              aria-label="Close insert menu"
              onClick={() => onToggleOpen(false)}
              style={{
                flexShrink: 0,
                width: "26px",
                height: "26px",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: "6px",
                border: "none",
                background: "transparent",
                color: "#71717a",
                cursor: "pointer",
                fontSize: "14px",
              }}
            >
              ×
            </button>
          </div>

          {/* Minimal 3-Tab Bar: Structures | Blocks | Patterns (hidden while searching) */}
          {!query.trim() && (
            <div
              style={{
                display: "flex",
                gap: "2px",
                margin: "0 8px 6px",
                padding: "2px",
                borderRadius: "8px",
                background: "#f4f4f5",
              }}
            >
              {(
                [
                  { id: "structures" as const, label: "Structures" },
                  { id: "blocks" as const, label: "Blocks" },
                  { id: "patterns" as const, label: "Patterns" },
                ]
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`palette-tab-${tab.id}`}
                    aria-pressed={active}
                    onClick={() => setActiveTab(tab.id)}
                    style={{
                      flex: 1,
                      height: "24px",
                      fontSize: "11.5px",
                      fontWeight: active ? 600 : 500,
                      borderRadius: "6px",
                      border: "none",
                      background: active ? "#ffffff" : "transparent",
                      color: active ? "#18181b" : "#71717a",
                      boxShadow: active ? "0 1px 2px rgba(9, 9, 11, 0.06)" : "none",
                      cursor: "pointer",
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Clean Borderless-at-Rest Item Grid */}
          <div
            data-testid={
              activeTab === "blocks"
                ? "palette-building-blocks"
                : activeTab === "patterns"
                  ? "palette-patterns"
                  : "palette-structures"
            }
            style={{
              overflowY: "auto",
              overflowX: "hidden",
              padding: "2px 8px 8px",
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
              gap: "3px",
            }}
          >
            {visibleItems.map((item) => {
              const hovered = hoveredKind === item.kind;
              return (
                <button
                  key={item.kind}
                  type="button"
                  data-testid={item.testId}
                  draggable
                  onDragStart={(e) => handleDragStart(e, item.kind)}
                  onClick={(e) => handleInsertClick(item.kind, e.shiftKey)}
                  onMouseEnter={() => setHoveredKind(item.kind)}
                  onMouseLeave={() => setHoveredKind(null)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "7px",
                    minWidth: 0,
                    padding: "7px 8px",
                    borderRadius: "7px",
                    border: "none",
                    background: hovered ? "#f4f4f5" : "transparent",
                    color: "#3f3f46",
                    fontSize: "12px",
                    fontWeight: 500,
                    cursor: "grab",
                    textAlign: "left",
                    transition: "background 0.1s ease",
                  }}
                >
                  <span style={{ display: "inline-flex", flexShrink: 0, color: "#52525b" }}>
                    {item.icon}
                  </span>
                  <span style={{ color: "#18181b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {item.label}
                  </span>
                </button>
              );
            })}
            {visibleItems.length === 0 && (
              <div
                style={{
                  gridColumn: "1 / -1",
                  padding: "14px 8px",
                  textAlign: "center",
                  fontSize: "12px",
                  color: "#71717a",
                }}
              >
                No matching items
              </div>
            )}
          </div>

          {notice && (
            <p
              role="status"
              style={{
                margin: "0 8px 6px",
                fontSize: "11px",
                color: "#dc2626",
                padding: "4px 7px",
                borderRadius: "6px",
                background: "#fef2f2",
              }}
            >
              {notice}
            </p>
          )}

          {/* Pinned 2-Item Quick References Footer */}
          <div
            style={{
              display: "flex",
              gap: "4px",
              padding: "6px 8px",
              borderTop: "1px solid #f4f4f5",
              background: "#fafafa",
            }}
          >
            <button
              type="button"
              data-testid="palette-add-pointer"
              draggable
              onDragStart={(e) => handleDragStart(e, "pointer")}
              onClick={(e) => handleInsertClick("pointer", e.shiftKey)}
              style={{
                flex: 1,
                height: "28px",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "5px",
                borderRadius: "7px",
                border: "1px solid #e4e4e7",
                background: "#ffffff",
                color: "#18181b",
                fontSize: "11.5px",
                fontWeight: 500,
                cursor: "grab",
              }}
            >
              <span style={{ color: "#2563eb", fontWeight: 700 }}>↓</span>
              <span>Pointer</span>
            </button>
            <button
              type="button"
              data-testid="palette-add-variable"
              draggable
              onDragStart={(e) => handleDragStart(e, "variable")}
              onClick={(e) => handleInsertClick("variable", e.shiftKey)}
              style={{
                flex: 1,
                height: "28px",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "5px",
                borderRadius: "7px",
                border: "1px solid #e4e4e7",
                background: "#ffffff",
                color: "#18181b",
                fontSize: "11.5px",
                fontWeight: 500,
                cursor: "grab",
              }}
            >
              <span
                style={{
                  fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                  color: "#2563eb",
                  fontWeight: 700,
                  fontSize: "11px",
                }}
              >
                fx
              </span>
              <span>Variable</span>
            </button>
          </div>
        </aside>
      )}
    </div>
  );
};
