import React, { useState, useEffect, useCallback, useRef } from "react";

import { getSelectedElements } from "@excalidraw/element";
import { exportToBlob, exportToSvg } from "@excalidraw/excalidraw";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  defaultPreferences,
  type StudentPreferences,
} from "../../../../server/dsa/studentPreferences";
import {
  backup,
  studyMarkdown,
  printStudy,
} from "../../notebook/notebookTransfer";
import { library, lastGoodCopy } from "../../platform/storage/notebookDatabase";
/**
 * SMART ZERO Platform — Multi-Notebook Workspace Bar & Manager
 *
 * Floating Liquid Glass control bar for Interactive Whiteboard:
 * - Displays active notebook title with inline rename
 * - Opens Notebook Manager modal (create, reopen, rename, delete)
 * - Quick Download (.excalidraw JSON / PNG) & Share actions
 * - Guest-to-Account notebook association banner when signed in with guest notebooks
 */

import { notebookImageLayers } from "../../notebook/notebookImage";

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

import { NotebookTopbarControls } from "./workspace-bar/NotebookTopbarControls";
import { NotebookFloatingBar } from "./workspace-bar/NotebookFloatingBar";
import { NotebookManagerModal } from "./workspace-bar/NotebookManagerModal";

export interface NotebookWorkspaceBarProps {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  activeNotebook: NotebookRecord;
  onPreferences?: (preferences: StudentPreferences) => void;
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
  const win =
    ownerWindow || (typeof window !== "undefined" ? window : undefined);
  const doc =
    ownerDocument || (typeof document !== "undefined" ? document : undefined);

