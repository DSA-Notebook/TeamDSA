import React from "react";
import { AuthPortal } from "../../platform/auth/AuthPortal";
import type { AppExperienceMode, AppUserProfile } from "../types";

export interface TeacherRestrictedViewProps {
  effectiveUser: AppUserProfile | null;
  handleSwitchMode: (newMode: AppExperienceMode) => void;
  setMode: React.Dispatch<React.SetStateAction<AppExperienceMode>>;
  doc: Document | undefined;
  win: Window | undefined;
}

export const TeacherRestrictedView: React.FC<TeacherRestrictedViewProps> = ({
  effectiveUser,
  handleSwitchMode,
  setMode,
  doc,
  win,
}) => (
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
);
