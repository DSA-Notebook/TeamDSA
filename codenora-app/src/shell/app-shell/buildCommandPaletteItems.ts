import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { createPaletteBuilder } from "../../dsa-mcp/component-palette/buildPayload";
import { CATALOG_ITEMS } from "../../dsa-mcp/component-palette/catalog";
import { NOTEBOOK_TEMPLATE_LABELS } from "../../notebook/notebookTemplates";
import {
  notebookBlockLabel,
  notebookBlockSearchText,
  stripInlineMarkdown,
} from "../../notebook/notebookUtils";
import { revealNotebookArea } from "../../notebook/notebookLayout";

import type React from "react";
import type { StudioCommandItem } from "../../studio/UnifiedCommandPalette";
import type { useDsaMcpBridge } from "../../dsa-mcp/useDsaMcpBridge";
import type { NotebookRecord } from "../../platform/storage/notebookStore";
import type {
  NotebookBlock,
  NotebookBlockKind,
} from "../../notebook/notebookTypes";
import type { NotebookTemplateId } from "../../notebook/notebookTemplates";

export interface BuildCommandPaletteItemsParams {
  activeNotebook: NotebookRecord;
  activePageId: string;
  notebookBlocks: readonly NotebookBlock[];
  handleNavigateToBlock: (pageId: string, blockId: string) => void;
  dsaMcpStatus: Pick<ReturnType<typeof useDsaMcpBridge>, "dsaState">;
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
  notebookBlocks,
  handleNavigateToBlock,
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
  const buildPayload = createPaletteBuilder(dsaMcpStatus.dsaState);
  const list: StudioCommandItem[] = CATALOG_ITEMS.map((item) => {
    const payload = buildPayload(item.kind);
    return {
      id: item.kind.startsWith("note_")
        ? item.kind.replace("_", "-")
        : `ins-${item.kind}`,
      label: item.label,
      group: item.category === "notes" ? "Notes & templates" : "Insert DSA",
      keywords: `${item.keywords} ${item.hint}`,
      meta: payload ? item.hint : "Add a structure or node first",
      disabled: !payload,
      shortcut: item.kind === "note_section" ? "S" : undefined,
      onExecute: () => {
        if (!payload) return;
        if (payload.notebookKind) {
          handleInsertNotebookBlock(payload.notebookKind, {
            preset: payload.notebookPreset,
          });
        } else {
          insertComponent(payload.toolName, payload.args);
        }
      },
    };
  });
  list.push({
    id: "note-write",
    label: "Write note",
    group: "Notes & templates",
    shortcut: "T",
    onExecute: startWriting,
  });
  for (const id of Object.keys(
    NOTEBOOK_TEMPLATE_LABELS,
  ) as NotebookTemplateId[]) {
    list.push({
      id: `tpl-${id}`,
      label: `Template: ${NOTEBOOK_TEMPLATE_LABELS[id]}`,
      group: "Notes & templates",
      onExecute: () => handleInsertNotebookTemplate(id),
    });
  }
  for (const p of activeNotebook.pages) {
    list.push({
      id: `page-${p.id}`,
      label: p.name,
      keywords: "page",
      group: "Navigate",
      meta: p.id === activePageId ? "Current page" : "Page",
      onExecute: () => switchPageRef.current?.(p.id),
    });
    const blocks =
      p.id === activePageId ? notebookBlocks : p.notebookBlocks ?? [];
    for (const block of blocks) {
      if (block.kind === "divider" && !block.label) continue;
      const label = notebookBlockLabel(block);
      const kind =
        block.kind === "code"
          ? `${block.language} code`
          : block.kind === "richtext"
          ? "note"
          : block.kind;
      list.push({
        id: `block-${p.id}-${block.id}`,
        label: (block.kind === "code"
          ? label
          : stripInlineMarkdown(label)
        ).slice(0, 90),
        keywords: `${kind} ${notebookBlockSearchText(block)}`,
        group: "Navigate",
        meta: `${kind} · ${p.name}`,
        searchOnly: true,
        onExecute: () => handleNavigateToBlock(p.id, block.id),
      });
    }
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
