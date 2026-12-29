import React from "react";
import {
  IconHand,
  IconSparkle,
  IconEye,
  IconPause,
  IconPlay,
} from "../../../../components/icons/PlatformIcons";
import {
  PHOTOSYNTHESIS_EDGES,
  PHOTOSYNTHESIS_NODES,
  PHOTOSYNTHESIS_STEPS,
  type PhotosynthesisNode,
} from "../../data/photosynthesisDemo";
import {
  edgeStrokeColor,
  nodeToneColors,
  type DemoTool,
} from "./demoTheme";

export interface DemoCanvasPaneProps {
  activeTool: DemoTool;
  setActiveTool: (tool: DemoTool) => void;
  panOffset: { x: number; y: number };
  setPanOffset: (offset: { x: number; y: number }) => void;
  panDragRef: React.MutableRefObject<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>;
  currentStep: (typeof PHOTOSYNTHESIS_STEPS)[number];
  stepIndex: number;
  setStepIndex: (idx: number) => void;
  isPlaying: boolean;
  setIsPlaying: (playing: boolean) => void;
  selectedNode: PhotosynthesisNode;
  setSelectedNodeId: (id: string) => void;
  connectedEdges: typeof PHOTOSYNTHESIS_EDGES;
  nodeById: Map<string, PhotosynthesisNode>;
  reducedMotion: boolean;
  handleSelectNode: (nodeId: string) => void;
  handlePrevStep: () => void;
  handleTogglePlay: () => void;
  handleNextStep: () => void;
  handleResetDemo: () => void;
}

