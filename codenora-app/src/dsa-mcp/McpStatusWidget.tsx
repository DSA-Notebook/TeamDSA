/**
 * DSA Notebook — Unobtrusive MCP Status Pill & Connection Modal
 *
 * Shows live bridge & external MCP agent status in the whiteboard header and
 * lets users copy ready-to-paste STDIO or Streamable HTTP configs for Claude,
 * Gemini CLI, or Cursor without supplying any API keys.
 */

import React, { useEffect, useState } from "react";

import { SmartZeroModal } from "../platform/ui/SmartZeroModal";
import {
  generateSocraticHint,
  type SocraticHintResult,
} from "../../../server/dsa/socraticHintEngine";
import type { DsaMcpBridgeStatus } from "./useDsaMcpBridge";

export interface McpStatusWidgetProps {
  status: DsaMcpBridgeStatus;
  notebookTitle?: string;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onOpenDevInspector?: () => void;
  isLessonDismissed?: boolean;
  onRestoreLesson?: () => void;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export const McpStatusWidget: React.FC<McpStatusWidgetProps> = ({
  status,
  notebookTitle = "DSA Notebook",
  isOpen: controlledOpen,
  onOpenChange,
  onOpenDevInspector,
  isLessonDismissed = false,
  onRestoreLesson,
  ownerDocument,
  ownerWindow,
}) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [recentToolPulse, setRecentToolPulse] = useState(false);
  const [socraticHint, setSocraticHint] = useState<SocraticHintResult | null>(null);

  useEffect(() => {
    setSocraticHint(null);
  }, [status.dsaState?.version, status.learningSession?.currentStepIndex]);

  const isOpen = controlledOpen !== undefined ? controlledOpen : uncontrolledOpen;
  const setIsOpen = (next: boolean) => {
    if (controlledOpen === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (!status.lastToolEvent) return;
    setRecentToolPulse(true);
    const timer = setTimeout(() => setRecentToolPulse(false), 1800);
    return () => clearTimeout(timer);
  }, [status.lastToolEvent]);

  const structuresCount = status.dsaState
    ? Object.keys(status.dsaState.structures).length
    : 0;
  const nodesCount = status.dsaState
    ? Object.keys(status.dsaState.nodes ?? {}).length
    : 0;
  const pointersCount = status.dsaState
    ? Object.keys(status.dsaState.pointers).length
    : 0;
  const variablesCount = status.dsaState
    ? Object.keys(status.dsaState.variables).length
    : 0;

  const [compact, setCompact] = useState(false);
  const isAgentActive = status.activeMcpClients > 0;
  const dotColor = !status.bridgeConnected
    ? "#a1a1aa"
    : status.aiWritesPaused
      ? "#d97706"
      : isAgentActive
        ? "#16a34a"
        : "#2563eb";
  const labelText = !status.bridgeConnected
    ? "AI disconnected"
    : status.aiWritesPaused
      ? "AI paused"
      : isAgentActive
        ? "AI connected"
        : "Connect AI";

  const stdioSnippet = JSON.stringify(
    {
      mcpServers: {
        "dsa-notebook": {
          command: "node",
          args: ["<PATH_TO_REPO>/dist/mcp-stdio.mjs"],
          env: {
            DSA_NOTEBOOK_URL: status.httpEndpointUrl.replace(/\/mcp$/, ""),
          },
        },
      },
    },
    null,
    2,
  );

  const httpSnippet = JSON.stringify(
    {
      mcpServers: {
        "dsa-notebook": {
          type: "http",
          url: compact ? `${status.httpEndpointUrl}?profile=core` : status.httpEndpointUrl,
        },
      },
    },
    null,
    2,
  );

