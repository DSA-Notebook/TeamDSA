/**
 * DSA Notebook — Compact Checkpoint State Mini-Preview
 *
 * Vector-crisp, lightweight DOM rendering of a captured DsaNotebookState
 * inside expanded step-by-step Checkpoint blocks. Supports arrays with
 * highlights & pointer tags, linked lists, stacks/queues, hashmaps, DP tables,
 * trees, graphs, call stacks, and variable chips.
 */

import React from "react";
import type {
  DsaHighlightStyle,
  DsaNotebookState,
  DsaPointer,
  DsaStructure,
} from "../../../server/dsa/dsaStateModel";

export interface CheckpointMiniPreviewProps {
  state: DsaNotebookState;
}

const HIGHLIGHT_COLORS: Record<
  DsaHighlightStyle,
  { bg: string; border: string; color: string }
> = {
  current: { bg: "#eff6ff", border: "#3b82f6", color: "#1d4ed8" },
  target: { bg: "#fffbeb", border: "#f59e0b", color: "#b45309" },
  found: { bg: "#ecfdf5", border: "#10b981", color: "#047857" },
  visited: { bg: "#f4f4f5", border: "#a1a1aa", color: "#52525b" },
  compare: { bg: "#f5f3ff", border: "#8b5cf6", color: "#6d28d9" },
  warning: { bg: "#fef2f2", border: "#ef4444", color: "#b91c1c" },
  eliminated: { bg: "#fafafa", border: "#e4e4e7", color: "#a1a1aa" },
  accent: { bg: "#ecfeff", border: "#06b6d4", color: "#0e7490" },
};

function fmtVal(val: unknown): string {
  if (val === null) return "null";
  if (typeof val === "string") return val.length > 8 ? `${val.slice(0, 7)}…` : val;
  return String(val);
}

function getHighlightForCell(
  state: DsaNotebookState,
  structId: string,
  index: number,
  elementId?: string,
): DsaHighlightStyle | null {
  for (const h of Object.values(state.highlights ?? {})) {
    if (h.structureId !== structId) continue;
    if (h.index === index || (elementId && h.elementId === elementId)) {
      return h.style;
    }
  }
  return null;
}

function getPointersByIndex(
  pointers: DsaPointer[],
  structId: string,
): Map<number, DsaPointer[]> {
  const map = new Map<number, DsaPointer[]>();
  for (const p of pointers) {
    if (p.targetStructureId !== structId || p.targetIndex === null || p.targetIndex === undefined) {
      continue;
    }
    const list = map.get(p.targetIndex) ?? [];
    list.push(p);
    map.set(p.targetIndex, list);
  }
  return map;
}

