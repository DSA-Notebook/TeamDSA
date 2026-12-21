/**
 * DSA Notebook — Contextual Formatting & Material Variant Bar
 *
 * Appears ONLY when one or more non-deleted elements are selected on the
 * canvas (no permanent inspector panel). Supports:
 *  - Text selection: searchable 25-font picker (previewed in real typeface),
 *    8-step size scale, weight, italic, underline, alignment, text color,
 *    line height, and letter spacing.
 *  - Shape selection: 5 Liquid Glass & Solid material variants (Clear Glass,
 *    Soft Glass, Frosted, Solid, Outline), stroke color, corner radius,
 *    stroke style (solid/dashed/dotted), and stroke width.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  DEFAULT_CANVAS_FONT_NAME,
  FONT_CATEGORIES,
  FONT_WEIGHT_OPTIONS,
  LETTER_SPACING_OPTIONS,
  LINE_HEIGHT_OPTIONS,
  PREMIUM_FONT_LIBRARY,
  TYPOGRAPHY_SCALE,
  ensureCatalogPreviewsLoaded,
  ensureFontLoaded,
  getFontCssStack,
} from "./fontLibrary";
import { useLiquidGlass } from "./useLiquidGlass";

export interface ContextualFormatBarProps {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export type MaterialVariantId =
  | "clear-glass"
  | "soft-glass"
  | "frosted"
  | "solid"
  | "outline";

export interface MaterialVariantPreset {
  id: MaterialVariantId;
  label: string;
  backgroundColor: string;
  strokeColor: string;
  strokeWidth: number;
  opacity: number;
  swatchBg: string;
  swatchBorder: string;
}

export const MATERIAL_VARIANTS: readonly MaterialVariantPreset[] = [
  {
    id: "clear-glass",
    label: "Clear Glass",
    backgroundColor: "rgba(255, 255, 255, 0.35)",
    strokeColor: "#CBD5E1",
    strokeWidth: 1,
    opacity: 92,
    swatchBg: "linear-gradient(135deg, rgba(255,255,255,0.85), rgba(241,245,249,0.45))",
    swatchBorder: "#CBD5E1",
  },
  {
    id: "soft-glass",
    label: "Soft Glass",
    backgroundColor: "rgba(239, 246, 255, 0.58)",
    strokeColor: "#93C5FD",
    strokeWidth: 1,
    opacity: 96,
    swatchBg: "linear-gradient(135deg, rgba(239,246,255,0.9), rgba(219,234,254,0.55))",
    swatchBorder: "#93C5FD",
  },
  {
    id: "frosted",
    label: "Frosted",
    backgroundColor: "rgba(248, 250, 252, 0.9)",
    strokeColor: "#D4D4DE",
    strokeWidth: 1,
    opacity: 100,
    swatchBg: "#F1F5F9",
    swatchBorder: "#CBD5E1",
  },
  {
    id: "solid",
    label: "Solid",
    backgroundColor: "#FFFFFF",
    strokeColor: "#17171C",
    strokeWidth: 1.5,
    opacity: 100,
    swatchBg: "#FFFFFF",
    swatchBorder: "#17171C",
  },
  {
    id: "outline",
    label: "Outline",
    backgroundColor: "transparent",
    strokeColor: "#17171C",
    strokeWidth: 1.5,
    opacity: 100,
    swatchBg: "transparent",
    swatchBorder: "#17171C",
  },
] as const;

const COLOR_SWATCHES = [
  { label: "Ink", value: "#17171C" },
  { label: "Slate", value: "#475569" },
  { label: "Muted", value: "#73737C" },
  { label: "Brand Blue", value: "#2563EB" },
  { label: "Success", value: "#16A34A" },
  { label: "Error", value: "#DC2626" },
  { label: "Warning", value: "#D97706" },
] as const;

type OpenPopover =
  | null
  | "font"
  | "size"
  | "weight"
  | "color"
  | "spacing"
  | "material";

export const ContextualFormatBar: React.FC<ContextualFormatBarProps> = ({
  excalidrawAPI,
  ownerDocument,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedElements, setSelectedElements] = useState<any[]>([]);
  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);
  const [fontQuery, setFontQuery] = useState("");
  const barRef = useRef<HTMLDivElement | null>(null);
  const glassBarRef = useLiquidGlass<HTMLDivElement>(
    "capsuleBar",
    undefined,
    selectedIds.length > 0,
  );

  // Subscribe to Excalidraw selection changes
  useEffect(() => {
    if (!excalidrawAPI?.onChange) {
      return;
    }
    const syncSelection = () => {
      try {
        const st = excalidrawAPI.getAppState?.();
        const rawMap = st?.selectedElementIds ?? {};
        const ids = Object.keys(rawMap).filter((k) => rawMap[k]);
        const els = (excalidrawAPI.getSceneElements?.() ?? []).filter(
          (el: any) => !el.isDeleted && rawMap[el.id],
        );
        setSelectedIds((prev) =>
          prev.length === ids.length && prev.every((id, i) => id === ids[i])
            ? prev
            : ids,
        );
        setSelectedElements(els);
        if (els.length === 0) {
          setOpenPopover(null);
        }
      } catch {
        // Ignore teardown errors
      }
    };
    syncSelection();
    const unsub = excalidrawAPI.onChange(() => syncSelection());
    return () => unsub();
  }, [excalidrawAPI]);

  // Close open popover when clicking outside the bar
  useEffect(() => {
    if (!openPopover) {
      return;
    }
    const doc = ownerDocument ?? barRef.current?.ownerDocument;
    if (!doc) {
      return;
    }
    const handlePointerDown = (e: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    doc.addEventListener("pointerdown", handlePointerDown);
    return () => doc.removeEventListener("pointerdown", handlePointerDown);
  }, [openPopover, ownerDocument]);

  // Lazy-load font preview catalog only when the font picker opens
  useEffect(() => {
    if (openPopover === "font") {
      ensureCatalogPreviewsLoaded(
        ownerDocument ?? barRef.current?.ownerDocument,
      );
    }
  }, [openPopover, ownerDocument]);

  const primaryEl = selectedElements[0] ?? null;
  const hasTextSelected = selectedElements.some((el) => el.type === "text");
  const hasShapeSelected = selectedElements.some((el) =>
    ["rectangle", "ellipse", "diamond", "line", "arrow"].includes(el.type),
  );
  const hasRectOrDiamond = selectedElements.some(
    (el) => el.type === "rectangle" || el.type === "diamond",
  );

  const filteredFonts = useMemo(() => {
    const q = fontQuery.trim().toLowerCase();
    if (!q) {
      return PREMIUM_FONT_LIBRARY;
    }
    return PREMIUM_FONT_LIBRARY.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q),
    );
  }, [fontQuery]);

  if (!excalidrawAPI || selectedIds.length === 0 || !primaryEl) {
    return null;
  }

  const commitUpdate = (updater: (el: any) => any) => {
    const allElements = excalidrawAPI.getSceneElements?.() ?? [];
    const idSet = new Set(selectedIds);
    const nextElements = allElements.map((el: any) => {
      if (!idSet.has(el.id) || el.isDeleted) {
        return el;
      }
      const updated = updater(el);
      return {
        ...updated,
        version: (el.version ?? 0) + 1,
        versionNonce: Math.floor(Math.random() * 2_000_000_000),
        updated: Date.now(),
      };
    });
    excalidrawAPI.updateScene({
      elements: nextElements,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };

  const activeCustomData = (primaryEl.customData ?? {}) as {
    dsaFontFamily?: string;
    dsaFontWeight?: number;
    dsaFontStyle?: "normal" | "italic";
    dsaTextDecoration?: "none" | "underline";
    dsaLetterSpacing?: number;
    dsaMaterialVariant?: MaterialVariantId;
  };

  const currentFontName =
    activeCustomData.dsaFontFamily ?? DEFAULT_CANVAS_FONT_NAME;
  const currentFontSize = primaryEl.fontSize ?? 16;
  const currentWeight = activeCustomData.dsaFontWeight ?? 400;
  const currentItalic = activeCustomData.dsaFontStyle === "italic";
  const currentUnderline = activeCustomData.dsaTextDecoration === "underline";
  const currentAlign: string = primaryEl.textAlign ?? "left";
  const currentLineHeight: number = primaryEl.lineHeight ?? 1.25;
  const currentLetterSpacing: number = activeCustomData.dsaLetterSpacing ?? 0;
  const currentStrokeColor: string = primaryEl.strokeColor ?? "#17171C";
  const currentStrokeStyle: string = primaryEl.strokeStyle ?? "solid";
  const currentStrokeWidth: number = primaryEl.strokeWidth ?? 1.5;
  const isRounded = primaryEl.roundness != null;

  const applyFont = (fontName: string) => {
    ensureFontLoaded(fontName, ownerDocument ?? barRef.current?.ownerDocument);
    commitUpdate((el) =>
      el.type === "text"
        ? {
            ...el,
            fontFamily: 2,
            customData: { ...(el.customData ?? {}), dsaFontFamily: fontName },
          }
        : el,
    );
    setOpenPopover(null);
  };

  const applyMaterial = (preset: MaterialVariantPreset) => {
    commitUpdate((el) =>
      el.type === "text"
        ? el
        : {
            ...el,
            roughness: 0,
            fillStyle: "solid",
            backgroundColor: preset.backgroundColor,
            strokeColor: preset.strokeColor,
            strokeWidth: preset.strokeWidth,
            opacity: preset.opacity,
            customData: {
              ...(el.customData ?? {}),
              dsaMaterialVariant: preset.id,
            },
          },
    );
    setOpenPopover(null);
  };

  const togglePopover = (name: OpenPopover) =>
    setOpenPopover((cur) => (cur === name ? null : name));

  return (
    <div
      ref={(node) => {
        barRef.current = node;
        (glassBarRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
      }}
      data-testid="contextual-format-bar"
      className="dsa-liquid-glass dsa-liquid-glass--capsule dsa-format-bar"
      onPointerDown={(e) => e.stopPropagation()}
      role="toolbar"
      aria-label="Selection formatting controls"
    >
      {/* ── TEXT FORMATTING CONTROLS ── */}
      {hasTextSelected && (
        <>
          {/* Font Family Picker */}
          <div className="dsa-format-group">
            <button
              type="button"
              data-testid="font-picker-trigger"
              className="dsa-format-pill"
              onClick={() => togglePopover("font")}
              title="Font family"
            >
              <span
                className="dsa-format-pill__label"
                style={{ fontFamily: getFontCssStack(currentFontName) }}
              >
                {currentFontName}
              </span>
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                <path
                  d="M3 4.5L6 7.5L9 4.5"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            {openPopover === "font" && (
              <div
                data-testid="font-picker-popover"
                className="dsa-format-popover dsa-font-picker"
              >
                <input
                  type="text"
                  data-testid="font-picker-search"
                  value={fontQuery}
                  onChange={(e) => setFontQuery(e.target.value)}
                  placeholder="Search 25 fonts..."
                  className="dsa-font-picker__search"
                  autoFocus
                />
                <div className="dsa-font-picker__list dsa-slim-scroll">
                  {FONT_CATEGORIES.map((category) => {
                    const items = filteredFonts.filter(
                      (f) => f.category === category,
                    );
                    if (items.length === 0) return null;
                    return (
                      <div key={category} className="dsa-font-picker__section">
                        <div className="dsa-font-picker__heading">
                          {category}
                        </div>
                        {items.map((font) => {
                          const isActive = font.name === currentFontName;
                          return (
                            <button
                              key={font.name}
                              type="button"
                              data-testid={`font-option-${font.name.toLowerCase().replace(/\s+/g, "-")}`}
                              className={`dsa-font-picker__item${isActive ? " is-active" : ""}`}
                              style={{ fontFamily: getFontCssStack(font.name) }}
                              onClick={() => applyFont(font.name)}
                            >
                              <span>{font.name}</span>
                              {isActive && (
                                <span className="dsa-font-picker__dot" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                  {filteredFonts.length === 0 && (
                    <div className="dsa-font-picker__empty">
                      No matching fonts
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Font Size */}
          <div className="dsa-format-group">
            <button
              type="button"
              data-testid="font-size-trigger"
              className="dsa-format-pill dsa-format-pill--compact"
              onClick={() => togglePopover("size")}
              title="Font size"
            >
              <span>{Math.round(currentFontSize)}</span>
            </button>
            {openPopover === "size" && (
              <div className="dsa-format-popover dsa-format-menu">
                {TYPOGRAPHY_SCALE.map((step) => (
                  <button
                    key={step.size}
                    type="button"
                    className={`dsa-format-menu__item${Math.round(currentFontSize) === step.size ? " is-active" : ""}`}
                    onClick={() => {
                      commitUpdate((el) =>
                        el.type === "text" ? { ...el, fontSize: step.size } : el,
                      );
                      setOpenPopover(null);
                    }}
                  >
                    <span>{step.label}</span>
                    <span className="dsa-format-menu__meta">{step.size}px</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Font Weight */}
          <div className="dsa-format-group">
            <button
              type="button"
              data-testid="font-weight-trigger"
              className="dsa-format-pill dsa-format-pill--compact"
              onClick={() => togglePopover("weight")}
              title="Font weight"
            >
              <span>{currentWeight}</span>
            </button>
            {openPopover === "weight" && (
              <div className="dsa-format-popover dsa-format-menu">
                {FONT_WEIGHT_OPTIONS.map((w) => (
                  <button
                    key={w.value}
                    type="button"
                    className={`dsa-format-menu__item${currentWeight === w.value ? " is-active" : ""}`}
                    style={{ fontWeight: w.value }}
                    onClick={() => {
                      commitUpdate((el) =>
                        el.type === "text"
                          ? {
                              ...el,
                              customData: {
                                ...(el.customData ?? {}),
                                dsaFontWeight: w.value,
                              },
                            }
                          : el,
                      );
                      setOpenPopover(null);
                    }}
                  >
                    <span>{w.label}</span>
                    <span className="dsa-format-menu__meta">{w.value}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <span className="dsa-format-divider" aria-hidden="true" />

          {/* Italic & Underline */}
          <button
            type="button"
            className={`dsa-icon-btn${currentItalic ? " is-active" : ""}`}
            title="Italic"
            aria-pressed={currentItalic}
            onClick={() =>
              commitUpdate((el) =>
                el.type === "text"
                  ? {
                      ...el,
                      customData: {
                        ...(el.customData ?? {}),
                        dsaFontStyle: currentItalic ? "normal" : "italic",
                      },
                    }
                  : el,
              )
            }
          >
            <em style={{ fontFamily: "Georgia, serif", fontSize: 13 }}>I</em>
          </button>
          <button
            type="button"
            className={`dsa-icon-btn${currentUnderline ? " is-active" : ""}`}
            title="Underline"
            aria-pressed={currentUnderline}
            onClick={() =>
              commitUpdate((el) =>
                el.type === "text"
                  ? {
                      ...el,
                      customData: {
                        ...(el.customData ?? {}),
                        dsaTextDecoration: currentUnderline
                          ? "none"
                          : "underline",
                      },
                    }
                  : el,
              )
            }
          >
            <span
              style={{
                textDecoration: "underline",
                fontWeight: 500,
                fontSize: 12,
              }}
            >
              U
            </span>
          </button>

          {/* Alignment */}
          {(["left", "center", "right"] as const).map((align) => (
            <button
              key={align}
              type="button"
              className={`dsa-icon-btn${currentAlign === align ? " is-active" : ""}`}
              title={`Align ${align}`}
              aria-pressed={currentAlign === align}
              onClick={() =>
                commitUpdate((el) =>
                  el.type === "text" ? { ...el, textAlign: align } : el,
                )
              }
            >
              <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
                {align === "left" && (
                  <>
                    <path d="M2 3.5H12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    <path d="M2 7H9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    <path d="M2 10.5H11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </>
                )}
                {align === "center" && (
                  <>
                    <path d="M2 3.5H12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    <path d="M3.5 7H10.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    <path d="M2.5 10.5H11.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </>
                )}
                {align === "right" && (
                  <>
                    <path d="M2 3.5H12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    <path d="M5 7H12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    <path d="M3 10.5H12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </>
                )}
              </svg>
            </button>
          ))}

          {/* Line height & Letter spacing */}
          <div className="dsa-format-group">
            <button
              type="button"
              className="dsa-icon-btn"
              title="Line height & letter spacing"
              onClick={() => togglePopover("spacing")}
            >
              <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
                <path d="M3 3V11M3 3L1.5 4.5M3 3L4.5 4.5M3 11L1.5 9.5M3 11L4.5 9.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M7 4H12.5M7 7H12.5M7 10H12.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
            </button>
            {openPopover === "spacing" && (
              <div className="dsa-format-popover dsa-spacing-popover">
                <div className="dsa-font-picker__heading">Line height</div>
                <div className="dsa-chip-row">
                  {LINE_HEIGHT_OPTIONS.map((lh) => (
                    <button
                      key={lh}
                      type="button"
                      className={`dsa-chip${Math.abs(currentLineHeight - lh) < 0.05 ? " is-active" : ""}`}
                      onClick={() =>
                        commitUpdate((el) =>
                          el.type === "text" ? { ...el, lineHeight: lh } : el,
                        )
                      }
                    >
                      {lh}
                    </button>
                  ))}
                </div>
                <div
                  className="dsa-font-picker__heading"
                  style={{ marginTop: 8 }}
                >
                  Letter spacing
                </div>
                <div className="dsa-chip-row">
                  {LETTER_SPACING_OPTIONS.map((ls) => (
                    <button
                      key={ls}
                      type="button"
                      className={`dsa-chip${Math.abs(currentLetterSpacing - ls) < 0.05 ? " is-active" : ""}`}
                      onClick={() =>
                        commitUpdate((el) =>
                          el.type === "text"
                            ? {
                                ...el,
                                customData: {
                                  ...(el.customData ?? {}),
                                  dsaLetterSpacing: ls,
                                },
                              }
                            : el,
                        )
                      }
                    >
                      {ls}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ── SHAPE MATERIAL VARIANTS & STROKE CONTROLS ── */}
      {hasShapeSelected && (
        <>
          {hasTextSelected && (
            <span className="dsa-format-divider" aria-hidden="true" />
          )}

          {/* Material Variant Picker */}
          <div className="dsa-format-group">
            <button
              type="button"
              data-testid="material-picker-trigger"
              className="dsa-format-pill"
              onClick={() => togglePopover("material")}
              title="Surface material"
            >
              <span>
                {MATERIAL_VARIANTS.find(
                  (v) => v.id === activeCustomData.dsaMaterialVariant,
                )?.label ?? "Material"}
              </span>
            </button>
            {openPopover === "material" && (
              <div
                data-testid="material-picker-popover"
                className="dsa-format-popover dsa-format-menu"
              >
                {MATERIAL_VARIANTS.map((variant) => {
                  const isActive =
                    activeCustomData.dsaMaterialVariant === variant.id;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      data-testid={`material-option-${variant.id}`}
                      className={`dsa-format-menu__item${isActive ? " is-active" : ""}`}
                      onClick={() => applyMaterial(variant)}
                    >
                      <span
                        className="dsa-material-swatch"
                        style={{
                          background: variant.swatchBg,
                          borderColor: variant.swatchBorder,
                        }}
                      />
                      <span>{variant.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Corner radius toggle for rectangles & diamonds */}
          {hasRectOrDiamond && (
            <button
              type="button"
              className={`dsa-icon-btn${isRounded ? " is-active" : ""}`}
              title={isRounded ? "Switch to sharp corners" : "Switch to rounded corners"}
              aria-pressed={isRounded}
              onClick={() =>
                commitUpdate((el) =>
                  el.type === "rectangle" || el.type === "diamond"
                    ? {
                        ...el,
                        roughness: 0,
                        roundness: isRounded ? null : { type: 3 },
                      }
                    : el,
                )
              }
            >
              <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
                <rect
                  x="2"
                  y="2"
                  width="10"
                  height="10"
                  rx={isRounded ? 3.5 : 0}
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
              </svg>
            </button>
          )}

          {/* Stroke Style */}
          {(["solid", "dashed", "dotted"] as const).map((style) => (
            <button
              key={style}
              type="button"
              className={`dsa-icon-btn${currentStrokeStyle === style ? " is-active" : ""}`}
              title={`Stroke ${style}`}
              aria-pressed={currentStrokeStyle === style}
              onClick={() =>
                commitUpdate((el) => ({
                  ...el,
                  roughness: 0,
                  strokeStyle: style,
                }))
              }
            >
              <svg width="14" height="10" viewBox="0 0 14 10" fill="none">
                <line
                  x1="1"
                  y1="5"
                  x2="13"
                  y2="5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeDasharray={
                    style === "dashed"
                      ? "3 2.5"
                      : style === "dotted"
                        ? "1 2.5"
                        : undefined
                  }
                />
              </svg>
            </button>
          ))}

          {/* Stroke Width */}
          {([1, 1.5, 2] as const).map((w) => (
            <button
              key={w}
              type="button"
              className={`dsa-icon-btn${Math.abs(currentStrokeWidth - w) < 0.2 ? " is-active" : ""}`}
              title={`Stroke width ${w}px`}
              aria-pressed={Math.abs(currentStrokeWidth - w) < 0.2}
              onClick={() =>
                commitUpdate((el) => ({
                  ...el,
                  roughness: 0,
                  strokeWidth: w,
                }))
              }
            >
              <span
                style={{
                  display: "block",
                  width: 12,
                  height: w,
                  borderRadius: 9999,
                  background: "currentColor",
                }}
              />
            </button>
          ))}
        </>
      )}

      {/* ── SHARED COLOR SWATCH PICKER ── */}
      <span className="dsa-format-divider" aria-hidden="true" />
      <div className="dsa-format-group">
        <button
          type="button"
          className="dsa-icon-btn"
          title="Color"
          onClick={() => togglePopover("color")}
        >
          <span
            className="dsa-color-dot"
            style={{ backgroundColor: currentStrokeColor }}
          />
        </button>
        {openPopover === "color" && (
          <div className="dsa-format-popover dsa-color-popover">
            {COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch.value}
                type="button"
                title={swatch.label}
                aria-label={swatch.label}
                className={`dsa-swatch-btn${currentStrokeColor.toLowerCase() === swatch.value.toLowerCase() ? " is-active" : ""}`}
                onClick={() => {
                  commitUpdate((el) => ({ ...el, strokeColor: swatch.value }));
                  setOpenPopover(null);
                }}
              >
                <span
                  className="dsa-color-dot"
                  style={{ backgroundColor: swatch.value }}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
