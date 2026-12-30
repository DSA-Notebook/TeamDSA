import React from "react";
import { associateGuestNotebooksWithUser, type NotebookRecord } from "../../platform/storage/notebookStore";
import type { AppExperienceMode, AppUserProfile } from "../types";

export interface GuestNotebookBannerProps {
  mode: AppExperienceMode;
  pendingGuestNotebooksCount: number;
  effectiveUser: AppUserProfile;
  apiBaseUrl: string;
  win: Window | undefined;
  setGuestAssociationBannerDismissed: React.Dispatch<React.SetStateAction<boolean>>;
  setActiveNotebook: React.Dispatch<React.SetStateAction<NotebookRecord | null>>;
  setNotebooksVersion: React.Dispatch<React.SetStateAction<number>>;
}

export const GuestNotebookBanner: React.FC<GuestNotebookBannerProps> = ({
  mode,
  pendingGuestNotebooksCount,
  effectiveUser,
  apiBaseUrl,
  win,
  setGuestAssociationBannerDismissed,
  setActiveNotebook,
  setNotebooksVersion,
}) => (
          <div
            data-testid="guest-notebook-association-banner"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              marginTop: mode === "home" ? "64px" : 0,
              padding: "8px 20px",
              backgroundColor: "var(--studio-accent-soft)",
              borderBottom: "1px solid var(--studio-accent-border)",
              fontSize: "12.5px",
              color: "var(--studio-text)",
              flexShrink: 0,
            }}
          >
            <span>
              You have {pendingGuestNotebooksCount} local guest notebook
              {pendingGuestNotebooksCount > 1 ? "s" : ""} in this browser. Add {pendingGuestNotebooksCount > 1 ? "them" : "it"} to your account?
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
                Add to account
              </button>
              <button
                type="button"
                onClick={() => setGuestAssociationBannerDismissed(true)}
                style={{
                  padding: "4px 8px",
                  fontSize: "12px",
                  fontWeight: 500,
                  color: "var(--studio-text-secondary)",
                  backgroundColor: "transparent",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                Dismiss
              </button>
            </div>
          </div>
);
