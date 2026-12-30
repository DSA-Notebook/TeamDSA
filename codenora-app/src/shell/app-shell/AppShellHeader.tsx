import { landingLinks } from "../homepage/landingRoutes";
import React from "react";

import { CaptureUpdateAction, newElementWith } from "@excalidraw/element";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { NotebookWorkspaceBar } from "../../components/whiteboard/NotebookWorkspaceBar";
import { SmartZeroProfileDropdown } from "../../platform/auth/SmartZeroProfileDropdown";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { SZ_GLASS } from "../../platform/constants/liquidGlass";
import {
  type NotebookRecord,
  setActiveNotebookId,
} from "../../platform/storage/notebookStore";
import { SmartZeroMark } from "../../../components/SmartZeroLogo";
import {
  IconTeacher,
  IconStudent,
  IconWhiteboard,
  IconKey,
} from "../../components/icons/PlatformIcons";
import {
  DsaStateEngine,
  type DsaNotebookState,
} from "../../../../server/dsa/dsaStateModel";

import { shortcutLabels } from "../../studio/shortcutLabels";
import { McpStatusWidget } from "../../dsa-mcp/McpStatusWidget";

import { revealNotebookArea } from "../../notebook/notebookLayout";

import type { useDsaMcpBridge } from "../../dsa-mcp/useDsaMcpBridge";
import type { LessonLayout } from "../../notebook/lessonLayout";

import type { NotebookBlock } from "../../notebook/notebookTypes";
import type { StudentPreferences } from "../../../../server/dsa/studentPreferences";
import type { AppExperienceMode, AppUserProfile } from "../types";

export interface AppShellHeaderProps {
  onGetStarted: () => void;
  navigate: (path: string) => void;
  mode: AppExperienceMode;
  effectiveUser: AppUserProfile | null;
  activeNotebook: NotebookRecord | null;
  activeNotebookRef: React.MutableRefObject<NotebookRecord | null>;
  setActiveNotebook: React.Dispatch<
    React.SetStateAction<NotebookRecord | null>
  >;
  setNotebooksVersion: React.Dispatch<React.SetStateAction<number>>;
  activePageId: string;
  standaloneApi: ExcalidrawImperativeAPI | null;
  apiBaseUrl: string;
  doc: Document | undefined;
  win: Window | undefined;
  savePreferences: (preferences: StudentPreferences) => void;
  managerRef: React.RefObject<(() => void) | null>;
  handleSwitchMode: (newMode: AppExperienceMode) => void;
  dsaMcpStatus: ReturnType<typeof useDsaMcpBridge>;
  isOutlineOpen: boolean;
  setIsOutlineOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsVarPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isDevInspectorOpen: boolean;
  setIsDevInspectorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  appTheme: "light" | "dark";
  setAppTheme: React.Dispatch<React.SetStateAction<"light" | "dark">>;
  gridModeEnabled: boolean;
  setGridModeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  objectsSnapModeEnabled: boolean;
  setObjectsSnapModeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  setIsShortcutsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsCommandPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isMcpModalOpen: boolean;
  setIsMcpModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isLessonDismissed: boolean;
  setIsLessonDismissed: React.Dispatch<React.SetStateAction<boolean>>;
  attached: boolean;
  layout: LessonLayout | undefined;
  setIsQuickJoinOpen: React.Dispatch<React.SetStateAction<boolean>>;
  profileAnchorRef: React.RefObject<HTMLDivElement | null>;
  isProfileOpen: boolean;
  setIsProfileOpen: React.Dispatch<React.SetStateAction<boolean>>;
  auth: {
    logout: () => Promise<void>;
    setActiveRole: (role: "teacher" | "student" | "personal") => void;
  } | null;
  setAuthModalRole: React.Dispatch<
    React.SetStateAction<"teacher" | "student" | "personal" | undefined>
  >;
  setIsAuthModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAboutModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  persistNotebookBlocks: (nextBlocks: NotebookBlock[]) => void;
  unifiedHistory: {
    recordCompound: (
      entry: {
        canvas?: boolean;
        dsa?: {
          before: DsaNotebookState;
          after: DsaNotebookState;
          beforeLayout: Record<string, { originX: number; originY: number }>;
          afterLayout: Record<string, { originX: number; originY: number }>;
        };
        blocks?: { before: NotebookBlock[]; after: NotebookBlock[] };
      },
      apply: () => void,
    ) => void;
  };
}

