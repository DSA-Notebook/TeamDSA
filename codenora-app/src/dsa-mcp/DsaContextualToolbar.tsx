import {RangeControls,LinkControls,DpControls} from "./GuideControls";
import React, { useEffect, useMemo, useRef, useState } from "react";

import type {
  ArrayStructure,
  CallStackStructure,
  DpTableStructure,
  DsaEdge,
  DsaHighlightStyle,
  DsaNode,
  DsaNotebookState,
  DsaPointer,
  DsaStructure,
  DsaVariable,
  GraphStructure,
  HashMapStructure,
  LinkedListStructure,
  QueueStructure,
  StackStructure,
  TreeStructure,
} from "../../../server/dsa/dsaStateModel";
import { POINTER_COLORS } from "../../../server/dsa/pointerEngine";
import {
  isLikelyFormulaExpression,
  parsePrimitiveInput,
  stripLeadingEquals,
} from "./DsaComponentPalette";
import { buildVariableFormulaPresets } from "./variableFormulaPresets";
import type { DsaActionResult } from "./useDsaMcpBridge";

export interface DsaContextualToolbarProps {
  dsaState: DsaNotebookState | null;
  canUndo: boolean;
  canRedo: boolean;
  onExecuteAction: (
    toolName: string,
    args: Record<string, unknown>,
  ) => DsaActionResult;
  onUndo: () => boolean;
  onRedo: () => boolean;
  hideHistoryButtons?: boolean;
  topOffset?: number;
  rightPanelOpen?: boolean;
  ownerDocument?: Document;
}

type ActivePopover =
  | "none"
  | "values"
  | "rename"
  | "add_edge"
  | "connect"
  | "sim"
  | "highlight"
  | "fn"
  | "more";

const HIGHLIGHT_SWATCHES: Array<{
  style: DsaHighlightStyle;
  label: string;
  color: string;
}> = [
  { style: "found", label: "Found / Answer", color: "#10b981" },
  { style: "current", label: "Current", color: "#2563eb" },
  { style: "compare", label: "Compare", color: "#6366f1" },
  { style: "warning", label: "Pivot / Path", color: "#f59e0b" },
  { style: "eliminated", label: "Eliminated", color: "#94a3b8" },
];

const Divider = () => (
  <span
    role="separator"
    aria-orientation="vertical"
    style={{
      width: "1px",
      height: "16px",
      backgroundColor: "#e4e4e7",
      flexShrink: 0,
      margin: "0 2px",
    }}
  />
);

const MenuDivider = () => (
  <div
    role="separator"
    style={{
      height: "1px",
      backgroundColor: "#f4f4f5",
      margin: "4px 2px",
    }}
  />
);

const toolbarBtnStyle = (
  active = false,
  danger = false,
  disabled = false,
): React.CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "4px",
  height: "28px",
  padding: "0 8px",
  borderRadius: "7px",
  border: active ? "1px solid var(--studio-accent-border, #bfdbfe)" : "1px solid transparent",
  background: active ? "var(--studio-accent-soft, #eff6ff)" : "transparent",
  color: disabled
    ? "var(--studio-text-muted, #a1a1aa)"
    : danger
      ? "var(--studio-danger, #dc2626)"
      : active
        ? "var(--studio-accent, #2563eb)"
        : "var(--studio-text, #27272a)",
  fontSize: "12px",
  fontWeight: 500,
  cursor: disabled ? "not-allowed" : "pointer",
  whiteSpace: "nowrap",
});

const compactInputStyle: React.CSSProperties = {
  width: "54px",
  height: "24px",
  padding: "0 6px",
  fontSize: "12px",
  fontFamily: '"JetBrains Mono", ui-monospace, monospace',
  border: "1px solid var(--studio-border, #e4e4e7)",
  borderRadius: "6px",
  background: "var(--studio-surface-subtle, #fafafa)",
  color: "var(--studio-text, #18181b)",
  outline: "none",
};

const popoverCardStyle: React.CSSProperties = {
  padding: "8px 10px",
  borderRadius: "10px",
  border: "1px solid var(--studio-border, #e4e4e7)",
  background: "var(--studio-surface-solid, rgba(255, 255, 255, 0.98))",
  backdropFilter: "blur(10px)",
  boxShadow: "var(--studio-shadow-lg, 0 2px 4px rgba(9, 9, 11, 0.04), 0 10px 28px rgba(9, 9, 11, 0.1))",
  color: "var(--studio-text, #18181b)",
};

const menuCardStyle: React.CSSProperties = {
  ...popoverCardStyle,
  padding: "4px",
  minWidth: "168px",
  maxHeight: "min(420px, 55vh)",
  overflowY: "auto",
  display: "flex",
  flexDirection: "column",
  gap: "1px",
};

interface MenuItemProps {
  label: string;
  onClick: () => void;
  testId?: string;
  danger?: boolean;
  disabled?: boolean;
  active?: boolean;
  shortcut?: string;
}

const MenuItem: React.FC<MenuItemProps> = ({
  label,
  onClick,
  testId,
  danger = false,
  disabled = false,
  active = false,
  shortcut,
}) => {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      type="button"
      data-testid={testId}
      aria-disabled={disabled || undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => {
        if (!disabled) onClick();
      }}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        width: "100%",
        height: "28px",
        padding: "0 8px",
        border: "none",
        borderRadius: "6px",
        background: disabled
          ? "transparent"
          : hovered
            ? danger
              ? "#fef2f2"
              : "#f4f4f5"
            : active
              ? "#eff6ff"
              : "transparent",
        color: disabled
          ? "#a1a1aa"
          : danger
            ? "#dc2626"
            : active
              ? "#2563eb"
              : "#27272a",
        fontSize: "12px",
        fontWeight: 500,
        textAlign: "left",
        cursor: disabled ? "not-allowed" : "pointer",
        whiteSpace: "nowrap",
      }}
    >
      <span>{label}</span>
      {shortcut && (
        <span
          style={{
            fontSize: "10.5px",
            color: "#a1a1aa",
            fontFamily: '"JetBrains Mono", ui-monospace, monospace',
          }}
        >
          {shortcut}
        </span>
      )}
    </button>
  );
};

function nextAvailablePointerName(state: DsaNotebookState): string {
  const used = new Set(Object.values(state.pointers).map((p) => p.name));
  for (const name of ["i", "j", "k", "low", "mid", "high"]) {
    if (!used.has(name)) return name;
  }
  let idx = used.size + 1;
  while (used.has(`p${idx}`)) idx += 1;
  return `p${idx}`;
}

