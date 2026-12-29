/**
 * Relationship connector routing, parallel lane assignment, fan-out/fan-in
 * port offsets, and collision-free edge label reconciliation.
 */

import { newArrowElement, newElementWith } from "@excalidraw/element";
import type {
  ExcalidrawArrowElement,
  ExcalidrawElement,
  ExcalidrawTextElement,
} from "@excalidraw/element/types";

import { computePerimeterPoint } from "../connector-renderer";
import type { BoundingBox } from "../connector-renderer";
import { mapSemanticStateToEdgeTokens } from "../visual-primitives/design-tokens";
import {
  computeOptimalRoute,
  planRelationshipLabel,
} from "../visual-reasoning";
import type { SemanticEntityId } from "../scene-graph";
import type { SceneState } from "../scene-state";

export interface ReconciledRelationshipsContext {
  activeRelationshipIds: Set<string>;
  placedLabelBoxes: BoundingBox[];
  arrowBindingsByTarget: Map<string, Array<{ id: string; type: "arrow" }>>;
}

export function reconcileRelationships(params: {
  targetState: SceneState;
  existingConnectors: Map<string, ExcalidrawElement>;
  existingEdgeLabels: Map<string, ExcalidrawElement>;
  entityElementMap: Map<SemanticEntityId, ExcalidrawElement[]>;
  resultElements: ExcalidrawElement[];
  resolvePrimaryElement: (idOrLabel: string) => ExcalidrawElement | undefined;
  lessonId?: string;
}): ReconciledRelationshipsContext {
  const {
    targetState,
    existingConnectors,
    existingEdgeLabels,
    entityElementMap,
    resultElements,
    resolvePrimaryElement,
    lessonId,
  } = params;

  const activeRelationshipIds = new Set<string>();
  const activeEdgeLabelIds = new Set<string>();

  const placedLabelBoxes: BoundingBox[] = [];
  // Seed placedLabelBoxes with existing rendered Pointer/Annotation boxes so edge labels never collide with pointers
  for (const [entId, ent] of targetState.graph.entities.entries()) {
    if (
      ent.primitiveType === "Pointer" ||
      ent.primitiveType === "Annotation" ||
      ent.semanticRole === "pointer"
    ) {
      const els = entityElementMap.get(entId);
      if (els) {
        for (const el of els) {
          placedLabelBoxes.push({
            x: el.x,
            y: el.y,
            width: Math.max(24, el.width),
            height: Math.max(20, el.height),
          });
        }
      }
    }
  }
  const routedEdgePaths: Array<{
    points: Array<{ x: number; y: number }>;
  }> = [];

  // Pre-compute parallel lane assignments & fan-out/fan-in port offsets ONCE before the loop.
  // This guarantees stable, consistent lanes and separated perimeter attachment ports.
  const endpointPairCounts = new Map<string, number>();
  const relationshipLanes = new Map<
    string,
    { laneIndex: number; totalLanes: number }
  >();
  const sourcePortOffsets = new Map<string, number>();
  const targetPortOffsets = new Map<string, number>();
  let labeledRelationshipCount = 0;

  const arrowBindingsByTarget = new Map<string, Array<{ id: string; type: "arrow" }>>();
  if (targetState.graph.relationships) {
    const outgoingBySource = new Map<string, Array<{ relId: string; otherPos: { x: number; y: number } }>>();
    const incomingByTarget = new Map<string, Array<{ relId: string; otherPos: { x: number; y: number } }>>();

    for (const [rId, r] of targetState.graph.relationships.entries()) {
      const key = [r.sourceEntityId, r.targetEntityId].sort().join("<->");
      endpointPairCounts.set(key, (endpointPairCounts.get(key) ?? 0) + 1);
      if (r.label && r.label.trim()) {
        labeledRelationshipCount++;
      }
      const sEl = resolvePrimaryElement(r.sourceEntityId);
      const tEl = resolvePrimaryElement(r.targetEntityId);
      if (sEl && tEl && sEl.id !== tEl.id) {
        const outList = outgoingBySource.get(sEl.id) ?? [];
        outList.push({ relId: rId, otherPos: { x: tEl.x + tEl.width / 2, y: tEl.y + tEl.height / 2 } });
        outgoingBySource.set(sEl.id, outList);

        const inList = incomingByTarget.get(tEl.id) ?? [];
        inList.push({ relId: rId, otherPos: { x: sEl.x + sEl.width / 2, y: sEl.y + sEl.height / 2 } });
        incomingByTarget.set(tEl.id, inList);
      }
    }
    const currentLaneCounter = new Map<string, number>();
    for (const [rId, r] of targetState.graph.relationships.entries()) {
      const key = [r.sourceEntityId, r.targetEntityId].sort().join("<->");
      const laneIndex = currentLaneCounter.get(key) ?? 0;
      currentLaneCounter.set(key, laneIndex + 1);
      relationshipLanes.set(rId, {
        laneIndex,
        totalLanes: endpointPairCounts.get(key) ?? 1,
      });
    }

    for (const items of outgoingBySource.values()) {
      if (items.length <= 1) continue;
      items.sort((a, b) => a.otherPos.y - b.otherPos.y || a.otherPos.x - b.otherPos.x);
      items.forEach((item, idx) => {
        sourcePortOffsets.set(item.relId, (idx - (items.length - 1) / 2) * 12);
      });
    }
    for (const items of incomingByTarget.values()) {
      if (items.length <= 1) continue;
      items.sort((a, b) => a.otherPos.y - b.otherPos.y || a.otherPos.x - b.otherPos.x);
      items.forEach((item, idx) => {
        targetPortOffsets.set(item.relId, (idx - (items.length - 1) / 2) * 12);
      });
    }
  }

  if (targetState.graph.relationships) {
    // Route shortest-span adjacent connections before long skip/feedback edges
    // so inner corridors and label midpoints are claimed cleanly first.
    const sortedRelEntries = Array.from(
      targetState.graph.relationships.entries(),
    ).sort(([idA, relA], [idB, relB]) => {
      const spanOf = (r: typeof relA): number => {
        const s = resolvePrimaryElement(r.sourceEntityId);
        const t = resolvePrimaryElement(r.targetEntityId);
        if (!s || !t) return Number.MAX_SAFE_INTEGER;
        const sCx = s.x + s.width / 2;
        const sCy = s.y + s.height / 2;
        const tCx = t.x + t.width / 2;
        const tCy = t.y + t.height / 2;
        return Math.abs(tCx - sCx) + Math.abs(tCy - sCy);
      };
      const diff = spanOf(relA) - spanOf(relB);
      return diff !== 0 ? diff : idA.localeCompare(idB);
    });

    for (const [relId, rel] of sortedRelEntries) {
      const sourceEl = resolvePrimaryElement(rel.sourceEntityId);
      const targetEl = resolvePrimaryElement(rel.targetEntityId);

      // Connector Safety: strictly reject missing, self-referential, or deleted endpoints
      if (
        !sourceEl ||
        !targetEl ||
        sourceEl.id === targetEl.id ||
        sourceEl.isDeleted ||
        targetEl.isDeleted
      ) {
        const existingArrow = existingConnectors.get(relId);
        if (existingArrow && !existingArrow.isDeleted) {
          resultElements.push(
            newElementWith(existingArrow, { isDeleted: true }),
          );
        }
        continue;
      }

      activeRelationshipIds.add(relId);

      const sourceShape = sourceEl.type === "ellipse" ? "ellipse" : "rectangle";
      const targetShape = targetEl.type === "ellipse" ? "ellipse" : "rectangle";

      const startPt = computePerimeterPoint(
        {
          x: sourceEl.x,
          y: sourceEl.y,
          width: sourceEl.width,
          height: sourceEl.height,
        },
        {
          x: targetEl.x + targetEl.width / 2,
          y: targetEl.y + targetEl.height / 2,
        },
        sourceShape,
      );

      const endPt = computePerimeterPoint(
        {
          x: targetEl.x,
          y: targetEl.y,
          width: targetEl.width,
          height: targetEl.height,
        },
        {
          x: sourceEl.x + sourceEl.width / 2,
          y: sourceEl.y + sourceEl.height / 2,
        },
        targetShape,
      );

      const getEntityFullBounds = (
        entityId: string,
        fallbackEl: ExcalidrawElement,
      ): BoundingBox => {
        const els = entityElementMap.get(entityId);
        if (!els || els.length === 0) {
          return {
            x: fallbackEl.x,
            y: fallbackEl.y,
            width: fallbackEl.width,
            height: fallbackEl.height,
          };
        }
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const el of els) {
          minX = Math.min(minX, el.x);
          minY = Math.min(minY, el.y);
          maxX = Math.max(maxX, el.x + el.width);
          maxY = Math.max(maxY, el.y + el.height);
        }
        return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
      };

      const sourceBounds: BoundingBox = {
        x: sourceEl.x,
        y: sourceEl.y,
        width: Math.max(1, sourceEl.width),
        height: Math.max(1, sourceEl.height),
      };
      const targetBounds: BoundingBox = {
        x: targetEl.x,
        y: targetEl.y,
        width: Math.max(1, targetEl.width),
        height: Math.max(1, targetEl.height),
      };

      // Obstacle avoidance check: include full entity footprints (both containers and text elements)
      const obstacleBoxes: BoundingBox[] = [];
      for (const [k, els] of entityElementMap.entries()) {
        if (k !== rel.sourceEntityId && k !== rel.targetEntityId) {
          for (const el of els) {
            obstacleBoxes.push({
              x: el.x,
              y: el.y,
              width: el.width,
              height: el.height,
            });
          }
        }
      }

      // Use pre-computed lane assignments (hoisted above this loop for consistency)
      const laneInfo = relationshipLanes.get(relId) || {
        laneIndex: 0,
        totalLanes: 1,
      };
      const route = computeOptimalRoute(
        sourceBounds,
        targetBounds,
        obstacleBoxes,
        {
          sourceShape,
          targetShape,
          laneIndex: laneInfo.laneIndex,
          totalLanes: laneInfo.totalLanes,
          sourcePortOffset: sourcePortOffsets.get(relId) ?? 0,
          targetPortOffset: targetPortOffsets.get(relId) ?? 0,
          preferredRouting: rel.properties?.elbowed ? "elbowed" : "auto",
          existingRoutes: routedEdgePaths,
          labelObstacles: placedLabelBoxes,
        },
      );
      routedEdgePaths.push({
        points: route.points.map(([px, py]) => ({
          x: route.startX + px,
          y: route.startY + py,
        })),
      });

      const arrowStartX = route.startX;
      const arrowStartY = route.startY;
      const points = route.points;
      const isElbowed = route.isElbowed;
      const clamp01 = (v: number) => Math.max(0.02, Math.min(0.98, v));
      const startFixedPoint: [number, number] = [
        clamp01((route.startX - sourceBounds.x) / sourceBounds.width),
        clamp01((route.startY - sourceBounds.y) / sourceBounds.height),
      ];
      const endFixedPoint: [number, number] = [
        clamp01((route.endX - targetBounds.x) / targetBounds.width),
        clamp01((route.endY - targetBounds.y) / targetBounds.height),
      ];

      const edgeStyle = mapSemanticStateToEdgeTokens(
        rel.properties?.highlight as string | undefined,
      );
      const strokeColor =
        (rel.properties?.color as string | undefined) ?? edgeStyle.stroke;
      const isDirected = rel.properties?.directed !== false;

      const existingArrow = existingConnectors.get(relId);

      if (existingArrow) {
        // Immutable update existing connector
        const updatedArrow = newElementWith(
          existingArrow as ExcalidrawArrowElement,
          {
            x: arrowStartX,
            y: arrowStartY,
            points,
            elbowed: isElbowed,
            strokeColor,
            strokeWidth: edgeStyle.strokeWidth,
            isDeleted: false,
            endArrowhead: isDirected ? "arrow" : null,
            startBinding: {
              elementId: sourceEl.id,
              fixedPoint: startFixedPoint,
              mode: "orbit",
            },
            endBinding: {
              elementId: targetEl.id,
              fixedPoint: endFixedPoint,
              mode: "orbit",
            },
            customData: {
              ...(existingArrow.customData ?? {}),
              dslId: relId,
              semanticId: relId,
              sourceEntityId: rel.sourceEntityId,
              targetEntityId: rel.targetEntityId,
              lessonId,
              isAiTeaching: true,
            },
          },
        );
        resultElements.push(updatedArrow);
        arrowBindingsByTarget.set(sourceEl.id, [
          ...(arrowBindingsByTarget.get(sourceEl.id) ?? []),
          { id: updatedArrow.id, type: "arrow" },
        ]);
        arrowBindingsByTarget.set(targetEl.id, [
          ...(arrowBindingsByTarget.get(targetEl.id) ?? []),
          { id: updatedArrow.id, type: "arrow" },
        ]);
      } else {
        // Create new connector arrow with native Excalidraw perimeter bindings
        const baseArrow = newArrowElement({
          type: "arrow",
          x: arrowStartX,
          y: arrowStartY,
          points,
          elbowed: isElbowed,
          strokeColor,
          strokeWidth: edgeStyle.strokeWidth,
          endArrowhead: isDirected ? "arrow" : null,
          roughness: 0,
          customData: {
            dslId: relId,
            semanticId: relId,
            sourceEntityId: rel.sourceEntityId,
            targetEntityId: rel.targetEntityId,
            lessonId,
            isAiTeaching: true,
          },
        });
        const newArrow = newElementWith(baseArrow, {
          startBinding: {
            elementId: sourceEl.id,
            fixedPoint: startFixedPoint,
            mode: "orbit",
          },
          endBinding: {
            elementId: targetEl.id,
            fixedPoint: endFixedPoint,
            mode: "orbit",
          },
        });
        resultElements.push(newArrow);
        arrowBindingsByTarget.set(sourceEl.id, [
          ...(arrowBindingsByTarget.get(sourceEl.id) ?? []),
          { id: newArrow.id, type: "arrow" },
        ]);
        arrowBindingsByTarget.set(targetEl.id, [
          ...(arrowBindingsByTarget.get(targetEl.id) ?? []),
          { id: newArrow.id, type: "arrow" },
        ]);
      }

      // Intelligent Information Visibility: on dense labeled graphs (>10 labeled edges),
      // display active/highlighted or actively focused edge labels and suppress redundant
      // passive mesh pills (note: "primary" is assigned statically to all baseline PRIMARY
      // nodes by VisualElementPlanner, so only active transition highlights reveal pills).
      const srcEnt = targetState.graph.entities.get(rel.sourceEntityId);
      const tgtEnt = targetState.graph.entities.get(rel.targetEntityId);
      const isActiveTransitionHighlight = (h: unknown): boolean => {
        if (typeof h !== "string") return false;
        const low = h.toLowerCase();
        return (
          low === "target" ||
          low === "mid" ||
          low === "found" ||
          low === "active" ||
          low === "failure" ||
          low === "recovery" ||
          low === "warning" ||
          low === "accent"
        );
      };
      const isRelHighlighted = isActiveTransitionHighlight(
        rel.properties?.highlight,
      );
      const isEndpointActivelyFocused =
        isActiveTransitionHighlight(srcEnt?.properties?.highlight) ||
        isActiveTransitionHighlight(tgtEnt?.properties?.highlight);
      const showEdgeLabel =
        Boolean(rel.label) &&
        (labeledRelationshipCount <= 10 ||
          isRelHighlighted ||
          isEndpointActivelyFocused);

      // Edge label rendering — intelligent collision-free capsule style
      if (showEdgeLabel && rel.label) {
        const labelResult = planRelationshipLabel({
          id: relId,
          rawLabel: rel.label,
          route,
          sourceBounds,
          targetBounds,
          obstacles: obstacleBoxes,
          existingLabels: placedLabelBoxes,
          highlight: rel.properties?.highlight as string | undefined,
          lessonId,
        });

        if (labelResult) {
          placedLabelBoxes.push({
            x: labelResult.x,
            y: labelResult.y,
            width: labelResult.width,
            height: labelResult.height,
          });

          for (const labelEl of labelResult.elements) {
            const dslId = (labelEl.customData?.dslId as string) || labelEl.id;
            activeEdgeLabelIds.add(dslId);
            const existing = existingEdgeLabels.get(dslId);
            if (existing) {
              resultElements.push(
                newElementWith(existing as any, {
                  x: labelEl.x,
                  y: labelEl.y,
                  width: labelEl.width,
                  height: labelEl.height,
                  strokeColor: labelEl.strokeColor,
                  backgroundColor: labelEl.backgroundColor,
                  ...(labelEl.type === "text"
                    ? { text: (labelEl as ExcalidrawTextElement).text }
                    : {}),
                  isDeleted: false,
                  customData: {
                    ...(existing.customData ?? {}),
                    ...(labelEl.customData ?? {}),
                    dslId,
                    lessonId,
                    isAiTeaching: true,
                    isEdgeLabel: true,
                  },
                }),
              );
            } else {
              resultElements.push(labelEl);
            }
          }
        }
      }
    }
  }

  // Mark removed edge labels as deleted
  for (const [labelDslId, labelEl] of existingEdgeLabels.entries()) {
    if (!activeEdgeLabelIds.has(labelDslId) && !labelEl.isDeleted) {
      resultElements.push(newElementWith(labelEl, { isDeleted: true }));
    }
  }

  return {
    activeRelationshipIds,
    placedLabelBoxes,
    arrowBindingsByTarget,
  };
}
