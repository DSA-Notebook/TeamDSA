/**
 * DSA Notebook — Visual Pointer-Handle Dragging Overlay (Node Ports)
 *
 * Projects interactive connection ports (`next`, `prev`, `left`, `right`) onto
 * the currently selected free-form canvas node so learners can drag a live
 * rubber-band arrow directly onto another node (to connect) or onto empty space
 * (to set the field to `null`).
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import type {
  DsaNode,
  DsaNotebookState,
} from "../../../server/dsa/dsaStateModel";
import type { DsaActionResult } from "./useDsaMcpBridge";

export interface DsaNodePortOverlayProps {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  dsaState: DsaNotebookState | null;
  onExecuteAction: (
    toolName: string,
    args: Record<string, unknown>,
  ) => DsaActionResult;
  ownerWindow?: Window | null;
}

interface PortSpec {
  field: string;
  label: string;
  sceneX: number;
  sceneY: number;
}

function getNodeDimensions(node: DsaNode): { width: number; height: number } {
  switch (node.kind) {
    case "list_node":
      return { width: 88, height: 56 };
    case "doubly_list_node":
      return { width: 110, height: 56 };
    case "tree_node":
      return { width: 54, height: 54 };
    case "graph_vertex":
      return { width: 56, height: 56 };
    case "trie_node":
      return { width: 50, height: 50 };
    case "null_node":
      return { width: 62, height: 34 };
    default:
      return { width: 64, height: 56 };
  }
}

function getPortsForNode(node: DsaNode): PortSpec[] {
  const { width, height } = getNodeDimensions(node);
  if (node.kind === "list_node") {
    return [
      {
        field: "next",
        label: "next",
        sceneX: node.x + width * 0.86,
        sceneY: node.y + height / 2,
      },
    ];
  }
  if (node.kind === "doubly_list_node") {
    return [
      {
        field: "prev",
        label: "prev",
        sceneX: node.x + width * 0.11,
        sceneY: node.y + height / 2,
      },
      {
        field: "next",
        label: "next",
        sceneX: node.x + width * 0.89,
        sceneY: node.y + height / 2,
      },
    ];
  }
  if (node.kind === "tree_node") {
    return [
      {
        field: "left",
        label: "L",
        sceneX: node.x + width * 0.18,
        sceneY: node.y + height - 2,
      },
      {
        field: "right",
        label: "R",
        sceneX: node.x + width * 0.82,
        sceneY: node.y + height - 2,
      },
    ];
  }
  if (node.kind === "graph_vertex") {
    return [
      {
        field: "edge",
        label: "+",
        sceneX: node.x + width,
        sceneY: node.y + height / 2,
      },
    ];
  }
  return [];
}

export const DsaNodePortOverlay: React.FC<DsaNodePortOverlayProps> = ({
  excalidrawAPI,
  dsaState,
  onExecuteAction,
  ownerWindow,
}) => {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [viewportTick, setViewportTick] = useState(0);
  const [dragState, setDragState] = useState<{
    fromNodeId: string;
    field: string;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    hoverTargetNodeId: string | null;
  } | null>(null);

  const selectedNode: DsaNode | null = useMemo(() => {
    const target = dsaState?.selection?.dsaTargets?.find(
      (t) => t.kind === "canvas_node" && t.nodeId,
    );
    if (!target?.nodeId || !dsaState?.nodes) return null;
    return dsaState.nodes[target.nodeId] ?? null;
  }, [dsaState]);

  // Keep port positions synchronized with pan/zoom changes
  useEffect(() => {
    if (!excalidrawAPI || !selectedNode) return;
    const unsub = excalidrawAPI.onScrollChange?.(() => {
      setViewportTick((t) => t + 1);
    });
    return () => {
      if (typeof unsub === "function") unsub();
    };
  }, [excalidrawAPI, selectedNode]);

  const appState = excalidrawAPI?.getAppState?.() as
    | {
        scrollX?: number;
        scrollY?: number;
        zoom?: { value?: number };
      }
    | undefined;
  const zoom = appState?.zoom?.value || 1;
  const scrollX = appState?.scrollX ?? 0;
  const scrollY = appState?.scrollY ?? 0;

  // Touch viewportTick so lint/TS sees it used for reactive recompute
  void viewportTick;

  const sceneToLocal = (sx: number, sy: number) => ({
    x: (sx + scrollX) * zoom,
    y: (sy + scrollY) * zoom,
  });

  if (!selectedNode || !dsaState) return null;
  const ports = getPortsForNode(selectedNode);
  if (ports.length === 0) return null;

  const findNodeAtLocalPoint = (localX: number, localY: number): DsaNode | null => {
    const sx = localX / zoom - scrollX;
    const sy = localY / zoom - scrollY;
    for (const node of Object.values(dsaState.nodes ?? {})) {
      if (node.nodeId === selectedNode.nodeId) continue;
      const dim = getNodeDimensions(node);
      if (
        sx >= node.x - 16 &&
        sx <= node.x + dim.width + 16 &&
        sy >= node.y - 16 &&
        sy <= node.y + dim.height + 16
      ) {
        return node;
      }
    }
    return null;
  };

  const handlePortPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    port: PortSpec,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const container = overlayRef.current;
    const win = ownerWindow ?? container?.ownerDocument?.defaultView;
    if (!container || !win) return;

    const rect = container.getBoundingClientRect();
    const startPt = sceneToLocal(port.sceneX, port.sceneY);
    setDragState({
      fromNodeId: selectedNode.nodeId,
      field: port.field,
      startX: startPt.x,
      startY: startPt.y,
      curX: e.clientX - rect.left,
      curY: e.clientY - rect.top,
      hoverTargetNodeId: null,
    });

    const onPointerMove = (mv: PointerEvent) => {
      const r = container.getBoundingClientRect();
      const lx = mv.clientX - r.left;
      const ly = mv.clientY - r.top;
      const hit = findNodeAtLocalPoint(lx, ly);
      setDragState((prev) =>
        prev
          ? {
              ...prev,
              curX: lx,
              curY: ly,
              hoverTargetNodeId: hit?.nodeId ?? null,
            }
          : null,
      );
    };

    const onPointerUp = (up: PointerEvent) => {
      win.removeEventListener("pointermove", onPointerMove);
      win.removeEventListener("pointerup", onPointerUp);
      const r = container.getBoundingClientRect();
      const lx = up.clientX - r.left;
      const ly = up.clientY - r.top;
      const hit = findNodeAtLocalPoint(lx, ly);
      const movedDist = Math.hypot(lx - startPt.x, ly - startPt.y);

      setDragState(null);
      if (movedDist < 10) return;

      if (hit) {
        onExecuteAction("connect_nodes", {
          fromNodeId: selectedNode.nodeId,
          toNodeId: hit.nodeId,
          field: port.field,
        });
      } else if (port.field !== "edge") {
        // Dropping a pointer port onto empty space disconnects it to null
        onExecuteAction("connect_nodes", {
          fromNodeId: selectedNode.nodeId,
          toNodeId: null,
          field: port.field,
        });
      }
    };

    win.addEventListener("pointermove", onPointerMove);
    win.addEventListener("pointerup", onPointerUp);
  };

  return (
    <div
      ref={overlayRef}
      data-testid="dsa-node-port-overlay"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 22,
        overflow: "hidden",
      }}
    >
      {/* Live SVG Rubber-Band Arrow while dragging a node port */}
      {dragState && (
        <svg
          width="100%"
          height="100%"
          style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
        >
          <defs>
            <marker
              id="dsa-port-arrowhead"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <path
                d="M0,0.5 L7,3.5 L0,6.5 Z"
                fill={dragState.hoverTargetNodeId ? "#10b981" : "#2563eb"}
              />
            </marker>
          </defs>
          <path
            d={`M ${dragState.startX} ${dragState.startY} Q ${(dragState.startX + dragState.curX) / 2} ${Math.min(dragState.startY, dragState.curY) - 24} ${dragState.curX} ${dragState.curY}`}
            fill="none"
            stroke={dragState.hoverTargetNodeId ? "#10b981" : "#2563eb"}
            strokeWidth="2.2"
            strokeDasharray={dragState.hoverTargetNodeId ? undefined : "5 4"}
            markerEnd="url(#dsa-port-arrowhead)"
          />
        </svg>
      )}

      {/* Draggable Port Handles on the Selected Free-Form Node */}
      {ports.map((port) => {
        const pt = sceneToLocal(port.sceneX, port.sceneY);
        return (
          <button
            key={port.field}
            type="button"
            data-testid={`dsa-port-${port.field}`}
            title={`Drag '${port.field}' onto another node to link, or empty space for null`}
            aria-label={`Drag ${port.field} pointer port`}
            onPointerDown={(e) => handlePortPointerDown(e, port)}
            style={{
              position: "absolute",
              left: `${pt.x}px`,
              top: `${pt.y}px`,
              transform: "translate(-50%, -50%)",
              width: "16px",
              height: "16px",
              borderRadius: "9999px",
              border: "2px solid #ffffff",
              background: "#2563eb",
              color: "#ffffff",
              boxShadow: "0 1px 4px rgba(37, 99, 235, 0.45)",
              fontSize: "8.5px",
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 0,
              pointerEvents: "auto",
              cursor: "grab",
              zIndex: 23,
            }}
          >
            {port.field === "left" || port.field === "right" ? port.label : "•"}
          </button>
        );
      })}
    </div>
  );
};
