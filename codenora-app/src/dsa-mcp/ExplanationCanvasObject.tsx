/**
 * DSA Notebook — Independent Canvas-Native Explanation Object
 *
 * Replaces permanent inspector sidebars and bottom lesson banners.
 * Lives directly on the infinite canvas synced to pan/zoom, supporting:
 *   - Moving (drag header)
 *   - Resizing (bottom-right resize handle)
 *   - Collapsing / Expanding
 *   - Inline Editing (title & body)
 *   - Deleting
 */

import React, { useRef, useState } from "react";

import { resolveDomOwnership } from "../platform/utils/domOwnership";
import { SZ_LAYERS } from "../platform/constants/layers";
import {
  IconTrash,
  IconUnfoldLess,
  IconUnfoldMore,
} from "./DsaIcons";
import type { ViewportTransform } from "./QuestionCanvasObject";
import { useLiquidGlass } from "./useLiquidGlass";

export interface ExplanationObjectData {
  id: string;
  title: string;
  body: string;
  details?: string[];
  sceneX: number;
  sceneY: number;
  width: number;
  collapsed: boolean;
  isActive?: boolean;
  source?: "mcp" | "user";
  anchorScenePoint?: { x: number; y: number } | null;
}

export interface ExplanationCanvasObjectProps {
  item: ExplanationObjectData;
  viewport: ViewportTransform;
  onMove: (id: string, sceneX: number, sceneY: number) => void;
  onResize: (id: string, width: number) => void;
  onToggleCollapse: (id: string) => void;
  onUpdate: (id: string, patch: { title?: string; body?: string }) => void;
  onDelete: (id: string) => void;
  ownerWindow?: Window;
}

export const ExplanationCanvasObject: React.FC<
  ExplanationCanvasObjectProps
