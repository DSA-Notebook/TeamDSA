import type { ExcalidrawElement } from "@excalidraw/element/types";

import { measureTextBounds } from "../../layout-engine";

import { PALETTE } from "../design-tokens";

export type TableVariant =
  | "standard"
  | "comparison"
  | "matrix"
  | "decision"
  | "truth"
  | "frequency"
  | "trace"
  | "state_transition"
  | "io"
  | "summary"
  | "ranking"
  | "timeline";

export interface TableCellHighlight {
  row: number;
  col: number;
  color?: string;
}

export interface TableColumn {
  key: string;
  title: string;
  width?: number;
  align?: "left" | "center" | "right";
}

export interface TableRow {
  key?: string;
  values: (string | number)[];
  highlight?:
    | "active"
    | "matched"
    | "filtered"
    | "danger"
    | "success"
    | "warning"
    | "default"
    | string;
}

export interface TablePrimitiveProps {
  id: string;
  x: number;
  y: number;
  variant?: TableVariant;
  tableName?: string;
  columns?: (string | TableColumn)[];
  rows?: (TableRow | (string | number)[] | Record<string, any>)[];
  highlightRowIndex?: number;
  highlightColIndex?: number;
  highlightCells?: TableCellHighlight[];
  highlight?: string;
  textAlign?: "left" | "center" | "right";
  width?: number;
  height?: number;
  rowHeight?: number;
  headerHeight?: number;
  strokeColor?: string;
  backgroundColor?: string;
  headerBackgroundColor?: string;
  headerTextColor?: string;
}

export interface TablePrimitiveResult {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
  bounds: { x: number; y: number; width: number; height: number };
  columnWidths: number[];
  headerHeight: number;
  rowHeight: number;
  variant: TableVariant;
}

/**
 * Normalizes input column specifications.
 */
export function normalizeColumns(
  rawColumns?: (string | TableColumn)[],
  rows?: (TableRow | (string | number)[] | Record<string, any>)[],
): TableColumn[] {
  if (rawColumns && rawColumns.length > 0) {
    return rawColumns.map((col, idx) => {
      if (typeof col === "string") {
        return { key: `col_${idx}`, title: col };
      }
      return {
        key: col.key || `col_${idx}`,
        title: col.title || col.key || `Col ${idx + 1}`,
        width: col.width,
        align: col.align,
      };
    });
  }

  // If no explicit columns, infer from first row if object
  if (rows && rows.length > 0) {
    const first = rows[0];
    if (
      first &&
      typeof first === "object" &&
      !Array.isArray(first) &&
      !("values" in first)
    ) {
      return Object.keys(first).map((k) => ({ key: k, title: k }));
    }
    if (Array.isArray(first)) {
      return first.map((_, i) => ({ key: `col_${i}`, title: `Col ${i + 1}` }));
    }
    if ("values" in first && Array.isArray(first.values)) {
      return first.values.map((_, i) => ({
        key: `col_${i}`,
        title: `Col ${i + 1}`,
      }));
    }
  }

  return [
    { key: "col_0", title: "ID" },
    { key: "col_1", title: "Value" },
  ];
}

/**
 * Normalizes input row specifications.
 */
export function normalizeRows(
  rawRows?: (TableRow | (string | number)[] | Record<string, any>)[],
  columns?: TableColumn[],
): TableRow[] {
  if (!rawRows || rawRows.length === 0) {
    return [];
  }

  return rawRows.map((row, rIdx) => {
    if (Array.isArray(row)) {
      return { key: `row_${rIdx}`, values: row };
    }
    if ("values" in row && Array.isArray(row.values)) {
      return {
        key: row.key || `row_${rIdx}`,
        values: row.values,
        highlight: row.highlight,
      };
    }
    if (typeof row === "object" && row !== null && columns) {
      const vals = columns.map(
        (c) => (row as Record<string, any>)[c.key] ?? "",
      );
      return {
        key: `row_${rIdx}`,
        values: vals,
        highlight: (row as any).highlight,
      };
    }
    return { key: `row_${rIdx}`, values: [String(row)] };
  });
}

