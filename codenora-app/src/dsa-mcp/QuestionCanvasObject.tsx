/**
 * DSA Notebook — Canvas-Native Question Element
 *
 * Lives strictly inside the Universal Component Library until dragged onto
 * the canvas. Once placed:
 *  - Idle: compact selectable/draggable/resizable card ("QUESTION · Click to ask")
 *  - Editing: liquid-morphs into prompt editor wired to the existing Antigravity MCP bridge
 *  - Processing: displays calm "ANTIGRAVITY REASONING" shimmer state with spatial guide
 *  - Honest fallback: when no external MCP agent is connected, displays clear status & MCP config action
 */

import React, { useEffect, useRef, useState } from "react";

import { resolveDomOwnership } from "../platform/utils/domOwnership";
import { SZ_LAYERS } from "../platform/constants/layers";
import {
  IconClose,
  IconHelp,
  IconNorthEast,
  IconOpenInFull,
  IconSparkle,
  IconTrash,
} from "./DsaIcons";
import { useLiquidGlass } from "./useLiquidGlass";

export type QuestionElementMode = "idle" | "editing" | "processing" | "answered";

export interface QuestionObjectData {
  id: string;
  sceneX: number;
  sceneY: number;
  prompt: string;
  status: QuestionElementMode;
  submittedAt?: number;
  errorMessage?: string | null;
}

export interface ViewportTransform {
  scrollX: number;
  scrollY: number;
  zoom: number;
}

export interface QuestionCanvasObjectProps {
  item: QuestionObjectData;
  viewport: ViewportTransform;
  isSelected: boolean;
  mcpConnected: boolean;
  activeMcpClients: number;
  onSelect: (id: string) => void;
  onMove: (id: string, sceneX: number, sceneY: number) => void;
  onChangeMode: (id: string, mode: QuestionElementMode) => void;
  onChangePrompt: (id: string, prompt: string) => void;
  onSubmit: (id: string, prompt: string) => void;
  onDelete: (id: string) => void;
  onOpenMcpModal?: () => void;
  ownerWindow?: Window;
}

