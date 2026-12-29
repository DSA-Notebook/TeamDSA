import React from "react";

import {
  addTableRow,
  removeTableRow,
  addTableColumn,
  removeTableColumn,
  updateTableCell,
  updateTableHeader,
  normalizeColumns,
  normalizeRows,
} from "../../ai/visual-primitives/table-primitive";
import {
  addChartDataPoint,
  removeChartDataPoint,
  updateChartDataPoint,
} from "../../ai/visual-primitives/chart-primitive";

import { btnStyle, inputStyle, labelStyle } from "./shared";
import type { SpecializedSectionEditorProps } from "./shared";

export const TableElementEditor: React.FC<SpecializedSectionEditorProps> = ({
  semanticId,
  displayName,
  props,
  commit,
}) => {
  const columns = normalizeColumns(props.columns, props.rows);
  const rows = normalizeRows(props.rows, columns);
  const tableProps: any = {
    id: semanticId,
    x: 0,
    y: 0,
    tableName: props.tableName || props.title || displayName,
    columns,
    rows,
    highlightRowIndex: props.highlightRowIndex,
    highlightColIndex: props.highlightColIndex,
    highlightCells: props.highlightCells,
  };

  return (
    <div className="sz-specialized-editor" data-testid="specialized-editor-table">
      <div style={{ fontSize: "11px", fontWeight: 700, color: "#0f172a", marginBottom: "8px" }}>
        Table Editor · {displayName}
      </div>
      <div style={{ marginBottom: "8px" }}>
        <label style={labelStyle}>Table Title</label>
        <input
          style={inputStyle}
          value={tableProps.tableName || ""}
          onChange={(e) => commit({ tableName: e.target.value, title: e.target.value })}
        />
      </div>
      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "8px" }}>
        <button
          type="button"
          style={btnStyle}
          onClick={() => {
            const next = addTableRow(tableProps, columns.map(() => "—"));
            commit({ columns: next.columns, rows: next.rows });
          }}
        >
          + Row
        </button>
        <button
          type="button"
          style={btnStyle}
          onClick={() => {
            if (rows.length > 1) {
              const next = removeTableRow(tableProps, rows.length - 1);
              commit({ columns: next.columns, rows: next.rows });
            }
          }}
        >
          - Row
        </button>
        <button
          type="button"
          style={btnStyle}
          onClick={() => {
            const next = addTableColumn(tableProps, `Col ${columns.length + 1}`, "—");
            commit({ columns: next.columns, rows: next.rows });
          }}
        >
          + Col
        </button>
        <button
          type="button"
          style={btnStyle}
          onClick={() => {
            if (columns.length > 1) {
              const next = removeTableColumn(tableProps, columns.length - 1);
              commit({ columns: next.columns, rows: next.rows });
            }
          }}
        >
          - Col
        </button>
      </div>

      <div style={{ display: "flex", gap: "6px", marginBottom: "8px" }}>
        <div style={{ flex: 1 }}>
          <label style={labelStyle}>Highlight Row</label>
          <input
            type="number"
            style={inputStyle}
            placeholder="None"
            value={props.highlightRowIndex ?? ""}
            onChange={(e) =>
              commit({
                highlightRowIndex: e.target.value === "" ? undefined : Number(e.target.value),
              })
            }
          />
        </div>
        <div style={{ flex: 1 }}>
          <label style={labelStyle}>Highlight Col</label>
          <input
            type="number"
            style={inputStyle}
            placeholder="None"
            value={props.highlightColIndex ?? ""}
            onChange={(e) =>
              commit({
                highlightColIndex: e.target.value === "" ? undefined : Number(e.target.value),
              })
            }
          />
        </div>
      </div>

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "10px" }}>
          <thead>
            <tr>
              {columns.map((col, cIdx) => (
                <th key={cIdx} style={{ padding: "2px" }}>
                  <input
                    style={{ ...inputStyle, fontWeight: 700, background: "#f1f5f9" }}
                    value={col.title}
                    onChange={(e) => {
                      const next = updateTableHeader(tableProps, cIdx, e.target.value);
                      commit({ columns: next.columns, rows: next.rows });
                    }}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.values.map((val, cIdx) => (
                  <td key={cIdx} style={{ padding: "2px" }}>
                    <input
                      style={inputStyle}
                      value={String(val ?? "")}
                      onChange={(e) => {
                        const next = updateTableCell(tableProps, rIdx, cIdx, e.target.value);
                        commit({ columns: next.columns, rows: next.rows });
                      }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
    
};

export const ChartElementEditor: React.FC<SpecializedSectionEditorProps> = ({
  semanticId,
  elementType,
  displayName,
  props,
  commit,
}) => {
  const categories: string[] = props.categories || ["Q1", "Q2", "Q3", "Q4"];
  const series: Array<{ id: string; name: string; values: any[] }> = props.series || [
    { id: "s1", name: "Series A", values: [25, 42, 38, 64] },
  ];
  const chartProps: any = {
    id: semanticId,
    x: 0,
    y: 0,
    chartType: props.chartType || elementType.replace(/^chart_/, ""),
    title: props.title || displayName,
    categories,
    series,
    xLabel: props.xLabel || "",
    yLabel: props.yLabel || "",
    unit: props.unit || "",
  };

  return (
    <div className="sz-specialized-editor" data-testid="specialized-editor-chart">
      <div style={{ fontSize: "11px", fontWeight: 700, color: "#0f172a", marginBottom: "8px" }}>
        Chart Editor · {displayName}
      </div>
      <div style={{ marginBottom: "6px" }}>
        <label style={labelStyle}>Title</label>
        <input
          style={inputStyle}
          value={chartProps.title}
          onChange={(e) => commit({ title: e.target.value })}
        />
      </div>
      <div style={{ display: "flex", gap: "6px", marginBottom: "8px" }}>
        <div style={{ flex: 1 }}>
          <label style={labelStyle}>X Label</label>
          <input
            style={inputStyle}
            value={chartProps.xLabel}
            onChange={(e) => commit({ xLabel: e.target.value })}
          />
        </div>
        <div style={{ flex: 1 }}>
          <label style={labelStyle}>Y Label</label>
          <input
            style={inputStyle}
            value={chartProps.yLabel}
            onChange={(e) => commit({ yLabel: e.target.value })}
          />
        </div>
        <div style={{ width: "60px" }}>
          <label style={labelStyle}>Unit</label>
          <input
            style={inputStyle}
            value={chartProps.unit}
            onChange={(e) => commit({ unit: e.target.value })}
          />
        </div>
      </div>
      <div style={{ display: "flex", gap: "6px", marginBottom: "8px" }}>
        <button
          type="button"
          style={btnStyle}
          onClick={() => {
            const vals: Record<string, number> = {};
            series.forEach((s) => {
              vals[s.id] = 20;
            });
            const next = addChartDataPoint(
              chartProps,
              `Item ${categories.length + 1}`,
              vals,
            );
            commit({ categories: next.categories, series: next.series });
          }}
        >
          + Data Point
        </button>
        <button
          type="button"
          style={btnStyle}
          onClick={() => {
            if (categories.length > 1) {
              const next = removeChartDataPoint(chartProps, categories.length - 1);
              commit({ categories: next.categories, series: next.series });
            }
          }}
        >
          - Data Point
        </button>
      </div>

      {series.map((s, sIdx) => (
        <div key={s.id} style={{ marginBottom: "8px", padding: "6px", background: "#f8fafc", borderRadius: "6px" }}>
          <input
            style={{ ...inputStyle, fontWeight: 600, marginBottom: "4px" }}
            value={s.name}
            onChange={(e) => {
              const nextSeries = series.map((item, idx) =>
                idx === sIdx ? { ...item, name: e.target.value } : item,
              );
              commit({ series: nextSeries });
            }}
          />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px" }}>
            {categories.map((cat, idx) => {
              const rawVal = s.values[idx];
              const numVal = typeof rawVal === "number" ? rawVal : rawVal?.y ?? 0;
              return (
                <div key={idx} style={{ display: "flex", gap: "4px", alignItems: "center" }}>
                  <input
                    style={{ ...inputStyle, width: "55%" }}
                    value={cat}
                    onChange={(e) => {
                      const nextCats = categories.map((c, ci) =>
                        ci === idx ? e.target.value : c,
                      );
                      commit({ categories: nextCats });
                    }}
                  />
                  <input
                    type="number"
                    style={{ ...inputStyle, width: "45%" }}
                    value={numVal}
                    onChange={(e) => {
                      const next = updateChartDataPoint(
                        chartProps,
                        s.id,
                        idx,
                        Number(e.target.value) || 0,
                      );
                      commit({ series: next.series });
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
    
};
