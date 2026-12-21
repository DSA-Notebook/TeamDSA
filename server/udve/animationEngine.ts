/**
 * Universal DSA Visualization Engine (UDVE) — Animation & Simulation Engine
 *
 * Stores simulation steps, semantic state diffs, animation action descriptors
 * (move, swap, insert, delete, connect, disconnect, highlight, state_transition,
 * parallel groups), and playback controls. Canonical state remains authoritative.
 */

import {
  UdveError,
  cloneUdve,
  type AnimationAction,
  type AnimationStep,
  type AnimationStepDiff,
  type UdveAnimationState,
  type UdveCanvasState,
  type UdveOperation,
} from "./types";

function computeStepDiff(
  prev: AnimationStep["snapshot"] | null,
  next: AnimationStep["snapshot"],
): AnimationStepDiff {
  const prevInst = prev?.instances ?? {};
  const prevRel = prev?.relationships ?? {};

  const addedComponentIds: string[] = [];
  const removedComponentIds: string[] = [];
  const updatedComponentIds: string[] = [];

  for (const [id, inst] of Object.entries(next.instances)) {
    if (!prevInst[id]) {
      addedComponentIds.push(id);
    } else if (
      prevInst[id].version !== inst.version ||
      JSON.stringify(prevInst[id].properties) !== JSON.stringify(inst.properties) ||
      prevInst[id].visualState !== inst.visualState ||
      prevInst[id].position.x !== inst.position.x ||
      prevInst[id].position.y !== inst.position.y
    ) {
      updatedComponentIds.push(id);
    }
  }
  for (const id of Object.keys(prevInst)) {
    if (!next.instances[id]) {
      removedComponentIds.push(id);
    }
  }

  const addedRelationshipIds: string[] = [];
  const removedRelationshipIds: string[] = [];
  const updatedRelationshipIds: string[] = [];

  for (const [id, rel] of Object.entries(next.relationships)) {
    if (!prevRel[id]) {
      addedRelationshipIds.push(id);
    } else if (
      prevRel[id].version !== rel.version ||
      prevRel[id].visualState !== rel.visualState ||
      prevRel[id].label !== rel.label ||
      prevRel[id].weight !== rel.weight
    ) {
      updatedRelationshipIds.push(id);
    }
  }
  for (const id of Object.keys(prevRel)) {
    if (!next.relationships[id]) {
      removedRelationshipIds.push(id);
    }
  }

  return {
    addedComponentIds,
    removedComponentIds,
    updatedComponentIds,
    addedRelationshipIds,
    removedRelationshipIds,
    updatedRelationshipIds,
  };
}

function captureSnapshot(state: UdveCanvasState): AnimationStep["snapshot"] {
  return {
    instances: cloneUdve(state.instances),
    relationships: cloneUdve(state.relationships),
    groups: cloneUdve(state.groups),
  };
}

export class AnimationEngine {
  public recordStep(
    state: UdveCanvasState,
    input: {
      title?: string;
      explanation: string;
      durationMs?: number;
      operations?: UdveOperation[];
      actions?: AnimationAction[];
      highlightedIds?: string[];
    },
  ): AnimationStep {
    const explanation = input.explanation.trim();
    if (!explanation) {
      throw new UdveError("INVALID_INPUT", "Animation step explanation must be non-empty.");
    }

    const anim = state.animation;
    const prevStep = anim.steps.length > 0 ? anim.steps[anim.steps.length - 1] : null;
    const snapshot = captureSnapshot(state);
    const diff = computeStepDiff(prevStep?.snapshot ?? null, snapshot);

    state.counters.stepSeq += 1;
    const step: AnimationStep = {
      id: `anim_step_${state.counters.stepSeq}`,
      sequenceNumber: anim.steps.length + 1,
      title: input.title?.trim(),
      explanation,
      durationMs: Math.max(100, Math.min(10_000, input.durationMs ?? 700)),
      operations: input.operations ? cloneUdve(input.operations) : [],
      actions: input.actions ? cloneUdve(input.actions) : [],
      highlightedIds: input.highlightedIds
        ? Array.from(new Set(input.highlightedIds))
        : [
            ...diff.addedComponentIds,
            ...diff.updatedComponentIds,
          ],
      diff,
      snapshot,
      createdAt: Date.now(),
    };

    anim.steps.push(step);
    anim.currentStepIndex = anim.steps.length - 1;
    anim.status = "paused";
    anim.updatedAt = Date.now();
    return cloneUdve(step);
  }

