import React, { useState } from "react";

import type {
  ArrayStructure,
  CanvasSelectionTarget,
  DsaHighlightStyle,
  DsaNode,
  DsaNotebookState,
  GraphStructure,
  LinkedListStructure,
  TreeStructure,
} from "../../../../server/dsa/dsaStateModel";
import type { HighlightTargetDescriptor, RunAndCloseFn } from "./types";

export const HIGHLIGHT_SWATCHES: Array<{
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

export const Divider = () => (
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

export const MenuDivider = () => (
  <div
    role="separator"
    style={{
      height: "1px",
      backgroundColor: "#f4f4f5",
      margin: "4px 2px",
    }}
  />
);

export const toolbarBtnStyle = (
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

export const compactInputStyle: React.CSSProperties = {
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

export const popoverCardStyle: React.CSSProperties = {
  padding: "8px 10px",
  borderRadius: "10px",
  border: "1px solid var(--studio-border, #e4e4e7)",
  background: "var(--studio-surface-solid, rgba(255, 255, 255, 0.98))",
  backdropFilter: "blur(10px)",
  boxShadow: "var(--studio-shadow-lg, 0 2px 4px rgba(9, 9, 11, 0.04), 0 10px 28px rgba(9, 9, 11, 0.1))",
  color: "var(--studio-text, #18181b)",
};

export const menuCardStyle: React.CSSProperties = {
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

export const MenuItem: React.FC<MenuItemProps> = ({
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

export function nextAvailablePointerName(state: DsaNotebookState): string {
  const used = new Set(Object.values(state.pointers).map((p) => p.name));
  for (const name of ["i", "j", "k", "low", "mid", "high"]) {
    if (!used.has(name)) return name;
  }
  let idx = used.size + 1;
  while (used.has(`p${idx}`)) idx += 1;
  return `p${idx}`;
}


export function resolveHighlightTarget(params: {
  selectedArray: ArrayStructure | null;
  selectedIndex: number;
  selectedCanvasNode: DsaNode | null;
  selectedLinkedList: LinkedListStructure | null;
  selectedTree: TreeStructure | null;
  selectedGraph: GraphStructure | null;
  primaryTarget: CanvasSelectionTarget | null;
  runAndClose: RunAndCloseFn;
}): HighlightTargetDescriptor | null {
  const {
    selectedArray,
    selectedIndex,
    selectedCanvasNode,
    selectedLinkedList,
    selectedTree,
    selectedGraph,
    primaryTarget,
    runAndClose,
  } = params;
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
}