/**
 * Computes deterministic, collision-free geometry for table columns based on text measurement.
 */
export function computeTableColumnWidths(
  columns: TableColumn[],
  rows: TableRow[],
  minColWidth = 76,
  padding = 28,
): number[] {
  const colWidths: number[] = [];

  for (let c = 0; c < columns.length; c++) {
    const col = columns[c];
    if (col.width && col.width > 0) {
      colWidths.push(col.width);
      continue;
    }

    // Measure column title
    const titleBounds = measureTextBounds(col.title || "", 12, 16);
    let maxW = titleBounds.width;

    // Measure each row's cell value for this column
    for (const r of rows) {
      const val = String(r.values[c] ?? "");
      if (val) {
        const valBounds = measureTextBounds(val, 12, 16);
        if (valBounds.width > maxW) {
          maxW = valBounds.width;
        }
      }
    }

    colWidths.push(
      Math.max(minColWidth, Math.min(260, Math.round(maxW + padding))),
    );
  }

  return colWidths;
}

export const VARIANT_DEFAULT_STYLES: Record<
  TableVariant,
  {
    headerBg: string;
    headerText: string;
    strokeColor: string;
    defaultAlign: "left" | "center" | "right";
  }
> = {
  standard: {
    headerBg: PALETTE.slate100,
    headerText: PALETTE.slate700,
    strokeColor: PALETTE.slate300,
    defaultAlign: "left",
  },
  comparison: {
    headerBg: PALETTE.blue50,
    headerText: PALETTE.blue600,
    strokeColor: PALETTE.blue400,
    defaultAlign: "center",
  },
  matrix: {
    headerBg: PALETTE.slate100,
    headerText: PALETTE.slate800,
    strokeColor: PALETTE.slate400,
    defaultAlign: "center",
  },
  decision: {
    headerBg: PALETTE.amber50,
    headerText: PALETTE.slate800,
    strokeColor: PALETTE.amber500,
    defaultAlign: "center",
  },
  truth: {
    headerBg: PALETTE.indigo50,
    headerText: PALETTE.indigo600,
    strokeColor: PALETTE.indigo500,
    defaultAlign: "center",
  },
  frequency: {
    headerBg: PALETTE.emerald50,
    headerText: PALETTE.slate800,
    strokeColor: PALETTE.emerald500,
    defaultAlign: "center",
  },
  trace: {
    headerBg: PALETTE.slate100,
    headerText: PALETTE.slate800,
    strokeColor: PALETTE.blue500,
    defaultAlign: "left",
  },
  state_transition: {
    headerBg: PALETTE.violet50,
    headerText: PALETTE.violet600,
    strokeColor: PALETTE.violet500,
    defaultAlign: "center",
  },
  io: {
    headerBg: PALETTE.cyan50,
    headerText: PALETTE.slate800,
    strokeColor: PALETTE.cyan500,
    defaultAlign: "center",
  },
  summary: {
    headerBg: PALETTE.slate100,
    headerText: PALETTE.slate800,
    strokeColor: PALETTE.slate400,
    defaultAlign: "left",
  },
  ranking: {
    headerBg: PALETTE.amber50,
    headerText: PALETTE.slate800,
    strokeColor: PALETTE.amber500,
    defaultAlign: "left",
  },
  timeline: {
    headerBg: PALETTE.blue50,
    headerText: PALETTE.blue600,
    strokeColor: PALETTE.blue500,
    defaultAlign: "left",
  },
};

export function computeAlignedTextX(
  cellX: number,
  colWidth: number,
  text: string,
  fontSize: number,
  align: "left" | "center" | "right",
): number {
  if (align === "left") return cellX + 10;
  const textW = measureTextBounds(text, fontSize, 16).width;
  if (align === "center") {
    return Math.max(cellX + 6, Math.round(cellX + (colWidth - textW) / 2));
  }
  return Math.max(cellX + 6, Math.round(cellX + colWidth - textW - 10));
}
