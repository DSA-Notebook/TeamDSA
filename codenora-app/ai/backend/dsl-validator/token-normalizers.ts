/**
 * Visual Teaching DSL Validator — Semantic Token Normalizers
 */

import {
  VALID_COLORS,
  VALID_SIZES,
  VALID_PLACEMENTS,
  VALID_POINTER_PLACEMENTS,
  VALID_FILLS,
  VALID_STROKE_STYLES,
  VALID_HIGHLIGHTS,
  VALID_DIRECTIONS,
} from "./constants";

import type {
  SemanticColor,
  SemanticFill,
  SemanticStrokeStyle,
  SemanticSize,
  LayoutPlacement,
  ArrowDirection,
  ArrayElementHighlight,
} from "../../visual-dsl";

/**
 * Generically normalizes raw color names, hex codes, or casing to valid SemanticColors.
 */
export function normalizeSemanticColor(
  raw: unknown,
): SemanticColor | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  if (typeof raw !== "string") {
    return undefined;
  }
  const clean = raw.trim().toLowerCase();
  if (clean.length === 0) {
    return undefined;
  }
  if (VALID_COLORS.has(clean as SemanticColor)) {
    return clean as SemanticColor;
  }

  // Blue / primary family
  if (
    clean === "blue" ||
    clean === "navy" ||
    clean === "sky" ||
    clean === "royalblue" ||
    clean === "cobalt" ||
    clean === "indigo" ||
    clean === "steelblue" ||
    clean === "deepskyblue" ||
    clean === "dodgerblue"
  ) {
    return "primary";
  }

  // Cyan / info family
  if (
    clean === "cyan" ||
    clean === "teal" ||
    clean === "aqua" ||
    clean === "turquoise" ||
    clean === "lightblue"
  ) {
    return "info";
  }

  // Red / danger family
  if (
    clean === "red" ||
    clean === "crimson" ||
    clean === "darkred" ||
    clean === "rose" ||
    clean === "scarlet" ||
    clean === "ruby" ||
    clean === "salmon" ||
    clean === "coral" ||
    clean === "maroon" ||
    clean === "pink"
  ) {
    return "danger";
  }

  // Green / success family
  if (
    clean === "green" ||
    clean === "darkgreen" ||
    clean === "lightgreen" ||
    clean === "lime" ||
    clean === "emerald" ||
    clean === "forestgreen" ||
    clean === "olive" ||
    clean === "mint"
  ) {
    return "success";
  }

  // Yellow / warning family
  if (
    clean === "yellow" ||
    clean === "amber" ||
    clean === "gold" ||
    clean === "mustard" ||
    clean === "lemon"
  ) {
    return "warning";
  }

  // Orange / accent family
  if (
    clean === "orange" ||
    clean === "darkorange" ||
    clean === "tangerine" ||
    clean === "peach"
  ) {
    return "accent";
  }

  // Purple / secondary family
  if (
    clean === "purple" ||
    clean === "violet" ||
    clean === "magenta" ||
    clean === "plum" ||
    clean === "lavender" ||
    clean === "fuchsia"
  ) {
    return "secondary";
  }

  // Gray / neutral family
  if (
    clean === "gray" ||
    clean === "grey" ||
    clean === "lightgray" ||
    clean === "lightgrey" ||
    clean === "darkgray" ||
    clean === "darkgrey" ||
    clean === "silver" ||
    clean === "slate" ||
    clean === "charcoal" ||
    clean === "black" ||
    clean === "dimgray" ||
    clean === "dimgrey"
  ) {
    return "neutral";
  }

  // White / transparent / default family
  if (
    clean === "white" ||
    clean === "transparent" ||
    clean === "none" ||
    clean === "clear" ||
    clean === "inherit"
  ) {
    return "default";
  }

  // Hex / rgb / hsl color formats or fallback strings
  if (
    clean.startsWith("#") ||
    clean.startsWith("rgb") ||
    clean.startsWith("hsl")
  ) {
    return "default";
  }

  // Unknown string fallback to default
  return "default";
}

/**
 * Generically normalizes spatial layout placements to valid LayoutPlacement tokens.
 */
export function normalizePlacement(raw: unknown): LayoutPlacement | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  if (typeof raw !== "string") {
    return undefined;
  }
  const clean = raw.trim().toLowerCase();
  if (VALID_PLACEMENTS.has(clean as LayoutPlacement)) {
    return clean as LayoutPlacement;
  }

  if (clean === "right" || clean === "to_right" || clean === "east") {
    return "right_of";
  }
  if (clean === "left" || clean === "to_left" || clean === "west") {
    return "left_of";
  }
  if (
    clean === "top" ||
    clean === "up" ||
    clean === "above" ||
    clean === "north" ||
    clean === "over"
  ) {
    return "above";
  }
  if (
    clean === "bottom" ||
    clean === "down" ||
    clean === "below" ||
    clean === "south" ||
    clean === "under"
  ) {
    return "below";
  }
  if (clean === "center" || clean === "middle" || clean === "in_center") {
    return "center";
  }
  if (clean === "inside" || clean === "in" || clean === "within") {
    return "inside";
  }

  return undefined;
}

/**
 * Generically normalizes pointer placements for annotate_pointer.
 */