function LandingNav({
  navigate,
  open,
  returning,
}: {
  navigate: (path: string) => void;
  open: () => void;
  returning: boolean;
}) {
  const [expanded, setExpanded] = React.useState(false);
  return (
    <nav
      className="landing-nav sz-home-glass-pill"
      aria-label="Explore DSA Notebook"
      onKeyDown={(event) => {
        if (event.key === "Escape") setExpanded(false);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setExpanded(false);
      }}
    >
      <button
        className="landing-menu"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        Menu ⌄
      </button>
      <div className="landing-links" data-open={expanded}>
        {landingLinks
          .filter(([url]) => !returning || url !== "/library")
          .map(([url, label]) => (
            <a
              key={url}
              href={url}
              onClick={(event) => {
                if (
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                setExpanded(false);
                navigate(url);
              }}
            >
              {label}
            </a>
          ))}
        <button
          onClick={() => {
            setExpanded(false);
            open();
          }}
        >
          {returning ? "My notebooks" : "Get started"}
        </button>
      </div>
    </nav>
  );
}

export const AppShellHeader: React.FC<AppShellHeaderProps> = ({
  navigate,
  onGetStarted,
  mode,
  effectiveUser,
  activeNotebook,
  activeNotebookRef,
  setActiveNotebook,
  setNotebooksVersion,
  activePageId,
  standaloneApi,
  apiBaseUrl,
  doc,
  win,
  savePreferences,
  managerRef,
  handleSwitchMode,
  dsaMcpStatus,
  isOutlineOpen,
  setIsOutlineOpen,
  setIsPaletteOpen,
  setIsVarPanelOpen,
  isDevInspectorOpen,
  setIsDevInspectorOpen,
  appTheme,
  setAppTheme,
  gridModeEnabled,
  setGridModeEnabled,
  objectsSnapModeEnabled,
  setObjectsSnapModeEnabled,
  setIsShortcutsOpen,
  setIsCommandPaletteOpen,
  isMcpModalOpen,
  setIsMcpModalOpen,
  isLessonDismissed,
  setIsLessonDismissed,
  attached,
  layout,
  setIsQuickJoinOpen,
  profileAnchorRef,
  isProfileOpen,
  setIsProfileOpen,
  auth,
  setAuthModalRole,
  setIsAuthModalOpen,
  setIsAboutModalOpen,
  persistNotebookBlocks,
  unifiedHistory,
}) => (
  <header
    data-testid="app-shell-navbar"
    data-notebook={mode === "whiteboard" ? "true" : undefined}
    className={
      mode === "home" ? "landing-header" : mode === "whiteboard" ? undefined : "sz-glass-primary"
    }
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
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        minWidth: 0,
        pointerEvents: "auto",
      }}
    >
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
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <line x1="9" y1="4" x2="9" y2="20" />
          </svg>
        </button>
      )}
      <button
        type="button"
        data-testid="app-shell-brand-btn"
        onClick={() => mode === "home" ? navigate("/?mode=home") : handleSwitchMode("whiteboard")}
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
        <SmartZeroMark
          size={mode === "home" ? 30 : 22}
          color={mode === "home" ? undefined : "var(--studio-text, #0f172a)"}
        />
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
          <span
            aria-hidden="true"
            style={{
              color: "var(--studio-border-strong, #d4d4d8)",
              fontSize: "14px",
            }}
          >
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
            onToggleTheme={() =>
              setAppTheme((t) => (t === "dark" ? "light" : "dark"))
            }
            gridModeEnabled={gridModeEnabled}
            onToggleGrid={() => setGridModeEnabled((g) => !g)}
            objectsSnapModeEnabled={objectsSnapModeEnabled}
            onToggleSnap={() => setObjectsSnapModeEnabled((s) => !s)}
            onOpenShortcuts={() => setIsShortcutsOpen(true)}
            onClearPage={() => {
              const current = activeNotebookRef.current;
              const targetPage = current?.pages.find(
                (p) => p.id === activePageId,
              );
              const prevBlocks = targetPage?.notebookBlocks ?? [];
              const prevDsa = dsaMcpStatus.dsaState;
              const hasElements = standaloneApi
                ?.getSceneElements()
                .some((el) => !el.customData?.isDsaMcp);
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
                        beforeLayout: dsaMcpStatus.getLayoutOverrides(),
                        afterLayout: {},
                      }
                    : undefined,
                  blocks: prevBlocks.length
                    ? { before: prevBlocks, after: [] }
                    : undefined,
                },
                () => {
                  if (
                    hasElements &&
                    standaloneApi &&
                    !standaloneApi.isDestroyed
                  ) {
                    const cleared = standaloneApi
                      .getSceneElementsIncludingDeleted()
                      .map((el) =>
                        el.customData?.isDsaMcp || el.isDeleted
                          ? el
                          : newElementWith(el, { isDeleted: true }),
                      );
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

    {mode === "home" && (
      <LandingNav
        navigate={navigate}
        returning={!!activeNotebook}
        open={activeNotebook ? () => navigate("/library") : onGetStarted}
      />
    )}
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
          onClick={() =>
            mode === "whiteboard"
              ? managerRef.current?.()
              : handleSwitchMode("home")
          }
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
              backgroundColor:
                mode === "whiteboard" ? "#f4f4f5" : "transparent",
              color: mode === "whiteboard" ? "#18181b" : "#71717a",
            }}
          >
            <IconWhiteboard
              size={14}
              color={mode === "whiteboard" ? "#2563eb" : "#71717a"}
            />
            <span>Whiteboard</span>
          </button>
        )}

        {(effectiveUser?.role === "teacher" ||
          effectiveUser?.role === "admin") && (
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
              backgroundColor:
                mode === "teacher"
                  ? "rgba(255, 255, 255, 0.86)"
                  : "transparent",
              color: mode === "teacher" ? "#2563eb" : "#64748b",
              boxShadow:
                mode === "teacher"
                  ? "0 2px 6px rgba(15, 23, 42, 0.08)"
                  : "none",
            }}
          >
            <IconTeacher
              size={14}
              color={mode === "teacher" ? "#2563eb" : "#64748b"}
            />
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
              backgroundColor:
                mode === "student"
                  ? "rgba(255, 255, 255, 0.86)"
                  : "transparent",
              color: mode === "student" ? "#2563eb" : "#64748b",
              boxShadow:
                mode === "student"
                  ? "0 2px 6px rgba(15, 23, 42, 0.08)"
                  : "none",
            }}
          >
            <IconStudent
              size={14}
              color={mode === "student" ? "#2563eb" : "#64748b"}
            />
            <span>Student Space</span>
          </button>
        )}
      </nav>
    )}

    {/* Right: Quick Search, Theme, AI Status & Account */}
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        pointerEvents: "auto",
        flexShrink: 0,
      }}
    >
      {mode === "whiteboard" && (
        <>
          <button
            type="button"
            className="studio-header-cmd-btn"
            data-testid="studio-cmd-trigger"
            aria-label="Open command palette"
            title={`Search commands, structures & pages (${shortcutLabels(win).command}+K)`}
            onClick={() => setIsCommandPaletteOpen(true)}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <line x1="20" y1="20" x2="16.2" y2="16.2" />
            </svg>
            <span>Search</span>
            <kbd>{shortcutLabels(win).command}+K</kbd>
          </button>
          <button
            type="button"
            className="studio-header-icon-btn"
            data-testid="studio-theme-toggle"
            aria-pressed={appTheme === "dark"}
            aria-label={
              appTheme === "dark"
                ? "Switch to light mode"
                : "Switch to dark mode"
            }
            title={
              appTheme === "dark"
                ? "Switch to light mode"
                : "Switch to dark mode"
            }
            onClick={() =>
              setAppTheme((t) => (t === "dark" ? "light" : "dark"))
            }
          >
            {appTheme === "dark" ? (
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
              </svg>
            ) : (
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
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
            onRestoreLesson={
              isLessonDismissed || attached
                ? () => {
                    setIsLessonDismissed(false);
                    if (attached && standaloneApi && layout) {
                      revealNotebookArea(standaloneApi, layout, {
                        force: true,
                      });
                    }
                  }
                : undefined
            }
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
                <span
                  style={{
                    fontSize: "12px",
                    fontWeight: 500,
                    color: SZ_GLASS.textPrimary,
                  }}
                >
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
            <svg
              width="10"
              height="10"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ color: SZ_GLASS.textMuted }}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
        ) : (
          <button
            type="button"
            data-testid="app-shell-signin-btn"
            aria-haspopup={mode==="home"?"dialog":"menu"}
            aria-expanded={mode==="home"?undefined:isProfileOpen}
            aria-label={mode==="home" ? "Sign in" : "Account menu"}
            onClick={() => {
              if(mode==="home"){setAuthModalRole(undefined);setIsAuthModalOpen(true);}
              else setIsProfileOpen((prev) => !prev);
            }}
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
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </div>
            <span>{mode === "home" ? "Sign in" : "Account"}</span>
            <svg
              width="10"
              height="10"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ color: SZ_GLASS.textMuted }}
            >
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
);
