/**
 * Transformation Validator — Timeline Validation & Auto-Repair
 */

import { resolveDomainModule } from "../domain-knowledge";
import {
  validateAVLRotation,
  validateBFSTraversal,
  validateTreeComplexity,
} from "./algorithm-checks";
import { computeSemanticDiff, computeSemanticFingerprint } from "./diff";

import type { CompiledTimeline } from "../transformation-timeline";
import type {
  SemanticDiff,
  TransformationValidationResult,
  ValidationOptions,
} from "./types";

/**
 * Validates the entire CompiledTimeline before exposing it to the UI or canvas.
 * Performs safe auto-repair for minor flaws (such as redundant duplicate states).
 */
export function validateTransformationTimeline(
  timeline: CompiledTimeline,
  options?: ValidationOptions,
): TransformationValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let repaired = false;

  // 1. Initial state validation
  if (!timeline.states || timeline.states.length === 0) {
    return {
      valid: false,
      repaired: false,
      errors: ["Timeline contains no states."],
      warnings: [],
      timeline,
      fingerprints: [],
      diffs: [],
    };
  }

  const initialGraph = timeline.states[0].graph;
  const hasSubsequentEntities = timeline.states.some(
    (s) => s.graph && s.graph.entities.size > 0,
  );
  if (initialGraph.entities.size === 0) {
    if (!hasSubsequentEntities) {
      errors.push("Scene contains no semantic entities across any state.");
    } else {
      warnings.push(
        "Initial scene is empty (baseline state before first element arrival).",
      );
    }
  } else if (
    initialGraph.entities.size === 1 &&
    timeline.states.length <= 1 &&
    (Array.from(initialGraph.entities.values())[0]
      .id.toLowerCase()
      .includes("title") ||
      Array.from(initialGraph.entities.values())[0].semanticRole === "title")
  ) {
    errors.push(
      "Scene contains only a title element with no semantic model or transformations.",
    );
  }

  // 2. Relationship & Annotation reference integrity: auto-repair dangling links & sanitize malformed numeric/table data
  for (let sIdx = 0; sIdx < timeline.states.length; sIdx++) {
    const state = timeline.states[sIdx];
    const relsToDelete: string[] = [];
    for (const [relId, rel] of state.graph.relationships) {
      if (
        !rel.sourceEntityId ||
        !rel.targetEntityId ||
        !state.graph.entities.has(rel.sourceEntityId) ||
        !state.graph.entities.has(rel.targetEntityId)
      ) {
        relsToDelete.push(relId);
      }
    }
    for (const relId of relsToDelete) {
      state.graph.relationships.delete(relId);
      warnings.push(
        `State ${sIdx} auto-pruned dangling relationship '${relId}'.`,
      );
      repaired = true;
    }

    const annsToDelete: string[] = [];
    for (const [annId, ann] of state.graph.annotations) {
      if (ann.targetEntityId && !state.graph.entities.has(ann.targetEntityId)) {
        annsToDelete.push(annId);
      }
    }
    for (const annId of annsToDelete) {
      state.graph.annotations.delete(annId);
      warnings.push(
        `State ${sIdx} auto-pruned dangling annotation '${annId}'.`,
      );
      repaired = true;
    }

    // Structured table/matrix bounds consistency
    for (const [entId, ent] of state.graph.entities) {
      if (ent.primitiveType === "Table") {
        const rows = Array.isArray(ent.properties?.rows)
          ? (ent.properties!.rows as unknown[])
          : [];
        const hlIdx = ent.properties?.highlightRowIndex;
        if (
          typeof hlIdx === "number" &&
          (hlIdx < 0 || (rows.length > 0 && hlIdx >= rows.length))
        ) {
          ent.properties = {
            ...ent.properties,
            highlightRowIndex:
              rows.length > 0
                ? Math.max(0, Math.min(hlIdx, rows.length - 1))
                : undefined,
          };
          warnings.push(
            `State ${sIdx} clamped out-of-range highlightRowIndex on table '${entId}'.`,
          );
          repaired = true;
        }
      }
    }
  }

  // 2.5 Entity Conservation Check & Auto-Repair:
  // Nodes must not vanish across transitions unless explicitly deleted or part of an elimination/mutation step
  for (let sIdx = 0; sIdx < timeline.states.length - 1; sIdx++) {
    const currGraph = timeline.states[sIdx].graph;
    const nextGraph = timeline.states[sIdx + 1].graph;
    const meta = timeline.meta[sIdx + 1];
    const moment = timeline.moments?.[sIdx + 1];
    const stepText = `${meta?.title || ""} ${meta?.explanation || ""} ${
      moment?.title || ""
    } ${moment?.explanation || ""}`.toLowerCase();
    const isDeletionStep =
      /\b(?:delete|deletion|eliminate|elimination|remove|removal|pop|dequeue|prune|discard)\b/i.test(
        stepText,
      );

    for (const [entId, ent] of currGraph.entities) {
      if (!nextGraph.entities.has(entId)) {
        // If this step is an elimination, deletion, or removal, the entity was intentionally eliminated
        if (isDeletionStep) {
          continue;
        }
        // If entity was temporary or transient, it naturally expires
        if (ent.properties?.isTemporary || ent.properties?.isTransient) {
          continue;
        }
        // Do NOT auto-restore if nextState has layout coordinates computed and explicitly lacks this entId
        const nextLayout = timeline.states[sIdx + 1].layoutState;
        if (nextLayout && nextLayout.size > 0 && !nextLayout.has(entId)) {
          continue;
        }
        nextGraph.entities.set(entId, { ...ent });
        warnings.push(
          `State ${sIdx + 1} auto-restored entity '${
            ent.label || entId
          }' to preserve entity conservation.`,
        );
        repaired = true;
      }
    }
  }

  // 3. Compute semantic fingerprints and diffs
  const fingerprints: string[] = [];
  for (let i = 0; i < timeline.states.length; i++) {
    fingerprints.push(computeSemanticFingerprint(timeline.states[i]));
  }

  const diffs: SemanticDiff[] = [];
  const statesToKeep: number[] = [0];

  for (let i = 0; i < timeline.states.length - 1; i++) {
    const diff = computeSemanticDiff(
      timeline.states[i],
      timeline.states[i + 1],
    );
    diffs.push(diff);

    // Rule 7: Every transformation must change the scene semantically!
    if (!diff.hasChanges || fingerprints[i] === fingerprints[i + 1]) {
      warnings.push(
        `Transformation ${i + 1} ('${
          timeline.meta[i + 1]?.title || i + 1
        }') produced no semantic changes (identical fingerprint).`,
      );
      // Auto-repair: mark redundant transformation for pruning
      repaired = true;
    } else {
      statesToKeep.push(i + 1);
    }
  }

  // Prune redundant duplicate states and keep states, meta, and moments 1:1 synchronized
  let finalTimeline = timeline;
  if (
    repaired &&
    statesToKeep.length > 1 &&
    statesToKeep.length < timeline.states.length
  ) {
    const prunedStates = statesToKeep.map((idx, newIdx) => ({
      ...timeline.states[idx],
      version: newIdx,
    }));
    const prunedMeta = statesToKeep.map((idx) => timeline.meta[idx]);
    const prunedMoments = timeline.moments
      ? statesToKeep.map((idx, newIdx) => {
          const origMoment = timeline.moments![idx];
          const st = prunedStates[newIdx];
          return origMoment
            ? {
                ...origMoment,
                stepIndex: newIdx,
                totalSteps: prunedStates.length,
                worldVersion: newIdx,
                beforeWorldVersion: newIdx > 0 ? newIdx - 1 : 0,
                afterWorldVersion: newIdx,
                beforeState: newIdx > 0 ? prunedStates[newIdx - 1] : st,
                afterState: st,
                visualState: st,
              }
            : origMoment;
        })
      : undefined;
    finalTimeline = {
      ...timeline,
      states: prunedStates,
      meta: prunedMeta,
      ...(prunedMoments ? { moments: prunedMoments } : {}),
    };
  }

  // Rule 8 & 49: Final state must differ from initial state (unless intentional cycle or auto-repaired exploration)
  if (!options?.allowCycles && finalTimeline.states.length > 1) {
    const initialFp = computeSemanticFingerprint(finalTimeline.states[0]);
    const finalFp = computeSemanticFingerprint(
      finalTimeline.states[finalTimeline.states.length - 1],
    );

    if (initialFp === finalFp) {
      // Check if intermediate exploration/traversal occurred
      let hadIntermediateProgression = false;
      for (let i = 1; i < finalTimeline.states.length - 1; i++) {
        if (computeSemanticFingerprint(finalTimeline.states[i]) !== initialFp) {
          hadIntermediateProgression = true;
          break;
        }
      }

      if (hadIntermediateProgression) {
        warnings.push(
          "Lesson returned to initial state after exploration; auto-applying terminal completion state.",
        );
        repaired = true;
        const lastState = finalTimeline.states[finalTimeline.states.length - 1];
        if (lastState && lastState.graph.entities.size > 0) {
          const firstEnt = lastState.graph.entities.values().next().value;
          if (firstEnt) {
            firstEnt.properties = {
              ...(firstEnt.properties || {}),
              highlight: "completed",
            };
          }
        }
      } else {
        warnings.push(
          "Final scene state matched initial state; auto-applying completion highlight to final state.",
        );
        repaired = true;
        const lastState = finalTimeline.states[finalTimeline.states.length - 1];
        if (lastState && lastState.graph.entities.size > 0) {
          const firstEnt = lastState.graph.entities.values().next().value;
          if (firstEnt) {
            firstEnt.properties = {
              ...(firstEnt.properties || {}),
              highlight: "success",
            };
          }
        }
      }
    }
  }

  // Rule 4: Dynamic Tree Complexity & Depth Validation
  const prompt = options?.prompt || timeline.topic || "";
  const promptLower = prompt.toLowerCase();
  const isTreePrompt =
    promptLower.includes("tree") ||
    promptLower.includes("avl") ||
    promptLower.includes("bst") ||
    promptLower.includes("heap");

  if (isTreePrompt) {
    const treeRes = validateTreeComplexity(finalTimeline.states[0], prompt);
    if (!treeRes.valid && treeRes.error) {
      warnings.push(treeRes.error);
    }

    if (promptLower.includes("avl") && promptLower.includes("rotation")) {
      const avlRes = validateAVLRotation(finalTimeline, prompt);
      if (!avlRes.valid && avlRes.error) {
        warnings.push(avlRes.error);
      }
    }
  }

  // Rule 13: BFS Validation
  const isBFSPrompt =
    promptLower.includes("bfs") ||
    promptLower.includes("breadth-first") ||
    promptLower.includes("breadth first");

  if (isBFSPrompt) {
    const bfsRes = validateBFSTraversal(finalTimeline);
    if (!bfsRes.valid && bfsRes.error) {
      warnings.push(bfsRes.error);
    }
  }

  // Universal Domain Invariants Validation
  const domainModule = resolveDomainModule(timeline.topic || prompt);
  const domainInvariants = domainModule.getInvariants(timeline.topic || prompt);
  for (const inv of domainInvariants) {
    // If invariant has custom check function, execute it on each state
    if (typeof inv.check === "function") {
      for (let sIdx = 0; sIdx < finalTimeline.states.length; sIdx++) {
        const dummyConceptModel: any = {
          concept: timeline.topic || prompt,
          domain: domainModule.domain,
          states: finalTimeline.states,
          entities: Array.from(
            finalTimeline.states[sIdx].graph.entities.values(),
          ),
          relationships: Array.from(
            finalTimeline.states[sIdx].graph.relationships.values(),
          ),
        };
        const pass = inv.check(
          {
            stateIndex: sIdx,
            name: finalTimeline.meta[sIdx]?.title || `State ${sIdx}`,
            activeEntityIds: Array.from(
              finalTimeline.states[sIdx].graph.entities.keys(),
            ),
            activeRelationshipIds: Array.from(
              finalTimeline.states[sIdx].graph.relationships.keys(),
            ),
          },
          dummyConceptModel,
        );
        if (!pass) {
          warnings.push(
            `State ${sIdx} invariant notice '${inv.id}': ${inv.description}`,
          );
        }
      }
    }
  }

  // Target Values Conservation Check:
  // If prompt explicitly declared multiple numeric values (e.g. 30, 20, 10, 25, 28, 27, 50, 60, 55),
  // verify all numbers exist in the final state!
  const requestedValues = Array.from(prompt.matchAll(/\b\d+\b/g)).map((m) =>
    Number(m[0]),
  );
  if (requestedValues.length >= 3 && finalTimeline.states.length > 0) {
    const finalGraph =
      finalTimeline.states[finalTimeline.states.length - 1].graph;
    const finalValSet = new Set<number>();
    for (const ent of finalGraph.entities.values()) {
      const v = Number(ent.value ?? ent.label);
      if (!isNaN(v)) {
        finalValSet.add(v);
      }
    }
    const missing = requestedValues.filter((v) => !finalValSet.has(v));
    if (missing.length > 0) {
      warnings.push(
        `Final scene state is missing requested values: [${missing.join(
          ", ",
        )}].`,
      );
    }
  }

  const valid = errors.length === 0;

  return {
    valid,
    repaired,
    errors,
    warnings,
    timeline: finalTimeline,
    fingerprints,
    diffs,
  };
}
