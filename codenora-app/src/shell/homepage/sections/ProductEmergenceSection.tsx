/**
 * SMART ZERO — Section 02: The Product Emerges (Interactive Whiteboard Demo)
 *
 * Full-scale interactive whiteboard preview featuring:
 * - Deterministic PHOTOSYNTHESIS visual model (inputs, processes, outputs, edges)
 * - Floating Liquid Glass Tool Rail (Select, Trace Flow, Inspect, Reset View)
 * - Contextual Pure Liquid Glass Inspector updating dynamically on node click or step change
 * - Playback Timeline Dock (Play, Pause, Previous, Next, Reset, Step Progress)
 * - Direct action to open a real editable whiteboard notebook
 */

import React, { useEffect, useMemo, useRef, useState } from "react";

import { AnimatedHeading } from "../components/AnimatedHeading";
import {
  PHOTOSYNTHESIS_EDGES,
  PHOTOSYNTHESIS_NODES,
  PHOTOSYNTHESIS_STEPS,
  type PhotosynthesisNode,
} from "../data/photosynthesisDemo";
import {
  HOMEPAGE_MOTION_CONFIG,
  useCompactViewport,
  usePrefersReducedMotion,
  useSectionChoreography,
} from "../motion/scrollMotionEngine";
import ShapeGrid from "../reactbits/ShapeGrid";

import { AlgorithmPlayground } from "./AlgorithmPlayground";

import { DemoCanvasPane } from "./product-emergence/DemoCanvasPane";
import { DemoInspectorPanel } from "./product-emergence/DemoInspectorPanel";

import type { DemoTool } from "./product-emergence/demoTheme";
import type { Starter } from "../data/notebookStarters";

export interface ProductEmergenceSectionProps {
  scrollRootRef: React.RefObject<HTMLElement | null>;
  sectionDomRef?: React.RefObject<HTMLElement | null>;
  onStart: (starter: Starter) => void;
  autoStartToken?: number;
}

export const ProductEmergenceSection: React.FC<
  ProductEmergenceSectionProps
