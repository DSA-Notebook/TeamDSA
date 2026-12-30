import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  DSA_HIGHLIGHT_MENU_OPTIONS,
  type StudioContextMenuItem,
} from "../../studio/UnifiedContextMenu";

import type React from "react";
import type { useDsaMcpBridge } from "../../dsa-mcp/useDsaMcpBridge";
import type { NotebookBlockKind } from "../../notebook/notebookTypes";
import type { StudioContextMenuState } from "./useAppShellStudioState";

export interface BuildContextMenuItemsParams {
  contextMenuState: StudioContextMenuState;
  dsaMcpStatus: ReturnType<typeof useDsaMcpBridge>;
  standaloneApi: ExcalidrawImperativeAPI | null;
  handleInsertNotebookBlock: (
    kind: NotebookBlockKind,
    opts?: {
      preset?: string;
      dropClientPoint?: { clientX: number; clientY: number };
    },
  ) => void;
  insertComponent: ReturnType<typeof useDsaMcpBridge>["executeDsaAction"];
  gridModeEnabled: boolean;
  setGridModeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  appTheme: "light" | "dark";
  setAppTheme: React.Dispatch<React.SetStateAction<"light" | "dark">>;
}

export function buildContextMenuItems({
  contextMenuState,
  dsaMcpStatus,
  standaloneApi,
  handleInsertNotebookBlock,
  insertComponent,
  gridModeEnabled,
  setGridModeEnabled,
  appTheme,
  setAppTheme,
}: BuildContextMenuItemsParams): StudioContextMenuItem[] {
  if (!contextMenuState.open) {
    return [];
  }
  const hit = contextMenuState.hitElement;
  const items: StudioContextMenuItem[] = [];
  if (hit?.customData?.isDsaMcp) {
    const sid = hit.customData.dsaStructureId as string | undefined;
    const arrIdx = hit.customData.dsaIndex as number | undefined;
    const dsaNodeId = hit.customData.dsaNodeId as string | undefined;
    const varName = hit.customData.dsaVariableName as string | undefined;
    if (sid) {
      items.push({
        id: "dsa-add-pointer",
        label: "Attach pointer",
        onSelect: () => {
          const used = new Set(
            Object.values(dsaMcpStatus.dsaState?.pointers ?? {}).map(
              (p) => p.name,
            ),
          );
          const name =
            ["i", "j", "k", "low", "mid", "high"].find((n) => !used.has(n)) ??
            `p${used.size + 1}`;
          dsaMcpStatus.executeDsaAction("create_pointer", {
            name,
            structureId: sid,
            index: typeof arrIdx === "number" ? arrIdx : 0,
          });
        },
      });
      items.push({
        id: "dsa-duplicate",
        label: "Duplicate structure",
        onSelect: () =>
          dsaMcpStatus.executeDsaAction("duplicate_structure", {
            structureId: sid,
          }),
      });
      if (typeof arrIdx === "number") {
        DSA_HIGHLIGHT_MENU_OPTIONS.forEach((h, i) => {
          items.push({
            id: `dsa-hl-${h.style}`,
            label: h.label,
            dotColor: h.color,
            separatorBefore: i === 0,
            sectionLabel: i === 0 ? "Highlight" : undefined,
            onSelect: () =>
              dsaMcpStatus.executeDsaAction("highlight_elements", {
                arrayId: sid,
                indices: [arrIdx],
                style: h.style,
              }),
          });
        });
      }
      items.push({
        id: "dsa-delete",
        label: "Delete structure",
        danger: true,
        separatorBefore: true,
        onSelect: () =>
          dsaMcpStatus.executeDsaAction("remove_structure", {
            structureId: sid,
          }),
      });
    } else if (dsaNodeId) {
      items.push({
        id: "dsa-node-dup",
        label: "Duplicate node",
        onSelect: () =>
          dsaMcpStatus.executeDsaAction("duplicate_node", {
            nodeId: dsaNodeId,
          }),
      });
      items.push({
        id: "dsa-node-del",
        label: "Delete node",
        danger: true,
        separatorBefore: true,
        onSelect: () =>
          dsaMcpStatus.executeDsaAction("remove_node", { nodeId: dsaNodeId }),
      });
    } else if (varName) {
      items.push({
        id: "dsa-var-del",
        label: `Delete variable ${varName}`,
        danger: true,
        onSelect: () =>
          dsaMcpStatus.executeDsaAction("remove_variable", { name: varName }),
      });
    }
    return items;
  }
  if (hit && standaloneApi && !standaloneApi.isDestroyed) {
    const run = standaloneApi.executeCanvasAction;
    const ids = standaloneApi.getAppState().selectedElementIds;
    const selection = standaloneApi
      .getSceneElements()
      .filter((el) => ids[el.id]);
    if (selection.some((el) => el.customData?.isDsaMcp)) {
      return [];
    }
    const commands: StudioContextMenuItem[] = [
      { id: "shape-copy", label: "Copy", onSelect: () => run("copy") },
      { id: "shape-cut", label: "Cut", onSelect: () => run("cut") },
      { id: "shape-paste", label: "Paste", onSelect: () => run("paste") },
      {
        id: "shape-png",
        label: "Copy as PNG",
        onSelect: () => run("copyAsPng"),
      },
      {
        id: "shape-svg",
        label: "Copy as SVG",
        onSelect: () => run("copyAsSvg"),
      },
    ];
    if (selection.some((el) => el.groupIds.length)) {
      commands.push({
        id: "shape-ungroup",
        label: "Ungroup",
        onSelect: () => run("ungroup"),
      });
    } else if (selection.length > 1) {
      commands.push({
        id: "shape-group",
        label: "Group",
        onSelect: () => run("group"),
      });
    }
    return [
      ...commands,
      {
        id: "shape-duplicate",
        label: "Duplicate",
        shortcut: "⌘D",
        onSelect: () => run("duplicateSelection"),
      },
      {
        id: "shape-front",
        label: "Bring to front",
        separatorBefore: true,
        onSelect: () => run("bringToFront"),
      },
      {
        id: "shape-back",
        label: "Send to back",
        onSelect: () => run("sendToBack"),
      },
      {
        id: "shape-lock",
        label: hit.locked ? "Unlock" : "Lock",
        onSelect: () => run("toggleElementLock"),
      },
      {
        id: "shape-delete",
        label: "Delete",
        shortcut: "Del",
        danger: true,
        separatorBefore: true,
        onSelect: () => run("deleteSelectedElements"),
      },
    ];
  }
  return [
    {
      id: "canvas-paste",
      label: "Paste",
      onSelect: () => standaloneApi?.executeCanvasAction("paste"),
    },
    {
      id: "canvas-write",
      label: "Write note here",
      shortcut: "T",
      onSelect: () =>
        handleInsertNotebookBlock("richtext", {
          preset: "write",
          dropClientPoint: {
            clientX: contextMenuState.clientX,
            clientY: contextMenuState.clientY,
          },
        }),
    },
    {
      id: "canvas-array",
      label: "Insert array here",
      onSelect: () =>
        insertComponent(
          "create_array",
          { values: [1, 2, 3, 4, 5], label: "nums" },
          {
            clientX: contextMenuState.clientX,
            clientY: contextMenuState.clientY,
          },
        ),
    },
    {
      id: "canvas-code",
      label: "Insert code block here",
      onSelect: () =>
        handleInsertNotebookBlock("code", {
          dropClientPoint: {
            clientX: contextMenuState.clientX,
            clientY: contextMenuState.clientY,
          },
        }),
    },
    {
      id: "canvas-section",
      label: "Add section here",
      shortcut: "S",
      onSelect: () =>
        handleInsertNotebookBlock("section", {
          dropClientPoint: {
            clientX: contextMenuState.clientX,
            clientY: contextMenuState.clientY,
          },
        }),
    },
    {
      id: "canvas-grid",
      label: gridModeEnabled ? "Hide grid" : "Show grid",
      separatorBefore: true,
      onSelect: () => setGridModeEnabled((g) => !g),
    },
    {
      id: "canvas-theme",
      label: appTheme === "dark" ? "Light mode" : "Dark mode",
      onSelect: () => setAppTheme((t) => (t === "dark" ? "light" : "dark")),
    },
  ];
}
