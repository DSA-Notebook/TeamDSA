import React from "react";
import { AuthPortal } from "../../platform/auth/AuthPortal";
import { SmartZeroModal } from "../../platform/ui/SmartZeroModal";
import type { AppExperienceMode } from "../types";

export interface AppShellModalsProps {
  isQuickJoinOpen: boolean;
  setIsQuickJoinOpen: React.Dispatch<React.SetStateAction<boolean>>;
  quickJoinInput: string;
  setQuickJoinInput: React.Dispatch<React.SetStateAction<string>>;
  handleQuickJoinSubmit: (e: React.FormEvent) => void;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  authModalRole: "teacher" | "student" | "personal" | undefined;
  setAuthModalRole: React.Dispatch<React.SetStateAction<"teacher" | "student" | "personal" | undefined>>;
  isAboutModalOpen: boolean;
  setIsAboutModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handleSwitchMode: (newMode: AppExperienceMode) => void;
  doc: Document | undefined;
  win: Window | undefined;
}

export const AppShellModals: React.FC<AppShellModalsProps> = ({
  isQuickJoinOpen,
  setIsQuickJoinOpen,
  quickJoinInput,
  setQuickJoinInput,
  handleQuickJoinSubmit,
  isAuthModalOpen,
  setIsAuthModalOpen,
  authModalRole,
  setAuthModalRole,
  isAboutModalOpen,
  setIsAboutModalOpen,
  handleSwitchMode,
  doc,
  win,
}) => (
  <>
      {/* Quick Join Modal (Shared Portal Modal) */}
      <SmartZeroModal
        isOpen={isQuickJoinOpen}
        onClose={() => setIsQuickJoinOpen(false)}
        title="Join Classroom"
        subtitle="Enter the 6-character room code from your teacher:"
        maxWidth={400}
        testId="quick-join-modal-overlay"
        ownerDocument={doc}
        ownerWindow={win}
        footer={
          <>
            <button
              type="button"
              data-testid="quick-join-cancel-btn"
              onClick={() => setIsQuickJoinOpen(false)}
              style={{
                padding: "8px 14px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#64748b",
                backgroundColor: "transparent",
                border: "none",
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="quick-join-submit-btn"
              disabled={!quickJoinInput.trim()}
              onClick={handleQuickJoinSubmit as any}
              style={{
                padding: "8px 18px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#ffffff",
                backgroundColor: "#2563eb",
                border: "none",
                borderRadius: "8px",
                cursor: !quickJoinInput.trim() ? "not-allowed" : "pointer",
                opacity: !quickJoinInput.trim() ? 0.6 : 1,
                boxShadow: "0 2px 4px rgba(37, 99, 235, 0.2)",
              }}
            >
              Join
            </button>
          </>
        }
      >
        <form onSubmit={handleQuickJoinSubmit}>
          <input
            data-testid="quick-join-input"
            type="text"
            value={quickJoinInput}
            onChange={(e) => setQuickJoinInput(e.target.value.toUpperCase())}
            placeholder="XXX-XXX"
            maxLength={7}
            autoFocus
            className="sz-glass-input"
            style={{
              width: "100%",
              padding: "12px",
              fontSize: "18px",
              fontWeight: 700,
              textAlign: "center",
              letterSpacing: "0.1em",
              fontFamily: "monospace",
              borderRadius: "10px",
              outline: "none",
              boxSizing: "border-box",
            }}
          />
        </form>
      </SmartZeroModal>

      {/* Sign In / Registration Modal */}
      <SmartZeroModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setAuthModalRole(undefined);
        }}
        title={
          authModalRole === "teacher"
            ? "Teacher Sign In"
            : authModalRole === "student"
              ? "Student Sign In"
              : authModalRole === "personal"
                ? "Personal Account"
                : "Sign In to DSA Notebook"
        }
        subtitle="Access your personalized workspace, classes & notebook library"
        maxWidth={460}
        testId="auth-portal-modal"
        ownerDocument={doc}
        ownerWindow={win}
      >
        <AuthPortal
          portalRole={authModalRole}
          onSuccess={(u) => {
            setIsAuthModalOpen(false);
            setAuthModalRole(undefined);
            if (u.role === "teacher" || u.role === "admin") {
              handleSwitchMode("teacher");
            } else if (u.role === "student") {
              handleSwitchMode("student");
            } else {
              handleSwitchMode("home");
            }
          }}
          ownerDocument={doc}
          ownerWindow={win}
        />
      </SmartZeroModal>

      {/* About DSA Notebook Modal */}
      <SmartZeroModal
        isOpen={isAboutModalOpen}
        onClose={() => setIsAboutModalOpen(false)}
        title="About DSA Notebook"
        subtitle="MCP-FIRST VISUAL DSA WHITEBOARD"
        maxWidth={440}
        testId="about-smart-zero-modal"
        ownerDocument={doc}
        ownerWindow={win}
        footer={
          <button
            type="button"
            className="sz-glass-button sz-glass-button--primary"
            onClick={() => setIsAboutModalOpen(false)}
            style={{
              padding: "8px 18px",
              borderRadius: "10px",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Close
          </button>
        }
      >
        <div style={{ fontSize: "13.5px", lineHeight: 1.6, color: "#334155" }}>
          <p style={{ marginTop: 0 }}>
            <strong>DSA Notebook</strong> is an interactive Excalidraw-style whiteboard that exposes live, stateful Data Structures and Algorithms components over the Model Context Protocol (MCP).
          </p>
          <p style={{ marginBottom: 0, color: "#64748b", fontSize: "12.5px" }}>
            Connect Claude, Gemini, or any MCP client without entering API keys—or draw, annotate, and explore notebooks directly on the canvas.
          </p>
        </div>
      </SmartZeroModal>
  </>
);
