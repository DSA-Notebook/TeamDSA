import React, { useEffect, useMemo, useRef, useState } from "react";

import type {
  ArrayStructure,
  CallStackStructure,
  DpTableStructure,
  DsaEdge,
  DsaNode,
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
import {
  isLikelyFormulaExpression,
  parsePrimitiveInput,
  stripLeadingEquals,
} from "./DsaComponentPalette";
import { FormPopovers } from "./contextual-toolbar/FormPopovers";
import { FreeformAndScalarSections } from "./contextual-toolbar/FreeformAndScalarSections";
import { HighlightSimPopovers } from "./contextual-toolbar/HighlightSimPopovers";
import { LinearStructureSections } from "./contextual-toolbar/LinearStructureSections";
import { MoreMenuExtras } from "./contextual-toolbar/MoreMenuExtras";
import { MoreMenuStructures } from "./contextual-toolbar/MoreMenuStructures";
import { RuntimeStructureSections } from "./contextual-toolbar/RuntimeStructureSections";
import {
  Divider,
  HIGHLIGHT_SWATCHES,
  menuCardStyle,
  resolveHighlightTarget,
  toolbarBtnStyle,
} from "./contextual-toolbar/styles";
import { TreeGraphDpSections } from "./contextual-toolbar/TreeGraphDpSections";
import type {
  ActivePopover,
  DsaContextualToolbarProps,
} from "./contextual-toolbar/types";
import { buildVariableFormulaPresets } from "./variableFormulaPresets";

export type { DsaContextualToolbarProps };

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

  const highlightTarget = resolveHighlightTarget({
    selectedArray,
    selectedIndex,
    selectedCanvasNode,
    selectedLinkedList,
    selectedTree,
    selectedGraph,
    primaryTarget,
    runAndClose,
  });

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
        <LinearStructureSections
          dsaState={dsaState}
          selectedArray={selectedArray}
          selectedLinkedList={selectedLinkedList}
          selectedStack={selectedStack}
          selectedQueue={selectedQueue}
          selectedIndex={selectedIndex}
          multiSelectedArrayIndices={multiSelectedArrayIndices}
          activePopover={activePopover}
          setActivePopover={setActivePopover}
          valueInputDraft={valueInputDraft}
          setValueInputDraft={setValueInputDraft}
          runAction={runAction}
        />
        <TreeGraphDpSections
          primaryTarget={primaryTarget}
          selectedTree={selectedTree}
          selectedGraph={selectedGraph}
          selectedDpTable={selectedDpTable}
          activePopover={activePopover}
          setActivePopover={setActivePopover}
          valueInputDraft={valueInputDraft}
          setValueInputDraft={setValueInputDraft}
          runAction={runAction}
        />
        <RuntimeStructureSections
          selectedHashMap={selectedHashMap}
          selectedCallStack={selectedCallStack}
          hmKeyDraft={hmKeyDraft}
          setHmKeyDraft={setHmKeyDraft}
          hmValDraft={hmValDraft}
          setHmValDraft={setHmValDraft}
          csFrameDraft={csFrameDraft}
          setCsFrameDraft={setCsFrameDraft}
          runAction={runAction}
        />
        <FreeformAndScalarSections
          dsaState={dsaState}
          selectedCanvasNode={selectedCanvasNode}
          selectedCanvasEdge={selectedCanvasEdge}
          selectedPointer={selectedPointer}
          selectedVariable={selectedVariable}
          activePopover={activePopover}
          setActivePopover={setActivePopover}
          valueInputDraft={valueInputDraft}
          setValueInputDraft={setValueInputDraft}
          variableInputDraft={variableInputDraft}
          setVariableInputDraft={setVariableInputDraft}
          runAction={runAction}
          commitVariableInput={commitVariableInput}
          variableIsFormula={variableIsFormula}
          canvasNodeHasSim={Boolean(canvasNodeHasSim)}
        />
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

      <HighlightSimPopovers
        selectedCanvasNode={selectedCanvasNode}
        activePopover={activePopover}
        valueInputDraft={valueInputDraft}
        highlightTarget={highlightTarget}
        activeHighlightStyle={activeHighlightStyle}
        runAndClose={runAndClose}
      />
      {/* POPOVER: Overflow More Menu (⋯) */}
      {activePopover === "more" && hasMoreMenu && (
        <div
          data-testid="ctx-more-menu"
          role="menu"
          aria-label="More actions"
          style={menuCardStyle}
        >
          <MoreMenuStructures
            dsaState={dsaState}
            primaryTarget={primaryTarget}
            selectedArray={selectedArray}
            selectedLinkedList={selectedLinkedList}
            selectedStack={selectedStack}
            selectedQueue={selectedQueue}
            selectedTree={selectedTree}
            selectedGraph={selectedGraph}
            selectedDpTable={selectedDpTable}
            selectedHashMap={selectedHashMap}
            selectedCallStack={selectedCallStack}
            selectedIndex={selectedIndex}
            setActivePopover={setActivePopover}
            valueInputDraft={valueInputDraft}
            hmKeyDraft={hmKeyDraft}
            runAndClose={runAndClose}
          />
          <MoreMenuExtras
            dsaState={dsaState}
            selectedCanvasNode={selectedCanvasNode}
            selectedPointer={selectedPointer}
            selectedVariable={selectedVariable}
            allArrays={allArrays}
            setActivePopover={setActivePopover}
            runAction={runAction}
            runAndClose={runAndClose}
          />
        </div>
      )}

      <FormPopovers
        dsaState={dsaState}
        selectedArray={selectedArray}
        selectedGraph={selectedGraph}
        selectedCanvasNode={selectedCanvasNode}
        selectedVariable={selectedVariable}
        selectedIndex={selectedIndex}
        formulaPresets={formulaPresets}
        activePopover={activePopover}
        setActivePopover={setActivePopover}
        renameDraft={renameDraft}
        setRenameDraft={setRenameDraft}
        cellDrafts={cellDrafts}
        setCellDrafts={setCellDrafts}
        bulkArrayDraft={bulkArrayDraft}
        setBulkArrayDraft={setBulkArrayDraft}
        edgeFromDraft={edgeFromDraft}
        setEdgeFromDraft={setEdgeFromDraft}
        edgeToDraft={edgeToDraft}
        setEdgeToDraft={setEdgeToDraft}
        edgeWeightDraft={edgeWeightDraft}
        setEdgeWeightDraft={setEdgeWeightDraft}
        setVariableInputDraft={setVariableInputDraft}
        connectFieldDraft={connectFieldDraft}
        setConnectFieldDraft={setConnectFieldDraft}
        connectTargetDraft={connectTargetDraft}
        setConnectTargetDraft={setConnectTargetDraft}
        connectWeightDraft={connectWeightDraft}
        setConnectWeightDraft={setConnectWeightDraft}
        runAction={runAction}
        runAndClose={runAndClose}
        commitRename={commitRename}
        commitBulkArrayValues={commitBulkArrayValues}
        ownerDocument={ownerDocument}
        containerRef={containerRef}
      />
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