  const copyText = async (key: string, text: string) => {
    try {
      await ownerWindow?.navigator?.clipboard?.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  return (
    <>
      <button
        type="button"
        className="mcp-status-pill"
        data-testid="mcp-status-btn"
        aria-label={`AI status: ${labelText}`}
        onClick={() => setIsOpen(true)}
        title={
          !status.bridgeConnected
            ? "AI bridge disconnected. Open connection settings"
            : isAgentActive
              ? "View the connected AI agent and permissions"
              : "Connect an external AI agent via MCP"
        }
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "6px",
          height: "28px",
          padding: "0 10px",
          fontSize: "12px",
          fontWeight: 500,
          color: "var(--studio-text, #18181b)",
          background: "var(--studio-surface-solid, #ffffff)",
          border: "1px solid var(--studio-border, #e4e4e7)",
          borderRadius: "9999px",
          cursor: "pointer",
          whiteSpace: "nowrap",
          flexShrink: 0,
          boxShadow: recentToolPulse
            ? "0 0 0 2px rgba(22, 163, 74, 0.2)"
            : undefined,
          transition: "box-shadow 0.2s ease",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: "7px",
            height: "7px",
            borderRadius: "50%",
            backgroundColor: dotColor,
            flexShrink: 0,
            boxShadow: recentToolPulse
              ? `0 0 0 4px ${dotColor}33`
              : undefined,
            transition: "box-shadow 0.2s ease",
          }}
        />
        <span className="mcp-status-label">{labelText}</span>
      </button>

      <SmartZeroModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Connect an AI tutor"
        subtitle={`Workspace: ${notebookTitle}`}
        maxWidth={540}
        testId="mcp-connection-modal"
        ownerDocument={ownerDocument}
        ownerWindow={ownerWindow}
        footer={
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {onOpenDevInspector && (
              <button
                type="button"
                data-testid="modal-open-dev-inspector-btn"
                onClick={() => {
                  setIsOpen(false);
                  onOpenDevInspector();
                }}
                style={{
                  padding: "7px 12px",
                  fontSize: "12.5px",
                  fontWeight: 500,
                  color: "#52525b",
                  backgroundColor: "#f4f4f5",
                  border: "1px solid #e4e4e7",
                  borderRadius: "8px",
                  cursor: "pointer",
                }}
              >
                Developer inspector
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              style={{
                padding: "7px 14px",
                fontSize: "12.5px",
                fontWeight: 600,
                color: "#ffffff",
                backgroundColor: "#2563eb",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
              }}
            >
              Done
            </button>
          </div>
        }
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            fontSize: "13px",
            color: "#1e293b",
            maxHeight: "min(62vh, 460px)",
            overflowY: "auto",
            paddingRight: "2px",
          }}
        >
          <div
            style={{
              padding: "10px 12px",
              borderRadius: "10px",
              backgroundColor: "#f8fafc",
              border: "1px solid #e2e8f0",
              display: "flex",
              flexDirection: "column",
              gap: "4px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "8px",
              }}
            >
              <div>
                <strong>Bridge:</strong>{" "}
                {status.bridgeConnected ? "Connected" : "Reconnecting..."}{" "}
                · <strong>Live State:</strong> {structuresCount} structures,{" "}
                {nodesCount} nodes, {pointersCount} pointers, {variablesCount} variables
              </div>
              {status.lastToolEvent && (
                <span style={{ fontSize: "11.5px", color: "#059669", fontWeight: 600 }}>
                  Last tool: <code>{status.lastToolEvent.tool}</code>
                </span>
              )}
            </div>
            <div style={{ fontSize: "11.5px", color: "#64748b" }}>
              Connected MCP clients automatically target your active open whiteboard tab.
              If you have multiple tabs open, agents can inspect or target{" "}
              <code>{status.sessionId}</code> via <code>list_sessions</code>.
            </div>
          </div>

          {/* Unified Workspace Controls: Pause AI edits, Socratic Hint, Restore hidden lesson */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "8px",
              padding: "9px 12px",
              borderRadius: "10px",
              border: "1px solid #e4e4e7",
              background: "#ffffff",
            }}
          >
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "12.5px",
                fontWeight: 500,
                color: "#18181b",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                data-testid="mcp-pause-ai-toggle"
                disabled={!status.bridgeConnected}
                checked={status.aiWritesPaused}
                onChange={(e) => status.setAiWritesPaused(e.target.checked)}
              />
              <span>Pause AI canvas edits</span>
            </label>

