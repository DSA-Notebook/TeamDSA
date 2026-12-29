/**
 * Unified Raw Shape Contextual Style Bar
 * Replaces Excalidraw's giant left-side SelectedShapeActions panel with a
 * crisp horizontal floating bar matching DsaContextualToolbar.
 */

import React, { useMemo } from "react";
import { CaptureUpdateAction, newElementWith } from "@excalidraw/element";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/element/types";

export interface UnifiedShapeStyleBarProps {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  selectedElements: readonly ExcalidrawElement[];
  rightPanelOpen?: boolean;
}

const STROKE_COLORS = [
  { value: "#111827", label: "Ink" },
  { value: "#2563eb", label: "Cobalt" },
  { value: "#059669", label: "Emerald" },
  { value: "#d97706", label: "Amber" },
  { value: "#dc2626", label: "Rose" },
  { value: "#7c3aed", label: "Violet" },
];

const FILL_COLORS = [
  { value: "transparent", label: "No fill" },
  { value: "#dbeafe", label: "Soft blue" },
  { value: "#d1fae5", label: "Soft green" },
  { value: "#fef3c7", label: "Soft amber" },
  { value: "#fee2e2", label: "Soft rose" },
  { value: "#e5e7eb", label: "Soft gray" },
];

const WIDTH_OPTIONS = [
  { value: 1, label: "S" },
  { value: 2, label: "M" },
  { value: 4, label: "L" },
];

