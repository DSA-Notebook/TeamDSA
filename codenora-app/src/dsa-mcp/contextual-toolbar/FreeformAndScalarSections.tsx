import React from "react";

import type {
  DsaEdge,
  DsaNode,
  DsaNotebookState,
  DsaPointer,
  DsaVariable,
} from "../../../../server/dsa/dsaStateModel";
import { parsePrimitiveInput } from "../DsaComponentPalette";
import {
  compactInputStyle,
  Divider,
  nextAvailablePointerName,
  toolbarBtnStyle,
} from "./styles";
import type { ActivePopover, RunActionFn } from "./types";

export interface FreeformAndScalarSectionsProps {
  dsaState: DsaNotebookState;
  selectedCanvasNode: DsaNode | null;
  selectedCanvasEdge: DsaEdge | null;
  selectedPointer: DsaPointer | null;
  selectedVariable: DsaVariable | null;
  activePopover: ActivePopover;
  setActivePopover: React.Dispatch<React.SetStateAction<ActivePopover>>;
  valueInputDraft: string;
  setValueInputDraft: (val: string) => void;
  variableInputDraft: string;
  setVariableInputDraft: (val: string) => void;
  runAction: RunActionFn;
  commitVariableInput: () => void;
  variableIsFormula: boolean;
  canvasNodeHasSim: boolean;
}

export const FreeformAndScalarSections: React.FC<FreeformAndScalarSectionsProps> = ({
  dsaState,
  selectedCanvasNode,
  selectedCanvasEdge,
  selectedPointer,
  selectedVariable,
  activePopover,
  setActivePopover,
  valueInputDraft,
  setValueInputDraft,
  variableInputDraft,
  setVariableInputDraft,
  runAction,
  commitVariableInput,
  variableIsFormula,
  canvasNodeHasSim,
}) => (
  <>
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
          + Pointer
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

  </>
);