export const DemoCanvasPane: React.FC<DemoCanvasPaneProps> = ({
  activeTool,
  setActiveTool,
  panOffset,
  setPanOffset,
  panDragRef,
  currentStep,
  stepIndex,
  setStepIndex,
  isPlaying,
  setIsPlaying,
  selectedNode,
  setSelectedNodeId,
  connectedEdges,
  nodeById,
  reducedMotion,
  handleSelectNode,
  handlePrevStep,
  handleTogglePlay,
  handleNextStep,
  handleResetDemo,
}) => (
          <div
            className="sz-demo-canvas-pane"
            style={{
              cursor:
                activeTool === "pan"
                  ? panDragRef.current.active
                    ? "grabbing"
                    : "grab"
                  : "default",
            }}
            onPointerDown={(e) => {
              if (activeTool !== "pan") {
                return;
              }
              panDragRef.current = {
                active: true,
                startX: e.clientX,
                startY: e.clientY,
                originX: panOffset.x,
                originY: panOffset.y,
              };
            }}
            onPointerMove={(e) => {
              if (!panDragRef.current.active) {
                return;
              }
              const dx = Math.max(
                -90,
                Math.min(
                  90,
                  panDragRef.current.originX +
                    (e.clientX - panDragRef.current.startX),
                ),
              );
              const dy = Math.max(
                -60,
                Math.min(
                  60,
                  panDragRef.current.originY +
                    (e.clientY - panDragRef.current.startY),
                ),
              );
              setPanOffset({ x: dx, y: dy });
            }}
            onPointerUp={() => {
              panDragRef.current.active = false;
            }}
            onPointerLeave={() => {
              panDragRef.current.active = false;
            }}
          >
            {/* Floating Tool Rail */}
            <div
              role="toolbar"
              aria-label="Demo whiteboard tools"
              className="sz-home-glass-pill sz-demo-toolbar-rail"
            >
              <button
                type="button"
                className={`sz-demo-tool-btn ${
                  activeTool === "select" ? "is-active" : ""
                }`}
                onClick={() => setActiveTool("select")}
                aria-label="Select Element"
                title="Select Element"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 3l14 9-7 2-3 7-4-18z" />
                </svg>
              </button>

              <button
                type="button"
                className={`sz-demo-tool-btn ${
                  activeTool === "pan" ? "is-active" : ""
                }`}
                onClick={() => setActiveTool("pan")}
                aria-label="Pan Canvas"
                title="Pan Canvas"
              >
                <IconHand size={16} />
              </button>

              <button
                type="button"
                className={`sz-demo-tool-btn ${
                  activeTool === "trace" ? "is-active" : ""
                }`}
                onClick={() => setActiveTool("trace")}
                aria-label="Trace Connected Flow"
                title="Trace Connected Relationships"
              >
                <IconSparkle size={16} />
              </button>

              <button
                type="button"
                className={`sz-demo-tool-btn ${
                  activeTool === "inspect" ? "is-active" : ""
                }`}
                onClick={() => setActiveTool("inspect")}
                aria-label="Inspect Mechanisms"
                title="Inspect Mechanism Details"
              >
                <IconEye size={16} />
              </button>
            </div>

            {/* Canvas Top Strip */}
            <div className="sz-demo-topbar">
              <div
                className="sz-home-glass-pill"
                style={{
                  padding: "6px 14px",
                  borderRadius: "9999px",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#101828",
                }}
              >
                <span
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: "#10B981",
                  }}
                />
                <span>Sample Lesson · Photosynthesis</span>
              </div>

              <div
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#475569",
                  background: "rgba(255, 255, 255, 0.75)",
                  padding: "6px 12px",
                  borderRadius: "9999px",
                  border: "1px solid rgba(203, 213, 225, 0.65)",
                }}
              >
                {currentStep.stageTag}
              </div>
            </div>

            {/* Interactive SVG Diagram */}
            <div className="sz-demo-svg-stage">
              <svg
                viewBox="0 0 820 440"
                width="100%"
                height="100%"
                role="group"
                aria-label="Interactive Photosynthesis diagram"
                style={{
                  display: "block",
                  minHeight: "340px",
                  transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0)`,
                  transition: panDragRef.current.active
                    ? "none"
                    : "transform 260ms var(--sz-home-ease)",
                }}
              >
                <defs>
                  <marker
                    id="sz-arrow-blue"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
                  </marker>
                  <marker
                    id="sz-arrow-cyan"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#0EA5E9" />
                  </marker>
                  <marker
                    id="sz-arrow-violet"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#7C3AED" />
                  </marker>
                  <marker
                    id="sz-arrow-emerald"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#10B981" />
                  </marker>
                </defs>

                {/* Column Guides */}
                <text
                  x="130"
                  y="28"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#64748B"
                >
                  INPUTS
                </text>
                <text
                  x="423"
                  y="28"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#64748B"
                >
                  CHLOROPLAST PROCESS
                </text>
                <text
                  x="698"
                  y="28"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#64748B"
                >
                  OUTPUTS
                </text>

                {/* Chloroplast Outer Enclosure */}
                <rect
                  x="292"
                  y="58"
                  width="262"
                  height="336"
                  rx="26"
                  fill="rgba(238, 233, 255, 0.34)"
                  stroke="rgba(124, 58, 237, 0.25)"
                  strokeWidth="1.5"
                  strokeDasharray="6 5"
                />
                <text
                  x="423"
                  y="82"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#6D28D9"
                >
                  Chloroplast Organelle
                </text>

                {/* Relational Connectors */}
                {PHOTOSYNTHESIS_EDGES.map((edge) => {
                  const fromNode = nodeById.get(edge.from);
                  const toNode = nodeById.get(edge.to);
                  if (!fromNode || !toNode) {
                    return null;
                  }

                  const isVertical =
                    edge.from === "thylakoid-process" &&
                    edge.to === "calvin-cycle";
                  const x1 = isVertical
                    ? fromNode.x + fromNode.width / 2
                    : fromNode.x + fromNode.width;
                  const y1 = isVertical
                    ? fromNode.y + fromNode.height
                    : fromNode.y + fromNode.height / 2;
                  const x2 = isVertical
                    ? toNode.x + toNode.width / 2
                    : toNode.x;
                  const y2 = isVertical
                    ? toNode.y
                    : toNode.y + toNode.height / 2;

                  const midX = (x1 + x2) / 2;
                  const pathD = isVertical
                    ? `M ${x1} ${y1} L ${x2} ${y2 - 4}`
                    : `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${
                        x2 - 4
                      } ${y2}`;

                  const isStepActive = currentStep.activeEdgeIds.includes(
                    edge.id,
                  );
                  const isConnectedToSelected =
                    edge.from === selectedNode.id ||
                    edge.to === selectedNode.id;
                  const emphasize =
                    activeTool === "trace"
                      ? isConnectedToSelected
                      : isStepActive || isConnectedToSelected;

                  const stroke = emphasize
                    ? edgeStrokeColor(edge.tone)
                    : "#CBD5E1";

                  return (
                    <g key={edge.id}>
                      <path
                        d={pathD}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={
                          isConnectedToSelected ? 2.8 : emphasize ? 2.2 : 1.5
                        }
                        opacity={emphasize ? 1 : 0.45}
                        markerEnd={`url(#sz-arrow-${edge.tone})`}
                        className={`sz-demo-connector ${
                          emphasize && !reducedMotion
                            ? "sz-demo-connector--animated"
                            : ""
                        }`}
                      />
                      {(isConnectedToSelected || activeTool === "trace") && (
                        <g
                          transform={`translate(${midX}, ${
                            (y1 + y2) / 2 - (isVertical ? 0 : 12)
                          })`}
                        >
                          <rect
                            x="-56"
                            y="-10"
                            width="112"
                            height="20"
                            rx="10"
                            fill="rgba(255, 255, 255, 0.94)"
                            stroke={stroke}
                            strokeWidth="1"
                          />
                          <text
                            textAnchor="middle"
                            dy="4"
                            fontSize="9.5"
                            fontWeight="600"
                            fill="#1E293B"
                          >
                            {edge.label}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* Interactive Diagram Nodes */}
                {PHOTOSYNTHESIS_NODES.map((node) => {
                  const isSelected = node.id === selectedNode.id;
                  const isActiveInStep = currentStep.activeNodeIds.includes(
                    node.id,
                  );
                  const isConnected = connectedEdges.some(
                    (e) => e.from === node.id || e.to === node.id,
                  );
                  const tone = nodeToneColors(
                    node.category,
                    isSelected,
                    isActiveInStep,
                  );
                  const dimmed =
                    !isSelected &&
                    !isActiveInStep &&
                    !(activeTool === "trace" && isConnected);

                  return (
                    <g
                      key={node.id}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={`${node.label}${
                        node.formula ? ` (${node.formula})` : ""
                      }`}
                      data-testid={`demo-node-${node.id}`}
                      className="sz-demo-node"
                      opacity={dimmed ? 0.56 : 1}
                      onClick={() => handleSelectNode(node.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleSelectNode(node.id);
                        }
                      }}
                    >
                      {isSelected && (
                        <rect
                          x={node.x - 5}
                          y={node.y - 5}
                          width={node.width + 10}
                          height={node.height + 10}
                          rx="20"
                          fill="none"
                          stroke={tone.stroke}
                          strokeWidth="2"
                          opacity="0.35"
                        />
                      )}
                      <rect
                        x={node.x}
                        y={node.y}
                        width={node.width}
                        height={node.height}
                        rx="16"
                        fill={tone.fill}
                        stroke={tone.stroke}
                        strokeWidth={isSelected ? 2.4 : 1.6}
                      />

                      {node.formula && (
                        <>
                          <rect
                            x={node.x + 12}
                            y={node.y + 12}
                            width={Math.max(58, node.formula.length * 7 + 16)}
                            height="20"
                            rx="10"
                            fill={tone.badgeBg}
                          />
                          <text
                            x={node.x + 20}
                            y={node.y + 25.5}
                            fontSize="10.5"
                            fontWeight="700"
                            fill={tone.badgeInk}
                            fontFamily="var(--sz-font-mono), monospace"
                          >
                            {node.formula}
                          </text>
                        </>
                      )}

                      <text
                        x={node.x + 14}
                        y={node.y + node.height - 20}
                        fontSize="14.5"
                        fontWeight="700"
                        fill="#101828"
                      >
                        {node.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Bottom Floating Liquid Glass Playback Controls */}
            <div
              className="sz-home-glass-pill sz-demo-playback-dock"
              data-testid="demo-playback-controls"
              style={{
                padding: "7px 14px",
                borderRadius: "9999px",
                display: "flex",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <button
                type="button"
                data-testid="demo-prev-btn"
                onClick={handlePrevStep}
                disabled={stepIndex === 0}
                aria-label="Previous step"
                className="sz-glass-control"
                style={{
                  width: "30px",
                  height: "30px",
                  borderRadius: "50%",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: stepIndex === 0 ? "not-allowed" : "pointer",
                  opacity: stepIndex === 0 ? 0.45 : 1,
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </button>

              <button
                type="button"
                data-testid="demo-play-toggle-btn"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? "Pause playback" : "Play demonstration"}
                style={{
                  width: "34px",
                  height: "34px",
                  borderRadius: "50%",
                  border: "none",
                  background: "#101828",
                  color: "#ffffff",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
              >
                {isPlaying ? (
                  <IconPause size={13} color="#ffffff" />
                ) : (
                  <IconPlay size={13} color="#ffffff" />
                )}
              </button>

              <button
                type="button"
                data-testid="demo-next-btn"
                onClick={handleNextStep}
                disabled={stepIndex >= PHOTOSYNTHESIS_STEPS.length - 1}
                aria-label="Next step"
                className="sz-glass-control"
                style={{
                  width: "30px",
                  height: "30px",
                  borderRadius: "50%",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor:
                    stepIndex >= PHOTOSYNTHESIS_STEPS.length - 1
                      ? "not-allowed"
                      : "pointer",
                  opacity:
                    stepIndex >= PHOTOSYNTHESIS_STEPS.length - 1 ? 0.45 : 1,
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  paddingInline: "4px",
                }}
                role="progressbar"
                aria-valuenow={stepIndex + 1}
                aria-valuemin={1}
                aria-valuemax={PHOTOSYNTHESIS_STEPS.length}
              >
                {PHOTOSYNTHESIS_STEPS.map((s) => (
                  <button
                    key={s.index}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setStepIndex(s.index);
                      setSelectedNodeId(s.focusNodeId);
                    }}
                    aria-label={`Jump to step ${s.index + 1}: ${s.title}`}
                    style={{
                      width: s.index === stepIndex ? "20px" : "8px",
                      height: "8px",
                      borderRadius: "9999px",
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                      background:
                        s.index === stepIndex
                          ? "#2563EB"
                          : s.index < stepIndex
                          ? "#60A5FA"
                          : "rgba(148, 163, 184, 0.45)",
                      transition: "all 200ms var(--sz-home-ease)",
                    }}
                  />
                ))}
              </div>

              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#334155",
                  whiteSpace: "nowrap",
                }}
              >
                Step {stepIndex + 1} / {PHOTOSYNTHESIS_STEPS.length}
              </span>

              <button
                type="button"
                data-testid="demo-reset-btn"
                onClick={handleResetDemo}
                aria-label="Reset demonstration"
                title="Reset"
                className="sz-glass-control"
                style={{
                  padding: "4px 10px",
                  borderRadius: "9999px",
                  fontSize: "11.5px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Reset
              </button>
            </div>
          </div>
);
