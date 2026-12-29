/**
 * DSA Notebook — Double-Click Inline Value Editor Overlay
 *
 * Double-clicking any array cell, linked-list node, DP cell, tree node,
 * canvas node, or variable opens an Excel/Figma-style inline input directly
 * over the rendered element instead of Excalidraw's raw text editor.
 */

import React, { useEffect, useRef, useState } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { DsaNotebookState } from "../../../server/dsa/dsaStateModel";
import { parsePrimitiveInput, isLikelyFormulaExpression, stripLeadingEquals } from "./DsaComponentPalette";
import type { DsaActionResult } from "./useDsaMcpBridge";

export interface DsaInlineValueEditOverlayProps {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  dsaState: DsaNotebookState | null;
  onExecuteAction: (
    toolName: string,
    args: Record<string, unknown>,
  ) => DsaActionResult;
  ownerDocument?: Document | null;
  ownerWindow?: Window | null;
}

interface ActiveValueEdit {
  toolName: string;
  buildArgs: (raw: string) => Record<string, unknown>;
  sceneX: number;
  sceneY: number;
  sceneWidth: number;
  sceneHeight: number;
  draft: string;
}

export const DsaInlineValueEditOverlay: React.FC<DsaInlineValueEditOverlayProps> = ({
  excalidrawAPI,
  dsaState,
  onExecuteAction,
  ownerDocument,
  ownerWindow,
}) => {
  const overlayRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dsaStateRef = useRef(dsaState);
  dsaStateRef.current = dsaState;
  const committedRef = useRef(false);

  const [edit, setEdit] = useState<ActiveValueEdit | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!excalidrawAPI || !edit) return;
    const unsub = excalidrawAPI.onScrollChange?.(() => setTick((n) => n + 1));
    return () => {
      if (typeof unsub === "function") unsub();
    };
  }, [excalidrawAPI, edit]);

  useEffect(() => {
    if (!edit) return;
    committedRef.current = false;
    const win = ownerWindow ?? overlayRef.current?.ownerDocument?.defaultView;
    const focus = () => {
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    if (win) {
      const id = win.requestAnimationFrame(focus);
      return () => win.cancelAnimationFrame(id);
    }
    focus();
  }, [edit, ownerWindow]);

  useEffect(() => {
    const doc = ownerDocument ?? overlayRef.current?.ownerDocument;
    if (!excalidrawAPI || !doc) return;

    const onDoubleClick = (e: MouseEvent) => {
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

      const state = dsaStateRef.current;
      if (!state) return;

      const canvasEl = target.closest(".excalidraw__canvas") as HTMLElement;
      const rect = canvasEl.getBoundingClientRect();
      const offsetLeft = appState?.offsetLeft ?? rect.left;
      const offsetTop = appState?.offsetTop ?? rect.top;
      const zoom = appState?.zoom?.value || 1;
      const scrollX = appState?.scrollX ?? 0;
      const scrollY = appState?.scrollY ?? 0;

      const sx = (e.clientX - offsetLeft) / zoom - scrollX;
      const sy = (e.clientY - offsetTop) / zoom - scrollY;

      const elements = excalidrawAPI.getSceneElements?.() ?? [];
      for (let i = elements.length - 1; i >= 0; i--) {
        const el = elements[i];
        if (el.isDeleted || !el.customData?.isDsaMcp) continue;
        if (el.customData.dsaSubRole === "title") continue;
        if (el.type === "arrow" || el.type === "line") continue;
        if (
          sx < el.x ||
          sx > el.x + el.width ||
          sy < el.y ||
          sy > el.y + el.height
        ) {
          continue;
        }

        const cd = el.customData;
        // DSA cell text elements are positioned inside sibling rectangles rather
        // than bound via containerId, so resolve the enclosing shape box for exact alignment.
        let box =
          el.type === "text" && el.containerId
            ? elements.find((c) => c.id === el.containerId && !c.isDeleted) ?? el
            : el;
        if (el.type === "text" && box === el) {
          const siblingShape = elements.find((c) => {
            if (c.isDeleted || c === el || !c.customData?.isDsaMcp) return false;
            if (c.type !== "rectangle" && c.type !== "ellipse" && c.type !== "diamond") {
              return false;
            }
            const scd = c.customData;
            if (
              cd.dsaStructureId &&
              typeof cd.dsaIndex === "number" &&
              scd.dsaStructureId === cd.dsaStructureId &&
              scd.dsaIndex === cd.dsaIndex &&
              scd.dsaSubRole !== "index"
            ) {
              return true;
            }
            if (
              cd.dsaStructureId &&
              typeof cd.dsaRow === "number" &&
              typeof cd.dsaCol === "number" &&
              scd.dsaStructureId === cd.dsaStructureId &&
              scd.dsaRow === cd.dsaRow &&
              scd.dsaCol === cd.dsaCol
            ) {
              return true;
            }
            if (
              cd.dsaStructureId &&
              cd.dsaElementId &&
              scd.dsaStructureId === cd.dsaStructureId &&
              scd.dsaElementId === cd.dsaElementId
            ) {
              return true;
            }
            if (cd.dsaNodeId && scd.dsaNodeId === cd.dsaNodeId) {
              return true;
            }
            if (cd.dsaVariableName && scd.dsaVariableName === cd.dsaVariableName) {
              return true;
            }
            return false;
          });
          if (siblingShape) {
            box = siblingShape;
          }
        }

        // 1. Array cell
        if (
          cd.dsaStructureId &&
          typeof cd.dsaIndex === "number" &&
          state.structures[cd.dsaStructureId]?.kind === "array"
        ) {
          const arr = state.structures[cd.dsaStructureId];
          if (arr.kind !== "array") break;
          const cell = arr.elements[cd.dsaIndex];
          if (!cell) break;
          e.preventDefault();
          e.stopPropagation();
          setEdit({
            toolName: "update_array_element",
            buildArgs: (raw) => ({
              arrayId: arr.id,
              index: cd.dsaIndex,
              value: parsePrimitiveInput(raw),
            }),
            sceneX: box.x,
            sceneY: box.y,
            sceneWidth: Math.max(box.width, 48),
            sceneHeight: Math.max(box.height, 36),
            draft: String(cell.value ?? ""),
          });
          return;
        }

        // 2. DP table cell
        if (
          cd.dsaStructureId &&
          typeof cd.dsaRow === "number" &&
          typeof cd.dsaCol === "number" &&
          state.structures[cd.dsaStructureId]?.kind === "dp_table"
        ) {
          const dp = state.structures[cd.dsaStructureId];
          if (dp.kind !== "dp_table") break;
          const cell = dp.cells[cd.dsaRow]?.[cd.dsaCol];
          e.preventDefault();
          e.stopPropagation();
          setEdit({
            toolName: "dp_set_cell",
            buildArgs: (raw) => ({
              tableId: dp.id,
              row: cd.dsaRow,
              col: cd.dsaCol,
              value: parsePrimitiveInput(raw),
            }),
            sceneX: box.x,
            sceneY: box.y,
            sceneWidth: Math.max(box.width, 44),
            sceneHeight: Math.max(box.height, 34),
            draft: cell ? String(cell.value ?? "") : "",
          });
          return;
        }

        // 3. Linked list node
        if (
          cd.dsaStructureId &&
          cd.dsaElementId &&
          state.structures[cd.dsaStructureId]?.kind === "linked_list"
        ) {
          const ll = state.structures[cd.dsaStructureId];
          if (ll.kind !== "linked_list") break;
          const node = ll.nodes.find((n) => n.nodeId === cd.dsaElementId);
          if (!node) break;
          e.preventDefault();
          e.stopPropagation();
          setEdit({
            toolName: "linked_list_update_node",
            buildArgs: (raw) => ({
              listId: ll.id,
              nodeId: node.nodeId,
              value: parsePrimitiveInput(raw),
            }),
            sceneX: box.x,
            sceneY: box.y,
            sceneWidth: Math.max(box.width, 52),
            sceneHeight: Math.max(box.height, 36),
            draft: String(node.value ?? ""),
          });
          return;
        }

        // 4. Standalone canvas node
        if (cd.dsaNodeId && state.nodes?.[cd.dsaNodeId]) {
          const node = state.nodes[cd.dsaNodeId];
          e.preventDefault();
          e.stopPropagation();
          setEdit({
            toolName: "update_node",
            buildArgs: (raw) => ({
              nodeId: node.nodeId,
              value: parsePrimitiveInput(raw),
            }),
            sceneX: box.x,
            sceneY: box.y,
            sceneWidth: Math.max(box.width, 52),
            sceneHeight: Math.max(box.height, 36),
            draft: node.value === null ? "" : String(node.value),
          });
          return;
        }

        // 5. Variable card
        if (cd.dsaVariableName && state.variables[cd.dsaVariableName]) {
          const variable = state.variables[cd.dsaVariableName];
          e.preventDefault();
          e.stopPropagation();
          setEdit({
            toolName: "set_variable",
            buildArgs: (raw) => {
              const trimmed = raw.trim();
              if (isLikelyFormulaExpression(trimmed)) {
                return {
                  name: variable.name,
                  expression: stripLeadingEquals(trimmed),
                };
              }
              return {
                name: variable.name,
                value: parsePrimitiveInput(trimmed),
                ...(variable.expression ? { expression: null } : {}),
              };
            },
            sceneX: box.x,
            sceneY: box.y,
            sceneWidth: Math.max(box.width, 84),
            sceneHeight: Math.max(box.height, 36),
            draft: variable.expression ?? String(variable.value ?? ""),
          });
          return;
        }
      }
    };

    doc.addEventListener("dblclick", onDoubleClick, true);
    return () => doc.removeEventListener("dblclick", onDoubleClick, true);
  }, [excalidrawAPI, ownerDocument]);

  if (!edit || !excalidrawAPI) return null;

  const appState = excalidrawAPI.getAppState?.();
  const z = appState?.zoom?.value || 1;
  const scrollX = appState?.scrollX ?? 0;
  const scrollY = appState?.scrollY ?? 0;
  const left = (edit.sceneX + scrollX) * z;
  const top = (edit.sceneY + scrollY) * z;
  const width = Math.max(edit.sceneWidth * z, 52);
  const height = Math.max(edit.sceneHeight * z, 32);

  const commit = () => {
    if (committedRef.current) return;
    committedRef.current = true;
    onExecuteAction(edit.toolName, edit.buildArgs(edit.draft));
    setEdit(null);
  };

  return (
    <div
      ref={overlayRef}
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 45,
      }}
    >
      <input
        ref={inputRef}
        type="text"
        data-testid="dsa-inline-value-input"
        aria-label="Edit value"
        className="dsa-inline-value-input"
        style={{
          left: `${left}px`,
          top: `${top}px`,
          width: `${width}px`,
          height: `${height}px`,
          pointerEvents: "auto",
        }}
        value={edit.draft}
        onChange={(e) => setEdit((prev) => (prev ? { ...prev, draft: e.target.value } : null))}
        onPointerDown={(e) => e.stopPropagation()}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            committedRef.current = true;
            setEdit(null);
          }
        }}
      />
    </div>
  );
};
