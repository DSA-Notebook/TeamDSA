/**
 * DSA Notebook — Redesigned Workspace Orchestrator (Stitch Design System)
 *
 * Composes the complete canvas-first workspace inside the existing
 * smart-zero-monorepo architecture, preserving Excalidraw, UDVE, canonical
 * DSA state, undo/redo, persistence, and the live Antigravity MCP bridge.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { SharedWhiteboardCanvas } from "../components/whiteboard/SharedWhiteboardCanvas";
import { type NotebookRecord } from "../platform/storage/notebookStore";
import type { AppUserProfile } from "../shell/types";
import type { DsaMcpBridgeStatus } from "./useDsaMcpBridge";
import {
  DSA_COMPONENT_DRAG_MIME,
  type PaletteDragPayload,
} from "./DsaComponentPalette";
import { DsaContextualToolbar } from "./DsaContextualToolbar";
import { DsaDeveloperInspector } from "./DsaDeveloperInspector";
import { McpStatusWidget } from "./McpStatusWidget";
import { CursorReactiveDotGrid } from "./CursorReactiveDotGrid";
import { FloatingLiquidNavbar } from "./FloatingLiquidNavbar";
import {
  UniversalComponentLibrary,
  UNIVERSAL_DRAG_MIME,
  type UniversalDragPayload,
} from "./UniversalComponentLibrary";
import {
  QuestionCanvasObject,
  type QuestionObjectData,
  type ViewportTransform,
} from "./QuestionCanvasObject";
import {
  ExplanationCanvasObject,
  type ExplanationObjectData,
} from "./ExplanationCanvasObject";
import { ExecutionControlsBar } from "./ExecutionControlsBar";
import { FloatingZoomControls } from "./FloatingZoomControls";
import { ContextualFormatBar } from "./ContextualFormatBar";

export interface DsaNotebookWorkspaceProps {
  activeNotebook: NotebookRecord;
  notebooks: NotebookRecord[];
  initialElements: readonly any[];
  user: AppUserProfile | null;
  dsaMcpStatus: DsaMcpBridgeStatus;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  onExcalidrawAPI: (api: ExcalidrawImperativeAPI | null) => void;
  onSceneChange: (elements: readonly any[]) => void;
  onBrandClick: () => void;
  onSelectNotebook: (nb: NotebookRecord) => void;
  onCreateNotebook: () => void;
  onRenameNotebook: (title: string) => void;
  onOpenNotebooksLibrary: () => void;
  onSwitchRoleMode?: (mode: "teacher" | "student") => void;
  onShareNotebook: (nb: NotebookRecord) => Promise<string | null>;
  profileAnchorRef: React.RefObject<HTMLDivElement | null>;
  isProfileOpen: boolean;
  onToggleProfile: () => void;
  isMcpModalOpen: boolean;
  onMcpModalOpenChange: (open: boolean) => void;
  isDevInspectorOpen: boolean;
  onToggleDevInspector: () => void;
  onCloseDevInspector: () => void;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

const QUESTIONS_STORAGE_PREFIX = "dsa_notebook_questions_v1_";
const EXPLANATIONS_STORAGE_PREFIX = "dsa_notebook_explanations_v1_";

function loadJsonList<T>(win: Window | undefined, key: string): T[] {
  try {
    const raw = win?.localStorage?.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export const DsaNotebookWorkspace: React.FC<DsaNotebookWorkspaceProps> = ({
  activeNotebook,
  notebooks,
  initialElements,
  user,
  dsaMcpStatus,
  excalidrawAPI,
  onExcalidrawAPI,
  onSceneChange,
  onBrandClick,
  onSelectNotebook,
  onCreateNotebook,
  onRenameNotebook,
  onOpenNotebooksLibrary,
  onSwitchRoleMode,
  onShareNotebook,
  profileAnchorRef,
  isProfileOpen,
  onToggleProfile,
  isMcpModalOpen,
  onMcpModalOpenChange,
  isDevInspectorOpen,
  onToggleDevInspector,
  onCloseDevInspector,
  ownerDocument,
  ownerWindow,
}) => {
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(
    null,
  );
  const [viewport, setViewport] = useState<ViewportTransform>({
    scrollX: 0,
    scrollY: 0,
    zoom: 1,
  });

  // Canvas-native Question elements — EMPTY by default (must be dragged from library!)
  const [questions, setQuestions] = useState<QuestionObjectData[]>(() =>
    loadJsonList<QuestionObjectData>(
      ownerWindow,
      `${QUESTIONS_STORAGE_PREFIX}${activeNotebook.id}`,
    ),
  );

  // Independent canvas-native Explanation elements (user-created + MCP-projected)
  const [userExplanations, setUserExplanations] = useState<
    ExplanationObjectData[]
  >(() =>
    loadJsonList<ExplanationObjectData>(
      ownerWindow,
      `${EXPLANATIONS_STORAGE_PREFIX}${activeNotebook.id}`,
    ),
  );
  const [mcpExplanationOverrides, setMcpExplanationOverrides] = useState<
    Record<
      string,
      Partial<
        Pick<
          ExplanationObjectData,
          "sceneX" | "sceneY" | "width" | "collapsed" | "title" | "body"
        >
      >
    >
  >({});
  const [dismissedMcpExplanationIds, setDismissedMcpExplanationIds] = useState<
    Record<string, boolean>
  >({});

  // Auto-playback state for bottom-left Play / Next controls
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const lastToolTsRef = useRef<number | null>(null);

  // Reload per-notebook canvas objects when switching notebooks
  useEffect(() => {
    setQuestions(
      loadJsonList<QuestionObjectData>(
        ownerWindow,
        `${QUESTIONS_STORAGE_PREFIX}${activeNotebook.id}`,
      ),
    );
    setUserExplanations(
      loadJsonList<ExplanationObjectData>(
        ownerWindow,
        `${EXPLANATIONS_STORAGE_PREFIX}${activeNotebook.id}`,
      ),
    );
    setSelectedQuestionId(null);
    setMcpExplanationOverrides({});
    setDismissedMcpExplanationIds({});
    setIsAutoPlaying(false);
  }, [activeNotebook.id, ownerWindow]);

  // Persist canvas-native Question & Explanation objects per notebook
  useEffect(() => {
    try {
      ownerWindow?.localStorage?.setItem(
        `${QUESTIONS_STORAGE_PREFIX}${activeNotebook.id}`,
        JSON.stringify(questions),
      );
    } catch {
      // Ignore quota errors
    }
  }, [questions, activeNotebook.id, ownerWindow]);

  useEffect(() => {
    try {
      ownerWindow?.localStorage?.setItem(
        `${EXPLANATIONS_STORAGE_PREFIX}${activeNotebook.id}`,
        JSON.stringify(userExplanations),
      );
    } catch {
      // Ignore quota errors
    }
  }, [userExplanations, activeNotebook.id, ownerWindow]);

  // Force Excalidraw background transparent, enforce crisp non-rough geometry &
  // Inter sans-serif defaults, and ensure empty canvas starts at 100% zoom.
  useEffect(() => {
    if (!excalidrawAPI) {
      return;
    }
    try {
      const elements = excalidrawAPI.getSceneElements?.() ?? [];
      const hasRoughElements = elements.some(
        (el: any) => !el.isDeleted && typeof el.roughness === "number" && el.roughness > 0,
      );
      excalidrawAPI.updateScene({
        ...(hasRoughElements
          ? {
              elements: elements.map((el: any) =>
                !el.isDeleted && typeof el.roughness === "number" && el.roughness > 0
                  ? { ...el, roughness: 0 }
                  : el,
              ),
            }
          : {}),
        appState: {
          viewBackgroundColor: "transparent",
          currentItemRoughness: 0,
          currentItemFontFamily: 2,
          currentItemFontSize: 16,
          currentItemFillStyle: "solid",
          currentItemStrokeColor: "#17171C",
          currentItemStrokeWidth: 1.5,
          ...(elements.length === 0 ? { zoom: { value: 1 as any } } : {}),
        } as any,
      });
    } catch {
      // Ignore in mocked tests
    }
  }, [excalidrawAPI, activeNotebook.id]);

  // Track Excalidraw pan/zoom so canvas-native objects move with the infinite canvas
  useEffect(() => {
    if (!excalidrawAPI?.onChange) return;
    const syncViewport = () => {
      try {
        const st = excalidrawAPI.getAppState?.();
        if (!st) return;
        const next: ViewportTransform = {
          scrollX: st.scrollX ?? 0,
          scrollY: st.scrollY ?? 0,
          zoom: st.zoom?.value ?? 1,
        };
        setViewport((prev) =>
          Math.abs(prev.scrollX - next.scrollX) < 0.5 &&
          Math.abs(prev.scrollY - next.scrollY) < 0.5 &&
          Math.abs(prev.zoom - next.zoom) < 0.002
            ? prev
            : next,
        );
      } catch {
        // Ignore teardown
      }
    };
    syncViewport();
    const unsub = excalidrawAPI.onChange(() => syncViewport());
    return () => unsub();
  }, [excalidrawAPI]);

  // Automatically settle processing Question cards when MCP sends a real mutation/step back
  useEffect(() => {
    const evt = dsaMcpStatus.lastToolEvent;
    if (!evt) return;
    if (evt.timestamp === lastToolTsRef.current) return;
    lastToolTsRef.current = evt.timestamp;
    if (evt.tool === "question_submitted") return;

    setQuestions((prev) => {
      const hasProcessing = prev.some((q) => q.status === "processing");
      if (!hasProcessing) return prev;
      return prev.map((q) =>
        q.status === "processing"
          ? { ...q, status: "answered", errorMessage: null }
          : q,
      );
    });
  }, [dsaMcpStatus.lastToolEvent]);

  // Determine active step source (LearningSession or UDVE animation)
  const learningSession = dsaMcpStatus.learningSession;
  const udveAnimation = dsaMcpStatus.dsaState?.udve?.animation;

  const totalLearningSteps = learningSession?.steps.length ?? 0;
  const learningStepIdx = learningSession?.currentStepIndex ?? -1;
  const totalAnimSteps = udveAnimation?.steps.length ?? 0;
  const animStepIdx = udveAnimation?.currentStepIndex ?? -1;

  const hasLearningSteps = totalLearningSteps > 0;
  const hasAnimSteps = totalAnimSteps > 0;
  const canNext = hasLearningSteps
    ? learningStepIdx < totalLearningSteps - 1
    : hasAnimSteps
      ? animStepIdx < totalAnimSteps - 1
      : false;
  const canPlay = hasLearningSteps
    ? totalLearningSteps > 1 || learningStepIdx < totalLearningSteps - 1
    : hasAnimSteps
      ? totalAnimSteps > 1 || animStepIdx < totalAnimSteps - 1
      : false;

  const handleNextStep = useCallback(() => {
    if (hasLearningSteps) {
      if (learningStepIdx < totalLearningSteps - 1) {
        dsaMcpStatus.navigateLearning("next");
      } else {
        setIsAutoPlaying(false);
      }
      return;
    }
    if (hasAnimSteps) {
      if (animStepIdx < totalAnimSteps - 1) {
        dsaMcpStatus.controlUdveAnimation("next");
      } else {
        setIsAutoPlaying(false);
      }
    }
  }, [
    hasLearningSteps,
    learningStepIdx,
    totalLearningSteps,
    hasAnimSteps,
    animStepIdx,
    totalAnimSteps,
    dsaMcpStatus,
  ]);

  const handleTogglePlay = useCallback(() => {
    if (isAutoPlaying) {
      setIsAutoPlaying(false);
      if (hasLearningSteps) dsaMcpStatus.navigateLearning("pause");
      else if (hasAnimSteps) dsaMcpStatus.controlUdveAnimation("pause");
      return;
    }
    if (!canPlay) return;
    // If already at the final step, restart from step 0 for smooth replay
    if (!canNext) {
      if (hasLearningSteps) dsaMcpStatus.navigateLearning("goto", 0);
      else if (hasAnimSteps)
        dsaMcpStatus.controlUdveAnimation("goto", { stepIndex: 0 });
    } else if (hasLearningSteps) {
      dsaMcpStatus.navigateLearning("resume");
    } else if (hasAnimSteps) {
      dsaMcpStatus.controlUdveAnimation("resume");
    }
    setIsAutoPlaying(true);
  }, [
    isAutoPlaying,
    canPlay,
    canNext,
    hasLearningSteps,
    hasAnimSteps,
    dsaMcpStatus,
  ]);

  // Auto-playback interval with clean teardown
  useEffect(() => {
    if (!isAutoPlaying) return;
    const win = ownerWindow ?? (typeof window !== "undefined" ? window : null);
    if (!win) return;
    const timer = win.setInterval(() => {
      if (hasLearningSteps) {
        if (learningStepIdx < totalLearningSteps - 1) {
          dsaMcpStatus.navigateLearning("next");
        } else {
          setIsAutoPlaying(false);
        }
      } else if (hasAnimSteps) {
        if (animStepIdx < totalAnimSteps - 1) {
          dsaMcpStatus.controlUdveAnimation("next");
        } else {
          setIsAutoPlaying(false);
        }
      } else {
        setIsAutoPlaying(false);
      }
    }, 1150);
    return () => win.clearInterval(timer);
  }, [
    isAutoPlaying,
    ownerWindow,
    hasLearningSteps,
    learningStepIdx,
    totalLearningSteps,
    hasAnimSteps,
    animStepIdx,
    totalAnimSteps,
    dsaMcpStatus,
  ]);

  // Compute MCP-projected canvas-native Explanation objects (positioned near visualization)
  const mcpExplanations = useMemo<ExplanationObjectData[]>(() => {
    const out: ExplanationObjectData[] = [];
    const baseSceneX = 760;
    const baseSceneY = 220;

    if (learningSession && learningSession.steps.length > 0) {
      const idx = learningSession.currentStepIndex;
      const step =
        idx >= 0 && idx < learningSession.steps.length
          ? learningSession.steps[idx]
          : null;
      if (step && !dismissedMcpExplanationIds[`ls_${step.id}`]) {
        const override = mcpExplanationOverrides[`ls_${step.id}`] ?? {};
        out.push({
          id: `ls_${step.id}`,
          title: override.title ?? step.title,
          body: override.body ?? step.explanation,
          details: step.diffs?.slice(0, 3).map((d) => d.label),
          sceneX: override.sceneX ?? baseSceneX,
          sceneY: override.sceneY ?? baseSceneY,
          width: override.width ?? 310,
          collapsed: override.collapsed ?? false,
          isActive: true,
          source: "mcp",
          anchorScenePoint: null,
        });
      }
    } else if (udveAnimation && udveAnimation.steps.length > 0) {
      const idx = udveAnimation.currentStepIndex;
      const step =
        idx >= 0 && idx < udveAnimation.steps.length
          ? udveAnimation.steps[idx]
          : null;
      if (step && !dismissedMcpExplanationIds[`anim_${step.id}`]) {
        const override = mcpExplanationOverrides[`anim_${step.id}`] ?? {};
        out.push({
          id: `anim_${step.id}`,
          title: override.title ?? step.title ?? "Algorithm Step",
          body: override.body ?? step.explanation,
          sceneX: override.sceneX ?? baseSceneX,
          sceneY: override.sceneY ?? baseSceneY,
          width: override.width ?? 310,
          collapsed: override.collapsed ?? false,
          isActive: true,
          source: "mcp",
          anchorScenePoint: null,
        });
      }
    }
    return out;
  }, [
    learningSession,
    udveAnimation,
    mcpExplanationOverrides,
    dismissedMcpExplanationIds,
  ]);

  const allExplanations = useMemo(
    () => [...mcpExplanations, ...userExplanations],
    [mcpExplanations, userExplanations],
  );

  // Drop handler supporting Question, Explanation, UDVE primitives, and legacy DSA payloads
  const convertClientToScene = useCallback(
    (clientX: number, clientY: number) => {
      const rect = workspaceRef.current?.getBoundingClientRect();
      const localX = clientX - (rect?.left ?? 0);
      const localY = clientY - (rect?.top ?? 0);
      const z = viewport.zoom || 1;
      return {
        x: Math.round(localX / z - viewport.scrollX),
        y: Math.round(localY / z - viewport.scrollY),
      };
    },
    [viewport],
  );

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    const types = e.dataTransfer ? Array.from(e.dataTransfer.types) : [];
    if (
      types.includes(UNIVERSAL_DRAG_MIME) ||
      types.includes(DSA_COMPONENT_DRAG_MIME)
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    const universalRaw = e.dataTransfer?.getData(UNIVERSAL_DRAG_MIME);
    if (universalRaw) {
      e.preventDefault();
      try {
        const payload = JSON.parse(universalRaw) as UniversalDragPayload;
        const scenePt = convertClientToScene(e.clientX, e.clientY);
        if (payload.kind === "question") {
          const newId = `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
          setQuestions((prev) => [
            ...prev,
            {
              id: newId,
              sceneX: scenePt.x - 88,
              sceneY: scenePt.y - 44,
              prompt: "",
              status: "idle",
            },
          ]);
          setSelectedQuestionId(newId);
        } else if (payload.kind === "explanation") {
          const newId = `exp_${Date.now().toString(36)}`;
          setUserExplanations((prev) => [
            ...prev,
            {
              id: newId,
              title: "New note",
              body: "Double-click to edit this canvas explanation.",
              sceneX: scenePt.x - 140,
              sceneY: scenePt.y - 40,
              width: 280,
              collapsed: false,
              isActive: false,
              source: "user",
            },
          ]);
        } else if (payload.kind === "udve") {
          dsaMcpStatus.executeUdveOperation(
            {
              op: "create_component",
              args: {
                type: payload.type,
                position: { x: scenePt.x - 50, y: scenePt.y - 30 },
                ...(payload.dimensions ? { dimensions: payload.dimensions } : {}),
                properties: payload.properties,
              },
            },
            { clientX: e.clientX, clientY: e.clientY },
          );
        } else if (payload.kind === "dsa") {
          dsaMcpStatus.executeDsaAction(payload.toolName, payload.args, {
            clientX: e.clientX,
            clientY: e.clientY,
          });
        }
      } catch {
        // Ignore malformed drag payload
      }
      return;
    }

    const legacyRaw = e.dataTransfer?.getData(DSA_COMPONENT_DRAG_MIME);
    if (legacyRaw) {
      e.preventDefault();
      try {
        const payload = JSON.parse(legacyRaw) as PaletteDragPayload;
        dsaMcpStatus.executeDsaAction(payload.toolName, payload.args, {
          clientX: e.clientX,
          clientY: e.clientY,
        });
      } catch {
        // Ignore invalid payload
      }
    }
  };

  const anyProcessing = questions.some((q) => q.status === "processing");

  // Explanation object mutation handlers (handles both user and MCP explanations)
  const updateExplanation = (
    id: string,
    patch: Partial<
      Pick<
        ExplanationObjectData,
        "sceneX" | "sceneY" | "width" | "collapsed" | "title" | "body"
      >
    >,
  ) => {
    if (id.startsWith("ls_") || id.startsWith("anim_")) {
      setMcpExplanationOverrides((prev) => ({
        ...prev,
        [id]: { ...(prev[id] ?? {}), ...patch },
      }));
    } else {
      setUserExplanations((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      );
    }
  };

  const deleteExplanation = (id: string) => {
    if (id.startsWith("ls_") || id.startsWith("anim_")) {
      setDismissedMcpExplanationIds((prev) => ({ ...prev, [id]: true }));
    } else {
      setUserExplanations((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const addBlankExplanation = () => {
    const newId = `exp_${Date.now().toString(36)}`;
    const center = convertClientToScene(
      (ownerWindow?.innerWidth ?? 1280) * 0.62,
      (ownerWindow?.innerHeight ?? 800) * 0.42,
    );
    setUserExplanations((prev) => [
      ...prev,
      {
        id: newId,
        title: "Explanation note",
        body: "Double-click to edit this explanation on the canvas.",
        sceneX: center.x,
        sceneY: center.y,
        width: 290,
        collapsed: false,
        isActive: false,
        source: "user",
      },
    ]);
  };

  return (
    <div
      ref={workspaceRef}
      data-testid="dsa-canvas-dropzone"
      className="dsa-redesign-workspace"
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onPointerDown={() => setSelectedQuestionId(null)}
    >
      {/* Cursor-reactive white dotted infinite canvas background */}
      <CursorReactiveDotGrid
        excalidrawAPI={excalidrawAPI}
        containerRef={workspaceRef}
        ownerDocument={ownerDocument}
        ownerWindow={ownerWindow}
      />

      {/* Interactive Excalidraw Canvas (transparent ground so dot grid shines through) */}
      <SharedWhiteboardCanvas
        key={activeNotebook.id}
        role="teacher"
        mode="lecture"
        initialElements={initialElements}
        initialAppState={{ viewBackgroundColor: "transparent" }}
        onSceneChange={onSceneChange}
        onExcalidrawAPI={onExcalidrawAPI}
        ownerDocument={ownerDocument}
      />

      {/* Floating Sharp-Cornered Liquid Glass Navbar */}
      <FloatingLiquidNavbar
        activeNotebook={activeNotebook}
        notebooks={notebooks}
        saveStatus={dsaMcpStatus.saveStatus}
        user={user}
        excalidrawAPI={excalidrawAPI}
        profileAnchorRef={profileAnchorRef}
        isProfileOpen={isProfileOpen}
        onToggleProfile={onToggleProfile}
        onBrandClick={onBrandClick}
        onSelectNotebook={onSelectNotebook}
        onCreateNotebook={onCreateNotebook}
        onRenameNotebook={onRenameNotebook}
        onOpenNotebooksLibrary={onOpenNotebooksLibrary}
        onSwitchRoleMode={onSwitchRoleMode}
        onShareNotebook={() => onShareNotebook(activeNotebook)}
        onOpenMcpModal={() => onMcpModalOpenChange(true)}
        onToggleDevInspector={onToggleDevInspector}
        mcpConnected={dsaMcpStatus.bridgeConnected}
        activeMcpClients={dsaMcpStatus.activeMcpClients}
        ownerDocument={ownerDocument}
        ownerWindow={ownerWindow}
      />

      {/* Universal Component Library (collapsed circular rail -> expanded sharp drawer) */}
      <UniversalComponentLibrary
        isOpen={isLibraryOpen}
        onToggleOpen={setIsLibraryOpen}
        excalidrawAPI={excalidrawAPI}
        dsaState={dsaMcpStatus.dsaState}
        onExecuteAction={dsaMcpStatus.executeDsaAction}
        onExecuteUdveOperation={dsaMcpStatus.executeUdveOperation}
        onArrangeLayout={dsaMcpStatus.arrangeUdveLayout}
        onAddExplanation={addBlankExplanation}
      />

      {/* Spatial layout guide shown while Antigravity is processing a Question (Stitch Screen 04) */}
      {anyProcessing && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: "50%",
            top: "52%",
            transform: "translate(-50%, -20%)",
            width: "min(540px, 70vw)",
            height: "240px",
            border: "1px dashed rgba(59, 130, 246, 0.55)",
            borderRadius: "4px",
            background: "rgba(239, 246, 255, 0.2)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "16px",
            pointerEvents: "none",
            zIndex: 10,
          }}
        >
          <span style={{ width: "44px", height: "44px", borderRadius: "9999px", border: "1px dashed #3B82F6", opacity: 0.45 }} />
          <span style={{ width: "56px", height: "1px", borderTop: "1px dashed #3B82F6", opacity: 0.45 }} />
          <span style={{ width: "44px", height: "44px", borderRadius: "9999px", border: "1px dashed #3B82F6", opacity: 0.45 }} />
          <span style={{ width: "56px", height: "1px", borderTop: "1px dashed #3B82F6", opacity: 0.45 }} />
          <span style={{ width: "44px", height: "44px", borderRadius: "9999px", border: "1px dashed #3B82F6", opacity: 0.45 }} />
        </div>
      )}

      {/* Canvas-Native Question Elements (ONLY present after user drags from library) */}
      {questions.map((q) => (
        <QuestionCanvasObject
          key={q.id}
          item={q}
          viewport={viewport}
          isSelected={selectedQuestionId === q.id}
          mcpConnected={dsaMcpStatus.bridgeConnected}
          activeMcpClients={dsaMcpStatus.activeMcpClients}
          onSelect={(id) => setSelectedQuestionId(id)}
          onMove={(id, sceneX, sceneY) =>
            setQuestions((prev) =>
              prev.map((it) =>
                it.id === id ? { ...it, sceneX, sceneY } : it,
              ),
            )
          }
          onChangeMode={(id, mode) =>
            setQuestions((prev) =>
              prev.map((it) =>
                it.id === id ? { ...it, status: mode, errorMessage: null } : it,
              ),
            )
          }
          onChangePrompt={(id, prompt) =>
            setQuestions((prev) =>
              prev.map((it) => (it.id === id ? { ...it, prompt } : it)),
            )
          }
          onSubmit={(id, prompt) => {
            const target = questions.find((it) => it.id === id);
            const result = dsaMcpStatus.submitQuestion({
              questionId: id,
              prompt,
              sceneX: target?.sceneX ?? 0,
              sceneY: target?.sceneY ?? 0,
            });
            setQuestions((prev) =>
              prev.map((it) =>
                it.id === id
                  ? {
                      ...it,
                      prompt,
                      status: "processing",
                      submittedAt: Date.now(),
                      errorMessage: result.delivered ? null : result.reason,
                    }
                  : it,
              ),
            );
          }}
          onDelete={(id) => {
            setQuestions((prev) => prev.filter((it) => it.id !== id));
            setSelectedQuestionId((cur) => (cur === id ? null : cur));
          }}
          onOpenMcpModal={() => onMcpModalOpenChange(true)}
          ownerWindow={ownerWindow}
        />
      ))}

      {/* Independent Canvas-Native Explanation Objects */}
      {allExplanations.map((exp) => (
        <ExplanationCanvasObject
          key={exp.id}
          item={exp}
          viewport={viewport}
          onMove={(id, sceneX, sceneY) => updateExplanation(id, { sceneX, sceneY })}
          onResize={(id, width) => updateExplanation(id, { width })}
          onToggleCollapse={(id) =>
            updateExplanation(id, { collapsed: !exp.collapsed })
          }
          onUpdate={(id, patch) => updateExplanation(id, patch)}
          onDelete={deleteExplanation}
          ownerWindow={ownerWindow}
        />
      ))}

      {/* Contextual Toolbar (only appears when a DSA element is actively selected) */}
      <DsaContextualToolbar
        dsaState={dsaMcpStatus.dsaState}
        canUndo={dsaMcpStatus.canUndo}
        canRedo={dsaMcpStatus.canRedo}
        onExecuteAction={dsaMcpStatus.executeDsaAction}
        onUndo={dsaMcpStatus.undoDsa}
        onRedo={dsaMcpStatus.redoDsa}
        ownerDocument={ownerDocument}
      />

      {/* Hidden Developer Inspector (only visible if opened from menu) */}
      <DsaDeveloperInspector
        isOpen={isDevInspectorOpen}
        onClose={onCloseDevInspector}
        status={dsaMcpStatus}
      />

      {/* Hidden-trigger MCP Connection Modal (opened from Question/Toolbar/Notebook menu) */}
      {isMcpModalOpen && (
        <McpStatusWidget
          status={dsaMcpStatus}
          notebookTitle={activeNotebook.title}
          isOpen={isMcpModalOpen}
          onOpenChange={onMcpModalOpenChange}
          onOpenDevInspector={onToggleDevInspector}
          ownerDocument={ownerDocument}
          ownerWindow={ownerWindow}
          hideTriggerButton={true}
        />
      )}

      {/* Contextual Formatting & Material Variant Bar (visible only on selection) */}
      <ContextualFormatBar
        excalidrawAPI={excalidrawAPI}
        ownerDocument={ownerDocument}
        ownerWindow={ownerWindow}
      />

      {/* Bottom-Left Floating Liquid Glass Execution Controls (Play & Next Step ONLY) */}
      <ExecutionControlsBar
        isPlaying={isAutoPlaying}
        canPlay={canPlay}
        canNext={canNext}
        isProcessing={anyProcessing}
        onTogglePlay={handleTogglePlay}
        onNextStep={handleNextStep}
      />

      {/* Bottom-Right Minimal Liquid Glass Zoom Indicator */}
      <FloatingZoomControls excalidrawAPI={excalidrawAPI} />
    </div>
  );
};
