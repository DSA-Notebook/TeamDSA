import React from "react";

import type {
  ArrayStructure,
  DsaNotebookState,
  LinkedListStructure,
  QueueStructure,
  StackStructure,
} from "../../../../server/dsa/dsaStateModel";
import { parsePrimitiveInput } from "../DsaComponentPalette";
import {
  compactInputStyle,
  Divider,
  nextAvailablePointerName,
  toolbarBtnStyle,
} from "./styles";
import type { ActivePopover, RunActionFn } from "./types";

export interface LinearStructureSectionsProps {
  dsaState: DsaNotebookState;
  selectedArray: ArrayStructure | null;
  selectedLinkedList: LinkedListStructure | null;
  selectedStack: StackStructure | null;
  selectedQueue: QueueStructure | null;
  selectedIndex: number;
  multiSelectedArrayIndices: number[];
  activePopover: ActivePopover;
  setActivePopover: React.Dispatch<React.SetStateAction<ActivePopover>>;
  valueInputDraft: string;
  setValueInputDraft: (val: string) => void;
  runAction: RunActionFn;
}

export const LinearStructureSections: React.FC<LinearStructureSectionsProps> = ({
  dsaState,
  selectedArray,
  selectedLinkedList,
  selectedStack,
  selectedQueue,
  selectedIndex,
  multiSelectedArrayIndices,
  activePopover,
  setActivePopover,
  valueInputDraft,
  setValueInputDraft,
  runAction,
}) => (
  <>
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
          Edit values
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
          + Pointer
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

  </>
);
