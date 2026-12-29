import React from "react";

import { btnStyle, inputStyle, labelStyle } from "./shared";
import type { SpecializedSectionEditorProps } from "./shared";

export const MathElementEditor: React.FC<SpecializedSectionEditorProps> = ({
  elementType,
  displayName,
  props,
  commit,
}) => {
  if (elementType === "math_formula") {
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-math-formula">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Formula Editor
        </div>
        <label style={labelStyle}>Title</label>
        <input
          style={{ ...inputStyle, marginBottom: "6px" }}
          value={props.title || ""}
          onChange={(e) => commit({ title: e.target.value })}
        />
        <label style={labelStyle}>Equation / Expression</label>
        <input
          style={inputStyle}
          value={props.formula || ""}
          onChange={(e) => commit({ formula: e.target.value })}
        />
      </div>
    );
  }

  if (elementType === "math_function_graph" || elementType === "math_coordinate_plane") {
    const fns: Array<{ kind: string; a?: number; b?: number; c?: number; label?: string }> =
      props.functions || [{ kind: "quadratic", a: 0.4, b: 0, c: -1, label: "f(x) = 0.4x² - 1" }];
    const fn0 = fns[0] || { kind: "linear", a: 1, b: 0, c: 0 };
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-math-graph">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Math Graph Editor · {displayName}
        </div>
        <label style={labelStyle}>Title</label>
        <input
          style={{ ...inputStyle, marginBottom: "6px" }}
          value={props.title || ""}
          onChange={(e) => commit({ title: e.target.value })}
        />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px", marginBottom: "6px" }}>
          <div>
            <label style={labelStyle}>xMin</label>
            <input
              type="number"
              style={inputStyle}
              value={props.xMin ?? -5}
              onChange={(e) => commit({ xMin: Number(e.target.value) })}
            />
          </div>
          <div>
            <label style={labelStyle}>xMax</label>
            <input
              type="number"
              style={inputStyle}
              value={props.xMax ?? 5}
              onChange={(e) => commit({ xMax: Number(e.target.value) })}
            />
          </div>
          <div>
            <label style={labelStyle}>yMin</label>
            <input
              type="number"
              style={inputStyle}
              value={props.yMin ?? -5}
              onChange={(e) => commit({ yMin: Number(e.target.value) })}
            />
          </div>
          <div>
            <label style={labelStyle}>yMax</label>
            <input
              type="number"
              style={inputStyle}
              value={props.yMax ?? 5}
              onChange={(e) => commit({ yMax: Number(e.target.value) })}
            />
          </div>
        </div>
        {elementType === "math_function_graph" && (
          <>
            <label style={labelStyle}>Function Kind</label>
            <select
              style={{ ...inputStyle, marginBottom: "6px" }}
              value={fn0.kind}
              onChange={(e) =>
                commit({ functions: [{ ...fn0, kind: e.target.value }] })
              }
            >
              <option value="linear">Linear (ax + b)</option>
              <option value="quadratic">Quadratic (ax² + bx + c)</option>
              <option value="polynomial">Cubic (ax³ + bx + c)</option>
              <option value="exponential">Exponential</option>
              <option value="logarithmic">Logarithmic</option>
              <option value="trigonometric">Trigonometric (sin)</option>
              <option value="piecewise">Piecewise</option>
            </select>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "4px" }}>
              <div>
                <label style={labelStyle}>a</label>
                <input
                  type="number"
                  step="0.2"
                  style={inputStyle}
                  value={fn0.a ?? 1}
                  onChange={(e) =>
                    commit({ functions: [{ ...fn0, a: Number(e.target.value) }] })
                  }
                />
              </div>
              <div>
                <label style={labelStyle}>b</label>
                <input
                  type="number"
                  step="0.5"
                  style={inputStyle}
                  value={fn0.b ?? 0}
                  onChange={(e) =>
                    commit({ functions: [{ ...fn0, b: Number(e.target.value) }] })
                  }
                />
              </div>
              <div>
                <label style={labelStyle}>c</label>
                <input
                  type="number"
                  step="0.5"
                  style={inputStyle}
                  value={fn0.c ?? 0}
                  onChange={(e) =>
                    commit({ functions: [{ ...fn0, c: Number(e.target.value) }] })
                  }
                />
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  if (elementType === "math_number_line" || elementType === "math_number_line_vertical") {
    const points: Array<{ value: number; label?: string }> = props.points || [];
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-math-numberline">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Number Line Editor
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "4px", marginBottom: "6px" }}>
          <div>
            <label style={labelStyle}>Min</label>
            <input
              type="number"
              style={inputStyle}
              value={props.min ?? -5}
              onChange={(e) => commit({ min: Number(e.target.value) })}
            />
          </div>
          <div>
            <label style={labelStyle}>Max</label>
            <input
              type="number"
              style={inputStyle}
              value={props.max ?? 5}
              onChange={(e) => commit({ max: Number(e.target.value) })}
            />
          </div>
          <div>
            <label style={labelStyle}>Step</label>
            <input
              type="number"
              step="0.5"
              style={inputStyle}
              value={props.step ?? 1}
              onChange={(e) => commit({ step: Math.max(0.1, Number(e.target.value) || 1) })}
            />
          </div>
        </div>
        <button
          type="button"
          style={{ ...btnStyle, marginBottom: "6px" }}
          onClick={() =>
            commit({ points: [...points, { value: 0, label: `P${points.length + 1}` }] })
          }
        >
          + Point
        </button>
        {points.map((pt, idx) => (
          <div key={idx} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
            <input
              style={inputStyle}
              value={pt.label || ""}
              onChange={(e) => {
                const next = points.map((p, i) =>
                  i === idx ? { ...p, label: e.target.value } : p,
                );
                commit({ points: next });
              }}
            />
            <input
              type="number"
              step="0.5"
              style={{ ...inputStyle, width: "70px" }}
              value={pt.value}
              onChange={(e) => {
                const next = points.map((p, i) =>
                  i === idx ? { ...p, value: Number(e.target.value) || 0 } : p,
                );
                commit({ points: next });
              }}
            />
          </div>
        ))}
      </div>
    );
  }

  if (elementType === "math_vector") {
    const vectors: Array<{ id: string; dx: number; dy: number; label?: string }> =
      props.vectors || [{ id: "v1", dx: 3, dy: 1, label: "u" }];
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-math-vector">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Vector Editor
        </div>
        <label style={labelStyle}>Operation</label>
        <select
          style={{ ...inputStyle, marginBottom: "6px" }}
          value={props.operation || "add"}
          onChange={(e) => commit({ operation: e.target.value })}
        >
          <option value="add">Vector Addition (Resultant)</option>
          <option value="subtract">Vector Subtraction</option>
          <option value="single">Individual Vectors</option>
        </select>
        {vectors.map((v, idx) => (
          <div key={v.id || idx} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
            <input
              style={inputStyle}
              value={v.label || `v${idx + 1}`}
              onChange={(e) =>
                commit({
                  vectors: vectors.map((item, i) =>
                    i === idx ? { ...item, label: e.target.value } : item,
                  ),
                })
              }
            />
            <input
              type="number"
              style={{ ...inputStyle, width: "54px" }}
              value={v.dx}
              onChange={(e) =>
                commit({
                  vectors: vectors.map((item, i) =>
                    i === idx ? { ...item, dx: Number(e.target.value) || 0 } : item,
                  ),
                })
              }
            />
            <input
              type="number"
              style={{ ...inputStyle, width: "54px" }}
              value={v.dy}
              onChange={(e) =>
                commit({
                  vectors: vectors.map((item, i) =>
                    i === idx ? { ...item, dy: Number(e.target.value) || 0 } : item,
                  ),
                })
              }
            />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="sz-specialized-editor" data-testid="specialized-editor-math-generic">
      <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
        Geometry Editor · {displayName}
      </div>
      <label style={labelStyle}>Label</label>
      <input
        style={{ ...inputStyle, marginBottom: "6px" }}
        value={props.label || ""}
        onChange={(e) => commit({ label: e.target.value })}
      />
      {elementType === "math_angle" && (
        <>
          <label style={labelStyle}>Angle (degrees)</label>
          <input
            type="number"
            style={inputStyle}
            value={props.angleDegrees ?? 45}
            onChange={(e) => commit({ angleDegrees: Number(e.target.value) || 45 })}
          />
        </>
      )}
    </div>
  );
    
};
