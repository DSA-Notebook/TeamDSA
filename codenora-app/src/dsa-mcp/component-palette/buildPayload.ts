import type {
  ArrayStructure,
  DsaNotebookState,
  DsaStructure,
} from "../../../../server/dsa/dsaStateModel";
import { nextPointerName, nextVariableName } from "./helpers";
import { NOTE_KIND_MAP } from "./types";
import type { PaletteDragPayload } from "./types";

export interface BuildPalettePayloadArgs {
  kind: PaletteDragPayload["kind"];
  dsaState: DsaNotebookState | null;
  arrays: ArrayStructure[];
  allStructures: DsaStructure[];
  selectedArrayTarget: { arrayId: string; index: number } | null;
  selectedPointerTarget:
    | { structureId: string; nodeId: string; index?: undefined }
    | { structureId: string; index: number; nodeId?: undefined }
    | null;
}

export function createPaletteBuilder(dsaState: DsaNotebookState | null) {
  const allStructures = Object.values(dsaState?.structures ?? {});
  const arrays = allStructures.filter(
    (s): s is ArrayStructure => s.kind === "array",
  );
  const cell = dsaState?.selection?.dsaTargets?.find(
    (t) => t.kind === "array_element",
  );
  const arrayId = cell?.structureId ?? arrays[0]?.id;
  const selectedArrayTarget = arrayId
    ? { arrayId, index: cell?.index ?? 0 }
    : null;

  function getPointerTarget(): BuildPalettePayloadArgs["selectedPointerTarget"] {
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
  }
  const selectedPointerTarget = getPointerTarget();
  return (kind: PaletteDragPayload["kind"]) =>
    buildPalettePayload({
      kind,
      dsaState,
      arrays,
      allStructures,
      selectedArrayTarget,
      selectedPointerTarget,
    });
}

export function buildPalettePayload({
  kind,
  dsaState,
  arrays,
  allStructures,
  selectedArrayTarget,
  selectedPointerTarget,
}: BuildPalettePayloadArgs): PaletteDragPayload | null {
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
      const count = allStructures.filter((s) => s.kind === "stack").length + 1;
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
      const count = allStructures.filter((s) => s.kind === "queue").length + 1;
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
        allStructures.filter((s) => s.kind === "hashmap" && s.variant === "map")
          .length + 1;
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
        allStructures.filter((s) => s.kind === "hashmap" && s.variant === "set")
          .length + 1;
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
}
