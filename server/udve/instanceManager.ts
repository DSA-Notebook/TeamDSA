/**
 * Universal DSA Visualization Engine (UDVE) — Component Instance Manager
 *
 * Manages lifecycle, positioning, sizing, z-order, visual states, duplication,
 * and logical grouping of VisualComponentInstance records inside UdveCanvasState.
 */

import { defaultVisualComponentRegistry, type VisualComponentRegistry } from "./registry";
import {
  UdveError,
  cloneUdve,
  type CreateInstanceInput,
  type Dimensions2D,
  type Position2D,
  type UdveCanvasState,
  type VisualComponentCategory,
  type VisualComponentInstance,
  type VisualGroup,
  type VisualStateKind,
} from "./types";

const MAX_INSTANCES_PER_CANVAS = 500;

function sanitizeId(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export class ComponentInstanceManager {
  constructor(
    private readonly registry: VisualComponentRegistry = defaultVisualComponentRegistry,
  ) {}

  private nextInstanceId(state: UdveCanvasState, type: string, requestedId?: string): string {
    if (requestedId && requestedId.trim()) {
      const clean = sanitizeId(requestedId);
      if (!clean) {
        throw new UdveError("INVALID_INSTANCE_ID", `Invalid component id '${requestedId}'.`);
      }
      return clean;
    }
    state.counters.instanceSeq += 1;
    return `${type}_${state.counters.instanceSeq}`;
  }

  private nextZOrder(state: UdveCanvasState): number {
    let maxZ = 0;
    for (const inst of Object.values(state.instances)) {
      if (inst.zOrder > maxZ) maxZ = inst.zOrder;
    }
    return maxZ + 1;
  }

  public require(state: UdveCanvasState, id: string): VisualComponentInstance {
    const inst = state.instances[id];
    if (!inst) {
      throw new UdveError(
        "COMPONENT_NOT_FOUND",
        `Component instance '${id}' was not found.`,
        {
          id,
          availableCount: Object.keys(state.instances).length,
        },
      );
    }
    return inst;
  }

  public create(
    state: UdveCanvasState,
    input: CreateInstanceInput,
    options?: { overwrite?: boolean },
  ): VisualComponentInstance {
    const currentCount = Object.keys(state.instances).length;
    const id = this.nextInstanceId(state, input.type, input.id);

    if (state.instances[id] && !options?.overwrite) {
      throw new UdveError(
        "COMPONENT_ALREADY_EXISTS",
        `Component '${id}' already exists. Pass overwrite: true or use a unique ID.`,
        { id },
      );
    }
    if (!state.instances[id] && currentCount >= MAX_INSTANCES_PER_CANVAS) {
      throw new UdveError(
        "INSTANCE_LIMIT_EXCEEDED",
        `Canvas reached the maximum limit of ${MAX_INSTANCES_PER_CANVAS} component instances.`,
        { limit: MAX_INSTANCES_PER_CANVAS },
      );
    }

    const instance = this.registry.createInstance(input, id, this.nextZOrder(state));
    state.instances[id] = instance;

    if (instance.groupId && state.groups[instance.groupId]) {
      const group = state.groups[instance.groupId];
      if (!group.memberIds.includes(id)) {
        group.memberIds.push(id);
        group.version += 1;
        group.updatedAt = Date.now();
      }
    }

    return cloneUdve(instance);
  }

  public get(state: UdveCanvasState, id: string): VisualComponentInstance {
    return cloneUdve(this.require(state, id));
  }

  public list(
    state: UdveCanvasState,
    filter?: {
      category?: VisualComponentCategory;
      type?: string;
      groupId?: string;
      visualState?: VisualStateKind;
    },
  ): VisualComponentInstance[] {
    return Object.values(state.instances)
      .filter((inst) => {
        if (filter?.category && inst.category !== filter.category) return false;
        if (filter?.type && inst.type !== filter.type) return false;
        if (filter?.groupId && inst.groupId !== filter.groupId) return false;
        if (filter?.visualState && inst.visualState !== filter.visualState) return false;
        return true;
      })
      .sort((a, b) => a.zOrder - b.zOrder)
      .map((inst) => cloneUdve(inst));
  }

  public update(
    state: UdveCanvasState,
    id: string,
    patch: {
      position?: Partial<Position2D>;
      dimensions?: Partial<Dimensions2D>;
      properties?: Record<string, unknown>;
      replaceProperties?: boolean;
      visualState?: VisualStateKind;
      zOrder?: number;
      groupId?: string | null;
      metadata?: Record<string, unknown>;
      expectedVersion?: number;
    },
  ): VisualComponentInstance {
    const inst = this.require(state, id);
    if (patch.expectedVersion !== undefined && inst.version !== patch.expectedVersion) {
      throw new UdveError(
        "VERSION_CONFLICT",
        `Component '${id}' version conflict: expected ${patch.expectedVersion}, actual ${inst.version}.`,
        { id, expectedVersion: patch.expectedVersion, actualVersion: inst.version },
      );
    }

    if (patch.properties !== undefined) {
      const nextProps = patch.replaceProperties
        ? cloneUdve(patch.properties)
        : { ...inst.properties, ...cloneUdve(patch.properties) };
      const check = this.registry.validateProperties(inst.type, nextProps);
      if (!check.valid) {
        throw new UdveError(
          "INVALID_COMPONENT_PROPERTIES",
          `Invalid properties for '${id}' (${inst.type}): ${check.errors.join(" ")}`,
          { id, type: inst.type, errors: check.errors },
        );
      }
      inst.properties = nextProps;
    }

    if (patch.position) {
      inst.position = {
        x: patch.position.x ?? inst.position.x,
        y: patch.position.y ?? inst.position.y,
      };
      state.layout.overrides[id] = { ...inst.position };
    }

    if (patch.dimensions) {
      inst.dimensions = {
        width: Math.max(8, patch.dimensions.width ?? inst.dimensions.width),
        height: Math.max(8, patch.dimensions.height ?? inst.dimensions.height),
      };
    }

    if (patch.visualState !== undefined) {
      inst.visualState = patch.visualState;
    }

    if (patch.zOrder !== undefined) {
      inst.zOrder = patch.zOrder;
    }

    if (patch.groupId !== undefined && patch.groupId !== inst.groupId) {
      if (inst.groupId && state.groups[inst.groupId]) {
        const oldGroup = state.groups[inst.groupId];
        oldGroup.memberIds = oldGroup.memberIds.filter((m) => m !== id);
        oldGroup.version += 1;
        oldGroup.updatedAt = Date.now();
      }
      inst.groupId = patch.groupId;
      if (patch.groupId && state.groups[patch.groupId]) {
        const newGroup = state.groups[patch.groupId];
        if (!newGroup.memberIds.includes(id)) {
          newGroup.memberIds.push(id);
          newGroup.version += 1;
          newGroup.updatedAt = Date.now();
        }
      }
    }

    if (patch.metadata) {
      inst.metadata = { ...inst.metadata, ...cloneUdve(patch.metadata) };
    }

    inst.version += 1;
    inst.updatedAt = Date.now();
    return cloneUdve(inst);
  }

  public move(
    state: UdveCanvasState,
    id: string,
    position: Position2D,
  ): VisualComponentInstance {
    return this.update(state, id, { position });
  }

  public resize(
    state: UdveCanvasState,
    id: string,
    dimensions: Partial<Dimensions2D>,
  ): VisualComponentInstance {
    return this.update(state, id, { dimensions });
  }

  public duplicate(
    state: UdveCanvasState,
    id: string,
    options?: {
      newId?: string;
      offset?: Position2D;
    },
  ): VisualComponentInstance {
    const source = this.require(state, id);
    const offset = options?.offset ?? { x: 36, y: 36 };
    return this.create(state, {
      id: options?.newId,
      type: source.type,
      position: {
        x: source.position.x + offset.x,
        y: source.position.y + offset.y,
      },
      dimensions: { ...source.dimensions },
      properties: cloneUdve(source.properties),
      visualState: source.visualState,
      groupId: source.groupId,
      metadata: { ...cloneUdve(source.metadata), duplicatedFrom: id },
    });
  }

  public delete(
    state: UdveCanvasState,
    id: string,
  ): VisualComponentInstance {
    const inst = this.require(state, id);
    const snapshot = cloneUdve(inst);
    delete state.instances[id];
    delete state.layout.overrides[id];

    // Remove from any group referencing this component
    for (const group of Object.values(state.groups)) {
      if (group.memberIds.includes(id)) {
        group.memberIds = group.memberIds.filter((m) => m !== id);
        group.version += 1;
        group.updatedAt = Date.now();
      }
    }

    return snapshot;
  }

  // --------------------------------------------------------------------------
  // Logical Groups
  // --------------------------------------------------------------------------

  public createGroup(
    state: UdveCanvasState,
    input: {
      id?: string;
      label: string;
      memberIds: string[];
      color?: string;
      backgroundColor?: string;
      padding?: number;
      metadata?: Record<string, unknown>;
    },
  ): VisualGroup {
    const uniqueMembers = Array.from(new Set(input.memberIds));
    for (const memberId of uniqueMembers) {
      this.require(state, memberId);
    }

    state.counters.groupSeq += 1;
    const id = input.id?.trim() ? sanitizeId(input.id) : `group_${state.counters.groupSeq}`;
    if (state.groups[id]) {
      throw new UdveError("GROUP_ALREADY_EXISTS", `Group '${id}' already exists.`, { id });
    }

    const now = Date.now();
    const group: VisualGroup = {
      id,
      label: input.label.trim() || id,
      memberIds: uniqueMembers,
      color: input.color,
      backgroundColor: input.backgroundColor,
      padding: input.padding ?? 20,
      metadata: input.metadata ? cloneUdve(input.metadata) : {},
      version: 1,
      createdAt: now,
      updatedAt: now,
    };

    state.groups[id] = group;
    for (const memberId of uniqueMembers) {
      state.instances[memberId].groupId = id;
      state.instances[memberId].version += 1;
      state.instances[memberId].updatedAt = now;
    }

    return cloneUdve(group);
  }

  public updateGroup(
    state: UdveCanvasState,
    id: string,
    patch: {
      label?: string;
      addMemberIds?: string[];
      removeMemberIds?: string[];
      color?: string;
      backgroundColor?: string;
      padding?: number;
    },
  ): VisualGroup {
    const group = state.groups[id];
    if (!group) {
      throw new UdveError("GROUP_NOT_FOUND", `Group '${id}' was not found.`, { id });
    }
    const now = Date.now();
    if (patch.label !== undefined) group.label = patch.label.trim() || group.label;
    if (patch.color !== undefined) group.color = patch.color;
    if (patch.backgroundColor !== undefined) group.backgroundColor = patch.backgroundColor;
    if (patch.padding !== undefined) group.padding = Math.max(4, patch.padding);

    if (patch.addMemberIds) {
      for (const mId of patch.addMemberIds) {
        this.require(state, mId);
        if (!group.memberIds.includes(mId)) {
          group.memberIds.push(mId);
        }
        state.instances[mId].groupId = id;
        state.instances[mId].version += 1;
        state.instances[mId].updatedAt = now;
      }
    }

    if (patch.removeMemberIds) {
      const rem = new Set(patch.removeMemberIds);
      group.memberIds = group.memberIds.filter((m) => !rem.has(m));
      for (const mId of rem) {
        if (state.instances[mId]?.groupId === id) {
          state.instances[mId].groupId = null;
          state.instances[mId].version += 1;
          state.instances[mId].updatedAt = now;
        }
      }
    }

    group.version += 1;
    group.updatedAt = now;
    return cloneUdve(group);
  }

  public deleteGroup(state: UdveCanvasState, id: string): VisualGroup {
    const group = state.groups[id];
    if (!group) {
      throw new UdveError("GROUP_NOT_FOUND", `Group '${id}' was not found.`, { id });
    }
    const snapshot = cloneUdve(group);
    for (const mId of group.memberIds) {
      if (state.instances[mId]?.groupId === id) {
        state.instances[mId].groupId = null;
        state.instances[mId].updatedAt = Date.now();
      }
    }
    delete state.groups[id];
    return snapshot;
  }
}
