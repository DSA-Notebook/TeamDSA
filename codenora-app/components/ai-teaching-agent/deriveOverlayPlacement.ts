import type React from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { SelectedSemanticElement } from "../../ai/teaching-contract";

import { resolveSemanticFocus } from "../semantic-focus-resolver";
import { computeLeaderLineGeometry } from "../leader-line-geometry";
import {
  deriveCompactGlimpse,
  estimateGlimpseDimensions,
} from "../glimpse-extractor";
import { computeIntelligentOverlayPosition } from "../SmartZeroOverlayPlacement";
import type { ScreenRect } from "../SmartZeroOverlayPlacement";

import type { TransformationLesson } from "./types";

export interface DeriveOverlayPlacementParams {
  viewportVersion: number;
  transformationLesson: TransformationLesson | null;
  excalidrawAPI: ExcalidrawImperativeAPI;
  currentStepTitle: string;
  currentExplanation: string;
  derivedWhatChanged: string | undefined;
  currentTopic: string | undefined;
  rootContainerRef: React.RefObject<HTMLDivElement | null>;
  selectedContext: SelectedSemanticElement[];
  isContextualPanelOpen: boolean;
  isCanvasStudioOpen: boolean;
  manualOverlayOffset: { x: number; y: number } | null;
  previousOverlayPositionRef: React.MutableRefObject<{
    x: number;
    y: number;
  } | null>;
}

export function computeOverlayPlacement({
  viewportVersion,
  transformationLesson,
  excalidrawAPI,
  currentStepTitle,
  currentExplanation,
  derivedWhatChanged,
  currentTopic,
  rootContainerRef,
  selectedContext,
  isContextualPanelOpen,
  isCanvasStudioOpen,
  manualOverlayOffset,
  previousOverlayPositionRef,
}: DeriveOverlayPlacementParams) {
// Reference viewportVersion so React re-runs this block whenever the viewport changes
// (pan scrollX/scrollY or zoom). The actual coordinate reading happens via
// excalidrawAPI.getAppState() below — viewportVersion is purely a change signal.
void viewportVersion;

if (!transformationLesson || !excalidrawAPI || excalidrawAPI.isDestroyed) {
  return null;
}
const currentMoment =
  transformationLesson?.timeline?.moments?.[
    transformationLesson.currentTransformationIndex
  ];
const trans = transformationLesson.lesson.transformations || [];
const activeT = currentMoment
  ? ({
      id: currentMoment.id,
      title: currentMoment.title,
      explanation: currentMoment.explanation,
      semanticFocus: currentMoment.semanticFocus,
      highlights: currentMoment.semanticFocus?.entityIds,
      operations: [],
    } as any)
  : transformationLesson.currentTransformationIndex > 0
  ? trans[transformationLesson.currentTransformationIndex - 1] || null
  : null;

const rawTitle = activeT?.title || currentStepTitle || "";
const rawExpl = activeT?.explanation || currentExplanation || "";

// Derive compact contextual glimpse dynamically
const derivedGlimpse = deriveCompactGlimpse({
  title: rawTitle,
  explanation: rawExpl,
  whatChanged: derivedWhatChanged,
  action: activeT?.operations?.[0]?.type,
  topic: currentTopic,
});

if (!derivedGlimpse.title && !derivedGlimpse.glimpse) {
  return null;
}

try {
  const elements = excalidrawAPI.getSceneElements();
  const appState = excalidrawAPI.getAppState();
  const containerRect = rootContainerRef.current?.getBoundingClientRect();
  const containerW = containerRect?.width || window.innerWidth;
  const containerH = containerRect?.height || window.innerHeight;

  const selectedIds = selectedContext
    .map((c) => c.dslId || c.label || "")
    .filter(Boolean);

  // Dynamically resolve semantic focus (primary and secondary target objects)
  const semanticFocus = resolveSemanticFocus(
    activeT,
    elements,
    selectedIds,
  );

  const highlightTarget = semanticFocus.primaryTargetId;

  // Estimate compact dimensions dynamically based on content length
  const cardDimensions = estimateGlimpseDimensions(
    derivedGlimpse,
    containerW,
  );

  const placementResult = computeIntelligentOverlayPosition({
    containerRect: { width: containerW, height: containerH },
    cardDimensions,
    targetElementId: highlightTarget,
    resolvedTargetElementId: semanticFocus.primaryElement?.id ?? null,
    containerOffset: containerRect
      ? { left: containerRect.left, top: containerRect.top }
      : undefined,
    sceneElements: elements,
    appState,
    isInspectorOpen: isContextualPanelOpen,
    isStudioOpen: isCanvasStudioOpen,
    manualOffset: manualOverlayOffset,
    previousPosition: previousOverlayPositionRef.current,
  });

  previousOverlayPositionRef.current = {
    x: placementResult.x,
    y: placementResult.y,
  };

  // Calculate secondary target screen bounding boxes for subtle focus anchors
  const secondaryTargetRects: ScreenRect[] = [];
  const zoom = appState.zoom.value;
  const offsetLeft =
    (appState.offsetLeft ?? 0) - (containerRect?.left ?? 0);
  const offsetTop = (appState.offsetTop ?? 0) - (containerRect?.top ?? 0);
  for (const sEl of semanticFocus.secondaryElements) {
    if (sEl && !sEl.isDeleted) {
      const sLeft = (sEl.x + appState.scrollX) * zoom + offsetLeft;
      const sTop = (sEl.y + appState.scrollY) * zoom + offsetTop;
      const sWidth = Math.abs(sEl.width) * zoom;
      const sHeight = Math.abs(sEl.height) * zoom;
      secondaryTargetRects.push({
        left: sLeft,
        top: sTop,
        right: sLeft + sWidth,
        bottom: sTop + sHeight,
        width: sWidth,
        height: sHeight,
      });
    }
  }

  // Compute dynamic leader line / stem geometry
  const calloutScreenRect: ScreenRect = {
    left: placementResult.x,
    top: placementResult.y,
    right: placementResult.x + cardDimensions.width,
    bottom: placementResult.y + cardDimensions.height,
    width: cardDimensions.width,
    height: cardDimensions.height,
  };

  const leaderObstacles: ScreenRect[] = [];
  for (const el of elements) {
    if (
      el.isDeleted ||
      el.type === "arrow" ||
      el.type === "line" ||
      el.id === semanticFocus.primaryElement?.id
    ) {
      continue;
    }
    const eLeft = (el.x + appState.scrollX) * zoom + offsetLeft;
    const eTop = (el.y + appState.scrollY) * zoom + offsetTop;
    const eWidth = Math.abs(el.width) * zoom;
    const eHeight = Math.abs(el.height) * zoom;
    leaderObstacles.push({
      left: eLeft,
      top: eTop,
      right: eLeft + eWidth,
      bottom: eTop + eHeight,
      width: eWidth,
      height: eHeight,
    });
  }

  const leaderLine = placementResult.targetRect
    ? computeLeaderLineGeometry(
        calloutScreenRect,
        placementResult.targetRect,
        placementResult.placement,
        leaderObstacles,
      )
    : null;

  return {
    ...placementResult,
    title: derivedGlimpse.title,
    glimpse: derivedGlimpse.glimpse,
    cardWidth: cardDimensions.width,
    cardHeight: cardDimensions.height,
    targetRect: placementResult.targetRect,
    secondaryTargetRects,
    leaderLine,
    isOverridden: manualOverlayOffset !== null,
  };
} catch {
  return null;
}
}