  const database = library(win);
  const [status, setStatus] = useState(database?.status ?? saveStatus);
  useEffect(() => {
    if (!database) {
      setStatus(saveStatus);
      return;
    }
    const update = () => setStatus(database.status);
    database.listeners.add(update);
    update();
    return () => {
      database.listeners.delete(update);
    };
  }, [database, saveStatus]);
  const [notebooks, setNotebooks] = useState<NotebookRecord[]>(() =>
    listNotebooksForOwner(userId, win),
  );
  const [isManagerOpen, setIsManagerOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const preferences = activeNotebook.preferences ?? defaultPreferences;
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
    if (!isMenuOpen || !doc) {
      return;
    }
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

  React.useImperativeHandle(
    managerRef,
    () => () => {
      refreshList();
      setIsManagerOpen(true);
    },
    [refreshList],
  );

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
        const fresh = createNotebook(
          { title: "Notebook 1", ownerId: userId },
          win,
        );
        refreshList();
        onSelectNotebook(fresh);
      }
    }
  };

  const importInput = useRef<HTMLInputElement>(null);
  const [transferError, setTransferError] = useState("");
  const transfer = async (
    format: "backup" | "markdown" | "print" | "previous",
  ) => {
    if (!doc || !win) {
      return;
    }
    try {
      const book =
        format === "previous"
          ? await lastGoodCopy(win, activeNotebook.id)
          : getNotebookById(activeNotebook.id, win) ?? activeNotebook;
      if (!book) {
        throw new Error("No earlier save available yet.");
      }
      setTransferError("");
      if (format === "print") {
        return await printStudy(book, win);
      }
      const md = format === "markdown";
      const data = md ? studyMarkdown(book) : backup(book);
      const link = doc.createElement("a");
      const realm = win as Window & typeof globalThis;
      const url = realm.URL.createObjectURL(
        new realm.Blob([data], {
          type: md ? "text/markdown" : "application/json",
        }),
      );
      link.href = url;
      link.download =
        book.title.replace(/[^a-z0-9-_]+/gi, "_") +
        (md ? ".md" : ".dsanb.json");
      link.click();
      win.setTimeout(() => realm.URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setSettings(false);
      setTransferError(String(error));
      setIsMenuOpen(true);
    }
  };
  const handleDownloadJson = (nb: NotebookRecord) => {
    if (!doc) {
      return;
    }
    const json = exportNotebookJsonPayload(nb);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = doc.createElement("a");
    a.href = url;
    a.download = `${
      nb.title.replace(/[^a-z0-9-_]+/gi, "_") || "notebook"
    }.excalidraw`;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadImage = async (
    format: "png" | "svg",
    selectionOnly = false,
  ) => {
    const view = doc?.defaultView;
    if (!excalidrawAPI || excalidrawAPI.isDestroyed || !doc || !view) {
      return;
    }
    try {
      setTransferError("");
      const page = activeNotebook.pages.find(
        (p) => p.id === activeNotebook.activePageId,
      );
      const stage = doc.querySelector('[data-testid="app-shell-main-stage"]');
      const layers =
        !selectionOnly && page && stage
          ? notebookImageLayers(page, stage)
          : { behind: [], above: [] };
      const scene = excalidrawAPI.getSceneElements();
      const elements = selectionOnly
        ? getSelectedElements(scene, excalidrawAPI.getAppState(), {
            includeBoundTextElement: true,
            includeElementsInFrames: true,
          })
        : [...layers.behind, ...scene, ...layers.above];
      if (!elements.length) {
        throw new Error(
          selectionOnly
            ? "Select shapes on the canvas first."
            : "This page is empty.",
        );
      }
      const options = {
        elements,
        appState: { ...excalidrawAPI.getAppState(), exportBackground: true },
        files: excalidrawAPI.getFiles(),
        exportPadding: 20,
      };
      const blob =
        format === "svg"
          ? new view.Blob([(await exportToSvg(options)).outerHTML], {
              type: "image/svg+xml",
            })
          : await exportToBlob({
              ...options,
              mimeType: "image/png",
              maxWidthOrHeight: 8192,
            });
      const url = view.URL.createObjectURL(blob);
      const a = doc.createElement("a");
      a.href = url;
      a.download = `${
        activeNotebook.title.replace(/[^a-z0-9-_]+/gi, "_") || "notebook"
      }.${format}`;
      doc.body.appendChild(a);
      a.click();
      a.remove();
      view.setTimeout(() => view.URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setTransferError(
        `Could not export ${format.toUpperCase()}. ${String(error)}`,
      );
      setIsMenuOpen(true);
    }
  };

  const handleShareNotebook = async () => {
    const shareUrl = win?.location
      ? `${win.location.origin}/whiteboard?notebook=${encodeURIComponent(
          activeNotebook.id,
        )}`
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
    if (!userId) {
      return;
    }
    const count = associateGuestNotebooksWithUser(
      userId,
      userToken,
      apiBaseUrl,
      win,
    );
    if (count > 0) {
      refreshList();
      setShareFeedback(`Saved ${count} guest notebook${count > 1 ? "s" : ""}`);
      setTimeout(() => setShareFeedback(null), 2600);
    }
  };

  return (
    <>
      {variant === "topbar" ? (
        <NotebookTopbarControls
          menuContainerRef={menuContainerRef}
          importInput={importInput}
          activeNotebook={activeNotebook}
          isRenamingTitle={isRenamingTitle}
          setIsRenamingTitle={setIsRenamingTitle}
          titleInput={titleInput}
          setTitleInput={setTitleInput}
          handleSaveActiveTitle={handleSaveActiveTitle}
          status={status}
          database={database}
          shareFeedback={shareFeedback}
          transfer={transfer}
          onPreferences={onPreferences}
          preferences={preferences}
          isMenuOpen={isMenuOpen}
          setIsMenuOpen={setIsMenuOpen}
          settings={settings}
          setSettings={setSettings}
          win={win}
          userId={userId}
          setNotebooks={setNotebooks}
          onSelectNotebook={onSelectNotebook}
          transferError={transferError}
          setTransferError={setTransferError}
          handleCreateNewNotebook={handleCreateNewNotebook}
          refreshList={refreshList}
          setIsManagerOpen={setIsManagerOpen}
          handleDownloadImage={handleDownloadImage}
          handleDownloadJson={handleDownloadJson}
          handleShareNotebook={handleShareNotebook}
          onOpenClassroom={onOpenClassroom}
          onToggleDevInspector={onToggleDevInspector}
          isDevInspectorOpen={isDevInspectorOpen}
          theme={theme}
          onToggleTheme={onToggleTheme}
          gridModeEnabled={gridModeEnabled}
          onToggleGrid={onToggleGrid}
          objectsSnapModeEnabled={objectsSnapModeEnabled}
          onToggleSnap={onToggleSnap}
          onOpenShortcuts={onOpenShortcuts}
          onClearPage={onClearPage}
          confirmClear={confirmClear}
          setConfirmClear={setConfirmClear}
          guestPendingCount={guestPendingCount}
          handleAssociateGuestNotebooks={handleAssociateGuestNotebooks}
        />
      ) : (
        <NotebookFloatingBar
          activeNotebook={activeNotebook}
          refreshList={refreshList}
          setIsManagerOpen={setIsManagerOpen}
          isRenamingTitle={isRenamingTitle}
          setIsRenamingTitle={setIsRenamingTitle}
          titleInput={titleInput}
          setTitleInput={setTitleInput}
          handleSaveActiveTitle={handleSaveActiveTitle}
          handleCreateNewNotebook={handleCreateNewNotebook}
          handleDownloadPng={() => handleDownloadImage("png")}
          handleShareNotebook={handleShareNotebook}
          shareFeedback={shareFeedback}
          guestPendingCount={guestPendingCount}
          userId={userId}
          handleAssociateGuestNotebooks={handleAssociateGuestNotebooks}
        />
      )}

      {/* Notebook Manager Modal */}
      <NotebookManagerModal
        isManagerOpen={isManagerOpen}
        setIsManagerOpen={setIsManagerOpen}
        doc={doc}
        win={win}
        handleCreateNewNotebook={handleCreateNewNotebook}
        notebooks={notebooks}
        activeNotebook={activeNotebook}
        editingId={editingId}
        setEditingId={setEditingId}
        editingName={editingName}
        setEditingName={setEditingName}
        onSelectNotebook={onSelectNotebook}
        refreshList={refreshList}
        handleOpenNotebook={handleOpenNotebook}
        handleDownloadJson={handleDownloadJson}
        handleDeleteNotebook={handleDeleteNotebook}
      />
    </>
  );
};
