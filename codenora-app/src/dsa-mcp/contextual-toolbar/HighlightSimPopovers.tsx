import React from "react";

import type {
  DsaHighlightStyle,
  DsaNode,
} from "../../../../server/dsa/dsaStateModel";
import { parsePrimitiveInput } from "../DsaComponentPalette";
import {
  HIGHLIGHT_SWATCHES,
  menuCardStyle,
  MenuItem,
  popoverCardStyle,
} from "./styles";
import type {
  ActivePopover,
  HighlightTargetDescriptor,
  RunAndCloseFn,
} from "./types";

export interface HighlightSimPopoversProps {
  selectedCanvasNode: DsaNode | null;
  activePopover: ActivePopover;
  valueInputDraft: string;
  highlightTarget: HighlightTargetDescriptor | null;
  activeHighlightStyle: DsaHighlightStyle | undefined;
  runAndClose: RunAndCloseFn;
}

export const HighlightSimPopovers: React.FC<HighlightSimPopoversProps> = ({
  selectedCanvasNode,
  activePopover,
  valueInputDraft,
  highlightTarget,
  activeHighlightStyle,
  runAndClose,
}) => (
  <>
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

  </>
);