            <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              {status.learningSession && onRestoreLesson && (
                <button
                  type="button"
                  data-testid="mcp-restore-lesson-btn"
                  onClick={() => {
                    onRestoreLesson();
                    setIsOpen(false);
                  }}
                  style={{
                    height: "28px",
                    padding: "0 10px",
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#2563eb",
                    background: "#eff6ff",
                    border: "1px solid #bfdbfe",
                    borderRadius: "7px",
                    cursor: "pointer",
                  }}
                >
                  {isLessonDismissed ? "Show timeline" : "Find lesson card"}
                </button>
              )}
              <button
                type="button"
                data-testid="mcp-socratic-hint-btn"
                onClick={() => {
                  if (status.dsaState) {
                    setSocraticHint(generateSocraticHint(status.dsaState, undefined, status.learningSession?.title));
                  }
                }}
                style={{
                  height: "28px",
                  padding: "0 10px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#18181b",
                  background: "#f4f4f5",
                  border: "1px solid #e4e4e7",
                  borderRadius: "7px",
                  cursor: "pointer",
                }}
              >
                Hint without spoiling
              </button>
            </div>
          </div>

          {socraticHint && (
            <div
              data-testid="mcp-socratic-hint-card"
              style={{
                padding: "10px 12px",
                borderRadius: "10px",
                background: "#eff6ff",
                border: "1px solid #bfdbfe",
                display: "flex",
                flexDirection: "column",
                gap: "5px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                }}
              >
                <strong style={{ fontSize: "12.5px", color: "#1d4ed8" }}>
                  {socraticHint.title}
                </strong>
                <button
                  type="button"
                  aria-label="Close hint"
                  onClick={() => setSocraticHint(null)}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "#64748b",
                    cursor: "pointer",
                    fontSize: "13px",
                  }}
                >
                  ×
                </button>
              </div>
              <p style={{ margin: 0, fontSize: "12px", color: "#1e293b", lineHeight: 1.45 }}>
                {socraticHint.hint}
              </p>
              <p
                style={{
                  margin: 0,
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#1d4ed8",
                  lineHeight: 1.45,
                }}
              >
                Think about: {socraticHint.guidingQuestion}
              </p>
            </div>
          )}

          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "6px",
              }}
            >
              <strong>Streamable HTTP</strong>
              <label style={{ fontSize: "12px", cursor: "pointer" }}>
                <input type="checkbox" checked={compact} onChange={e => {
                  setCompact(e.target.checked);
                  setCopiedKey(null);
                }} /> Compact tools
              </label>
              <button
                type="button"
                onClick={() => copyText("http", httpSnippet)}
                style={{
                  fontSize: "11.5px",
                  fontWeight: 600,
                  padding: "3px 10px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  cursor: "pointer",
                }}
              >
                {copiedKey === "http" ? "Copied" : "Copy JSON"}
              </button>
            </div>
            <pre
              style={{
                margin: 0,
                padding: "10px",
                borderRadius: "8px",
                backgroundColor: "#0f172a",
                color: "#e2e8f0",
                fontSize: "11.5px",
                overflowX: "auto",
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
              }}
            >
              {httpSnippet}
            </pre>
          </div>

          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "6px",
              }}
            >
              <strong>Option 2: STDIO (Claude Desktop / Gemini CLI / Cursor)</strong>
              <button
                type="button"
                onClick={() => copyText("stdio", stdioSnippet)}
                style={{
                  fontSize: "11.5px",
                  fontWeight: 600,
                  padding: "3px 10px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  cursor: "pointer",
                }}
              >
                {copiedKey === "stdio" ? "Copied" : "Copy JSON"}
              </button>
            </div>
            <p style={{ margin: "0 0 6px", fontSize: "12px", color: "#475569" }}>
              Run <code>yarn build:mcp</code> once, then replace{" "}
              <code>&lt;PATH_TO_REPO&gt;</code> with this repository&apos;s
              absolute path. No LLM API key is required in DSA Notebook.
            </p>
            <pre
              style={{
                margin: 0,
                padding: "10px",
                borderRadius: "8px",
                backgroundColor: "#0f172a",
                color: "#e2e8f0",
                fontSize: "11.5px",
                overflowX: "auto",
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
              }}
            >
              {stdioSnippet}
            </pre>
          </div>
        </div>
      </SmartZeroModal>
    </>
  );
};
