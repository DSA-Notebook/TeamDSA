import React from "react";

import { btnStyle, inputStyle, labelStyle } from "./shared";
import type { SpecializedSectionEditorProps } from "./shared";

export const ScienceElementEditor: React.FC<SpecializedSectionEditorProps> = ({
  elementType,
  displayName,
  props,
  commit,
}) => {
  if (elementType === "science_molecule") {
    const atoms: Array<{ id: string; symbol: string; dx?: number; dy?: number }> =
      props.atoms || [
        { id: "o", symbol: "O", dx: 120, dy: 64 },
        { id: "h1", symbol: "H", dx: 48, dy: 128 },
        { id: "h2", symbol: "H", dx: 192, dy: 128 },
      ];
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-science-molecule">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Molecule Editor
        </div>
        <label style={labelStyle}>Title</label>
        <input
          style={{ ...inputStyle, marginBottom: "6px" }}
          value={props.title || "Molecule (H₂O)"}
          onChange={(e) => commit({ title: e.target.value })}
        />
        <button
          type="button"
          style={{ ...btnStyle, marginBottom: "6px" }}
          onClick={() =>
            commit({
              atoms: [
                ...atoms,
                {
                  id: `a${atoms.length + 1}`,
                  symbol: "C",
                  dx: 60 + atoms.length * 48,
                  dy: 96,
                },
              ],
            })
          }
        >
          + Atom
        </button>
        {atoms.map((a, idx) => (
          <div key={a.id} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
            <input
              style={inputStyle}
              value={a.symbol}
              onChange={(e) =>
                commit({
                  atoms: atoms.map((item, i) =>
                    i === idx ? { ...item, symbol: e.target.value } : item,
                  ),
                })
              }
            />
            {atoms.length > 1 && (
              <button
                type="button"
                style={btnStyle}
                onClick={() => commit({ atoms: atoms.filter((_, i) => i !== idx) })}
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>
    );
  }

  if (elementType === "science_physics_forces") {
    const forces: Array<{
      id?: string;
      label: string;
      dx: number;
      dy: number;
      kind?: "force" | "velocity" | "acceleration";
    }> = props.forces || [
      { id: "f1", label: "N", dx: 0, dy: -80, kind: "force" },
      { id: "f2", label: "mg", dx: 0, dy: 80, kind: "force" },
      { id: "f3", label: "F_app", dx: 95, dy: 0, kind: "force" },
      { id: "f4", label: "v", dx: 70, dy: -36, kind: "velocity" },
    ];
    const energyLevels: Array<{
      label: string;
      value: number;
      max?: number;
      color?: string;
    }> = props.energyLevels || [];
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-science-physics">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Physics Forces Editor
        </div>
        <label style={labelStyle}>Title</label>
        <input
          style={{ ...inputStyle, marginBottom: "6px" }}
          value={props.title ?? "Free-Body Diagram"}
          onChange={(e) => commit({ title: e.target.value })}
        />
        <label style={labelStyle}>Body Label</label>
        <input
          style={{ ...inputStyle, marginBottom: "8px" }}
          value={props.bodyLabel ?? "m"}
          onChange={(e) => commit({ bodyLabel: e.target.value })}
        />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
          <span style={{ fontSize: "10px", fontWeight: 700, opacity: 0.75 }}>Vectors ({forces.length})</span>
          <button
            type="button"
            style={btnStyle}
            onClick={() =>
              commit({
                forces: [
                  ...forces,
                  {
                    id: `f${forces.length + 1}_${Date.now().toString(36).slice(-3)}`,
                    label: `F${forces.length + 1}`,
                    dx: 60,
                    dy: 0,
                    kind: "force",
                  },
                ],
              })
            }
          >
            + Vector
          </button>
        </div>
        {forces.map((f, idx) => {
          const mag = Math.hypot(f.dx || 0, f.dy || 0).toFixed(1);
          const deg = Math.round((Math.atan2(-(f.dy || 0), f.dx || 0) * 180) / Math.PI);
          return (
            <div
              key={f.id || idx}
              style={{
                border: "1px solid rgba(148,163,184,0.25)",
                borderRadius: "6px",
                padding: "6px",
                marginBottom: "6px",
              }}
            >
              <div style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
                <input
                  style={inputStyle}
                  aria-label={`Force ${idx + 1} label`}
                  value={f.label}
                  onChange={(e) =>
                    commit({
                      forces: forces.map((item, i) =>
                        i === idx ? { ...item, label: e.target.value } : item,
                      ),
                    })
                  }
                />
                <select
                  style={inputStyle}
                  aria-label={`Force ${idx + 1} kind`}
                  value={f.kind || "force"}
                  onChange={(e) =>
                    commit({
                      forces: forces.map((item, i) =>
                        i === idx
                          ? { ...item, kind: e.target.value as "force" | "velocity" | "acceleration" }
                          : item,
                      ),
                    })
                  }
                >
                  <option value="force">Force</option>
                  <option value="velocity">Velocity</option>
                  <option value="acceleration">Acceleration</option>
                </select>
                <button
                  type="button"
                  style={btnStyle}
                  aria-label={`Remove force ${idx + 1}`}
                  onClick={() => commit({ forces: forces.filter((_, i) => i !== idx) })}
                >
                  ×
                </button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px", marginBottom: "3px" }}>
                <div>
                  <label style={labelStyle}>dx</label>
                  <input
                    type="number"
                    step="10"
                    style={inputStyle}
                    aria-label={`Force ${idx + 1} dx`}
                    value={f.dx}
                    onChange={(e) =>
                      commit({
                        forces: forces.map((item, i) =>
                          i === idx ? { ...item, dx: Number(e.target.value) || 0 } : item,
                        ),
                      })
                    }
                  />
                </div>
                <div>
                  <label style={labelStyle}>dy</label>
                  <input
                    type="number"
                    step="10"
                    style={inputStyle}
                    aria-label={`Force ${idx + 1} dy`}
                    value={f.dy}
                    onChange={(e) =>
                      commit({
                        forces: forces.map((item, i) =>
                          i === idx ? { ...item, dy: Number(e.target.value) || 0 } : item,
                        ),
                      })
                    }
                  />
                </div>
              </div>
              <div style={{ fontSize: "10px", opacity: 0.7 }}>
                |v| = {mag} · angle = {deg}°
              </div>
            </div>
          );
        })}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "6px", marginBottom: "4px" }}>
          <span style={{ fontSize: "10px", fontWeight: 700, opacity: 0.75 }}>Energy Bars ({energyLevels.length})</span>
          <button
            type="button"
            style={btnStyle}
            onClick={() =>
              commit({
                energyLevels: [
                  ...energyLevels,
                  { label: `E${energyLevels.length + 1}`, value: 50, max: 100 },
                ],
              })
            }
          >
            + Energy
          </button>
        </div>
        {energyLevels.map((lvl, idx) => (
          <div key={idx} style={{ display: "flex", gap: "4px", marginBottom: "4px", alignItems: "center" }}>
            <input
              style={inputStyle}
              aria-label={`Energy ${idx + 1} label`}
              value={lvl.label}
              onChange={(e) =>
                commit({
                  energyLevels: energyLevels.map((item, i) =>
                    i === idx ? { ...item, label: e.target.value } : item,
                  ),
                })
              }
            />
            <input
              type="number"
              style={{ ...inputStyle, width: "60px" }}
              aria-label={`Energy ${idx + 1} value`}
              value={lvl.value}
              onChange={(e) =>
                commit({
                  energyLevels: energyLevels.map((item, i) =>
                    i === idx ? { ...item, value: Number(e.target.value) || 0 } : item,
                  ),
                })
              }
            />
            <input
              type="number"
              min="1"
              style={{ ...inputStyle, width: "60px" }}
              aria-label={`Energy ${idx + 1} max`}
              value={lvl.max ?? 100}
              onChange={(e) =>
                commit({
                  energyLevels: energyLevels.map((item, i) =>
                    i === idx ? { ...item, max: Math.max(1, Number(e.target.value) || 100) } : item,
                  ),
                })
              }
            />
            <button
              type="button"
              style={btnStyle}
              aria-label={`Remove energy ${idx + 1}`}
              onClick={() => commit({ energyLevels: energyLevels.filter((_, i) => i !== idx) })}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    );
  }

  if (elementType === "science_circuit") {
    const CIRCUIT_KINDS = [
      "battery",
      "voltage_source",
      "resistor",
      "capacitor",
      "inductor",
      "switch",
      "led",
      "ammeter",
      "voltmeter",
      "ground",
    ] as const;
    type CircuitKind = (typeof CIRCUIT_KINDS)[number];
    const components: Array<{
      id: string;
      kind: CircuitKind;
      label?: string;
      dx?: number;
      dy?: number;
    }> = props.components || [
      { id: "bat", kind: "battery", label: "9V", dx: 40, dy: 90 },
      { id: "r1", kind: "resistor", label: "R1 100Ω", dx: 180, dy: 40 },
      { id: "led1", kind: "led", label: "LED", dx: 300, dy: 90 },
    ];
    const wires: Array<{ from: string; to: string; label?: string }> =
      props.wires || [
        { from: "bat", to: "r1", label: "I" },
        { from: "r1", to: "led1" },
        { from: "led1", to: "bat" },
      ];
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-science-circuit">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Circuit Diagram Editor
        </div>
        <label style={labelStyle}>Title</label>
        <input
          style={{ ...inputStyle, marginBottom: "8px" }}
          value={props.title ?? "Series Circuit"}
          onChange={(e) => commit({ title: e.target.value })}
        />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
          <span style={{ fontSize: "10px", fontWeight: 700, opacity: 0.75 }}>Components ({components.length})</span>
          <button
            type="button"
            style={btnStyle}
            onClick={() => {
              const nextId = `c${components.length + 1}_${Date.now().toString(36).slice(-3)}`;
              commit({
                components: [
                  ...components,
                  {
                    id: nextId,
                    kind: "resistor",
                    label: `R${components.length + 1}`,
                    dx: 40 + (components.length % 4) * 110,
                    dy: components.length % 2 === 0 ? 40 : 120,
                  },
                ],
              });
            }}
          >
            + Component
          </button>
        </div>
        {components.map((comp, idx) => (
          <div
            key={comp.id}
            style={{
              border: "1px solid rgba(148,163,184,0.25)",
              borderRadius: "6px",
              padding: "6px",
              marginBottom: "6px",
            }}
          >
            <div style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
              <select
                style={inputStyle}
                aria-label={`Component ${idx + 1} kind`}
                value={comp.kind}
                onChange={(e) =>
                  commit({
                    components: components.map((item, i) =>
                      i === idx ? { ...item, kind: e.target.value as CircuitKind } : item,
                    ),
                  })
                }
              >
                {CIRCUIT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
              <input
                style={inputStyle}
                aria-label={`Component ${idx + 1} label`}
                value={comp.label ?? comp.kind}
                onChange={(e) =>
                  commit({
                    components: components.map((item, i) =>
                      i === idx ? { ...item, label: e.target.value } : item,
                    ),
                  })
                }
              />
              {components.length > 1 && (
                <button
                  type="button"
                  style={btnStyle}
                  aria-label={`Remove component ${idx + 1}`}
                  onClick={() => {
                    const nextComponents = components.filter((_, i) => i !== idx);
                    const nextWires = wires.filter(
                      (w) => w.from !== comp.id && w.to !== comp.id,
                    );
                    commit({ components: nextComponents, wires: nextWires });
                  }}
                >
                  ×
                </button>
              )}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px" }}>
              <div>
                <label style={labelStyle}>dx</label>
                <input
                  type="number"
                  step="20"
                  style={inputStyle}
                  aria-label={`Component ${idx + 1} dx`}
                  value={comp.dx ?? 40}
                  onChange={(e) =>
                    commit({
                      components: components.map((item, i) =>
                        i === idx ? { ...item, dx: Number(e.target.value) || 0 } : item,
                      ),
                    })
                  }
                />
              </div>
              <div>
                <label style={labelStyle}>dy</label>
                <input
                  type="number"
                  step="20"
                  style={inputStyle}
                  aria-label={`Component ${idx + 1} dy`}
                  value={comp.dy ?? 40}
                  onChange={(e) =>
                    commit({
                      components: components.map((item, i) =>
                        i === idx ? { ...item, dy: Number(e.target.value) || 0 } : item,
                      ),
                    })
                  }
                />
              </div>
            </div>
          </div>
        ))}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "6px", marginBottom: "4px" }}>
          <span style={{ fontSize: "10px", fontWeight: 700, opacity: 0.75 }}>Wires ({wires.length})</span>
          {components.length >= 2 && (
            <button
              type="button"
              style={btnStyle}
              onClick={() =>
                commit({
                  wires: [
                    ...wires,
                    {
                      from: components[0].id,
                      to: components[1].id,
                      label: "",
                    },
                  ],
                })
              }
            >
              + Wire
            </button>
          )}
        </div>
        {wires.map((w, idx) => (
          <div key={idx} style={{ display: "flex", gap: "4px", marginBottom: "4px", alignItems: "center" }}>
            <select
              style={inputStyle}
              aria-label={`Wire ${idx + 1} from`}
              value={w.from}
              onChange={(e) =>
                commit({
                  wires: wires.map((item, i) =>
                    i === idx ? { ...item, from: e.target.value } : item,
                  ),
                })
              }
            >
              {components.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label || c.id}
                </option>
              ))}
            </select>
            <select
              style={inputStyle}
              aria-label={`Wire ${idx + 1} to`}
              value={w.to}
              onChange={(e) =>
                commit({
                  wires: wires.map((item, i) =>
                    i === idx ? { ...item, to: e.target.value } : item,
                  ),
                })
              }
            >
              {components.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label || c.id}
                </option>
              ))}
            </select>
            <input
              style={{ ...inputStyle, width: "54px" }}
              placeholder="Label"
              aria-label={`Wire ${idx + 1} label`}
              value={w.label || ""}
              onChange={(e) =>
                commit({
                  wires: wires.map((item, i) =>
                    i === idx ? { ...item, label: e.target.value } : item,
                  ),
                })
              }
            />
            <button
              type="button"
              style={btnStyle}
              aria-label={`Remove wire ${idx + 1}`}
              onClick={() => commit({ wires: wires.filter((_, i) => i !== idx) })}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    );
  }

  if (elementType === "science_bio_cell") {
    const BIO_KINDS = [
      "cell",
      "nucleus",
      "mitochondria",
      "membrane",
      "dna_helix",
      "enzyme_substrate",
    ] as const;
    type BioKind = (typeof BIO_KINDS)[number];
    const labels: string[] = props.labels || [
      "Nucleus",
      "Mitochondria",
      "Cytoplasm",
    ];
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-science-bio">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Biological Structure Editor
        </div>
        <label style={labelStyle}>Title</label>
        <input
          style={{ ...inputStyle, marginBottom: "6px" }}
          value={props.title ?? "Eukaryotic Cell"}
          onChange={(e) => commit({ title: e.target.value })}
        />
        <label style={labelStyle}>Structure Kind</label>
        <select
          style={{ ...inputStyle, marginBottom: "8px" }}
          aria-label="Structure Kind"
          value={props.kind || "cell"}
          onChange={(e) => commit({ kind: e.target.value as BioKind })}
        >
          {BIO_KINDS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
          <span style={{ fontSize: "10px", fontWeight: 700, opacity: 0.75 }}>Organelle Labels ({labels.length})</span>
          <button
            type="button"
            style={btnStyle}
            onClick={() =>
              commit({
                labels: [...labels, `Structure ${labels.length + 1}`],
              })
            }
          >
            + Label
          </button>
        </div>
        {labels.map((lbl, idx) => (
          <div key={idx} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
            <input
              style={inputStyle}
              aria-label={`Organelle ${idx + 1}`}
              value={lbl}
              onChange={(e) =>
                commit({
                  labels: labels.map((item, i) => (i === idx ? e.target.value : item)),
                })
              }
            />
            <button
              type="button"
              style={btnStyle}
              aria-label={`Remove organelle ${idx + 1}`}
              onClick={() => commit({ labels: labels.filter((_, i) => i !== idx) })}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="sz-specialized-editor" data-testid="specialized-editor-science">
      <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
        Science Editor · {displayName}
      </div>
      <label style={labelStyle}>Title</label>
      <input
        style={inputStyle}
        value={props.title || displayName}
        onChange={(e) => commit({ title: e.target.value })}
      />
    </div>
  );
    
};
