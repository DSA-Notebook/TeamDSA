import { newElement, newTextElement } from "@excalidraw/element";
import { ROUNDNESS } from "@excalidraw/common";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { PALETTE, FONT_FAMILY } from "../design-tokens";

import {
  normalizeColumns,
  normalizeRows,
  computeTableColumnWidths,
  VARIANT_DEFAULT_STYLES,
  computeAlignedTextX,
} from "./types-and-helpers";
import type {
  TablePrimitiveProps,
  TablePrimitiveResult,
} from "./types-and-helpers";


/**
 * Creates an authoritative, compound Table visual primitive on Excalidraw canvas.
 */
export function createTablePrimitive(
  props: TablePrimitiveProps,
): TablePrimitiveResult {
  const {
    id,
    x,
    y,
    variant = "standard",
    tableName,
    columns: rawCols,
    rows: rawRows,
    highlightRowIndex,
    highlightColIndex,
    highlightCells = [],
    highlight,
    textAlign,
    width: requestedWidth,
    height: requestedHeight,
    rowHeight: customRowHeight,
    headerHeight: customHeaderHeight,
    strokeColor,
    backgroundColor = PALETTE.white,
    headerBackgroundColor,
    headerTextColor,
  } = props;

  const variantStyle = VARIANT_DEFAULT_STYLES[variant] || VARIANT_DEFAULT_STYLES.standard;
  const effectiveStroke = strokeColor ?? variantStyle.strokeColor;
  const effectiveHeaderBg = headerBackgroundColor ?? variantStyle.headerBg;
  const effectiveHeaderText = headerTextColor ?? variantStyle.headerText;
  const defaultAlign = textAlign ?? variantStyle.defaultAlign;

  const columns = normalizeColumns(rawCols, rawRows);
  const rows = normalizeRows(rawRows, columns);
  const baseColWidths = computeTableColumnWidths(columns, rows);
  const baseTotalWidth = baseColWidths.reduce((sum, w) => sum + w, 0);
  const colWidths =
    requestedWidth && requestedWidth > baseTotalWidth && baseColWidths.length > 0
      ? baseColWidths.map((w) =>
          Math.round((w / baseTotalWidth) * requestedWidth),
        )
      : baseColWidths;

  const totalTableWidth = colWidths.reduce((sum, w) => sum + w, 0);
  const hasTitle = Boolean(tableName && tableName.trim().length > 0);
  const titleHeight = hasTitle ? 30 : 0;
  const headerHeight = customHeaderHeight ?? 32;
  const rowCount = Math.max(1, rows.length);
  const naturalRowHeight = customRowHeight ?? 30;
  const rowHeight =
    requestedHeight && requestedHeight > titleHeight + headerHeight + rowCount * naturalRowHeight
      ? Math.round((requestedHeight - titleHeight - headerHeight) / rowCount)
      : naturalRowHeight;
  const totalTableHeight = titleHeight + headerHeight + rowCount * rowHeight;

  const groupId = `${id}-table-group`;
  const allElements: ExcalidrawElement[] = [];

  // 1. Outer Container Box (The authoritative parent element)
  const container = newElement({
    type: "rectangle",
    x,
    y,
    width: totalTableWidth,
    height: totalTableHeight,
    strokeColor: highlight ? PALETTE.blue500 : effectiveStroke,
    backgroundColor,
    fillStyle: "solid",
    strokeWidth: highlight ? 2 : 1.5,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "table",
      tableVariant: variant,
      tableName,
      columns,
      rows,
      highlightRowIndex,
      highlightColIndex,
      highlightCells,
      rowCount: rows.length,
      colCount: columns.length,
      visualElementType: `table_${variant}`,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  let currentY = y;

  // 2. Title Bar (if present)
  if (hasTitle) {
    const titleText = newTextElement({
      text: tableName!,
      x: x + 12,
      y: currentY + 6,
      fontSize: 13,
      fontFamily: FONT_FAMILY.SANS,
      textAlign: "left",
      verticalAlign: "middle",
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__title`,
        semanticId: id,
        subId: "title",
        role: "table-title",
        isAiTeaching: true,
      },
    });
    allElements.push(titleText);
    currentY += titleHeight;
  }

  // 3. Header Background Strip
  const headerBg = newElement({
    type: "rectangle",
    x,
    y: currentY,
    width: totalTableWidth,
    height: headerHeight,
    strokeColor: "transparent",
    backgroundColor: effectiveHeaderBg,
    fillStyle: "solid",
    strokeWidth: 0,
    roughness: 0,
    roundness: null,
    groupIds: [groupId],
    customData: {
      dslId: `${id}__header_bg`,
      semanticId: id,
      subId: "header_bg",
      role: "table-header-bg",
      isAiTeaching: true,
    },
  });
  allElements.push(headerBg);

  // 3b. Column Highlight Strips (for column selection/highlighting)
  let hlColX = x;
  for (let c = 0; c < columns.length; c++) {
    const w = colWidths[c];
    const isColHighlighted = highlightColIndex === c;
    const colBg = newElement({
      type: "rectangle",
      x: hlColX,
      y: currentY,
      width: w,
      height: totalTableHeight - (currentY - y),
      strokeColor: "transparent",
      backgroundColor: PALETTE.blue50,
      fillStyle: "solid",
      strokeWidth: 0,
      roughness: 0,
      roundness: null,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__col_bg_${c}`,
        semanticId: id,
        subId: `col_bg_${c}`,
        colIdx: c,
        role: "col-highlight",
        isAiTeaching: true,
      },
    });
    if (!isColHighlighted) {
      (colBg as any).isDeleted = true;
    }
    allElements.push(colBg);
    hlColX += w;
  }

  // 4. Header Columns
  let colX = x;
  for (let c = 0; c < columns.length; c++) {
    const col = columns[c];
    const w = colWidths[c];
    const colAlign = col.align ?? defaultAlign;

    const colTitleEl = newTextElement({
      text: col.title,
      x: computeAlignedTextX(colX, w, col.title, 12, colAlign),
      y: currentY + 8,
      fontSize: 12,
      fontFamily: FONT_FAMILY.SANS,
      textAlign: colAlign,
      verticalAlign: "middle",
      strokeColor: effectiveHeaderText,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__col_${c}`,
        semanticId: id,
        subId: `col_${c}`,
        colKey: col.key,
        role: "column-header",
        isAiTeaching: true,
      },
    });
    allElements.push(colTitleEl);

    // Vertical column separator (internal dividers only)
    if (c > 0) {
      const vLine = newElement({
        type: "rectangle",
        x: colX,
        y: currentY,
        width: 1,
        height: totalTableHeight - (currentY - y),
        strokeColor: PALETTE.slate200,
        backgroundColor: PALETTE.slate200,
        fillStyle: "solid",
        strokeWidth: 1,
        roughness: 0,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__vline_${c}`,
          semanticId: id,
          subId: `vline_${c}`,
          role: "table-vdivider",
          isAiTeaching: true,
        },
      });
      allElements.push(vLine);
    }

    colX += w;
  }

  currentY += headerHeight;

  // Header bottom divider line
  const headerDivider = newElement({
    type: "rectangle",
    x,
    y: currentY,
    width: totalTableWidth,
    height: 1,
    strokeColor: PALETTE.slate300,
    backgroundColor: PALETTE.slate300,
    fillStyle: "solid",
    strokeWidth: 1,
    roughness: 0,
    groupIds: [groupId],
    customData: {
      dslId: `${id}__header_line`,
      semanticId: id,
      subId: "header_line",
      role: "table-hdivider",
      isAiTeaching: true,
    },
  });
  allElements.push(headerDivider);

  // 5. Data Rows and Cells
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const isRowActive =
      r === highlightRowIndex ||
      row.highlight === "active" ||
      row.highlight === "matched" ||
      row.highlight === "match";

    const isRowDanger =
      row.highlight === "danger" || row.highlight === "eliminated";
    const isRowSuccess = row.highlight === "success";

    // Row background highlight element (instantiated for all rows for stable identity)
    const isHighlighted = isRowActive || isRowDanger || isRowSuccess;
    const rowBgColor = isRowDanger
      ? PALETTE.rose50
      : isRowSuccess
      ? PALETTE.green50
      : PALETTE.blue50;

    const rowBg = newElement({
      type: "rectangle",
      x: x + 1,
      y: currentY,
      width: totalTableWidth - 2,
      height: rowHeight,
      strokeColor: "transparent",
      backgroundColor: rowBgColor,
      fillStyle: "solid",
      strokeWidth: 0,
      roughness: 0,
      roundness: null,
      groupIds: [groupId],
      customData: {
        dslId: `${id}__row_bg_${r}`,
        semanticId: id,
        subId: `row_bg_${r}`,
        rowIdx: r,
        role: "row-highlight",
        isAiTeaching: true,
      },
    });
    if (!isHighlighted) {
      (rowBg as any).isDeleted = true;
    }
    allElements.push(rowBg);

    // Cells in this row
    let cellX = x;
    for (let c = 0; c < columns.length; c++) {
      const cellVal = String(row.values[c] ?? "");
      const w = colWidths[c];
      const colAlign = columns[c]?.align ?? defaultAlign;
      const cellHl = highlightCells.find((hc) => hc.row === r && hc.col === c);

      const cellBg = newElement({
        type: "rectangle",
        x: cellX + 1,
        y: currentY + 1,
        width: Math.max(4, w - 2),
        height: Math.max(4, rowHeight - 2),
        strokeColor: "transparent",
        backgroundColor: cellHl?.color || PALETTE.amber100,
        fillStyle: "solid",
        strokeWidth: 0,
        roughness: 0,
        roundness: null,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__cell_bg_${r}_${c}`,
          semanticId: id,
          subId: `cell_bg_${r}_${c}`,
          rowIdx: r,
          colIdx: c,
          role: "cell-highlight",
          isAiTeaching: true,
        },
      });
      if (!cellHl) {
        (cellBg as any).isDeleted = true;
      }
      allElements.push(cellBg);

      const textColor = isRowDanger
        ? PALETTE.rose600
        : isRowActive || highlightColIndex === c
        ? PALETTE.blue600
        : PALETTE.slate800;

      const cellText = newTextElement({
        text: cellVal,
        x: computeAlignedTextX(cellX, w, cellVal, 12, colAlign),
        y: currentY + 7,
        fontSize: 12,
        fontFamily: FONT_FAMILY.MONO,
        textAlign: colAlign,
        verticalAlign: "middle",
        strokeColor: textColor,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__cell_${r}_${c}`,
          semanticId: id,
          subId: `cell_${r}_${c}`,
          rowIdx: r,
          colIdx: c,
          value: cellVal,
          role: "cell",
          isAiTeaching: true,
        },
      });
      allElements.push(cellText);
      cellX += w;
    }

    currentY += rowHeight;

    // Row bottom divider line (between rows, omit for last row to keep bottom rounded border clean)
    if (r < rows.length - 1) {
      const rowLine = newElement({
        type: "rectangle",
        x,
        y: currentY,
        width: totalTableWidth,
        height: 1,
        strokeColor: PALETTE.slate200,
        backgroundColor: PALETTE.slate200,
        fillStyle: "solid",
        strokeWidth: 1,
        roughness: 0,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__row_line_${r}`,
          semanticId: id,
          subId: `row_line_${r}`,
          rowIdx: r,
          role: "table-hdivider",
          isAiTeaching: true,
        },
      });
      allElements.push(rowLine);
    }
  }

  // Authoritative deterministic ID stamping
  for (const el of allElements) {
    const dslId = el.customData?.dslId as string | undefined;
    if (dslId) {
      (el as any).id = dslId;
    }
  }

  return {
    primaryElement: container,
    allElements,
    bounds: {
      x,
      y,
      width: totalTableWidth,
      height: totalTableHeight,
    },
    columnWidths: colWidths,
    headerHeight,
    rowHeight,
    variant,
  };
}
