/**
 * Centralized style mappings, layout constants, bounding-box helpers,
 * and connector geometry helpers for the deterministic visual renderer.
 */

import type {
  Arrowhead,
  ExcalidrawElement,
  ExcalidrawTextElement,
  FillStyle,
  StrokeStyle,
} from "@excalidraw/element/types";

import type {
  ArrowDirection,
  SemanticColor,
  SemanticFill,
  SemanticSize,
  SemanticStrokeStyle,
} from "../visual-dsl";

// ============================================================================
// Centralized Style Mappings
// ============================================================================

export const SEMANTIC_STROKE_COLORS: Record<SemanticColor, string> = {
  default: "#1e1e1e",
  primary: "#1971c2", // Excalidraw Blue
  secondary: "#6741d9", // Excalidraw Violet
  success: "#2f9e44", // Excalidraw Green
  warning: "#f08c00", // Excalidraw Amber
  danger: "#e03131", // Excalidraw Red
  info: "#0c8599", // Excalidraw Cyan
  neutral: "#495057", // Dark Gray
  accent: "#e8590c", // Excalidraw Orange
};

export const SEMANTIC_BG_COLORS: Record<SemanticColor, string> = {
  default: "#ffffff",
  primary: "#e7f5ff",
  secondary: "#f3f0ff",
  success: "#ebfbee",
  warning: "#fff9db",
  danger: "#fff5f5",
  info: "#e3fafc",
  neutral: "#f8f9fa",
  accent: "#fff4e6",
};

export interface SizeDimensions {
  width: number;
  height: number;
  fontSize: number;
}

export const BOX_SIZES: Record<SemanticSize, SizeDimensions> = {
  xs: { width: 110, height: 50, fontSize: 14 },
  sm: { width: 140, height: 65, fontSize: 16 },
  md: { width: 180, height: 80, fontSize: 20 },
  lg: { width: 230, height: 100, fontSize: 24 },
  xl: { width: 280, height: 120, fontSize: 28 },
};

export const CIRCLE_SIZES: Record<SemanticSize, SizeDimensions> = {
  xs: { width: 50, height: 50, fontSize: 14 },
  sm: { width: 65, height: 65, fontSize: 16 },
  md: { width: 85, height: 85, fontSize: 20 },
  lg: { width: 110, height: 110, fontSize: 24 },
  xl: { width: 140, height: 140, fontSize: 28 },
};

export const TEXT_FONT_SIZES: Record<SemanticSize, number> = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 24,
  xl: 32,
};

export function mapStrokeColor(color?: SemanticColor): string {
  return color
    ? SEMANTIC_STROKE_COLORS[color] ?? SEMANTIC_STROKE_COLORS.default
    : SEMANTIC_STROKE_COLORS.default;
}

export function mapBackgroundColor(color?: SemanticColor): string {
  return color
    ? SEMANTIC_BG_COLORS[color] ?? SEMANTIC_BG_COLORS.default
    : SEMANTIC_BG_COLORS.default;
}

export function mapFillStyle(fill?: SemanticFill): FillStyle {
  switch (fill) {
    case "hachure":
      return "hachure";
    case "transparent":
    case "semi":
    case "solid":
    default:
      return "solid";
  }
}

export function mapStrokeStyle(style?: SemanticStrokeStyle): StrokeStyle {
  switch (style) {
    case "dashed":
      return "dashed";
    case "dotted":
      return "dotted";
    case "solid":
    default:
      return "solid";
  }
}

// ============================================================================
// Layout Constants (canonical dimensions for deterministic layout)
// ============================================================================

export const LAYOUT = {
  /** Width of a single array cell in pixels */
  ARRAY_ELEMENT_WIDTH: 60,
  /** Height of a single array cell in pixels */
  ARRAY_ELEMENT_HEIGHT: 60,
  /** Gap between adjacent array cells */
  ARRAY_ELEMENT_GAP: 4,
  /** Distance from cell bottom edge to the top of the index label */
  ARRAY_INDEX_OFFSET: 8,
  /** Distance from cell top edge to the bottom of an optional array title */
  ARRAY_LABEL_OFFSET: 40,
  /** Vertical distance between pointer label bottom and target element top */
  ARRAY_POINTER_OFFSET: 12,
  STACK_ELEMENT_WIDTH: 120,
  STACK_ELEMENT_HEIGHT: 50,
  STACK_GAP: 4,
} as const;

