import { normalizeColumns, normalizeRows } from "./types-and-helpers";
import type {
  TableColumn,
  TablePrimitiveProps,
  TablePrimitiveResult,
  TableRow,
  TableVariant,
} from "./types-and-helpers";
import { createTablePrimitive } from "./create-table";

// ============================================================================
// STRUCTURED TABLE EDITING & 12 TABLE VARIANT PRESETS
// ============================================================================

export function addTableRow(
  props: TablePrimitiveProps,
  row?: TableRow | (string | number)[],
  index?: number,
): TablePrimitiveProps {
  const columns = normalizeColumns(props.columns, props.rows);
  const rows = normalizeRows(props.rows, columns);
  const newRow: TableRow = row
    ? Array.isArray(row)
      ? { key: `row_${rows.length}`, values: row }
      : row
    : {
        key: `row_${rows.length}`,
        values: columns.map((_, idx) => (idx === 0 ? `Row ${rows.length + 1}` : "—")),
      };

  const nextRows = [...rows];
  if (typeof index === "number" && index >= 0 && index <= nextRows.length) {
    nextRows.splice(index, 0, newRow);
  } else {
    nextRows.push(newRow);
  }

  return { ...props, columns, rows: nextRows };
}

export function removeTableRow(
  props: TablePrimitiveProps,
  rowIndex: number,
): TablePrimitiveProps {
  const columns = normalizeColumns(props.columns, props.rows);
  const rows = normalizeRows(props.rows, columns);
  if (rowIndex < 0 || rowIndex >= rows.length) return props;
  const nextRows = rows.filter((_, idx) => idx !== rowIndex);
  return { ...props, columns, rows: nextRows };
}

export function addTableColumn(
  props: TablePrimitiveProps,
  column: string | TableColumn,
  defaultValue: string | number = "—",
  index?: number,
): TablePrimitiveProps {
  const columns = normalizeColumns(props.columns, props.rows);
  const rows = normalizeRows(props.rows, columns);
  const nextCol: TableColumn =
    typeof column === "string"
      ? { key: `col_${columns.length}`, title: column }
      : { ...column, key: column.key || `col_${columns.length}` };

  const insertAt =
    typeof index === "number" && index >= 0 && index <= columns.length
      ? index
      : columns.length;

  const nextColumns = [...columns];
  nextColumns.splice(insertAt, 0, nextCol);

  const nextRows = rows.map((r) => {
    const vals = [...r.values];
    vals.splice(insertAt, 0, defaultValue);
    return { ...r, values: vals };
  });

  return { ...props, columns: nextColumns, rows: nextRows };
}

export function removeTableColumn(
  props: TablePrimitiveProps,
  colIndex: number,
): TablePrimitiveProps {
  const columns = normalizeColumns(props.columns, props.rows);
  const rows = normalizeRows(props.rows, columns);
  if (columns.length <= 1 || colIndex < 0 || colIndex >= columns.length) {
    return props;
  }
  const nextColumns = columns.filter((_, idx) => idx !== colIndex);
  const nextRows = rows.map((r) => ({
    ...r,
    values: r.values.filter((_, idx) => idx !== colIndex),
  }));
  return { ...props, columns: nextColumns, rows: nextRows };
}

export function updateTableCell(
  props: TablePrimitiveProps,
  rowIndex: number,
  colIndex: number,
  value: string | number,
): TablePrimitiveProps {
  const columns = normalizeColumns(props.columns, props.rows);
  const rows = normalizeRows(props.rows, columns);
  if (
    rowIndex < 0 ||
    rowIndex >= rows.length ||
    colIndex < 0 ||
    colIndex >= columns.length
  ) {
    return props;
  }
  const nextRows = rows.map((r, rIdx) => {
    if (rIdx !== rowIndex) return r;
    const vals = [...r.values];
    vals[colIndex] = value;
    return { ...r, values: vals };
  });
  return { ...props, columns, rows: nextRows };
}

export function updateTableHeader(
  props: TablePrimitiveProps,
  colIndex: number,
  title: string,
): TablePrimitiveProps {
  const columns = normalizeColumns(props.columns, props.rows);
  if (colIndex < 0 || colIndex >= columns.length) return props;
  const nextColumns = columns.map((c, idx) =>
    idx === colIndex ? { ...c, title } : c,
  );
  return { ...props, columns: nextColumns };
}

