import { expect } from "vitest";
import { reconcileSceneState } from "../ai/scene-reconciler";
import { compileAuthoritativeTimeline } from "../ai/transformation-timeline";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { AuthoritativeSemanticModel } from "../ai/authoritative-model";
import type { BoundingBox } from "../ai/connector-renderer";

export function createSemanticEntity(opts: {
  id: string;
  primitiveType?: string;
  label?: string;
  [key: string]: any;
}) {
  return {
    ...opts,
    id: opts.id,
    type: opts.primitiveType || "GenericEntity",
    label: opts.label || opts.id,
    semanticRole: opts.primitiveType?.toLowerCase() || "entity",
    properties: { ...opts },
  } as any;
}

export function createSemanticRelationship(opts: {
  id: string;
  source: string;
  target: string;
  label?: string;
  [key: string]: any;
}) {
  return {
    ...opts,
    id: opts.id,
    source: opts.source,
    target: opts.target,
    type: "relationship",
    label: opts.label || opts.id,
    properties: { ...opts },
  } as any;
}

export function createSemanticState(opts: {
  id: string;
  name?: string;
  entities?: any;
  relationships?: any;
}) {
  const entityMap = new Map<string, any>();
  if (Array.isArray(opts.entities)) {
    for (const e of opts.entities) {
      entityMap.set(e.id, e);
    }
  } else if (opts.entities && typeof opts.entities.entries === "function") {
    for (const [k, v] of opts.entities.entries()) {
      entityMap.set(k, v);
    }
  }
  const relMap = new Map<string, any>();
  if (Array.isArray(opts.relationships)) {
    for (const r of opts.relationships) {
      relMap.set(r.id, r);
    }
  } else if (
    opts.relationships &&
    typeof opts.relationships.entries === "function"
  ) {
    for (const [k, v] of opts.relationships.entries()) {
      relMap.set(k, v);
    }
  }
  return {
    id: opts.id,
    name: opts.name || opts.id,
    entities: entityMap,
    relationships: relMap,
    timestamp: Date.now(),
  } as any;
}

export function createConfidence(
  value: number,
  level: any = "KNOWN",
  reason = "Verified",
) {
  return {
    value,
    level,
    reason,
    source: "computation",
  };
}

// ============================================================================
// Geometry Helpers for Spatial Property Testing
// ============================================================================
export function doBoxesOverlap(a: BoundingBox, b: BoundingBox, margin = 2): boolean {
  return !(
    a.x + a.width + margin <= b.x ||
    b.x + b.width + margin <= a.x ||
    a.y + a.height + margin <= b.y ||
    b.y + b.height + margin <= a.y
  );
}

export function getElementBounds(el: ExcalidrawElement): BoundingBox {
  return {
    x: el.x,
    y: el.y,
    width: el.width,
    height: el.height,
  };
}

// Helper to run universal verification on any AuthoritativeSemanticModel
export function verifySceneProperties(
  model: AuthoritativeSemanticModel,
  domainName: string,
) {
  if (!model.world && model.states?.[0]) {
    model.world = {
      entities: Array.from(model.states[0].entities.values()),
      relationships: Array.from(model.states[0].relationships.values()),
      states: [],
    } as any;
  }
  const timeline = compileAuthoritativeTimeline(model);
  expect(timeline.states.length).toBeGreaterThanOrEqual(1);

  for (let sIdx = 0; sIdx < timeline.states.length; sIdx++) {
    const state = timeline.states[sIdx];
    const reconcileRes = reconcileSceneState(state, [], timeline.lessonId);
    const elements = reconcileRes.elements.filter((e) => !e.isDeleted);

    // Separate elements by category
    const primaryEls: ExcalidrawElement[] = [];
    const labelEls: ExcalidrawElement[] = [];
    const arrowEls: ExcalidrawElement[] = [];
    const textStrings: string[] = [];

    for (const el of elements) {
      if (el.customData?.isEdgeLabel && el.type === "text") {
        labelEls.push(el);
      } else if ((el.type as string) === "arrow") {
        arrowEls.push(el);
      } else if (
        (el.type as string) !== "arrow" &&
        !el.customData?.isEdgeLabel &&
        !el.customData?.isDiagnostic
      ) {
        primaryEls.push(el);
      }
      if (el.type === "text" && "text" in el) {
        textStrings.push((el as any).text);
      }
    }

    // PROPERTY 1: Zero Primary-Primary Overlaps between distinct entities
    for (let i = 0; i < primaryEls.length; i++) {
      for (let j = i + 1; j < primaryEls.length; j++) {
        const elA = primaryEls[i];
        const elB = primaryEls[j];

        // Sub-elements belonging to the same entity (e.g. bound text, header, or same group)
        if (
          (elA as any).containerId === elB.id ||
          (elB as any).containerId === elA.id
        ) {
          continue;
        }
        if (elA.id.startsWith(elB.id) || elB.id.startsWith(elA.id)) {
          continue;
        }
        if (
          elA.groupIds?.length &&
          elB.groupIds?.length &&
          elA.groupIds.some((g) => elB.groupIds.includes(g))
        ) {
          continue;
        }

        const bA = getElementBounds(elA);
        const bB = getElementBounds(elB);
        const overlap = doBoxesOverlap(bA, bB, 2);
        expect(
          overlap,
          `[${domainName} State ${sIdx}] Primary entities overlap: ${elA.id} and ${elB.id}`,
        ).toBe(false);
      }
    }

    // PROPERTY 2: Zero Primary-EdgeLabel Overlaps
    for (const label of labelEls) {
      const lBox = getElementBounds(label);
      for (const prim of primaryEls) {
        const pBox = getElementBounds(prim);
        const overlap = doBoxesOverlap(lBox, pBox, 2);
        expect(
          overlap,
          `[${domainName} State ${sIdx}] Edge label '${
            (label as any).text
          }' overlaps node '${prim.id}'`,
        ).toBe(false);
      }
    }

    // PROPERTY 3: Zero Raw Serialization or Unescaped HTML in Canvas Text
    for (const str of textStrings) {
      expect(str).not.toContain("[object Object]");
      expect(str).not.toMatch(/^entity_[0-9a-f]{8,}:/);
    }

    // PROPERTY 4: Zero Duplicate Element IDs
    const ids = new Set<string>();
    for (const el of elements) {
      expect(
        ids.has(el.id),
        `[${domainName}] Duplicate element ID: ${el.id}`,
      ).toBe(false);
      ids.add(el.id);
    }
  }
}