export function normalizePointerPlacement(
  raw: unknown,
): "above" | "below" | "left" | "right" | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  if (typeof raw !== "string") {
    return undefined;
  }
  const clean = raw.trim().toLowerCase();
  if (VALID_POINTER_PLACEMENTS.has(clean)) {
    return clean as "above" | "below" | "left" | "right";
  }
  if (clean === "top" || clean === "up" || clean === "over") {
    return "above";
  }
  if (clean === "bottom" || clean === "down" || clean === "under") {
    return "below";
  }
  if (clean === "left_of" || clean === "west") {
    return "left";
  }
  if (clean === "right_of" || clean === "east") {
    return "right";
  }
  return undefined;
}

/**
 * Generically normalizes arrow directions.
 */
export function normalizeArrowDirection(
  raw: unknown,
): ArrowDirection | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  if (typeof raw !== "string") {
    return undefined;
  }
  const clean = raw.trim().toLowerCase();
  if (VALID_DIRECTIONS.has(clean as ArrowDirection)) {
    return clean as ArrowDirection;
  }
  if (
    clean === "to" ||
    clean === "right" ||
    clean === "forward" ||
    clean === "ahead" ||
    clean === "pointing_to"
  ) {
    return "forward";
  }
  if (
    clean === "from" ||
    clean === "left" ||
    clean === "backward" ||
    clean === "back" ||
    clean === "pointing_from"
  ) {
    return "backward";
  }
  if (
    clean === "both" ||
    clean === "two-way" ||
    clean === "twoway" ||
    clean === "bi" ||
    clean === "bidirectional"
  ) {
    return "bidirectional";
  }
  if (
    clean === "none" ||
    clean === "line" ||
    clean === "undirected" ||
    clean === "neither"
  ) {
    return "none";
  }
  return undefined;
}

/**
 * Generically normalizes semantic sizes.
 */
export function normalizeSemanticSize(raw: unknown): SemanticSize | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  if (typeof raw !== "string") {
    return undefined;
  }
  const clean = raw.trim().toLowerCase();
  if (VALID_SIZES.has(clean as SemanticSize)) {
    return clean as SemanticSize;
  }
  if (clean === "extra-small" || clean === "extra_small" || clean === "tiny") {
    return "xs";
  }
  if (clean === "small") {
    return "sm";
  }
  if (clean === "medium" || clean === "normal" || clean === "regular") {
    return "md";
  }
  if (clean === "large" || clean === "big") {
    return "lg";
  }
  if (
    clean === "extra-large" ||
    clean === "extra_large" ||
    clean === "huge" ||
    clean === "giant"
  ) {
    return "xl";
  }
  return undefined;
}

/**
 * Generically normalizes semantic fills.
 */
export function normalizeSemanticFill(raw: unknown): SemanticFill | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  if (typeof raw !== "string") {
    return undefined;
  }
  const clean = raw.trim().toLowerCase();
  if (VALID_FILLS.has(clean as SemanticFill)) {
    return clean as SemanticFill;
  }
  if (clean === "filled" || clean === "fill") {
    return "solid";
  }
  if (
    clean === "outline" ||
    clean === "empty" ||
    clean === "none" ||
    clean === "clear"
  ) {
    return "transparent";
  }
  if (clean === "half") {
    return "semi";
  }
  if (clean === "crosshatch" || clean === "sketch") {
    return "hachure";
  }
  return undefined;
}

/**
 * Generically normalizes semantic stroke styles.
 */
export function normalizeSemanticStrokeStyle(
  raw: unknown,
): SemanticStrokeStyle | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  if (typeof raw !== "string") {
    return undefined;
  }
  const clean = raw.trim().toLowerCase();
  if (VALID_STROKE_STYLES.has(clean as SemanticStrokeStyle)) {
    return clean as SemanticStrokeStyle;
  }
  if (clean === "dash") {
    return "dashed";
  }
  if (clean === "dot") {
    return "dotted";
  }
  return undefined;
}

/**
 * Generically normalizes element highlights.
 */
export function normalizeArrayElementHighlight(
  raw: unknown,
): ArrayElementHighlight | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  if (typeof raw !== "string") {
    return undefined;
  }
  const clean = raw.trim().toLowerCase();
  if (VALID_HIGHLIGHTS.has(clean as ArrayElementHighlight)) {
    return clean as ArrayElementHighlight;
  }
  if (
    clean === "active" ||
    clean === "current" ||
    clean === "selected" ||
    clean === "focus" ||
    clean === "focused" ||
    clean === "blue" ||
    clean === "primary"
  ) {
    return "target";
  }
  if (
    clean === "yellow" ||
    clean === "amber" ||
    clean === "warning" ||
    clean === "middle" ||
    clean === "pivot"
  ) {
    return "mid";
  }
  if (
    clean === "green" ||
    clean === "success" ||
    clean === "done" ||
    clean === "visited" ||
    clean === "match"
  ) {
    return "found";
  }
  if (
    clean === "red" ||
    clean === "danger" ||
    clean === "deleted" ||
    clean === "discarded" ||
    clean === "removed" ||
    clean === "stale"
  ) {
    return "eliminated";
  }
  if (clean === "start" || clean === "min" || clean === "left") {
    return "low";
  }
  if (clean === "end" || clean === "max" || clean === "right") {
    return "high";
  }
  return "target";
}
