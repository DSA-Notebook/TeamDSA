/**
 * DSA Notebook — Floating Sharp-Cornered Liquid Glass Navbar
 *
 * Matches Stitch screen "DSA Notebook Canvas Redesign":
 *   - Floats above canvas (top: 16px, centered, max-width: 1200px, height: 52px)
 *   - Zero border radius (sharp rectangular geometry)
 *   - Transparent Liquid Glass with optical refraction, specular highlights,
 *     internal reflections & subtle chromatic dispersion
 *   - Contents ONLY:
 *       Left:  DSA Notebook logo / Current notebook selector
 *       Right: Save status, Share button, User profile avatar
 *   - NO Teach, Practice, or Collaborate tabs.
 */

import React, { useEffect, useRef, useState } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { SZ_LAYERS } from "../platform/constants/layers";
import { resolveDomOwnership } from "../platform/utils/domOwnership";
import type { AppUserProfile } from "../shell/types";
import type { NotebookRecord } from "../platform/storage/notebookStore";
import {
  DsaNotebookLogoMark,
  IconChevronDown,
  IconCloudDone,
  IconCloudSync,
} from "./DsaIcons";
import { useLiquidGlass } from "./useLiquidGlass";
import {
  LiquidGlassDropdown,
  type LiquidGlassMenuItem,
} from "./liquid-glass/LiquidGlassPrimitives";
import { showLiquidToast } from "./liquid-glass/registerLiquidGlass";