> = ({
  item,
  viewport,
  onMove,
  onResize,
  onToggleCollapse,
  onUpdate,
  onDelete,
  ownerWindow,
}) => {
  const cardRef = useRef<HTMLElement | null>(null);
  const glassCardRef = useLiquidGlass<HTMLElement>(
    "canvasCard",
    undefined,
    item.collapsed ? "collapsed" : "expanded",
  );
  const [isEditing, setIsEditing] = useState(false);

  const screenX = (item.sceneX + viewport.scrollX) * viewport.zoom;
  const screenY = (item.sceneY + viewport.scrollY) * viewport.zoom;

  const startDrag = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (
      target.closest("button") ||
      target.closest("input") ||
      target.closest("textarea")
    ) {
      return;
    }
    e.stopPropagation();
    const { win } = resolveDomOwnership(cardRef.current, undefined, ownerWindow);
    if (!win) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const baseX = item.sceneX;
    const baseY = item.sceneY;

    const handleMove = (me: PointerEvent) => {
      const z = viewport.zoom || 1;
      onMove(
        item.id,
        Math.round(baseX + (me.clientX - startX) / z),
        Math.round(baseY + (me.clientY - startY) / z),
      );
    };
    const handleUp = () => {
      win.removeEventListener("pointermove", handleMove);
      win.removeEventListener("pointerup", handleUp);
    };
    win.addEventListener("pointermove", handleMove);
    win.addEventListener("pointerup", handleUp);
  };

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const { win } = resolveDomOwnership(cardRef.current, undefined, ownerWindow);
    if (!win) return;

    const startX = e.clientX;
    const baseW = item.width;
    const handleMove = (me: PointerEvent) => {
      const nextW = Math.max(220, Math.min(540, Math.round(baseW + (me.clientX - startX))));
      onResize(item.id, nextW);
    };
    const handleUp = () => {
      win.removeEventListener("pointermove", handleMove);
      win.removeEventListener("pointerup", handleUp);
    };
    win.addEventListener("pointermove", handleMove);
    win.addEventListener("pointerup", handleUp);
  };

  // Optional dashed violet connector line to related visualization node (Stitch Screen 06)
  const connectorSvg = item.anchorScenePoint ? (() => {
    const ax = (item.anchorScenePoint.x + viewport.scrollX) * viewport.zoom;
    const ay = (item.anchorScenePoint.y + viewport.scrollY) * viewport.zoom;
    const bx = screenX;
    const by = screenY + 24;
    const midX = (ax + bx) / 2;
    return (
      <svg
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          zIndex: SZ_LAYERS.FLOATING_CONTROLS - 1,
          overflow: "visible",
        }}
      >
        <path
          d={`M ${ax} ${ay} C ${midX} ${ay}, ${midX} ${by}, ${bx} ${by}`}
          fill="none"
          stroke="var(--dsa-primary-soft)"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />
      </svg>
    );
  })() : null;

  // Collapsed Pill Card (Stitch Screen 07)
  if (item.collapsed) {
    return (
      <>
        {connectorSvg}
        <article
          ref={(node) => {
            cardRef.current = node;
            (glassCardRef as React.MutableRefObject<HTMLElement | null>).current = node;
          }}
          data-testid={`explanation-object-${item.id}`}
          data-collapsed="true"
          className="dsa-explanation-card"
          onPointerDown={startDrag}
          style={{
            position: "absolute",
            left: `${screenX}px`,
            top: `${screenY}px`,
            width: `${item.width}px`,
            padding: "8px 12px",
            background: "rgba(255, 255, 255, 0.28)",
            border: "1px solid rgba(255, 255, 255, 0.76)",
            borderRadius: "14px",
            boxShadow: "0 4px 14px -4px rgba(23, 23, 28, 0.06)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            zIndex: SZ_LAYERS.FLOATING_CONTROLS,
            pointerEvents: "auto",
            cursor: "grab",
            boxSizing: "border-box",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
            <span
              style={{
                width: "6px",
                height: "6px",
                borderRadius: "9999px",
                background: item.isActive
                  ? "var(--dsa-primary)"
                  : "var(--dsa-on-surface-secondary)",
                flexShrink: 0,
              }}
            />
            <span
              style={{
                fontSize: "11px",
                fontWeight: 500,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
                color: "var(--dsa-on-surface-secondary)",
                flexShrink: 0,
              }}
            >
              EXPLANATION
            </span>
            <span
              style={{
                fontSize: "12px",
                color: "var(--dsa-on-surface)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {item.title}
            </span>
          </div>

          <button
            type="button"
            data-testid={`explanation-toggle-${item.id}`}
            aria-label="Expand explanation"
            onClick={() => onToggleCollapse(item.id)}
            className="dsa-icon-btn"
            style={{ width: "26px", height: "26px", borderRadius: "50%" }}
          >
            <IconUnfoldMore size={15} />
          </button>
        </article>
      </>
    );
  }

  // Expanded Canvas Explanation Card (Stitch Screen 05 / 06)
  return (
    <>
      {connectorSvg}
      <article
        ref={(node) => {
          cardRef.current = node;
          (glassCardRef as React.MutableRefObject<HTMLElement | null>).current = node;
        }}
        data-testid={`explanation-object-${item.id}`}
        data-collapsed="false"
        className="dsa-explanation-card"
        style={{
          position: "absolute",
          left: `${screenX}px`,
          top: `${screenY}px`,
          width: `${item.width}px`,
          padding: "16px",
          background: "rgba(255, 255, 255, 0.34)",
          border: item.isActive
            ? "1px solid var(--dsa-primary-soft)"
            : "1px solid rgba(255, 255, 255, 0.76)",
          borderRadius: "14px",
          boxShadow: item.isActive
            ? "0 10px 28px -6px rgba(37, 99, 235, 0.12)"
            : "var(--dsa-shadow-canvas-object)",
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          zIndex: SZ_LAYERS.FLOATING_CONTROLS + 1,
          pointerEvents: "auto",
          boxSizing: "border-box",
        }}
      >
        <header
          onPointerDown={startDrag}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            cursor: "grab",
            userSelect: "none",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span
              style={{
                width: "6px",
                height: "6px",
                borderRadius: "9999px",
                background: "var(--dsa-primary)",
              }}
            />
            <span
              style={{
                fontSize: "11px",
                fontWeight: 600,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
                color: "var(--dsa-primary)",
              }}
            >
              EXPLANATION
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
            <button
              type="button"
              data-testid={`explanation-edit-${item.id}`}
              aria-label={isEditing ? "Finish editing explanation" : "Edit explanation"}
              onClick={() => setIsEditing((v) => !v)}
              style={{
                border: "none",
                background: isEditing ? "var(--dsa-primary-container)" : "transparent",
                color: isEditing ? "var(--dsa-primary)" : "var(--dsa-on-surface-secondary)",
                fontSize: "11px",
                fontWeight: 500,
                padding: "2px 8px",
                borderRadius: "9999px",
                cursor: "pointer",
              }}
            >
              {isEditing ? "Done" : "Edit"}
            </button>
            <button
              type="button"
              data-testid={`explanation-toggle-${item.id}`}
              aria-label="Collapse explanation"
              onClick={() => onToggleCollapse(item.id)}
              className="dsa-icon-btn"
              style={{ width: "26px", height: "26px", borderRadius: "50%" }}
            >
              <IconUnfoldLess size={15} />
            </button>
            <button
              type="button"
              data-testid={`explanation-delete-${item.id}`}
              aria-label="Delete explanation"
              onClick={() => onDelete(item.id)}
              className="dsa-icon-btn"
              style={{ width: "26px", height: "26px", borderRadius: "50%" }}
            >
              <IconTrash size={14} />
            </button>
          </div>
        </header>

        {isEditing ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <input
              type="text"
              data-testid={`explanation-title-input-${item.id}`}
              value={item.title}
              onChange={(e) => onUpdate(item.id, { title: e.target.value })}
              placeholder="Title"
              style={{
                width: "100%",
                padding: "5px 8px",
                fontSize: "13px",
                fontWeight: 600,
                color: "var(--dsa-on-surface)",
                background: "rgba(255, 255, 255, 0.2)",
                border: "1px solid rgba(255, 255, 255, 0.72)",
                borderRadius: "10px",
                fontFamily: "var(--dsa-font-sans)",
                outline: "none",
                boxSizing: "border-box",
              }}
            />
            <textarea
              rows={3}
              data-testid={`explanation-body-input-${item.id}`}
              value={item.body}
              onChange={(e) => onUpdate(item.id, { body: e.target.value })}
              placeholder="Write explanation..."
              style={{
                width: "100%",
                resize: "vertical",
                padding: "6px 8px",
                fontSize: "12.5px",
                lineHeight: 1.48,
                color: "var(--dsa-on-surface-secondary)",
                background: "rgba(255, 255, 255, 0.2)",
                border: "1px solid rgba(255, 255, 255, 0.72)",
                borderRadius: "10px",
                fontFamily: "var(--dsa-font-sans)",
                outline: "none",
                boxSizing: "border-box",
              }}
            />
          </div>
        ) : (
          <div
            onDoubleClick={() => setIsEditing(true)}
            style={{ display: "flex", flexDirection: "column", gap: "4px" }}
          >
            <h3
              style={{
                margin: 0,
                fontSize: "13px",
                fontWeight: 600,
                lineHeight: 1.38,
                color: "var(--dsa-on-surface)",
              }}
            >
              {item.title}
            </h3>
            <p
              style={{
                margin: 0,
                fontSize: "12px",
                lineHeight: 1.48,
                color: "var(--dsa-on-surface-secondary)",
              }}
            >
              {item.body}
            </p>
          </div>
        )}

        {item.details && item.details.length > 0 && (
          <div
            style={{
              paddingTop: "6px",
              borderTop: "1px solid var(--dsa-outline)",
              display: "flex",
              flexDirection: "column",
              gap: "2px",
            }}
          >
            {item.details.map((line, i) => (
              <span
                key={i}
                style={{
                  fontFamily: "var(--dsa-font-mono)",
                  fontSize: "11.5px",
                  color:
                    i === item.details!.length - 1
                      ? "var(--dsa-info)"
                      : "var(--dsa-on-surface-secondary)",
                }}
              >
                {line}
              </span>
            ))}
          </div>
        )}

        {/* Corner Resize Handle */}
        <div
          role="separator"
          aria-label="Resize explanation width"
          onPointerDown={startResize}
          style={{
            position: "absolute",
            right: "2px",
            bottom: "2px",
            width: "12px",
            height: "12px",
            cursor: "ew-resize",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "flex-end",
          }}
        >
          <span
            style={{
              width: "6px",
              height: "6px",
              borderRight: "1.5px solid var(--dsa-outline-strong)",
              borderBottom: "1.5px solid var(--dsa-outline-strong)",
            }}
          />
        </div>
      </article>
    </>
  );
};
