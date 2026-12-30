import React from "react";
import { SZ_LAYERS } from "../../../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../../../platform/constants/liquidGlass";
import {
  IconBook,
  IconPlus,
  IconDownload,
  IconShare,
} from "../../icons/PlatformIcons";
import type { NotebookRecord } from "../../../platform/storage/notebookStore";

export interface NotebookFloatingBarProps {
  activeNotebook: NotebookRecord;
  refreshList: () => void;
  setIsManagerOpen: (value: boolean) => void;
  isRenamingTitle: boolean;
  setIsRenamingTitle: (value: boolean) => void;
  titleInput: string;
  setTitleInput: (value: string) => void;
  handleSaveActiveTitle: () => void;
  handleCreateNewNotebook: () => void;
  handleDownloadPng: () => Promise<void>;
  handleShareNotebook: () => Promise<void>;
  shareFeedback: string | null;
  guestPendingCount: number;
  userId?: string | null;
  handleAssociateGuestNotebooks: () => void;
}

export const NotebookFloatingBar: React.FC<NotebookFloatingBarProps> = ({
  activeNotebook,
  refreshList,
  setIsManagerOpen,
  isRenamingTitle,
  setIsRenamingTitle,
  titleInput,
  setTitleInput,
  handleSaveActiveTitle,
  handleCreateNewNotebook,
  handleDownloadPng,
  handleShareNotebook,
  shareFeedback,
  guestPendingCount,
  userId,
  handleAssociateGuestNotebooks,
}) => (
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
            title="Download page as PNG"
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
            aria-label="Copy local link"
            title="Copy local link for this browser only"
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
                    background: "var(--studio-surface-solid)",
                    borderColor: "var(--studio-border)",
                    color: "var(--studio-text)",
                  }
                : { color: SZ_GLASS.textSecondary }),
              fontSize: "11px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {shareFeedback ? (
              <>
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
);