export interface FloatingLiquidNavbarProps {
  activeNotebook: NotebookRecord;
  notebooks: NotebookRecord[];
  saveStatus: "saved" | "syncing";
  user: AppUserProfile | null;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  profileAnchorRef: React.RefObject<HTMLDivElement | null>;
  isProfileOpen: boolean;
  onToggleProfile: () => void;
  onBrandClick: () => void;
  onSelectNotebook: (nb: NotebookRecord) => void;
  onCreateNotebook: () => void;
  onRenameNotebook: (title: string) => void;
  onOpenNotebooksLibrary: () => void;
  onSwitchRoleMode?: (mode: "teacher" | "student") => void;
  onShareNotebook: () => Promise<string | null> | void;
  onOpenMcpModal: () => void;
  onToggleDevInspector: () => void;
  mcpConnected: boolean;
  activeMcpClients: number;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

function getInitials(name?: string): string {
  if (!name) return "KL";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "KL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const FloatingLiquidNavbar: React.FC<FloatingLiquidNavbarProps> = ({
  activeNotebook,
  notebooks,
  saveStatus,
  user,
  profileAnchorRef,
  isProfileOpen,
  onToggleProfile,
  onBrandClick,
  onSelectNotebook,
  onCreateNotebook,
  onRenameNotebook,
  onOpenNotebooksLibrary,
  onSwitchRoleMode,
  onShareNotebook,
  onOpenMcpModal,
  onToggleDevInspector,
  mcpConnected,
  activeMcpClients,
  ownerDocument,
  ownerWindow,
}) => {
  const navbarGlassRef = useLiquidGlass<HTMLElement>("navbar");
  const selectorRef = useRef<HTMLDivElement | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState(activeNotebook.title);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  useEffect(() => {
    setTitleDraft(activeNotebook.title);
  }, [activeNotebook.id, activeNotebook.title]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const { doc } = resolveDomOwnership(
      selectorRef.current,
      ownerDocument,
      ownerWindow,
    );
    if (!doc) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        selectorRef.current &&
        !selectorRef.current.contains(e.target as Node)
      ) {
        setIsMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsMenuOpen(false);
    };
    doc.addEventListener("pointerdown", onPointerDown);
    doc.addEventListener("keydown", onKeyDown);
    return () => {
      doc.removeEventListener("pointerdown", onPointerDown);
      doc.removeEventListener("keydown", onKeyDown);
    };
  }, [isMenuOpen, ownerDocument, ownerWindow]);

  const commitRename = () => {
    const trimmed = titleDraft.trim();
    setIsRenaming(false);
    if (trimmed && trimmed !== activeNotebook.title) {
      onRenameNotebook(trimmed);
    } else {
      setTitleDraft(activeNotebook.title);
    }
  };

  const handleShare = async () => {
    await onShareNotebook();
    setShareFeedback("Copied");
    showLiquidToast("Share link copied", { icon: "check" });
    setTimeout(() => setShareFeedback(null), 1800);
  };

  const initials = getInitials(user?.name);
  const statusColor = !mcpConnected
    ? "#a1a1aa"
    : activeMcpClients > 0
      ? "var(--dsa-success)"
      : "var(--dsa-info)";
  void statusColor;

  const notebookDropdownItems: LiquidGlassMenuItem[] = [
    ...notebooks.slice(0, 6).map((nb) => ({
      id: `nb-${nb.id}`,
      label: nb.title,
      selected: nb.id === activeNotebook.id,
      badge: nb.id === activeNotebook.id ? "•" : undefined,
      onSelect: () => onSelectNotebook(nb),
    })),
    {
      id: "new-notebook",
      label: "+ New notebook",
      separatorBefore: true,
      testId: "quick-new-notebook-btn",
      onSelect: () => onCreateNotebook(),
    },
    {
      id: "rename-current",
      label: "Rename current",
      onSelect: () => setIsRenaming(true),
    },
    {
      id: "library",
      label: "All notebooks library",
      testId: "switch-mode-home-btn",
      onSelect: () => onOpenNotebooksLibrary(),
    },
    ...(onSwitchRoleMode &&
    (user?.role === "teacher" || user?.role === "admin")
      ? [
          {
            id: "teacher-studio",
            label: "Teacher Studio",
            testId: "switch-mode-teacher-btn",
            onSelect: () => onSwitchRoleMode("teacher"),
          },
        ]
      : []),
    ...(onSwitchRoleMode && user?.role === "student"
      ? [
          {
            id: "student-space",
            label: "Student Space",
            testId: "switch-mode-student-btn",
            onSelect: () => onSwitchRoleMode("student"),
          },
        ]
      : []),
    {
      id: "mcp-status",
      label: "Antigravity MCP",
      separatorBefore: true,
      testId: "mcp-status-btn",
      badge: !mcpConnected
        ? "Offline"
        : activeMcpClients > 0
          ? "Connected"
          : "Ready",
      onSelect: () => onOpenMcpModal(),
    },
    {
      id: "dev-inspector",
      label: "Developer inspector",
      testId: "toggle-dev-inspector-btn",
      onSelect: () => onToggleDevInspector(),
    },
  ];

  return (
    <header
      ref={navbarGlassRef}
      data-testid="app-shell-navbar"
      className="dsa-liquid-glass dsa-liquid-glass--capsule dsa-floating-navbar"
      style={{
        position: "absolute",
        top: "16px",
        left: "50%",
        transform: "translateX(-50%)",
        width: "calc(100% - 32px)",
        maxWidth: "1200px",
        height: "52px",
        padding: "0 18px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        zIndex: SZ_LAYERS.NAVIGATION,
        borderRadius: "9999px",
        pointerEvents: "auto",
      }}
    >
      {/* Left: Logo + Current Notebook Selector */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          minWidth: 0,
        }}
      >
        <button
          type="button"
          data-testid="app-shell-brand-btn"
          onClick={onBrandClick}
          className="dsa-glass-btn dsa-glass-btn--label"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            padding: "5px 12px 5px 8px",
            borderRadius: "9999px",
            color: "var(--dsa-on-surface)",
            whiteSpace: "nowrap",
          }}
        >
          <DsaNotebookLogoMark size={22} />
          <span
            style={{
              fontSize: "14px",
              fontWeight: 600,
              letterSpacing: "-0.01em",
              color: "var(--dsa-on-surface)",
            }}
          >
            DSA Notebook
          </span>
        </button>

        <span
          aria-hidden="true"
          style={{
            color: "var(--dsa-outline-strong)",
            userSelect: "none",
            fontSize: "14px",
          }}
        >
          /
        </span>

        {/* Notebook Selector */}
        <div
          ref={selectorRef}
          data-testid="notebook-workspace-bar"
          style={{ position: "relative", display: "flex", alignItems: "center" }}
        >
          {isRenaming ? (
            <input
              type="text"
              data-testid="active-notebook-title-input"
              aria-label="Notebook title"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitRename();
                if (e.key === "Escape") {
                  setTitleDraft(activeNotebook.title);
                  setIsRenaming(false);
                }
              }}
              autoFocus
              style={{
                fontSize: "13px",
                color: "var(--dsa-on-surface)",
                border: "1px solid var(--dsa-primary)",
                borderRadius: "9999px",
                padding: "3px 10px",
                width: "160px",
                background: "rgba(255,255,255,0.92)",
                outline: "none",
                fontFamily: "var(--dsa-font-sans)",
              }}
            />
          ) : (
            <button
              type="button"
              data-testid="active-notebook-title-btn"
              aria-haspopup="menu"
              aria-expanded={isMenuOpen}
              onClick={() => setIsMenuOpen((v) => !v)}
              onDoubleClick={() => {
                setIsMenuOpen(false);
                setIsRenaming(true);
              }}
              className="dsa-glass-btn dsa-glass-btn--label"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "5px 10px",
                borderRadius: "9999px",
                fontSize: "13px",
                fontWeight: 500,
                color: "var(--dsa-on-surface)",
                maxWidth: "220px",
                whiteSpace: "nowrap",
              }}
            >
              <span
                style={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {activeNotebook.title}
              </span>
              <IconChevronDown size={15} color="var(--dsa-on-surface-secondary)" />
            </button>
          )}

          <LiquidGlassDropdown
            isOpen={isMenuOpen}
            onClose={() => setIsMenuOpen(false)}
            items={notebookDropdownItems}
            heading="Notebooks"
            testId="notebook-selector-menu"
            ownerDocument={ownerDocument}
          />
        </div>
      </div>

      {/* Right: Save Status, Share, User Profile */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          flexShrink: 0,
        }}
      >
        <div
          data-testid="workspace-save-status"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "5px",
            fontSize: "12px",
            fontWeight: 500,
            color: "var(--dsa-on-surface)",
            whiteSpace: "nowrap",
          }}
        >
          {saveStatus === "syncing" ? (
            <IconCloudSync size={16} color="var(--dsa-primary)" />
          ) : (
            <IconCloudDone size={16} color="var(--dsa-on-surface)" />
          )}
          <span>
            {shareFeedback ?? (saveStatus === "syncing" ? "Saving..." : "Saved")}
          </span>
        </div>

        <button
          type="button"
          data-testid="navbar-share-btn"
          className="dsa-nav-share-btn"
          onClick={handleShare}
          style={{
            padding: "6px 14px",
            borderRadius: "9999px",
            border: "1px solid rgba(255, 255, 255, 0.78)",
            background: "rgba(255, 255, 255, 0.16)",
            boxShadow:
              "inset 0 1px 0 rgba(255, 255, 255, 0.94), 0 2px 8px -3px rgba(15, 23, 42, 0.12)",
            color: "var(--dsa-on-surface)",
            fontSize: "12px",
            fontWeight: 500,
            fontFamily: "var(--dsa-font-sans)",
            cursor: "pointer",
            whiteSpace: "nowrap",
            transition: "background 120ms ease-out, box-shadow 120ms ease-out",
          }}
        >
          Share
        </button>

        <div ref={profileAnchorRef} style={{ position: "relative" }}>
          <button
            type="button"
            data-testid={user ? "app-shell-user-badge" : "app-shell-signin-btn"}
            aria-haspopup="menu"
            aria-expanded={isProfileOpen}
            aria-label="Account menu"
            onClick={onToggleProfile}
            className="dsa-glass-btn dsa-glass-btn--label"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              padding: "3px 6px 3px 3px",
              borderRadius: "9999px",
            }}
          >
            <span
              style={{
                width: "28px",
                height: "28px",
                borderRadius: "9999px",
                background: "var(--dsa-primary-container)",
                color: "var(--dsa-on-primary-container)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "11.5px",
                fontWeight: 600,
                fontFamily: "var(--dsa-font-sans)",
              }}
            >
              {initials}
            </span>
            <IconChevronDown size={15} color="var(--dsa-on-surface-secondary)" />
          </button>
        </div>
      </div>
    </header>
  );
};
