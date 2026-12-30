import { useState, useEffect, useRef } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import type { WhiteboardPageActions } from "../../components/whiteboard/WhiteboardPagesBar";
import type { AppExperienceMode } from "../types";

export interface StudioContextMenuState {
  open: boolean;
  clientX: number;
  clientY: number;
  sceneX: number;
  sceneY: number;
  hitElement: ExcalidrawElement | null;
}

export interface UseAppShellStudioStateParams {
  mode: AppExperienceMode;
  standaloneApi: ExcalidrawImperativeAPI | null;
  doc: Document | undefined;
  win: Window | undefined;
}

export function useAppShellStudioState({
  mode,
  standaloneApi,
  doc,
  win,
}: UseAppShellStudioStateParams) {
  const [appTheme, setAppTheme] = useState<"light" | "dark">(() => {
    try {
      const saved =
        win?.localStorage?.getItem("dsa-notebook-theme") ||
        win?.localStorage?.getItem("excalidraw-theme");
      if (saved === "dark" || saved === "light") {
        return saved;
      }
    } catch {}
    return "light";
  });
  const [gridModeEnabled, setGridModeEnabled] = useState<boolean>(false);
  const [objectsSnapModeEnabled, setObjectsSnapModeEnabled] =
    useState<boolean>(true);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] =
    useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [activeCanvasTool, setActiveCanvasTool] = useState<string>("selection");
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [selectedRawElements, setSelectedRawElements] = useState<
    readonly ExcalidrawElement[]
  >([]);
  const [contextMenuState, setContextMenuState] = useState<{
    open: boolean;
    clientX: number;
    clientY: number;
    sceneX: number;
    sceneY: number;
    hitElement: ExcalidrawElement | null;
  }>({
    open: false,
    clientX: 0,
    clientY: 0,
    sceneX: 0,
    sceneY: 0,
    hitElement: null,
  });
  const pageActionsRef = useRef<WhiteboardPageActions | null>(null);
  const lastToolRef = useRef<string>("selection");
  const lastZoomRef = useRef<number>(100);
  const lastSelectedKeyRef = useRef<string>("");

  // Sync theme to document root & localStorage cleanly (no FOUC, full Light/Dark parity)
  useEffect(() => {
    if (!doc) {
      return;
    }
    doc.documentElement.dataset.theme = appTheme;
    doc.documentElement.style.colorScheme = appTheme;
    doc.documentElement.classList.toggle("dark", appTheme === "dark");
    try {
      win?.localStorage?.setItem("dsa-notebook-theme", appTheme);
      win?.localStorage?.setItem("excalidraw-theme", appTheme);
    } catch {}
  }, [appTheme, doc, win]);

  // Subscribe to Excalidraw tool, zoom, and selection changes with equality guards (zero render churn)
  useEffect(() => {
    if (!standaloneApi || mode !== "whiteboard") {
      return;
    }
    const syncState = () => {
      if (standaloneApi.isDestroyed) {
        return;
      }
      const appState = standaloneApi.getAppState?.();
      if (!appState) {
        return;
      }
      const nextTool = appState.activeTool?.type || "selection";
      if (nextTool !== lastToolRef.current) {
        lastToolRef.current = nextTool;
        setActiveCanvasTool(nextTool);
      }
      const nextZoom = Math.round((appState.zoom?.value || 1) * 100);
      if (nextZoom !== lastZoomRef.current) {
        lastZoomRef.current = nextZoom;
        setZoomPercent(nextZoom);
      }
      const selIds = appState.selectedElementIds || {};
      const activeIds = Object.keys(selIds).filter((id) => selIds[id]);
      if (activeIds.length === 0) {
        if (lastSelectedKeyRef.current !== "") {
          lastSelectedKeyRef.current = "";
          setSelectedRawElements([]);
        }
      } else {
        const idSet = new Set(activeIds);
        const matched = standaloneApi
          .getSceneElements()
          .filter((el) => !el.isDeleted && idSet.has(el.id));
        const selKey = matched
          .map((el) => `${el.id}:${el.version}:${el.locked ? 1 : 0}`)
          .sort()
          .join(",");
        if (selKey !== lastSelectedKeyRef.current) {
          lastSelectedKeyRef.current = selKey;
          setSelectedRawElements(matched);
        }
      }
    };
    syncState();
    const unsubChange = standaloneApi.onChange?.(() => syncState());
    const unsubScroll = standaloneApi.onScrollChange?.((_sx, _sy, z) => {
      const nextZoom = Math.round((z?.value || 1) * 100);
      if (nextZoom !== lastZoomRef.current) {
        lastZoomRef.current = nextZoom;
        setZoomPercent(nextZoom);
      }
    });
    return () => {
      if (typeof unsubChange === "function") {
        unsubChange();
      }
      if (typeof unsubScroll === "function") {
        unsubScroll();
      }
    };
  }, [standaloneApi, mode]);

  // Global Command Palette (Ctrl/⌘+K) and Shortcuts (?) listeners
  useEffect(() => {
    if (mode !== "whiteboard" || !doc) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        e.stopPropagation();
        setIsCommandPaletteOpen((v) => !v);
        return;
      }
      if (!mod && !e.altKey && e.key === "?") {
        const target = e.target as HTMLElement | null;
        if (
          target?.closest?.(
            "input, textarea, select, [contenteditable='true'], [role='dialog']",
          )
        ) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        setIsShortcutsOpen(true);
      }
    };
    doc.addEventListener("keydown", onKey, true);
    return () => doc.removeEventListener("keydown", onKey, true);
  }, [mode, doc]);

  return {
    appTheme,
    setAppTheme,
    gridModeEnabled,
    setGridModeEnabled,
    objectsSnapModeEnabled,
    setObjectsSnapModeEnabled,
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    isShortcutsOpen,
    setIsShortcutsOpen,
    activeCanvasTool,
    zoomPercent,
    selectedRawElements,
    contextMenuState,
    setContextMenuState,
    pageActionsRef,
  };
}