  public applyStep(
    state: UdveCanvasState,
    stepIndex: number,
  ): { step: AnimationStep; animation: UdveAnimationState } {
    const anim = state.animation;
    if (
      !Number.isInteger(stepIndex) ||
      stepIndex < 0 ||
      stepIndex >= anim.steps.length
    ) {
      throw new UdveError(
        "INVALID_ANIMATION_STEP",
        `Animation step index ${stepIndex} is out of bounds (0..${Math.max(0, anim.steps.length - 1)}).`,
        { stepIndex, totalSteps: anim.steps.length },
      );
    }

    const step = anim.steps[stepIndex];
    state.instances = cloneUdve(step.snapshot.instances);
    state.relationships = cloneUdve(step.snapshot.relationships);
    state.groups = cloneUdve(step.snapshot.groups);
    anim.currentStepIndex = stepIndex;
    anim.updatedAt = Date.now();

    return {
      step: cloneUdve(step),
      animation: cloneUdve(anim),
    };
  }

  public control(
    state: UdveCanvasState,
    action: "play" | "pause" | "resume" | "next" | "previous" | "reset" | "goto" | "set_speed" | "clear",
    options?: {
      stepIndex?: number;
      speed?: number;
    },
  ): {
    status: UdveAnimationState["status"];
    currentStepIndex: number;
    totalSteps: number;
    speed: number;
    step: AnimationStep | null;
  } {
    const anim = state.animation;
    const now = Date.now();

    switch (action) {
      case "play":
      case "resume": {
        if (anim.steps.length > 0 && anim.currentStepIndex < 0) {
          this.applyStep(state, 0);
        }
        anim.status = anim.steps.length > 0 ? "playing" : "idle";
        anim.updatedAt = now;
        break;
      }
      case "pause": {
        anim.status = "paused";
        anim.updatedAt = now;
        break;
      }
      case "next": {
        if (anim.steps.length === 0) {
          throw new UdveError("EMPTY_ANIMATION", "No animation steps have been recorded yet.");
        }
        const nextIdx = Math.min(anim.currentStepIndex + 1, anim.steps.length - 1);
        this.applyStep(state, nextIdx);
        anim.status = nextIdx === anim.steps.length - 1 ? "completed" : anim.status;
        break;
      }
      case "previous": {
        if (anim.steps.length === 0) {
          throw new UdveError("EMPTY_ANIMATION", "No animation steps have been recorded yet.");
        }
        const prevIdx = Math.max(anim.currentStepIndex - 1, 0);
        this.applyStep(state, prevIdx);
        if (anim.status === "completed") anim.status = "paused";
        break;
      }
      case "goto": {
        if (options?.stepIndex === undefined) {
          throw new UdveError("INVALID_INPUT", "goto requires a numeric stepIndex.");
        }
        this.applyStep(state, options.stepIndex);
        break;
      }
      case "reset": {
        if (anim.steps.length > 0) {
          this.applyStep(state, 0);
        }
        anim.status = anim.steps.length > 0 ? "paused" : "idle";
        anim.updatedAt = now;
        break;
      }
      case "set_speed": {
        const speed = options?.speed ?? 1;
        if (typeof speed !== "number" || !Number.isFinite(speed) || speed <= 0 || speed > 8) {
          throw new UdveError("INVALID_INPUT", "Animation speed must be between 0.1 and 8.");
        }
        anim.speed = Math.round(speed * 100) / 100;
        anim.updatedAt = now;
        break;
      }
      case "clear": {
        anim.steps = [];
        anim.currentStepIndex = -1;
        anim.status = "idle";
        anim.updatedAt = now;
        break;
      }
    }

    const activeStep =
      anim.currentStepIndex >= 0 && anim.currentStepIndex < anim.steps.length
        ? cloneUdve(anim.steps[anim.currentStepIndex])
        : null;

    return {
      status: anim.status,
      currentStepIndex: anim.currentStepIndex,
      totalSteps: anim.steps.length,
      speed: anim.speed,
      step: activeStep,
    };
  }
}
