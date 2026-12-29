import type { AppState } from "@excalidraw/excalidraw/types";
import type { NotebookPageRecord } from "../platform/storage/notebookStore";
import {useWorkspaceTools} from "../notebook/useWorkspaceTools";
import {useUnifiedHistory} from "../notebook/useUnifiedHistory";
import {captureInput,syncProblem} from "../notebook/approaches";
import {defaultPreferences, type StudentPreferences} from "../../../server/dsa/studentPreferences";
/**
 * SMART ZERO Platform — Master App Shell & Dual-Experience Router
 * Feature F-20: Unified App Shell & Routing
 * Feature F-29: Dual-Experience Live State Bridge
 */

import "./NotebookLayout.scss";
import "./UnifiedStudio.scss";
import React, { useState, useEffect, useRef, useMemo } from "react";
import type { AppExperienceMode, AppUserProfile, AppShellProps } from "./types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import { TeacherStudio } from "../teacher/TeacherStudio";
import { StudentSpace } from "../student/StudentSpace";
import { SharedWhiteboardCanvas } from "../components/whiteboard/SharedWhiteboardCanvas";
import {
  WhiteboardPagesBar,
  type WhiteboardPageActions,
} from "../components/whiteboard/WhiteboardPagesBar";
import { NotebookWorkspaceBar } from "../components/whiteboard/NotebookWorkspaceBar";
import { UnifiedBottomDock } from "../studio/UnifiedBottomDock";
import { UnifiedCornerControls } from "../studio/UnifiedCornerControls";
import { UnifiedShapeStyleBar } from "../studio/UnifiedShapeStyleBar";
import {
  UnifiedContextMenu,
  DSA_HIGHLIGHT_MENU_OPTIONS,
  type StudioContextMenuItem,
} from "../studio/UnifiedContextMenu";
import {
  UnifiedCommandPalette,
  type StudioCommandItem,
} from "../studio/UnifiedCommandPalette";
import { UnifiedShortcutsModal } from "../studio/UnifiedShortcutsModal";
import { DsaInlineValueEditOverlay } from "../dsa-mcp/DsaInlineValueEditOverlay";
import { newElementWith } from "@excalidraw/element";
import { AuthPortal } from "../platform/auth/AuthPortal";
import { SmartZeroProfileDropdown } from "../platform/auth/SmartZeroProfileDropdown";
import { usePlatformAuth } from "../platform/context/PlatformAuthContext";
import { useRouter } from "../platform/router/useRouter";
import { resolveDomOwnership } from "../platform/utils/domOwnership";
import { useGlobalHeadingChoreography } from "../platform/motion/headingChoreography";
import { SZ_LAYERS } from "../platform/constants/layers";
import { SZ_GLASS } from "../platform/constants/liquidGlass";
import {
  type NotebookRecord,
  NOTEBOOKS_STORAGE_KEY,
  loadAllNotebooks,
  saveAllNotebooks,
  listNotebooksForOwner,
  listGuestNotebooks,
  getActiveNotebookId,
  getNotebookById,
  setActiveNotebookId,
  createNotebook,
  renameNotebook,
  deleteNotebook,
  syncNotebookPages,
  associateGuestNotebooksWithUser,
  exportNotebookJsonPayload,
} from "../platform/storage/notebookStore";
import { HomePage } from "./HomePage";
import { SmartZeroMark } from "../../components/SmartZeroLogo";
import {
  IconTeacher,
  IconStudent,
  IconWhiteboard,
  IconKey,
} from "../components/icons/PlatformIcons";
import { CaptureUpdateAction } from "@excalidraw/element";
import { SmartZeroModal } from "../platform/ui/SmartZeroModal";
import { DsaStateEngine, type DsaNotebookState, type DsaPatternId } from "../../../server/dsa/dsaStateModel";
import { useDsaMcpBridge } from "../dsa-mcp/useDsaMcpBridge";
import { McpStatusWidget } from "../dsa-mcp/McpStatusWidget";
import {
  DsaComponentPalette,
  DSA_COMPONENT_DRAG_MIME,
  type PaletteDragPayload,
} from "../dsa-mcp/DsaComponentPalette";
import { lessonArea, linkedCodeArea, type LessonLayout } from "../notebook/lessonLayout";
import { LearningSessionCard } from "../dsa-mcp/LearningSessionCard";
import { DsaContextualToolbar } from "../dsa-mcp/DsaContextualToolbar";
import { DsaDeveloperInspector } from "../dsa-mcp/DsaDeveloperInspector";
import { DsaVariablePointerPanel } from "../dsa-mcp/DsaVariablePointerPanel";
import { DsaNodePortOverlay } from "../dsa-mcp/DsaNodePortOverlay";
import { DsaInlineTitleRenameOverlay } from "../dsa-mcp/DsaInlineTitleRenameOverlay";
import { blockBounds, pageBounds, revealNotebookArea } from "../notebook/notebookLayout";
import { NotebookIcon } from "../notebook/NotebookIcon";
import { NotebookCanvasLayer } from "../notebook/NotebookCanvasLayer";
import { NotebookOutlineSidebar } from "../notebook/NotebookOutlineSidebar";
import type {
  NotebookBlock,
  NotebookBlockKind,
  ProblemBlock,
  SectionBlock,
} from "../notebook/notebookTypes";
import { PROBLEM_DIFFICULTY_META } from "../notebook/notebookTypes";
import {
  createNotebookBlock,
  isBlockInsideSection,
  maskApproaches,
} from "../notebook/notebookUtils";
import {
  buildNotebookTemplate,
  NOTEBOOK_TEMPLATE_LABELS,
  type NotebookTemplateId,
} from "../notebook/notebookTemplates";
import { RichTextRenderer } from "../notebook/RichTextRenderer";
import type { AddPageOptions } from "../components/whiteboard/WhiteboardPagesBar";

import { openLibrary } from "../platform/storage/notebookDatabase";

export const AppShell: React.FC<AppShellProps> = (props) => {
  const { win } = resolveDomOwnership(null, props.ownerDocument, props.ownerWindow);
  const [ready, setReady] = useState<"loading" | "ready" | "error">(() => {
    return win ? "loading" : "ready";
  });
  useEffect(() => {
    if (!win || ready !== "loading") return;
    let live = true;
    openLibrary(win, NOTEBOOKS_STORAGE_KEY).then(
      () => { if (live) setReady("ready"); },
      () => { if (live) setReady("error"); },
    );
    return () => { live = false; };
  }, [win, ready]);
  if (ready === "error") return <div role="alert">Could not open your notebooks. Check browser storage and reload. Existing data has been preserved.</div>;
  if (ready === "loading") return <div role="status">Opening notebooks…</div>;
  return <NotebookShell {...props} />;
};

