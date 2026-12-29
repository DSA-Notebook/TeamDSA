import React from "react";
import { SmartZeroModal } from "../../../platform/ui/SmartZeroModal";
import {
  IconPlus,
  IconEdit,
  IconTrash,
  IconDownload,
} from "../../icons/PlatformIcons";
import {
  type NotebookRecord,
  renameNotebook,
} from "../../../platform/storage/notebookStore";

export interface NotebookManagerModalProps {
  isManagerOpen: boolean;
  setIsManagerOpen: (value: boolean) => void;
  doc: Document | undefined;
  win: Window | undefined;
  handleCreateNewNotebook: () => void;
  notebooks: NotebookRecord[];
  activeNotebook: NotebookRecord;
  editingId: string | null;
  setEditingId: (value: string | null) => void;
  editingName: string;
  setEditingName: (value: string) => void;
  onSelectNotebook: (notebook: NotebookRecord) => void;
  refreshList: () => void;
  handleOpenNotebook: (nb: NotebookRecord) => void;
  handleDownloadJson: (nb: NotebookRecord) => void;
  handleDeleteNotebook: (id: string) => void;
}

export const NotebookManagerModal: React.FC<NotebookManagerModalProps> = ({
  isManagerOpen,
  setIsManagerOpen,
  doc,
  win,
  handleCreateNewNotebook,
  notebooks,
  activeNotebook,
  editingId,
  setEditingId,
  editingName,
  setEditingName,
  onSelectNotebook,
  refreshList,
  handleOpenNotebook,
  handleDownloadJson,
  handleDeleteNotebook,
}) => (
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
);
