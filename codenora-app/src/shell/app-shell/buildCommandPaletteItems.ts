import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { revealNotebookArea } from "../../notebook/notebookLayout";

import type React from "react";
import type { StudioCommandItem } from "../../studio/UnifiedCommandPalette";
import type { useDsaMcpBridge } from "../../dsa-mcp/useDsaMcpBridge";
import type { NotebookRecord } from "../../platform/storage/notebookStore";
import type { NotebookBlockKind } from "../../notebook/notebookTypes";
import type { NotebookTemplateId } from "../../notebook/notebookTemplates";

export interface BuildCommandPaletteItemsParams {
  activeNotebook: NotebookRecord;
  activePageId: string;
  dsaMcpStatus: ReturnType<typeof useDsaMcpBridge>;
  standaloneApi: ExcalidrawImperativeAPI | null;
  insertComponent: ReturnType<typeof useDsaMcpBridge>["executeDsaAction"];
  startWriting: () => void;
  handleInsertNotebookBlock: (
    kind: NotebookBlockKind,
    opts?: { preset?: string },
  ) => void;
  handleInsertNotebookTemplate: (templateId: NotebookTemplateId) => void;
  switchPageRef: React.RefObject<((pageId: string) => void) | null>;
  isOutlineOpen: boolean;
  isPaletteOpen: boolean;
  isVarPanelOpen: boolean;
  appTheme: "light" | "dark";
  setAppTheme: React.Dispatch<React.SetStateAction<"light" | "dark">>;
  gridModeEnabled: boolean;
  setGridModeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  objectsSnapModeEnabled: boolean;
  setObjectsSnapModeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  setIsVarPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsOutlineOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsShortcutsOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export function buildCommandPaletteItems({
  activeNotebook,
  activePageId,
  dsaMcpStatus,
  standaloneApi,
  insertComponent,
  startWriting,
  handleInsertNotebookBlock,
  handleInsertNotebookTemplate,
  switchPageRef,
  isOutlineOpen,
  isPaletteOpen,
  isVarPanelOpen,
  appTheme,
  setAppTheme,
  gridModeEnabled,
  setGridModeEnabled,
  objectsSnapModeEnabled,
  setObjectsSnapModeEnabled,
  setIsVarPanelOpen,
  setIsOutlineOpen,
  setIsPaletteOpen,
  setIsShortcutsOpen,
}: BuildCommandPaletteItemsParams): StudioCommandItem[] {
  const list: StudioCommandItem[] = [
    {
      id: "ins-array",
      label: "Array",
      group: "Insert DSA",
      keywords: "list nums",
      onExecute: () =>
        insertComponent("create_array", {
          values: [2, 7, 11, 15],
          label: "nums",
        }),
    },
    {
      id: "ins-ll",
      label: "Linked list",
      group: "Insert DSA",
      keywords: "node singly",
      onExecute: () =>
        insertComponent("create_linked_list", {
          values: [1, 2, 3, 4],
          label: "list",
        }),
    },
    {
      id: "ins-dll",
      label: "Doubly linked list",
      group: "Insert DSA",
      keywords: "prev next",
      onExecute: () =>
        insertComponent("create_linked_list", {
          values: [1, 2, 3],
          doubly: true,
          label: "dll",
        }),
    },
    {
      id: "ins-stack",
      label: "Stack",
      group: "Insert DSA",
      keywords: "lifo push pop",
      onExecute: () =>
        insertComponent("create_stack", {
          values: [10, 20, 30],
          label: "stack",
        }),
    },
    {
      id: "ins-queue",
      label: "Queue",
      group: "Insert DSA",
      keywords: "fifo bfs",
      onExecute: () =>
        insertComponent("create_queue", {
          values: [10, 20, 30],
          label: "queue",
        }),
    },
    {
      id: "ins-tree",
      label: "Binary tree",
      group: "Insert DSA",
      keywords: "bst root node",
      onExecute: () =>
        insertComponent("create_tree", {
          values: [10, 5, 15, 2, 7],
          label: "tree",
        }),
    },
    {
      id: "ins-graph",
      label: "Graph",
      group: "Insert DSA",
      keywords: "vertex edge bfs dfs",
      onExecute: () =>
        insertComponent("create_graph", {
          nodes: ["A", "B", "C", "D"],
          edges: [
            { from: "A", to: "B" },
            { from: "A", to: "C" },
            { from: "B", to: "D" },
          ],
          label: "graph",
        }),
    },
    {
      id: "ins-dp",
      label: "DP table",
      group: "Insert DSA",
      keywords: "dynamic programming matrix grid",
      onExecute: () =>
        insertComponent("create_dp_table", { rows: 4, cols: 4, label: "dp" }),
    },
    {
      id: "ins-hashmap",
      label: "Hash map",
      group: "Insert DSA",
      keywords: "dict map count",
      onExecute: () =>
        insertComponent("create_hashmap", {
          entries: [
            { key: "a", value: 1 },
            { key: "b", value: 2 },
          ],
          label: "map",
        }),
    },
    {
      id: "pat-two-ptr",
      label: "Pattern: Two pointers",
      group: "Insert DSA",
      keywords: "pattern template",
      onExecute: () =>
        insertComponent("load_pattern", { pattern: "two_pointers" }),
    },
    {
      id: "pat-bsearch",
      label: "Pattern: Binary search",
      group: "Insert DSA",
      keywords: "pattern low mid high",
      onExecute: () =>
        insertComponent("load_pattern", { pattern: "binary_search" }),
    },
    {
      id: "pat-window",
      label: "Pattern: Sliding window",
      group: "Insert DSA",
      keywords: "pattern subarray",
      onExecute: () =>
        insertComponent("load_pattern", { pattern: "sliding_window" }),
    },
    {
      id: "note-write",
      label: "Write note",
      group: "Notes & templates",
      shortcut: "T",
      onExecute: startWriting,
    },
    {
      id: "note-problem",
      label: "Problem statement",
      group: "Notes & templates",
      keywords: "leetcode prompt",
      onExecute: () => handleInsertNotebookBlock("problem"),
    },
    {
      id: "note-code",
      label: "Code block",
      group: "Notes & templates",
      keywords: "python java cpp js",
      onExecute: () => handleInsertNotebookBlock("code"),
    },
    {
      id: "note-section",
      label: "Section frame",
      group: "Notes & templates",
      shortcut: "S",
      keywords: "approach group",
      onExecute: () => handleInsertNotebookBlock("section"),
    },
    {
      id: "note-mistake",
      label: "Mistake note",
      group: "Notes & templates",
      keywords: "bug sticky error",
      onExecute: () =>
        handleInsertNotebookBlock("sticky", { preset: "mistake" }),
    },
    {
      id: "note-checklist",
      label: "Checklist",
      group: "Notes & templates",
      keywords: "todo edge cases",
      onExecute: () => handleInsertNotebookBlock("checklist"),
    },
    {
      id: "tpl-problem",
      label: "Template: Problem sheet",
      group: "Notes & templates",
      onExecute: () => handleInsertNotebookTemplate("problem_sheet"),
    },
  ];
  for (const p of activeNotebook.pages) {
    list.push({
      id: `page-${p.id}`,
      label: `Page: ${p.name}`,
      group: "Navigate",
      meta: p.id === activePageId ? "Current" : "Switch",
      onExecute: () => switchPageRef.current?.(p.id),
    });
  }
  if (standaloneApi && !standaloneApi.isDestroyed) {
    const tool = standaloneApi.getAppState().activeTool;
    list.push(
      {
        id: "canvas-text",
        label: "Canvas text",
        keywords: "label annotate",
        group: "Canvas & app",
        onExecute: () => standaloneApi.setActiveTool({ type: "text" }),
      },
      {
        id: "tool-lock",
        label: tool.locked ? "Unlock drawing tool" : "Lock drawing tool",
        keywords: "repeat shapes",
        group: "Canvas & app",
        onExecute: () => standaloneApi.toggleToolLock(),
      },
    );
    for (const el of standaloneApi.getSceneElements()) {
      if (el.type !== "text" || el.customData?.isDsaMcp || !el.text.trim()) {
        continue;
      }
      list.push({
        id: `canvas-text-${el.id}`,
        label: el.text.trim().slice(0, 90),
        keywords: el.text,
        group: "Navigate",
        meta: "Canvas text",
        onExecute: () =>
          revealNotebookArea(standaloneApi, el, {
            force: true,
            outline: isOutlineOpen,
            panel: isPaletteOpen || isVarPanelOpen,
          }),
      });
    }
  }
  for (const s of Object.values(dsaMcpStatus.dsaState?.structures ?? {})) {
    list.push({
      id: `struct-${s.id}`,
      label: `Focus ${s.label || s.id}`,
      group: "Navigate",
      meta: s.kind.replace("_", " "),
      onExecute: () => {
        if (!standaloneApi) {
          return;
        }
        const els = standaloneApi
          .getSceneElements()
          .filter(
            (el) => !el.isDeleted && el.customData?.dsaStructureId === s.id,
          );
        if (!els.length) {
          return;
        }
        const minX = Math.min(...els.map((e) => e.x));
        const minY = Math.min(...els.map((e) => e.y));
        const maxX = Math.max(...els.map((e) => e.x + e.width));
        const maxY = Math.max(...els.map((e) => e.y + e.height));
        revealNotebookArea(
          standaloneApi,
          {
            x: minX,
            y: minY,
            width: Math.max(40, maxX - minX),
            height: Math.max(40, maxY - minY),
          },
          {
            force: true,
            outline: isOutlineOpen,
            panel: isPaletteOpen || isVarPanelOpen,
          },
        );
      },
    });
  }
  list.push(
    {
      id: "app-theme",
      label:
        appTheme === "dark" ? "Switch to light mode" : "Switch to dark mode",
      group: "Canvas & app",
      keywords: "theme dark light",
      onExecute: () => setAppTheme((t) => (t === "dark" ? "light" : "dark")),
    },
    {
      id: "app-grid",
      label: gridModeEnabled ? "Hide grid" : "Show grid",
      group: "Canvas & app",
      onExecute: () => setGridModeEnabled((g) => !g),
    },
    {
      id: "app-snap",
      label: objectsSnapModeEnabled
        ? "Disable object snapping"
        : "Enable object snapping",
      group: "Canvas & app",
      onExecute: () => setObjectsSnapModeEnabled((s) => !s),
    },
    {
      id: "app-trace",
      label: "Toggle variables & trace panel",
      group: "Canvas & app",
      shortcut: "F",
      onExecute: () => setIsVarPanelOpen((v) => !v),
    },
    {
      id: "app-outline",
      label: "Toggle pages & outline sidebar",
      group: "Canvas & app",
      onExecute: () => setIsOutlineOpen((v) => !v),
    },
    {
      id: "app-insert",
      label: "Toggle insert palette",
      group: "Canvas & app",
      shortcut: "D",
      onExecute: () => setIsPaletteOpen((v) => !v),
    },
    {
      id: "app-shortcuts",
      label: "Keyboard shortcuts",
      group: "Canvas & app",
      shortcut: "?",
      onExecute: () => setIsShortcutsOpen(true),
    },
  );
  return list;
}