const NotebookShell: React.FC<AppShellProps> = ({
  initialMode,
  initialRoomCode,
  currentUser,
  apiBaseUrl = "",
  wsBaseUrl,
  className = "",
  ownerDocument,
  ownerWindow,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const profileAnchorRef = useRef<HTMLDivElement>(null);
  const { doc, win } = resolveDomOwnership(containerRef.current, ownerDocument, ownerWindow);
  useGlobalHeadingChoreography(containerRef);

  const auth = usePlatformAuth();
  const router = useRouter();

  // Resolve active user: prop takes precedence if explicitly passed (including null)
  const effectiveUser: AppUserProfile | null = useMemo(() => {
    if (currentUser !== undefined) {
      return currentUser;
    }
    if (auth?.user) {
      return {
        id: auth.user.id,
        name: auth.user.name,
        email: auth.user.email,
        role: auth.user.role,
        token: auth.token || undefined,
        isGuest: auth.user.isGuest,
      };
    }
    return null;
  }, [currentUser, auth?.user, auth?.token]);

  // Direct join code detection from path (/join/:code) or query (?code=... or ?room=...)
  const directJoinCodeFromUrl = useMemo(() => {
    const currentPath = router?.pathname || win?.location?.pathname || "";
    const joinMatch = currentPath.match(/^\/join\/([^/?#]+)/i);
    if (joinMatch) {
      const raw = joinMatch[1].toUpperCase().replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, "");
      return raw.length > 3 ? `${raw.slice(0, 3)}-${raw.slice(3, 6)}` : raw;
    }

    const currentSearch = router?.search || win?.location?.search || "";
    if (currentSearch) {
      const params = new URLSearchParams(currentSearch);
      const code = params.get("code") || params.get("room");
      if (code) {
        const raw = code.toUpperCase().replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, "");
        return raw.length > 3 ? `${raw.slice(0, 3)}-${raw.slice(3, 6)}` : raw;
      }
    }
    return "";
  }, [router?.pathname, router?.search, win]);

  // Mode state: sync with path, prop, query, or user role
  const [mode, setMode] = useState<AppExperienceMode>(() => {
    if (initialMode) return initialMode;

    const currentPath = router?.pathname || win?.location?.pathname || "";
    if (currentPath.startsWith("/join/")) return "student";
    if (currentPath.startsWith("/teacher")) return "teacher";
    if (currentPath.startsWith("/student")) return "student";
    if (currentPath === "/classroom" || currentPath === "/library") return "home";
    if (currentPath === "/whiteboard") return "whiteboard";

    const currentSearch = router?.search || win?.location?.search || "";
    if (currentSearch) {
      const params = new URLSearchParams(currentSearch);
      const urlMode = params.get("mode") as AppExperienceMode;
      if (urlMode === "home" || urlMode === "teacher" || urlMode === "student" || urlMode === "whiteboard") {
        return urlMode;
      }
      if (params.get("code") || params.get("room")) {
        return "student";
      }
      if (params.get("notebook")) {
        return "whiteboard";
      }
    }

    if (currentUser?.role === "student") return "student";
    if (currentUser?.role === "teacher" || currentUser?.role === "admin") return "teacher";
    return "whiteboard";
  });

  const [roomCodeToJoin, setRoomCodeToJoin] = useState<string>(() => {
    if (initialRoomCode) return initialRoomCode;
    return directJoinCodeFromUrl || "";
  });

  const [isQuickJoinOpen, setIsQuickJoinOpen] = useState<boolean>(false);
  const [quickJoinInput, setQuickJoinInput] = useState<string>("");
  const [isProfileOpen, setIsProfileOpen] = useState<boolean>(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState<boolean>(false);
  const [isMcpModalOpen, setIsMcpModalOpen] = useState<boolean>(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState<boolean>(false);
  const [codeRequest, setCodeRequest] = useState(0);
  const [isVarPanelOpen, setIsVarPanelOpen] = useState<boolean>(false);
  const [isOutlineOpen, setIsOutlineOpen] = useState<boolean>(false);
  const [isPinnedProblemExpanded, setIsPinnedProblemExpanded] = useState<boolean>(false);
  const pendingFocusBlockIdRef = useRef<string | null>(null);
  const [isDevInspectorOpen, setIsDevInspectorOpen] = useState<boolean>(false);
  const [isLessonDismissed, setIsLessonDismissed] = useState<boolean>(false);
  const [lessonOffscreen, setLessonOffscreen] = useState(false);
  const lastLessonSigRef = useRef<string | null>(null);
  const [authModalRole, setAuthModalRole] = useState<"teacher" | "student" | "personal" | undefined>(undefined);
  const [standaloneApi, setStandaloneApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [guestAssociationBannerDismissed, setGuestAssociationBannerDismissed] = useState<boolean>(false);
  const [notebooksVersion, setNotebooksVersion] = useState<number>(0);

  // Unified Studio state: theme, grid, snap, command palette, shortcuts, context menu, live tool/zoom/selection
  const [appTheme, setAppTheme] = useState<"light" | "dark">(() => {
    try {
      const saved =
        win?.localStorage?.getItem("dsa-notebook-theme") ||
        win?.localStorage?.getItem("excalidraw-theme");
      if (saved === "dark" || saved === "light") return saved;
    } catch {}
    return "light";
  });
  const [gridModeEnabled, setGridModeEnabled] = useState<boolean>(false);
  const [objectsSnapModeEnabled, setObjectsSnapModeEnabled] = useState<boolean>(true);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [activeCanvasTool, setActiveCanvasTool] = useState<string>("selection");
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [selectedRawElements, setSelectedRawElements] = useState<readonly ExcalidrawElement[]>([]);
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
    if (!doc) return;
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
    if (!standaloneApi || mode !== "whiteboard") return;
    const syncState = () => {
      if (standaloneApi.isDestroyed) return;
      const appState = standaloneApi.getAppState?.();
      if (!appState) return;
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
      if (typeof unsubChange === "function") unsubChange();
      if (typeof unsubScroll === "function") unsubScroll();
    };
  }, [standaloneApi, mode]);

  // Global Command Palette (Ctrl/⌘+K) and Shortcuts (?) listeners
  useEffect(() => {
    if (mode !== "whiteboard" || !doc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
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
        setIsShortcutsOpen(true);
      }
    };
    doc.addEventListener("keydown", onKey, true);
    return () => doc.removeEventListener("keydown", onKey, true);
  }, [mode, doc]);

  // Active multi-notebook state (auto-creates Notebook 1 when entering whiteboard directly)
  const [activeNotebook, setActiveNotebook] = useState<NotebookRecord | null>(() => {
    const activeId = getActiveNotebookId(win);
    if (activeId) {
      const existing = getNotebookById(activeId, win);
      if (existing) return existing;
    }
    const list = listNotebooksForOwner(effectiveUser?.id, win);
    if (list[0]) {
      setActiveNotebookId(list[0].id, win);
      return list[0];
    }
    if (mode === "whiteboard") {
      return createNotebook({ ownerId: effectiveUser?.id }, win);
    }
    return null;
  });

  const recentNotebooks = useMemo(
    () => listNotebooksForOwner(effectiveUser?.id, win),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [effectiveUser?.id, win, activeNotebook?.id, activeNotebook?.updatedAt, notebooksVersion],
  );

  const pendingGuestNotebooksCount = useMemo(() => {
    if (!effectiveUser?.id || effectiveUser.isGuest) return 0;
    return listGuestNotebooks(win).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveUser?.id, effectiveUser?.isGuest, win, activeNotebook?.updatedAt, notebooksVersion]);

  // Keep roomCodeToJoin updated if URL route changes
  useEffect(() => {
    if (directJoinCodeFromUrl && !roomCodeToJoin) {
      setRoomCodeToJoin(directJoinCodeFromUrl);
      setMode("student");
    }
  }, [directJoinCodeFromUrl, roomCodeToJoin]);

  // Listen to router pathname and search changes
  useEffect(() => {
    const p = router?.pathname || "";
    if (p.startsWith("/join/")) {
      setMode("student");
    } else if (p.startsWith("/teacher")) {
      setMode("teacher");
    } else if (p.startsWith("/student")) {
      setMode("student");
    } else if (p === "/classroom" || p === "/library") {
      setMode("home");
    } else if (p === "/whiteboard") {
      setMode("whiteboard");
    } else if (p === "/" || p === "") {
      const currentSearch = router?.search || win?.location?.search || "";
      if (currentSearch) {
        const params = new URLSearchParams(currentSearch);
        const urlMode = params.get("mode") as AppExperienceMode;
        if (urlMode === "home" || urlMode === "teacher" || urlMode === "student" || urlMode === "whiteboard") {
          setMode(urlMode);
          return;
        }
        if (params.get("code") || params.get("room")) {
          setMode("student");
          return;
        }
        if (params.get("notebook")) {
          const nbId = params.get("notebook");
          if (nbId) {
            const found = getNotebookById(nbId, win);
            if (found) setActiveNotebook(found);
          }
          setMode("whiteboard");
          return;
        }
      }
      if (initialMode) {
        setMode(initialMode);
        return;
      }
      if (currentUser?.role === "student") {
        setMode("student");
        return;
      }
      setMode("whiteboard");
    }
  }, [router?.pathname, router?.search, initialMode, win, currentUser?.role]);

  // Update browser URL query without full reloading for backward compatibility
  useEffect(() => {
    if (win && win.location && win.history?.replaceState) {
      try {
        const url = new URL(win.location.href);
        if (
          !url.pathname.startsWith("/join/") &&
          !url.pathname.startsWith("/teacher") &&
          !url.pathname.startsWith("/student") &&
          url.pathname !== "/classroom" &&
          url.pathname !== "/library" &&
          url.pathname !== "/whiteboard" &&
          mode !== "whiteboard"
        ) {
          url.searchParams.set("mode", mode);
          win.history.replaceState({}, "", url.toString());
        }
      } catch {}
    }
  }, [mode, win]);

  const handleSwitchMode = (newMode: AppExperienceMode) => {
    setMode(newMode);
    if (router?.navigate) {
      if (newMode === "home") router.navigate("/classroom");
      else if (newMode === "teacher") router.navigate("/teacher");
      else if (newMode === "student") router.navigate("/student");
      else if (newMode === "whiteboard") router.navigate("/");
    }
  };

  const handleCreateNotebookAndOpen = () => {
    const created = createNotebook(
      {
        ownerId: effectiveUser?.id,
      },
      win,
    );
    setActiveNotebook(created);
    setNotebooksVersion((v) => v + 1);
    handleSwitchMode("whiteboard");
  };

  const handleResumeNotebook = (notebookId: string) => {
    const found = getNotebookById(notebookId, win);
    if (found) {
      setActiveNotebookId(found.id, win);
      setActiveNotebook(found);
    }
    handleSwitchMode("whiteboard");
  };

  const handleRenameHomeNotebook = (notebookId: string, newTitle: string) => {
    const updated = renameNotebook(notebookId, newTitle, win);
    if (updated && activeNotebook?.id === notebookId) {
      setActiveNotebook(updated);
    }
    setNotebooksVersion((v) => v + 1);
  };

  const handleDeleteHomeNotebook = (notebookId: string) => {
    const remaining = deleteNotebook(notebookId, win);
    if (activeNotebook?.id === notebookId) {
      setActiveNotebook(remaining[0] || null);
    }
    setNotebooksVersion((v) => v + 1);
  };

  const handleDownloadHomeNotebook = (nb: NotebookRecord) => {
    if (!doc) return;
    const json = exportNotebookJsonPayload(nb);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = doc.createElement("a");
    a.href = url;
    a.download = `${nb.title.replace(/[^a-z0-9-_]+/gi, "_") || "notebook"}.excalidraw`;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleShareHomeNotebook = async (nb: NotebookRecord): Promise<string | null> => {
    const shareUrl = win?.location
      ? `${win.location.origin}/whiteboard?notebook=${encodeURIComponent(nb.id)}`
      : `/whiteboard?notebook=${encodeURIComponent(nb.id)}`;
    try {
      if (win?.navigator?.clipboard?.writeText) {
        await win.navigator.clipboard.writeText(shareUrl);
        return shareUrl;
      }
    } catch {}
    handleDownloadHomeNotebook(nb);
    return null;
  };

  const activeNotebookRef = useRef<NotebookRecord | null>(activeNotebook);
  useEffect(() => {
    activeNotebookRef.current = activeNotebook;
  }, [activeNotebook]);

  // Ensure an active notebook exists whenever entering whiteboard directly
  useEffect(() => {
    if (mode === "whiteboard" && !activeNotebookRef.current) {
      const created = createNotebook({ ownerId: effectiveUser?.id }, win);
      activeNotebookRef.current = created;
      setActiveNotebook(created);
      setNotebooksVersion((v) => v + 1);
    }
  }, [mode, effectiveUser?.id, win]);

  const initialNotebookElements = useMemo(() => {
    if (!activeNotebook) return [];
    const page =
      activeNotebook.pages.find((p) => p.id === activeNotebook.activePageId) ||
      activeNotebook.pages[0];
    return page?.elements || [];
    // Only recompute when switching to a different notebook
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNotebook?.id]);

  const managerRef = useRef<() => void>(null);
  const addPageRef = useRef<(input?: DsaNotebookState | AddPageOptions) => void>(null);
  const switchPageRef = useRef<(pageId: string) => void>(null);
  const currentPage = activeNotebook?.pages.find((p) => p.id === activeNotebook.activePageId)
    ?? activeNotebook?.pages[0];
  const activePageId = currentPage?.id ?? "page-1";
  const preferences = activeNotebook?.preferences ?? defaultPreferences;
  const visitedPage = useRef("");
  const visitKey = mode==="whiteboard" && activeNotebook ? activeNotebook.id+"/"+activePageId : "";
  // Mask on the first render too. A learner should never glimpse the answer
  // while a restored page is being synchronized with the bridge.
  const originalBlocks = currentPage?.notebookBlocks ?? [];
  const notebookBlocks = visitKey && visitedPage.current !== visitKey && preferences.hideSolutionsOnRevisit
    ? maskApproaches(originalBlocks)
    : originalBlocks;

  const persistNotebookBlocks = React.useCallback(
    (nextBlocks: NotebookBlock[]) => {
      const current = activeNotebookRef.current;
      if (!current) return;
      const targetPageId = current.activePageId || current.pages[0]?.id;
      const now = Date.now();
      const updatedPages = syncProblem(current.pages.map((p) =>
        p.id === targetPageId ? { ...p, notebookBlocks: nextBlocks, updatedAt: now } : p,
      ),targetPageId);
      const updatedNb: NotebookRecord = {
        ...current,
        pages: updatedPages,
        updatedAt: now,
      };
      activeNotebookRef.current = updatedNb;
      setActiveNotebook(updatedNb);
      syncNotebookPages(current.id, updatedPages, targetPageId, win);
    },
    [win],
  );

  const savePreferences = (preferences:StudentPreferences) => {
    const current = activeNotebookRef.current;
    if (!current) return;
    const updated={...current, preferences, updatedAt:Date.now()};
    saveAllNotebooks(loadAllNotebooks(win).map(n=>n.id===current.id?updated:n),win);
    activeNotebookRef.current=updated;
    setActiveNotebook(updated);
  };
  const applyHistoryDsaRef = useRef<
    ((state: DsaNotebookState, layout?: Record<string, { originX: number; originY: number }>) => void) | null
  >(null);
  const syncNotebookBlocksRef = useRef<((blocks: NotebookBlock[]) => void) | null>(null);
  const unifiedHistory = useUnifiedHistory({
    scopeKey: `${activeNotebook?.id || "default"}::${activePageId}`,
    excalidrawAPI: standaloneApi,
    applyDsa: (state, layout) => applyHistoryDsaRef.current?.(state, layout),
    applyBlocks: (blocks) => {
      persistNotebookBlocks(blocks);
      syncNotebookBlocksRef.current?.(blocks);
    },
  });
  const dsaMcpStatus = useDsaMcpBridge({
    preferences,
    excalidrawAPI: standaloneApi,
    notebookId: activeNotebook?.id || "default",
    notebookTitle: activeNotebook?.title || "DSA Notebook",
    pageId: activePageId,
    initialState: currentPage?.dsaState,
    initialLearningSession: currentPage?.learningSession,
    initialNotebookBlocks: currentPage?.notebookBlocks,
    onRemoteNotebookBlocks: persistNotebookBlocks,
    onHistoryRecord: unifiedHistory.recordDsa,
    onHistoryClear: unifiedHistory.clear,
    ownerDocument: doc,
    lessonLayout: currentPage?.lessonLayout,
    pageElements: currentPage?.elements,
    pageView: currentPage?.appState,
    ownerWindow: win,
    enabled: mode === "whiteboard",
  });

  const notice = dsaMcpStatus.batchNotice;
  const undoView = useRef<{
    id: string;
    view: Pick<AppState, "scrollX" | "scrollY" | "zoom">;
    input?: NotebookPageRecord["initialInput"];
    layout?: LessonLayout;
  } | null>(null);
  useEffect(() => {
    if (!notice || !standaloneApi || !win) return;
    if (notice.error || notice.tool === "undo_ai_batch") {
      const previous = undoView.current;
      if (!notice.error && previous?.id === notice.id) {
        standaloneApi.setViewport(null);
        standaloneApi.updateScene({ appState: previous.view });
        const current = activeNotebookRef.current;
        if (current) {
          const pages = current.pages.map((page) =>
            page.id === activePageId
              ? {
                  ...page,
                  initialInput: previous.input,
                  lessonLayout: previous.layout,
                }
              : page,
          );
          activeNotebookRef.current = { ...current, pages };
          setActiveNotebook(activeNotebookRef.current);
          syncNotebookPages(current.id, pages, activePageId, win);
        }
      }
      const timer = win.setTimeout(
        dsaMcpStatus.dismissBatch,
        notice.error ? 5000 : 2200,
      );
      return () => win.clearTimeout(timer);
    }
    const { scrollX, scrollY, zoom } = standaloneApi.getAppState();
    undoView.current = {
      id: notice.id,
      view: { scrollX, scrollY, zoom },
      input: currentPage?.initialInput,
      layout: currentPage?.lessonLayout,
    };
    if (
      notebookBlocks.length &&
      (notice.tool === "organize_workspace" || !dsaMcpStatus.learningSession)
    ) {
      const start =
        notice.tool === "organize_workspace"
          ? 0
          : notebookBlocks.map((b) => b.kind).lastIndexOf("heading");
      revealNotebookArea(
        standaloneApi,
        pageBounds(
          notebookBlocks.slice(Math.max(0, start)),
          standaloneApi.getAppState().width,
        ),
        { force: true },
      );
    }
  }, [notice, standaloneApi, win]);

  const insertComponent: typeof dsaMcpStatus.executeDsaAction = (tool, args, point) => {
    // Clear any raw Excalidraw shape selection so UnifiedShapeStyleBar dismisses immediately
    if (standaloneApi && !standaloneApi.isDestroyed) {
      const sel = standaloneApi.getAppState?.()?.selectedElementIds;
      if (sel && Object.values(sel).some(Boolean)) {
        standaloneApi.updateScene({ appState: { selectedElementIds: {} } });
      }
    }
    if (tool === "load_pattern" && activeNotebook && addPageRef.current &&
        (notebookBlocks.length || standaloneApi?.getSceneElements().length || (dsaMcpStatus.dsaState?.version ?? 1) > 1)) {
      try {
        const starter = new DsaStateEngine(activeNotebook.id, activePageId);
        starter.loadPattern({ pattern: args.pattern as DsaPatternId });
        addPageRef.current(starter.getSnapshot());
        return { ok: true };
      } catch (err) {
        return { ok: false, error: String(err) };
      }
    }
    return dsaMcpStatus.executeDsaAction(tool, args, point);
  };

  useEffect(() => {
    const state = dsaMcpStatus.dsaState;
    const current = activeNotebookRef.current;
    if (!state || !current || state.notebookId !== current.id ||
        state.pageId !== current.activePageId) return;
    const pages = current.pages.map((page) => page.id === state.pageId
      ? { ...page, dsaState: state,initialInput:page.problemGroupId&&page.initialInput?page.initialInput:captureInput(page.initialInput,state) } : page);
    activeNotebookRef.current = { ...current, pages };
    syncNotebookPages(current.id, pages, current.activePageId, win);
  }, [dsaMcpStatus.dsaState, win]);

  // Persist unified checkpoint timeline (learningSession) per page across reloads
  useEffect(() => {
    const current = activeNotebookRef.current;
    if (!current) return;
    const targetPageId = current.activePageId || current.pages[0]?.id;
    const sess = dsaMcpStatus.learningSession;
    if (dsaMcpStatus.dsaState?.pageId !== targetPageId || dsaMcpStatus.dsaState.notebookId !== current.id) return;
    const existing = current.pages.find((p) => p.id === targetPageId);
    if (!existing) return;
    if (existing.learningSession === sess) return;
    if (!sess && !existing.learningSession) return;
    const pages = current.pages.map((page) =>
      page.id === targetPageId
        ? { ...page, learningSession: sess, updatedAt: Date.now() }
        : page,
    );
    activeNotebookRef.current = { ...current, pages };
    syncNotebookPages(current.id, pages, targetPageId, win);
  }, [dsaMcpStatus.learningSession, activePageId, win]);

  const layout = currentPage?.lessonLayout;
  const attached = layout?.placement === "attached" && !layout.minimized;
  const showOnCanvas = !layout || attached;
  const saveLessonLayout = React.useCallback((next: LessonLayout) => {
    const current = activeNotebookRef.current;
    if (!current || current.activePageId !== activePageId) return;
    const pages = current.pages.map(page => page.id === activePageId
      ? { ...page, lessonLayout: next, updatedAt: Date.now() } : page);
    activeNotebookRef.current = { ...current, pages };
    setActiveNotebook(activeNotebookRef.current);
    syncNotebookPages(current.id, pages, activePageId, win);
  }, [activePageId, win]);

  // An explicit MCP jump can also re-open an existing lesson at its current step.
  // Keep ordinary Next/Back navigation and manual canvas pans independent.
  const lastJump = useRef<number | null>(null);
  const toolEvent = dsaMcpStatus.lastToolEvent;
  useEffect(() => {
    if (toolEvent?.tool !== "go_to_learning_step" ||
        lastJump.current === toolEvent.timestamp || !dsaMcpStatus.learningSession) return;
    lastJump.current = toolEvent.timestamp;
    setIsLessonDismissed(false);
    if (layout?.minimized) saveLessonLayout({ ...layout, minimized: false });
    else if (attached && standaloneApi) revealNotebookArea(standaloneApi, layout);
  }, [toolEvent, dsaMcpStatus.learningSession, layout, attached, standaloneApi, saveLessonLayout]);

  // Frame a lesson on entry or reattachment.
  const walkthroughId = dsaMcpStatus.learningSession?.id;
  useEffect(() => {
    if (!win || !standaloneApi || !walkthroughId || isLessonDismissed ||
        !showOnCanvas) return;
    let narrow = standaloneApi.getAppState().width < 760;
    let frame = 0;
    const frameLesson = () => {
      win.cancelAnimationFrame(frame);
      frame = win.requestAnimationFrame(() => {
        const current = activeNotebookRef.current;
        const page = current?.pages.find(p => p.id === activePageId);
        if (!page || current?.activePageId !== activePageId || standaloneApi.isDestroyed) return;
        const area = lessonArea(standaloneApi, page.notebookBlocks ?? [], page.lessonLayout);
        if (page.lessonLayout !== area.layout) saveLessonLayout(area.layout);
        revealNotebookArea(standaloneApi, area.target, {approaches:page.notebookBlocks?.some(b=>b.kind==="problem")});
      });
    };
    frameLesson();
    const onResize = () => {
      const next = win.innerWidth < 760;
      if (next !== narrow) {
        narrow = next;
        frameLesson();
      }
    };
    win.addEventListener("resize", onResize);
    return () => {
      win.cancelAnimationFrame(frame);
      win.removeEventListener("resize", onResize);
    };
  }, [win, standaloneApi, walkthroughId, activePageId, showOnCanvas, isLessonDismissed, saveLessonLayout]);

  // Frame a new problem once, even when its notes arrive before the timeline.
  const lastNoteUpdate = useRef<number | null>(null);
  useEffect(() => {
    if (!standaloneApi || !toolEvent || lastNoteUpdate.current === toolEvent.timestamp ||
        (toolEvent.tool !== "create_problem_note" && toolEvent.tool !== "create_notebook_block")) return;
    const pair = notebookBlocks.slice(-2);
    const newProblem = toolEvent.tool === "create_problem_note";
    if (newProblem && (pair[0]?.kind !== "heading" || pair[1]?.kind !== "problem")) return;
    lastNoteUpdate.current = toolEvent.timestamp;
    if (walkthroughId && attached && layout?.automaticFor && !isLessonDismissed) {
      const area = lessonArea(standaloneApi, notebookBlocks, layout);
      if (layout.x !== area.layout.x || layout.y !== area.layout.y) {
        saveLessonLayout(area.layout);
        revealNotebookArea(standaloneApi, area.target);
        return;
      }
      if (newProblem && standaloneApi.getAppState().width > 980) {
        revealNotebookArea(standaloneApi, area.target);
        return;
      }
    }
    if (newProblem) {
      revealNotebookArea(standaloneApi, pageBounds(pair, standaloneApi.getAppState().width));
    }
  }, [standaloneApi, walkthroughId, attached, layout, isLessonDismissed, toolEvent, notebookBlocks, saveLessonLayout]);

  // Auto-surface LearningSessionCard when a new lesson starts or a new AI step is added via MCP.
  // Manual "+ Step" checkpoints should not force-reopen a card the user explicitly dismissed.
  useEffect(() => {
    const sess = dsaMcpStatus.learningSession;
    if (!sess) {
      lastLessonSigRef.current = null;
      setIsLessonDismissed(false);
      return;
    }
    const lastStep = sess.steps[sess.steps.length - 1];
    const sig = `${sess.id}:${sess.steps.length}:${lastStep?.source ?? "ai"}`;
    const prevSig = lastLessonSigRef.current;
    const prevSessionId = prevSig ? prevSig.split(":")[0] : null;
    if (prevSig !== sig) {
      lastLessonSigRef.current = sig;
      if (prevSessionId !== sess.id || lastStep?.source !== "user") {
        setIsLessonDismissed(false);
      }
    }
  }, [
    dsaMcpStatus.learningSession?.id,
    dsaMcpStatus.learningSession?.steps.length,
    dsaMcpStatus.learningSession?.steps[
      Math.max(0, (dsaMcpStatus.learningSession?.steps.length ?? 1) - 1)
    ]?.source,
  ]);

  applyHistoryDsaRef.current = dsaMcpStatus.applyHistorySnapshot;
  syncNotebookBlocksRef.current = dsaMcpStatus.syncNotebookBlocks;

  // Global unified Undo / Redo shortcuts (capture phase prevents double-undo with Excalidraw)
  useEffect(() => {
    if (mode !== "whiteboard" || !doc) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.altKey) return;
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest?.(
          "input, textarea, select, [contenteditable='true'], [role='dialog']",
        )
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        if (unifiedHistory.canUndo) {
          e.preventDefault();
          e.stopPropagation();
          unifiedHistory.undo();
        }
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        if (unifiedHistory.canRedo) {
          e.preventDefault();
          e.stopPropagation();
          unifiedHistory.redo();
        }
      }
    };
    doc.addEventListener("keydown", handleKeyDown, true);
    return () => doc.removeEventListener("keydown", handleKeyDown, true);
  }, [
    mode,
    doc,
    unifiedHistory.canUndo,
    unifiedHistory.canRedo,
    unifiedHistory.undo,
    unifiedHistory.redo,
  ]);

  const handleChangeNotebookBlocks = React.useCallback(
    (nextBlocks: NotebookBlock[]) => {
      const current = activeNotebookRef.current;
      const targetPageId = current?.activePageId || current?.pages[0]?.id;
      const prevBlocks =
        current?.pages.find((p) => p.id === targetPageId)?.notebookBlocks ?? [];
      unifiedHistory.recordBlocks(prevBlocks, nextBlocks);
      persistNotebookBlocks(nextBlocks);
      dsaMcpStatus.syncNotebookBlocks(nextBlocks);
    },
    [persistNotebookBlocks, dsaMcpStatus.syncNotebookBlocks, unifiedHistory.recordBlocks],
  );

  useEffect(() => {
    if (visitedPage.current === visitKey) return;
    visitedPage.current = visitKey;
    if (notebookBlocks !== originalBlocks) {
      persistNotebookBlocks(notebookBlocks);
      dsaMcpStatus.syncNotebookBlocks(notebookBlocks);
    }
  }, [visitKey, notebookBlocks, originalBlocks, persistNotebookBlocks, dsaMcpStatus.syncNotebookBlocks]);

  const [writingId, setWritingId] = useState<string>();
  useEffect(() => setWritingId(undefined), [activePageId, activeNotebook?.id]);

  const handleInsertNotebookBlock = React.useCallback(
    (
      kind: NotebookBlockKind,
      opts?: { preset?: string; dropClientPoint?: { clientX: number; clientY: number } },
    ) => {
      const current = activeNotebookRef.current;
      const page =
        current?.pages.find((p) => p.id === current.activePageId) ??
        current?.pages[0];
      const existingBlocks = page?.notebookBlocks ?? [];

      const created = createNotebookBlock(kind, {
        language: current?.preferences?.preferredLanguage,
        x: 160,
        y: 140,
        preset: opts?.preset,
        orderIndex: kind === "section"
          ? existingBlocks.filter((b) => b.kind === "section").length
          : undefined,
      });
      const writing = opts?.preset === "write";
      if (writing && created.kind === "richtext") {
        created.content = "";
        setWritingId(created.id);
        standaloneApi?.setActiveTool({ type: "selection" });
      }
      if (opts?.dropClientPoint) {
        const pt = dsaMcpStatus.convertClientToScenePoint(
          opts.dropClientPoint.clientX,
          opts.dropClientPoint.clientY,
        );
        if (pt) {
          created.x = pt.x - (kind === "section" ? 160 : 80);
          created.y = pt.y - 24;
        }
      } else if (standaloneApi) {
        const view = standaloneApi.getAppState();
        const z = view.zoom.value;
        const { width, height } = blockBounds(created);
        // Wrapped paragraphs can be much taller than their line count suggests.
        const heights = new Map<string, number>();
        containerRef.current?.querySelectorAll<HTMLElement>("[data-notebook-block]").forEach(node => {
          if (node.dataset.notebookBlock) heights.set(node.dataset.notebookBlock, node.offsetHeight);
        });
        const occupied = [
          ...existingBlocks.map(b => ({
            ...blockBounds(b),
            height: heights.get(b.id) || blockBounds(b).height,
          })),
          ...standaloneApi.getSceneElements(),
        ];
        created.x = Math.round(view.width / (2 * z) - view.scrollX - width / 2);
        created.y = Math.round(view.height / (2 * z) - view.scrollY - height / 2);
        if (kind === "section" && occupied.length) {
          created.x = occupied.reduce((x, b) => Math.max(x, b.x + b.width), -Infinity) + 48;
          created.y = Math.min(created.y, 120);
        } else {
          const bottom = occupied.reduce((y, b) =>
            b.x < created.x + width && b.x + b.width > created.x
              ? Math.max(y, b.y + b.height)
              : y, -Infinity);
          if (Number.isFinite(bottom)) created.y = bottom + 24;
        }
        const minVisibleTopY = Math.round(88 / z - view.scrollY);
        created.y = Math.max(created.y, minVisibleTopY);
      }
      handleChangeNotebookBlocks([...existingBlocks, created]);
      if (standaloneApi && !opts?.dropClientPoint) {
        revealNotebookArea(standaloneApi, writing
          ? { ...blockBounds(created), y: created.y - 50, height: 164 }
          : blockBounds(created), { outline: isOutlineOpen, force: writing });
      }
    },
    [dsaMcpStatus, standaloneApi, handleChangeNotebookBlocks, isOutlineOpen],
  );

  const startWriting = React.useCallback(() => {
    setIsVarPanelOpen(false);
    setIsPaletteOpen(false);
    if ((win?.innerWidth ?? 1280) <= 980) setIsOutlineOpen(false);
    handleInsertNotebookBlock("richtext", {preset: "write"});
  }, [handleInsertNotebookBlock, win]);

  useEffect(() => {
    if (!doc || mode !== "whiteboard" || !standaloneApi) return;
    const writeShortcut = (e: KeyboardEvent) => {
      if (e.code !== "KeyN" || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
          e.repeat || e.isComposing || e.defaultPrevented ||
          (e.target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable=true], [role=dialog]') ||
          doc.querySelector('[role=dialog][aria-modal=true]')) return;
      e.preventDefault();
      e.stopPropagation();
      startWriting();
    };
    doc.addEventListener("keydown", writeShortcut, true);
    return () => doc.removeEventListener("keydown", writeShortcut, true);
  }, [doc, mode, standaloneApi, startWriting]);

  const handleFocusNotebookBlock = React.useCallback(
    (block: NotebookBlock, area = blockBounds(block)) => {
      if (!standaloneApi) return;
      if (standaloneApi.getAppState().width <= 980) setIsOutlineOpen(false);
      const blocks = activeNotebookRef.current?.pages.find(p => p.id === activePageId)?.notebookBlocks;
      if (blocks) {
        const expanded = blocks.map(b =>
          b.kind === "section" && b.collapsed && isBlockInsideSection(block, b)
            ? { ...b, collapsed: false }
            : b);
        if (expanded.some((b, i) => b !== blocks[i])) handleChangeNotebookBlocks(expanded);
      }
      revealNotebookArea(standaloneApi, area, {
        force: true, outline: isOutlineOpen, panel: isPaletteOpen || isVarPanelOpen,
      });
    },
    [standaloneApi, activePageId, handleChangeNotebookBlocks, isOutlineOpen, isPaletteOpen, isVarPanelOpen],
  );

  const handleReorderSection = React.useCallback(
    (sectionId: string, direction: -1 | 1) => {
      const current = activeNotebookRef.current;
      const page =
        current?.pages.find((p) => p.id === current.activePageId) ??
        current?.pages[0];
      const existing = page?.notebookBlocks ?? [];
      const sections = existing
        .filter((b): b is SectionBlock => b.kind === "section")
        .sort((a, b) => {
          const oa = a.orderIndex ?? Number.POSITIVE_INFINITY;
          const ob = b.orderIndex ?? Number.POSITIVE_INFINITY;
          if (oa !== ob) return oa - ob;
          return a.y !== b.y ? a.y - b.y : a.x - b.x;
        });
      const idx = sections.findIndex((s) => s.id === sectionId);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= sections.length) return;
      const reordered = [...sections];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(targetIdx, 0, moved);
      const orderMap = new Map(reordered.map((s, i) => [s.id, i]));
      handleChangeNotebookBlocks(
        existing.map((b) =>
          b.kind === "section" && orderMap.has(b.id)
            ? { ...b, orderIndex: orderMap.get(b.id), updatedAt: Date.now() }
            : b,
        ),
      );
    },
    [handleChangeNotebookBlocks],
  );

  const handleShiftSectionRegion = React.useCallback(
    (
      bounds: { x: number; y: number; width: number; height: number },
      dx: number,
      dy: number,
    ) => {
      if (dx === 0 && dy === 0) return;
      if (standaloneApi && !standaloneApi.isDestroyed) {
        const els = standaloneApi.getSceneElementsIncludingDeleted();
        let changed = false;
        const shifted = els.map((el) => {
          if (el.isDeleted || el.customData?.isDsaMcp) return el;
          const cx = el.x + el.width / 2;
          const cy = el.y + el.height / 2;
          if (
            cx >= bounds.x &&
            cx <= bounds.x + bounds.width &&
            cy >= bounds.y &&
            cy <= bounds.y + bounds.height
          ) {
            changed = true;
            return { ...el, x: el.x + dx, y: el.y + dy };
          }
          return el;
        });
        if (changed) {
          standaloneApi.updateScene({
            elements: shifted as any,
            captureUpdate: CaptureUpdateAction.NEVER,
          });
        }
      }
      dsaMcpStatus.shiftRegionDsa(bounds, dx, dy);
    },
    [standaloneApi, dsaMcpStatus],
  );

  const workspace=useWorkspaceTools({
    page:currentPage && {...currentPage,initialInput:activeNotebookRef.current?.pages.find(p=>p.id===activePageId)?.initialInput??currentPage.initialInput,
     dsaState:dsaMcpStatus.dsaState?.pageId===activePageId?dsaMcpStatus.dsaState:currentPage.dsaState,learningSession:dsaMcpStatus.learningSession},
    pages:activeNotebook?.pages??[],blocks:notebookBlocks,api:standaloneApi,doc,
    reducedMotion:preferences.reducedMotion,restore:dsaMcpStatus.restoreDsaSnapshot,
    closePanels:()=>{setIsOutlineOpen(false);setIsPaletteOpen(false);setIsVarPanelOpen(false)},
    change:handleChangeNotebookBlocks,add:opts=>addPageRef.current?.(opts),
    go:id=>{
      if(id!==activePageId)switchPageRef.current?.(id);
      else {
        const destination=notebookBlocks.find(b=>b.kind==="section"&&b.groupRole==="approach")??
          notebookBlocks.find(b=>b.kind==="section")??notebookBlocks.find(b=>b.kind==="problem");
        if(destination)handleFocusNotebookBlock(destination);
      }
    },
    update:meta=>{
      const book=activeNotebookRef.current;
      if(!book)return;
      const pages=book.pages.map(p=>p.id===activePageId?{...p,...meta,updatedAt:Date.now()}:p);
      activeNotebookRef.current={...book,pages};
      setActiveNotebook(activeNotebookRef.current);
      syncNotebookPages(book.id,pages,activePageId,win);
    }
  });

  const pinnedProblem = useMemo(
    () =>
      notebookBlocks.find(
        (b): b is ProblemBlock => b.kind === "problem" && Boolean(b.pinned),
      ) ?? null,
    [notebookBlocks],
  );

  // The bridge restores the page scene in a microtask. Frame notes only after
  // that restore, respecting saved views and explicit search destinations.
  const openedPage = useRef<{ api: ExcalidrawImperativeAPI; id: string } | null>(null);
  useEffect(() => {
    if (!standaloneApi || !currentPage) return;
    if (openedPage.current?.api === standaloneApi && openedPage.current.id === activePageId) return;
    openedPage.current = { api: standaloneApi, id: activePageId };
    if (pendingFocusBlockIdRef.current || currentPage.appState?.zoom ||
        currentPage.elements?.some(e => !e.isDeleted) || !notebookBlocks.length) return;
    // Wait until Excalidraw has measured the mounted canvas after import.
    const framePage = () => {
      if (openedPage.current?.id !== activePageId || openedPage.current.api !== standaloneApi ||
          standaloneApi.isDestroyed || pendingFocusBlockIdRef.current) return;
      revealNotebookArea(standaloneApi,
        pageBounds(notebookBlocks, standaloneApi.getAppState().width), { force: true });
    };
    if (win?.requestAnimationFrame) win.requestAnimationFrame(framePage);
    else queueMicrotask(framePage);
  }, [activePageId, currentPage, notebookBlocks, standaloneApi,win]);

  // After switching pages from a cross-page search/outline jump, focus the target block
  useEffect(() => {
    const targetId = pendingFocusBlockIdRef.current;
    if (!targetId) return;
    const found = notebookBlocks.find((b) => b.id === targetId);
    if (found) {
      pendingFocusBlockIdRef.current = null;
      queueMicrotask(() => {
        if (activeNotebookRef.current?.activePageId === activePageId) handleFocusNotebookBlock(found);
      });
    }
  }, [activePageId, notebookBlocks, handleFocusNotebookBlock]);

  const handleNavigatePageLink = React.useCallback(
    (pageName: string) => {
      const current = activeNotebookRef.current;
      const trimmed = pageName.trim();
      if (!current || !trimmed) return;
      const match = current.pages.find(
        (p) => p.name.trim().toLowerCase() === trimmed.toLowerCase(),
      );
      if (match) {
        switchPageRef.current?.(match.id);
      } else {
        addPageRef.current?.({ name: trimmed });
      }
    },
    [],
  );

  const handleNavigateToBlock = React.useCallback(
    (pageId: string, blockId: string) => {
      if (pageId === activePageId) {
        const found = notebookBlocks.find((b) => b.id === blockId);
        if (found) handleFocusNotebookBlock(found);
        return;
      }
      pendingFocusBlockIdRef.current = blockId;
      switchPageRef.current?.(pageId);
    },
    [activePageId, notebookBlocks, handleFocusNotebookBlock],
  );

  const handleInsertNotebookTemplate = React.useCallback(
    (templateId: NotebookTemplateId) => {
      const blocks = buildNotebookTemplate(templateId, { x: 80, y: 80 });
      const current = activeNotebookRef.current;
      const page =
        current?.pages.find((p) => p.id === current.activePageId) ??
        current?.pages[0];
      const existingEls = standaloneApi?.getSceneElements().length ?? 0;
      const pageHasContent =
        existingEls > 0 ||
        (page?.notebookBlocks?.length ?? 0) > 0 ||
        (dsaMcpStatus.dsaState?.version ?? 1) > 1;

      if (pageHasContent) {
        addPageRef.current?.({
          name: NOTEBOOK_TEMPLATE_LABELS[templateId],
          notebookBlocks: blocks,
        });
      } else {
        handleChangeNotebookBlocks(blocks);
      }

      if (standaloneApi && win) {
        win.requestAnimationFrame(() => {
          const { width } = standaloneApi.getAppState();
          revealNotebookArea(standaloneApi, pageBounds(blocks, width), {
            force: true, outline: isOutlineOpen,
          });
        });
      }
    },
    [standaloneApi, dsaMcpStatus.dsaState, handleChangeNotebookBlocks, win, isOutlineOpen],
  );

  const hasCanvasContent = useMemo(() => {
    const pageHasElements = Boolean(
      currentPage?.elements?.some((e) => !e?.isDeleted),
    );
    const hasBlocks = (currentPage?.notebookBlocks?.length ?? 0) > 0;
    const dsa = dsaMcpStatus.dsaState;
    const dsaHasContent = Boolean(
      dsa &&
        (Object.keys(dsa.structures).length > 0 ||
          Object.keys(dsa.nodes ?? {}).length > 0 ||
          Object.keys(dsa.pointers).length > 0 ||
          Object.keys(dsa.variables).length > 0 ||
          dsa.userAnnotations.length > 0),
    );
    return pageHasElements || hasBlocks || dsaHasContent;
  }, [currentPage, dsaMcpStatus.dsaState]);

  const handleNotebookPagesChange = React.useCallback(
    (pages: NotebookRecord["pages"], activePageId: string) => {
      const current = activeNotebookRef.current;
      if (!current || pages[0]?.lessonId !== current.id) return;
      pages = pages.map((page) => {
        const saved = current.pages.find((p) => p.id === page.id);
        return saved ? { ...page, problemGroupId:saved.problemGroupId,sharedProblemId:saved.sharedProblemId,approachLabel:page.approachLabel??saved.approachLabel,initialInput:saved.initialInput, files: saved.files, lessonLayout: saved.lessonLayout, dsaState: saved.dsaState ?? page.dsaState,
          learningSession:
            saved.learningSession !== undefined
              ? saved.learningSession
              : page.learningSession,
          notebookBlocks: saved.notebookBlocks ?? page.notebookBlocks,
          elements: page.id === current.activePageId && page.id === activePageId
            ? saved.elements : page.elements } : page;
      });
      activeNotebookRef.current = { ...current, pages, activePageId };
      setActiveNotebook(activeNotebookRef.current);
      syncNotebookPages(current.id, pages, activePageId, win);
    },
    [win],
  );

  useEffect(() => {
    if (!standaloneApi || standaloneApi.isDestroyed || !activeNotebook) return;
    const files = activeNotebook.pages.flatMap(p => Object.values(p.files ?? {}));
    if (files.length) standaloneApi.addFiles(files);
  }, [standaloneApi, activeNotebook?.id]);

  const lastScene = useRef("");
  const handleWhiteboardSceneChange = React.useCallback(
    (elements: readonly any[]) => {
      const current = activeNotebookRef.current;
      if (!current) return;
      const targetPageId = current.activePageId || current.pages[0]?.id;
      const files = standaloneApi?.getFiles?.();
      const signature = [current.id,targetPageId,Object.keys(files ?? {}).join(","),
        ...elements.map(e => e.id + ":" + e.version + ":" + e.versionNonce + ":" + e.isDeleted)].join("|");
      if (signature === lastScene.current) return;
      lastScene.current = signature;
      const updatedPages = current.pages.map((p) =>
        p.id === targetPageId
          ? { ...p, elements, files: files ?? p.files, updatedAt: Date.now() }
          : p,
      );
      activeNotebookRef.current = {
        ...current,
        pages: updatedPages,
        updatedAt: Date.now(),
      };
      syncNotebookPages(current.id, updatedPages, targetPageId, win);
    },
    [win, standaloneApi],
  );

  const handleQuickJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickJoinInput.toUpperCase().replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, "");
    if (raw) {
      const normalized = raw.length > 3 ? `${raw.slice(0, 3)}-${raw.slice(3, 6)}` : raw;
      setRoomCodeToJoin(normalized);
      setMode("student");
      setIsQuickJoinOpen(false);
      setQuickJoinInput("");
      if (router?.navigate) {
        router.navigate(`/join/${normalized}`);
      }
    }
  };

  const hidingSolution = notebookBlocks.some(section =>
    section.kind === "section" && section.solutionHidden &&
    notebookBlocks.some(child => (child.kind === "checkpoint" ||
      (child.kind === "code" && dsaMcpStatus.learningSession?.steps.some(step => step.codeBlockId === child.id)))
      && isBlockInsideSection(child,section)));
  const lessonCard = !workspace.related && !hidingSolution && layout && dsaMcpStatus.learningSession && !isLessonDismissed && (
    <LearningSessionCard
      key={activePageId}
      layout={layout}
      onLayoutChange={saveLessonLayout}
      onOffscreenChange={setLessonOffscreen}
      session={dsaMcpStatus.learningSession}
      replayFlashVersion={dsaMcpStatus.replayFlashVersion}
      dsaState={dsaMcpStatus.dsaState}
      ownerWindow={win}
      onNavigate={dsaMcpStatus.navigateLearning}
      onRecordStep={() => dsaMcpStatus.recordCheckpoint()}
      onUpdateStep={dsaMcpStatus.updateCheckpointStep}
      onFocusCodeBlock={(codeBlockId) => {
        const target =
          (codeBlockId &&
            notebookBlocks.find((b) => b.id === codeBlockId)) ||
          notebookBlocks.find((b) => b.kind === "code");
        if (attached && standaloneApi && target?.kind === "code") {
          const { width, height } = standaloneApi.getAppState();
          const area = linkedCodeArea(layout, blockBounds(target), width, height);
          if (!area || isOutlineOpen || isPaletteOpen || isVarPanelOpen) {
            return target.code;
          }
          handleFocusNotebookBlock(target, area);
        } else if (target) handleFocusNotebookBlock(target);
        else {
          setIsPaletteOpen(false);
          setIsOutlineOpen(false);
          setCodeRequest(n => n + 1);
          setIsVarPanelOpen(true);
        }
      }}
      onOpenExpandedView={() => {
        const existing = notebookBlocks.find(
          (b) => b.kind === "checkpoint",
        );
        if (existing) {
          handleFocusNotebookBlock(existing);
          return;
        }
        const rightEdge = notebookBlocks.reduce(
          (m, b) => Math.max(m, b.x + b.width),
          Math.max(120, layout.x + layout.width),
        );
        const topY = notebookBlocks.reduce(
          (m, b) => Math.min(m, b.y),
          100,
        );
        const created = createNotebookBlock("checkpoint", {
          x: rightEdge + 40,
          y: notebookBlocks.length > 0 ? topY : 120,
          preset: "vertical",
        });
        handleChangeNotebookBlocks([...notebookBlocks, created]);
        win?.requestAnimationFrame(() =>
          handleFocusNotebookBlock(created),
        );
      }}
      onDismiss={() => setIsLessonDismissed(true)}
    />
  );

  // Check if role guard should prevent rendering teacher studio
  const isTeacherRoute = (router?.pathname || "").startsWith("/teacher") || mode === "teacher";
  const isUnauthorizedTeacher =
    isTeacherRoute && (!effectiveUser || (effectiveUser.role !== "teacher" && effectiveUser.role !== "admin"));

  return (
    <div
      ref={containerRef}
      data-theme={mode === "whiteboard" ? appTheme : "light"}
      data-reduced-motion={preferences.reducedMotion}
      className={`smart-zero-app-shell ${className}`}
      data-testid="smart-zero-app-shell"
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        background:
          mode === "whiteboard"
            ? "var(--studio-canvas-bg, #f8fafc)"
            : SZ_GLASS.stageBg,
        fontFamily: SZ_GLASS.fontSans,
      }}
    >
      {/* Header: Floating Liquid Glass pills on Homepage (zero strip); full bar inside workspaces */}
      <header
        data-testid="app-shell-navbar"
        data-notebook={mode === "whiteboard" ? "true" : undefined}
        className={mode === "home" || mode === "whiteboard" ? undefined : "sz-glass-primary"}
        style={
          mode === "home"
            ? {
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                minHeight: "64px",
                width: "100%",
                maxWidth: "1280px",
                margin: "0 auto",
                padding: "16px clamp(20px, 4vw, 48px) 8px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                boxSizing: "border-box",
                zIndex: SZ_LAYERS.NAVIGATION,
                background: "transparent",
                pointerEvents: "none",
              }
            : {
                minHeight: "44px",
                height: "44px",
                width: "100%",
                maxWidth: "100%",
                margin: 0,
                padding: "0 14px",
                display: "flex",
                flexWrap: "nowrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
                boxSizing: "border-box",
                position: "relative",
                zIndex: SZ_LAYERS.NAVIGATION,
                borderRadius: 0,
                borderTop: "none",
                borderLeft: "none",
                borderRight: "none",
                borderBottom: "1px solid var(--studio-border, #e4e4e7)",
                background: "var(--studio-surface, rgba(255, 255, 255, 0.94))",
                color: "var(--studio-text, #18181b)",
                boxShadow: "none",
                flexShrink: 0,
              }
        }
      >
        {/* Left: Sidebar toggle + Compact Brand + Document Workspace Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0, pointerEvents: "auto" }}>
          {mode === "whiteboard" && (
            <button
              type="button"
              className="studio-header-icon-btn"
              data-testid="notebook-outline-toggle"
              aria-expanded={isOutlineOpen}
              aria-label="Pages and outline"
              title="Pages & outline"
              onClick={() => {
                setIsOutlineOpen((open) => {
                  const next = !open;
                  if (next && (win?.innerWidth ?? 1280) <= 980) {
                    setIsPaletteOpen(false);
                    setIsVarPanelOpen(false);
                  }
                  return next;
                });
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <line x1="9" y1="4" x2="9" y2="20" />
              </svg>
            </button>
          )}
          <button
            type="button"
            data-testid="app-shell-brand-btn"
            onClick={() => handleSwitchMode("whiteboard")}
            className={mode === "home" ? "sz-home-glass-pill" : undefined}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              background: mode === "home" ? undefined : "transparent",
              border: mode === "home" ? undefined : "none",
              padding: mode === "home" ? "6px 14px 6px 8px" : 0,
              borderRadius: mode === "home" ? "9999px" : undefined,
              cursor: "pointer",
              textAlign: "left",
              pointerEvents: "auto",
              flexShrink: 0,
            }}
          >
            <SmartZeroMark size={mode === "home" ? 30 : 22} />
            <span
              style={{
                fontSize: mode === "home" ? "15px" : "13.5px",
                fontWeight: mode === "home" ? 800 : 600,
                color: mode === "home" ? "#18181b" : "var(--studio-text, #18181b)",
                letterSpacing: "-0.02em",
                lineHeight: 1.1,
                whiteSpace: "nowrap",
              }}
            >
              DSA Notebook
            </span>
          </button>

          {mode === "whiteboard" && activeNotebook && (
            <>
              <span aria-hidden="true" style={{ color: "var(--studio-border-strong, #d4d4d8)", fontSize: "14px" }}>
                /
              </span>
              <NotebookWorkspaceBar
                variant="topbar"
                onPreferences={savePreferences}
                managerRef={managerRef}
                onOpenClassroom={() => handleSwitchMode("home")}
                excalidrawAPI={standaloneApi}
                activeNotebook={activeNotebook}
                onSelectNotebook={(nb) => {
                  setActiveNotebookId(nb.id, win);
                  setActiveNotebook(nb);
                  setNotebooksVersion((v) => v + 1);
                }}
                userId={effectiveUser?.id}
                userToken={effectiveUser?.token}
                apiBaseUrl={apiBaseUrl}
                saveStatus={dsaMcpStatus.saveStatus}
                isDevInspectorOpen={isDevInspectorOpen}
                onToggleDevInspector={() =>
                  setIsDevInspectorOpen((v) => {
                    const next = !v;
                    if (next) {
                      setIsPaletteOpen(false);
                      setIsVarPanelOpen(false);
                    }
                    return next;
                  })
                }
                theme={appTheme}
                onToggleTheme={() => setAppTheme((t) => (t === "dark" ? "light" : "dark"))}
                gridModeEnabled={gridModeEnabled}
                onToggleGrid={() => setGridModeEnabled((g) => !g)}
                objectsSnapModeEnabled={objectsSnapModeEnabled}
                onToggleSnap={() => setObjectsSnapModeEnabled((s) => !s)}
                onOpenShortcuts={() => setIsShortcutsOpen(true)}
                onClearPage={() => {
                  const current = activeNotebookRef.current;
                  const targetPage = current?.pages.find((p) => p.id === activePageId);
                  const prevBlocks = targetPage?.notebookBlocks ?? [];
                  const prevDsa = dsaMcpStatus.dsaState;
                  const hasElements = Boolean(standaloneApi?.getSceneElements().length);
                  const emptyDsa = new DsaStateEngine(
                    current?.id || "default",
                    activePageId,
                  ).getSnapshot();
                  unifiedHistory.recordCompound(
                    {
                      canvas: hasElements,
                      dsa: prevDsa
                        ? {
                            before: prevDsa,
                            after: emptyDsa,
                            beforeLayout: {},
                            afterLayout: {},
                          }
                        : undefined,
                      blocks: prevBlocks.length
                        ? { before: prevBlocks, after: [] }
                        : undefined,
                    },
                    () => {
                      if (standaloneApi && !standaloneApi.isDestroyed) {
                        const cleared = standaloneApi
                          .getSceneElementsIncludingDeleted()
                          .filter((el) => !el.customData?.isDsaMcp)
                          .map((el) => newElementWith(el, { isDeleted: true }));
                        standaloneApi.updateScene({
                          elements: cleared,
                          appState: { selectedElementIds: {} },
                          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
                        });
                      }
                      if (prevDsa) {
                        dsaMcpStatus.applyHistorySnapshot(emptyDsa, {});
                      }
                      if (prevBlocks.length) {
                        persistNotebookBlocks([]);
                        dsaMcpStatus.syncNotebookBlocks([]);
                      }
                    },
                  );
                }}
                ownerDocument={doc}
                ownerWindow={win}
              />
            </>
          )}
        </div>

        {/* Center Navigation (Unified Modeless Workspace — no Teach/Practice/Collaborate switcher) */}
        {mode !== "home" && (
          <nav
            data-testid="experience-mode-nav"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              pointerEvents: "auto",
            }}
          >
            <button
              type="button"
              data-testid="switch-mode-home-btn"
              onClick={() => mode === "whiteboard" ? managerRef.current?.() : handleSwitchMode("home")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                padding: "4px 8px",
                fontSize: "12px",
                fontWeight: 500,
                borderRadius: "6px",
                border: "none",
                cursor: "pointer",
                backgroundColor: "transparent",
                color: "var(--studio-text-secondary, #71717a)",
                whiteSpace: "nowrap",
              }}
            >
              <span>{mode === "whiteboard" ? "Notebooks" : "Classroom"}</span>
            </button>

            {(mode !== "whiteboard" ||
              effectiveUser?.role === "teacher" ||
              effectiveUser?.role === "admin" ||
              effectiveUser?.role === "student") && (
              <button
                type="button"
                data-testid="switch-mode-whiteboard-btn"
                onClick={() => handleSwitchMode("whiteboard")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  fontSize: "12px",
                  fontWeight: mode === "whiteboard" ? 600 : 500,
                  borderRadius: "6px",
                  border: "none",
                  cursor: "pointer",
                  backgroundColor: mode === "whiteboard" ? "#f4f4f5" : "transparent",
                  color: mode === "whiteboard" ? "#18181b" : "#71717a",
                }}
              >
                <IconWhiteboard size={14} color={mode === "whiteboard" ? "#2563eb" : "#71717a"} />
                <span>Whiteboard</span>
              </button>
            )}

            {(effectiveUser?.role === "teacher" || effectiveUser?.role === "admin") && (
              <button
                type="button"
                data-testid="switch-mode-teacher-btn"
                onClick={() => handleSwitchMode("teacher")}
                className={mode === "teacher" ? "sz-glass-control" : undefined}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 14px",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "9999px",
                  border: "none",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  backgroundColor: mode === "teacher" ? "rgba(255, 255, 255, 0.86)" : "transparent",
                  color: mode === "teacher" ? "#2563eb" : "#64748b",
                  boxShadow: mode === "teacher" ? "0 2px 6px rgba(15, 23, 42, 0.08)" : "none",
                }}
              >
                <IconTeacher size={14} color={mode === "teacher" ? "#2563eb" : "#64748b"} />
                <span>Teacher Studio</span>
              </button>
            )}

            {effectiveUser?.role === "student" && (
              <button
                type="button"
                data-testid="switch-mode-student-btn"
                onClick={() => handleSwitchMode("student")}
                className={mode === "student" ? "sz-glass-control" : undefined}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 14px",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "9999px",
                  border: "none",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  backgroundColor: mode === "student" ? "rgba(255, 255, 255, 0.86)" : "transparent",
                  color: mode === "student" ? "#2563eb" : "#64748b",
                  boxShadow: mode === "student" ? "0 2px 6px rgba(15, 23, 42, 0.08)" : "none",
                }}
              >
                <IconStudent size={14} color={mode === "student" ? "#2563eb" : "#64748b"} />
                <span>Student Space</span>
              </button>
            )}
          </nav>
        )}

        {/* Right: Quick Search, Theme, AI Status & Account */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", pointerEvents: "auto", flexShrink: 0 }}>
          {mode === "whiteboard" && (
            <>
              <button
                type="button"
                className="studio-header-cmd-btn"
                data-testid="studio-cmd-trigger"
                aria-label="Open command palette"
                title="Search commands, structures & pages (Ctrl/⌘+K)"
                onClick={() => setIsCommandPaletteOpen(true)}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <line x1="20" y1="20" x2="16.2" y2="16.2" />
                </svg>
                <span>Search</span>
                <kbd>⌘K</kbd>
              </button>
              <button
                type="button"
                className="studio-header-icon-btn"
                data-testid="studio-theme-toggle"
                aria-pressed={appTheme === "dark"}
                aria-label={appTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                title={appTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                onClick={() => setAppTheme((t) => (t === "dark" ? "light" : "dark"))}
              >
                {appTheme === "dark" ? (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                  </svg>
                ) : (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                  </svg>
                )}
              </button>
              <McpStatusWidget
              status={dsaMcpStatus}
              notebookTitle={activeNotebook?.title}
              isOpen={isMcpModalOpen}
              onOpenChange={setIsMcpModalOpen}
              onOpenDevInspector={() => {
                setIsPaletteOpen(false);
                setIsVarPanelOpen(false);
                setIsDevInspectorOpen(true);
              }}
              isLessonDismissed={isLessonDismissed}
              onRestoreLesson={isLessonDismissed || attached ? () => {
                setIsLessonDismissed(false);
                if (attached && standaloneApi) revealNotebookArea(standaloneApi, layout, { force: true });
              } : undefined}
              ownerDocument={doc}
              ownerWindow={win}
            />
            </>
          )}

          {(mode === "teacher" || mode === "student") && (
            <button
              type="button"
              data-testid="quick-join-class-btn"
              onClick={() => setIsQuickJoinOpen(true)}
              className="sz-glass-control"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 14px",
                fontSize: "12px",
                fontWeight: 600,
                color: SZ_GLASS.accent,
                background: "var(--sz-glass-bg-interactive-active)",
                borderColor: "var(--sz-accent-border)",
                borderRadius: "20px",
                cursor: "pointer",
              }}
            >
              <IconKey size={13} color="#2563eb" />
              <span>Join Class</span>
            </button>
          )}

          <div ref={profileAnchorRef} style={{ position: "relative" }}>
            {effectiveUser ? (
              <button
                type="button"
                data-testid="app-shell-user-badge"
                aria-haspopup="menu"
                aria-expanded={isProfileOpen}
                aria-label={`Account menu (${effectiveUser.name})`}
                onClick={() => setIsProfileOpen((prev) => !prev)}
                className="sz-glass-control"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: mode === "home" ? "6px" : "8px",
                  padding: mode === "home" ? "4px 8px 4px 4px" : "4px 10px",
                  borderRadius: "9999px",
                  cursor: "pointer",
                  userSelect: "none",
                }}
                title={`${effectiveUser.name} (${effectiveUser.role}) — Account Menu`}
              >
                <div
                  style={{
                    width: mode === "home" ? "28px" : "22px",
                    height: mode === "home" ? "28px" : "22px",
                    borderRadius: "50%",
                    background: "linear-gradient(145deg, #3b82f6, #1d4ed8)",
                    color: "#ffffff",
                    fontSize: mode === "home" ? "12px" : "11px",
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    boxShadow: "inset 0 1px 1px rgba(255, 255, 255, 0.45)",
                  }}
                >
                  {(effectiveUser.name || "U").charAt(0).toUpperCase()}
                </div>
                {mode !== "home" && (
                  <>
                    <span style={{ fontSize: "12px", fontWeight: 500, color: SZ_GLASS.textPrimary }}>
                      {effectiveUser.name}
                    </span>
                    {mode !== "whiteboard" && (
                      <span
                        style={{
                          fontSize: "10px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          color: SZ_GLASS.textMuted,
                          backgroundColor: "rgba(148, 163, 184, 0.16)",
                          padding: "2px 6px",
                          borderRadius: "6px",
                        }}
                      >
                        {effectiveUser.role}
                      </span>
                    )}
                  </>
                )}
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: SZ_GLASS.textMuted }}>
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                data-testid="app-shell-signin-btn"
                aria-haspopup="menu"
                aria-expanded={isProfileOpen}
                aria-label="Account menu"
                onClick={() => setIsProfileOpen((prev) => !prev)}
                className="sz-glass-control"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 8px 4px 4px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: SZ_GLASS.textPrimary,
                  borderRadius: "9999px",
                  cursor: "pointer",
                }}
                title="Account & Sign In"
              >
                <div
                  style={{
                    width: "28px",
                    height: "28px",
                    borderRadius: "50%",
                    background: "rgba(148, 163, 184, 0.18)",
                    color: "#475569",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </div>
                {mode !== "home" && <span>Account</span>}
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: SZ_GLASS.textMuted }}>
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
            )}

            <SmartZeroProfileDropdown
              user={effectiveUser}
              isOpen={isProfileOpen}
              anchorEl={profileAnchorRef.current}
              onClose={() => setIsProfileOpen(false)}
              onLogout={async () => {
                await auth?.logout();
                setIsProfileOpen(false);
                handleSwitchMode("home");
              }}
              onSignIn={() => {
                setAuthModalRole(undefined);
                setIsAuthModalOpen(true);
              }}
              onAbout={() => {
                setIsAboutModalOpen(true);
              }}
              onSwitchRole={(targetRole) => {
                auth?.setActiveRole(targetRole);
                handleSwitchMode(targetRole);
              }}
              onSwitchAccount={() => {
                setIsAuthModalOpen(true);
              }}
              ownerDocument={doc}
              ownerWindow={win}
            />
          </div>
        </div>
      </header>

      {/* Main Experience Stage */}
      <main
        data-testid="app-shell-main-stage"
        style={{ flex: 1, position: "relative", overflow: "hidden", display: "flex", flexDirection: "column" }}
      >
        {pendingGuestNotebooksCount > 0 && !guestAssociationBannerDismissed && effectiveUser && !effectiveUser.isGuest && (
          <div
            data-testid="guest-notebook-association-banner"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              marginTop: mode === "home" ? "64px" : 0,
              padding: "8px 20px",
              backgroundColor: "#eff6ff",
              borderBottom: "1px solid #bfdbfe",
              fontSize: "12.5px",
              color: "#1e3a8a",
              flexShrink: 0,
            }}
          >
            <span>
              You have {pendingGuestNotebooksCount} local guest notebook
              {pendingGuestNotebooksCount > 1 ? "s" : ""} on this device. Associate them with your account?
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <button
                type="button"
                data-testid="associate-guest-banner-btn"
                onClick={() => {
                  associateGuestNotebooksWithUser(
                    effectiveUser.id,
                    effectiveUser.token,
                    apiBaseUrl,
                    win,
                  );
                  setGuestAssociationBannerDismissed(true);
                  setActiveNotebook((prev) =>
                    prev
                      ? {
                          ...prev,
                          ownerType: "user",
                          ownerId: effectiveUser.id,
                        }
                      : null,
                  );
                  setNotebooksVersion((v) => v + 1);
                }}
                style={{
                  padding: "4px 12px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#ffffff",
                  backgroundColor: "#2563eb",
                  border: "none",
                  borderRadius: "8px",
                  cursor: "pointer",
                }}
              >
                Save to Account
              </button>
              <button
                type="button"
                onClick={() => setGuestAssociationBannerDismissed(true)}
                style={{
                  padding: "4px 8px",
                  fontSize: "12px",
                  fontWeight: 500,
                  color: "#64748b",
                  backgroundColor: "transparent",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
          {mode === "home" ? (
            <HomePage
              notebooks={recentNotebooks}
              onCreateNotebook={handleCreateNotebookAndOpen}
              onOpenNotebook={handleResumeNotebook}
              onRenameNotebook={handleRenameHomeNotebook}
              onDeleteNotebook={handleDeleteHomeNotebook}
              onShareNotebook={handleShareHomeNotebook}
              onDownloadNotebook={handleDownloadHomeNotebook}
              onEnterTeacher={() => {
                if (effectiveUser?.role === "teacher" || effectiveUser?.role === "admin") {
                  handleSwitchMode("teacher");
                } else {
                  setAuthModalRole("teacher");
                  setIsAuthModalOpen(true);
                }
              }}
              onEnterStudent={() => {
                if (effectiveUser?.role === "student") {
                  handleSwitchMode("student");
                } else {
                  setAuthModalRole("student");
                  setIsAuthModalOpen(true);
                }
              }}
              onEnterPersonal={() => {
                if (effectiveUser?.role === "personal") {
                  handleSwitchMode("home");
                } else {
                  setAuthModalRole("personal");
                  setIsAuthModalOpen(true);
                }
              }}
              onExploreClassroom={() => {
                if (effectiveUser?.role === "teacher" || effectiveUser?.role === "admin") {
                  handleSwitchMode("teacher");
                } else {
                  handleSwitchMode("student");
                }
              }}
              onOpenSignIn={() => {
                setAuthModalRole(undefined);
                setIsAuthModalOpen(true);
              }}
              onAbout={() => setIsAboutModalOpen(true)}
              userName={effectiveUser?.name}
              userRole={effectiveUser?.role || null}
              userToken={effectiveUser?.token || null}
            />
          ) : isUnauthorizedTeacher ? (
            effectiveUser?.role === "student" || effectiveUser?.role === "personal" ? (
              <div
                data-testid="teacher-role-restricted"
                style={{
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "12px",
                  padding: "24px",
                  textAlign: "center",
                }}
              >
                <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "#0f172a" }}>
                  Teacher Studio Access Restricted
                </h2>
                <p style={{ margin: 0, fontSize: "13.5px", color: "#64748b", maxWidth: "420px" }}>
                  {effectiveUser.role === "student"
                    ? "You are currently signed in with a student account. Switch to Student Space or sign in with a teacher account."
                    : "You are currently signed in with a personal account. Return to your Notebook Library or sign in with a teacher account."}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    handleSwitchMode(effectiveUser.role === "student" ? "student" : "home")
                  }
                  style={{
                    padding: "10px 18px",
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "#ffffff",
                    backgroundColor: "#2563eb",
                    border: "none",
                    borderRadius: "10px",
                    cursor: "pointer",
                  }}
                >
                  {effectiveUser.role === "student" ? "Go to Student Space" : "Go to Notebook Library"}
                </button>
              </div>
            ) : (
              <AuthPortal
                initialTab="login"
                portalRole="teacher"
                onSuccess={() => setMode("teacher")}
                ownerDocument={doc}
                ownerWindow={win}
              />
            )
          ) : (
            <>
              {mode === "teacher" && (
                <TeacherStudio
                  token={effectiveUser?.token}
                  teacherId={effectiveUser?.id}
                  teacherName={effectiveUser?.name}
                  apiBaseUrl={apiBaseUrl}
                  wsBaseUrl={wsBaseUrl}
                />
              )}

              {mode === "student" && (
                !effectiveUser && !roomCodeToJoin ? (
                  <AuthPortal
                    initialTab="login"
                    portalRole="student"
                    onSuccess={() => setMode("student")}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />
                ) : (
                  <StudentSpace
                    initialRoomCode={roomCodeToJoin}
                    initialView={roomCodeToJoin ? "join" : "dashboard"}
                    initialStudentName={effectiveUser?.name}
                    studentToken={effectiveUser?.token}
                    apiBaseUrl={apiBaseUrl}
                    wsBaseUrl={wsBaseUrl}
                    onExit={() => handleSwitchMode("whiteboard")}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />
                )
              )}

              {mode === "whiteboard" && activeNotebook && (
                <div
                  data-testid="dsa-canvas-dropzone"
                  data-occupied={hasCanvasContent}
                  data-tools-open={isPaletteOpen || isVarPanelOpen}
                  data-contents-open={isOutlineOpen}
                  style={{ width: "100%", height: "100%", position: "relative" }}
                  onDragOver={(e) => {
                    if (
                      e.dataTransfer?.types &&
                      Array.from(e.dataTransfer.types).includes(
                        DSA_COMPONENT_DRAG_MIME,
                      )
                    ) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "copy";
                    }
                  }}
                  onDrop={(e) => {
                    const raw = e.dataTransfer?.getData(DSA_COMPONENT_DRAG_MIME);
                    if (!raw) return;
                    e.preventDefault();
                    try {
                      const payload = JSON.parse(raw) as PaletteDragPayload;
                      if (payload.notebookKind) {
                        handleInsertNotebookBlock(payload.notebookKind, {
                          preset: payload.notebookPreset,
                          dropClientPoint: { clientX: e.clientX, clientY: e.clientY },
                        });
                        return;
                      }
                      insertComponent(
                        payload.toolName,
                        payload.args,
                        { clientX: e.clientX, clientY: e.clientY },
                      );
                    } catch {
                      // Ignore invalid drag payload
                    }
                  }}
                >
                  <SharedWhiteboardCanvas
                    key={activeNotebook.id}
                    role="teacher"
                    mode="lecture"
                    headlessChrome={true}
                    theme={appTheme}
                    gridModeEnabled={gridModeEnabled}
                    objectsSnapModeEnabled={objectsSnapModeEnabled}
                    initialElements={initialNotebookElements}
                    onSceneChange={handleWhiteboardSceneChange}
                    onExcalidrawAPI={(api) => setStandaloneApi(api)}
                    onCanvasContextMenu={({ clientX, clientY, sceneX, sceneY, hitElement }) => {
                      setContextMenuState({
                        open: true,
                        clientX,
                        clientY,
                        sceneX,
                        sceneY,
                        hitElement: hitElement ?? null,
                      });
                      return true;
                    }}
                    canvasOverlay={
                      <NotebookCanvasLayer
                        preferredLanguage={preferences.preferredLanguage}
                        key={activePageId}
                        lessonCard={attached ? lessonCard : null}
                        writingId={writingId}
                        excalidrawAPI={standaloneApi}
                        blocks={notebookBlocks}
                        dsaState={dsaMcpStatus.dsaState}
                        learningSession={dsaMcpStatus.learningSession}
                        workspace={workspace}
                        pages={activeNotebook.pages.map(p=>p.id===activePageId?{...p,dsaState:dsaMcpStatus.dsaState??p.dsaState,learningSession:dsaMcpStatus.learningSession}:p)}
                        onChangeBlocks={handleChangeNotebookBlocks}
                        onExecuteDsaAction={dsaMcpStatus.executeDsaAction}
                        onNavigatePageLink={handleNavigatePageLink}
                        onNavigateLearning={dsaMcpStatus.navigateLearning}
                        onRecordCheckpoint={dsaMcpStatus.recordCheckpoint}
                        onUpdateCheckpointStep={dsaMcpStatus.updateCheckpointStep}
                        onShiftRegion={handleShiftSectionRegion}
                        onFocusBlock={handleFocusNotebookBlock}
                        onDoubleClickEmptyCanvas={(scenePt) => {
                          const current = activeNotebookRef.current;
                          const page =
                            current?.pages.find((p) => p.id === current.activePageId) ??
                            current?.pages[0];
                          const existingBlocks = page?.notebookBlocks ?? [];
                          const created = createNotebookBlock("richtext", {
                            x: Math.round(scenePt.x),
                            y: Math.round(scenePt.y - 12),
                            preset: "write",
                          });
                          if (created.kind === "richtext") created.content = "";
                          if (standaloneApi) revealNotebookArea(standaloneApi, {
                            ...blockBounds(created), y: created.y - 50, height: 164,
                          }, {outline: isOutlineOpen, panel: isPaletteOpen || isVarPanelOpen});
                          setWritingId(created.id);
                          handleChangeNotebookBlocks([...existingBlocks, created]);
                        }}
                        ownerDocument={doc}
                        ownerWindow={win}
                      />
                    }
                  />

                  {workspace.controls}
                  {notice && !workspace.related && <div className="nb-batch-notice" role="status">
                    {notice.error ?? (notice.tool==="undo_ai_batch" ? "Change undone" :
                      <button type="button" disabled={!dsaMcpStatus.bridgeConnected} onClick={dsaMcpStatus.undoBatch}>
                        <span aria-hidden="true">↶</span> {notice.tool==="organize_workspace"?"Undo AI layout":"Undo AI lesson"}
                      </button>)}
                    <button type="button" aria-label="Dismiss AI notice" onClick={dsaMcpStatus.dismissBatch}>×</button>
                  </div>}
                  {!workspace.related && pinnedProblem && (
                    <div
                      data-testid="nb-pinned-problem-bar"
                      className="nb-pinned-problem-bar"
                      style={{ zIndex: SZ_LAYERS.FLOATING_CONTROLS }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                          padding: "6px 10px",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "7px", minWidth: 0 }}>
                          <span
                            style={{
                              fontSize: "10px",
                              fontWeight: 700,
                              padding: "1px 6px",
                              borderRadius: "999px",
                              background: PROBLEM_DIFFICULTY_META[pinnedProblem.difficulty].bg,
                              border: `1px solid ${PROBLEM_DIFFICULTY_META[pinnedProblem.difficulty].border}`,
                              color: PROBLEM_DIFFICULTY_META[pinnedProblem.difficulty].color,
                              flexShrink: 0,
                            }}
                          >
                            {PROBLEM_DIFFICULTY_META[pinnedProblem.difficulty].label}
                          </span>
                          <span
                            style={{
                              fontSize: "12.5px",
                              fontWeight: 700,
                              color: "#09090b",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {pinnedProblem.title}
                          </span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "2px", flexShrink: 0 }}>
                          <button
                            type="button"
                            className="nb-icon-btn"
                            onClick={() => setIsPinnedProblemExpanded((v) => !v)}
                          >
                            {isPinnedProblemExpanded ? "Hide" : "View"}
                          </button>
                          <button
                            type="button"
                            data-testid="nb-pinned-problem-unpin"
                            className="nb-icon-btn"
                            onClick={() =>
                              handleChangeNotebookBlocks(
                                notebookBlocks.map((b) =>
                                  b.id === pinnedProblem.id
                                    ? { ...b, pinned: false, updatedAt: Date.now() }
                                    : b,
                                ),
                              )
                            }
                          >
                            Unpin
                          </button>
                        </div>
                      </div>
                      {isPinnedProblemExpanded && (
                        <div
                          style={{
                            padding: "6px 12px 10px",
                            borderTop: "1px solid #f4f4f5",
                            maxHeight: "180px",
                            overflowY: "auto",
                          }}
                        >
                          <RichTextRenderer
                            content={pinnedProblem.statement}
                            compact
                            dsaState={dsaMcpStatus.dsaState}
                            onNavigatePageLink={handleNavigatePageLink}
                            existingPageNames={activeNotebook.pages.map((p) => p.name)}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <NotebookOutlineSidebar
                    hideFloatingTrigger={true}
                    onOrganize={!workspace.related?workspace.organize:undefined}
                    isOpen={isOutlineOpen}
                    onToggleOpen={(open) => {
                      setIsOutlineOpen(open);
                      if (open && (win?.innerWidth ?? 1280) <= 980) {
                        setIsPaletteOpen(false);
                        setIsVarPanelOpen(false);
                      }
                    }}
                    notebookTitle={activeNotebook.title}
                    pages={activeNotebook.pages}
                    activePageId={activePageId}
                    blocks={notebookBlocks}
                    dsaState={dsaMcpStatus.dsaState}
                    onSelectPage={(pageId) => {
                      if ((win?.innerWidth ?? 1280) <= 980) setIsOutlineOpen(false);
                      switchPageRef.current?.(pageId);
                    }}
                    onRenamePage={(pageId, name) => pageActionsRef.current?.renamePage(pageId, name)}
                    onDuplicatePage={(pageId) => pageActionsRef.current?.duplicatePage(pageId)}
                    onDeletePage={(pageId) => pageActionsRef.current?.deletePage(pageId)}
                    onFocusStructure={(structureId) => {
                      if (!standaloneApi || standaloneApi.isDestroyed) return;
                      const els = standaloneApi
                        .getSceneElements()
                        .filter((el) => !el.isDeleted && el.customData?.dsaStructureId === structureId);
                      if (!els.length) return;
                      const minX = Math.min(...els.map((e) => e.x));
                      const minY = Math.min(...els.map((e) => e.y));
                      const maxX = Math.max(...els.map((e) => e.x + e.width));
                      const maxY = Math.max(...els.map((e) => e.y + e.height));
                      const sel: Record<string, true> = {};
                      els.forEach((e) => {
                        sel[e.id] = true;
                      });
                      standaloneApi.updateScene({ appState: { selectedElementIds: sel } });
                      revealNotebookArea(
                        standaloneApi,
                        { x: minX, y: minY, width: Math.max(40, maxX - minX), height: Math.max(40, maxY - minY) },
                        { force: true, outline: isOutlineOpen, panel: isPaletteOpen || isVarPanelOpen },
                      );
                      if ((win?.innerWidth ?? 1280) <= 980) setIsOutlineOpen(false);
                    }}
                    onAddPage={() => {
                      if ((win?.innerWidth ?? 1280) <= 980) setIsOutlineOpen(false);
                      addPageRef.current?.();
                    }}
                    onFocusBlock={handleFocusNotebookBlock}
                    onNavigateToBlock={handleNavigateToBlock}
                    onProblemStatus={(pageId,id,status)=>{
                      const current=activeNotebookRef.current;
                      if(!current) return;
                      const items=current.pages.find(p=>p.id===pageId)?.notebookBlocks;
                      if(!items) return;
                      const changed=items.map(b=>b.kind==="problem" && b.id===id ? {...b,status,updatedAt:Date.now()} : b);
                      if(pageId===current.activePageId) return handleChangeNotebookBlocks(changed);
                      const pages=syncProblem(current.pages.map(p=>p.id===pageId ? {...p,notebookBlocks:changed,updatedAt:Date.now()} : p),pageId);
                      activeNotebookRef.current={...current,pages};
                      setActiveNotebook(activeNotebookRef.current);
                      syncNotebookPages(current.id,pages,current.activePageId,win);
                    }}
                    onReorderSection={handleReorderSection}
                    ownerDocument={doc}
                  />

                  <DsaNodePortOverlay
                    excalidrawAPI={standaloneApi}
                    dsaState={dsaMcpStatus.dsaState}
                    onExecuteAction={dsaMcpStatus.executeDsaAction}
                    ownerWindow={win}
                  />

                  <DsaInlineTitleRenameOverlay
                    excalidrawAPI={standaloneApi}
                    dsaState={dsaMcpStatus.dsaState}
                    onExecuteAction={dsaMcpStatus.executeDsaAction}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />

                  <DsaInlineValueEditOverlay
                    excalidrawAPI={standaloneApi}
                    dsaState={dsaMcpStatus.dsaState}
                    onExecuteAction={dsaMcpStatus.executeDsaAction}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />

                  <DsaComponentPalette
                    hideFloatingTrigger={true}
                    isOpen={isPaletteOpen}
                    onToggleOpen={(open) => {
                      setIsPaletteOpen(open);
                      if (open) {
                        setIsVarPanelOpen(false);
                        setIsDevInspectorOpen(false);
                        if ((win?.innerWidth ?? 1280) <= 980) {
                          setIsOutlineOpen(false);
                        }
                      }
                    }}
                    dsaState={dsaMcpStatus.dsaState}
                    onExecuteAction={insertComponent}
                    onInsertNotebookBlock={handleInsertNotebookBlock}
                    onInsertNotebookTemplate={handleInsertNotebookTemplate}
                    ownerDocument={doc}
                  />

                  <DsaVariablePointerPanel
                    hideFloatingTrigger={true}
                    codeRequest={codeRequest}
                    isOpen={isVarPanelOpen}
                    onToggleOpen={(open) => {
                      setIsVarPanelOpen(open);
                      if (open) {
                        setIsPaletteOpen(false);
                        setIsDevInspectorOpen(false);
                        if ((win?.innerWidth ?? 1280) <= 980) {
                          setIsOutlineOpen(false);
                        }
                      }
                    }}
                    dsaState={dsaMcpStatus.dsaState}
                    learningSession={dsaMcpStatus.learningSession}
                    onExecuteAction={dsaMcpStatus.executeDsaAction}
                    onRestoreSnapshot={dsaMcpStatus.restoreDsaSnapshot}
                    onRecordStep={dsaMcpStatus.recordCheckpoint}
                    onNavigateLearning={dsaMcpStatus.navigateLearning}
                    onClearTimeline={dsaMcpStatus.clearTimeline}
                    ownerDocument={doc}
                  />

                  <DsaContextualToolbar
                    hideHistoryButtons={true}
                    topOffset={12}
                    dsaState={dsaMcpStatus.dsaState}
                    canUndo={unifiedHistory.canUndo}
                    canRedo={unifiedHistory.canRedo}
                    onExecuteAction={dsaMcpStatus.executeDsaAction}
                    onUndo={unifiedHistory.undo}
                    onRedo={unifiedHistory.redo}
                    rightPanelOpen={isVarPanelOpen || isPaletteOpen}
                    ownerDocument={doc}
                  />

                  <UnifiedShapeStyleBar
                    excalidrawAPI={standaloneApi}
                    selectedElements={selectedRawElements}
                    rightPanelOpen={isVarPanelOpen || isPaletteOpen}
                  />

                  <UnifiedBottomDock
                    excalidrawAPI={standaloneApi}
                    activeToolType={activeCanvasTool}
                    isPaletteOpen={isPaletteOpen}
                    isVarPanelOpen={isVarPanelOpen}
                    onTogglePalette={(open) => {
                      setIsPaletteOpen(open);
                      if (open) {
                        setIsVarPanelOpen(false);
                        setIsDevInspectorOpen(false);
                        if ((win?.innerWidth ?? 1280) <= 980) setIsOutlineOpen(false);
                      }
                    }}
                    onToggleVarPanel={(open) => {
                      setIsVarPanelOpen(open);
                      if (open) {
                        setIsPaletteOpen(false);
                        setIsDevInspectorOpen(false);
                        if ((win?.innerWidth ?? 1280) <= 980) setIsOutlineOpen(false);
                      }
                    }}
                    onStartWriting={startWriting}
                    onInsertSection={() => handleInsertNotebookBlock("section")}
                    onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />

                  <UnifiedCornerControls
                    canUndo={unifiedHistory.canUndo}
                    canRedo={unifiedHistory.canRedo}
                    onUndo={unifiedHistory.undo}
                    onRedo={unifiedHistory.redo}
                    pageIndex={Math.max(
                      0,
                      activeNotebook.pages.findIndex((p) => p.id === activePageId),
                    )}
                    pageCount={activeNotebook.pages.length}
                    activePageName={currentPage?.name || "Page 1"}
                    isOutlineOpen={isOutlineOpen}
                    onToggleOutline={() => {
                      setIsOutlineOpen((open) => {
                        const next = !open;
                        if (next && (win?.innerWidth ?? 1280) <= 980) {
                          setIsPaletteOpen(false);
                          setIsVarPanelOpen(false);
                        }
                        return next;
                      });
                    }}
                    zoomPercent={zoomPercent}
                    onZoomIn={() => {
                      if (!standaloneApi || standaloneApi.isDestroyed) return;
                      const z = Math.min(4, (standaloneApi.getAppState().zoom.value || 1) * 1.2);
                      standaloneApi.updateScene({ appState: { zoom: { value: z as any } } });
                    }}
                    onZoomOut={() => {
                      if (!standaloneApi || standaloneApi.isDestroyed) return;
                      const z = Math.max(0.2, (standaloneApi.getAppState().zoom.value || 1) / 1.2);
                      standaloneApi.updateScene({ appState: { zoom: { value: z as any } } });
                    }}
                    onResetZoom={() => {
                      if (!standaloneApi || standaloneApi.isDestroyed) return;
                      standaloneApi.updateScene({ appState: { zoom: { value: 1 as any } } });
                    }}
                    onFitToContent={() => {
                      if (!standaloneApi || standaloneApi.isDestroyed) return;
                      const boxes: Array<{ x: number; y: number; width: number; height: number }> = [];
                      for (const el of standaloneApi.getSceneElements()) {
                        if (!el.isDeleted) {
                          boxes.push({ x: el.x, y: el.y, width: el.width, height: el.height });
                        }
                      }
                      for (const b of notebookBlocks) {
                        boxes.push(blockBounds(b));
                      }
                      if (!boxes.length) {
                        standaloneApi.updateScene({
                          appState: { scrollX: 0, scrollY: 0, zoom: { value: 1 as any } },
                        });
                        return;
                      }
                      const minX = Math.min(...boxes.map((b) => b.x));
                      const minY = Math.min(...boxes.map((b) => b.y));
                      const maxX = Math.max(...boxes.map((b) => b.x + b.width));
                      const maxY = Math.max(...boxes.map((b) => b.y + b.height));
                      revealNotebookArea(
                        standaloneApi,
                        {
                          x: minX,
                          y: minY,
                          width: Math.max(80, maxX - minX),
                          height: Math.max(80, maxY - minY),
                        },
                        { force: true, outline: isOutlineOpen, panel: isPaletteOpen || isVarPanelOpen },
                      );
                    }}
                    onOpenShortcuts={() => setIsShortcutsOpen(true)}
                  />

                  <UnifiedContextMenu
                    open={contextMenuState.open}
                    clientX={contextMenuState.clientX}
                    clientY={contextMenuState.clientY}
                    onClose={() => setContextMenuState((s) => ({ ...s, open: false }))}
                    ownerDocument={doc}
                    ownerWindow={win}
                    items={(() => {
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
                                Object.values(dsaMcpStatus.dsaState?.pointers ?? {}).map((p) => p.name),
                              );
                              const name = ["i", "j", "k", "low", "mid", "high"].find((n) => !used.has(n)) ?? `p${used.size + 1}`;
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
                            onSelect: () => dsaMcpStatus.executeDsaAction("duplicate_structure", { structureId: sid }),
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
                            onSelect: () => dsaMcpStatus.executeDsaAction("remove_structure", { structureId: sid }),
                          });
                        } else if (dsaNodeId) {
                          items.push({
                            id: "dsa-node-dup",
                            label: "Duplicate node",
                            onSelect: () => dsaMcpStatus.executeDsaAction("duplicate_node", { nodeId: dsaNodeId }),
                          });
                          items.push({
                            id: "dsa-node-del",
                            label: "Delete node",
                            danger: true,
                            separatorBefore: true,
                            onSelect: () => dsaMcpStatus.executeDsaAction("remove_node", { nodeId: dsaNodeId }),
                          });
                        } else if (varName) {
                          items.push({
                            id: "dsa-var-del",
                            label: `Delete variable ${varName}`,
                            danger: true,
                            onSelect: () => dsaMcpStatus.executeDsaAction("remove_variable", { name: varName }),
                          });
                        }
                        return items;
                      }
                      if (hit && standaloneApi && !standaloneApi.isDestroyed) {
                        const selIds = new Set(
                          Object.keys(standaloneApi.getAppState().selectedElementIds || {}).filter(
                            (k) => standaloneApi.getAppState().selectedElementIds[k],
                          ),
                        );
                        if (selIds.size === 0) selIds.add(hit.id);
                        return [
                          {
                            id: "shape-duplicate",
                            label: "Duplicate",
                            shortcut: "⌘D",
                            onSelect: () => {
                              const els = standaloneApi.getSceneElementsIncludingDeleted();
                              const toDup = els.filter((e) => selIds.has(e.id) && !e.isDeleted);
                              const clones = toDup.map((el) => ({
                                ...el,
                                id: `${el.id}_dup_${Date.now().toString(36)}`,
                                x: el.x + 20,
                                y: el.y + 20,
                                version: el.version + 1,
                                versionNonce: Math.floor(Math.random() * 2147483647),
                              }));
                              const nextSel: Record<string, true> = {};
                              clones.forEach((c) => {
                                nextSel[c.id] = true;
                              });
                              standaloneApi.updateScene({
                                elements: [...els, ...clones],
                                appState: { selectedElementIds: nextSel },
                                captureUpdate: CaptureUpdateAction.IMMEDIATELY,
                              });
                            },
                          },
                          {
                            id: "shape-front",
                            label: "Bring to front",
                            separatorBefore: true,
                            onSelect: () => {
                              const els = standaloneApi.getSceneElementsIncludingDeleted();
                              const rest = els.filter((e) => !selIds.has(e.id));
                              const target = els.filter((e) => selIds.has(e.id));
                              standaloneApi.updateScene({
                                elements: [...rest, ...target],
                                captureUpdate: CaptureUpdateAction.IMMEDIATELY,
                              });
                            },
                          },
                          {
                            id: "shape-back",
                            label: "Send to back",
                            onSelect: () => {
                              const els = standaloneApi.getSceneElementsIncludingDeleted();
                              const rest = els.filter((e) => !selIds.has(e.id));
                              const target = els.filter((e) => selIds.has(e.id));
                              standaloneApi.updateScene({
                                elements: [...target, ...rest],
                                captureUpdate: CaptureUpdateAction.IMMEDIATELY,
                              });
                            },
                          },
                          {
                            id: "shape-lock",
                            label: hit.locked ? "Unlock" : "Lock",
                            onSelect: () => {
                              const els = standaloneApi.getSceneElementsIncludingDeleted();
                              standaloneApi.updateScene({
                                elements: els.map((e) =>
                                  selIds.has(e.id) ? newElementWith(e, { locked: !hit.locked }) : e,
                                ),
                                captureUpdate: CaptureUpdateAction.IMMEDIATELY,
                              });
                            },
                          },
                          {
                            id: "shape-delete",
                            label: "Delete",
                            shortcut: "Del",
                            danger: true,
                            separatorBefore: true,
                            onSelect: () => {
                              const els = standaloneApi.getSceneElementsIncludingDeleted();
                              standaloneApi.updateScene({
                                elements: els.map((e) =>
                                  selIds.has(e.id) ? newElementWith(e, { isDeleted: true }) : e,
                                ),
                                appState: { selectedElementIds: {} },
                                captureUpdate: CaptureUpdateAction.IMMEDIATELY,
                              });
                            },
                          },
                        ];
                      }
                      return [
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
                    })()}
                  />

                  <UnifiedCommandPalette
                    isOpen={isCommandPaletteOpen}
                    onClose={() => setIsCommandPaletteOpen(false)}
                    ownerDocument={doc}
                    commands={(() => {
                      const list: StudioCommandItem[] = [
                        { id: "ins-array", label: "Array", group: "Insert DSA", keywords: "list nums", onExecute: () => insertComponent("create_array", { values: [2, 7, 11, 15], label: "nums" }) },
                        { id: "ins-ll", label: "Linked list", group: "Insert DSA", keywords: "node singly", onExecute: () => insertComponent("create_linked_list", { values: [1, 2, 3, 4], label: "list" }) },
                        { id: "ins-dll", label: "Doubly linked list", group: "Insert DSA", keywords: "prev next", onExecute: () => insertComponent("create_linked_list", { values: [1, 2, 3], doubly: true, label: "dll" }) },
                        { id: "ins-stack", label: "Stack", group: "Insert DSA", keywords: "lifo push pop", onExecute: () => insertComponent("create_stack", { values: [10, 20, 30], label: "stack" }) },
                        { id: "ins-queue", label: "Queue", group: "Insert DSA", keywords: "fifo bfs", onExecute: () => insertComponent("create_queue", { values: [10, 20, 30], label: "queue" }) },
                        { id: "ins-tree", label: "Binary tree", group: "Insert DSA", keywords: "bst root node", onExecute: () => insertComponent("create_tree", { values: [10, 5, 15, 2, 7], label: "tree" }) },
                        { id: "ins-graph", label: "Graph", group: "Insert DSA", keywords: "vertex edge bfs dfs", onExecute: () => insertComponent("create_graph", { nodes: ["A", "B", "C", "D"], edges: [{ from: "A", to: "B" }, { from: "A", to: "C" }, { from: "B", to: "D" }], label: "graph" }) },
                        { id: "ins-dp", label: "DP table", group: "Insert DSA", keywords: "dynamic programming matrix grid", onExecute: () => insertComponent("create_dp_table", { rows: 4, cols: 4, label: "dp" }) },
                        { id: "ins-hashmap", label: "Hash map", group: "Insert DSA", keywords: "dict map count", onExecute: () => insertComponent("create_hashmap", { entries: [{ key: "a", value: 1 }, { key: "b", value: 2 }], label: "map" }) },
                        { id: "pat-two-ptr", label: "Pattern: Two pointers", group: "Insert DSA", keywords: "pattern template", onExecute: () => insertComponent("load_pattern", { pattern: "two_pointers" }) },
                        { id: "pat-bsearch", label: "Pattern: Binary search", group: "Insert DSA", keywords: "pattern low mid high", onExecute: () => insertComponent("load_pattern", { pattern: "binary_search" }) },
                        { id: "pat-window", label: "Pattern: Sliding window", group: "Insert DSA", keywords: "pattern subarray", onExecute: () => insertComponent("load_pattern", { pattern: "sliding_window" }) },
                        { id: "note-write", label: "Write note", group: "Notes & templates", shortcut: "T", onExecute: startWriting },
                        { id: "note-problem", label: "Problem statement", group: "Notes & templates", keywords: "leetcode prompt", onExecute: () => handleInsertNotebookBlock("problem") },
                        { id: "note-code", label: "Code block", group: "Notes & templates", keywords: "python java cpp js", onExecute: () => handleInsertNotebookBlock("code") },
                        { id: "note-section", label: "Section frame", group: "Notes & templates", shortcut: "S", keywords: "approach group", onExecute: () => handleInsertNotebookBlock("section") },
                        { id: "note-mistake", label: "Mistake note", group: "Notes & templates", keywords: "bug sticky error", onExecute: () => handleInsertNotebookBlock("sticky", { preset: "mistake" }) },
                        { id: "note-checklist", label: "Checklist", group: "Notes & templates", keywords: "todo edge cases", onExecute: () => handleInsertNotebookBlock("checklist") },
                        { id: "tpl-problem", label: "Template: Problem sheet", group: "Notes & templates", onExecute: () => handleInsertNotebookTemplate("problem_sheet") },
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
                      for (const s of Object.values(dsaMcpStatus.dsaState?.structures ?? {})) {
                        list.push({
                          id: `struct-${s.id}`,
                          label: `Focus ${s.label || s.id}`,
                          group: "Navigate",
                          meta: s.kind.replace("_", " "),
                          onExecute: () => {
                            if (!standaloneApi) return;
                            const els = standaloneApi
                              .getSceneElements()
                              .filter((el) => !el.isDeleted && el.customData?.dsaStructureId === s.id);
                            if (!els.length) return;
                            const minX = Math.min(...els.map((e) => e.x));
                            const minY = Math.min(...els.map((e) => e.y));
                            const maxX = Math.max(...els.map((e) => e.x + e.width));
                            const maxY = Math.max(...els.map((e) => e.y + e.height));
                            revealNotebookArea(
                              standaloneApi,
                              { x: minX, y: minY, width: Math.max(40, maxX - minX), height: Math.max(40, maxY - minY) },
                              { force: true, outline: isOutlineOpen, panel: isPaletteOpen || isVarPanelOpen },
                            );
                          },
                        });
                      }
                      list.push(
                        { id: "app-theme", label: appTheme === "dark" ? "Switch to light mode" : "Switch to dark mode", group: "Canvas & app", keywords: "theme dark light", onExecute: () => setAppTheme((t) => (t === "dark" ? "light" : "dark")) },
                        { id: "app-grid", label: gridModeEnabled ? "Hide grid" : "Show grid", group: "Canvas & app", onExecute: () => setGridModeEnabled((g) => !g) },
                        { id: "app-snap", label: objectsSnapModeEnabled ? "Disable object snapping" : "Enable object snapping", group: "Canvas & app", onExecute: () => setObjectsSnapModeEnabled((s) => !s) },
                        { id: "app-trace", label: "Toggle variables & trace panel", group: "Canvas & app", shortcut: "F", onExecute: () => setIsVarPanelOpen((v) => !v) },
                        { id: "app-outline", label: "Toggle pages & outline sidebar", group: "Canvas & app", onExecute: () => setIsOutlineOpen((v) => !v) },
                        { id: "app-insert", label: "Toggle insert palette", group: "Canvas & app", shortcut: "D", onExecute: () => setIsPaletteOpen((v) => !v) },
                        { id: "app-shortcuts", label: "Keyboard shortcuts", group: "Canvas & app", shortcut: "?", onExecute: () => setIsShortcutsOpen(true) },
                      );
                      return list;
                    })()}
                  />

                  <UnifiedShortcutsModal
                    isOpen={isShortcutsOpen}
                    onClose={() => setIsShortcutsOpen(false)}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />

                  <DsaDeveloperInspector
                    isOpen={isDevInspectorOpen}
                    onClose={() => setIsDevInspectorOpen(false)}
                    status={dsaMcpStatus}
                  />

                  {/* Headless Whiteboard Pages State Manager (rendered inside Left Navigator) */}
                  <WhiteboardPagesBar
                    key={`pages-${activeNotebook.id}`}
                    headless={true}
                    pageActionsRef={pageActionsRef}
                    initialPageId={activePageId}
                    initialPages={activeNotebook.pages}
                    currentState={dsaMcpStatus.dsaState}
                    currentLearningSession={dsaMcpStatus.learningSession}
                    currentNotebookBlocks={notebookBlocks}
                    addPageRef={addPageRef}
                    switchPageRef={switchPageRef}
                    excalidrawAPI={standaloneApi}
                    lessonId={activeNotebook.id}
                    role={effectiveUser?.role === "student" ? "student" : "teacher"}
                    canEditPages={true}
                    onPagesChange={handleNotebookPagesChange}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />

                  {!attached && lessonCard}

                  {!workspace.related && !hidingSolution && dsaMcpStatus.learningSession && (isLessonDismissed || (attached && lessonOffscreen)) && (
                    <div className="notebook-lesson-restore"
                      style={{
                        position: "absolute",
                        bottom: "68px",
                        left: "50%",
                        transform: "translateX(-50%)",
                        zIndex: SZ_LAYERS.FLOATING_CONTROLS,
                        pointerEvents: "auto",
                      }}
                    >
                      <button
                        type="button"
                        data-testid="lesson-restore-pill"
                        onClick={() => {
                          if (isLessonDismissed) setIsLessonDismissed(false);
                          else if (attached && standaloneApi) {
                            revealNotebookArea(standaloneApi, layout, { force: true });
                          }
                        }}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          height: "30px",
                          padding: "0 12px",
                          borderRadius: "9999px",
                          border: "1px solid var(--studio-accent-border, #bfdbfe)",
                          background: "var(--studio-surface, rgba(255, 255, 255, 0.96))",
                          color: "var(--studio-accent-text, #2563eb)",
                          fontSize: "12px",
                          fontWeight: 600,
                          boxShadow: "var(--studio-shadow-md, 0 2px 10px rgba(9, 9, 11, 0.08))",
                          cursor: "pointer",
                        }}
                      >
                        <span>{isLessonDismissed ? "Show timeline" : "Find lesson"}</span>
                        <span style={{ color: "var(--studio-text-muted, #71717a)", fontWeight: 500 }}>
                          ({Math.max(1, dsaMcpStatus.learningSession.currentStepIndex + 1)}/
                          {dsaMcpStatus.learningSession.steps.length})
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Whisper-quiet Non-blocking Empty-State Prompt */}
                  {!hasCanvasContent && !isPaletteOpen && !isVarPanelOpen && !dsaMcpStatus.learningSession && (
                    <div
                      data-testid="dsa-empty-state"
                      style={{
                        position: "absolute",
                        bottom: "70px",
                        left: "50%",
                        transform: "translateX(-50%)",
                        pointerEvents: "none",
                        zIndex: SZ_LAYERS.FLOATING_CONTROLS - 1,
                      }}
                    >
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "10px",
                          padding: "6px 8px 6px 14px",
                          borderRadius: "9999px",
                          border: "1px solid #e4e4e7",
                          background: "rgba(255, 255, 255, 0.92)",
                          backdropFilter: "blur(8px)",
                          pointerEvents: "auto",
                          boxShadow: "0 2px 10px rgba(9, 9, 11, 0.06)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <span style={{ fontSize: "12px", color: "#52525b" }}>
                          Blank canvas
                        </span>
                        <button
                          type="button"
                          data-testid="empty-state-open-palette-btn"
                          onClick={() => {
                            setIsVarPanelOpen(false);
                            setIsPaletteOpen(true);
                          }}
                          style={{
                            padding: "5px 12px",
                            fontSize: "12px",
                            fontWeight: 500,
                            color: "#ffffff",
                            backgroundColor: "#2563eb",
                            border: "none",
                            borderRadius: "9999px",
                            cursor: "pointer",
                          }}
                        >
                          + Insert
                        </button>
                        <button
                          type="button"
                          data-testid="empty-state-connect-mcp-btn"
                          onClick={() => setIsMcpModalOpen(true)}
                          style={{
                            padding: "5px 10px",
                            fontSize: "12px",
                            fontWeight: 500,
                            color: "#52525b",
                            backgroundColor: "transparent",
                            border: "none",
                            borderRadius: "9999px",
                            cursor: "pointer",
                          }}
                        >
                          Connect AI
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* Quick Join Modal (Shared Portal Modal) */}
      <SmartZeroModal
        isOpen={isQuickJoinOpen}
        onClose={() => setIsQuickJoinOpen(false)}
        title="Join Classroom"
        subtitle="Enter the 6-character room code from your teacher:"
        maxWidth={400}
        testId="quick-join-modal-overlay"
        ownerDocument={doc}
        ownerWindow={win}
        footer={
          <>
            <button
              type="button"
              data-testid="quick-join-cancel-btn"
              onClick={() => setIsQuickJoinOpen(false)}
              style={{
                padding: "8px 14px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#64748b",
                backgroundColor: "transparent",
                border: "none",
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="quick-join-submit-btn"
              disabled={!quickJoinInput.trim()}
              onClick={handleQuickJoinSubmit as any}
              style={{
                padding: "8px 18px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#ffffff",
                backgroundColor: "#2563eb",
                border: "none",
                borderRadius: "8px",
                cursor: !quickJoinInput.trim() ? "not-allowed" : "pointer",
                opacity: !quickJoinInput.trim() ? 0.6 : 1,
                boxShadow: "0 2px 4px rgba(37, 99, 235, 0.2)",
              }}
            >
              Join
            </button>
          </>
        }
      >
        <form onSubmit={handleQuickJoinSubmit}>
          <input
            data-testid="quick-join-input"
            type="text"
            value={quickJoinInput}
            onChange={(e) => setQuickJoinInput(e.target.value.toUpperCase())}
            placeholder="XXX-XXX"
            maxLength={7}
            autoFocus
            className="sz-glass-input"
            style={{
              width: "100%",
              padding: "12px",
              fontSize: "18px",
              fontWeight: 700,
              textAlign: "center",
              letterSpacing: "0.1em",
              fontFamily: "monospace",
              borderRadius: "10px",
              outline: "none",
              boxSizing: "border-box",
            }}
          />
        </form>
      </SmartZeroModal>

      {/* Sign In / Registration Modal */}
      <SmartZeroModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setAuthModalRole(undefined);
        }}
        title={
          authModalRole === "teacher"
            ? "Teacher Sign In"
            : authModalRole === "student"
              ? "Student Sign In"
              : authModalRole === "personal"
                ? "Personal Account"
                : "Sign In to DSA Notebook"
        }
        subtitle="Access your personalized workspace, classes & notebook library"
        maxWidth={460}
        testId="auth-portal-modal"
        ownerDocument={doc}
        ownerWindow={win}
      >
        <AuthPortal
          portalRole={authModalRole}
          onSuccess={(u) => {
            setIsAuthModalOpen(false);
            setAuthModalRole(undefined);
            if (u.role === "teacher" || u.role === "admin") {
              handleSwitchMode("teacher");
            } else if (u.role === "student") {
              handleSwitchMode("student");
            } else {
              handleSwitchMode("home");
            }
          }}
          ownerDocument={doc}
          ownerWindow={win}
        />
      </SmartZeroModal>

      {/* About DSA Notebook Modal */}
      <SmartZeroModal
        isOpen={isAboutModalOpen}
        onClose={() => setIsAboutModalOpen(false)}
        title="About DSA Notebook"
        subtitle="MCP-FIRST VISUAL DSA WHITEBOARD"
        maxWidth={440}
        testId="about-smart-zero-modal"
        ownerDocument={doc}
        ownerWindow={win}
        footer={
          <button
            type="button"
            className="sz-glass-button sz-glass-button--primary"
            onClick={() => setIsAboutModalOpen(false)}
            style={{
              padding: "8px 18px",
              borderRadius: "10px",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Close
          </button>
        }
      >
        <div style={{ fontSize: "13.5px", lineHeight: 1.6, color: "#334155" }}>
          <p style={{ marginTop: 0 }}>
            <strong>DSA Notebook</strong> is an interactive Excalidraw-style whiteboard that exposes live, stateful Data Structures and Algorithms components over the Model Context Protocol (MCP).
          </p>
          <p style={{ marginBottom: 0, color: "#64748b", fontSize: "12.5px" }}>
            Connect Claude, Gemini, or any MCP client without entering API keys—or draw, annotate, and explore notebooks directly on the canvas.
          </p>
        </div>
      </SmartZeroModal>
    </div>
  );
};
