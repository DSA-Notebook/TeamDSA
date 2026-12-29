import { newElementWith } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import {
  normalizeColumns,
  normalizeRows,
  computeTableColumnWidths,
} from "./types-and-helpers";
import type {
  TableCellHighlight,
  TablePrimitiveProps,
  TableVariant,
} from "./types-and-helpers";
import { createTablePrimitive } from "./create-table";

/**
 * Updates an existing Table primitive in place without regenerating random element IDs.
 * Translates all child elements coherently by (dx, dy).
 * Updates cell text values, row highlights, and handles row insertion / deletion.
 */
export function updateTablePrimitive(
  existingElements: readonly ExcalidrawElement[],
  propsOrEntity: TablePrimitiveProps | any,
  pos?: { x: number; y: number },
): ExcalidrawElement[] {
  let props: TablePrimitiveProps;
  if ("primitiveType" in propsOrEntity) {
    const entity = propsOrEntity;
    props = {
      id: entity.id,
      x: pos?.x ?? 0,
      y: pos?.y ?? 0,
      variant: (entity.properties?.variant as TableVariant) || undefined,
      tableName:
        (entity.properties?.tableName as string) ||
        (entity.properties?.title as string) ||
        entity.label,
      columns:
        (entity.properties?.columns as any) ||
        (entity.properties?.headers as any),
      rows: entity.properties?.rows as any,
      highlightRowIndex: entity.properties?.highlightRowIndex as
        | number
        | undefined,
      highlightColIndex: entity.properties?.highlightColIndex as
        | number
        | undefined,
      highlightCells: entity.properties?.highlightCells as
        | TableCellHighlight[]
        | undefined,
      highlight: entity.properties?.isHighlighted ? "active" : undefined,
    };
  } else {
    props = { ...propsOrEntity };
    if (pos) {
      props.x = pos.x;
      props.y = pos.y;
    }
  }

  if (existingElements.length === 0) {
    return createTablePrimitive(props).allElements;
  }

  // Find container
  const container =
    existingElements.find((e) => e.customData?.subId === "container") ||
    existingElements[0];

  const targetX = props.x ?? container.x;
  const targetY = props.y ?? container.y;
  const dx = Math.round(targetX - container.x);
  const dy = Math.round(targetY - container.y);

  // Index existing elements by subId for precise in-place updates
  const existingBySubId = new Map<string, ExcalidrawElement>();
  for (const el of existingElements) {
    const subId = el.customData?.subId as string | undefined;
    if (subId) {
      existingBySubId.set(subId, el);
    }
  }

  const prevRows = (container.customData?.rowCount as number | undefined) ?? -1;
  const prevCols = (container.customData?.colCount as number | undefined) ?? -1;
  const columns = normalizeColumns(props.columns, props.rows);
  const rows = normalizeRows(props.rows, columns);
  const newCols = columns.length;
  const newRows = rows.length;
  const neededColWidths = computeTableColumnWidths(columns, rows);
  const neededTotalWidth = neededColWidths.reduce((sum, w) => sum + w, 0);
  const widthChanged = Math.abs(neededTotalWidth - container.width) > 4;

  if (prevRows !== newRows || prevCols !== newCols || widthChanged) {
    // Structure or required column width changed: rebuild geometry while safely updating existing element IDs & versions
    const fresh = createTablePrimitive(props);
    const result: ExcalidrawElement[] = [];
    const usedSubIds = new Set<string>();

    for (const freshEl of fresh.allElements) {
      const subId = freshEl.customData?.subId as string | undefined;
      if (subId && existingBySubId.has(subId)) {
        const existingEl = existingBySubId.get(subId)!;
        usedSubIds.add(subId);
        const patch: Record<string, any> = {
          x: freshEl.x,
          y: freshEl.y,
          width: freshEl.width,
          height: freshEl.height,
          strokeColor: freshEl.strokeColor,
          backgroundColor: freshEl.backgroundColor,
          strokeWidth: freshEl.strokeWidth,
          isDeleted: Boolean(freshEl.isDeleted),
          customData: freshEl.customData,
        };
        if ("text" in freshEl && typeof (freshEl as any).text === "string") {
          patch.text = (freshEl as any).text;
          patch.originalText = (freshEl as any).text;
        }
        result.push(newElementWith(existingEl as any, patch));
      } else {
        result.push(freshEl);
      }
    }

    // Mark removed sub-elements as deleted
    for (const [subId, existingEl] of existingBySubId.entries()) {
      if (!usedSubIds.has(subId) && !existingEl.isDeleted) {
        result.push(newElementWith(existingEl as any, { isDeleted: true }));
      }
    }

    return result;
  }

  // Same structure: Update cell text values, highlights, and perform coherent lockstep translation
  return existingElements.map((el) => {
    const subId = el.customData?.subId as string | undefined;
    const updates: any = {
      x: Math.round(el.x + dx),
      y: Math.round(el.y + dy),
      isDeleted: false,
    };

    if (subId && subId.startsWith("cell_")) {
      const match = subId.match(/^cell_(\d+)_(\d+)$/);
      if (match) {
        const r = parseInt(match[1], 10);
        const c = parseInt(match[2], 10);
        const cellVal = rows[r]?.values?.[c];
        if (cellVal !== undefined) {
          const txt = String(cellVal);
          updates.text = txt;
          updates.originalText = txt;
        }
      }
    }

    if (subId && subId.startsWith("col_") && !subId.startsWith("col_bg_")) {
      const match = subId.match(/^col_(\d+)$/);
      if (match) {
        const c = parseInt(match[1], 10);
        if (columns[c]) {
          updates.text = columns[c].title;
          updates.originalText = columns[c].title;
        }
      }
    }

    if (subId && subId.startsWith("cell_bg_")) {
      const match = subId.match(/^cell_bg_(\d+)_(\d+)$/);
      if (match) {
        const r = parseInt(match[1], 10);
        const c = parseInt(match[2], 10);
        const cellHl = props.highlightCells?.find(
          (hc) => hc.row === r && hc.col === c,
        );
        updates.isDeleted = !cellHl;
        if (cellHl?.color) {
          updates.backgroundColor = cellHl.color;
        }
      }
    }

    if (subId && subId.startsWith("col_bg_")) {
      const match = subId.match(/^col_bg_(\d+)$/);
      if (match) {
        const c = parseInt(match[1], 10);
        updates.isDeleted = props.highlightColIndex !== c;
      }
    }

    if (subId && subId.startsWith("row_bg_")) {
      const match = subId.match(/^row_bg_(\d+)$/);
      if (match) {
        const r = parseInt(match[1], 10);
        const isHl =
          props.highlightRowIndex === r || Boolean(rows[r]?.highlight);
        updates.isDeleted = !isHl;
      }
    }

    return newElementWith(el as any, updates);
  });
}
