/**
 * Generic concept layout strategy for multi-rank DAGs, pipelines, and dense networks.
 */

import type { SceneGraph, SemanticEntity } from "../../scene-graph";
import type {
  CanvasViewportConstraints,
  GraphEdgeInput,
  GraphNodeInput,
  LayoutBounds,
  LayoutPoint,
  UsableCanvasRegion,
} from "../types";
import {
  checkAABBCollision,
  computeSceneBounds,
} from "../collision-and-geometry";
import { deriveEntityBounds } from "../entity-bounds";
import { computeGraphLayout } from "../graph-layout";

export function layoutGenericDagScene(
  graph: SceneGraph,
  entityList: SemanticEntity[],
  activeEntities: SemanticEntity[],
  dirAdj: Map<string, string[]>,
  inDegrees: Map<string, number>,
  outDegrees: Map<string, number>,
  resolveEntityId: (idOrLabel: string) => string,
  origin: LayoutPoint,
  usableRegion: UsableCanvasRegion,
  positions: Map<string, LayoutPoint>,
  hasDirectedCycle: boolean,
  conceptType: string | undefined,
  explicitStrategy: unknown,
  previousLayout?: Map<string, LayoutPoint>,
  viewport?: CanvasViewportConstraints,
): void {
    // Multi-Rank DAG / Pipeline Layout (supports both acyclic DAGs and pipelines with feedback back-edges)
    const isLegendLikeBox = (e: SemanticEntity): boolean => {
      const role = (e.semanticRole || "").toLowerCase();
      const s = `${e.id} ${e.label || ""}`.toLowerCase();
      return (
        role === "legend" ||
        role === "summary" ||
        role === "complexity" ||
        /^(?:legend|key|complexity|summary|note)[-_]?/i.test(e.id) ||
        /\b(?:legend|color key|arrows\s*=)\b/i.test(s)
      );
    };

    const isSummaryBannerBox = (e: SemanticEntity): boolean => {
      const role = (e.semanticRole || "").toLowerCase();
      const s = `${e.id} ${e.label || ""}`.toLowerCase();
      return (
        role === "summary" ||
        role === "overview" ||
        role === "banner" ||
        /^(?:end[-_ ]to[-_ ]end|overview|flow[-_ ]summary|summary[-_ ]banner)/i.test(
          s.trim(),
        ) ||
        /\bend-to-end flow\b/i.test(s)
      );
    };

    const connectedEntities = activeEntities.filter(
      (e) => (inDegrees.get(e.id) ?? 0) > 0 || (outDegrees.get(e.id) ?? 0) > 0,
    );
    const disconnectedEntities = activeEntities.filter(
      (e) => (inDegrees.get(e.id) ?? 0) === 0 && (outDegrees.get(e.id) ?? 0) === 0,
    );

    const hasConnectedDag =
      connectedEntities.length >= 3 && disconnectedEntities.length > 0;
    const dagEntities = hasConnectedDag ? connectedEntities : activeEntities;
    const summaryBannerBoxes = hasConnectedDag
      ? disconnectedEntities.filter(isSummaryBannerBox)
      : [];
    const legendSideBoxes = hasConnectedDag
      ? disconnectedEntities.filter(
          (e) => !isSummaryBannerBox(e) && isLegendLikeBox(e),
        )
      : [];
    const tierHeaderBoxes = hasConnectedDag
      ? disconnectedEntities.filter(
          (e) => !isSummaryBannerBox(e) && !isLegendLikeBox(e),
        )
      : [];

    // Identify cycle back-edges via DFS so feedback edges don't distort rank layering
    const dagEntityIds = new Set(dagEntities.map((e) => e.id));
    const backEdges = new Set<string>();
    const rankDfsColor = new Map<string, 0 | 1 | 2>();
    for (const e of dagEntities) rankDfsColor.set(e.id, 0);
    const markBackEdges = (u: string) => {
      rankDfsColor.set(u, 1);
      for (const v of dirAdj.get(u) || []) {
        if (!dagEntityIds.has(v)) continue;
        const c = rankDfsColor.get(v) ?? 0;
        if (c === 1) {
          backEdges.add(`${u}->${v}`);
        } else if (c === 0) {
          markBackEdges(v);
        }
      }
      rankDfsColor.set(u, 2);
    };
    for (const e of dagEntities) {
      if ((inDegrees.get(e.id) ?? 0) === 0 && rankDfsColor.get(e.id) === 0) {
        markBackEdges(e.id);
      }
    }
    for (const e of dagEntities) {
      if (rankDfsColor.get(e.id) === 0) {
        markBackEdges(e.id);
      }
    }

    const dagInDegrees = new Map<string, number>();
    for (const e of dagEntities) dagInDegrees.set(e.id, 0);
    for (const rel of graph.relationships.values()) {
      const src = resolveEntityId(rel.sourceEntityId);
      const tgt = resolveEntityId(rel.targetEntityId);
      if (
        dagEntityIds.has(src) &&
        dagEntityIds.has(tgt) &&
        src !== tgt &&
        !backEdges.has(`${src}->${tgt}`)
      ) {
        dagInDegrees.set(tgt, (dagInDegrees.get(tgt) ?? 0) + 1);
      }
    }

    const ranks = new Map<string, number>();
    for (const entity of dagEntities) {
      if ((dagInDegrees.get(entity.id) ?? 0) === 0) {
        ranks.set(entity.id, 0);
      }
    }

    // Propagate ranks along forward (non-back-edge) relationships
    for (let iter = 0; iter < dagEntities.length; iter++) {
      let changed = false;
      for (const rel of graph.relationships.values()) {
        const src = resolveEntityId(rel.sourceEntityId);
        const tgt = resolveEntityId(rel.targetEntityId);
        if (backEdges.has(`${src}->${tgt}`)) continue;
        const srcRank = ranks.get(src);
        if (srcRank != null && dagInDegrees.has(tgt)) {
          const currTargetRank = ranks.get(tgt) ?? 0;
          if (srcRank + 1 > currTargetRank) {
            ranks.set(tgt, srcRank + 1);
            changed = true;
          }
        }
      }
      if (!changed) break;
    }

    // Fallback: any entity with unset rank defaults to 0
    for (const entity of dagEntities) {
      if (!ranks.has(entity.id)) {
        ranks.set(entity.id, 0);
      }
    }

    const dagRankCount = new Set(ranks.values()).size;
    const isAcyclicMultiLayerDag =
      !hasDirectedCycle &&
      Array.from(graph.relationships.values()).length > 0 &&
      dagRankCount >= 2;

    const relCount = Array.from(graph.relationships.values()).length;
    const n = dagEntities.length;
    const isDense = n >= 3 && relCount >= n;
    const edgePairs = new Set<string>();
    let bidirCount = 0;
    for (const rel of graph.relationships.values()) {
      const src = resolveEntityId(rel.sourceEntityId);
      const tgt = resolveEntityId(rel.targetEntityId);
      const fwd = `${src}→${tgt}`;
      const rev = `${tgt}→${src}`;
      if (edgePairs.has(rev)) {
        bidirCount++;
      }
      edgePairs.add(fwd);
    }
    const hasManyBidirEdges = bidirCount >= Math.ceil(n / 2);

    const isPipelineOrDag =
      explicitStrategy === "dag" ||
      explicitStrategy === "flow" ||
      explicitStrategy === "pipeline" ||
      conceptType === "pipeline" ||
      conceptType === "ProcessPipeline" ||
      conceptType === "dag" ||
      conceptType === "flow" ||
      isAcyclicMultiLayerDag ||
      dagRankCount >= 3 ||
      (typeof conceptType === "string" &&
        conceptType.toLowerCase().includes("pipeline"));

    // Only use circular network layout for dense undirected/bidirectional graphs, NEVER for multi-layer DAGs/pipelines
    const useNetworkLayout =
      (isDense || hasManyBidirEdges) &&
      !isPipelineOrDag &&
      !isAcyclicMultiLayerDag &&
      explicitStrategy !== "pipeline" &&
      explicitStrategy !== "sequence" &&
      explicitStrategy !== "swimlane" &&
      explicitStrategy !== "interaction" &&
      graph.metadata?.readingDirection !== "top_to_bottom";

    if (useNetworkLayout) {
      const graphNodeInputs: GraphNodeInput[] = dagEntities.map((e) => {
        const b = deriveEntityBounds(e);
        return {
          id: e.id,
          label: e.label || String(e.value ?? e.id),
          width: b.width,
          height: b.height,
        };
      });
      const graphEdgeInputs: GraphEdgeInput[] = Array.from(
        graph.relationships.values(),
      ).map((r) => ({
        from: resolveEntityId(r.sourceEntityId),
        to: resolveEntityId(r.targetEntityId),
        weight: r.properties?.weight as number | undefined,
        label: r.label,
        directed: r.properties?.directed !== false,
      }));

      const networkLayout = computeGraphLayout(
        graphNodeInputs,
        graphEdgeInputs,
        origin,
        graph.metadata?.focalEntityId as string | undefined,
      );

      let canReuseNet =
        previousLayout !== undefined &&
        dagEntities.every((e) => previousLayout.has(e.id));
      if (canReuseNet && previousLayout) {
        const prevBoxes = dagEntities.map((e) =>
          deriveEntityBounds(e, previousLayout.get(e.id)!),
        );
        for (let i = 0; i < prevBoxes.length && canReuseNet; i++) {
          for (let j = i + 1; j < prevBoxes.length; j++) {
            if (checkAABBCollision(prevBoxes[i], prevBoxes[j], 16)) {
              canReuseNet = false;
              break;
            }
          }
        }
      }

      for (const entity of dagEntities) {
        const pos =
          (canReuseNet ? previousLayout!.get(entity.id) : undefined) ??
          networkLayout.positions.get(entity.id);
        if (pos) {
          positions.set(entity.id, pos);
        }
      }
    } else {
      // Group connected entities by rank
      const rankGroups = new Map<number, SemanticEntity[]>();
      for (const entity of dagEntities) {
        const rank = ranks.get(entity.id) ?? 0;
        const group = rankGroups.get(rank) ?? [];
        group.push(entity);
        rankGroups.set(rank, group);
      }

      const distinctRanks = Array.from(rankGroups.keys()).sort((a, b) => a - b);
      const allAtRankZero = distinctRanks.length === 1 && distinctRanks[0] === 0;

      // Multi-Pass Barycenter + Adjacent-Swap Crossing Minimization
      // Uses previousLayout only as a deterministic tie-breaker to preserve relative order stability.
      const undirectedNbrs = new Map<string, string[]>();
      for (const ent of dagEntities) undirectedNbrs.set(ent.id, []);
      for (const rel of graph.relationships.values()) {
        const s = resolveEntityId(rel.sourceEntityId);
        const t = resolveEntityId(rel.targetEntityId);
        if (undirectedNbrs.has(s) && undirectedNbrs.has(t) && s !== t) {
          undirectedNbrs.get(s)!.push(t);
          undirectedNbrs.get(t)!.push(s);
        }
      }

      const sortRankByNbrs = (currRankIdx: number, refRankIdx: number) => {
        const refList = rankGroups.get(refRankIdx) ?? [];
        const currList = rankGroups.get(currRankIdx) ?? [];
        if (refList.length === 0 || currList.length <= 1) return;
        const refPos = new Map<string, number>();
        refList.forEach((e, idx) => refPos.set(e.id, idx));
        const bary = new Map<string, number>();
        currList.forEach((e, origIdx) => {
          const matches = (undirectedNbrs.get(e.id) ?? []).filter((id) =>
            refPos.has(id),
          );
          if (matches.length > 0) {
            bary.set(
              e.id,
              matches.reduce((s, id) => s + refPos.get(id)!, 0) /
                matches.length,
            );
          } else {
            bary.set(e.id, origIdx);
          }
        });
        currList.sort((a, b) => {
          const diff = bary.get(a.id)! - bary.get(b.id)!;
          if (Math.abs(diff) > 1e-6) return diff;
          const prevA = previousLayout?.get(a.id);
          const prevB = previousLayout?.get(b.id);
          if (prevA && prevB) {
            return prevA.y - prevB.y || prevA.x - prevB.x;
          }
          return 0;
        });
      };

      for (let sweep = 0; sweep < 5; sweep++) {
        for (let i = 1; i < distinctRanks.length; i++) {
          sortRankByNbrs(distinctRanks[i], distinctRanks[i - 1]);
        }
        for (let i = distinctRanks.length - 2; i >= 0; i--) {
          sortRankByNbrs(distinctRanks[i], distinctRanks[i + 1]);
        }
      }

      // Adjacent-pair crossing reduction pass within each rank
      const countCrossingsBetween = (
        listA: SemanticEntity[],
        listB: SemanticEntity[],
      ): number => {
        const posA = new Map<string, number>();
        const posB = new Map<string, number>();
        listA.forEach((e, i) => posA.set(e.id, i));
        listB.forEach((e, i) => posB.set(e.id, i));
        const pairEdges: Array<[number, number]> = [];
        for (const eA of listA) {
          const idxA = posA.get(eA.id)!;
          for (const nbr of undirectedNbrs.get(eA.id) || []) {
            const idxB = posB.get(nbr);
            if (idxB !== undefined) {
              pairEdges.push([idxA, idxB]);
            }
          }
        }
        let crossings = 0;
        for (let i = 0; i < pairEdges.length; i++) {
          for (let j = i + 1; j < pairEdges.length; j++) {
            const [a1, b1] = pairEdges[i];
            const [a2, b2] = pairEdges[j];
            if ((a1 < a2 && b1 > b2) || (a1 > a2 && b1 < b2)) {
              crossings++;
            }
          }
        }
        return crossings;
      };

      for (let rIdx = 0; rIdx < distinctRanks.length; rIdx++) {
        const currList = rankGroups.get(distinctRanks[rIdx]) ?? [];
        if (currList.length <= 1) continue;
        const prevList =
          rIdx > 0 ? rankGroups.get(distinctRanks[rIdx - 1]) ?? [] : [];
        const nextList =
          rIdx < distinctRanks.length - 1
            ? rankGroups.get(distinctRanks[rIdx + 1]) ?? []
            : [];
        for (let pass = 0; pass < currList.length; pass++) {
          let swapped = false;
          for (let k = 0; k < currList.length - 1; k++) {
            const before =
              (prevList.length > 0 ? countCrossingsBetween(prevList, currList) : 0) +
              (nextList.length > 0 ? countCrossingsBetween(currList, nextList) : 0);
            const tmp = currList[k];
            currList[k] = currList[k + 1];
            currList[k + 1] = tmp;
            const after =
              (prevList.length > 0 ? countCrossingsBetween(prevList, currList) : 0) +
              (nextList.length > 0 ? countCrossingsBetween(currList, nextList) : 0);
            if (after < before) {
              swapped = true;
            } else {
              currList[k + 1] = currList[k];
              currList[k] = tmp;
            }
          }
          if (!swapped) break;
        }
      }

      // Check whether ALL primary DAG entities already have collision-free previous positions
      // AND belong to the exact same entity set & rank count (no newly added nodes or rank shifts)
      let canReuseAllDagPositions =
        previousLayout !== undefined &&
        dagEntities.length > 0 &&
        dagEntities.every((e) => previousLayout.has(e.id));

      if (canReuseAllDagPositions && previousLayout) {
        // Also ensure no entity from previousLayout was removed and current entities don't collide
        const prevBoxes: LayoutBounds[] = [];
        for (const ent of dagEntities) {
          const pp = previousLayout.get(ent.id)!;
          prevBoxes.push(deriveEntityBounds(ent, pp));
        }
        for (let i = 0; i < prevBoxes.length && canReuseAllDagPositions; i++) {
          for (let j = i + 1; j < prevBoxes.length; j++) {
            if (checkAABBCollision(prevBoxes[i], prevBoxes[j], 20)) {
              canReuseAllDagPositions = false;
              break;
            }
          }
        }
        // Check if previousLayout still respects current rank progression direction
        if (canReuseAllDagPositions && distinctRanks.length >= 2) {
          for (const rel of graph.relationships.values()) {
            const src = resolveEntityId(rel.sourceEntityId);
            const tgt = resolveEntityId(rel.targetEntityId);
            if (backEdges.has(`${src}->${tgt}`)) continue;
            const rSrc = ranks.get(src);
            const rTgt = ranks.get(tgt);
            if (rSrc !== undefined && rTgt !== undefined && rSrc < rTgt) {
              const pS = previousLayout.get(src);
              const pT = previousLayout.get(tgt);
              if (pS && pT) {
                const sBounds = deriveEntityBounds(
                  dagEntities.find((e) => e.id === src)!,
                  pS,
                );
                const tBounds = deriveEntityBounds(
                  dagEntities.find((e) => e.id === tgt)!,
                  pT,
                );
                // If an earlier step placed them on the wrong side or too close (<24px), force clean relayout
                if (
                  pT.x < pS.x + sBounds.width * 0.5 &&
                  pT.y < pS.y + sBounds.height * 0.5
                ) {
                  canReuseAllDagPositions = false;
                  break;
                }
                if (checkAABBCollision(sBounds, tBounds, 24)) {
                  canReuseAllDagPositions = false;
                  break;
                }
              }
            }
          }
        }
      }

      if (canReuseAllDagPositions && previousLayout) {
        for (const ent of dagEntities) {
          positions.set(ent.id, previousLayout.get(ent.id)!);
        }
        for (const hdr of [...tierHeaderBoxes, ...summaryBannerBoxes, ...legendSideBoxes]) {
          if (previousLayout.has(hdr.id)) {
            positions.set(hdr.id, previousLayout.get(hdr.id)!);
          }
        }
      } else if (allAtRankZero && dagEntities.length > 4) {
        // Balanced 2D Grid Layout adapts columns to available canvas aspect ratio
        const targetCols = Math.max(
          2,
          Math.min(
            5,
            usableRegion.aspectRatio >= 1.35
              ? Math.ceil(Math.sqrt(dagEntities.length * 1.4))
              : Math.ceil(Math.sqrt(dagEntities.length)),
          ),
        );
        const cellGapX = Math.max(44, Math.round(usableRegion.usableWidth * 0.035));
        const cellGapY = Math.max(36, Math.round(usableRegion.usableHeight * 0.045));

        const colWidths: number[] = new Array(targetCols).fill(120);
        const rowHeights: number[] = [];

        for (let i = 0; i < dagEntities.length; i++) {
          const col = i % targetCols;
          const row = Math.floor(i / targetCols);
          const b = deriveEntityBounds(dagEntities[i]);
          colWidths[col] = Math.max(colWidths[col], b.width);
          rowHeights[row] = Math.max(rowHeights[row] ?? 0, b.height);
        }

        const bannerOffsetY =
          summaryBannerBoxes.length > 0
            ? summaryBannerBoxes.reduce(
                (acc, bEnt) => acc + deriveEntityBounds(bEnt).height + 24,
                0,
              )
            : 0;

        for (let i = 0; i < dagEntities.length; i++) {
          const ent = dagEntities[i];
          const col = i % targetCols;
          const row = Math.floor(i / targetCols);
          let x = origin.x;
          for (let c = 0; c < col; c++) {
            x += colWidths[c] + cellGapX;
          }
          let y = origin.y + bannerOffsetY;
          for (let r = 0; r < row; r++) {
            y += rowHeights[r] + cellGapY;
          }
          positions.set(ent.id, { x, y });
        }
      } else {
        // Analyze corridor edge density and inter-rank label widths for Dynamic Spacing Engine
        let maxCorridorEdges = 0;
        const corridorCounts = new Map<string, number>();
        let maxInterRankLabelWidth = 0;
        for (const rel of graph.relationships.values()) {
          const src = resolveEntityId(rel.sourceEntityId);
          const tgt = resolveEntityId(rel.targetEntityId);
          const rSrc = ranks.get(src);
          const rTgt = ranks.get(tgt);
          if (rSrc !== undefined && rTgt !== undefined && rSrc !== rTgt) {
            const key = `${Math.min(rSrc, rTgt)}-${Math.max(rSrc, rTgt)}`;
            const cnt = (corridorCounts.get(key) ?? 0) + 1;
            corridorCounts.set(key, cnt);
            maxCorridorEdges = Math.max(maxCorridorEdges, cnt);
            const lbl =
              rel.label || (rel.properties?.label as string | undefined) || "";
            if (lbl) {
              maxInterRankLabelWidth = Math.max(
                maxInterRankLabelWidth,
                Math.min(180, lbl.length * 7.5 + 32),
              );
            }
          }
        }

        const isVerticalSingleChain =
          distinctRanks.length >= 5 &&
          Array.from(rankGroups.values()).every((g) => g.length <= 1);
        const explicitVerticalOnly =
          explicitStrategy === "interaction" ||
          explicitStrategy === "swimlane" ||
          explicitStrategy === "memory";

        const maxNodesInAnyRank = Math.max(
          ...Array.from(rankGroups.values()).map((g) => g.length),
          1,
        );

        // Adaptive canvas orientation: landscape viewports prefer left_to_right layered progression
        // unless explicit vertical interaction/memory or strongly portrait viewport with manageable ranks
        const preferVertical =
          !isVerticalSingleChain &&
          (explicitVerticalOnly ||
            (graph.metadata?.readingDirection === "top_to_bottom" &&
              usableRegion.aspectRatio < 1.05 &&
              maxCorridorEdges < 4));

        const bannerAllowanceY =
          summaryBannerBoxes.length > 0
            ? summaryBannerBoxes.reduce(
                (acc, bEnt) => acc + deriveEntityBounds(bEnt).height + 32,
                0,
              )
            : 0;
        const tierHeaderAllowance = tierHeaderBoxes.length > 0 ? 64 : 0;

        if (preferVertical) {
          // Multi-Rank DAG Vertical Progression (Top to Bottom) with dedicated left header gutter
          const maxHeaderW =
            tierHeaderBoxes.length > 0
              ? Math.max(...tierHeaderBoxes.map((h) => deriveEntityBounds(h).width), 130) + 36
              : 0;
          const dagStartX = origin.x + maxHeaderW;
          let currentY = origin.y + bannerAllowanceY;

          const rowGap = Math.max(
            84,
            Math.min(
              180,
              Math.max(
                maxCorridorEdges * 18 + 48,
                maxInterRankLabelWidth > 0 ? Math.round(maxInterRankLabelWidth * 0.45 + 64) : 84,
              ),
            ),
          );
          const colGap = Math.max(
            56,
            Math.min(
              120,
              Math.round((usableRegion.usableWidth - maxHeaderW) / Math.max(maxNodesInAnyRank, 2) * 0.3),
            ),
          );

          const rankWidths = new Map<number, number>();
          const rankMaxHeights = new Map<number, number>();

          for (const [rank, ents] of rankGroups.entries()) {
            let maxH = 50;
            let totalW = 0;
            for (let i = 0; i < ents.length; i++) {
              const b = deriveEntityBounds(ents[i]);
              maxH = Math.max(maxH, b.height);
              totalW += b.width + (i > 0 ? colGap : 0);
            }
            rankMaxHeights.set(rank, maxH);
            rankWidths.set(rank, totalW);
          }

          const maxOverallWidth = Math.max(...Array.from(rankWidths.values()), 160);
          const targetAreaW = Math.max(maxOverallWidth, usableRegion.usableWidth - maxHeaderW - 40);
          const centerX = dagStartX + targetAreaW / 2;

          for (let rIdx = 0; rIdx < distinctRanks.length; rIdx++) {
            const rank = distinctRanks[rIdx];
            const ents = rankGroups.get(rank) ?? [];
            const rowH = rankMaxHeights.get(rank) ?? 60;
            const totalW = rankWidths.get(rank) ?? 140;
            let currentX = Math.max(dagStartX, centerX - totalW / 2);

            for (const ent of ents) {
              const b = deriveEntityBounds(ent);
              const nodeY = currentY + Math.round((rowH - b.height) / 2);
              positions.set(ent.id, { x: Math.round(currentX), y: Math.round(nodeY) });
              currentX += b.width + colGap;
            }

            // Place matching disconnected tier header cleanly in left gutter (zero node overlap)
            if (rIdx < tierHeaderBoxes.length) {
              const hdr = tierHeaderBoxes[rIdx];
              const hb = deriveEntityBounds(hdr);
              positions.set(hdr.id, {
                x: origin.x,
                y: Math.round(currentY + (rowH - hb.height) / 2),
              });
            }

            currentY += rowH + rowGap;
          }
        } else {
          // Adaptive Multi-Rank DAG / Layered Network (Left to Right)
          const densityColGap = Math.max(
            120,
            Math.min(260, maxCorridorEdges * 22 + 80),
            maxInterRankLabelWidth > 0 ? maxInterRankLabelWidth + 56 : 120,
          );
          const rankHeights = new Map<number, number>();
          const rankMaxWidths = new Map<number, number>();

          const rowGap = Math.max(
            48,
            Math.min(
              112,
              Math.round(
                (usableRegion.usableHeight - tierHeaderAllowance - bannerAllowanceY) /
                  Math.max(maxNodesInAnyRank * 2.1, 3),
              ),
            ),
          );

          for (const [rank, ents] of rankGroups.entries()) {
            let maxW = 80;
            let totalH = 0;
            for (let i = 0; i < ents.length; i++) {
              const b = deriveEntityBounds(ents[i]);
              maxW = Math.max(maxW, b.width);
              totalH += b.height + (i > 0 ? rowGap : 0);
            }
            rankMaxWidths.set(rank, maxW);
            rankHeights.set(rank, totalH);
          }

          // Compute Adaptive ColGap expanding naturally into usable canvas width
          const sumRankWidths = Array.from(rankMaxWidths.values()).reduce(
            (s, w) => s + w,
            0,
          );
          const gapSlots = Math.max(1, distinctRanks.length - 1);
          const adaptiveCanvasGap = Math.round(
            (usableRegion.usableWidth * 0.86 - sumRankWidths) / gapSlots,
          );
          const colGap = Math.max(
            densityColGap,
            Math.min(280, Number.isFinite(adaptiveCanvasGap) ? adaptiveCanvasGap : densityColGap),
          );

          const totalDagWidth = sumRankWidths + gapSlots * colGap;
          let currentX = Math.max(
            origin.x,
            origin.x + Math.round((usableRegion.usableWidth - totalDagWidth) / 2),
          );

          const maxOverallHeight = Math.max(
            ...Array.from(rankHeights.values()),
            120,
          );
          const dagStartY = origin.y + bannerAllowanceY + tierHeaderAllowance;
          const centerY =
            dagStartY +
            Math.max(
              maxOverallHeight / 2,
              Math.round(
                (usableRegion.usableHeight - tierHeaderAllowance - bannerAllowanceY) / 2,
              ),
            );

          for (let rIdx = 0; rIdx < distinctRanks.length; rIdx++) {
            const rank = distinctRanks[rIdx];
            const ents = rankGroups.get(rank) ?? [];
            const colW = rankMaxWidths.get(rank) ?? 120;
            const totalH = rankHeights.get(rank) ?? 100;
            let currentY = Math.max(dagStartY, Math.round(centerY - totalH / 2));
            const colTopY = currentY;

            for (const ent of ents) {
              const b = deriveEntityBounds(ent);
              const nodeX = currentX + Math.round((colW - b.width) / 2);
              positions.set(ent.id, { x: Math.round(nodeX), y: Math.round(currentY) });
              currentY += b.height + rowGap;
            }

            // Place matching tier header centered cleanly ABOVE its rank column
            if (rIdx < tierHeaderBoxes.length) {
              const hdr = tierHeaderBoxes[rIdx];
              const hb = deriveEntityBounds(hdr);
              positions.set(hdr.id, {
                x: Math.round(currentX + (colW - hb.width) / 2),
                y: Math.max(origin.y + bannerAllowanceY, colTopY - hb.height - 20),
              });
            }

            currentX += colW + colGap;
          }
        }
      }
    }

    // Place summary/overview banners cleanly centered ABOVE the primary scene bounds
    const currentBoxes: LayoutBounds[] = [];
    for (const [id, pt] of positions.entries()) {
      const ent = entityList.find((e) => e.id === id);
      if (ent) currentBoxes.push(deriveEntityBounds(ent, pt));
    }
    const primarySceneBounds = computeSceneBounds(currentBoxes);
    if (summaryBannerBoxes.length > 0) {
      let bannerY = origin.y;
      const dagCenterX =
        primarySceneBounds.width > 0
          ? primarySceneBounds.x + primarySceneBounds.width / 2
          : origin.x + usableRegion.usableWidth / 2;
      for (const banner of summaryBannerBoxes) {
        if (!positions.has(banner.id)) {
          const bb = deriveEntityBounds(banner);
          const bx = Math.max(origin.x, Math.round(dagCenterX - bb.width / 2));
          // Ensure banner sits strictly above primarySceneBounds if primary already reached origin.y
          const safeBannerY =
            primarySceneBounds.width > 0 &&
            bannerY + bb.height + 24 > primarySceneBounds.y
              ? Math.max(20, primarySceneBounds.y - bb.height - 28)
              : bannerY;
          positions.set(banner.id, { x: bx, y: safeBannerY });
          bannerY += bb.height + 20;
        }
      }
    }

    // Place any leftover unplaced header/legend boxes cleanly outside the primary bounds
    let sideCursorY = primarySceneBounds.y > 0 ? primarySceneBounds.y : origin.y;
    const sideX =
      primarySceneBounds.width > 0
        ? primarySceneBounds.x + primarySceneBounds.width + 48
        : origin.x;
    for (const box of [...tierHeaderBoxes, ...legendSideBoxes]) {
      if (!positions.has(box.id)) {
        const b = deriveEntityBounds(box);
        positions.set(box.id, { x: sideX, y: sideCursorY });
        sideCursorY += b.height + 24;
      }
    }
}