// ============================================================================
// Bounding-Box Helpers (operate on the registry map)
// ============================================================================

/**
 * Retrieves the bounding box for a registered DSL element.
 * Returns null if the element is not found in the registry.
 */
export function getElementBounds(
  id: string,
  registry: ReadonlyMap<string, RenderedRecord>,
): BoundingBox | null {
  return registry.get(id)?.bounds ?? null;
}

/** Returns the center point of a bounding box. */
export function getCenter(bounds: BoundingBox): { x: number; y: number } {
  return {
    x: Math.round(bounds.x + bounds.width / 2),
    y: Math.round(bounds.y + bounds.height / 2),
  };
}

/** Returns the top-center point of a bounding box. */
export function getTop(bounds: BoundingBox): { x: number; y: number } {
  return {
    x: Math.round(bounds.x + bounds.width / 2),
    y: bounds.y,
  };
}

/** Returns the bottom-center point of a bounding box. */
export function getBottom(bounds: BoundingBox): { x: number; y: number } {
  return {
    x: Math.round(bounds.x + bounds.width / 2),
    y: bounds.y + bounds.height,
  };
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RenderedRecord {
  dslId: string;
  primaryElement: ExcalidrawElement;
  textElement?: ExcalidrawTextElement;
  allElements: ExcalidrawElement[];
  bounds: BoundingBox;
}

export interface RenderOptions {
  startX: number;
  startY: number;
  horizontalGap: number;
  verticalGap: number;
}

export const DEFAULT_RENDER_OPTIONS: RenderOptions = {
  startX: 100,
  startY: 100,
  horizontalGap: 60,
  verticalGap: 60,
};

// ============================================================================
// Arrow Geometry Helpers
// ============================================================================

export interface ConnectionPoints {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export function computeConnectionPoints(
  fromBounds: BoundingBox,
  toBounds: BoundingBox,
): ConnectionPoints {
  const cx1 = fromBounds.x + fromBounds.width / 2;
  const cy1 = fromBounds.y + fromBounds.height / 2;
  const cx2 = toBounds.x + toBounds.width / 2;
  const cy2 = toBounds.y + toBounds.height / 2;

  const dx = cx2 - cx1;
  const dy = cy2 - cy1;

  let startX: number;
  let startY: number;
  let endX: number;
  let endY: number;

  if (Math.abs(dx) >= Math.abs(dy)) {
    // Horizontal dominant
    if (dx > 0) {
      startX = fromBounds.x + fromBounds.width;
      startY = cy1;
      endX = toBounds.x;
      endY = cy2;
    } else {
      startX = fromBounds.x;
      startY = cy1;
      endX = toBounds.x + toBounds.width;
      endY = cy2;
    }
  } else if (dy > 0) {
    // Vertical dominant
    startX = cx1;
    startY = fromBounds.y + fromBounds.height;
    endX = cx2;
    endY = toBounds.y;
  } else {
    startX = cx1;
    startY = fromBounds.y;
    endX = cx2;
    endY = toBounds.y + toBounds.height;
  }

  return {
    startX: Math.round(startX),
    startY: Math.round(startY),
    endX: Math.round(endX),
    endY: Math.round(endY),
  };
}

export function resolveArrowheads(direction?: ArrowDirection): {
  startArrowhead: Arrowhead | null;
  endArrowhead: Arrowhead | null;
} {
  switch (direction) {
    case "backward":
      return { startArrowhead: "arrow", endArrowhead: null };
    case "bidirectional":
      return { startArrowhead: "arrow", endArrowhead: "arrow" };
    case "none":
      return { startArrowhead: null, endArrowhead: null };
    case "forward":
    default:
      return { startArrowhead: null, endArrowhead: "arrow" };
  }
}
