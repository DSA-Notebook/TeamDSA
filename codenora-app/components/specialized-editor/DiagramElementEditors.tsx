import React from "react";

import {
  addMindMapBranch,
  removeMindMapBranch,
  toggleMindMapNodeCollapse,
} from "../../ai/visual-primitives/structured-diagrams";
import {
  addTimelineItem,
  removeTimelineItem,
} from "../../ai/visual-primitives/timeline-primitive";

import { btnStyle, inputStyle, labelStyle } from "./shared";
import type { SpecializedSectionEditorProps } from "./shared";

export const MindMapElementEditor: React.FC<SpecializedSectionEditorProps> = ({
  semanticId,
  elementType,
  props,
  commit,
}) => {
  const nodes: Array<{ id: string; label: string; parentId?: string; collapsed?: boolean }> =
    props.nodes || [{ id: "root", label: "Central Concept" }];
  const isMindMap = elementType.startsWith("mind_map_");
  return (
    <div className="sz-specialized-editor" data-testid="specialized-editor-mindmap">
      <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
        {isMindMap ? "Mind Map" : "Hierarchy"} Editor
      </div>
      <button
        type="button"
        style={{ ...btnStyle, marginBottom: "6px" }}
        onClick={() => {
          const rootId = nodes[0]?.id || "root";
          const next = addMindMapBranch(
            { id: semanticId, x: 0, y: 0, nodes },
            { id: `n_${Date.now().toString(36)}`, label: `Node ${nodes.length + 1}`, parentId: rootId },
          );
          commit({ nodes: next.nodes });
        }}
      >
        + Add Branch
      </button>
      {nodes.map((n, idx) => (
        <div key={n.id} style={{ display: "flex", gap: "4px", marginBottom: "4px", alignItems: "center" }}>
          <input
            style={inputStyle}
            value={n.label}
            onChange={(e) =>
              commit({
                nodes: nodes.map((item, i) =>
                  i === idx ? { ...item, label: e.target.value } : item,
                ),
              })
            }
          />
          <button
            type="button"
            style={btnStyle}
            title={n.collapsed ? "Expand" : "Collapse"}
            onClick={() => {
              const next = toggleMindMapNodeCollapse(
                { id: semanticId, x: 0, y: 0, nodes },
                n.id,
              );
              commit({ nodes: next.nodes });
            }}
          >
            {n.collapsed ? "+" : "−"}
          </button>
          {idx > 0 && (
            <button
              type="button"
              style={btnStyle}
              onClick={() => {
                const next = removeMindMapBranch(
                  { id: semanticId, x: 0, y: 0, nodes },
                  n.id,
                );
                commit({ nodes: next.nodes });
              }}
            >
              ×
            </button>
          )}
        </div>
      ))}
    </div>
  );
    
};

export const TimelineElementEditor: React.FC<SpecializedSectionEditorProps> = ({
  semanticId,
  elementType,
  displayName,
  props,
  commit,
}) => {
  const items: Array<{ id?: string; timeLabel?: string; label: string; status?: any }> =
    props.items || [
      { id: "t1", timeLabel: "Phase 1", label: "Init", status: "completed" },
      { id: "t2", timeLabel: "Phase 2", label: "Process", status: "active" },
    ];
  return (
    <div className="sz-specialized-editor" data-testid="specialized-editor-timeline">
      <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
        Timeline Editor · {displayName}
      </div>
      <label style={labelStyle}>Title</label>
      <input
        style={{ ...inputStyle, marginBottom: "6px" }}
        value={props.title || ""}
        onChange={(e) => commit({ title: e.target.value })}
      />
      {elementType === "timeline_progress" && (
        <div style={{ marginBottom: "6px" }}>
          <label style={labelStyle}>Progress (%)</label>
          <input
            type="number"
            min={0}
            max={100}
            style={inputStyle}
            value={props.progress ?? 65}
            onChange={(e) => commit({ progress: Number(e.target.value) || 0 })}
          />
        </div>
      )}
      <button
        type="button"
        style={{ ...btnStyle, marginBottom: "6px" }}
        onClick={() => {
          const next = addTimelineItem(
            { id: semanticId, x: 0, y: 0, items },
            {
              id: `t_${items.length + 1}`,
              timeLabel: `Phase ${items.length + 1}`,
              label: "New Event",
              status: "upcoming",
            },
          );
          commit({ items: next.items });
        }}
      >
        + Event
      </button>
      {items.map((it, idx) => (
        <div key={it.id || idx} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
          <input
            style={{ ...inputStyle, width: "40%" }}
            value={it.timeLabel || ""}
            onChange={(e) =>
              commit({
                items: items.map((item, i) =>
                  i === idx ? { ...item, timeLabel: e.target.value } : item,
                ),
              })
            }
          />
          <input
            style={{ ...inputStyle, width: "45%" }}
            value={it.label}
            onChange={(e) =>
              commit({
                items: items.map((item, i) =>
                  i === idx ? { ...item, label: e.target.value } : item,
                ),
              })
            }
          />
          {items.length > 1 && (
            <button
              type="button"
              style={btnStyle}
              onClick={() => {
                const next = removeTimelineItem(
                  { id: semanticId, x: 0, y: 0, items },
                  idx,
                );
                commit({ items: next.items });
              }}
            >
              ×
            </button>
          )}
        </div>
      ))}
    </div>
  );
    
};

