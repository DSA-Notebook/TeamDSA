import React from "react";
import { loadFromBlob } from "@excalidraw/excalidraw";

import { NotebookSettings } from "../../../notebook/NotebookSettings";
import { importCopy } from "../../../notebook/notebookTransfer";
import { flushLibrary } from "../../../platform/storage/notebookDatabase";

import { SZ_LAYERS } from "../../../platform/constants/layers";
import {
  type NotebookRecord,
  listNotebooksForOwner,
  createNotebook,
} from "../../../platform/storage/notebookStore";

import type { library } from "../../../platform/storage/notebookDatabase";
import type { StudentPreferences } from "../../../../../server/dsa/studentPreferences";

export interface NotebookTopbarControlsProps {
  menuContainerRef: React.RefObject<HTMLDivElement | null>;
  importInput: React.RefObject<HTMLInputElement | null>;
  activeNotebook: NotebookRecord;
  isRenamingTitle: boolean;
  setIsRenamingTitle: (value: boolean) => void;
  titleInput: string;
  setTitleInput: (value: string) => void;
  handleSaveActiveTitle: () => void;
  status: string;
  database: ReturnType<typeof library>;
  shareFeedback: string | null;
  transfer: (
    format: "backup" | "markdown" | "print" | "previous",
  ) => Promise<void>;
  onPreferences?: (preferences: StudentPreferences) => void;
  preferences: StudentPreferences;
  isMenuOpen: boolean;
  setIsMenuOpen: (value: boolean) => void;
  settings: boolean;
  setSettings: (value: boolean) => void;
  win: Window | undefined;
  userId?: string | null;
  setNotebooks: (notebooks: NotebookRecord[]) => void;
  onSelectNotebook: (notebook: NotebookRecord) => void;
  transferError: string;
  setTransferError: (value: string) => void;
  handleCreateNewNotebook: () => void;
  refreshList: () => void;
  setIsManagerOpen: (value: boolean) => void;
  handleDownloadImage: (
    format: "png" | "svg",
    selectionOnly?: boolean,
  ) => Promise<void>;
  handleDownloadJson: (nb: NotebookRecord) => void;
  handleShareNotebook: () => Promise<void>;
  onOpenClassroom?: () => void;
  onToggleDevInspector?: () => void;
  isDevInspectorOpen: boolean;
  theme: "light" | "dark";
  onToggleTheme?: () => void;
  gridModeEnabled: boolean;
  onToggleGrid?: () => void;
  objectsSnapModeEnabled: boolean;
  onToggleSnap?: () => void;
  onOpenShortcuts?: () => void;
  onClearPage?: () => void;
  confirmClear: boolean;
  setConfirmClear: (value: boolean) => void;
  guestPendingCount: number;
  handleAssociateGuestNotebooks: () => void;
}

