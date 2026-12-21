/**
 * Universal DSA Visualization Engine (UDVE) — Relationship Engine
 *
 * Manages explicit, validated relationships between component instances:
 * parent_child, next, previous, pointer, directed/undirected/weighted/curved/
 * bidirectional edges, dependency, ownership, and containment.
 * Ensures endpoint validity, dynamic perimeter re-anchoring, and safe cascade deletion.
 */

import {
  UdveError,
  cloneUdve,
  type AnchorPoint,
  type RelationshipDirection,
  type RelationshipKind,
  type UdveCanvasState,
  type VisualComponentInstance,
  type VisualRelationship,
  type VisualStateKind,
} from "./types";

const MAX_RELATIONSHIPS_PER_CANVAS = 1500;

function defaultDirectionForKind(kind: RelationshipKind): RelationshipDirection {
  switch (kind) {
    case "undirected_edge":
      return "none";
    case "bidirectional_edge":
      return "bidirectional";
    default:
      return "forward";
  }
}

export function computePerimeterAnchor(
  from: VisualComponentInstance,
  to: VisualComponentInstance,
): AnchorPoint {
  const cx1 = from.position.x + from.dimensions.width / 2;
  const cy1 = from.position.y + from.dimensions.height / 2;
  const cx2 = to.position.x + to.dimensions.width / 2;
  const cy2 = to.position.y + to.dimensions.height / 2;

  const dx = cx2 - cx1;
  const dy = cy2 - cy1;
  if (dx === 0 && dy === 0) {
    return { x: cx1, y: cy1 };
  }

  const isCircular =
    from.type === "circle" ||
    from.type === "ellipse" ||
    from.type === "tree_node" ||
    from.type === "graph_node" ||
    from.type === "trie_node" ||
    from.type === "heap_node" ||
    from.type === "expression_node";

  if (isCircular) {
    const rx = from.dimensions.width / 2;
    const ry = from.dimensions.height / 2;
    const angle = Math.atan2(dy, dx);
    return {
      x: Math.round((cx1 + rx * Math.cos(angle)) * 10) / 10,
      y: Math.round((cy1 + ry * Math.sin(angle)) * 10) / 10,
    };
  }

  // Rectangular boundary ray intersection
  const halfW = from.dimensions.width / 2;
  const halfH = from.dimensions.height / 2;
  const scaleX = dx !== 0 ? halfW / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const scaleY = dy !== 0 ? halfH / Math.abs(dy) : Number.POSITIVE_INFINITY;
  const scale = Math.min(scaleX, scaleY);

  return {
    x: Math.round((cx1 + dx * scale) * 10) / 10,
    y: Math.round((cy1 + dy * scale) * 10) / 10,
  };
}

export class RelationshipEngine {
  private validateEndpoints(
    state: UdveCanvasState,
    sourceId: string,
    targetId: string,
  ): { source: VisualComponentInstance; target: VisualComponentInstance } {
    const source = state.instances[sourceId];
    if (!source) {
      throw new UdveError(
        "INVALID_RELATIONSHIP_SOURCE",
        `Relationship source component '${sourceId}' does not exist.`,
        { sourceId, targetId },
      );
    }
    const target = state.instances[targetId];
    if (!target) {
      throw new UdveError(
        "INVALID_RELATIONSHIP_TARGET",
        `Relationship target component '${targetId}' does not exist.`,
        { sourceId, targetId },
      );
    }
    return { source, target };
  }

  public computeAnchors(
    state: UdveCanvasState,
    rel: VisualRelationship,
  ): { source: AnchorPoint; target: AnchorPoint } | undefined {
    const source = state.instances[rel.sourceId];
    const target = state.instances[rel.targetId];
    if (!source || !target) return undefined;
    if (rel.sourceId === rel.targetId) {
      // Self-loop anchor on top perimeter
      const cx = source.position.x + source.dimensions.width / 2;
      return {
        source: { x: cx - 10, y: source.position.y },
        target: { x: cx + 10, y: source.position.y },
      };
    }
    return {
      source: computePerimeterAnchor(source, target),
      target: computePerimeterAnchor(target, source),
    };
  }

  public create(
    state: UdveCanvasState,
    input: {
      id?: string;
      kind?: RelationshipKind;
      sourceId: string;
      targetId: string;
      label?: string;
      weight?: number | string;
      direction?: RelationshipDirection;
      curved?: boolean;
      visualState?: VisualStateKind;
      style?: VisualRelationship["style"];
      metadata?: Record<string, unknown>;
      overwrite?: boolean;
    },
  ): VisualRelationship {
    const { source, target } = this.validateEndpoints(state, input.sourceId, input.targetId);

    const kind = input.kind ?? (input.weight !== undefined ? "weighted_edge" : "directed_edge");
    state.counters.relationshipSeq += 1;
    const id = input.id?.trim()
      ? input.id.trim().replace(/[^a-zA-Z0-9_-]+/g, "_")
      : `rel_${state.counters.relationshipSeq}`;

    if (state.relationships[id] && !input.overwrite) {
      throw new UdveError(
        "RELATIONSHIP_ALREADY_EXISTS",
        `Relationship '${id}' already exists. Pass overwrite: true or use update_relationship.`,
        { id },
      );
    }

    if (
      !state.relationships[id] &&
      Object.keys(state.relationships).length >= MAX_RELATIONSHIPS_PER_CANVAS
    ) {
      throw new UdveError(
        "RELATIONSHIP_LIMIT_EXCEEDED",
        `Canvas reached the maximum limit of ${MAX_RELATIONSHIPS_PER_CANVAS} relationships.`,
      );
    }

    const now = Date.now();
    const rel: VisualRelationship = {
      id,
      kind,
      sourceId: source.id,
      targetId: target.id,
      label: input.label,
      weight: input.weight,
      direction: input.direction ?? defaultDirectionForKind(kind),
      curved: input.curved ?? (kind === "curved_edge" || source.id === target.id),
      visualState: input.visualState ?? "default",
      style: input.style ? cloneUdve(input.style) : undefined,
      metadata: input.metadata ? cloneUdve(input.metadata) : {},
      version: 1,
      createdAt: now,
      updatedAt: now,
    };

    rel.anchors = this.computeAnchors(state, rel);
    state.relationships[id] = rel;
    return cloneUdve(rel);
  }