export const SwimlaneElementEditor: React.FC<SpecializedSectionEditorProps> = ({
  props,
  commit,
}) => {
  const lanes: string[] = props.lanes || ["Lane 1", "Lane 2", "Lane 3"];
  return (
    <div className="sz-specialized-editor" data-testid="specialized-editor-swimlane">
      <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
        Swimlane Editor
      </div>
      <label style={labelStyle}>Title</label>
      <input
        style={{ ...inputStyle, marginBottom: "6px" }}
        value={props.title || ""}
        onChange={(e) => commit({ title: e.target.value })}
      />
      <button
        type="button"
        style={{ ...btnStyle, marginBottom: "6px" }}
        onClick={() => commit({ lanes: [...lanes, `Lane ${lanes.length + 1}`] })}
      >
        + Lane
      </button>
      {lanes.map((ln, idx) => (
        <div key={idx} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
          <input
            style={inputStyle}
            value={ln}
            onChange={(e) =>
              commit({
                lanes: lanes.map((l, i) => (i === idx ? e.target.value : l)),
              })
            }
          />
          {lanes.length > 1 && (
            <button
              type="button"
              style={btnStyle}
              onClick={() => commit({ lanes: lanes.filter((_, i) => i !== idx) })}
            >
              ×
            </button>
          )}
        </div>
      ))}
    </div>
  );
    
};

