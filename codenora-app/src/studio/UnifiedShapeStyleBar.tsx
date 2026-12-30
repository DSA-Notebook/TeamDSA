/**
 * Unified Raw Shape Contextual Style Bar
 * Replaces Excalidraw's giant left-side SelectedShapeActions panel with a
 * crisp horizontal floating bar matching DsaContextualToolbar.
 */

import React, { useMemo } from "react";
import { FONT_FAMILY, getStrokeWidthByKey } from "@excalidraw/common";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/element/types";

export interface UnifiedShapeStyleBarProps {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  selectedElements: readonly ExcalidrawElement[];
  rightPanelOpen?: boolean;
}

const arrangement = [
  ["alignLeft", "Align left"],
  ["alignHorizontallyCentered", "Center horizontally"],
  ["alignRight", "Align right"],
  ["alignTop", "Align top"],
  ["alignVerticallyCentered", "Center vertically"],
  ["alignBottom", "Align bottom"],
  ["distributeHorizontally", "Distribute horizontally"],
  ["distributeVertically", "Distribute vertically"],
] as const;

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
  { value: "thin", label: "S" },
  { value: "medium", label: "M" },
  { value: "bold", label: "L" },
] as const;

type StyleOption = [label: string, execute: () => void];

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
    () =>
      selectedElements.some((el) => !el.isDeleted && el.customData?.isDsaMcp),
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
  const run = excalidrawAPI.executeCanvasAction;
  const styles: StyleOption[] = [
    ["Solid stroke", () => run("changeStrokeStyle", "solid")],
    ["Dashed stroke", () => run("changeStrokeStyle", "dashed")],
    ["Dotted stroke", () => run("changeStrokeStyle", "dotted")],
    ["Clean edges", () => run("changeSloppiness", 0)],
    ["Sketch edges", () => run("changeSloppiness", 1)],
    ["Rough edges", () => run("changeSloppiness", 2)],
  ];
  for (const opacity of [25, 50, 75, 100]) {
    styles.push([`Opacity ${opacity}%`, () => run("changeOpacity", opacity)]);
  }
  if (canFill) {
    for (const fill of ["solid", "hachure", "cross-hatch", "zigzag"] as const) {
      styles.push([`Fill · ${fill}`, () => run("changeFillStyle", fill)]);
    }
  }
  if (
    nonDsaSelected.some(
      (el) =>
        el.type === "text" ||
        el.boundElements?.some((bound) => bound.type === "text"),
    )
  ) {
    for (const family of ["Helvetica", "Excalifont", "Cascadia"] as const) {
      styles.push([
        family,
        () =>
          run("changeFontFamily", {
            currentItemFontFamily: FONT_FAMILY[family],
          }),
      ]);
    }
    for (const size of [16, 20, 28, 36]) {
      styles.push([`Text · ${size}px`, () => run("changeFontSize", size)]);
    }
    for (const align of ["left", "center", "right"] as const) {
      styles.push([`Text · ${align}`, () => run("changeTextAlign", align)]);
    }
  }
  if (first.type === "arrow") {
    for (const position of ["start", "end"] as const) {
      for (const type of [
        null,
        "arrow",
        "circle",
        "bar",
        "triangle",
      ] as const) {
        styles.push([
          `Arrow ${position} · ${type ?? "none"}`,
          () => run("changeArrowhead", { position, type }),
        ]);
      }
    }
  }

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
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "4px",
          padding: "0 2px",
        }}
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
            onClick={() =>
              run("changeStrokeColor", { currentItemStrokeColor: c.value })
            }
          />
        ))}
      </div>

      {canFill && (
        <>
          <span
            className="studio-corner-sep"
            role="separator"
            aria-orientation="vertical"
          />
          <div
            role="group"
            aria-label="Fill color"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              padding: "0 2px",
            }}
          >
            {FILL_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                className="studio-swatch"
                data-testid={`studio-fill-${c.label
                  .toLowerCase()
                  .replace(/\s+/g, "-")}`}
                aria-label={`Fill ${c.label}`}
                aria-pressed={first.backgroundColor === c.value}
                style={{
                  backgroundColor:
                    c.value === "transparent" ? "transparent" : c.value,
                  width: 18,
                  height: 18,
                  backgroundImage:
                    c.value === "transparent"
                      ? "linear-gradient(135deg, transparent 44%, #dc2626 44%, #dc2626 56%, transparent 56%)"
                      : undefined,
                }}
                onClick={() =>
                  run("changeBackgroundColor", {
                    currentItemBackgroundColor: c.value,
                  })
                }
              />
            ))}
          </div>
        </>
      )}

      <span
        className="studio-corner-sep"
        role="separator"
        aria-orientation="vertical"
      />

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
            aria-pressed={
              first.strokeWidth === getStrokeWidthByKey(first.type, w.value)
            }
            title={`Stroke width ${w.label}`}
            onClick={() => run("changeStrokeWidth", w.value)}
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
          run(
            "changeStrokeStyle",
            first.strokeStyle === "dashed" ? "solid" : "dashed",
          )
        }
      >
        {first.strokeStyle === "dashed" ? "Dashed" : "Solid"}
      </button>

      <span
        className="studio-corner-sep"
        role="separator"
        aria-orientation="vertical"
      />

      <select
        aria-label="Shape properties"
        className="studio-style-btn"
        value=""
        onChange={(event) => styles[Number(event.currentTarget.value)]?.[1]()}
      >
        <option value="" disabled>
          Style
        </option>
        {styles.map(([label], index) => (
          <option key={label} value={index}>
            {label}
          </option>
        ))}
      </select>
      {nonDsaSelected.length > 1 && (
        <select
          aria-label="Arrange selected shapes"
          className="studio-style-btn"
          value=""
          onChange={(event) => {
            const action = arrangement.find(
              ([id]) => id === event.currentTarget.value,
            );
            if (action) {
              run(action[0]);
            }
          }}
        >
          <option value="" disabled>
            Arrange
          </option>
          {arrangement.map(([id, label]) => (
            <option
              key={id}
              value={id}
              disabled={
                id.startsWith("distribute") && nonDsaSelected.length < 3
              }
            >
              {label}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        className="studio-style-btn"
        title="Bring forward"
        aria-label="Bring forward"
        onClick={() => run("bringForward")}
      >
        ↑
      </button>
      <button
        type="button"
        className="studio-style-btn"
        title="Send backward"
        aria-label="Send backward"
        onClick={() => run("sendBackward")}
      >
        ↓
      </button>
      <button
        type="button"
        className="studio-style-btn"
        data-testid="studio-shape-lock-btn"
        aria-pressed={allLocked}
        title={allLocked ? "Unlock" : "Lock"}
        onClick={() => run("toggleElementLock")}
      >
        {allLocked ? "Unlock" : "Lock"}
      </button>
      <button
        type="button"
        className="studio-style-btn"
        data-testid="studio-shape-duplicate-btn"
        title="Duplicate"
        onClick={() => run("duplicateSelection")}
      >
        Duplicate
      </button>
      <button
        type="button"
        className="studio-style-btn is-danger"
        data-testid="studio-shape-delete-btn"
        title="Delete"
        onClick={() => run("deleteSelectedElements")}
      >
        Delete
      </button>
    </div>
  );
};