> = ({ scrollRootRef, sectionDomRef, onStart, autoStartToken = 0 }) => {
  const internalRef = useRef<HTMLElement>(null);
  const activeSectionRef = sectionDomRef || internalRef;
  const reducedMotion = usePrefersReducedMotion(activeSectionRef);
  const compact = useCompactViewport(activeSectionRef);

  const { hasEntered, isInView, phase, direction } = useSectionChoreography(
    activeSectionRef,
    scrollRootRef,
    { threshold: 0.14, trackProgress: true },
  );

  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string>("light-energy");
  const [activeTool, setActiveTool] = useState<DemoTool>("select");
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const panDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });

  // Progressive playback timer (pauses automatically when off-screen or complete)
  useEffect(() => {
    if (!isPlaying || !isInView || reducedMotion) {
      return undefined;
    }
    const timer = setInterval(() => {
      setStepIndex((prev) => {
        const next = prev + 1;
        if (next >= PHOTOSYNTHESIS_STEPS.length) {
          setIsPlaying(false);
          return prev;
        }
        setSelectedNodeId(PHOTOSYNTHESIS_STEPS[next].focusNodeId);
        return next;
      });
    }, HOMEPAGE_MOTION_CONFIG.demoAutoStepMs);
    return () => clearInterval(timer);
  }, [isPlaying, isInView, reducedMotion]);

  const currentStep =
    PHOTOSYNTHESIS_STEPS[stepIndex] || PHOTOSYNTHESIS_STEPS[0];

  const selectedNode = useMemo(
    () =>
      PHOTOSYNTHESIS_NODES.find((n) => n.id === selectedNodeId) ||
      PHOTOSYNTHESIS_NODES[0],
    [selectedNodeId],
  );

  const connectedEdges = useMemo(
    () =>
      PHOTOSYNTHESIS_EDGES.filter(
        (e) => e.from === selectedNode.id || e.to === selectedNode.id,
      ),
    [selectedNode.id],
  );

  const nodeById = useMemo(() => {
    const map = new Map<string, PhotosynthesisNode>();
    for (const n of PHOTOSYNTHESIS_NODES) {
      map.set(n.id, n);
    }
    return map;
  }, []);

  const handleSelectNode = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    setIsPlaying(false);
    const matchingStep = PHOTOSYNTHESIS_STEPS.find(
      (s) => s.focusNodeId === nodeId,
    );
    if (matchingStep && matchingStep.index > stepIndex) {
      setStepIndex(matchingStep.index);
    }
  };

  const handlePrevStep = () => {
    setIsPlaying(false);
    setStepIndex((prev) => {
      const next = Math.max(0, prev - 1);
      setSelectedNodeId(PHOTOSYNTHESIS_STEPS[next].focusNodeId);
      return next;
    });
  };

  const handleNextStep = () => {
    setIsPlaying(false);
    setStepIndex((prev) => {
      const next = Math.min(PHOTOSYNTHESIS_STEPS.length - 1, prev + 1);
      setSelectedNodeId(PHOTOSYNTHESIS_STEPS[next].focusNodeId);
      return next;
    });
  };

  const handleResetDemo = () => {
    setIsPlaying(false);
    setStepIndex(0);
    setSelectedNodeId(PHOTOSYNTHESIS_STEPS[0].focusNodeId);
    setPanOffset({ x: 0, y: 0 });
    setActiveTool("select");
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (stepIndex >= PHOTOSYNTHESIS_STEPS.length - 1) {
      setStepIndex(0);
      setSelectedNodeId(PHOTOSYNTHESIS_STEPS[0].focusNodeId);
    }
    setIsPlaying(true);
  };

  return (
    <section
      id="sz-product-demo"
      ref={activeSectionRef}
      aria-label="Algorithm playground"
      data-testid="home-product-demo-section"
      data-scroll-state={phase}
      data-scroll-dir={direction}
      className="sz-demo-section"
    >
      {/* Secondary React Bits ShapeGrid behind Interactive Whiteboard Demo */}
      <div className="sz-section-bg-layer sz-demo-shapegrid-backdrop">
        <ShapeGrid
          shape="tile"
          cellSize={compact ? 54 : 42}
          lineWidth={1}
          direction="diagonal"
          speed={0.34}
          lineColor="rgba(37, 99, 235, 0.11)"
          hoverColor="#7C3AED"
          hoverFillColor="#93C5FD"
          fillOpacity={0.14}
          radius={1.4}
          trail={0.5}
          glow={0.28}
          fade={0.95}
          clickCascade={!compact}
          opacity={0.52}
          paused={!isInView || reducedMotion}
          style={{ width: "100%", height: "100%" }}
        />
      </div>

      <div className="sz-home-inner" style={{ position: "relative" }}>
        <div
          className={`sz-demo-header sz-reveal ${
            hasEntered ? "is-visible" : ""
          }`}
        >
          <div>
            <AnimatedHeading
              as="h2"
              variant="shuffle"
              text="Step through an algorithm."
              active={hasEntered}
              interactiveHover={true}
              className="sz-demo-title"
              shuffleProps={{
                once: true,
                duration: 0.36,
                stagger: 0.012,
                accentColor: "#2563EB",
              }}
            />
            <p className="sz-demo-subtitle">
              Choose an example, follow each line, then open the current step in
              your own notebook.
            </p>
          </div>
        </div>
        <AlgorithmPlayground
          token={autoStartToken}
          inView={isInView}
          reduced={reducedMotion}
          onStart={onStart}
        />
        <details
          className="science-sample"
          onToggle={(e) => {
            if (!e.currentTarget.open) {
              setIsPlaying(false);
            }
          }}
        >
          <summary>More visual lessons · Photosynthesis</summary>
          <div className="sz-demo-stage" data-testid="home-whiteboard-demo">
            {/* Interactive Canvas Surface */}
            <DemoCanvasPane
              activeTool={activeTool}
              setActiveTool={setActiveTool}
              panOffset={panOffset}
              setPanOffset={setPanOffset}
              panDragRef={panDragRef}
              currentStep={currentStep}
              stepIndex={stepIndex}
              setStepIndex={setStepIndex}
              isPlaying={isPlaying}
              setIsPlaying={setIsPlaying}
              selectedNode={selectedNode}
              setSelectedNodeId={setSelectedNodeId}
              connectedEdges={connectedEdges}
              nodeById={nodeById}
              reducedMotion={reducedMotion}
              handleSelectNode={handleSelectNode}
              handlePrevStep={handlePrevStep}
              handleTogglePlay={handleTogglePlay}
              handleNextStep={handleNextStep}
              handleResetDemo={handleResetDemo}
            />

            {/* Right Contextual Inspector Panel */}
            <DemoInspectorPanel
              selectedNode={selectedNode}
              hasEntered={hasEntered}
              connectedEdges={connectedEdges}
              nodeById={nodeById}
              handleSelectNode={handleSelectNode}
              currentStep={currentStep}
            />
          </div>
        </details>
      </div>
    </section>
  );
};
