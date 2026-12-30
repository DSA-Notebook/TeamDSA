import type React from "react";

import type { DsaNotebookState } from "../../../../server/dsa/dsaStateModel";
import type { NotebookBlockKind } from "../../notebook/notebookTypes";
import type { NotebookTemplateId } from "../../notebook/notebookTemplates";
import type { DsaActionResult } from "../useDsaMcpBridge";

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

export interface CatalogItem {
  kind: PaletteDragPayload["kind"];
  testId: string;
  label: string;
  keywords: string;
  hint: string;
  category: "structures" | "blocks" | "notes" | "patterns";
  icon: React.ReactNode;
}

export const NOTE_KIND_MAP: Partial<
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
