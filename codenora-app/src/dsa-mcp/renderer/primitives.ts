import { renderGuide, rangeLabel } from "../structureGuides";
import { treeInfo, lostNodes, routeEdges } from "../../../../server/dsa/structureGuides";
import {
  newArrowElement,
  newElement,
  newElementWith,
  newTextElement,
  syncInvalidIndices,
} from "@excalidraw/element";
import { pointFrom, type LocalPoint } from "@excalidraw/math";
import type {
  ExcalidrawElement,
  ExcalidrawTextElement,
} from "@excalidraw/element/types";

import { createArrayCell } from "../../../ai/visual-primitives/array-cell";
import { createPointer } from "../../../ai/visual-primitives/pointer";
import {
  FONT_FAMILY,
  PALETTE,
  TOKENS,
  mapSemanticStateToEdgeTokens,
  mapSemanticStateToNodeTokens,
} from "../../../ai/visual-primitives/design-tokens";

import type {
  ArrayStructure,
  CallStackStructure,
  CanvasSelectionSummary,
  CanvasSelectionTarget,
  CanvasUserAnnotation,
  ComparisonOperandResolved,
  DpTableStructure,
  DsaHighlightStyle,
  DsaNode,
  DsaNotebookState,
  DsaPointer,
  DsaStructure,
  GraphStructure,
  HashMapStructure,
  LinkedListStructure,
  QueueStructure,
  StackStructure,
  TreeStructure,
  TrieStructure,
  UserCanvasSyncPayload,
} from "../../../../server/dsa/dsaStateModel";

export type DsaLayoutOverrides = Record<
  string,
  { originX: number; originY: number }
>;

export function variableLayoutKey(name: string): string {
  return `__var__:${name}`;
}

/**
 * Strips auto-rendered metadata suffixes like ` [5]`, ` (Linked list, 4)`,
 * ` (Stack 2/5)`, ` (Graph, 4V/5E)`, ` (Map, 2)`, ` (depth 2)`, ` (4×5)`.
 */
export function stripStructureTitleSuffix(raw: string): string {
  const trimmed = raw.replace(/\r?\n/g, " ").trim();
  const stripped = trimmed
    .replace(/\s+\[\d+\]\s*$/, "")
    .replace(
      /\s+\((?:Singly|Doubly|Circular|Linked|Stack|Queue|BST|Binary|Tree|Graph|Trie|Map|Set|depth|DP|\d+\s*[×x]\s*\d+)[^)]*\)\s*$/i,
      "",
    )
    .trim();
  return stripped || trimmed;
}

export interface CellGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BoxBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const ARRAY_START_X = 120;
export const ARRAY_START_Y = 205;
export const ARRAY_VERTICAL_SPACING = 210;
export const CELL_WIDTH = TOKENS.GEOMETRY.cellWidth; // 64
export const CELL_HEIGHT = TOKENS.GEOMETRY.cellHeight; // 64
export const CELL_GAP = 10;
export const VARIABLE_WIDTH = 152;
export const VARIABLE_HEIGHT = 60;
export const VARIABLE_GAP = 14;
export const VARIABLE_MAX_ROW_WIDTH = 560;

export function boxesOverlap(a: BoxBounds, b: BoxBounds, padding = 10): boolean {
  return (
    a.x < b.x + b.width + padding &&
    a.x + a.width + padding > b.x &&
    a.y < b.y + b.height + padding &&
    a.y + a.height + padding > b.y
  );
}

export function createCenteredText(
  opts: {
    text: string;
    fontSize: number;
    fontFamily: number;
    strokeColor: string;
    groupIds?: string[];
    customData?: Record<string, unknown>;
  },
  centerX: number,
  centerY: number,
): ExcalidrawTextElement {
  const el = newTextElement({
    text: opts.text,
    x: centerX,
    y: centerY,
    fontSize: opts.fontSize,
    fontFamily: opts.fontFamily as any,
    textAlign: "center",
    verticalAlign: "middle",
    autoResize: true,
    strokeColor: opts.strokeColor,
    groupIds: opts.groupIds,
    customData: opts.customData,
  });

  const measuredW = el.width > 0 ? el.width : opts.text.length * opts.fontSize * 0.6;
  const measuredH = el.height > 0 ? el.height : opts.fontSize * 1.25;

  return newElementWith(el, {
    x: Math.round(centerX - measuredW / 2),
    y: Math.round(centerY - measuredH / 2),
  });
}

export function mapHighlightToPrimitiveAndColors(style?: DsaHighlightStyle): {
  primitiveHighlight?: string;
  strokeColor?: string;
  backgroundColor?: string;
  textColor?: string;
} {
  if (!style) return {};
  switch (style) {
    case "compare":
      return {
        primitiveHighlight: "decision",
        strokeColor: PALETTE.indigo600,
        backgroundColor: PALETTE.indigo50,
        textColor: PALETTE.indigo600,
      };
    case "warning":
      return {
        primitiveHighlight: "path",
        strokeColor: PALETTE.amber600,
        backgroundColor: PALETTE.amber50,
        textColor: PALETTE.amber600,
      };
    case "accent":
      return {
        primitiveHighlight: "decision",
        strokeColor: PALETTE.indigo500,
        backgroundColor: PALETTE.indigo50,
        textColor: PALETTE.indigo600,
      };
    case "current":
    case "found":
    case "target":
    case "visited":
    case "eliminated": {
      const tokens = mapSemanticStateToNodeTokens(style);
      return {
        primitiveHighlight: style,
        strokeColor: tokens.stroke,
        backgroundColor: tokens.fill,
        textColor: tokens.textPrimary,
      };
    }
    default:
      return {};
  }
}

export function stampDsaElement(
  el: ExcalidrawElement,
  extraData: Record<string, unknown>,
): ExcalidrawElement {
  return newElementWith(el, {
    customData: {
      ...(el.customData || {}),
      isDsaMcp: true,
      ...extraData,
    },
  });
}

