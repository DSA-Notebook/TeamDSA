import { entryMode } from "./homepage/landingRoutes";
import { seedNotebook, starterTitle, type Starter } from "./homepage/data/notebookStarters";
import { useUnifiedHistory } from "../notebook/useUnifiedHistory";
import { defaultPreferences, type StudentPreferences } from "../../../server/dsa/studentPreferences";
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
import { TeacherStudio } from "../teacher/TeacherStudio";
import { StudentSpace } from "../student/StudentSpace";
import type { AddPageOptions } from "../components/whiteboard/WhiteboardPagesBar";
import { AuthPortal } from "../platform/auth/AuthPortal";
import { usePlatformAuth } from "../platform/context/PlatformAuthContext";
import { useRouter } from "../platform/router/useRouter";
import { resolveDomOwnership } from "../platform/utils/domOwnership";
import { useGlobalHeadingChoreography } from "../platform/motion/headingChoreography";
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
  exportNotebookJsonPayload,
} from "../platform/storage/notebookStore";
import { Welcome } from "./homepage/sections/Welcome";
import { HomePage } from "./HomePage";
import type { DsaNotebookState } from "../../../server/dsa/dsaStateModel";
import { useDsaMcpBridge } from "../dsa-mcp/useDsaMcpBridge";
import type { NotebookBlock } from "../notebook/notebookTypes";
import { isBlockInsideSection, maskApproaches } from "../notebook/notebookUtils";
import { syncProblem } from "../notebook/approaches";
import { openLibrary } from "../platform/storage/notebookDatabase";
import { useAppShellStudioState } from "./app-shell/useAppShellStudioState";
import { useNotebookLayoutEffects } from "./app-shell/useNotebookLayoutEffects";
import { useNotebookBlockActions } from "./app-shell/useNotebookBlockActions";
import { WhiteboardLessonCard } from "./app-shell/WhiteboardLessonCard";
import { AppShellHeader } from "./app-shell/AppShellHeader";
import { GuestNotebookBanner } from "./app-shell/GuestNotebookBanner";
import { TeacherRestrictedView } from "./app-shell/TeacherRestrictedView";
import { WhiteboardStage } from "./app-shell/WhiteboardStage";
import { AppShellModals } from "./app-shell/AppShellModals";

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

  const path = router.pathname || "/";
  const requestedId = ["/", "/notebook", "/whiteboard"].includes(path)
    ? router.query.get("notebook") : null;
  const missingNotebook = useMemo(() => Boolean(requestedId &&
    !listNotebooksForOwner(effectiveUser?.id, win).some(n => n.id === requestedId)),
    [requestedId, effectiveUser?.id, win]);
  // Back should restore the original landing page even after the first save.
  // A fresh visit still resumes the guest's most recent notebook.
  const hadNotebookOnEntry = useMemo(
    () => listNotebooksForOwner(effectiveUser?.id, win).length > 0,
    [effectiveUser?.id, win],
  );
  const [landingRequest, repeatLandingRequest] = React.useReducer(
    (count: number) => count + 1, 0,
  );
  const resolveEntry = () => {
    if (initialMode && path === "/" && !router.search) return initialMode;
    if (missingNotebook && !directJoinCodeFromUrl) return "home";
    return entryMode(path, router.search, effectiveUser?.role, hadNotebookOnEntry);
  };
  const [mode, setMode] = useState<AppExperienceMode>(resolveEntry);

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

  const {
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
  } = useAppShellStudioState({
    mode,
    standaloneApi,
    doc,
    win,
  });

  // Active multi-notebook state (auto-creates Notebook 1 when entering whiteboard directly)
  const [activeNotebook, setActiveNotebook] = useState<NotebookRecord | null>(() => {
    const list = listNotebooksForOwner(effectiveUser?.id, win);
    const activeId = requestedId || getActiveNotebookId(win);
    const existing = list.find(n => n.id === activeId) || list[0];
    if (existing) return existing;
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
    if (directJoinCodeFromUrl && directJoinCodeFromUrl !== roomCodeToJoin) {
      setRoomCodeToJoin(directJoinCodeFromUrl);
      setMode("student");
    }
  }, [directJoinCodeFromUrl, roomCodeToJoin]);

  // Re-evaluate the destination on navigation, never on an autosave.
  useEffect(() => {
    const destination = resolveEntry();
    setMode(destination);
    const list = listNotebooksForOwner(effectiveUser?.id, win);
    const id = requestedId || getActiveNotebookId(win);
    const next = list.find(n => n.id === id) || list[0];
    if (destination === "whiteboard" && next) setActiveNotebookId(next.id, win);
    setActiveNotebook(current => current?.id === next?.id ? current : next ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, router.search, initialMode, win, effectiveUser?.role, effectiveUser?.id]);

  const handleSwitchMode = (newMode: AppExperienceMode) => {
    setMode(newMode);
    if (router?.navigate) {
      if (newMode === "home") router.navigate("/classroom");
      else if (newMode === "teacher") router.navigate("/teacher");
      else if (newMode === "student") router.navigate("/student");
      else if (newMode === "whiteboard") router.navigate("/notebook");
    }
  };

  const handleCreateNotebookAndOpen = (starter?: Starter) => {
    const created = createNotebook(
      {
        ownerId: effectiveUser?.id,
        title: starter && starterTitle(starter),
        initializePage: starter ? (id, page) => seedNotebook(starter, id, page, (win?.innerWidth ?? 1280) <= 800) : undefined,
      },
      win,
    );
    setActiveNotebook(created);
    setNotebooksVersion((v) => v + 1);
    handleSwitchMode("whiteboard");
  };

  const [showWelcome, setShowWelcome] = useState(false);
  const welcomeKey = `dsa:welcome:${effectiveUser?.id ?? "guest"}`;
  const startFromLanding = () => {
    let completed = false;
    try {
      completed = win?.localStorage.getItem(welcomeKey) === "1";
    } catch {
      // Private browsing can disable persistent storage.
    }
    if (!recentNotebooks.length && !completed) {
      setShowWelcome(true);
    } else {
      handleCreateNotebookAndOpen();
    }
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
  const {
    notice,
    insertComponent,
    layout,
    attached,
    saveLessonLayout,
  } = useNotebookLayoutEffects({
    mode,
    doc,
    win,
    standaloneApi,
    activeNotebook,
    activeNotebookRef,
    setActiveNotebook,
    currentPage,
    activePageId,
    notebookBlocks,
    dsaMcpStatus,
    addPageRef,
    isLessonDismissed,
    setIsLessonDismissed,
    lastLessonSigRef,
    unifiedHistory,
  });

  applyHistoryDsaRef.current = dsaMcpStatus.applyHistorySnapshot;
  syncNotebookBlocksRef.current = dsaMcpStatus.syncNotebookBlocks;

  const {
    writingId,
    setWritingId,
    handleChangeNotebookBlocks,
    handleInsertNotebookBlock,
    startWriting,
    handleFocusNotebookBlock,
    handleReorderSection,
    handleShiftSectionRegion,
    workspace,
    pinnedProblem,
    handleNavigatePageLink,
    handleNavigateToBlock,
    handleInsertNotebookTemplate,
    hasCanvasContent,
    handleNotebookPagesChange,
    handleWhiteboardSceneChange,
  } = useNotebookBlockActions({
    mode,
    doc,
    win,
    containerRef,
    standaloneApi,
    activeNotebook,
    activeNotebookRef,
    setActiveNotebook,
    currentPage,
    activePageId,
    preferences,
    visitedPage,
    visitKey,
    originalBlocks,
    notebookBlocks,
    persistNotebookBlocks,
    unifiedHistory,
    dsaMcpStatus,
    isOutlineOpen,
    setIsOutlineOpen,
    isPaletteOpen,
    setIsPaletteOpen,
    isVarPanelOpen,
    setIsVarPanelOpen,
    pendingFocusBlockIdRef,
    addPageRef,
    switchPageRef,
  });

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
    <WhiteboardLessonCard
      activePageId={activePageId}
      layout={layout}
      saveLessonLayout={saveLessonLayout}
      setLessonOffscreen={setLessonOffscreen}
      dsaMcpStatus={dsaMcpStatus}
      win={win}
      notebookBlocks={notebookBlocks}
      attached={attached}
      standaloneApi={standaloneApi}
      isOutlineOpen={isOutlineOpen}
      isPaletteOpen={isPaletteOpen}
      isVarPanelOpen={isVarPanelOpen}
      handleFocusNotebookBlock={handleFocusNotebookBlock}
      setIsPaletteOpen={setIsPaletteOpen}
      setIsOutlineOpen={setIsOutlineOpen}
      setCodeRequest={setCodeRequest}
      setIsVarPanelOpen={setIsVarPanelOpen}
      handleChangeNotebookBlocks={handleChangeNotebookBlocks}
      setIsLessonDismissed={setIsLessonDismissed}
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
      {mode === "home" && showWelcome && (
        <Welcome
          doc={doc}
          win={win}
          onClose={() => setShowWelcome(false)}
          onChoose={(choice) => {
            setShowWelcome(false);
            try {
              win?.localStorage.setItem(welcomeKey, "1");
            } catch {
              // The choice still works without storage.
            }
            if (choice === "playground") {
              if (path === "/playground") {
                repeatLandingRequest();
              } else {
                router.navigate("/playground");
              }
            } else {
              handleCreateNotebookAndOpen(choice);
            }
          }}
        />
      )}
      {/* Header: Floating Liquid Glass pills on Homepage (zero strip); full bar inside workspaces */}
      <AppShellHeader
        navigate={(url) => {
          if (url === path + router.search || (url === "/?mode=home" && path === "/" && !missingNotebook)) {
            repeatLandingRequest();
          } else {
            router.navigate(url);
          }
        }}
        onGetStarted={startFromLanding}
        mode={mode}
        effectiveUser={effectiveUser}
        activeNotebook={activeNotebook}
        activeNotebookRef={activeNotebookRef}
        setActiveNotebook={setActiveNotebook}
        setNotebooksVersion={setNotebooksVersion}
        activePageId={activePageId}
        standaloneApi={standaloneApi}
        apiBaseUrl={apiBaseUrl}
        doc={doc}
        win={win}
        savePreferences={savePreferences}
        managerRef={managerRef}
        handleSwitchMode={handleSwitchMode}
        dsaMcpStatus={dsaMcpStatus}
        isOutlineOpen={isOutlineOpen}
        setIsOutlineOpen={setIsOutlineOpen}
        setIsPaletteOpen={setIsPaletteOpen}
        setIsVarPanelOpen={setIsVarPanelOpen}
        isDevInspectorOpen={isDevInspectorOpen}
        setIsDevInspectorOpen={setIsDevInspectorOpen}
        appTheme={appTheme}
        setAppTheme={setAppTheme}
        gridModeEnabled={gridModeEnabled}
        setGridModeEnabled={setGridModeEnabled}
        objectsSnapModeEnabled={objectsSnapModeEnabled}
        setObjectsSnapModeEnabled={setObjectsSnapModeEnabled}
        setIsShortcutsOpen={setIsShortcutsOpen}
        setIsCommandPaletteOpen={setIsCommandPaletteOpen}
        isMcpModalOpen={isMcpModalOpen}
        setIsMcpModalOpen={setIsMcpModalOpen}
        isLessonDismissed={isLessonDismissed}
        setIsLessonDismissed={setIsLessonDismissed}
        attached={attached}
        layout={layout}
        setIsQuickJoinOpen={setIsQuickJoinOpen}
        profileAnchorRef={profileAnchorRef}
        isProfileOpen={isProfileOpen}
        setIsProfileOpen={setIsProfileOpen}
        auth={auth}
        setAuthModalRole={setAuthModalRole}
        setIsAuthModalOpen={setIsAuthModalOpen}
        setIsAboutModalOpen={setIsAboutModalOpen}
        persistNotebookBlocks={persistNotebookBlocks}
        unifiedHistory={unifiedHistory}
      />

      {/* Main Experience Stage */}
      <main
        data-testid="app-shell-main-stage"
        style={{ flex: 1, position: "relative", overflow: "hidden", display: "flex", flexDirection: "column" }}
      >
        {pendingGuestNotebooksCount > 0 && !guestAssociationBannerDismissed && effectiveUser && !effectiveUser.isGuest && (
          <GuestNotebookBanner
            mode={mode}
            pendingGuestNotebooksCount={pendingGuestNotebooksCount}
            effectiveUser={effectiveUser}
            apiBaseUrl={apiBaseUrl}
            win={win}
            setGuestAssociationBannerDismissed={setGuestAssociationBannerDismissed}
            setActiveNotebook={setActiveNotebook}
            setNotebooksVersion={setNotebooksVersion}
          />
        )}

        <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
          {mode === "home" ? (
            <HomePage
              notebooks={recentNotebooks}
              onCreateNotebook={startFromLanding}
              onShowWelcome={() => setShowWelcome(true)}
              onStart={handleCreateNotebookAndOpen}
              activeNotebookId={activeNotebook?.id}
              onNavigate={router.navigate}
              landingRequest={landingRequest}
              path={missingNotebook ? "/library" : path}
              missingNotebook={missingNotebook}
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
            <TeacherRestrictedView
              effectiveUser={effectiveUser}
              handleSwitchMode={handleSwitchMode}
              setMode={setMode}
              doc={doc}
              win={win}
            />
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
                <WhiteboardStage
                  activeNotebook={activeNotebook}
                  activeNotebookRef={activeNotebookRef}
                  setActiveNotebook={setActiveNotebook}
                  currentPage={currentPage}
                  activePageId={activePageId}
                  initialNotebookElements={initialNotebookElements}
                  preferences={preferences}
                  effectiveUser={effectiveUser}
                  standaloneApi={standaloneApi}
                  setStandaloneApi={setStandaloneApi}
                  appTheme={appTheme}
                  setAppTheme={setAppTheme}
                  gridModeEnabled={gridModeEnabled}
                  setGridModeEnabled={setGridModeEnabled}
                  objectsSnapModeEnabled={objectsSnapModeEnabled}
                  setObjectsSnapModeEnabled={setObjectsSnapModeEnabled}
                  activeCanvasTool={activeCanvasTool}
                  zoomPercent={zoomPercent}
                  selectedRawElements={selectedRawElements}
                  contextMenuState={contextMenuState}
                  setContextMenuState={setContextMenuState}
                  isCommandPaletteOpen={isCommandPaletteOpen}
                  setIsCommandPaletteOpen={setIsCommandPaletteOpen}
                  isShortcutsOpen={isShortcutsOpen}
                  setIsShortcutsOpen={setIsShortcutsOpen}
                  isPaletteOpen={isPaletteOpen}
                  setIsPaletteOpen={setIsPaletteOpen}
                  isVarPanelOpen={isVarPanelOpen}
                  setIsVarPanelOpen={setIsVarPanelOpen}
                  isOutlineOpen={isOutlineOpen}
                  setIsOutlineOpen={setIsOutlineOpen}
                  isDevInspectorOpen={isDevInspectorOpen}
                  setIsDevInspectorOpen={setIsDevInspectorOpen}
                  isPinnedProblemExpanded={isPinnedProblemExpanded}
                  setIsPinnedProblemExpanded={setIsPinnedProblemExpanded}
                  isLessonDismissed={isLessonDismissed}
                  setIsLessonDismissed={setIsLessonDismissed}
                  lessonOffscreen={lessonOffscreen}
                  setIsMcpModalOpen={setIsMcpModalOpen}
                  codeRequest={codeRequest}
                  hasCanvasContent={hasCanvasContent}
                  notebookBlocks={notebookBlocks}
                  pinnedProblem={pinnedProblem}
                  writingId={writingId}
                  setWritingId={setWritingId}
                  attached={attached}
                  layout={layout}
                  lessonCard={lessonCard}
                  hidingSolution={hidingSolution}
                  notice={notice}
                  insertComponent={insertComponent}
                  dsaMcpStatus={dsaMcpStatus}
                  unifiedHistory={unifiedHistory}
                  workspace={workspace}
                  handleWhiteboardSceneChange={handleWhiteboardSceneChange}
                  handleChangeNotebookBlocks={handleChangeNotebookBlocks}
                  handleInsertNotebookBlock={handleInsertNotebookBlock}
                  handleInsertNotebookTemplate={handleInsertNotebookTemplate}
                  handleFocusNotebookBlock={handleFocusNotebookBlock}
                  handleNavigatePageLink={handleNavigatePageLink}
                  handleNavigateToBlock={handleNavigateToBlock}
                  handleShiftSectionRegion={handleShiftSectionRegion}
                  handleReorderSection={handleReorderSection}
                  handleNotebookPagesChange={handleNotebookPagesChange}
                  startWriting={startWriting}
                  pageActionsRef={pageActionsRef}
                  addPageRef={addPageRef}
                  switchPageRef={switchPageRef}
                  doc={doc}
                  win={win}
                />
              )}
            </>
          )}
        </div>
      </main>

      <AppShellModals
        isQuickJoinOpen={isQuickJoinOpen}
        setIsQuickJoinOpen={setIsQuickJoinOpen}
        quickJoinInput={quickJoinInput}
        setQuickJoinInput={setQuickJoinInput}
        handleQuickJoinSubmit={handleQuickJoinSubmit}
        isAuthModalOpen={isAuthModalOpen}
        setIsAuthModalOpen={setIsAuthModalOpen}
        authModalRole={authModalRole}
        setAuthModalRole={setAuthModalRole}
        isAboutModalOpen={isAboutModalOpen}
        setIsAboutModalOpen={setIsAboutModalOpen}
        handleSwitchMode={handleSwitchMode}
        doc={doc}
        win={win}
      />
    </div>
  );
};
