import React from "react";
import { IconCheck } from "../../../../components/icons/PlatformIcons";
import { AnimatedHeading } from "../../components/AnimatedHeading";
import type {
  PHOTOSYNTHESIS_EDGES,
  PHOTOSYNTHESIS_STEPS,
  PhotosynthesisNode,
} from "../../data/photosynthesisDemo";

export interface DemoInspectorPanelProps {
  selectedNode: PhotosynthesisNode;
  hasEntered: boolean;
  connectedEdges: typeof PHOTOSYNTHESIS_EDGES;
  nodeById: Map<string, PhotosynthesisNode>;
  handleSelectNode: (nodeId: string) => void;
  currentStep: (typeof PHOTOSYNTHESIS_STEPS)[number];
}

export const DemoInspectorPanel: React.FC<DemoInspectorPanelProps> = ({
  selectedNode,
  hasEntered,
  connectedEdges,
  nodeById,
  handleSelectNode,
  currentStep,
}) => (
          <aside
            className="sz-demo-inspector"
            data-testid="demo-inspector-panel"
            aria-label="Selected element inspector"
          >
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                }}
              >
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    color: "#2563EB",
                    background: "rgba(37, 99, 235, 0.1)",
                    padding: "3px 9px",
                    borderRadius: "9999px",
                    textTransform: "capitalize",
                  }}
                >
                  {selectedNode.category}
                </span>
                {selectedNode.formula && (
                  <code
                    style={{
                      fontFamily: "var(--sz-font-mono)",
                      fontSize: "11.5px",
                      fontWeight: 600,
                      color: "#475569",
                    }}
                  >
                    {selectedNode.formula}
                  </code>
                )}
              </div>

              <AnimatedHeading
                key={selectedNode.id}
                as="h3"
                variant="fade-rise"
                text={selectedNode.label}
                active={hasEntered}
                dataTestId="demo-inspector-title"
                style={{
                  margin: "10px 0 4px",
                  fontSize: "19px",
                  fontWeight: 700,
                  color: "#101828",
                  letterSpacing: "-0.02em",
                }}
              />

              <p
                style={{
                  margin: 0,
                  fontSize: "13px",
                  lineHeight: 1.55,
                  color: "#475569",
                }}
              >
                {selectedNode.summary}
              </p>
            </div>

            {/* Mechanism Card */}
            <div
              style={{
                padding: "12px 14px",
                borderRadius: "16px",
                background: "rgba(255, 255, 255, 0.72)",
                border: "1px solid rgba(203, 213, 225, 0.55)",
              }}
            >
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "#64748B",
                  marginBottom: "4px",
                }}
              >
                Mechanism
              </div>
              <div
                style={{
                  fontSize: "12.5px",
                  lineHeight: 1.55,
                  color: "#1E293B",
                }}
              >
                {selectedNode.mechanism}
              </div>
            </div>

            {/* Structured Metrics */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "8px",
              }}
            >
              {selectedNode.metrics.map((metric) => (
                <div
                  key={metric.label}
                  style={{
                    padding: "9px 11px",
                    borderRadius: "12px",
                    background: "rgba(244, 248, 255, 0.86)",
                    border: "1px solid rgba(203, 213, 225, 0.5)",
                  }}
                >
                  <div style={{ fontSize: "10.5px", color: "#64748B" }}>
                    {metric.label}
                  </div>
                  <div
                    style={{
                      fontSize: "12.5px",
                      fontWeight: 700,
                      color: "#101828",
                      marginTop: "2px",
                    }}
                  >
                    {metric.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Connected Relationships */}
            <div>
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "#64748B",
                  marginBottom: "8px",
                }}
              >
                Connected Nodes
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {connectedEdges.map((edge) => {
                  const targetId =
                    edge.from === selectedNode.id ? edge.to : edge.from;
                  const peer = nodeById.get(targetId);
                  if (!peer) {
                    return null;
                  }
                  return (
                    <button
                      key={edge.id}
                      type="button"
                      onClick={() => handleSelectNode(peer.id)}
                      className="sz-glass-control"
                      style={{
                        padding: "5px 10px",
                        borderRadius: "9999px",
                        fontSize: "11.5px",
                        fontWeight: 600,
                        cursor: "pointer",
                        color: "#2563EB",
                      }}
                    >
                      {edge.from === selectedNode.id ? "→" : "←"} {peer.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Step State */}
            <div
              style={{
                marginTop: "auto",
                padding: "12px 14px",
                borderRadius: "16px",
                background:
                  "linear-gradient(135deg, rgba(37, 99, 235, 0.08) 0%, rgba(124, 58, 237, 0.07) 100%)",
                border: "1px solid rgba(37, 99, 235, 0.2)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "11.5px",
                  fontWeight: 700,
                  color: "#1D4ED8",
                  marginBottom: "4px",
                }}
              >
                <IconCheck size={13} color="#2563EB" />
                <span>{currentStep.title}</span>
              </div>
              <div
                style={{
                  fontSize: "12px",
                  lineHeight: 1.5,
                  color: "#334155",
                  marginBottom: "8px",
                }}
              >
                {currentStep.explanation}
              </div>
              <code
                style={{
                  display: "block",
                  fontFamily: "var(--sz-font-mono)",
                  fontSize: "11px",
                  fontWeight: 600,
                  color: "#1E293B",
                  background: "rgba(255, 255, 255, 0.72)",
                  padding: "6px 8px",
                  borderRadius: "8px",
                }}
              >
                {currentStep.equationHighlight}
              </code>
            </div>
          </aside>
);