export const NotebookTopbarControls: React.FC<NotebookTopbarControlsProps> = ({
  menuContainerRef,
  importInput,
  activeNotebook,
  isRenamingTitle,
  setIsRenamingTitle,
  titleInput,
  setTitleInput,
  handleSaveActiveTitle,
  status,
  database,
  shareFeedback,
  transfer,
  onPreferences,
  preferences,
  isMenuOpen,
  setIsMenuOpen,
  settings,
  setSettings,
  win,
  userId,
  setNotebooks,
  onSelectNotebook,
  transferError,
  setTransferError,
  handleCreateNewNotebook,
  refreshList,
  setIsManagerOpen,
  handleDownloadImage,
  handleDownloadJson,
  handleShareNotebook,
  onOpenClassroom,
  onToggleDevInspector,
  isDevInspectorOpen,
  theme,
  onToggleTheme,
  gridModeEnabled,
  onToggleGrid,
  objectsSnapModeEnabled,
  onToggleSnap,
  onOpenShortcuts,
  onClearPage,
  confirmClear,
  setConfirmClear,
  guestPendingCount,
  handleAssociateGuestNotebooks,
}) => (
  <div
    ref={menuContainerRef}
    data-testid="notebook-workspace-bar"
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      position: "relative",
      pointerEvents: "auto",
    }}
  >
    {isRenamingTitle ? (
      <input
        type="text"
        data-testid="active-notebook-title-input"
        aria-label="Notebook title"
        value={titleInput}
        onChange={(e) => setTitleInput(e.target.value)}
        onBlur={handleSaveActiveTitle}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            handleSaveActiveTitle();
          }
          if (e.key === "Escape") {
            setTitleInput(activeNotebook.title);
            setIsRenamingTitle(false);
          }
        }}
        autoFocus
        style={{
          fontSize: "12.5px",
          fontWeight: 500,
          color: "#18181b",
          border: "1px solid #2563eb",
          borderRadius: "6px",
          padding: "2px 7px",
          outline: "none",
          width: "136px",
          background: "#ffffff",
        }}
      />
    ) : (
      <button
        type="button"
        data-testid="active-notebook-title-btn"
        onClick={() => setIsRenamingTitle(true)}
        title="Rename notebook"
        style={{
          border: "1px solid transparent",
          background: "transparent",
          padding: "3px 6px",
          borderRadius: "6px",
          fontSize: "12.5px",
          fontWeight: 500,
          color: "var(--studio-text, #18181b)",
          cursor: "pointer",
          maxWidth: "150px",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {activeNotebook.title}
      </button>
    )}

    <span
      data-testid="workspace-save-status"
      data-state={status}
      data-feedback={Boolean(shareFeedback)}
      title="Local storage in this browser. Download a notebook backup to keep a copy elsewhere."
      aria-live="polite"
      style={{
        fontSize: "11px",
        color: "#71717a",
        fontWeight: 400,
        whiteSpace: "nowrap",
      }}
    >
      {status === "error" && database ? (
        <span className="nb-failure" role="alert">
          Save failed{" "}
          <button
            type="button"
            title="Export a backup before reloading. Check storage space or changes in another tab."
            onClick={() => flushLibrary(database)}
          >
            Retry
          </button>
          <button type="button" onClick={() => transfer("backup")}>
            Export backup
          </button>
        </span>
      ) : shareFeedback ? (
        shareFeedback
      ) : status === "syncing" ? (
        "Saving..."
      ) : (
        "Saved locally"
      )}
    </span>

    {onPreferences && (
      <button
        type="button"
        aria-label="Notebook settings"
        title="Notebook settings"
        className="nb-settings-trigger"
        aria-expanded={isMenuOpen && settings}
        onClick={() => {
          setSettings(true);
          setIsMenuOpen(!settings || !isMenuOpen);
        }}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M3 7h4m4 0h10M3 17h10m4 0h4" />
          <circle cx="9" cy="7" r="2.5" />
          <circle cx="15" cy="17" r="2.5" />
        </svg>
      </button>
    )}
    <button
      type="button"
      data-testid="workspace-actions-menu-btn"
      aria-label="Workspace actions"
      title="Notebook files, export and canvas settings"
      aria-haspopup="menu"
      aria-expanded={isMenuOpen && !settings}
      onClick={() => {
        setSettings(false);
        setIsMenuOpen(settings || !isMenuOpen);
      }}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: "26px",
        minHeight: "26px",
        padding: "0 6px",
        borderRadius: "6px",
        border: "1px solid transparent",
        background:
          isMenuOpen && !settings
            ? "var(--studio-hover, #f4f4f5)"
            : "transparent",
        color: "var(--studio-text-secondary, #52525b)",
        fontSize: "14px",
        fontWeight: 600,
        cursor: "pointer",
      }}
    >
      ⋯
    </button>

    <input
      ref={importInput}
      type="file"
      hidden
      accept=".dsanb.json,.json,.excalidraw"
      aria-label="Import notebook backup"
      onChange={async (e) => {
        const file = e.currentTarget.files?.[0];
        e.currentTarget.value = "";
        if (!file || !win) {
          return;
        }
        try {
          let restored: NotebookRecord;
          if (/\.excalidraw$/i.test(file.name)) {
            const scene = await loadFromBlob(file, null, null);
            // A drawing has no backing DSA state. Keep it editable as ordinary shapes.
            const elements = scene.elements
              .filter((el) => !el.isDeleted)
              .map((el) =>
                el.customData?.isDsaMcp
                  ? { ...el, customData: undefined, locked: false }
                  : el,
              );
            restored = createNotebook(
              {
                title: file.name.replace(/\.excalidraw$/i, ""),
                ownerId: userId,
                initialElements: elements,
                initialFiles: scene.files ?? undefined,
              },
              win,
            );
          } else {
            restored = importCopy(await file.text(), win, userId);
          }
          setNotebooks(listNotebooksForOwner(userId, win));
          onSelectNotebook(restored);
          setIsMenuOpen(false);
          setTransferError("");
        } catch {
          setTransferError(
            "Import failed. Choose a valid .dsanb.json backup or .excalidraw drawing.",
          );
          setIsMenuOpen(true);
        }
      }}
    />
    {isMenuOpen && settings && onPreferences && (
      <NotebookSettings
        preferences={preferences}
        onPreferences={onPreferences}
      />
    )}
    {isMenuOpen && !settings && (
      <div
        role="menu"
        data-testid="workspace-actions-menu"
        aria-label="Workspace actions"
        className="nb-workspace-menu"
        style={{ zIndex: SZ_LAYERS.PANELS }}
      >
        {transferError && <p role="alert">{transferError}</p>}
        <small className="nb-menu-label">Notebook</small>
        <button
          type="button"
          role="menuitem"
          data-testid="quick-new-notebook-btn"
          onClick={() => {
            setIsMenuOpen(false);
            handleCreateNewNotebook();
          }}
        >
          New notebook
        </button>
        <button
          type="button"
          role="menuitem"
          data-testid="open-notebooks-manager-btn"
          onClick={() => {
            setIsMenuOpen(false);
            refreshList();
            setIsManagerOpen(true);
          }}
        >
          Manage notebooks…
        </button>
        {guestPendingCount > 0 && userId && (
          <button
            type="button"
            role="menuitem"
            data-testid="associate-guest-notebooks-btn"
            onClick={() => {
              setIsMenuOpen(false);
              handleAssociateGuestNotebooks();
            }}
          >
            Add {guestPendingCount} guest notebook
            {guestPendingCount > 1 ? "s" : ""} to account
          </button>
        )}
        <small className="nb-menu-label">Backup and sharing</small>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setIsMenuOpen(false);
            void transfer("backup");
          }}
        >
          Back up notebook (.dsanb.json)
          <small>Send this file to share an editable copy of all pages.</small>
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => importInput.current?.click()}
        >
          Import backup or .excalidraw as copy
        </button>
        <button
          type="button"
          role="menuitem"
          data-testid="share-notebook-btn"
          onClick={() => {
            setIsMenuOpen(false);
            void handleShareNotebook();
          }}
        >
          Copy local link
          <small>Opens only in this browser profile.</small>
        </button>
        <details>
          <summary>Export and recovery</summary>
          {database?.db && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsMenuOpen(false);
                void transfer("previous");
              }}
            >
              Download previous save
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setIsMenuOpen(false);
              void transfer("markdown");
            }}
          >
            Export notes as Markdown
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setIsMenuOpen(false);
              void transfer("print");
            }}
          >
            Print notes or save as PDF
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="download-notebook-btn"
            onClick={() => {
              setIsMenuOpen(false);
              void handleDownloadImage("png");
            }}
          >
            Export page as PNG
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setIsMenuOpen(false);
              void handleDownloadImage("svg");
            }}
          >
            Export page as SVG
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setIsMenuOpen(false);
              void handleDownloadImage("png", true);
            }}
          >
            Export selected shapes as PNG
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="export-notebook-json-btn"
            onClick={() => {
              setIsMenuOpen(false);
              handleDownloadJson(activeNotebook);
            }}
          >
            Export drawing (.excalidraw)
            <small>
              Excalidraw opens the current page’s shapes. Use a backup to
              restore all notebook content.
            </small>
          </button>
        </details>
        <details>
          <summary>Canvas and view</summary>
          {(
            [
              ["Dark mode", "theme", theme === "dark", onToggleTheme],
              ["Show grid", "grid", gridModeEnabled, onToggleGrid],
              ["Snap to objects", "snap", objectsSnapModeEnabled, onToggleSnap],
              [
                "Developer inspector",
                "inspector",
                isDevInspectorOpen,
                onToggleDevInspector,
              ],
            ] as const
          ).map(
            ([label, id, checked, toggle]) =>
              toggle && (
                <button
                  type="button"
                  key={id}
                  role="menuitemcheckbox"
                  aria-checked={checked}
                  data-testid={
                    id === "inspector"
                      ? "toggle-dev-inspector-btn"
                      : `menu-toggle-${id}-btn`
                  }
                  onClick={() => {
                    setIsMenuOpen(false);
                    toggle();
                  }}
                >
                  {label}
                  {checked && <span aria-hidden="true">✓</span>}
                </button>
              ),
          )}
        </details>
        {onOpenShortcuts && (
          <button
            type="button"
            role="menuitem"
            data-testid="menu-shortcuts-btn"
            onClick={() => {
              setIsMenuOpen(false);
              onOpenShortcuts();
            }}
          >
            Keyboard shortcuts
          </button>
        )}
        {onOpenClassroom && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setIsMenuOpen(false);
              onOpenClassroom();
            }}
          >
            Classroom
          </button>
        )}
        {onClearPage && (
          <button
            type="button"
            role="menuitem"
            data-testid="menu-clear-page-btn"
            onClick={() => {
              if (!confirmClear) {
                setConfirmClear(true);
                return;
              }
              setConfirmClear(false);
              setIsMenuOpen(false);
              onClearPage();
            }}
          >
            {confirmClear ? "Confirm clear page" : "Clear page"}
          </button>
        )}
      </div>
    )}
  </div>
);