function renderStructure(
  struct: DsaStructure,
  state: DsaNotebookState,
  allPointers: DsaPointer[],
): React.ReactNode {
  const label = struct.label?.trim() || struct.id;

  if (struct.kind === "array") {
    const ptrMap = getPointersByIndex(allPointers, struct.id);
    const maxCells = 10;
    const shown = struct.elements.slice(0, maxCells);
    const overflow = struct.elements.length - shown.length;

    return (
      <div key={struct.id} className="nb-mp-struct">
        <div className="nb-mp-struct-label">{label}</div>
        <div className="nb-mp-array-row">
          {shown.map((el, idx) => {
            const hl = getHighlightForCell(state, struct.id, el.index ?? idx, el.elementId);
            const hlStyle = hl ? HIGHLIGHT_COLORS[hl] : undefined;
            const ptrs = ptrMap.get(el.index ?? idx) ?? [];
            return (
              <div key={el.elementId || idx} className="nb-mp-cell-col">
                <div className="nb-mp-ptr-slot">
                  {ptrs.map((p) => (
                    <span
                      key={p.id}
                      className="nb-mp-ptr-tag"
                      style={
                        p.color
                          ? { background: `${p.color}18`, borderColor: p.color, color: p.color }
                          : undefined
                      }
                    >
                      {p.name}
                    </span>
                  ))}
                </div>
                <div
                  data-highlight={hl}
                  className={`nb-mp-cell ${hl === "eliminated" ? "nb-mp-cell--elim" : ""}`}
                  style={
                    hlStyle
                      ? {
                          backgroundColor: hlStyle.bg,
                          borderColor: hlStyle.border,
                          color: hlStyle.color,
                        }
                      : undefined
                  }
                >
                  {fmtVal(el.value)}
                </div>
                <div className="nb-mp-idx">{el.index ?? idx}</div>
              </div>
            );
          })}
          {overflow > 0 && (
            <div className="nb-mp-overflow">+{overflow}</div>
          )}
        </div>
      </div>
    );
  }

  if (struct.kind === "linked_list") {
    const ptrMap = getPointersByIndex(allPointers, struct.id);
    const shown = struct.nodes.slice(0, 7);
    const overflow = struct.nodes.length - shown.length;
    const sep = struct.doubly ? "⇄" : "→";
    return (
      <div key={struct.id} className="nb-mp-struct">
        <div className="nb-mp-struct-label">{label}</div>
        <div className="nb-mp-list-row">
          {shown.map((n, idx) => {
            const hl = getHighlightForCell(state, struct.id, idx, n.nodeId);
            const hlStyle = hl ? HIGHLIGHT_COLORS[hl] : undefined;
            const ptrs = ptrMap.get(idx) ?? [];
            return (
              <React.Fragment key={n.nodeId}>
                <div className="nb-mp-cell-col">
                  <div className="nb-mp-ptr-slot">
                    {ptrs.map((p) => (
                      <span key={p.id} className="nb-mp-ptr-tag">
                        {p.name}
                      </span>
                    ))}
                  </div>
                  <div
                    data-highlight={hl}
                    className="nb-mp-cell nb-mp-cell--node"
                    style={
                      hlStyle
                        ? {
                            backgroundColor: hlStyle.bg,
                            borderColor: hlStyle.border,
                            color: hlStyle.color,
                          }
                        : undefined
                    }
                  >
                    {fmtVal(n.value)}
                  </div>
                </div>
                {idx < shown.length - 1 && (
                  <span className="nb-mp-arrow">{sep}</span>
                )}
              </React.Fragment>
            );
          })}
          <span className="nb-mp-arrow">{sep}</span>
          <span className="nb-mp-null">{overflow > 0 ? `+${overflow}` : "null"}</span>
        </div>
      </div>
    );
  }

  if (struct.kind === "hashmap") {
    const shown = struct.entries.slice(0, 6);
    const overflow = struct.entries.length - shown.length;
    return (
      <div key={struct.id} className="nb-mp-struct">
        <div className="nb-mp-struct-label">
          {label} ({struct.entries.length})
        </div>
        <div className="nb-mp-chip-row">
          {shown.length === 0 ? (
            <span className="nb-mp-empty">empty</span>
          ) : (
            shown.map((e) => (
              <span key={e.entryId} className="nb-mp-chip">
                {fmtVal(e.key)}
                {struct.variant === "map" ? `: ${fmtVal(e.value)}` : ""}
              </span>
            ))
          )}
          {overflow > 0 && <span className="nb-mp-overflow">+{overflow}</span>}
        </div>
      </div>
    );
  }

  if (struct.kind === "stack" || struct.kind === "queue") {
    const shown = struct.items.slice(0, 8);
    return (
      <div key={struct.id} className="nb-mp-struct">
        <div className="nb-mp-struct-label">
          {label} ({struct.kind})
        </div>
        <div className="nb-mp-chip-row">
          {shown.length === 0 ? (
            <span className="nb-mp-empty">empty</span>
          ) : (
            shown.map((it, idx) => (
              <span key={it.elementId || idx} className="nb-mp-chip">
                {fmtVal(it.value)}
              </span>
            ))
          )}
          {struct.items.length > shown.length && (
            <span className="nb-mp-overflow">+{struct.items.length - shown.length}</span>
          )}
        </div>
      </div>
    );
  }

  if (struct.kind === "dp_table") {
    return (
      <div key={struct.id} className="nb-mp-struct">
        <div className="nb-mp-struct-label">
          {label} ({struct.rows}×{struct.cols})
        </div>
        <div className="nb-mp-dp">
          {struct.cells.slice(0, 4).map((row, rIdx) => (
            <div key={rIdx} className="nb-mp-dp-row">
              {row.slice(0, 6).map((c, cIdx) => (
                <span key={cIdx} className="nb-mp-dp-cell">
                  {fmtVal(c.value)}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (struct.kind === "call_stack") {
    return (
      <div key={struct.id} className="nb-mp-struct">
        <div className="nb-mp-struct-label">
          {label} ({struct.frames.length})
        </div>
        <div className="nb-mp-chip-row">
          {struct.frames.slice(0, 4).map((f) => (
            <span key={f.frameId} className="nb-mp-chip">
              {f.fnName}({f.argsSummary})
            </span>
          ))}
        </div>
      </div>
    );
  }

  // Tree, Graph, Trie summary chip
  const nodeCount = Object.keys(struct.nodes).length;
  const extra =
    struct.kind === "graph" ? `, ${struct.edges.length} edges` : "";
  return (
    <div key={struct.id} className="nb-mp-struct">
      <div className="nb-mp-struct-label">
        {label} — {struct.kind} ({nodeCount} nodes{extra})
      </div>
    </div>
  );
}

export const CheckpointMiniPreview: React.FC<CheckpointMiniPreviewProps> = ({
  state,
}) => {
  const structures = Object.values(state.structures ?? {});
  const pointers = Object.values(state.pointers ?? {});
  const variables = Object.values(state.variables ?? {});
  const detachedPointers = pointers.filter(
    (p) => p.targetKind === "null" || !p.targetStructureId,
  );

  if (structures.length === 0 && variables.length === 0 && detachedPointers.length === 0) {
    return (
      <div className="nb-mp-empty-state">
        Empty canvas snapshot
      </div>
    );
  }

  return (
    <div className="nb-mini-preview" data-testid="nb-checkpoint-mini-preview">
      {structures.slice(0, 3).map((s) => renderStructure(s, state, pointers))}
      {structures.length > 3 && (
        <div className="nb-mp-overflow">
          +{structures.length - 3} more structure{structures.length - 3 === 1 ? "" : "s"}
        </div>
      )}
      {(variables.length > 0 || detachedPointers.length > 0) && (
        <div className="nb-mp-vars">
          {detachedPointers.map((p) => (
            <span key={p.id} className="nb-mp-var nb-mp-var--ptr">
              {p.name} = {p.targetKind === "null" ? "null" : fmtVal(p.resolvedValue)}
            </span>
          ))}
          {variables.slice(0, 6).map((v) => (
            <span key={v.name} className="nb-mp-var">
              {v.name} = {v.evaluationError ? "ERR" : fmtVal(v.value)}
            </span>
          ))}
          {variables.length > 6 && (
            <span className="nb-mp-overflow">+{variables.length - 6}</span>
          )}
        </div>
      )}
    </div>
  );
};
