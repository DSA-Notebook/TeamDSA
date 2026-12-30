/**
 * Unified Adaptive Context Menu
 * Replaces Excalidraw's raw context menu with one cohesive menu tailored to:
 * - DSA structures / nodes / pointers (never offers Ungroup!)
 * - Raw Excalidraw shapes
 * - Empty canvas
 */

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

import type { DsaHighlightStyle } from "../../../server/dsa/dsaStateModel";

export type StudioContextMenuKind = "canvas" | "shape" | "dsa";

export interface StudioContextMenuItem {
  id: string;
  label: string;
  shortcut?: string;
  danger?: boolean;
  dotColor?: string;
  separatorBefore?: boolean;
  sectionLabel?: string;
  onSelect: () => void;
}

export interface UnifiedContextMenuProps {
  open: boolean;
  clientX: number;
  clientY: number;
  items: StudioContextMenuItem[];
  onClose: () => void;
  ownerDocument?: Document | null;
  ownerWindow?: Window | null;
}

export const DSA_HIGHLIGHT_MENU_OPTIONS: Array<{
  style: DsaHighlightStyle;
  label: string;
  color: string;
}> = [
  { style: "found", label: "Mark found", color: "#10b981" },
  { style: "current", label: "Mark current", color: "#2563eb" },
  { style: "compare", label: "Mark compare", color: "#6366f1" },
  { style: "eliminated", label: "Mark eliminated", color: "#94a3b8" },
];

export const UnifiedContextMenu: React.FC<UnifiedContextMenuProps> = ({
  open,
  clientX,
  clientY,
  items,
  onClose,
  ownerDocument,
  ownerWindow,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: clientX, top: clientY });
  const [focusedIndex, setFocusedIndex] = useState(0);

  useEffect(() => {
    setFocusedIndex(0);
  }, [clientX, clientY, open]);

  // Viewport clamping so the menu never clips past the right or bottom edge
  useLayoutEffect(() => {
    if (!open || !menuRef.current) {
      return;
    }
    const win =
      ownerWindow ?? menuRef.current.ownerDocument?.defaultView ?? undefined;
    if (!win) {
      return;
    }
    const rect = menuRef.current.getBoundingClientRect();
    const pad = 8;
    const maxLeft = Math.max(pad, win.innerWidth - rect.width - pad);
    const maxTop = Math.max(pad, win.innerHeight - rect.height - pad);
    const clampedLeft = Math.min(Math.max(pad, clientX), maxLeft);
    const clampedTop = Math.min(Math.max(pad, clientY), maxTop);
    setPos({ left: clampedLeft, top: clampedTop });
  }, [open, clientX, clientY, items.length, ownerWindow]);

  useEffect(() => {
    if (open) {
      menuRef.current
        ?.querySelector(".is-focused")
        ?.scrollIntoView?.({ block: "nearest" });
    }
  }, [open, focusedIndex]);

  useEffect(() => {
    const doc = ownerDocument ?? menuRef.current?.ownerDocument;
    if (!open || !doc) {
      return;
    }
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusedIndex((i) => (items.length ? (i + 1) % items.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusedIndex((i) =>
          items.length ? (i - 1 + items.length) % items.length : 0,
        );
      } else if (e.key === "Enter" && items[focusedIndex]) {
        e.preventDefault();
        const action = items[focusedIndex].onSelect;
        onClose();
        action();
      }
    };
    doc.addEventListener("pointerdown", onPointerDown, true);
    doc.addEventListener("keydown", onKeyDown, true);
    return () => {
      doc.removeEventListener("pointerdown", onPointerDown, true);
      doc.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, ownerDocument, onClose, items, focusedIndex]);

  if (!open || items.length === 0) {
    return null;
  }

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Context actions"
      data-testid="studio-context-menu"
      className="studio-context-menu"
      style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {items.map((item, idx) => (
        <React.Fragment key={item.id}>
          {item.separatorBefore && <hr className="studio-context-sep" />}
          {item.sectionLabel && (
            <div className="studio-context-label">{item.sectionLabel}</div>
          )}
          <button
            type="button"
            role="menuitem"
            data-testid={`studio-ctx-${item.id}`}
            className={`studio-context-item${item.danger ? " is-danger" : ""}${
              idx === focusedIndex ? " is-focused" : ""
            }`}
            onMouseEnter={() => setFocusedIndex(idx)}
            onClick={() => {
              onClose();
              item.onSelect();
            }}
          >
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              {item.dotColor && (
                <span
                  className="studio-highlight-dot"
                  style={{ backgroundColor: item.dotColor }}
                />
              )}
              <span>{item.label}</span>
            </span>
            {item.shortcut && <kbd>{item.shortcut}</kbd>}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
};