  public get(state: UdveCanvasState, id: string): VisualRelationship {
    const rel = state.relationships[id];
    if (!rel) {
      throw new UdveError("RELATIONSHIP_NOT_FOUND", `Relationship '${id}' was not found.`, { id });
    }
    return cloneUdve(rel);
  }

  public list(
    state: UdveCanvasState,
    filter?: {
      sourceId?: string;
      targetId?: string;
      componentId?: string;
      kind?: RelationshipKind;
      visualState?: VisualStateKind;
    },
  ): VisualRelationship[] {
    return Object.values(state.relationships)
      .filter((rel) => {
        if (filter?.sourceId && rel.sourceId !== filter.sourceId) return false;
        if (filter?.targetId && rel.targetId !== filter.targetId) return false;
        if (
          filter?.componentId &&
          rel.sourceId !== filter.componentId &&
          rel.targetId !== filter.componentId
        ) {
          return false;
        }
        if (filter?.kind && rel.kind !== filter.kind) return false;
        if (filter?.visualState && rel.visualState !== filter.visualState) return false;
        return true;
      })
      .map((rel) => cloneUdve(rel));
  }

  public update(
    state: UdveCanvasState,
    id: string,
    patch: {
      kind?: RelationshipKind;
      sourceId?: string;
      targetId?: string;
      label?: string;
      weight?: number | string | null;
      direction?: RelationshipDirection;
      curved?: boolean;
      visualState?: VisualStateKind;
      style?: VisualRelationship["style"];
      metadata?: Record<string, unknown>;
    },
  ): VisualRelationship {
    const rel = state.relationships[id];
    if (!rel) {
      throw new UdveError("RELATIONSHIP_NOT_FOUND", `Relationship '${id}' was not found.`, { id });
    }

    const nextSourceId = patch.sourceId ?? rel.sourceId;
    const nextTargetId = patch.targetId ?? rel.targetId;
    this.validateEndpoints(state, nextSourceId, nextTargetId);

    rel.sourceId = nextSourceId;
    rel.targetId = nextTargetId;
    if (patch.kind !== undefined) rel.kind = patch.kind;
    if (patch.label !== undefined) rel.label = patch.label;
    if (patch.weight !== undefined) rel.weight = patch.weight === null ? undefined : patch.weight;
    if (patch.direction !== undefined) rel.direction = patch.direction;
    if (patch.curved !== undefined) rel.curved = patch.curved;
    if (patch.visualState !== undefined) rel.visualState = patch.visualState;
    if (patch.style !== undefined) rel.style = { ...rel.style, ...cloneUdve(patch.style) };
    if (patch.metadata !== undefined) rel.metadata = { ...rel.metadata, ...cloneUdve(patch.metadata) };

    rel.anchors = this.computeAnchors(state, rel);
    rel.version += 1;
    rel.updatedAt = Date.now();
    return cloneUdve(rel);
  }

  public delete(state: UdveCanvasState, id: string): VisualRelationship {
    const rel = state.relationships[id];
    if (!rel) {
      throw new UdveError("RELATIONSHIP_NOT_FOUND", `Relationship '${id}' was not found.`, { id });
    }
    const snapshot = cloneUdve(rel);
    delete state.relationships[id];
    return snapshot;
  }

  public disconnectBetween(
    state: UdveCanvasState,
    sourceId: string,
    targetId: string,
    kind?: RelationshipKind,
  ): VisualRelationship[] {
    const removed: VisualRelationship[] = [];
    for (const [id, rel] of Object.entries(state.relationships)) {
      if (rel.sourceId === sourceId && rel.targetId === targetId) {
        if (kind && rel.kind !== kind) continue;
        removed.push(cloneUdve(rel));
        delete state.relationships[id];
      }
    }
    return removed;
  }

  /**
   * Safely deletes every relationship referencing a deleted component ID.
   */
  public removeDependents(state: UdveCanvasState, componentId: string): VisualRelationship[] {
    const removed: VisualRelationship[] = [];
    for (const [id, rel] of Object.entries(state.relationships)) {
      if (rel.sourceId === componentId || rel.targetId === componentId) {
        removed.push(cloneUdve(rel));
        delete state.relationships[id];
      }
    }
    return removed;
  }

  /**
   * Recomputes dynamic perimeter anchors for all relationships attached to a component
   * (or every relationship if componentId is omitted).
   */
  public reanchorForComponent(state: UdveCanvasState, componentId?: string): number {
    let updated = 0;
    for (const rel of Object.values(state.relationships)) {
      if (componentId && rel.sourceId !== componentId && rel.targetId !== componentId) {
        continue;
      }
      const next = this.computeAnchors(state, rel);
      if (next) {
        rel.anchors = next;
        updated += 1;
      }
    }
    return updated;
  }
}
