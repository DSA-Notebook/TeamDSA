/**
 * DSA Notebook — Direct Click Inline Title Rename Overlay
 *
 * Clicking directly on any rendered structure title (e.g. `nums [5]`,
 * `list (Singly, 4)`, `stack (Stack, 3)`) opens a zero-friction inline
 * input directly over the title text. Dragging still moves the structure.
 */

import React, { useEffect, useRef, useState } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { DsaNotebookState } from "../../../server/dsa/dsaStateModel";
import type { DsaActionResult } from "./useDsaMcpBridge";

export interface DsaInlineTitleRenameOverlayProps {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  dsaState: DsaNotebookState | null;
  onExecuteAction: (
    toolName: string,
    args: Record<string, unknown>,
  ) => DsaActionResult;
  ownerDocument?: Document | null;
  ownerWindow?: Window | null;
}

interface ActiveTitleEdit {
  structureId: string;
  structureKind: string;
  elementId: string;
  sceneX: number;
  sceneY: number;
  sceneWidth: number;
  sceneHeight: number;
  initialLabel: string;
  draft: string;
}

export const DsaInlineTitleRenameOverlay: React.FC<
  DsaInlineTitleRenameOverlayProps
> = ({
  excalidrawAPI,
  dsaState,
  onExecuteAction,
  ownerDocument,
  ownerWindow,
}) => {
  const overlayRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const dsaStateRef = useRef(dsaState);
  dsaStateRef.current = dsaState;
  const committedRef = useRef(false);

  const [edit, setEdit] = useState<ActiveTitleEdit | null>(null);
  const [viewportTick, setViewportTick] = useState(0);

  // Sync position with Excalidraw pan/zoom while editing
  useEffect(() => {
    if (!excalidrawAPI || !edit) return;
    const unsub = excalidrawAPI.onScrollChange?.(() => {
      setViewportTick((t) => t + 1);
    });
    return () => {
      if (typeof unsub === "function") unsub();
    };
  }, [excalidrawAPI, edit]);

  // Focus & select all text when the inline input mounts
  useEffect(() => {
    if (!edit) return;
    committedRef.current = false;
    const win =
      ownerWindow ?? overlayRef.current?.ownerDocument?.defaultView ?? null;
    const focusInput = () => {
      const inp = inputRef.current;
      if (inp) {
        inp.focus();
        inp.select();
      }
    };
    if (win) {
      const id = win.requestAnimationFrame(focusInput);
      return () => win.cancelAnimationFrame(id);
    }
    focusInput();
  }, [edit?.structureId, edit?.elementId, ownerWindow]);

  // Detect direct single clicks on any structure title element
  useEffect(() => {
    const doc = ownerDocument ?? overlayRef.current?.ownerDocument;
    if (!excalidrawAPI || !doc) return;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) {
        pointerDownRef.current = null;
        return;
      }
      const target = e.target as HTMLElement | null;
      if (!target || !target.closest(".excalidraw__canvas")) {
        pointerDownRef.current = null;
        return;
      }
      const appState = excalidrawAPI.getAppState?.();
      if (appState?.activeTool?.type !== "selection") {
        pointerDownRef.current = null;
        return;
      }
      pointerDownRef.current = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const down = pointerDownRef.current;
      pointerDownRef.current = null;
      if (!down || e.button !== 0) return;

      // Ignore drags so dragging a structure title still moves the structure
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) >= 5) return;

      const target = e.target as HTMLElement | null;
      if (!target || !target.closest(".excalidraw__canvas")) return;

      const appState = excalidrawAPI.getAppState?.() as
        | {
            activeTool?: { type?: string };
            offsetLeft?: number;
            offsetTop?: number;
            scrollX?: number;
            scrollY?: number;
            zoom?: { value?: number };
          }
        | undefined;
      if (appState?.activeTool?.type !== "selection") return;

      const canvasEl = target.closest(".excalidraw__canvas") as HTMLElement;
      const rect = canvasEl.getBoundingClientRect();
      const offsetLeft = appState?.offsetLeft ?? rect.left;
      const offsetTop = appState?.offsetTop ?? rect.top;
      const zoom = appState?.zoom?.value || 1;
      const scrollX = appState?.scrollX ?? 0;
      const scrollY = appState?.scrollY ?? 0;

      const sx = (e.clientX - offsetLeft) / zoom - scrollX;
      const sy = (e.clientY - offsetTop) / zoom - scrollY;

      const state = dsaStateRef.current;
      if (!state) return;

      const elements = excalidrawAPI.getSceneElements?.() ?? [];
      let hitEl: (typeof elements)[number] | null = null;
      for (let i = elements.length - 1; i >= 0; i--) {
        const el = elements[i];
        if (el.isDeleted) continue;
        if (
          el.customData?.isDsaMcp &&
          el.customData?.dsaSubRole === "title" &&
          el.customData?.dsaStructureId
        ) {
          const pad = 6;
          if (
            sx >= el.x - pad &&
            sx <= el.x + Math.max(el.width, 40) + pad &&
            sy >= el.y - pad &&
            sy <= el.y + Math.max(el.height, 18) + pad
          ) {
            hitEl = el;
            break;
          }
        }
      }

      if (!hitEl) return;
      const structureId = String(hitEl.customData!.dsaStructureId);
      const struct = state.structures[structureId];
      if (!struct) return;

      const initialLabel = struct.label || struct.id;
      setEdit({
        structureId,
        structureKind: struct.kind,
        elementId: hitEl.id,
        sceneX: hitEl.x,
        sceneY: hitEl.y,
        sceneWidth: hitEl.width,
        sceneHeight: hitEl.height,
        initialLabel,
        draft: initialLabel,
      });
    };

    doc.addEventListener("pointerdown", onPointerDown, true);
    doc.addEventListener("pointerup", onPointerUp, true);
    return () => {
      doc.removeEventListener("pointerdown", onPointerDown, true);
      doc.removeEventListener("pointerup", onPointerUp, true);
    };
  }, [excalidrawAPI, ownerDocument]);

  const commit = () => {
    if (!edit || committedRef.current) return;
    committedRef.current = true;
    const nextLabel = edit.draft.trim();
    const current = edit;
    setEdit(null);
    if (nextLabel && nextLabel !== current.initialLabel) {
      if (current.structureKind === "array") {
        onExecuteAction("rename_array", {
          arrayId: current.structureId,
          label: nextLabel,
        });
      } else {
        onExecuteAction("rename_structure", {
          structureId: current.structureId,
          label: nextLabel,
        });
      }
    }
    if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
      const appState = excalidrawAPI.getAppState?.();
      if (appState?.selectedElementIds?.[current.elementId]) {
        excalidrawAPI.updateScene({
          appState: {
            selectedElementIds: {},
            selectedGroupIds: {},
          } as any,
        });
      }
    }
  };

  const cancel = () => {
    if (committedRef.current) return;
    committedRef.current = true;
    setEdit(null);
  };

  void viewportTick;

  const appState = excalidrawAPI?.getAppState?.() as
    | {
        scrollX?: number;
        scrollY?: number;
        zoom?: { value?: number };
      }
    | undefined;
  const zoom = appState?.zoom?.value || 1;
  const scrollX = appState?.scrollX ?? 0;
  const scrollY = appState?.scrollY ?? 0;

  return (
    <div
      ref={overlayRef}
      data-testid="dsa-inline-title-rename-overlay"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 30,
        overflow: "hidden",
      }}
    >
      {edit && (
        <input
          ref={inputRef}
          type="text"
          data-testid="dsa-inline-title-rename-input"
          aria-label={`Rename ${edit.initialLabel}`}
          value={edit.draft}
          onChange={(e) =>
            setEdit((prev) => (prev ? { ...prev, draft: e.target.value } : null))
          }
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              cancel();
            }
          }}
          onBlur={commit}
          style={{
            position: "absolute",
            left: `${(edit.sceneX + scrollX) * zoom - 6}px`,
            top: `${(edit.sceneY + scrollY) * zoom - 4}px`,
            minWidth: `${Math.max(120, Math.round(edit.sceneWidth * zoom) + 20)}px`,
            height: `${Math.max(28, Math.round(edit.sceneHeight * zoom) + 8)}px`,
            padding: "0 8px",
            borderRadius: "6px",
            border: "1.5px solid #2563eb",
            background: "#ffffff",
            color: "#0f172a",
            fontSize: `${Math.max(13, Math.min(20, Math.round(16 * zoom)))}px`,
            fontWeight: 600,
            fontFamily:
              'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
            boxShadow:
              "0 0 0 3px rgba(37, 99, 235, 0.16), 0 6px 18px rgba(15, 23, 42, 0.12)",
            outline: "none",
            pointerEvents: "auto",
          }}
        />
      )}
    </div>
  );
};