export const QuestionCanvasObject: React.FC<QuestionCanvasObjectProps> = ({
  item,
  viewport,
  isSelected,
  mcpConnected,
  activeMcpClients,
  onSelect,
  onMove,
  onChangeMode,
  onChangePrompt,
  onSubmit,
  onDelete,
  onOpenMcpModal,
  ownerWindow,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const glassCardRef = useLiquidGlass<HTMLDivElement>(
    "canvasCard",
    {
      radius: item.status === "idle" || item.status === "answered" ? 18 : 22,
      refraction: 20,
      bezel: 0.36,
      chroma: 0.16,
      blur: 0.5,
      specular: 0.84,
      specularWidth: 2,
    },
    item.status,
  );
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const screenX = (item.sceneX + viewport.scrollX) * viewport.zoom;
  const screenY = (item.sceneY + viewport.scrollY) * viewport.zoom;

  const hasAgent = mcpConnected && activeMcpClients > 0;
  const statusDotColor = !mcpConnected
    ? "#a1a1aa"
    : hasAgent
      ? "var(--dsa-success)"
      : "var(--dsa-info)";

  useEffect(() => {
    if (item.status === "editing") {
      textareaRef.current?.focus();
    }
  }, [item.status]);

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("textarea")) return;
    e.stopPropagation();
    onSelect(item.id);

    const { win } = resolveDomOwnership(
      cardRef.current,
      undefined,
      ownerWindow,
    );
    if (!win) return;

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const baseSceneX = item.sceneX;
    const baseSceneY = item.sceneY;
    let moved = false;

    const onMoveEvt = (me: PointerEvent) => {
      const dx = me.clientX - startClientX;
      const dy = me.clientY - startClientY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        moved = true;
        setIsDragging(true);
      }
      if (moved) {
        onMove(
          item.id,
          Math.round(baseSceneX + dx / (viewport.zoom || 1)),
          Math.round(baseSceneY + dy / (viewport.zoom || 1)),
        );
      }
    };

    const onUpEvt = () => {
      win.removeEventListener("pointermove", onMoveEvt);
      win.removeEventListener("pointerup", onUpEvt);
      setIsDragging(false);
      // Treat click without drag as expanding the Question prompt editor
      if (!moved && (item.status === "idle" || item.status === "answered")) {
        onChangeMode(item.id, "editing");
      }
    };

    win.addEventListener("pointermove", onMoveEvt);
    win.addEventListener("pointerup", onUpEvt);
  };

  const handleSubmit = () => {
    const trimmed = item.prompt.trim();
    if (!trimmed) return;
    onSubmit(item.id, trimmed);
  };

  const cornerHandleStyle = (
    pos: React.CSSProperties,
  ): React.CSSProperties => ({
    position: "absolute",
    width: "8px",
    height: "8px",
    background: "var(--dsa-surface)",
    border: "1.5px solid var(--dsa-primary)",
    borderRadius: "50%",
    pointerEvents: "none",
    ...pos,
  });

  // Compact Idle / Answered Canvas Card (Stitch Screen 02b / 05)
  if (item.status === "idle" || item.status === "answered") {
    return (
      <div
        ref={(node) => {
          cardRef.current = node;
          (glassCardRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
        }}
        role="button"
        tabIndex={0}
        data-testid={`canvas-question-${item.id}`}
        data-status={item.status}
        onPointerDown={handlePointerDown}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onChangeMode(item.id, "editing");
          } else if (e.key === "Delete" || e.key === "Backspace") {
            onDelete(item.id);
          }
        }}
        className={`dsa-question-card dsa-lg-dropdown-panel${isDragging ? " is-dragging" : ""}`}
        style={{
          position: "absolute",
          left: `${screenX}px`,
          top: `${screenY}px`,
          width: "176px",
          minHeight: "88px",
          padding: "12px",
          border:
            isSelected || item.status === "idle"
              ? "1.5px solid rgba(37, 99, 235, 0.72)"
              : "1px solid rgba(255, 255, 255, 0.78)",
          borderRadius: "18px",
          boxShadow: isSelected
            ? "0 12px 32px -6px rgba(37, 99, 235, 0.18)"
            : "0 6px 20px -4px rgba(23, 23, 28, 0.08)",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: "8px",
          cursor: isDragging ? "grabbing" : "pointer",
          zIndex: SZ_LAYERS.FLOATING_CONTROLS + 1,
          pointerEvents: "auto",
          userSelect: "none",
          boxSizing: "border-box",
        }}
      >
        {isSelected && (
          <>
            <span style={cornerHandleStyle({ top: "-4px", left: "-4px" })} />
            <span style={cornerHandleStyle({ top: "-4px", right: "-4px" })} />
            <span style={cornerHandleStyle({ bottom: "-4px", left: "-4px" })} />
            <span style={cornerHandleStyle({ bottom: "-4px", right: "-4px" })} />
          </>
        )}

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <IconHelp size={18} color="var(--dsa-primary)" />
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span
              style={{
                fontSize: "11px",
                fontWeight: 500,
                color: "var(--dsa-primary)",
                fontFamily: "var(--dsa-font-sans)",
              }}
            >
              {item.status === "answered" ? "Ask again" : "Click to ask"}
            </span>
            {isSelected && (
              <button
                type="button"
                aria-label="Delete question"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(item.id);
                }}
                className="dsa-icon-btn"
                style={{ width: "24px", height: "24px", borderRadius: "50%" }}
              >
                <IconTrash size={13} />
              </button>
            )}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span
            style={{
              fontSize: "12.5px",
              fontWeight: 600,
              letterSpacing: "0.02em",
              color: "var(--dsa-on-surface)",
              fontFamily: "var(--dsa-font-sans)",
            }}
          >
            {item.status === "answered" ? "Question" : "QUESTION"}
          </span>
          <IconOpenInFull size={13} color="var(--dsa-primary)" />
        </div>
      </div>
    );
  }

  // Processing State (Stitch Screen 04)
  if (item.status === "processing") {
    return (
      <div
        ref={(node) => {
          cardRef.current = node;
          (glassCardRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
        }}
        data-testid={`canvas-question-processing-${item.id}`}
        onPointerDown={handlePointerDown}
        className="dsa-question-card dsa-lg-dropdown-panel"
        style={{
          position: "absolute",
          left: `${screenX}px`,
          top: `${screenY}px`,
          width: "380px",
          padding: "16px",
          border: "1px solid rgba(37, 99, 235, 0.52)",
          borderRadius: "22px",
          boxShadow: "0 16px 40px -8px rgba(37, 99, 235, 0.16)",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
          zIndex: SZ_LAYERS.FLOATING_CONTROLS + 4,
          pointerEvents: "auto",
          overflow: "hidden",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <IconSparkle size={15} color="var(--dsa-primary)" />
            <span
              style={{
                fontSize: "11px",
                fontWeight: 600,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
                color: "var(--dsa-primary)",
              }}
            >
              Antigravity Reasoning
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                fontFamily: "var(--dsa-font-mono)",
                fontSize: "11.5px",
                color: "var(--dsa-on-surface-secondary)",
              }}
            >
              <span
                style={{
                  width: "6px",
                  height: "6px",
                  borderRadius: "9999px",
                  background: statusDotColor,
                }}
              />
              MCP
            </span>
            <button
              type="button"
              aria-label="Cancel waiting"
              onClick={() => onChangeMode(item.id, "editing")}
              className="dsa-icon-btn"
              style={{ width: "26px", height: "26px", borderRadius: "50%" }}
            >
              <IconClose size={14} />
            </button>
          </div>
        </div>

        <p
          style={{
            margin: 0,
            fontSize: "13px",
            lineHeight: 1.48,
            color: "var(--dsa-on-surface)",
          }}
        >
          &ldquo;{item.prompt}&rdquo;
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <div
            style={{
              height: "4px",
              width: "100%",
              background: "var(--dsa-primary-container)",
              borderRadius: "9999px",
              overflow: "hidden",
            }}
          >
            <div
              className="dsa-shimmer-bar"
              style={{
                height: "100%",
                width: "50%",
                background: "var(--dsa-primary)",
                borderRadius: "9999px",
              }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
            <span style={{ fontSize: "12px", color: "var(--dsa-on-surface-secondary)" }}>
              {item.errorMessage
                ? item.errorMessage
                : hasAgent
                  ? "Sent over MCP — waiting for visualization..."
                  : mcpConnected
                    ? "Queued on MCP bridge — connect Antigravity to process."
                    : "MCP bridge offline — connect server to send."}
            </span>
            {!hasAgent && onOpenMcpModal && (
              <button
                type="button"
                onClick={onOpenMcpModal}
                style={{
                  border: "1px solid rgba(37, 99, 235, 0.28)",
                  background: "rgba(255, 255, 255, 0.26)",
                  color: "var(--dsa-primary)",
                  fontSize: "11px",
                  fontWeight: 600,
                  padding: "3px 10px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  borderRadius: "9999px",
                }}
              >
                Connect MCP
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Expanded Editing State (Stitch Screen 03)
  return (
    <div
      ref={(node) => {
        cardRef.current = node;
        (glassCardRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
      }}
      data-testid={`canvas-question-editor-${item.id}`}
      onPointerDown={handlePointerDown}
      className={`dsa-question-card dsa-question-card--editing dsa-lg-dropdown-panel${isDragging ? " is-dragging" : ""}`}
      style={{
        position: "absolute",
        left: `${screenX}px`,
        top: `${screenY}px`,
        width: "min(440px, calc(100vw - 48px))",
        padding: "16px",
        border: "1px solid rgba(37, 99, 235, 0.58)",
        borderRadius: "22px",
        boxShadow:
          "inset 1.5px 1.5px 0 0 rgba(255, 255, 255, 0.94), inset -1px -1px 0 0 rgba(255, 255, 255, 0.42), 0 20px 48px -12px rgba(37, 99, 235, 0.16), 0 4px 12px -2px rgba(23, 23, 28, 0.05)",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        zIndex: SZ_LAYERS.FLOATING_CONTROLS + 5,
        pointerEvents: "auto",
        boxSizing: "border-box",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "grab" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <IconSparkle size={16} color="var(--dsa-primary)" />
          <span
            style={{
              fontSize: "11.5px",
              fontWeight: 600,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              color: "var(--dsa-primary)",
            }}
          >
            QUESTION
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <button
            type="button"
            onClick={onOpenMcpModal}
            title={
              hasAgent
                ? "External MCP agent connected"
                : mcpConnected
                  ? "MCP bridge ready (click to connect Antigravity)"
                  : "MCP bridge offline"
            }
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              padding: "3px 10px",
              borderRadius: "9999px",
              border: "1px solid rgba(37, 99, 235, 0.22)",
              background: "rgba(37, 99, 235, 0.1)",
              color: "var(--dsa-on-primary-container)",
              fontSize: "11.5px",
              fontWeight: 500,
              cursor: onOpenMcpModal ? "pointer" : "default",
              fontFamily: "var(--dsa-font-sans)",
            }}
          >
            <span
              style={{
                width: "6px",
                height: "6px",
                borderRadius: "9999px",
                background: statusDotColor,
              }}
            />
            <span>MCP</span>
          </button>

          <button
            type="button"
            aria-label="Delete question"
            title="Delete"
            onClick={() => onDelete(item.id)}
            className="dsa-icon-btn"
            style={{ width: "26px", height: "26px", borderRadius: "50%" }}
          >
            <IconTrash size={14} />
          </button>

          <button
            type="button"
            aria-label="Close Question editor"
            title="Collapse"
            onClick={() => onChangeMode(item.id, "idle")}
            className="dsa-icon-btn"
            style={{ width: "26px", height: "26px", borderRadius: "50%" }}
          >
            <IconClose size={15} />
          </button>
        </div>
      </div>

      <textarea
        ref={textareaRef}
        rows={3}
        data-testid={`canvas-question-input-${item.id}`}
        value={item.prompt}
        onChange={(e) => onChangePrompt(item.id, e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSubmit();
          } else if (e.key === "Escape") {
            onChangeMode(item.id, "idle");
          }
        }}
        placeholder="Ask a question or describe what you want to visualize..."
        style={{
          width: "100%",
          resize: "none",
          background: "rgba(255, 255, 255, 0.2)",
          border: "1px solid rgba(255, 255, 255, 0.72)",
          borderRadius: "14px",
          boxShadow:
            "inset 0 1px 0 rgba(255, 255, 255, 0.88), inset 0 1px 3px rgba(15, 23, 42, 0.05)",
          padding: "12px",
          fontSize: "14px",
          lineHeight: 1.5,
          color: "var(--dsa-on-surface)",
          fontFamily: "var(--dsa-font-sans)",
          outline: "none",
          boxSizing: "border-box",
        }}
      />

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: "8px",
          borderTop: "1px solid rgba(15, 23, 42, 0.07)",
          gap: "8px",
        }}
      >
        <span style={{ fontSize: "12px", color: "var(--dsa-on-surface-secondary)" }}>
          Press Enter to generate on canvas
        </span>
        <button
          type="button"
          data-testid={`canvas-question-submit-${item.id}`}
          disabled={!item.prompt.trim()}
          onClick={handleSubmit}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "5px",
            padding: "6px 14px",
            borderRadius: "9999px",
            border: item.prompt.trim()
              ? "1px solid rgba(37, 99, 235, 0.6)"
              : "1px solid rgba(15, 23, 42, 0.09)",
            background: item.prompt.trim()
              ? "var(--dsa-primary)"
              : "rgba(255, 255, 255, 0.28)",
            boxShadow: item.prompt.trim()
              ? "0 4px 12px -4px rgba(37, 99, 235, 0.45)"
              : "inset 0 1px 0 rgba(255, 255, 255, 0.85)",
            color: item.prompt.trim()
              ? "var(--dsa-on-primary)"
              : "var(--dsa-on-surface-secondary)",
            fontSize: "13px",
            fontWeight: 500,
            fontFamily: "var(--dsa-font-sans)",
            cursor: item.prompt.trim() ? "pointer" : "not-allowed",
          }}
        >
          <span>Visualize</span>
          <IconNorthEast size={14} />
        </button>
      </div>
    </div>
  );
};
