import {defaultPreferences,type StudentPreferences} from "../../../../server/dsa/studentPreferences";
import {NotebookSettings} from "../../notebook/NotebookSettings";
import { backup, studyMarkdown, printStudy, importCopy } from "../../notebook/notebookTransfer";
import { flushLibrary, library, lastGoodCopy } from "../../platform/storage/notebookDatabase";
/**
 * SMART ZERO Platform — Multi-Notebook Workspace Bar & Manager
 *
 * Floating Liquid Glass control bar for Interactive Whiteboard:
 * - Displays active notebook title with inline rename
 * - Opens Notebook Manager modal (create, reopen, rename, delete)
 * - Quick Download (.excalidraw JSON / PNG) & Share actions
 * - Guest-to-Account notebook association banner when signed in with guest notebooks
 */

import React, { useState, useEffect, useCallback, useRef } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { exportToBlob } from "@excalidraw/excalidraw";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../../platform/constants/liquidGlass";
import { SmartZeroModal } from "../../platform/ui/SmartZeroModal";
import {
  IconBook,
  IconPlus,
  IconEdit,
  IconTrash,
  IconDownload,
  IconShare,
  IconCheck,
} from "../icons/PlatformIcons";
import {
  type NotebookRecord,
  getNotebookById,
  listNotebooksForOwner,
  listGuestNotebooks,
  createNotebook,
  renameNotebook,
  deleteNotebook,
  setActiveNotebookId,
  exportNotebookJsonPayload,
  associateGuestNotebooksWithUser,
} from "../../platform/storage/notebookStore";

