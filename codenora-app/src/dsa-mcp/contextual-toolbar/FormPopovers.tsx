import React from "react";

import type {
  ArrayStructure,
  DsaNode,
  DsaNotebookState,
  DsaVariable,
  GraphStructure,
} from "../../../../server/dsa/dsaStateModel";
import { parsePrimitiveInput } from "../DsaComponentPalette";
import type { VariableFormulaPreset } from "../variableFormulaPresets";
import {
  compactInputStyle,
  popoverCardStyle,
  toolbarBtnStyle,
} from "./styles";
import type { ActivePopover, RunActionFn, RunAndCloseFn } from "./types";

export interface FormPopoversProps {
  dsaState: DsaNotebookState;
  selectedArray: ArrayStructure | null;
  selectedGraph: GraphStructure | null;
  selectedCanvasNode: DsaNode | null;
  selectedVariable: DsaVariable | null;
  selectedIndex: number;
  formulaPresets: VariableFormulaPreset[];
  activePopover: ActivePopover;
  setActivePopover: React.Dispatch<React.SetStateAction<ActivePopover>>;
  renameDraft: string;
  setRenameDraft: (val: string) => void;
  cellDrafts: Record<number, string>;
  setCellDrafts: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  bulkArrayDraft: string;
  setBulkArrayDraft: (val: string) => void;
  edgeFromDraft: string;
  setEdgeFromDraft: (val: string) => void;
  edgeToDraft: string;
  setEdgeToDraft: (val: string) => void;
  edgeWeightDraft: string;
  setEdgeWeightDraft: (val: string) => void;
  setVariableInputDraft: (val: string) => void;
  connectFieldDraft: string;
  setConnectFieldDraft: (val: string) => void;
  connectTargetDraft: string;
  setConnectTargetDraft: (val: string) => void;
  connectWeightDraft: string;
  setConnectWeightDraft: (val: string) => void;
  runAction: RunActionFn;
  runAndClose: RunAndCloseFn;
  commitRename: () => void;
  commitBulkArrayValues: () => void;
  ownerDocument?: Document;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

export const FormPopovers: React.FC<FormPopoversProps> = ({
  dsaState,
  selectedArray,
  selectedGraph,
  selectedCanvasNode,
  selectedVariable,
  selectedIndex,
  formulaPresets,
  activePopover,
  setActivePopover,
  renameDraft,
  setRenameDraft,
  cellDrafts,
  setCellDrafts,
  bulkArrayDraft,
  setBulkArrayDraft,
  edgeFromDraft,
  setEdgeFromDraft,
  edgeToDraft,
  setEdgeToDraft,
  edgeWeightDraft,
  setEdgeWeightDraft,
  setVariableInputDraft,
  connectFieldDraft,
  setConnectFieldDraft,
  connectTargetDraft,
  setConnectTargetDraft,
  connectWeightDraft,
  setConnectWeightDraft,
  runAction,
  runAndClose,
  commitRename,
  commitBulkArrayValues,
  ownerDocument,
  containerRef,
}) => (
  <>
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

  </>
);
