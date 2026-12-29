/**
 * Text wrapping, measurement, adaptive annotation sizing, and table bounds calculation.
 */

import type { SemanticEntity } from "../scene-graph";
import type { LayoutBounds, TextMeasurement } from "./types";

/**
 * Wraps text into lines with word boundaries respecting maxCharsPerLine.
 */
export function wrapText(text: string, maxCharsPerLine = 36): string[] {
  if (!text) {
    return [];
  }
  const rawLines = text.split("\n");
  const result: string[] = [];

  for (const rawLine of rawLines) {
    if (rawLine.length <= maxCharsPerLine) {
      result.push(rawLine);
      continue;
    }
    const words = rawLine.split(" ");
    let currentLine = "";

    for (const word of words) {
      if (!currentLine) {
        currentLine = word;
      } else if (currentLine.length + 1 + word.length <= maxCharsPerLine) {
        currentLine += ` ${word}`;
      } else {
        result.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) {
      result.push(currentLine);
    }
  }

  return result;
}

/**
 * Estimates text dimensions based on font size and character width.
 */
export function measureTextBounds(
  text: string,
  fontSize = 14,
  maxCharWidth = 36,
): TextMeasurement {
  const lines = wrapText(text, maxCharWidth);
  const approxCharWidth = fontSize * 0.58;
  const lineHeight = Math.round(fontSize * 1.35);

  let maxLineWidth = 0;
  for (const line of lines) {
    const lineW = Math.round(line.length * approxCharWidth);
    if (lineW > maxLineWidth) {
      maxLineWidth = lineW;
    }
  }

  return {
    width: Math.max(60, maxLineWidth),
    height: Math.max(lineHeight, lines.length * lineHeight),
    lines,
    lineHeight,
  };
}

/**
 * Computes content-aware bounds for annotations / callouts so text never overflows.
 */
export function computeAdaptiveAnnotationBounds(
  text: string,
  title?: string,
  fontSize = 14,
): LayoutBounds {
  const textMeasurement = measureTextBounds(text, fontSize, 40);
  const titleMeasurement = title
    ? measureTextBounds(title, fontSize + 2, 35)
    : null;

  const hPadding = 24; // 12px on each side
  const vPadding = 20; // 10px on top and bottom

  const contentWidth = Math.max(
    textMeasurement.width,
    titleMeasurement ? titleMeasurement.width : 0,
  );
  const contentHeight =
    textMeasurement.height +
    (titleMeasurement ? titleMeasurement.height + 6 : 0);

  return {
    x: 0,
    y: 0,
    width: Math.min(380, Math.max(120, contentWidth + hPadding)),
    height: Math.max(48, contentHeight + vPadding),
  };
}

/**
 * Computes deterministic, content-aware bounds for a Table entity based on its
 * columns, rows, and cell text measurements so no clipping or wrapping occurs.
 */
export function computeTableEntityBounds(entity: SemanticEntity): LayoutBounds {
  const rawCols = entity.properties?.columns as any[] | undefined;
  const rawRows = entity.properties?.rows as any[] | undefined;
  const tableName = (entity.properties?.tableName as string) || entity.label;

  let colCount = 2;
  const colTitles: string[] = [];
  if (Array.isArray(rawCols) && rawCols.length > 0) {
    colCount = rawCols.length;
    for (const c of rawCols) {
      colTitles.push(typeof c === "string" ? c : c.title || c.key || "");
    }
  } else if (Array.isArray(rawRows) && rawRows.length > 0) {
    const first = rawRows[0];
    if (
      first &&
      typeof first === "object" &&
      !Array.isArray(first) &&
      !("values" in first)
    ) {
      const keys = Object.keys(first);
      colCount = keys.length;
      colTitles.push(...keys);
    } else if (Array.isArray(first)) {
      colCount = first.length;
    } else if (
      first &&
      typeof first === "object" &&
      "values" in first &&
      Array.isArray(first.values)
    ) {
      colCount = first.values.length;
    }
  }

  const rowCount = Array.isArray(rawRows) ? rawRows.length : 0;
  let totalW = 0;
  for (let c = 0; c < colCount; c++) {
    const title = colTitles[c] || `Col ${c + 1}`;
    let maxCellW = measureTextBounds(title, 12, 20).width;
    if (Array.isArray(rawRows)) {
      for (const r of rawRows) {
        let val = "";
        if (Array.isArray(r)) {
          val = String(r[c] ?? "");
        } else if (
          r &&
          typeof r === "object" &&
          "values" in r &&
          Array.isArray(r.values)
        ) {
          val = String(r.values[c] ?? "");
        } else if (r && typeof r === "object") {
          val = String(
            (r as any)[title] ?? (r as any)[Object.keys(r)[c]] ?? "",
          );
        }
        if (val) {
          const w = measureTextBounds(val, 12, 20).width;
          if (w > maxCellW) {
            maxCellW = w;
          }
        }
      }
    }
    totalW += Math.max(72, Math.min(260, Math.round(maxCellW + 24)));
  }

  const hasTitle = Boolean(tableName && tableName.trim().length > 0);
  const titleHeight = hasTitle ? 30 : 0;
  const headerHeight = 32;
  const rowHeight = 30;
  const totalH = titleHeight + headerHeight + Math.max(1, rowCount) * rowHeight;

  return {
    x: 0,
    y: 0,
    width: Math.max(160, totalW),
    height: Math.max(70, totalH),
  };
}