export interface NotebookWorkspaceBarProps {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  activeNotebook: NotebookRecord;
  onPreferences?: (preferences:StudentPreferences)=>void;
  onSelectNotebook: (notebook: NotebookRecord) => void;
  userId?: string | null;
  userToken?: string | null;
  apiBaseUrl?: string;
  variant?: "floating" | "topbar";
  saveStatus?: "saved" | "syncing";
  isDevInspectorOpen?: boolean;
  managerRef?: React.Ref<() => void>;
  onOpenClassroom?: () => void;
  onToggleDevInspector?: () => void;
  theme?: "light" | "dark";
  onToggleTheme?: () => void;
  gridModeEnabled?: boolean;
  onToggleGrid?: () => void;
  objectsSnapModeEnabled?: boolean;
  onToggleSnap?: () => void;
  onClearPage?: () => void;
  onOpenShortcuts?: () => void;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export const NotebookWorkspaceBar: React.FC<NotebookWorkspaceBarProps> = ({
  excalidrawAPI,
  activeNotebook,
  onPreferences,
  onSelectNotebook,
  userId,
  userToken,
  apiBaseUrl = "",
  variant = "floating",
  saveStatus = "saved",
  isDevInspectorOpen = false,
  managerRef,
  onOpenClassroom,
  onToggleDevInspector,
  theme = "light",
  onToggleTheme,
  gridModeEnabled = false,
  onToggleGrid,
  objectsSnapModeEnabled = false,
  onToggleSnap,
  onClearPage,
  onOpenShortcuts,
  ownerDocument,
  ownerWindow,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const win = ownerWindow || (typeof window !== "undefined" ? window : undefined);
  const doc = ownerDocument || (typeof document !== "undefined" ? document : undefined);

  const database = library(win);
  const [status, setStatus] = useState(database?.status ?? saveStatus);
  useEffect(() => {
    if (!database) { setStatus(saveStatus); return; }
    const update = () => setStatus(database.status);
    database.listeners.add(update);
    update();
    return () => { database.listeners.delete(update); };
  }, [database, saveStatus]);
  const [notebooks, setNotebooks] = useState<NotebookRecord[]>(() =>
    listNotebooksForOwner(userId, win),
  );
  const [isManagerOpen, setIsManagerOpen] = useState(false);
  const [settings,setSettings]=useState(false);
  const preferences=activeNotebook.preferences??defaultPreferences;
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const [isRenamingTitle, setIsRenamingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState(activeNotebook.title);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [guestPendingCount, setGuestPendingCount] = useState<number>(0);

  useEffect(() => {
    if (!isMenuOpen) {
      setConfirmClear(false);
    }
  }, [isMenuOpen]);

  useEffect(() => {
    if (!isMenuOpen || !doc) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setIsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMenuOpen(false);
      }
    };
    doc.addEventListener("pointerdown", handlePointerDown);
    doc.addEventListener("keydown", handleKeyDown);
    return () => {
      doc.removeEventListener("pointerdown", handlePointerDown);
      doc.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen, doc]);

  const refreshList = useCallback(() => {
    setNotebooks(listNotebooksForOwner(userId, win));
    if (userId) {
      setGuestPendingCount(listGuestNotebooks(win).length);
    } else {
      setGuestPendingCount(0);
    }
  }, [userId, win]);

  React.useImperativeHandle(managerRef, () => () => {
    refreshList();
    setIsManagerOpen(true);
  }, [refreshList]);

  useEffect(() => {
    setTitleInput(activeNotebook.title);
    refreshList();
  }, [activeNotebook.id, activeNotebook.title, refreshList]);

  const handleSaveActiveTitle = () => {
    const updated = renameNotebook(activeNotebook.id, titleInput, win);
    setIsRenamingTitle(false);
    if (updated) {
      onSelectNotebook(updated);
      refreshList();
    } else {
      setTitleInput(activeNotebook.title);
    }
  };

  const handleCreateNewNotebook = () => {
    const created = createNotebook(
      {
        title: `Notebook ${notebooks.length + 1}`,
        ownerId: userId,
      },
      win,
    );
    refreshList();
    onSelectNotebook(created);
    setIsManagerOpen(false);
  };

  const handleOpenNotebook = (nb: NotebookRecord) => {
    setActiveNotebookId(nb.id, win);
    onSelectNotebook(nb);
    setIsManagerOpen(false);
  };

  const handleDeleteNotebook = (id: string) => {
    const remaining = deleteNotebook(id, win);
    refreshList();
    if (id === activeNotebook.id) {
      if (remaining[0]) {
        onSelectNotebook(remaining[0]);
      } else {
        const fresh = createNotebook({ title: "Notebook 1", ownerId: userId }, win);
        refreshList();
        onSelectNotebook(fresh);
      }
    }
  };

  const importInput = useRef<HTMLInputElement>(null);
  const [transferError,setTransferError] = useState("");
  const transfer = async (format:"backup"|"markdown"|"print"|"previous") => {
    if (!doc || !win) return;
    try {
      const book=format==="previous"?await lastGoodCopy(win,activeNotebook.id):getNotebookById(activeNotebook.id,win) ?? activeNotebook;
      if(!book) throw new Error("No earlier save available yet.");
      setTransferError("");
      if(format==="print") return await printStudy(book,win);
      const md=format==="markdown";
      const data=md?studyMarkdown(book):backup(book);
      const link=doc.createElement("a");
      const realm=win as Window & typeof globalThis;
      const url=realm.URL.createObjectURL(new realm.Blob([data],{type:md?"text/markdown":"application/json"}));
      link.href=url;
      link.download=book.title.replace(/[^a-z0-9-_]+/gi,"_")+(md?".md":".dsanb.json");
      link.click();
      win.setTimeout(()=>realm.URL.revokeObjectURL(url),1000);
    } catch(error) {setSettings(false);setTransferError(String(error));setIsMenuOpen(true);}
  };
  const handleDownloadJson = (nb: NotebookRecord) => {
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

  const handleDownloadPng = async () => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed || !doc) return;
    try {
      const elements = excalidrawAPI.getSceneElements();
      const appState = excalidrawAPI.getAppState();
      const files = excalidrawAPI.getFiles();
      const blob = await exportToBlob({
        elements,
        appState: {
          ...appState,
          exportBackground: true,
        },
        files,
        mimeType: "image/png",
        quality: 0.92,
        exportPadding: 20,
      });
      const url = URL.createObjectURL(blob);
      const a = doc.createElement("a");
      a.href = url;
      a.download = `${activeNotebook.title.replace(/[^a-z0-9-_]+/gi, "_") || "notebook"}.png`;
      doc.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // Fallback to JSON export if canvas has no elements
      handleDownloadJson(activeNotebook);
    }
  };

  const handleShareNotebook = async () => {
    const shareUrl = win?.location
      ? `${win.location.origin}/whiteboard?notebook=${encodeURIComponent(activeNotebook.id)}`
      : `/whiteboard?notebook=${encodeURIComponent(activeNotebook.id)}`;

    try {
      if (win?.navigator?.clipboard?.writeText) {
        await win.navigator.clipboard.writeText(shareUrl);
        setShareFeedback("Link copied");
      } else {
        handleDownloadJson(activeNotebook);
        setShareFeedback("Exported JSON");
      }
    } catch {
      handleDownloadJson(activeNotebook);
      setShareFeedback("Exported JSON");
    }
    setTimeout(() => setShareFeedback(null), 2200);
  };

  const handleAssociateGuestNotebooks = () => {
    if (!userId) return;
    const count = associateGuestNotebooksWithUser(userId, userToken, apiBaseUrl, win);
    if (count > 0) {
      refreshList();
      setShareFeedback(`Saved ${count} guest notebook${count > 1 ? "s" : ""}`);
      setTimeout(() => setShareFeedback(null), 2600);
    }
  };

  return (
    <>
      {variant === "topbar" ? (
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
                if (e.key === "Enter") handleSaveActiveTitle();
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
            data-testid="workspace-save-status" data-state={status} aria-live="polite"
            style={{
              fontSize: "11px",
              color: "#71717a",
              fontWeight: 400,
              whiteSpace: "nowrap",
            }}
          >
            {status === "error" && database ? (
              <span className="nb-failure" role="alert">Save failed <button type="button"
                title="Export a backup before reloading. Check storage space or changes in another tab."
                onClick={() => flushLibrary(database)}>Retry</button><button type="button" onClick={()=>transfer("backup")}>Export backup</button></span>
            ) : shareFeedback
              ? shareFeedback
              : status === "syncing"
                ? "Saving..."
                : "Saved"}
          </span>

          {onPreferences && <button type="button" aria-label="Notebook settings" title="Notebook settings"
            className="nb-settings-trigger" aria-expanded={isMenuOpen && settings}
            onClick={()=>{setSettings(true);setIsMenuOpen(!settings||!isMenuOpen)}}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/></svg></button>}
          <button
            type="button"
            data-testid="workspace-actions-menu-btn"
            aria-label="Workspace actions"
            aria-haspopup="menu"
            aria-expanded={isMenuOpen && !settings}
            onClick={() => {setSettings(false);setIsMenuOpen(settings || !isMenuOpen)}}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: "26px",
              minHeight: "26px",
              padding: "0 6px",
              borderRadius: "6px",
              border: "1px solid transparent",
              background: isMenuOpen && !settings ? "var(--studio-hover, #f4f4f5)" : "transparent",
              color: "var(--studio-text-secondary, #52525b)",
              fontSize: "14px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            ⋯
          </button>

          <input ref={importInput} type="file" hidden accept=".dsanb.json,.json" aria-label="Import notebook backup"
            onChange={async e=>{
              const file=e.currentTarget.files?.[0];
              e.currentTarget.value="";
              if(!file || !win)return;
              try {
                const restored=importCopy(await file.text(),win,userId);
                setNotebooks(listNotebooksForOwner(userId,win));
                onSelectNotebook(restored);
                setIsMenuOpen(false);
                setTransferError("");
              } catch { setTransferError("Import failed. Choose a valid .dsanb.json backup."); setIsMenuOpen(true); }
            }}/>
          {isMenuOpen && settings && onPreferences && (
            <NotebookSettings preferences={preferences} onPreferences={onPreferences}/>)}
          {isMenuOpen && !settings && (
            <div
              role="menu"
              data-testid="workspace-actions-menu"
              aria-label="Workspace actions"
              style={{
                position: "absolute",
                top: "calc(100% + 6px)",
                left: 0,
                minWidth: "238px", maxHeight:"75vh", overflowY:"auto",
                padding: "5px",
                borderRadius: "10px",
                border: "1px solid #e4e4e7",
                background: "#ffffff",
                boxShadow: "0 8px 24px rgba(9, 9, 11, 0.1)",
                zIndex: SZ_LAYERS.PANELS,
                display: "flex",
                flexDirection: "column",
                gap: "2px",
              }}
            >
              {transferError && <p role="alert">{transferError}</p>}
              <button
                type="button"
                role="menuitem"
                data-testid="quick-new-notebook-btn"
                onClick={() => {
                  setIsMenuOpen(false);
                  handleCreateNewNotebook();
                }}
                style={{
                  textAlign: "left",
                  padding: "7px 10px",
                  borderRadius: "6px",
                  border: "none",
                  background: "transparent",
                  color: "#18181b",
                  fontSize: "12.5px",
                  cursor: "pointer",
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
                style={{
                  textAlign: "left",
                  padding: "7px 10px",
                  borderRadius: "6px",
                  border: "none",
                  background: "transparent",
                  color: "#18181b",
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                Manage notebooks...
              </button>
              <hr
                aria-hidden="true"
                style={{
                  border: "none",
                  borderTop: "1px solid #f4f4f5",
                  margin: "3px 0",
                }}
              />
              <small className="nb-menu-label">Notebook files</small>
              {(["backup","import","previous","markdown","print"] as const).map((format,i)=>
                format==="previous" && !database?.db ? null : <button key={format} type="button" role="menuitem" className="nb-transfer-item"
                  onClick={()=>{
                    if(format==="import") {importInput.current?.click();return;}
                    setIsMenuOpen(false);
                    void transfer(format);
                  }}>{["Back up notebook (.dsanb.json)","Import backup as copy","Download previous save","Export Markdown","Export printable PDF"][i]}</button>
              )}
              <small className="nb-menu-label">Canvas and sharing</small>
              <button
                type="button"
                role="menuitem"
                data-testid="download-notebook-btn"
                onClick={() => {
                  setIsMenuOpen(false);
                  void handleDownloadPng();
                }}
                style={{
                  textAlign: "left",
                  padding: "7px 10px",
                  borderRadius: "6px",
                  border: "none",
                  background: "transparent",
                  color: "#18181b",
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                Export PNG
              </button>
              <button
                type="button"
                role="menuitem"
                data-testid="export-notebook-json-btn"
                onClick={() => {
                  setIsMenuOpen(false);
                  handleDownloadJson(activeNotebook);
                }}
                style={{
                  textAlign: "left",
                  padding: "7px 10px",
                  borderRadius: "6px",
                  border: "none",
                  background: "transparent",
                  color: "#18181b",
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                Export JSON
              </button>
              <button
                type="button"
                role="menuitem"
                data-testid="share-notebook-btn"
                onClick={() => {
                  setIsMenuOpen(false);
                  void handleShareNotebook();
                }}
                style={{
                  textAlign: "left",
                  padding: "7px 10px",
                  borderRadius: "6px",
                  border: "none",
                  background: "transparent",
                  color: "#18181b",
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                Copy share link
              </button>
              {onOpenClassroom && (
                <button type="button" role="menuitem" onClick={onOpenClassroom}
                  style={{ textAlign: "left", padding: "7px 10px", border: "none", background: "transparent", fontSize: "12.5px", cursor: "pointer" }}>
                  Classroom
                </button>
              )}
                {onToggleDevInspector && (
                <>
                  {(onToggleTheme || onToggleGrid || onToggleSnap || onOpenShortcuts || onClearPage) && (
                    <>
                      <hr
                        aria-hidden="true"
                        style={{
                          border: "none",
                          borderTop: "1px solid var(--studio-border, #f4f4f5)",
                          margin: "3px 0",
                        }}
                      />
                      <small className="nb-menu-label">Canvas &amp; view</small>
                      {onToggleTheme && (
                        <button
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={theme === "dark"}
                          data-testid="menu-toggle-theme-btn"
                          onClick={() => {
                            setIsMenuOpen(false);
                            onToggleTheme();
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            textAlign: "left",
                            padding: "7px 10px",
                            borderRadius: "6px",
                            border: "none",
                            background: "transparent",
                            color: "var(--studio-text, #18181b)",
                            fontSize: "12.5px",
                            cursor: "pointer",
                          }}
                        >
                          <span>Dark mode</span>
                          {theme === "dark" && (
                            <span style={{ color: "var(--studio-accent, #2563eb)", fontWeight: 700 }}>✓</span>
                          )}
                        </button>
                      )}
                      {onToggleGrid && (
                        <button
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={gridModeEnabled}
                          data-testid="menu-toggle-grid-btn"
                          onClick={() => {
                            setIsMenuOpen(false);
                            onToggleGrid();
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            textAlign: "left",
                            padding: "7px 10px",
                            borderRadius: "6px",
                            border: "none",
                            background: "transparent",
                            color: "var(--studio-text, #18181b)",
                            fontSize: "12.5px",
                            cursor: "pointer",
                          }}
                        >
                          <span>Show grid</span>
                          {gridModeEnabled && (
                            <span style={{ color: "var(--studio-accent, #2563eb)", fontWeight: 700 }}>✓</span>
                          )}
                        </button>
                      )}
                      {onToggleSnap && (
                        <button
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={objectsSnapModeEnabled}
                          data-testid="menu-toggle-snap-btn"
                          onClick={() => {
                            setIsMenuOpen(false);
                            onToggleSnap();
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            textAlign: "left",
                            padding: "7px 10px",
                            borderRadius: "6px",
                            border: "none",
                            background: "transparent",
                            color: "var(--studio-text, #18181b)",
                            fontSize: "12.5px",
                            cursor: "pointer",
                          }}
                        >
                          <span>Snap to objects</span>
                          {objectsSnapModeEnabled && (
                            <span style={{ color: "var(--studio-accent, #2563eb)", fontWeight: 700 }}>✓</span>
                          )}
                        </button>
                      )}
                      {onOpenShortcuts && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="menu-shortcuts-btn"
                          onClick={() => {
                            setIsMenuOpen(false);
                            onOpenShortcuts();
                          }}
                          style={{
                            textAlign: "left",
                            padding: "7px 10px",
                            borderRadius: "6px",
                            border: "none",
                            background: "transparent",
                            color: "var(--studio-text, #18181b)",
                            fontSize: "12.5px",
                            cursor: "pointer",
                          }}
                        >
                          Keyboard shortcuts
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
                          style={{
                            textAlign: "left",
                            padding: "7px 10px",
                            borderRadius: "6px",
                            border: "none",
                            background: confirmClear ? "var(--studio-danger-soft, #fef2f2)" : "transparent",
                            color: "var(--studio-danger, #dc2626)",
                            fontSize: "12.5px",
                            fontWeight: confirmClear ? 600 : 400,
                            cursor: "pointer",
                          }}
                        >
                          {confirmClear ? "Confirm clear page" : "Clear page"}
                        </button>
                      )}
                    </>
                  )}
                  <hr
                    aria-hidden="true"
                    style={{
                      border: "none",
                      borderTop: "1px solid var(--studio-border, #f4f4f5)",
                      margin: "3px 0",
                    }}
                  />
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={isDevInspectorOpen}
                    data-testid="toggle-dev-inspector-btn"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onToggleDevInspector();
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      textAlign: "left",
                      padding: "7px 10px",
                      borderRadius: "6px",
                      border: "none",
                      background: "transparent",
                      color: "var(--studio-text-secondary, #52525b)",
                      fontSize: "12.5px",
                      cursor: "pointer",
                    }}
                  >
                    <span>Developer inspector</span>
                    {isDevInspectorOpen && (
                      <span style={{ color: "var(--studio-accent, #2563eb)", fontWeight: 700 }}>✓</span>
                    )}
                  </button>
                </>
              )}
              {guestPendingCount > 0 && userId && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="associate-guest-notebooks-btn"
                  onClick={() => {
                    setIsMenuOpen(false);
                    void handleAssociateGuestNotebooks();
                  }}
                  style={{
                    textAlign: "left",
                    padding: "7px 10px",
                    borderRadius: "6px",
                    border: "none",
                    background: "#eff6ff",
                    color: "#2563eb",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Save {guestPendingCount} guest note{guestPendingCount > 1 ? "s" : ""}
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div
          data-testid="notebook-workspace-bar"
          className="sz-glass-floating"
          style={{
            ...glassSurfaceStyle("floating"),
            position: "absolute",
            bottom: "106px",
            left: "16px",
            zIndex: SZ_LAYERS.FLOATING_CONTROLS,
            display: "flex",
            alignItems: "center",
            gap: "6px",
            padding: "5px 8px",
            borderRadius: SZ_GLASS.radiusPill,
            maxWidth: "calc(100vw - 32px)",
          }}
        >
          <button
            type="button"
            data-testid="open-notebooks-manager-btn"
            onClick={() => {
              refreshList();
              setIsManagerOpen(true);
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 10px",
              borderRadius: "9999px",
              border: "none",
              backgroundColor: "rgba(37, 99, 235, 0.08)",
              color: "#2563eb",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
            title="Manage Notebooks"
          >
            <IconBook size={14} color="#2563eb" />
            <span>Notebooks</span>
          </button>

          {isRenamingTitle ? (
            <input
              type="text"
              data-testid="active-notebook-title-input"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              onBlur={handleSaveActiveTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveActiveTitle();
                if (e.key === "Escape") {
                  setTitleInput(activeNotebook.title);
                  setIsRenamingTitle(false);
                }
              }}
              autoFocus
              style={{
                fontSize: "12.5px",
                fontWeight: 600,
                color: "#0f172a",
                border: "1px solid #2563eb",
                borderRadius: "8px",
                padding: "3px 8px",
                outline: "none",
                width: "140px",
              }}
            />
          ) : (
            <button
              type="button"
              data-testid="active-notebook-title-btn"
              onClick={() => setIsRenamingTitle(true)}
              title="Click to rename notebook"
              style={{
                border: "none",
                background: "transparent",
                padding: "4px 8px",
                fontSize: "12.5px",
                fontWeight: 600,
                color: "#0f172a",
                cursor: "pointer",
                maxWidth: "160px",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {activeNotebook.title}
            </button>
          )}

          <button
            type="button"
            data-testid="quick-new-notebook-btn"
            onClick={handleCreateNewNotebook}
            title="New Notebook"
            className="sz-glass-control"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "26px",
              height: "26px",
              borderRadius: "50%",
              color: SZ_GLASS.textSecondary,
              cursor: "pointer",
            }}
          >
            <IconPlus size={13} color="currentColor" />
          </button>

          <button
            type="button"
            data-testid="download-notebook-btn"
            onClick={handleDownloadPng}
            title="Download PNG (or JSON)"
            className="sz-glass-control"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "26px",
              height: "26px",
              borderRadius: "50%",
              color: SZ_GLASS.textSecondary,
              cursor: "pointer",
            }}
          >
            <IconDownload size={13} color="currentColor" />
          </button>

          <button
            type="button"
            data-testid="share-notebook-btn"
            onClick={handleShareNotebook}
            title="Share Notebook"
            className="sz-glass-control"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "4px",
              height: "26px",
              padding: shareFeedback ? "0 10px" : "0",
              width: shareFeedback ? "auto" : "26px",
              borderRadius: "9999px",
              ...(shareFeedback
                ? {
                    background: "rgba(236, 253, 245, 0.85)",
                    borderColor: "rgba(16, 185, 129, 0.35)",
                    color: "#059669",
                  }
                : { color: SZ_GLASS.textSecondary }),
              fontSize: "11px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {shareFeedback ? (
              <>
                <IconCheck size={12} color="#059669" />
                <span>{shareFeedback}</span>
              </>
            ) : (
              <IconShare size={13} color="#334155" />
            )}
          </button>

          {guestPendingCount > 0 && userId && (
            <button
              type="button"
              data-testid="associate-guest-notebooks-btn"
              onClick={handleAssociateGuestNotebooks}
              style={{
                padding: "4px 10px",
                fontSize: "11px",
                fontWeight: 600,
                color: "#1d4ed8",
                backgroundColor: "#eff6ff",
                border: "1px solid #bfdbfe",
                borderRadius: "9999px",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              Save {guestPendingCount} Guest Note{guestPendingCount > 1 ? "s" : ""} to Account
            </button>
          )}
        </div>
      )}

      {/* Notebook Manager Modal */}
      <SmartZeroModal
        isOpen={isManagerOpen}
        onClose={() => setIsManagerOpen(false)}
        title="Notebooks"
        subtitle="Create, reopen, rename, download, or delete your local notebooks"
        maxWidth={560}
        testId="notebooks-manager-modal"
        ownerDocument={doc}
        ownerWindow={win}
        footer={
          <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
            <button
              type="button"
              data-testid="modal-create-notebook-btn"
              onClick={handleCreateNewNotebook}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "8px 16px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#ffffff",
                backgroundColor: "#2563eb",
                border: "none",
                borderRadius: "10px",
                cursor: "pointer",
              }}
            >
              <IconPlus size={14} color="#ffffff" />
              <span>New Notebook</span>
            </button>

            <button
              type="button"
              onClick={() => setIsManagerOpen(false)}
              style={{
                padding: "8px 16px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#64748b",
                backgroundColor: "transparent",
                border: "1px solid #e2e8f0",
                borderRadius: "10px",
                cursor: "pointer",
              }}
            >
              Close
            </button>
          </div>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {notebooks.length === 0 ? (
            <div style={{ textAlign: "center", padding: "24px", color: "#64748b", fontSize: "13px" }}>
              No notebooks yet. Create one to start drawing.
            </div>
          ) : (
            notebooks.map((nb) => {
              const isCurrent = nb.id === activeNotebook.id;
              const isEditing = editingId === nb.id;
              return (
                <div
                  key={nb.id}
                  data-testid={`notebook-list-item-${nb.id}`}
                  className={isCurrent ? "sz-glass-interactive is-active" : "sz-glass-interactive"}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                    padding: "12px 14px",
                    borderRadius: "14px",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {isEditing ? (
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onBlur={() => {
                          const updated = renameNotebook(nb.id, editingName, win);
                          setEditingId(null);
                          if (updated && isCurrent) onSelectNotebook(updated);
                          refreshList();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            const updated = renameNotebook(nb.id, editingName, win);
                            setEditingId(null);
                            if (updated && isCurrent) onSelectNotebook(updated);
                            refreshList();
                          }
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        autoFocus
                        style={{
                          width: "100%",
                          padding: "4px 8px",
                          fontSize: "13px",
                          fontWeight: 600,
                          border: "1px solid #2563eb",
                          borderRadius: "6px",
                          outline: "none",
                        }}
                      />
                    ) : (
                      <div
                        onClick={() => handleOpenNotebook(nb)}
                        style={{ cursor: "pointer" }}
                      >
                        <div
                          style={{
                            fontSize: "14px",
                            fontWeight: 700,
                            color: "#0f172a",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {nb.title}
                        </div>
                        <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "2px" }}>
                          {nb.pages.length} page{nb.pages.length === 1 ? "" : "s"} ·{" "}
                          {nb.ownerType === "guest" ? "Local Guest" : "Account"}
                        </div>
                      </div>
                    )}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => handleOpenNotebook(nb)}
                        style={{
                          padding: "5px 10px",
                          fontSize: "12px",
                          fontWeight: 600,
                          color: "#2563eb",
                          backgroundColor: "#eff6ff",
                          border: "1px solid #bfdbfe",
                          borderRadius: "8px",
                          cursor: "pointer",
                        }}
                      >
                        Open
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(nb.id);
                        setEditingName(nb.title);
                      }}
                      title="Rename"
                      style={{
                        padding: "6px",
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                        backgroundColor: "#ffffff",
                        cursor: "pointer",
                      }}
                    >
                      <IconEdit size={13} color="#475569" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadJson(nb)}
                      title="Download .excalidraw"
                      style={{
                        padding: "6px",
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                        backgroundColor: "#ffffff",
                        cursor: "pointer",
                      }}
                    >
                      <IconDownload size={13} color="#475569" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteNotebook(nb.id)}
                      title="Delete Notebook"
                      style={{
                        padding: "6px",
                        borderRadius: "8px",
                        border: "1px solid #fecaca",
                        backgroundColor: "#fef2f2",
                        cursor: "pointer",
                      }}
                    >
                      <IconTrash size={13} color="#dc2626" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </SmartZeroModal>
    </>
  );
};
