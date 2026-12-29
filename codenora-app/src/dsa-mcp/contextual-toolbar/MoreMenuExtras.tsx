import React from "react";

import type {
  ArrayStructure,
  DsaNode,
  DsaNotebookState,
  DsaPointer,
  DsaVariable,
} from "../../../../server/dsa/dsaStateModel";
import { POINTER_COLORS } from "../../../../server/dsa/pointerEngine";
import { MenuDivider, MenuItem } from "./styles";
import type { ActivePopover, RunActionFn, RunAndCloseFn } from "./types";

export interface MoreMenuExtrasProps {
  dsaState: DsaNotebookState;
  selectedCanvasNode: DsaNode | null;
  selectedPointer: DsaPointer | null;
  selectedVariable: DsaVariable | null;
  allArrays: ArrayStructure[];
  setActivePopover: React.Dispatch<React.SetStateAction<ActivePopover>>;
  runAction: RunActionFn;
  runAndClose: RunAndCloseFn;
}

export const MoreMenuExtras: React.FC<MoreMenuExtrasProps> = ({
  dsaState,
  selectedCanvasNode,
  selectedPointer,
  selectedVariable,
  allArrays,
  setActivePopover,
  runAction,
  runAndClose,
}) => (
  <>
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
  </>
);