export const TABLE_VARIANT_PRESETS: Record<
  TableVariant,
  Pick<TablePrimitiveProps, "tableName" | "columns" | "rows" | "textAlign">
> = {
  standard: {
    tableName: "Data Table",
    columns: ["ID", "Name", "Value"],
    rows: [
      ["1", "Item A", "100"],
      ["2", "Item B", "200"],
    ],
    textAlign: "left",
  },
  comparison: {
    tableName: "Comparison Table",
    columns: ["Feature", "Option A", "Option B"],
    rows: [
      ["Speed", "Fast", "Moderate"],
      ["Memory", "O(n)", "O(1)"],
    ],
    textAlign: "center",
  },
  matrix: {
    tableName: "Matrix Table",
    columns: ["", "Col 1", "Col 2", "Col 3"],
    rows: [
      ["Row 1", "1", "0", "0"],
      ["Row 2", "0", "1", "0"],
      ["Row 3", "0", "0", "1"],
    ],
    textAlign: "center",
  },
  decision: {
    tableName: "Decision Table",
    columns: ["Condition A", "Condition B", "Action"],
    rows: [
      ["True", "True", "Execute X"],
      ["True", "False", "Execute Y"],
      ["False", "—", "Skip"],
    ],
    textAlign: "center",
  },
  truth: {
    tableName: "Truth Table",
    columns: ["A", "B", "A AND B", "A OR B"],
    rows: [
      ["0", "0", "0", "0"],
      ["0", "1", "0", "1"],
      ["1", "0", "0", "1"],
      ["1", "1", "1", "1"],
    ],
    textAlign: "center",
  },
  frequency: {
    tableName: "Frequency Table",
    columns: ["Category", "Count", "Relative %"],
    rows: [
      ["Group A", "12", "40%"],
      ["Group B", "18", "60%"],
    ],
    textAlign: "center",
  },
  trace: {
    tableName: "Trace Table",
    columns: ["Step", "i", "sum", "Output"],
    rows: [
      ["1", "0", "0", "—"],
      ["2", "1", "1", "1"],
      ["3", "2", "3", "3"],
    ],
    textAlign: "left",
  },
  state_transition: {
    tableName: "State Transition Table",
    columns: ["Current State", "Input", "Next State", "Output"],
    rows: [
      ["IDLE", "start", "RUNNING", "ack"],
      ["RUNNING", "stop", "IDLE", "done"],
    ],
    textAlign: "center",
  },
  io: {
    tableName: "Input / Output Table",
    columns: ["Input (x)", "Process", "Output (y)"],
    rows: [
      ["2", "f(x) = x²", "4"],
      ["3", "f(x) = x²", "9"],
    ],
    textAlign: "center",
  },
  summary: {
    tableName: "Summary Table",
    columns: ["Metric", "Value", "Notes"],
    rows: [
      ["Total", "42", "Verified"],
      ["Average", "14.0", "Normal"],
    ],
    textAlign: "left",
  },
  ranking: {
    tableName: "Ranking Table",
    columns: ["Rank", "Candidate", "Score"],
    rows: [
      ["#1", "Alpha", "98.5"],
      ["#2", "Beta", "91.0"],
    ],
    textAlign: "left",
  },
  timeline: {
    tableName: "Timeline Table",
    columns: ["Phase", "Start", "End", "Milestone"],
    rows: [
      ["Phase 1", "T0", "T1", "Design"],
      ["Phase 2", "T1", "T2", "Build"],
    ],
    textAlign: "left",
  },
};

export function createPresetTable(
  variant: TableVariant,
  id: string,
  x: number,
  y: number,
  overrides: Partial<TablePrimitiveProps> = {},
): TablePrimitiveResult {
  const preset = TABLE_VARIANT_PRESETS[variant] || TABLE_VARIANT_PRESETS.standard;
  const definedOverrides: Partial<TablePrimitiveProps> = {};
  for (const [k, v] of Object.entries(overrides)) {
    if (v !== undefined) {
      (definedOverrides as any)[k] = v;
    }
  }
  return createTablePrimitive({
    id,
    x,
    y,
    variant,
    tableName: preset.tableName,
    columns: preset.columns,
    rows: preset.rows,
    textAlign: preset.textAlign,
    ...definedOverrides,
  });
}