export const ComparisonDecisionElementEditor: React.FC<SpecializedSectionEditorProps> = ({
  elementType,
  props,
  commit,
}) => {
  if (elementType === "comparison_side_by_side") {
    const leftItems: string[] = props.leftItems || ["Feature A1", "Feature A2"];
    const rightItems: string[] = props.rightItems || ["Feature B1", "Feature B2"];
    return (
      <div className="sz-specialized-editor" data-testid="specialized-editor-comparison">
        <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
          Comparison Editor
        </div>
        <label style={labelStyle}>Title</label>
        <input
          style={{ ...inputStyle, marginBottom: "6px" }}
          value={props.title || ""}
          onChange={(e) => commit({ title: e.target.value })}
        />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
          <div>
            <label style={labelStyle}>Left Title</label>
            <input
              style={{ ...inputStyle, marginBottom: "4px" }}
              value={props.leftTitle || ""}
              onChange={(e) => commit({ leftTitle: e.target.value })}
            />
            {leftItems.map((it, i) => (
              <input
                key={i}
                style={{ ...inputStyle, marginBottom: "3px" }}
                value={it}
                onChange={(e) =>
                  commit({
                    leftItems: leftItems.map((v, idx) =>
                      idx === i ? e.target.value : v,
                    ),
                  })
                }
              />
            ))}
          </div>
          <div>
            <label style={labelStyle}>Right Title</label>
            <input
              style={{ ...inputStyle, marginBottom: "4px" }}
              value={props.rightTitle || ""}
              onChange={(e) => commit({ rightTitle: e.target.value })}
            />
            {rightItems.map((it, i) => (
              <input
                key={i}
                style={{ ...inputStyle, marginBottom: "3px" }}
                value={it}
                onChange={(e) =>
                  commit({
                    rightItems: rightItems.map((v, idx) =>
                      idx === i ? e.target.value : v,
                    ),
                  })
                }
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const branches: Array<{ label: string; outcome: string; highlight?: boolean }> =
    props.branches || [];
  return (
    <div className="sz-specialized-editor" data-testid="specialized-editor-decision">
      <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
        Decision Editor
      </div>
      <label style={labelStyle}>Condition</label>
      <input
        style={{ ...inputStyle, marginBottom: "6px" }}
        value={props.condition || ""}
        onChange={(e) => commit({ condition: e.target.value })}
      />
      {branches.map((b, i) => (
        <div key={i} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
          <input
            style={inputStyle}
            value={b.label}
            onChange={(e) =>
              commit({
                branches: branches.map((br, idx) =>
                  idx === i ? { ...br, label: e.target.value } : br,
                ),
              })
            }
          />
          <input
            style={inputStyle}
            value={b.outcome}
            onChange={(e) =>
              commit({
                branches: branches.map((br, idx) =>
                  idx === i ? { ...br, outcome: e.target.value } : br,
                ),
              })
            }
          />
        </div>
      ))}
    </div>
  );
    
};

export const CycleElementEditor: React.FC<SpecializedSectionEditorProps> = ({
  props,
  commit,
}) => {
  const nodes: Array<{ id: string; label: string }> = props.nodes || [];
  return (
    <div className="sz-specialized-editor" data-testid="specialized-editor-cycle">
      <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
        Cycle Diagram Editor
      </div>
      <label style={labelStyle}>Title</label>
      <input
        style={{ ...inputStyle, marginBottom: "6px" }}
        value={props.title || ""}
        onChange={(e) => commit({ title: e.target.value })}
      />
      <button
        type="button"
        style={{ ...btnStyle, marginBottom: "6px" }}
        onClick={() =>
          commit({
            nodes: [...nodes, { id: `c${nodes.length + 1}`, label: `Stage ${nodes.length + 1}` }],
          })
        }
      >
        + Stage
      </button>
      {nodes.map((n, i) => (
        <div key={n.id} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
          <input
            style={inputStyle}
            value={n.label}
            onChange={(e) =>
              commit({
                nodes: nodes.map((nd, idx) =>
                  idx === i ? { ...nd, label: e.target.value } : nd,
                ),
              })
            }
          />
        </div>
      ))}
    </div>
  );
    
};

export const RelationshipElementEditor: React.FC<SpecializedSectionEditorProps> = ({
  props,
  commit,
}) => {
  const nodes: Array<{ id: string; label: string }> = props.nodes || [];
  const edges: Array<{ from: string; to: string; label?: string; directed?: boolean }> =
    props.edges || [];
  return (
    <div className="sz-specialized-editor" data-testid="specialized-editor-relationship">
      <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
        Relationship Network Editor
      </div>
      {nodes.map((n, i) => (
        <div key={n.id} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
          <input
            style={inputStyle}
            value={n.label}
            onChange={(e) =>
              commit({
                nodes: nodes.map((nd, idx) =>
                  idx === i ? { ...nd, label: e.target.value } : nd,
                ),
              })
            }
          />
        </div>
      ))}
      {edges.map((ed, i) => (
        <div key={i} style={{ display: "flex", gap: "4px", marginBottom: "4px" }}>
          <input
            style={inputStyle}
            value={ed.label || ""}
            placeholder="Relation label"
            onChange={(e) =>
              commit({
                edges: edges.map((eItem, idx) =>
                  idx === i ? { ...eItem, label: e.target.value } : eItem,
                ),
              })
            }
          />
        </div>
      ))}
    </div>
  );
    
};

export const GenericElementEditor: React.FC<SpecializedSectionEditorProps> = ({
  displayName,
  props,
  commit,
}) => {
  return (
    <div className="sz-specialized-editor" data-testid="specialized-editor-generic">
      <div style={{ fontSize: "11px", fontWeight: 700, marginBottom: "8px" }}>
        Properties · {displayName}
      </div>
      <label style={labelStyle}>Label / Title</label>
      <input
        style={inputStyle}
        value={props.title || props.label || ""}
        onChange={(e) => commit({ title: e.target.value, label: e.target.value })}
      />
    </div>
  );
};
