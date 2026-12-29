import React from "react";

import type {
  CanvasSelectionTarget,
  DpTableStructure,
  GraphStructure,
  TreeStructure,
} from "../../../../server/dsa/dsaStateModel";
import { parsePrimitiveInput } from "../DsaComponentPalette";
import { compactInputStyle, Divider, toolbarBtnStyle } from "./styles";
import type { ActivePopover, RunActionFn } from "./types";

export interface TreeGraphDpSectionsProps {
  primaryTarget: CanvasSelectionTarget | null;
  selectedTree: TreeStructure | null;
  selectedGraph: GraphStructure | null;
  selectedDpTable: DpTableStructure | null;
  activePopover: ActivePopover;
  setActivePopover: React.Dispatch<React.SetStateAction<ActivePopover>>;
  valueInputDraft: string;
  setValueInputDraft: (val: string) => void;
  runAction: RunActionFn;
}

export const TreeGraphDpSections: React.FC<TreeGraphDpSectionsProps> = ({
  primaryTarget,
  selectedTree,
  selectedGraph,
  selectedDpTable,
  activePopover,
  setActivePopover,
  valueInputDraft,
  setValueInputDraft,
  runAction,
}) => (
  <>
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

  </>
);