export const DsaContextualToolbar: React.FC<DsaContextualToolbarProps> = ({
  dsaState,
  canUndo,
  canRedo,
  onExecuteAction,
  onUndo,
  onRedo,
  hideHistoryButtons = false,
  topOffset = 66,
  rightPanelOpen,
  ownerDocument,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activePopover, setActivePopover] = useState<ActivePopover>("none");
  const [renameDraft, setRenameDraft] = useState("");
  const [cellDrafts, setCellDrafts] = useState<Record<number, string>>({});
  const [bulkArrayDraft, setBulkArrayDraft] = useState("");
  const [valueInputDraft, setValueInputDraft] = useState("42");
  const [hmKeyDraft, setHmKeyDraft] = useState("k");
  const [hmValDraft, setHmValDraft] = useState("1");
  const [csFrameDraft, setCsFrameDraft] = useState("dfs(node)");
  const [edgeFromDraft, setEdgeFromDraft] = useState("");
  const [edgeToDraft, setEdgeToDraft] = useState("");
  const [edgeWeightDraft, setEdgeWeightDraft] = useState("");
  const [variableInputDraft, setVariableInputDraft] = useState("");
  const [connectFieldDraft, setConnectFieldDraft] = useState("next");
  const [connectTargetDraft, setConnectTargetDraft] = useState("");
  const [connectWeightDraft, setConnectWeightDraft] = useState("");
  const [statusError, setStatusError] = useState<string | null>(null);

  const primaryTarget = useMemo(() => {
    const targets = dsaState?.selection?.dsaTargets ?? [];
    return (
      targets.find(
        (t) =>
          t.kind === "array_element" ||
          t.kind === "linked_list_node" ||
          t.kind === "stack_item" ||
          t.kind === "queue_item" ||
          t.kind === "tree_node" ||
          t.kind === "trie_node" ||
          t.kind === "dp_cell" ||
          t.kind === "hashmap_entry" ||
          t.kind === "call_frame" ||
          t.kind === "graph_node" ||
          t.kind === "graph_edge" ||
          t.kind === "canvas_node" ||
          t.kind === "canvas_edge" ||
          t.kind === "pointer" ||
          t.kind === "variable",
      ) ?? null
    );
  }, [dsaState]);

  const selectedDpTable: DpTableStructure | null = useMemo(() => {
    if (
      !dsaState ||
      primaryTarget?.kind !== "dp_cell" ||
      !primaryTarget.structureId
    ) {
      return null;
    }
    const struct = dsaState.structures[primaryTarget.structureId];
    return struct?.kind === "dp_table" ? struct : null;
  }, [dsaState, primaryTarget]);

  const selectedCanvasNode: DsaNode | null = useMemo(() => {
    if (
      !dsaState ||
      primaryTarget?.kind !== "canvas_node" ||
      !primaryTarget.nodeId
    ) {
      return null;
    }
    return dsaState.nodes?.[primaryTarget.nodeId] ?? null;
  }, [dsaState, primaryTarget]);

  const selectedCanvasEdge: DsaEdge | null = useMemo(() => {
    if (
      !dsaState ||
      primaryTarget?.kind !== "canvas_edge" ||
      !primaryTarget.edgeId
    ) {
      return null;
    }
    return dsaState.edges?.[primaryTarget.edgeId] ?? null;
  }, [dsaState, primaryTarget]);

  const selectedArray: ArrayStructure | null = useMemo(() => {
    if (
      !dsaState ||
      primaryTarget?.kind !== "array_element" ||
      !primaryTarget.structureId
    ) {
      return null;
    }
    const struct = dsaState.structures[primaryTarget.structureId];
    return struct?.kind === "array" ? struct : null;
  }, [dsaState, primaryTarget]);

  const selectedLinkedList: LinkedListStructure | null = useMemo(() => {
    if (
      !dsaState ||
      primaryTarget?.kind !== "linked_list_node" ||
      !primaryTarget.structureId
    ) {
      return null;
    }
    const struct = dsaState.structures[primaryTarget.structureId];
    return struct?.kind === "linked_list" ? struct : null;
  }, [dsaState, primaryTarget]);

  const selectedStack: StackStructure | null = useMemo(() => {
    if (
      !dsaState ||
      primaryTarget?.kind !== "stack_item" ||
      !primaryTarget.structureId
    ) {
      return null;
    }
    const struct = dsaState.structures[primaryTarget.structureId];
    return struct?.kind === "stack" ? struct : null;
  }, [dsaState, primaryTarget]);

  const selectedQueue: QueueStructure | null = useMemo(() => {
    if (
      !dsaState ||
      primaryTarget?.kind !== "queue_item" ||
      !primaryTarget.structureId
    ) {
      return null;
    }
    const struct = dsaState.structures[primaryTarget.structureId];
    return struct?.kind === "queue" ? struct : null;
  }, [dsaState, primaryTarget]);

  const selectedTree: TreeStructure | null = useMemo(() => {
    if (
      !dsaState ||
      primaryTarget?.kind !== "tree_node" ||
      !primaryTarget.structureId
    ) {
      return null;
    }
    const struct = dsaState.structures[primaryTarget.structureId];
    return struct?.kind === "tree" ? struct : null;
  }, [dsaState, primaryTarget]);

  const selectedGraph: GraphStructure | null = useMemo(() => {
    if (
      !dsaState ||
      (primaryTarget?.kind !== "graph_node" &&
        primaryTarget?.kind !== "graph_edge") ||
      !primaryTarget.structureId
    ) {
      return null;
    }
    const struct = dsaState.structures[primaryTarget.structureId];
    return struct?.kind === "graph" ? struct : null;
  }, [dsaState, primaryTarget]);

  const selectedHashMap: HashMapStructure | null = useMemo(() => {
    if (
      !dsaState ||
      primaryTarget?.kind !== "hashmap_entry" ||
      !primaryTarget.structureId
    ) {
      return null;
    }
    const struct = dsaState.structures[primaryTarget.structureId];
    return struct?.kind === "hashmap" ? struct : null;
  }, [dsaState, primaryTarget]);

  const selectedCallStack: CallStackStructure | null = useMemo(() => {
    if (
      !dsaState ||
      primaryTarget?.kind !== "call_frame" ||
      !primaryTarget.structureId
    ) {
      return null;
    }
    const struct = dsaState.structures[primaryTarget.structureId];
    return struct?.kind === "call_stack" ? struct : null;
  }, [dsaState, primaryTarget]);

  const selectedStructure: DsaStructure | null =
    selectedArray ??
    selectedLinkedList ??
    selectedStack ??
    selectedQueue ??
    selectedTree ??
    selectedGraph ??
    selectedDpTable ??
    selectedHashMap ??
    selectedCallStack;

  // Detect multi-selection of 2 array cells in the same array for 1-click Swap / Compare
  const multiSelectedArrayIndices = useMemo(() => {
    if (!selectedArray || !dsaState?.selection?.dsaTargets) return [];
    const indices = dsaState.selection.dsaTargets
      .filter(
        (t) =>
          t.kind === "array_element" &&
          t.structureId === selectedArray.id &&
          typeof t.index === "number",
      )
      .map((t) => t.index as number);
    return Array.from(new Set(indices)).sort((a, b) => a - b);
  }, [selectedArray, dsaState]);

  const selectedPointer: DsaPointer | null = useMemo(() => {
    if (
      !dsaState ||
      primaryTarget?.kind !== "pointer" ||
      !primaryTarget.pointerId
    ) {
      return null;
    }
    return dsaState.pointers[primaryTarget.pointerId] ?? null;
  }, [dsaState, primaryTarget]);

  const selectedVariable: DsaVariable | null = useMemo(() => {
    if (
      !dsaState ||
      primaryTarget?.kind !== "variable" ||
      !primaryTarget.variableName
    ) {
      return null;
    }
    return dsaState.variables[primaryTarget.variableName] ?? null;
  }, [dsaState, primaryTarget]);

  const allArrays = useMemo(
    () =>
      Object.values(dsaState?.structures ?? {}).filter(
        (s): s is ArrayStructure => s.kind === "array",
      ),
    [dsaState],
  );

  const formulaPresets = useMemo(
    () => buildVariableFormulaPresets(dsaState),
    [dsaState],
  );

  const selectionIdentityKey = primaryTarget
    ? `${primaryTarget.kind}:${primaryTarget.structureId ?? ""}:${primaryTarget.nodeId ?? ""}:${primaryTarget.edgeId ?? ""}:${primaryTarget.pointerId ?? ""}:${primaryTarget.variableName ?? ""}`
    : "";

  // Reset popover ONLY when user switches to a different component (never on cell value mutation!)
  useEffect(() => {
    setActivePopover("none");
    setStatusError(null);
  }, [selectionIdentityKey]);

  // Auto-dismiss transient error banner
  useEffect(() => {
    if (!statusError) return;
    const t = setTimeout(() => setStatusError(null), 3500);
    return () => clearTimeout(t);
  }, [statusError]);

  // Sync drafts when selection or its live values change
  useEffect(() => {
    if (selectedArray) {
      setRenameDraft(selectedArray.label || selectedArray.id);
      const drafts: Record<number, string> = {};
      selectedArray.elements.forEach((el) => {
        drafts[el.index] = String(el.value);
      });
      setCellDrafts(drafts);
      setBulkArrayDraft(
        selectedArray.elements.map((el) => String(el.value)).join(", "),
      );
    } else if (selectedLinkedList) {
      setRenameDraft(selectedLinkedList.label || selectedLinkedList.id);
      const node =
        (primaryTarget?.elementId &&
          selectedLinkedList.nodes.find(
            (n) => n.nodeId === primaryTarget.elementId,
          )) ||
        (typeof primaryTarget?.index === "number"
          ? selectedLinkedList.nodes[primaryTarget.index]
          : undefined);
      setValueInputDraft(node ? String(node.value) : "42");
    } else if (selectedStack) {
      setRenameDraft(selectedStack.label || selectedStack.id);
      setValueInputDraft("42");
    } else if (selectedQueue) {
      setRenameDraft(selectedQueue.label || selectedQueue.id);
      setValueInputDraft("42");
    } else if (selectedTree) {
      setRenameDraft(selectedTree.label || selectedTree.id);
      setValueInputDraft("42");
    } else if (selectedGraph) {
      setRenameDraft(selectedGraph.label || selectedGraph.id);
      const ids = Object.keys(selectedGraph.nodes);
      setEdgeFromDraft(ids[0] ?? "");
      setEdgeToDraft(ids[1] ?? ids[0] ?? "");
      setEdgeWeightDraft("");
      const existing = new Set(ids);
      let nextLabel = "N";
      for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
        if (!existing.has(ch)) {
          nextLabel = ch;
          break;
        }
      }
      setValueInputDraft(nextLabel);
    } else if (selectedDpTable) {
      setRenameDraft(selectedDpTable.label || selectedDpTable.id);
      const r = primaryTarget?.row ?? 0;
      const c = primaryTarget?.col ?? 0;
      const cell = selectedDpTable.cells[r]?.[c];
      setValueInputDraft(cell ? String(cell.value ?? "") : "0");
    } else if (selectedHashMap) {
      setRenameDraft(selectedHashMap.label || selectedHashMap.id);
      const entry =
        primaryTarget?.elementId &&
        selectedHashMap.entries.find((e) => e.entryId === primaryTarget.elementId);
      if (entry) {
        setHmKeyDraft(entry.key);
        setHmValDraft(String(entry.value ?? ""));
      }
    } else if (selectedCallStack) {
      setRenameDraft(selectedCallStack.label || selectedCallStack.id);
    } else if (selectedCanvasNode) {
      setValueInputDraft(
        selectedCanvasNode.value === null
          ? ""
          : String(selectedCanvasNode.value),
      );
      setConnectFieldDraft(
        selectedCanvasNode.kind === "tree_node"
          ? "left"
          : selectedCanvasNode.kind === "graph_vertex"
            ? "edge"
            : selectedCanvasNode.kind === "trie_node"
              ? "child:a"
              : "next",
      );
      const otherNode = Object.values(dsaState?.nodes ?? {}).find(
        (n) => n.nodeId !== selectedCanvasNode.nodeId,
      );
      setConnectTargetDraft(otherNode?.nodeId ?? "");
      setConnectWeightDraft("");
    } else if (selectedPointer) {
      setRenameDraft(selectedPointer.name);
    } else if (selectedVariable) {
      setRenameDraft(selectedVariable.name);
      const doc = ownerDocument ?? containerRef.current?.ownerDocument;
      if (doc?.activeElement?.id !== "ctx-var-val-input") {
        setVariableInputDraft(
          selectedVariable.expression ?? String(selectedVariable.value ?? ""),
        );
      }
    }
  }, [
    primaryTarget?.kind,
    primaryTarget?.structureId,
    primaryTarget?.elementId,
    primaryTarget?.nodeId,
    primaryTarget?.edgeId,
    primaryTarget?.row,
    primaryTarget?.col,
    primaryTarget?.pointerId,
    primaryTarget?.variableName,
    selectedArray,
    selectedLinkedList,
    selectedStack,
    selectedQueue,
    selectedTree,
    selectedGraph,
    selectedDpTable,
    selectedHashMap,
    selectedCallStack,
    selectedCanvasNode,
    selectedPointer,
    selectedVariable,
  ]);

  // Keyboard ArrowLeft / ArrowRight steps the selected DSA pointer directly
  useEffect(() => {
    const doc = ownerDocument ?? containerRef.current?.ownerDocument;
    if (!selectedPointer || !dsaState || !doc) return;
    if (selectedPointer.targetKind === "null") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.isContentEditable || target?.closest?.("button, [role=dialog], [data-testid^=learning-session-card]")) return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      e.preventDefault();
      e.stopPropagation();
      const dir = e.key === "ArrowRight" ? "next" : "prev";
      if (selectedPointer.targetKind === "node") {
        onExecuteAction("step_pointer", {
          pointerId: selectedPointer.id,
          direction: dir,
          allowNull: true,
        });
      } else {
        const cur = selectedPointer.targetIndex ?? 0;
        const nextIdx = dir === "next" ? cur + 1 : cur - 1;
        const targetStruct =
          dsaState.structures[selectedPointer.targetStructureId];
        const len =
          targetStruct?.kind === "array"
            ? targetStruct.elements.length
            : targetStruct?.kind === "linked_list"
              ? targetStruct.nodes.length
              : targetStruct?.kind === "stack" ||
                  targetStruct?.kind === "queue"
                ? targetStruct.items.length
                : 1;
        if (nextIdx >= 0 && nextIdx < len) {
          onExecuteAction("move_pointer", {
            pointerId: selectedPointer.id,
            index: nextIdx,
          });
        }
      }
    };
    doc.addEventListener("keydown", onKeyDown, true);
    return () => doc.removeEventListener("keydown", onKeyDown, true);
  }, [selectedPointer, dsaState, ownerDocument, onExecuteAction]);

  // Dismiss open popover on Escape or click outside using ownerDocument
  useEffect(() => {
    const doc = ownerDocument ?? containerRef.current?.ownerDocument;
    if (activePopover === "none" || !doc) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setActivePopover("none");
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActivePopover("none");
      }
    };
    doc.addEventListener("pointerdown", onPointerDown);
    doc.addEventListener("keydown", onKeyDown);
    return () => {
      doc.removeEventListener("pointerdown", onPointerDown);
      doc.removeEventListener("keydown", onKeyDown);
    };
  }, [activePopover, ownerDocument]);

  if (
    !dsaState ||
    (!selectedStructure &&
      !selectedCanvasNode &&
      !selectedCanvasEdge &&
      !selectedPointer &&
      !selectedVariable)
  ) {
    return null;
  }

  const runAction = (toolName: string, args: Record<string, unknown>) => {
    const res = onExecuteAction(toolName, args);
    if (!res.ok) {
      setStatusError(res.error || "Action failed");
    } else {
      setStatusError(null);
    }
    return res.ok;
  };

  const runAndClose = (toolName: string, args: Record<string, unknown>) => {
    if (runAction(toolName, args)) {
      setActivePopover("none");
    }
  };

  const selectedIndex =
    primaryTarget?.kind === "array_element" &&
    typeof primaryTarget.index === "number"
      ? Math.min(
          Math.max(0, primaryTarget.index),
          Math.max(0, (selectedArray?.elements.length ?? 1) - 1),
        )
      : 0;

  const commitVariableInput = () => {
    if (!selectedVariable) return;
    const trimmed = variableInputDraft.trim();
    if (isLikelyFormulaExpression(trimmed)) {
      runAction("set_variable", {
        name: selectedVariable.name,
        expression: stripLeadingEquals(trimmed),
      });
    } else {
      runAction("set_variable", {
        name: selectedVariable.name,
        value: parsePrimitiveInput(trimmed),
        ...(selectedVariable.expression ? { expression: null } : {}),
      });
    }
  };

  const commitRename = () => {
    const ok = selectedArray
      ? runAction("rename_array", {
          arrayId: selectedArray.id,
          label: renameDraft,
        })
      : selectedStructure
        ? runAction("rename_structure", {
            structureId: selectedStructure.id,
            label: renameDraft,
          })
        : selectedPointer
          ? runAction("update_pointer", {
              pointerId: selectedPointer.id,
              name: renameDraft,
            })
          : selectedVariable
            ? runAction("rename_variable", {
                oldName: selectedVariable.name,
                newName: renameDraft,
              })
            : false;
    if (ok) setActivePopover("none");
  };

  const variableIsFormula = isLikelyFormulaExpression(variableInputDraft);
  const canvasNodeHasSim =
    selectedCanvasNode &&
    (selectedCanvasNode.kind === "list_node" ||
      selectedCanvasNode.kind === "doubly_list_node" ||
      selectedCanvasNode.kind === "tree_node" ||
      selectedCanvasNode.kind === "graph_vertex");

  const hasMoreMenu = !selectedCanvasEdge;

  // Highlightable target descriptor for 1-click semantic marking
  const highlightTarget = (() => {
    if (selectedArray) {
      const el = selectedArray.elements[selectedIndex];
      return el
        ? {
            elementId: el.elementId,
            apply: (style: DsaHighlightStyle) =>
              runAndClose("highlight_elements", {
                arrayId: selectedArray.id,
                indices: [selectedIndex],
                style,
              }),
          }
        : null;
    }
    if (selectedCanvasNode) {
      return {
        elementId: selectedCanvasNode.nodeId,
        apply: (style: DsaHighlightStyle) =>
          runAndClose("highlight_elements", {
            structureId: "__canvas__",
            nodeIds: [selectedCanvasNode.nodeId],
            style,
          }),
      };
    }
    if (selectedLinkedList && primaryTarget?.elementId) {
      return {
        elementId: primaryTarget.elementId,
        apply: (style: DsaHighlightStyle) =>
          runAndClose("highlight_elements", {
            structureId: selectedLinkedList.id,
            nodeIds: [primaryTarget.elementId],
            style,
          }),
      };
    }
    if (selectedTree && primaryTarget?.elementId) {
      return {
        elementId: primaryTarget.elementId,
        apply: (style: DsaHighlightStyle) =>
          runAndClose("highlight_elements", {
            structureId: selectedTree.id,
            nodeIds: [primaryTarget.elementId],
            style,
          }),
      };
    }
    if (selectedGraph && primaryTarget?.kind === "graph_node" && primaryTarget.elementId) {
      return {
        elementId: primaryTarget.elementId,
        apply: (style: DsaHighlightStyle) =>
          runAndClose("highlight_elements", {
            structureId: selectedGraph.id,
            nodeIds: [primaryTarget.elementId],
            style,
          }),
      };
    }
    return null;
  })();

  const activeHighlightStyle = highlightTarget
    ? dsaState.highlights[highlightTarget.elementId]?.style
    : undefined;
  const activeHighlightColor = HIGHLIGHT_SWATCHES.find(
    (s) => s.style === activeHighlightStyle,
  )?.color;

  const commitBulkArrayValues = () => {
    if (!selectedArray) return;
    const stripped = bulkArrayDraft.trim().replace(/^\[|\]$/g, "");
    const parts = stripped
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (parts.length === 0) return;
    const values = parts.map((p) => parsePrimitiveInput(p));
    runAction("set_array_values", {
      arrayId: selectedArray.id,
      values,
    });
  };

  return (
    <div
      ref={containerRef}
      style={{
        position: "absolute",
        top: `${topOffset}px`,
        left: rightPanelOpen ? "max(220px, calc(50% - 170px))" : "50%",
        transform: "translateX(-50%)",
        zIndex: 28,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "6px",
        pointerEvents: "auto",
        maxWidth: "calc(100vw - 32px)",
        transition: "left 0.16s ease",
      }}
    >
      {/* Slim Primary Action Pill */}
      <div
        role="toolbar"
        aria-label="Selected component actions"
        data-testid="dsa-contextual-toolbar"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "2px",
          padding: "3px 5px",
          borderRadius: "10px",
          border: "1px solid var(--studio-border, #e4e4e7)",
          background: "var(--studio-surface, rgba(255, 255, 255, 0.96))",
          backdropFilter: "blur(10px)",
          boxShadow:
            "var(--studio-shadow-md, 0 1px 2px rgba(9, 9, 11, 0.04), 0 8px 24px rgba(9, 9, 11, 0.08))",
          maxWidth: "100%",
        }}
      >
        {/* ARRAY */}
        {selectedArray && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              {selectedArray.label || selectedArray.id}[{selectedIndex}]
            </span>
            <Divider />
            <button
              type="button"
              data-testid="ctx-edit-values-btn"
              aria-expanded={activePopover === "values"}
              onClick={() =>
                setActivePopover((p) => (p === "values" ? "none" : "values"))
              }
              style={toolbarBtnStyle(activePopover === "values")}
            >
              Edit
            </button>
            <button
              type="button"
              data-testid="ctx-insert-element-btn"
              onClick={() =>
                runAction("insert_element", {
                  arrayId: selectedArray.id,
                  index: selectedIndex + 1,
                  value: 0,
                })
              }
              style={toolbarBtnStyle()}
            >
              + Cell
            </button>
            <button
              type="button"
              data-testid="ctx-add-pointer-btn"
              onClick={() =>
                runAction("create_pointer", {
                  name: nextAvailablePointerName(dsaState),
                  arrayId: selectedArray.id,
                  index: selectedIndex,
                  bindingMode: "element",
                })
              }
              style={toolbarBtnStyle()}
            >
              + Ptr
            </button>
            {multiSelectedArrayIndices.length === 2 && (
              <>
                <Divider />
                <button
                  type="button"
                  data-testid="ctx-swap-cells-btn"
                  onClick={() =>
                    runAction("swap_elements", {
                      arrayId: selectedArray.id,
                      indexA: multiSelectedArrayIndices[0],
                      indexB: multiSelectedArrayIndices[1],
                    })
                  }
                  style={toolbarBtnStyle(true)}
                >
                  Swap [{multiSelectedArrayIndices[0]}] ↔ [
                  {multiSelectedArrayIndices[1]}]
                </button>
                <button
                  type="button"
                  data-testid="ctx-compare-cells-btn"
                  onClick={() =>
                    runAction("compare_elements", {
                      left: {
                        kind: "array_element",
                        arrayId: selectedArray.id,
                        index: multiSelectedArrayIndices[0],
                      },
                      right: {
                        kind: "array_element",
                        arrayId: selectedArray.id,
                        index: multiSelectedArrayIndices[1],
                      },
                      highlightOperands: true,
                    })
                  }
                  style={toolbarBtnStyle()}
                >
                  Compare
                </button>
              </>
            )}
          </>
        )}

        {/* LINKED LIST */}
        {selectedLinkedList && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              {selectedLinkedList.label || selectedLinkedList.id}
            </span>
            <Divider />
            <input
              type="text"
              data-testid="ctx-ll-value-input"
              aria-label="Node value"
              value={valueInputDraft}
              onChange={(e) => setValueInputDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  runAction("linked_list_insert", {
                    listId: selectedLinkedList.id,
                    position: "tail",
                    value: parsePrimitiveInput(valueInputDraft),
                  });
                }
              }}
              style={compactInputStyle}
            />
            <button
              type="button"
              data-testid="ctx-ll-insert-head-btn"
              onClick={() =>
                runAction("linked_list_insert", {
                  listId: selectedLinkedList.id,
                  position: "head",
                  value: parsePrimitiveInput(valueInputDraft),
                })
              }
              style={toolbarBtnStyle()}
            >
              + Head
            </button>
            <button
              type="button"
              data-testid="ctx-ll-insert-tail-btn"
              onClick={() =>
                runAction("linked_list_insert", {
                  listId: selectedLinkedList.id,
                  position: "tail",
                  value: parsePrimitiveInput(valueInputDraft),
                })
              }
              style={toolbarBtnStyle(true)}
            >
              + Tail
            </button>
          </>
        )}

        {/* STACK */}
        {selectedStack && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              {selectedStack.label || selectedStack.id}
            </span>
            <Divider />
            <input
              type="text"
              data-testid="ctx-stack-value-input"
              aria-label="Stack value"
              value={valueInputDraft}
              onChange={(e) => setValueInputDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  runAction("stack_push", {
                    stackId: selectedStack.id,
                    value: parsePrimitiveInput(valueInputDraft),
                  });
                }
              }}
              style={compactInputStyle}
            />
            <button
              type="button"
              data-testid="ctx-stack-push-btn"
              onClick={() =>
                runAction("stack_push", {
                  stackId: selectedStack.id,
                  value: parsePrimitiveInput(valueInputDraft),
                })
              }
              style={toolbarBtnStyle(true)}
            >
              Push
            </button>
            <button
              type="button"
              data-testid="ctx-stack-pop-btn"
              aria-disabled={selectedStack.items.length === 0}
              onClick={() => {
                if (selectedStack.items.length === 0) return;
                runAction("stack_pop", { stackId: selectedStack.id });
              }}
              style={toolbarBtnStyle(
                false,
                false,
                selectedStack.items.length === 0,
              )}
            >
              Pop
            </button>
          </>
        )}

        {/* QUEUE */}
        {selectedQueue && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              {selectedQueue.label || selectedQueue.id}
            </span>
            <Divider />
            <input
              type="text"
              data-testid="ctx-queue-value-input"
              aria-label="Queue value"
              value={valueInputDraft}
              onChange={(e) => setValueInputDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  runAction("queue_enqueue", {
                    queueId: selectedQueue.id,
                    value: parsePrimitiveInput(valueInputDraft),
                  });
                }
              }}
              style={compactInputStyle}
            />
            <button
              type="button"
              data-testid="ctx-queue-enqueue-btn"
              onClick={() =>
                runAction("queue_enqueue", {
                  queueId: selectedQueue.id,
                  value: parsePrimitiveInput(valueInputDraft),
                })
              }
              style={toolbarBtnStyle(true)}
            >
              Enqueue
            </button>
            <button
              type="button"
              data-testid="ctx-queue-dequeue-btn"
              aria-disabled={selectedQueue.items.length === 0}
              onClick={() => {
                if (selectedQueue.items.length === 0) return;
                runAction("queue_dequeue", { queueId: selectedQueue.id });
              }}
              style={toolbarBtnStyle(
                false,
                false,
                selectedQueue.items.length === 0,
              )}
            >
              Dequeue
            </button>
          </>
        )}

        {/* TREE / BST */}
        {selectedTree && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              {selectedTree.label || selectedTree.id}
            </span>
            <Divider />
            <input
              type="text"
              data-testid="ctx-tree-value-input"
              aria-label="Tree value"
              value={valueInputDraft}
              onChange={(e) => setValueInputDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  runAction("tree_insert_node", {
                    treeId: selectedTree.id,
                    value: parsePrimitiveInput(valueInputDraft),
                  });
                }
              }}
              style={compactInputStyle}
            />
            <button
              type="button"
              data-testid="ctx-tree-insert-btn"
              onClick={() =>
                runAction("tree_insert_node", {
                  treeId: selectedTree.id,
                  value: parsePrimitiveInput(valueInputDraft),
                })
              }
              style={toolbarBtnStyle(true)}
            >
              Insert
            </button>
            <button
              type="button"
              data-testid="ctx-tree-search-btn"
              onClick={() =>
                runAction("tree_search", {
                  treeId: selectedTree.id,
                  value: parsePrimitiveInput(valueInputDraft),
                  highlightPath: true,
                })
              }
              style={toolbarBtnStyle()}
            >
              Search
            </button>
          </>
        )}

        {/* GRAPH */}
        {selectedGraph && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              {selectedGraph.label || selectedGraph.id}
            </span>
            <Divider />
            <input
              type="text"
              data-testid="ctx-graph-node-input"
              aria-label="Node label"
              value={valueInputDraft}
              onChange={(e) => setValueInputDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  runAction("graph_add_node", {
                    graphId: selectedGraph.id,
                    label: valueInputDraft.trim() || "N",
                  });
                }
              }}
              style={{ ...compactInputStyle, width: "44px" }}
            />
            <button
              type="button"
              data-testid="ctx-graph-add-node-btn"
              onClick={() =>
                runAction("graph_add_node", {
                  graphId: selectedGraph.id,
                  label: valueInputDraft.trim() || "N",
                })
              }
              style={toolbarBtnStyle()}
            >
              + Node
            </button>
            <button
              type="button"
              data-testid="ctx-graph-add-edge-btn"
              aria-expanded={activePopover === "add_edge"}
              onClick={() =>
                setActivePopover((p) => (p === "add_edge" ? "none" : "add_edge"))
              }
              style={toolbarBtnStyle(activePopover === "add_edge")}
            >
              + Edge
            </button>
          </>
        )}

        {/* DP TABLE */}
        {selectedDpTable && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              {selectedDpTable.label || selectedDpTable.id}[
              {primaryTarget?.row ?? 0}][{primaryTarget?.col ?? 0}]
            </span>
            <Divider />
            <input
              type="text"
              data-testid="ctx-dp-value-input"
              aria-label="DP cell value"
              value={valueInputDraft}
              onChange={(e) => setValueInputDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  runAction("dp_set_cell", {
                    dpId: selectedDpTable.id,
                    row: primaryTarget?.row ?? 0,
                    col: primaryTarget?.col ?? 0,
                    value: parsePrimitiveInput(valueInputDraft),
                  });
                }
              }}
              style={compactInputStyle}
            />
            <button
              type="button"
              data-testid="ctx-dp-apply-btn"
              onClick={() =>
                runAction("dp_set_cell", {
                  dpId: selectedDpTable.id,
                  row: primaryTarget?.row ?? 0,
                  col: primaryTarget?.col ?? 0,
                  value: parsePrimitiveInput(valueInputDraft),
                })
              }
              style={toolbarBtnStyle(true)}
            >
              Set
            </button>
          </>
        )}

        {/* HASHMAP / HASHSET */}
        {selectedHashMap && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              {selectedHashMap.label || selectedHashMap.id}
            </span>
            <Divider />
            <input
              type="text"
              data-testid="ctx-hm-key-input"
              aria-label="Key"
              placeholder="key"
              value={hmKeyDraft}
              onChange={(e) => setHmKeyDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  runAction("hashmap_put", {
                    mapId: selectedHashMap.id,
                    key: hmKeyDraft,
                    ...(selectedHashMap.variant === "map"
                      ? { value: parsePrimitiveInput(hmValDraft) }
                      : {}),
                  });
                }
              }}
              style={{ ...compactInputStyle, width: "52px" }}
            />
            {selectedHashMap.variant === "map" && (
              <input
                type="text"
                data-testid="ctx-hm-val-input"
                aria-label="Value"
                placeholder="val"
                value={hmValDraft}
                onChange={(e) => setHmValDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    runAction("hashmap_put", {
                      mapId: selectedHashMap.id,
                      key: hmKeyDraft,
                      value: parsePrimitiveInput(hmValDraft),
                    });
                  }
                }}
                style={{ ...compactInputStyle, width: "48px" }}
              />
            )}
            <button
              type="button"
              data-testid="ctx-hm-put-btn"
              onClick={() =>
                runAction("hashmap_put", {
                  mapId: selectedHashMap.id,
                  key: hmKeyDraft,
                  ...(selectedHashMap.variant === "map"
                    ? { value: parsePrimitiveInput(hmValDraft) }
                    : {}),
                })
              }
              style={toolbarBtnStyle(true)}
            >
              {selectedHashMap.variant === "set" ? "+ Add" : "Put"}
            </button>
            <button
              type="button"
              data-testid="ctx-hm-lookup-btn"
              onClick={() =>
                runAction("hashmap_lookup", {
                  mapId: selectedHashMap.id,
                  key: hmKeyDraft,
                })
              }
              style={toolbarBtnStyle()}
            >
              Lookup
            </button>
          </>
        )}

        {/* CALL STACK */}
        {selectedCallStack && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              {selectedCallStack.label || selectedCallStack.id}
            </span>
            <Divider />
            <input
              type="text"
              data-testid="ctx-cs-frame-input"
              aria-label="Call frame signature"
              placeholder="dfs(node)"
              value={csFrameDraft}
              onChange={(e) => setCsFrameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const m = csFrameDraft.trim().match(/^([^(]+)\((.*)\)$/);
                  runAction("call_stack_push", {
                    stackId: selectedCallStack.id,
                    fnName: m ? m[1].trim() : csFrameDraft.trim() || "fn",
                    argsSummary: m ? m[2].trim() : "",
                  });
                }
              }}
              style={{ ...compactInputStyle, width: "92px" }}
            />
            <button
              type="button"
              data-testid="ctx-cs-push-btn"
              onClick={() => {
                const m = csFrameDraft.trim().match(/^([^(]+)\((.*)\)$/);
                runAction("call_stack_push", {
                  stackId: selectedCallStack.id,
                  fnName: m ? m[1].trim() : csFrameDraft.trim() || "fn",
                  argsSummary: m ? m[2].trim() : "",
                });
              }}
              style={toolbarBtnStyle(true)}
            >
              Push
            </button>
            <button
              type="button"
              data-testid="ctx-cs-pop-btn"
              aria-disabled={selectedCallStack.frames.length === 0}
              onClick={() => {
                if (selectedCallStack.frames.length === 0) return;
                runAction("call_stack_pop", { stackId: selectedCallStack.id });
              }}
              style={toolbarBtnStyle(
                false,
                false,
                selectedCallStack.frames.length === 0,
              )}
            >
              Return
            </button>
          </>
        )}

        {/* FREE-FORM CANVAS NODE */}
        {selectedCanvasNode && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              {selectedCanvasNode.label || selectedCanvasNode.nodeId}
            </span>
            <Divider />
            <input
              type="text"
              data-testid="ctx-cnode-value-input"
              aria-label="Node value"
              value={valueInputDraft}
              onChange={(e) => setValueInputDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  runAction("update_node", {
                    nodeId: selectedCanvasNode.nodeId,
                    value: parsePrimitiveInput(valueInputDraft),
                    ...(selectedCanvasNode.kind === "graph_vertex" ||
                    selectedCanvasNode.kind === "trie_node"
                      ? { label: valueInputDraft.trim() }
                      : {}),
                  });
                }
              }}
              style={compactInputStyle}
            />
            <button
              type="button"
              data-testid="ctx-cnode-connect-btn"
              aria-expanded={activePopover === "connect"}
              onClick={() =>
                setActivePopover((p) => (p === "connect" ? "none" : "connect"))
              }
              style={toolbarBtnStyle(activePopover === "connect")}
            >
              Connect
            </button>
            <button
              type="button"
              data-testid="ctx-cnode-pointer-btn"
              onClick={() =>
                runAction("create_pointer", {
                  name: nextAvailablePointerName(dsaState),
                  nodeId: selectedCanvasNode.nodeId,
                  overwrite: true,
                })
              }
              style={toolbarBtnStyle()}
            >
              + Ptr
            </button>
            {canvasNodeHasSim && (
              <button
                type="button"
                data-testid="ctx-cnode-sim-btn"
                aria-expanded={activePopover === "sim"}
                onClick={() =>
                  setActivePopover((p) => (p === "sim" ? "none" : "sim"))
                }
                style={toolbarBtnStyle(activePopover === "sim")}
              >
                Run ▾
              </button>
            )}
          </>
        )}

        {/* FREE-FORM CANVAS EDGE */}
        {selectedCanvasEdge && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              Edge
            </span>
            <Divider />
            <button
              type="button"
              data-testid="ctx-cedge-delete-btn"
              onClick={() =>
                runAction("disconnect_nodes", {
                  edgeId: selectedCanvasEdge.edgeId,
                })
              }
              style={toolbarBtnStyle(false, true)}
            >
              Delete
            </button>
          </>
        )}

        {/* POINTER */}
        {selectedPointer && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#18181b",
                whiteSpace: "nowrap",
              }}
            >
              <span
                style={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  background: selectedPointer.color || "#2563eb",
                  flexShrink: 0,
                }}
              />
              Pointer {selectedPointer.name}
            </span>
            <Divider />
            <button
              type="button"
              data-testid="ctx-pointer-prev-btn"
              aria-label="Move pointer left"
              aria-disabled={
                selectedPointer.targetKind === "null" ||
                (selectedPointer.targetKind !== "node" &&
                  (selectedPointer.targetIndex ?? 0) <= 0)
              }
              onClick={() => {
                if (selectedPointer.targetKind === "null") return;
                if (selectedPointer.targetKind === "node") {
                  runAction("step_pointer", {
                    pointerId: selectedPointer.id,
                    direction: "prev",
                    allowNull: true,
                  });
                  return;
                }
                const cur = selectedPointer.targetIndex ?? 0;
                if (cur <= 0) return;
                runAction("move_pointer", {
                  pointerId: selectedPointer.id,
                  index: cur - 1,
                });
              }}
              style={toolbarBtnStyle(
                false,
                false,
                selectedPointer.targetKind === "null" ||
                  (selectedPointer.targetKind !== "node" &&
                    (selectedPointer.targetIndex ?? 0) <= 0),
              )}
            >
              ◀
            </button>
            <span
              data-testid="ctx-pointer-index"
              style={{
                fontSize: "12px",
                fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                color: selectedPointer.targetKind === "null" ? "#7c3aed" : "#52525b",
                padding: "0 4px",
              }}
            >
              {selectedPointer.targetKind === "null"
                ? "null"
                : `[${selectedPointer.targetIndex ?? "-"}]`}
            </span>
            <button
              type="button"
              data-testid="ctx-pointer-next-btn"
              aria-label="Move pointer right"
              aria-disabled={selectedPointer.targetKind === "null"}
              onClick={() => {
                if (selectedPointer.targetKind === "null") return;
                if (selectedPointer.targetKind === "node") {
                  runAction("step_pointer", {
                    pointerId: selectedPointer.id,
                    direction: "next",
                    allowNull: true,
                  });
                  return;
                }
                const targetStruct =
                  dsaState.structures[selectedPointer.targetStructureId];
                const len =
                  targetStruct?.kind === "array"
                    ? targetStruct.elements.length
                    : targetStruct?.kind === "linked_list"
                      ? targetStruct.nodes.length
                      : targetStruct?.kind === "stack" ||
                          targetStruct?.kind === "queue"
                        ? targetStruct.items.length
                        : 1;
                const maxIdx = Math.max(0, len - 1);
                const cur = selectedPointer.targetIndex ?? 0;
                if (cur >= maxIdx) return;
                runAction("move_pointer", {
                  pointerId: selectedPointer.id,
                  index: cur + 1,
                });
              }}
              style={toolbarBtnStyle(
                false,
                false,
                selectedPointer.targetKind === "null",
              )}
            >
              ▶
            </button>
          </>
        )}

        {/* VARIABLE (Single smart literal / formula input) */}
        {selectedVariable && (
          <>
            <span
              data-testid="ctx-selected-label"
              style={{
                padding: "0 8px",
                fontSize: "12px",
                fontWeight: 600,
                fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                color: "#2563eb",
                whiteSpace: "nowrap",
              }}
            >
              {selectedVariable.name}
            </span>
            <Divider />
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                height: "26px",
                padding: "0 6px",
                borderRadius: "6px",
                border: selectedVariable.evaluationError
                  ? "1px solid var(--studio-danger, #dc2626)"
                  : variableIsFormula
                    ? "1px solid var(--studio-accent-border, #bfdbfe)"
                    : "1px solid var(--studio-border-strong, #e4e4e7)",
                background: variableIsFormula
                  ? "var(--studio-accent-soft, #eff6ff)"
                  : "var(--studio-surface-subtle, #fafafa)",
              }}
            >
              {variableIsFormula && (
                <span
                  data-testid="ctx-variable-fx-badge"
                  style={{
                    fontSize: "11px",
                    fontWeight: 600,
                    fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                    color: "var(--studio-accent-text, #2563eb)",
                  }}
                >
                  fx
                </span>
              )}
              <input
                id="ctx-var-val-input"
                data-testid="ctx-variable-value-input"
                aria-label="Variable value or formula"
                placeholder="value or j - i"
                type="text"
                value={variableInputDraft}
                onChange={(e) => setVariableInputDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitVariableInput();
                }}
                style={{
                  width: variableIsFormula ? "112px" : "82px",
                  height: "22px",
                  border: "none",
                  background: "transparent",
                  fontSize: "12px",
                  fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                  color: "var(--studio-text, #18181b)",
                  outline: "none",
                }}
              />
            </div>
            <button
              type="button"
              data-testid="ctx-variable-fn-btn"
              aria-label="Insert formula function"
              aria-expanded={activePopover === "fn"}
              title="Pick a live formula function"
              onClick={() =>
                setActivePopover((p) => (p === "fn" ? "none" : "fn"))
              }
              style={{
                ...toolbarBtnStyle(activePopover === "fn"),
                fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                fontWeight: 600,
                padding: "0 7px",
              }}
            >
              fx ▾
            </button>
            <button
              type="button"
              data-testid="ctx-variable-apply-btn"
              onClick={commitVariableInput}
              style={toolbarBtnStyle(true)}
            >
              Apply
            </button>
          </>
        )}

        {/* 1-CLICK HIGHLIGHT PICKER (for Array cells, List/Tree/Graph/Canvas nodes) */}
        {highlightTarget && (
          <>
            <Divider />
            <button
              type="button"
              data-testid="ctx-highlight-btn"
              aria-label="Highlight element"
              aria-expanded={activePopover === "highlight"}
              title="Highlight / mark element"
              onClick={() =>
                setActivePopover((p) =>
                  p === "highlight" ? "none" : "highlight",
                )
              }
              style={{
                ...toolbarBtnStyle(activePopover === "highlight"),
                width: "28px",
                padding: 0,
              }}
            >
              <span
                style={{
                  width: "12px",
                  height: "12px",
                  borderRadius: "50%",
                  background: activeHighlightColor || "transparent",
                  border: activeHighlightColor
                    ? "1.5px solid #ffffff"
                    : "1.5px dashed #71717a",
                  boxShadow: activeHighlightColor
                    ? "0 0 0 1px rgba(0,0,0,0.12)"
                    : "none",
                }}
              />
            </button>
          </>
        )}

        {/* OVERFLOW MENU TRIGGER (⋯) */}
        {hasMoreMenu && (
          <>
            <Divider />
            <button
              type="button"
              data-testid="ctx-more-btn"
              aria-label="More actions"
              aria-expanded={activePopover === "more"}
              title="More actions"
              onClick={() =>
                setActivePopover((p) => (p === "more" ? "none" : "more"))
              }
              style={{
                ...toolbarBtnStyle(activePopover === "more"),
                width: "28px",
                padding: 0,
                fontSize: "14px",
                letterSpacing: "1px",
              }}
            >
              ⋯
            </button>
          </>
        )}

        {/* UNDO / REDO */}
        {!hideHistoryButtons && (canUndo || canRedo) && (
          <>
            <Divider />
            <button
              type="button"
              data-testid="ctx-undo-btn"
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
              aria-disabled={!canUndo}
              onClick={() => {
                if (canUndo) onUndo();
              }}
              style={{
                ...toolbarBtnStyle(false, false, !canUndo),
                width: "26px",
                padding: 0,
              }}
            >
              ↶
            </button>
            <button
              type="button"
              data-testid="ctx-redo-btn"
              aria-label="Redo"
              title="Redo (Ctrl+Shift+Z)"
              aria-disabled={!canRedo}
              onClick={() => {
                if (canRedo) onRedo();
              }}
              style={{
                ...toolbarBtnStyle(false, false, !canRedo),
                width: "26px",
                padding: 0,
              }}
            >
              ↷
            </button>
          </>
        )}
      </div>

      {/* POPOVER: 1-Click Semantic Highlight Swatches */}
      {activePopover === "highlight" && highlightTarget && (
        <div
          data-testid="ctx-highlight-popover"
          role="dialog"
          aria-label="Highlight element"
          style={{
            ...popoverCardStyle,
            padding: "6px 8px",
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          {HIGHLIGHT_SWATCHES.map((swatch) => {
            const isSelected = activeHighlightStyle === swatch.style;
            return (
              <button
                key={swatch.style}
                type="button"
                data-testid={`ctx-highlight-${swatch.style}`}
                title={swatch.label}
                aria-label={`Highlight as ${swatch.label}`}
                onClick={() => highlightTarget.apply(swatch.style)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  height: "26px",
                  padding: "0 7px",
                  borderRadius: "6px",
                  border: isSelected
                    ? `1.5px solid ${swatch.color}`
                    : "1px solid #f4f4f5",
                  background: isSelected ? "#f4f4f5" : "#fafafa",
                  color: "#27272a",
                  fontSize: "11px",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                <span
                  style={{
                    width: "9px",
                    height: "9px",
                    borderRadius: "50%",
                    background: swatch.color,
                  }}
                />
                <span>{swatch.label.split(" ")[0]}</span>
              </button>
            );
          })}
          {activeHighlightStyle && (
            <button
              type="button"
              data-testid="ctx-highlight-clear"
              title="Clear highlight"
              onClick={() =>
                runAndClose("clear_highlights", {
                  elementIds: [highlightTarget.elementId],
                })
              }
              style={{
                height: "26px",
                padding: "0 7px",
                borderRadius: "6px",
                border: "none",
                background: "transparent",
                color: "#71717a",
                fontSize: "11px",
                cursor: "pointer",
              }}
            >
              Clear
            </button>
          )}
        </div>
      )}

      {/* POPOVER: Simulation Menu (Free-Form Canvas Node) */}
      {activePopover === "sim" && selectedCanvasNode && (
        <div
          data-testid="ctx-cnode-sim-popover"
          role="menu"
          aria-label="Simulate operations"
          style={menuCardStyle}
        >
          {(selectedCanvasNode.kind === "list_node" ||
            selectedCanvasNode.kind === "doubly_list_node") && (
            <>
              <MenuItem
                label="Insert at head"
                testId="ctx-cnode-sim-insert-head"
                onClick={() =>
                  runAndClose("simulate_node_structure", {
                    startNodeId: selectedCanvasNode.nodeId,
                    operation: "insert_head",
                    value: parsePrimitiveInput(valueInputDraft),
                  })
                }
              />
              <MenuItem
                label="Insert at tail"
                testId="ctx-cnode-sim-insert-tail"
                onClick={() =>
                  runAndClose("simulate_node_structure", {
                    startNodeId: selectedCanvasNode.nodeId,
                    operation: "insert_tail",
                    value: parsePrimitiveInput(valueInputDraft),
                  })
                }
              />
              <MenuItem
                label="Reverse list"
                testId="ctx-cnode-sim-reverse"
                onClick={() =>
                  runAndClose("simulate_node_structure", {
                    startNodeId: selectedCanvasNode.nodeId,
                    operation: "reverse",
                  })
                }
              />
              <MenuItem
                label="Traverse list"
                testId="ctx-cnode-sim-traverse"
                onClick={() =>
                  runAndClose("simulate_node_structure", {
                    startNodeId: selectedCanvasNode.nodeId,
                    operation: "traverse",
                  })
                }
              />
            </>
          )}
          {selectedCanvasNode.kind === "tree_node" && (
            <>
              <MenuItem
                label="BST insert"
                testId="ctx-cnode-bst-insert"
                onClick={() =>
                  runAndClose("simulate_node_structure", {
                    startNodeId: selectedCanvasNode.nodeId,
                    operation: "bst_insert",
                    value: parsePrimitiveInput(valueInputDraft),
                  })
                }
              />
              <MenuItem
                label="BST search"
                testId="ctx-cnode-bst-search"
                onClick={() =>
                  runAndClose("simulate_node_structure", {
                    startNodeId: selectedCanvasNode.nodeId,
                    operation: "bst_search",
                    value: parsePrimitiveInput(valueInputDraft),
                  })
                }
              />
            </>
          )}
          {selectedCanvasNode.kind === "graph_vertex" && (
            <>
              <MenuItem
                label="Run BFS"
                testId="ctx-cnode-bfs"
                onClick={() =>
                  runAndClose("simulate_node_structure", {
                    startNodeId: selectedCanvasNode.nodeId,
                    operation: "bfs",
                  })
                }
              />
              <MenuItem
                label="Run DFS"
                testId="ctx-cnode-dfs"
                onClick={() =>
                  runAndClose("simulate_node_structure", {
                    startNodeId: selectedCanvasNode.nodeId,
                    operation: "dfs",
                  })
                }
              />
            </>
          )}
        </div>
      )}

      {/* POPOVER: Overflow More Menu (⋯) */}
      {activePopover === "more" && hasMoreMenu && (
        <div
          data-testid="ctx-more-menu"
          role="menu"
          aria-label="More actions"
          style={menuCardStyle}
        >
          {selectedArray && (
            <>
              <RangeControls key={selectedArray.id+selectedIndex} array={selectedArray} index={selectedIndex} apply={runAndClose}/>
              {Object.values(dsaState?.windows??{}).filter(w=>w.structureId===selectedArray.id).map(w=>
                <MenuItem key={w.id} label={"Remove "+w.label+" band"} onClick={()=>runAndClose("remove_window",{windowId:w.id})}/>)}
              <MenuItem
                label="Rename"
                testId="ctx-rename-btn"
                onClick={() => setActivePopover("rename")}
              />
              <MenuItem
                label="Remove cell"
                testId="ctx-remove-element-btn"
                disabled={selectedArray.elements.length <= 1}
                onClick={() =>
                  runAndClose("remove_element", {
                    arrayId: selectedArray.id,
                    index: selectedIndex,
                  })
                }
              />
              <MenuItem
                label="Duplicate"
                testId="ctx-duplicate-btn"
                onClick={() =>
                  runAndClose("duplicate_array", {
                    arrayId: selectedArray.id,
                  })
                }
              />
              <MenuDivider />
              <MenuItem
                label="Delete"
                testId="ctx-delete-btn"
                danger
                onClick={() =>
                  runAndClose("remove_array", { arrayId: selectedArray.id })
                }
              />
            </>
          )}

          {selectedLinkedList && (
            <>
              {!selectedLinkedList.doubly&&primaryTarget?.index!=null&&<LinkControls key={selectedLinkedList.id+primaryTarget.index} list={selectedLinkedList} index={primaryTarget.index} apply={runAndClose}/>}
              {primaryTarget?.index!=null&&<MenuItem label="Save temp here" onClick={()=>runAndClose("create_pointer",{name:"temp",structureId:selectedLinkedList.id,index:primaryTarget.index,overwrite:true})}/>}
              <MenuItem
                label="Reverse"
                testId="ctx-ll-reverse-btn"
                onClick={() =>
                  runAndClose("linked_list_reverse", {
                    listId: selectedLinkedList.id,
                  })
                }
              />
              {primaryTarget?.elementId && (
                <MenuItem
                  label="Update node"
                  testId="ctx-ll-update-btn"
                  onClick={() =>
                    runAndClose("linked_list_update_node", {
                      listId: selectedLinkedList.id,
                      nodeId: primaryTarget.elementId,
                      value: parsePrimitiveInput(valueInputDraft),
                    })
                  }
                />
              )}
              <MenuItem
                label="Remove node"
                testId="ctx-ll-remove-btn"
                disabled={selectedLinkedList.nodes.length === 0}
                onClick={() =>
                  runAndClose("linked_list_remove", {
                    listId: selectedLinkedList.id,
                    ...(primaryTarget?.elementId
                      ? { nodeId: primaryTarget.elementId }
                      : { position: "tail" }),
                  })
                }
              />
              <MenuDivider />
              <MenuItem
                label="Rename"
                testId="ctx-rename-btn"
                onClick={() => setActivePopover("rename")}
              />
              <MenuItem
                label="Duplicate"
                testId="ctx-duplicate-btn"
                onClick={() =>
                  runAndClose("duplicate_structure", {
                    structureId: selectedLinkedList.id,
                  })
                }
              />
              <MenuDivider />
              <MenuItem
                label="Delete"
                testId="ctx-delete-btn"
                danger
                onClick={() =>
                  runAndClose("remove_structure", {
                    structureId: selectedLinkedList.id,
                  })
                }
              />
            </>
          )}

          {selectedStack && (
            <>
              <MenuItem
                label="Peek top"
                testId="ctx-stack-peek-btn"
                disabled={selectedStack.items.length === 0}
                onClick={() =>
                  runAndClose("stack_peek", { stackId: selectedStack.id })
                }
              />
              <MenuDivider />
              <MenuItem
                label="Rename"
                testId="ctx-rename-btn"
                onClick={() => setActivePopover("rename")}
              />
              <MenuItem
                label="Duplicate"
                testId="ctx-duplicate-btn"
                onClick={() =>
                  runAndClose("duplicate_structure", {
                    structureId: selectedStack.id,
                  })
                }
              />
              <MenuDivider />
              <MenuItem
                label="Delete"
                testId="ctx-delete-btn"
                danger
                onClick={() =>
                  runAndClose("remove_structure", {
                    structureId: selectedStack.id,
                  })
                }
              />
            </>
          )}

          {selectedQueue && (
            <>
              <MenuItem
                label="Peek front"
                testId="ctx-queue-peek-btn"
                disabled={selectedQueue.items.length === 0}
                onClick={() =>
                  runAndClose("queue_peek", { queueId: selectedQueue.id })
                }
              />
              <MenuDivider />
              <MenuItem
                label="Rename"
                testId="ctx-rename-btn"
                onClick={() => setActivePopover("rename")}
              />
              <MenuItem
                label="Duplicate"
                testId="ctx-duplicate-btn"
                onClick={() =>
                  runAndClose("duplicate_structure", {
                    structureId: selectedQueue.id,
                  })
                }
              />
              <MenuDivider />
              <MenuItem
                label="Delete"
                testId="ctx-delete-btn"
                danger
                onClick={() =>
                  runAndClose("remove_structure", {
                    structureId: selectedQueue.id,
                  })
                }
              />
            </>
          )}

          {selectedTree && (
            <>
              <MenuItem label={selectedTree.showMetrics?"Hide depth & height":"Show depth & height"}
                onClick={()=>runAndClose("tree_view",{structureId:selectedTree.id,showMetrics:!selectedTree.showMetrics})}/>
              {primaryTarget?.elementId && <MenuItem label={selectedTree.subtreeRoot===primaryTarget.elementId?"Clear subtree":"Highlight subtree"}
                onClick={()=>runAndClose("tree_view",{structureId:selectedTree.id,subtreeRoot:selectedTree.subtreeRoot===primaryTarget.elementId?null:primaryTarget.elementId})}/>}
              {primaryTarget?.elementId && (
                <>
                  <MenuItem
                    label="Remove node"
                    testId="ctx-tree-remove-node-btn"
                    onClick={() =>
                      runAndClose("tree_remove_node", {
                        treeId: selectedTree.id,
                        nodeId: primaryTarget.elementId,
                      })
                    }
                  />
                  <MenuDivider />
                </>
              )}
              <MenuItem
                label="Rename"
                testId="ctx-rename-btn"
                onClick={() => setActivePopover("rename")}
              />
              <MenuItem
                label="Duplicate"
                testId="ctx-duplicate-btn"
                onClick={() =>
                  runAndClose("duplicate_structure", {
                    structureId: selectedTree.id,
                  })
                }
              />
              <MenuDivider />
              <MenuItem
                label="Delete"
                testId="ctx-delete-btn"
                danger
                onClick={() =>
                  runAndClose("remove_structure", {
                    structureId: selectedTree.id,
                  })
                }
              />
            </>
          )}

          {selectedGraph && (
            <>
              <MenuItem label={selectedGraph.guide?.showTable?"Hide distances":"Show distances"}
                onClick={()=>runAndClose("graph_traversal",{structureId:selectedGraph.id,showTable:!selectedGraph.guide?.showTable})}/>
              {primaryTarget?.kind==="graph_node"&&primaryTarget.elementId&&(["discovered","processed","unvisited"] as const).map(state=>
                <MenuItem key={state} label={"Mark "+state} onClick={()=>runAndClose("graph_traversal",{structureId:selectedGraph.id,vertices:[{nodeId:primaryTarget.elementId,state}]})}/>)}
              {primaryTarget?.kind === "graph_node" &&
                primaryTarget.elementId && (
                  <>
                    <MenuItem
                      label="Remove node"
                      testId="ctx-graph-remove-node-btn"
                      onClick={() =>
                        runAndClose("graph_remove_node", {
                          graphId: selectedGraph.id,
                          nodeId: primaryTarget.elementId,
                        })
                      }
                    />
                    <MenuDivider />
                  </>
                )}
              {primaryTarget?.kind === "graph_edge" &&
                primaryTarget.edgeId && (
                  <>
                    <MenuItem
                      label="Highlight edge"
                      testId="ctx-graph-highlight-edge-btn"
                      onClick={() =>
                        runAndClose("graph_highlight_edge", {
                          graphId: selectedGraph.id,
                          edgeId: primaryTarget.edgeId,
                          style: "found",
                        })
                      }
                    />
                    <MenuItem
                      label="Remove edge"
                      testId="ctx-graph-remove-edge-btn"
                      onClick={() =>
                        runAndClose("graph_remove_edge", {
                          graphId: selectedGraph.id,
                          edgeId: primaryTarget.edgeId,
                        })
                      }
                    />
                    <MenuDivider />
                  </>
                )}
              <MenuItem
                label="Rename"
                testId="ctx-rename-btn"
                onClick={() => setActivePopover("rename")}
              />
              <MenuItem
                label="Duplicate"
                testId="ctx-duplicate-btn"
                onClick={() =>
                  runAndClose("duplicate_structure", {
                    structureId: selectedGraph.id,
                  })
                }
              />
              <MenuDivider />
              <MenuItem
                label="Delete"
                testId="ctx-delete-btn"
                danger
                onClick={() =>
                  runAndClose("remove_structure", {
                    structureId: selectedGraph.id,
                  })
                }
              />
            </>
          )}

          {selectedDpTable && (
            <>
              {primaryTarget?.row!=null&&primaryTarget.col!=null&&<DpControls dp={selectedDpTable} row={primaryTarget.row} col={primaryTarget.col} apply={runAndClose}/>}
              <MenuItem
                label="Add row"
                testId="ctx-dp-add-row-btn"
                onClick={() =>
                  runAndClose("dp_resize", {
                    dpId: selectedDpTable.id,
                    rows: selectedDpTable.rows + 1,
                    cols: selectedDpTable.cols,
                  })
                }
              />
              <MenuItem
                label="Add column"
                testId="ctx-dp-add-col-btn"
                onClick={() =>
                  runAndClose("dp_resize", {
                    dpId: selectedDpTable.id,
                    rows: selectedDpTable.rows,
                    cols: selectedDpTable.cols + 1,
                  })
                }
              />
              <MenuItem
                label="Rename"
                testId="ctx-rename-btn"
                onClick={() => setActivePopover("rename")}
              />
              <MenuDivider />
              <MenuItem
                label="Delete"
                testId="ctx-delete-btn"
                danger
                onClick={() =>
                  runAndClose("remove_structure", {
                    structureId: selectedDpTable.id,
                  })
                }
              />
            </>
          )}

          {selectedHashMap && (
            <>
              {selectedHashMap.variant === "map" && (
                <MenuItem
                  label={`Increment '${hmKeyDraft}'`}
                  testId="ctx-hm-inc-btn"
                  onClick={() =>
                    runAndClose("hashmap_put", {
                      mapId: selectedHashMap.id,
                      key: hmKeyDraft,
                      increment: true,
                    })
                  }
                />
              )}
              <MenuItem
                label={`Remove '${hmKeyDraft}'`}
                testId="ctx-hm-del-key-btn"
                onClick={() =>
                  runAndClose("hashmap_delete", {
                    mapId: selectedHashMap.id,
                    key: hmKeyDraft,
                  })
                }
              />
              <MenuDivider />
              <MenuItem
                label="Rename"
                testId="ctx-rename-btn"
                onClick={() => setActivePopover("rename")}
              />
              <MenuItem
                label="Duplicate"
                testId="ctx-duplicate-btn"
                onClick={() =>
                  runAndClose("duplicate_structure", {
                    structureId: selectedHashMap.id,
                  })
                }
              />
              <MenuDivider />
              <MenuItem
                label="Delete"
                testId="ctx-delete-btn"
                danger
                onClick={() =>
                  runAndClose("remove_structure", {
                    structureId: selectedHashMap.id,
                  })
                }
              />
            </>
          )}

          {selectedCallStack && (
            <>
              <MenuItem label={selectedCallStack.showTree===false?"Show recursion tree":"Hide recursion tree"}
                onClick={()=>runAndClose("recursion_view",{structureId:selectedCallStack.id,showTree:selectedCallStack.showTree===false})}/>
              <MenuItem
                label="Rename"
                testId="ctx-rename-btn"
                onClick={() => setActivePopover("rename")}
              />
              <MenuItem
                label="Duplicate"
                testId="ctx-duplicate-btn"
                onClick={() =>
                  runAndClose("duplicate_structure", {
                    structureId: selectedCallStack.id,
                  })
                }
              />
              <MenuDivider />
              <MenuItem
                label="Delete"
                testId="ctx-delete-btn"
                danger
                onClick={() =>
                  runAndClose("remove_structure", {
                    structureId: selectedCallStack.id,
                  })
                }
              />
            </>
          )}

          {selectedCanvasNode && (
            <>
              {selectedCanvasNode.kind === "trie_node" && (
                <MenuItem
                  label={
                    selectedCanvasNode.meta?.isEnd
                      ? "Unmark word end"
                      : "Mark word end"
                  }
                  testId="ctx-cnode-trie-end-toggle"
                  active={Boolean(selectedCanvasNode.meta?.isEnd)}
                  onClick={() =>
                    runAndClose("update_node", {
                      nodeId: selectedCanvasNode.nodeId,
                      meta: { isEnd: !selectedCanvasNode.meta?.isEnd },
                    })
                  }
                />
              )}
              <MenuItem
                label="Duplicate"
                testId="ctx-duplicate-btn"
                onClick={() =>
                  runAndClose("duplicate_node", {
                    nodeId: selectedCanvasNode.nodeId,
                  })
                }
              />
              <MenuDivider />
              <MenuItem
                label="Delete"
                testId="ctx-delete-btn"
                danger
                onClick={() =>
                  runAndClose("remove_node", {
                    nodeId: selectedCanvasNode.nodeId,
                  })
                }
              />
            </>
          )}

          {selectedPointer && (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 8px",
                }}
              >
                {POINTER_COLORS.slice(0, 6).map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Set pointer color ${color}`}
                    onClick={() =>
                      runAction("update_pointer", {
                        pointerId: selectedPointer.id,
                        color,
                      })
                    }
                    style={{
                      width: "15px",
                      height: "15px",
                      borderRadius: "50%",
                      background: color,
                      border:
                        selectedPointer.color === color
                          ? "2px solid #18181b"
                          : "1.5px solid #ffffff",
                      boxShadow: "0 0 0 1px rgba(0,0,0,0.08)",
                      cursor: "pointer",
                      padding: 0,
                    }}
                  />
                ))}
              </div>
              <div style={{ padding: "2px 6px 4px" }}>
                <select
                  aria-label="Pointer target"
                  data-testid="ctx-pointer-target-select"
                  value={
                    selectedPointer.targetKind === "null"
                      ? "__null__"
                      : selectedPointer.targetKind === "node" &&
                          selectedPointer.targetElementId
                        ? `n:${selectedPointer.targetElementId}`
                        : `s:${selectedPointer.targetStructureId}`
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "__null__") {
                      runAndClose("update_pointer", {
                        pointerId: selectedPointer.id,
                        isNull: true,
                      });
                    } else if (val.startsWith("n:")) {
                      runAndClose("update_pointer", {
                        pointerId: selectedPointer.id,
                        nodeId: val.slice(2),
                      });
                    } else if (val.startsWith("s:")) {
                      runAndClose("update_pointer", {
                        pointerId: selectedPointer.id,
                        structureId: val.slice(2),
                        index: 0,
                      });
                    }
                  }}
                  style={{
                    width: "100%",
                    height: "26px",
                    padding: "0 6px",
                    fontSize: "12px",
                    borderRadius: "6px",
                    border: "1px solid #e4e4e7",
                    background: "#fafafa",
                    color: "#18181b",
                  }}
                >
                  {allArrays.map((arr) => (
                    <option key={`s:${arr.id}`} value={`s:${arr.id}`}>
                      Target: {arr.label || arr.id}
                    </option>
                  ))}
                  {Object.values(dsaState.nodes ?? {}).map((n) => (
                    <option key={`n:${n.nodeId}`} value={`n:${n.nodeId}`}>
                      Node({n.kind === "null_node" ? "NULL" : String(n.value)})
                    </option>
                  ))}
                  <option value="__null__">Target: null</option>
                </select>
              </div>
              <MenuDivider />
              <MenuItem
                label={
                  selectedPointer.bindingMode === "element"
                    ? "Binding: Element"
                    : "Binding: Index"
                }
                testId="ctx-pointer-binding-btn"
                onClick={() =>
                  runAndClose("update_pointer", {
                    pointerId: selectedPointer.id,
                    bindingMode:
                      selectedPointer.bindingMode === "element"
                        ? "index"
                        : "element",
                  })
                }
              />
              <MenuItem
                label={
                  selectedPointer.placement === "above"
                    ? "Position: Above"
                    : "Position: Below"
                }
                testId="ctx-pointer-placement-btn"
                onClick={() =>
                  runAndClose("update_pointer", {
                    pointerId: selectedPointer.id,
                    placement:
                      selectedPointer.placement === "above" ? "below" : "above",
                  })
                }
              />
              <MenuItem
                label="Rename"
                testId="ctx-rename-btn"
                onClick={() => setActivePopover("rename")}
              />
              <MenuDivider />
              <MenuItem
                label="Delete"
                testId="ctx-delete-btn"
                danger
                onClick={() =>
                  runAndClose("remove_pointer", {
                    pointerId: selectedPointer.id,
                  })
                }
              />
            </>
          )}

          {selectedVariable && (
            <>
              <MenuItem
                label={
                  selectedVariable.isAssertion
                    ? "Unpin invariant check"
                    : "Pin as live invariant"
                }
                testId="ctx-variable-assert-btn"
                active={Boolean(selectedVariable.isAssertion)}
                onClick={() =>
                  runAndClose("set_variable", {
                    name: selectedVariable.name,
                    isAssertion: !selectedVariable.isAssertion,
                  })
                }
              />
              <MenuItem
                label="Rename"
                testId="ctx-rename-btn"
                onClick={() => setActivePopover("rename")}
              />
              <MenuDivider />
              <MenuItem
                label="Delete"
                testId="ctx-delete-btn"
                danger
                onClick={() =>
                  runAndClose("remove_variable", {
                    name: selectedVariable.name,
                  })
                }
              />
            </>
          )}
        </div>
      )}

      {/* POPOVER: Edit Array Values (Bulk CSV + Persistent Cell Inputs) */}
      {activePopover === "values" && selectedArray && (
        <div
          data-testid="ctx-edit-values-popover"
          role="dialog"
          aria-label="Edit array values"
          style={{
            ...popoverCardStyle,
            padding: "10px 12px",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            maxWidth: "520px",
          }}
        >
          {/* Quick bulk comma-separated input (paste e.g. 2, 5, 7, 11, 15 + Enter) */}
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <input
              type="text"
              data-testid="ctx-array-bulk-input"
              aria-label="All array values (comma separated)"
              placeholder="2, 5, 7, 11, 15"
              value={bulkArrayDraft}
              onChange={(e) => setBulkArrayDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  commitBulkArrayValues();
                }
              }}
              style={{
                flex: 1,
                minWidth: "180px",
                height: "28px",
                padding: "0 8px",
                fontSize: "12px",
                fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                border: "1px solid #d4d4d8",
                borderRadius: "6px",
                color: "#18181b",
              }}
            />
            <button
              type="button"
              data-testid="ctx-array-bulk-apply-btn"
              onClick={commitBulkArrayValues}
              style={toolbarBtnStyle(true)}
            >
              Set all
            </button>
          </div>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "6px",
            }}
          >
            {selectedArray.elements.map((el) => (
              <label
                key={el.elementId}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "3px",
                  fontSize: "10.5px",
                  color: "#71717a",
                }}
              >
                <span>{el.index}</span>
                <input
                  type="text"
                  data-testid={`ctx-cell-input-${el.index}`}
                  aria-label={`Element ${el.index} value`}
                  value={cellDrafts[el.index] ?? String(el.value)}
                  onChange={(e) =>
                    setCellDrafts((prev) => ({
                      ...prev,
                      [el.index]: e.target.value,
                    }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      runAction("update_array_element", {
                        arrayId: selectedArray.id,
                        index: el.index,
                        value: parsePrimitiveInput(
                          cellDrafts[el.index] ?? String(el.value),
                        ),
                      });
                    }
                  }}
                  onBlur={() => {
                    const nextVal = parsePrimitiveInput(
                      cellDrafts[el.index] ?? String(el.value),
                    );
                    if (nextVal !== el.value) {
                      runAction("update_array_element", {
                        arrayId: selectedArray.id,
                        index: el.index,
                        value: nextVal,
                      });
                    }
                  }}
                  style={{
                    width: "52px",
                    height: "28px",
                    textAlign: "center",
                    fontSize: "12.5px",
                    fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                    border:
                      el.index === selectedIndex
                        ? "1.5px solid #2563eb"
                        : "1px solid #d4d4d8",
                    borderRadius: "6px",
                    color: "#18181b",
                  }}
                />
              </label>
            ))}
            <button
              type="button"
              onClick={() => setActivePopover("none")}
              style={toolbarBtnStyle()}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* POPOVER: Connect Free-Form Node Field or Edge */}
      {activePopover === "connect" && selectedCanvasNode && (
        <div
          data-testid="ctx-cnode-connect-popover"
          role="dialog"
          aria-label="Connect node"
          style={{
            ...popoverCardStyle,
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <input
            type="text"
            aria-label="Field name"
            data-testid="ctx-connect-field-input"
            value={connectFieldDraft}
            onChange={(e) => setConnectFieldDraft(e.target.value)}
            style={{ ...compactInputStyle, width: "66px", height: "26px" }}
          />
          <span style={{ fontSize: "12px", color: "#71717a" }}>→</span>
          <select
            aria-label="Target node"
            data-testid="ctx-connect-target-select"
            value={connectTargetDraft}
            onChange={(e) => setConnectTargetDraft(e.target.value)}
            style={{
              height: "26px",
              padding: "0 6px",
              fontSize: "12px",
              borderRadius: "6px",
              border: "1px solid #e4e4e7",
              background: "#fafafa",
            }}
          >
            <option value="">null</option>
            {Object.values(dsaState.nodes ?? {})
              .filter((n) => n.nodeId !== selectedCanvasNode.nodeId)
              .map((n) => (
                <option key={n.nodeId} value={n.nodeId}>
                  {n.label
                    ? `${n.label} (${String(n.value)})`
                    : `Node(${n.kind === "null_node" ? "NULL" : String(n.value)})`}
                </option>
              ))}
          </select>
          {connectFieldDraft === "edge" && (
            <input
              type="text"
              placeholder="wt"
              aria-label="Edge weight"
              value={connectWeightDraft}
              onChange={(e) => setConnectWeightDraft(e.target.value)}
              style={{ ...compactInputStyle, width: "40px", height: "26px" }}
            />
          )}
          <button
            type="button"
            data-testid="ctx-connect-save-btn"
            onClick={() => {
              const wtNum =
                connectWeightDraft.trim() !== "" &&
                !Number.isNaN(Number(connectWeightDraft))
                  ? Number(connectWeightDraft)
                  : undefined;
              runAndClose("connect_nodes", {
                fromNodeId: selectedCanvasNode.nodeId,
                toNodeId: connectTargetDraft || null,
                field: connectFieldDraft.trim() || "next",
                ...(wtNum !== undefined ? { weight: wtNum } : {}),
              });
            }}
            style={toolbarBtnStyle(true)}
          >
            Link
          </button>
        </div>
      )}

      {/* POPOVER: Add Graph Edge */}
      {activePopover === "add_edge" && selectedGraph && (
        <div
          data-testid="ctx-graph-add-edge-popover"
          role="dialog"
          aria-label="Add graph edge"
          style={{
            ...popoverCardStyle,
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <select
            aria-label="From node"
            data-testid="ctx-edge-from-select"
            value={edgeFromDraft}
            onChange={(e) => setEdgeFromDraft(e.target.value)}
            style={{
              height: "26px",
              padding: "0 6px",
              fontSize: "12px",
              borderRadius: "6px",
              border: "1px solid #e4e4e7",
              background: "#fafafa",
            }}
          >
            {Object.values(selectedGraph.nodes).map((n) => (
              <option key={n.nodeId} value={n.nodeId}>
                {n.label}
              </option>
            ))}
          </select>
          <span style={{ fontSize: "12px", color: "#71717a" }}>→</span>
          <select
            aria-label="To node"
            data-testid="ctx-edge-to-select"
            value={edgeToDraft}
            onChange={(e) => setEdgeToDraft(e.target.value)}
            style={{
              height: "26px",
              padding: "0 6px",
              fontSize: "12px",
              borderRadius: "6px",
              border: "1px solid #e4e4e7",
              background: "#fafafa",
            }}
          >
            {Object.values(selectedGraph.nodes).map((n) => (
              <option key={n.nodeId} value={n.nodeId}>
                {n.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="wt"
            aria-label="Edge weight"
            data-testid="ctx-edge-weight-input"
            value={edgeWeightDraft}
            onChange={(e) => setEdgeWeightDraft(e.target.value)}
            style={{ ...compactInputStyle, width: "44px", height: "26px" }}
          />
          <button
            type="button"
            data-testid="ctx-edge-save-btn"
            onClick={() => {
              const wtNum =
                edgeWeightDraft.trim() !== "" &&
                !Number.isNaN(Number(edgeWeightDraft))
                  ? Number(edgeWeightDraft)
                  : undefined;
              runAndClose("graph_add_edge", {
                graphId: selectedGraph.id,
                from: edgeFromDraft,
                to: edgeToDraft,
                ...(wtNum !== undefined ? { weight: wtNum } : {}),
                overwrite: true,
              });
            }}
            style={toolbarBtnStyle(true)}
          >
            Add
          </button>
        </div>
      )}

      {/* POPOVER: Rename */}
      {activePopover === "rename" && (
        <div
          data-testid="ctx-rename-popover"
          role="dialog"
          aria-label="Rename"
          style={{
            ...popoverCardStyle,
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <input
            type="text"
            autoFocus
            data-testid="ctx-rename-input"
            aria-label="New name"
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitRename();
            }}
            style={{
              width: "140px",
              height: "28px",
              padding: "0 8px",
              fontSize: "12.5px",
              border: "1px solid #2563eb",
              borderRadius: "6px",
              color: "#18181b",
              outline: "none",
            }}
          />
          <button
            type="button"
            data-testid="ctx-rename-save-btn"
            onClick={commitRename}
            style={toolbarBtnStyle(true)}
          >
            Save
          </button>
        </div>
      )}

      {/* POPOVER: Quick Formula Function Picker for Variables */}
      {activePopover === "fn" && selectedVariable && (
        <div
          data-testid="ctx-variable-fn-menu"
          role="dialog"
          aria-label="Insert formula function"
          style={{
            ...popoverCardStyle,
            padding: "8px",
            display: "flex",
            flexWrap: "wrap",
            gap: "6px",
            maxWidth: "340px",
          }}
        >
          {formulaPresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`ctx-variable-fn-${preset.id}`}
              onClick={() => {
                setVariableInputDraft(preset.expression);
                if (preset.isTemplate) {
                  setActivePopover("none");
                  const doc =
                    ownerDocument ?? containerRef.current?.ownerDocument;
                  const win = doc?.defaultView;
                  win?.requestAnimationFrame(() => {
                    const inp = doc?.getElementById(
                      "ctx-var-val-input",
                    ) as HTMLInputElement | null;
                    inp?.focus();
                    const parenIdx = preset.expression.indexOf("(");
                    if (inp && parenIdx !== -1) {
                      inp.setSelectionRange(parenIdx + 1, preset.expression.length - 1);
                    }
                  });
                } else {
                  runAction("set_variable", {
                    name: selectedVariable.name,
                    expression: preset.expression,
                  });
                  setActivePopover("none");
                }
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                height: "26px",
                padding: "0 8px",
                borderRadius: "6px",
                border: "1px solid #bfdbfe",
                background: "#eff6ff",
                color: "#1d4ed8",
                fontSize: "11.5px",
                fontWeight: 500,
                fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}

      {(statusError || selectedVariable?.evaluationError) && (
        <div
          role="status"
          data-testid="ctx-status-error"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "4px 8px 4px 10px",
            borderRadius: "8px",
            background: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#dc2626",
            fontSize: "11.5px",
            boxShadow: "0 2px 8px rgba(9, 9, 11, 0.06)",
          }}
        >
          <span>{statusError || selectedVariable?.evaluationError}</span>
          {statusError && (
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setStatusError(null)}
              style={{
                border: "none",
                background: "transparent",
                color: "#dc2626",
                cursor: "pointer",
                padding: "0 2px",
                fontSize: "12px",
              }}
            >
              ×
            </button>
          )}
        </div>
      )}
    </div>
  );
};