export const UnifiedShapeStyleBar: React.FC<UnifiedShapeStyleBarProps> = ({
  excalidrawAPI,
  selectedElements,
  rightPanelOpen = false,
}) => {
  const nonDsaSelected = useMemo(
    () =>
      selectedElements.filter(
        (el) => !el.isDeleted && !el.customData?.isDsaMcp,
      ),
    [selectedElements],
  );
  const hasDsaSelected = useMemo(
    () => selectedElements.some((el) => !el.isDeleted && el.customData?.isDsaMcp),
    [selectedElements],
  );

  if (nonDsaSelected.length === 0 || hasDsaSelected || !excalidrawAPI) {
    return null;
  }

  const first = nonDsaSelected[0];
  const canFill = nonDsaSelected.some(
    (el) =>
      el.type === "rectangle" ||
      el.type === "ellipse" ||
      el.type === "diamond" ||
      el.type === "freedraw",
  );
  const allLocked = nonDsaSelected.every((el) => el.locked);
  const selectedIds = new Set(nonDsaSelected.map((el) => el.id));

  const mutateSelected = (patch: Partial<ExcalidrawElement>) => {
    if (excalidrawAPI.isDestroyed) return;
    const elements = excalidrawAPI.getSceneElementsIncludingDeleted();
    const updated = elements.map((el) =>
      selectedIds.has(el.id) ? newElementWith(el, patch as any) : el,
    );
    excalidrawAPI.updateScene({
      elements: updated,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };

  const reorderSelected = (direction: "forward" | "backward") => {
    if (excalidrawAPI.isDestroyed) return;
    const list = [...excalidrawAPI.getSceneElementsIncludingDeleted()];
    if (direction === "forward") {
      for (let i = list.length - 2; i >= 0; i--) {
        if (selectedIds.has(list[i].id) && !selectedIds.has(list[i + 1].id)) {
          const tmp = list[i];
          list[i] = list[i + 1];
          list[i + 1] = tmp;
        }
      }
    } else {
      for (let i = 1; i < list.length; i++) {
        if (selectedIds.has(list[i].id) && !selectedIds.has(list[i - 1].id)) {
          const tmp = list[i];
          list[i] = list[i - 1];
          list[i - 1] = tmp;
        }
      }
    }
    excalidrawAPI.updateScene({
      elements: list,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };

  const duplicateSelected = () => {
    if (excalidrawAPI.isDestroyed) return;
    const existing = excalidrawAPI.getSceneElementsIncludingDeleted();
    const clones: ExcalidrawElement[] = nonDsaSelected.map((el) => ({
      ...el,
      id: `${el.id}_dup_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      x: el.x + 20,
      y: el.y + 20,
      version: el.version + 1,
      versionNonce: Math.floor(Math.random() * 2147483647),
      updated: Date.now(),
      locked: false,
    }));
    const nextSel: Record<string, true> = {};
    clones.forEach((c) => {
      nextSel[c.id] = true;
    });
    excalidrawAPI.updateScene({
      elements: [...existing, ...clones],
      appState: { selectedElementIds: nextSel },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };

  const deleteSelected = () => {
    if (excalidrawAPI.isDestroyed) return;
    const elements = excalidrawAPI.getSceneElementsIncludingDeleted();
    const updated = elements.map((el) =>
      selectedIds.has(el.id) ? newElementWith(el, { isDeleted: true }) : el,
    );
    excalidrawAPI.updateScene({
      elements: updated,
      appState: { selectedElementIds: {} },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };

  return (
    <div
      className="studio-style-bar"
      role="toolbar"
      aria-label="Selected shape style"
      data-testid="studio-shape-style-bar"
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        left: rightPanelOpen ? "max(240px, calc(50% - 170px))" : "50%",
      }}
    >
      {/* Stroke color */}
      <div
        role="group"
        aria-label="Stroke color"
        style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "0 2px" }}
      >
        {STROKE_COLORS.map((c) => (
          <button
            key={c.value}
            type="button"
            className="studio-swatch"
            data-testid={`studio-stroke-${c.label.toLowerCase()}`}
            aria-label={`Stroke ${c.label}`}
            aria-pressed={first.strokeColor === c.value}
            style={{ backgroundColor: c.value, width: 18, height: 18 }}
            onClick={() => mutateSelected({ strokeColor: c.value })}
          />
        ))}
      </div>

      {canFill && (
        <>
          <span className="studio-corner-sep" role="separator" aria-orientation="vertical" />
          <div
            role="group"
            aria-label="Fill color"
            style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "0 2px" }}
          >
            {FILL_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                className="studio-swatch"
                data-testid={`studio-fill-${c.label.toLowerCase().replace(/\s+/g, "-")}`}
                aria-label={`Fill ${c.label}`}
                aria-pressed={first.backgroundColor === c.value}
                style={{
                  backgroundColor: c.value === "transparent" ? "transparent" : c.value,
                  width: 18,
                  height: 18,
                  backgroundImage:
                    c.value === "transparent"
                      ? "linear-gradient(135deg, transparent 44%, #dc2626 44%, #dc2626 56%, transparent 56%)"
                      : undefined,
                }}
                onClick={() => mutateSelected({ backgroundColor: c.value })}
              />
            ))}
          </div>
        </>
      )}

      <span className="studio-corner-sep" role="separator" aria-orientation="vertical" />

      {/* Stroke width */}
      <div
        role="group"
        aria-label="Stroke width"
        style={{ display: "inline-flex", alignItems: "center", gap: "1px" }}
      >
        {WIDTH_OPTIONS.map((w) => (
          <button
            key={w.value}
            type="button"
            className="studio-style-btn"
            aria-pressed={first.strokeWidth === w.value}
            title={`Stroke width ${w.label}`}
            onClick={() => mutateSelected({ strokeWidth: w.value })}
          >
            {w.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        className="studio-style-btn"
        data-testid="studio-stroke-style-toggle"
        aria-pressed={first.strokeStyle === "dashed"}
        title="Toggle dashed stroke"
        onClick={() =>
          mutateSelected({
            strokeStyle: first.strokeStyle === "dashed" ? "solid" : "dashed",
          })
        }
      >
        {first.strokeStyle === "dashed" ? "Dashed" : "Solid"}
      </button>

      <span className="studio-corner-sep" role="separator" aria-orientation="vertical" />

      <button
        type="button"
        className="studio-style-btn"
        title="Bring forward"
        aria-label="Bring forward"
        onClick={() => reorderSelected("forward")}
      >
        ↑
      </button>
      <button
        type="button"
        className="studio-style-btn"
        title="Send backward"
        aria-label="Send backward"
        onClick={() => reorderSelected("backward")}
      >
        ↓
      </button>
      <button
        type="button"
        className="studio-style-btn"
        data-testid="studio-shape-lock-btn"
        aria-pressed={allLocked}
        title={allLocked ? "Unlock" : "Lock"}
        onClick={() => mutateSelected({ locked: !allLocked })}
      >
        {allLocked ? "Unlock" : "Lock"}
      </button>
      <button
        type="button"
        className="studio-style-btn"
        data-testid="studio-shape-duplicate-btn"
        title="Duplicate"
        onClick={duplicateSelected}
      >
        Duplicate
      </button>
      <button
        type="button"
        className="studio-style-btn is-danger"
        data-testid="studio-shape-delete-btn"
        title="Delete"
        onClick={deleteSelected}
      >
        Delete
      </button>
    </div>
  );
};
