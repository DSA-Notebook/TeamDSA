/**
 * Universal Table Visual Primitive — Cognora
 *
 * First-class compound visual primitive representing structured tabular data,
 * relational schemas, database result sets, matrices, and records.
 *
 * Guarantees:
 * 1. Single authoritative bounding box enclosing all headers, rows, and cells.
 * 2. Deterministic, collision-free sub-IDs for every child element:
 *    - Container: `${tableId}`
 *    - Title: `${tableId}__title`
 *    - Column Header: `${tableId}__col_${c}`
 *    - Row Highlight: `${tableId}__row_bg_${r}`
 *    - Row Divider: `${tableId}__row_line_${r}`
 *    - Cell: `${tableId}__cell_${r}_${c}`
 * 3. Geometry calculated strictly top-down:
 *    Parent position & bounds -> Column widths -> Cell coordinates.
 * 4. Text measurement prevents clipping, text overflow, or unnatural wrapping.
 */

export {
  normalizeColumns,
  normalizeRows,
  computeTableColumnWidths,
} from "./table/types-and-helpers";
export type {
  TableVariant,
  TableCellHighlight,
  TableColumn,
  TableRow,
  TablePrimitiveProps,
  TablePrimitiveResult,
} from "./table/types-and-helpers";

export { createTablePrimitive } from "./table/create-table";

export { updateTablePrimitive } from "./table/update-table";

export {
  addTableRow,
  removeTableRow,
  addTableColumn,
  removeTableColumn,
  updateTableCell,
  updateTableHeader,
  TABLE_VARIANT_PRESETS,
  createPresetTable,
} from "./table/editing-and-presets";
