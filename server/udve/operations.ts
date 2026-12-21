/**
 * Universal DSA Visualization Engine (UDVE) — Generic Visual Operation Service
 *
 * Single application service layer invoked by MCP tools, HTTP bridge, and UI.
 * Orchestrates registry validation, component instances, relationships, groups,
 * layouts, animations, atomic batch execution with rollback, history logging,
 * and visualization session management over the single canonical UdveCanvasState.
 */

import { AnimationEngine } from "./animationEngine";
import { ComponentInstanceManager } from "./instanceManager";
import { UniversalLayoutEngine } from "./layoutEngine";
import { defaultVisualComponentRegistry, type VisualComponentRegistry } from "./registry";
import { RelationshipEngine } from "./relationshipEngine";
import {
  UDVE_SECURITY_LIMITS,
  UdveError,
  cloneUdve,
  type AlignMode,
  type AnimationAction,
  type CreateInstanceInput,
  type DistributeMode,
  type LayoutStrategy,
  type Position2D,
  type RelationshipDirection,
  type RelationshipKind,
  type UdveCanvasState,
  type UdveOperation,
  type UdveOperationHistoryEntry,
  type VisualComponentCategory,
  type VisualComponentInstance,
  type VisualRelationship,
  type VisualStateKind,
  type VisualizationSessionSnapshot,
} from "./types";

const MAX_HISTORY_ENTRIES = 100;

export class VisualOperationService {
  public readonly registry: VisualComponentRegistry;
  public readonly instances: ComponentInstanceManager;
  public readonly relationships: RelationshipEngine;
  public readonly layout: UniversalLayoutEngine;
  public readonly animation: AnimationEngine;

  constructor(registry: VisualComponentRegistry = defaultVisualComponentRegistry) {
    this.registry = registry;
    this.instances = new ComponentInstanceManager(registry);
    this.relationships = new RelationshipEngine();
    this.layout = new UniversalLayoutEngine(this.relationships);
    this.animation = new AnimationEngine();
  }

  private logHistory(
    state: UdveCanvasState,
    op: string,
    summary: string,
    affectedComponentIds: string[] = [],
    affectedRelationshipIds: string[] = [],
  ): void {
    state.counters.historySeq += 1;
    const entry: UdveOperationHistoryEntry = {
      id: `uhist_${state.counters.historySeq}`,
      op,
      summary,
      affectedComponentIds: Array.from(new Set(affectedComponentIds)),
      affectedRelationshipIds: Array.from(new Set(affectedRelationshipIds)),
      timestamp: Date.now(),
    };
    state.history.push(entry);
    if (state.history.length > MAX_HISTORY_ENTRIES) {
      state.history = state.history.slice(-MAX_HISTORY_ENTRIES);
    }
  }

  public executeOperation(
    state: UdveCanvasState,
    operation: UdveOperation,
  ): Record<string, unknown> {
    const args = operation.args ?? {};

    switch (operation.op) {
      case "create_component": {
        const inst = this.instances.create(
          state,
          args as unknown as CreateInstanceInput,
          { overwrite: Boolean(args.overwrite) },
        );
        this.logHistory(state, operation.op, `Created ${inst.type} '${inst.id}'`, [inst.id]);
        return { component: inst };
      }

      case "create_components": {
        const items = Array.isArray(args.components)
          ? (args.components as CreateInstanceInput[])
          : [];
        if (items.length === 0) {
          throw new UdveError("INVALID_INPUT", "create_components requires a non-empty 'components' array.");
        }
        if (items.length > UDVE_SECURITY_LIMITS.MAX_COMPONENTS_PER_BATCH) {
          throw new UdveError(
            "BATCH_LIMIT_EXCEEDED",
            `Cannot create more than ${UDVE_SECURITY_LIMITS.MAX_COMPONENTS_PER_BATCH} components in one call.`,
          );
        }
        const created = items.map((item) =>
          this.instances.create(state, item, { overwrite: Boolean(args.overwrite) }),
        );
        this.logHistory(
          state,
          operation.op,
          `Created ${created.length} components`,
          created.map((c) => c.id),
        );
        return { components: created };
      }

      case "create_container": {
        const containerInput: CreateInstanceInput = {
          ...(args as unknown as CreateInstanceInput),
          type: typeof args.type === "string" ? args.type : "container",
        };
        const container = this.instances.create(state, containerInput, {
          overwrite: Boolean(args.overwrite),
        });
        const memberIds = Array.isArray(args.memberIds) ? (args.memberIds as string[]) : [];
        let group = null;
        if (memberIds.length > 0) {
          group = this.instances.createGroup(state, {
            id: `grp_${container.id}`,
            label: String(container.properties.label ?? container.id),
            memberIds: [container.id, ...memberIds],
          });
        }
        this.logHistory(state, operation.op, `Created container '${container.id}'`, [container.id, ...memberIds]);
        return { container, group };
      }

      case "create_group": {
        const group = this.instances.createGroup(state, {
          id: args.id as string | undefined,
          label: String(args.label ?? "Group"),
          memberIds: Array.isArray(args.memberIds) ? (args.memberIds as string[]) : [],
          color: args.color as string | undefined,
          backgroundColor: args.backgroundColor as string | undefined,
          padding: args.padding as number | undefined,
          metadata: args.metadata as Record<string, unknown> | undefined,
        });
        this.logHistory(state, operation.op, `Created group '${group.id}'`, group.memberIds);
        return { group };
      }

      case "update_component":
      case "update_component_properties": {
        const id = String(args.id ?? "");
        const updated = this.instances.update(state, id, {
          position: args.position as Partial<Position2D> | undefined,
          dimensions: args.dimensions as Partial<{ width: number; height: number }> | undefined,
          properties: args.properties as Record<string, unknown> | undefined,
          replaceProperties: Boolean(args.replaceProperties),
          visualState: args.visualState as VisualStateKind | undefined,
          zOrder: args.zOrder as number | undefined,
          groupId: args.groupId as string | null | undefined,
          metadata: args.metadata as Record<string, unknown> | undefined,
          expectedVersion: args.expectedVersion as number | undefined,
        });
        this.relationships.reanchorForComponent(state, id);
        this.logHistory(state, operation.op, `Updated '${id}'`, [id]);
        return { component: updated };
      }

      case "move_component": {
        const id = String(args.id ?? "");
        const pos: Position2D = (args.position as Position2D) ?? {
          x: Number(args.x),
          y: Number(args.y),
        };
        const updated = this.instances.move(state, id, pos);
        const reanchored = this.relationships.reanchorForComponent(state, id);
        this.logHistory(state, operation.op, `Moved '${id}' to (${pos.x}, ${pos.y})`, [id]);
        return { component: updated, reanchoredRelationships: reanchored };
      }

      case "resize_component": {
        const id = String(args.id ?? "");
        const dims = (args.dimensions as { width?: number; height?: number }) ?? {
          width: args.width as number | undefined,
          height: args.height as number | undefined,
        };
        const updated = this.instances.resize(state, id, dims);
        this.relationships.reanchorForComponent(state, id);
        this.logHistory(state, operation.op, `Resized '${id}'`, [id]);
        return { component: updated };
      }

      case "duplicate_component": {
        const id = String(args.id ?? "");
        const copy = this.instances.duplicate(state, id, {
          newId: args.newId as string | undefined,
          offset: args.offset as Position2D | undefined,
        });
        this.logHistory(state, operation.op, `Duplicated '${id}' -> '${copy.id}'`, [id, copy.id]);
        return { component: copy };
      }

      case "delete_component": {
        const id = String(args.id ?? "");
        const removed = this.instances.delete(state, id);
        const removedRels = this.relationships.removeDependents(state, id);
        this.logHistory(
          state,
          operation.op,
          `Deleted '${id}' (+${removedRels.length} dependent relationships)`,
          [id],
          removedRels.map((r) => r.id),
        );
        return { removedComponent: removed, removedRelationships: removedRels };
      }

      case "create_relationship":
      case "connect_components": {
        const rel = this.relationships.create(state, {
          id: args.id as string | undefined,
          kind: args.kind as RelationshipKind | undefined,
          sourceId: String(args.sourceId ?? ""),
          targetId: String(args.targetId ?? ""),
          label: args.label as string | undefined,
          weight: args.weight as number | string | undefined,
          direction: args.direction as RelationshipDirection | undefined,
          curved: args.curved as boolean | undefined,
          visualState: args.visualState as VisualStateKind | undefined,
          style: args.style as VisualRelationship["style"] | undefined,
          metadata: args.metadata as Record<string, unknown> | undefined,
          overwrite: Boolean(args.overwrite),
        });
        this.logHistory(
          state,
          operation.op,
          `Connected '${rel.sourceId}' -> '${rel.targetId}' (${rel.kind})`,
          [rel.sourceId, rel.targetId],
          [rel.id],
        );
        return { relationship: rel };
      }

      case "disconnect_components": {
        if (typeof args.id === "string" && args.id.trim()) {
          const removed = this.relationships.delete(state, args.id.trim());
          this.logHistory(state, operation.op, `Removed relationship '${removed.id}'`, [], [removed.id]);
          return { removedRelationships: [removed] };
        }
        const removed = this.relationships.disconnectBetween(
          state,
          String(args.sourceId ?? ""),
          String(args.targetId ?? ""),
          args.kind as RelationshipKind | undefined,
        );
        this.logHistory(
          state,
          operation.op,
          `Disconnected ${removed.length} relationships`,
          [],
          removed.map((r) => r.id),
        );
        return { removedRelationships: removed };
      }

      case "update_relationship": {
        const id = String(args.id ?? "");
        const updated = this.relationships.update(state, id, {
          kind: args.kind as RelationshipKind | undefined,
          sourceId: args.sourceId as string | undefined,
          targetId: args.targetId as string | undefined,
          label: args.label as string | undefined,
          weight: args.weight as number | string | null | undefined,
          direction: args.direction as RelationshipDirection | undefined,
          curved: args.curved as boolean | undefined,
          visualState: args.visualState as VisualStateKind | undefined,
          style: args.style as VisualRelationship["style"] | undefined,
          metadata: args.metadata as Record<string, unknown> | undefined,
        });
        this.logHistory(state, operation.op, `Updated relationship '${id}'`, [], [id]);
        return { relationship: updated };
      }

      case "update_visual_state":
      case "highlight_component": {
        const targetIds = Array.isArray(args.componentIds)
          ? (args.componentIds as string[])
          : args.id
            ? [String(args.id)]
            : [];
        const visualState = (args.visualState ?? args.state ?? "current") as VisualStateKind;
        const updated: VisualComponentInstance[] = [];
        for (const id of targetIds) {
          updated.push(this.instances.update(state, id, { visualState }));
        }
        this.logHistory(
          state,
          operation.op,
          `Set visualState='${visualState}' on ${updated.length} component(s)`,
          targetIds,
        );
        return { components: updated };
      }

      case "highlight_group": {
        const groupId = String(args.groupId ?? "");
        const group = state.groups[groupId];
        if (!group) {
          throw new UdveError("GROUP_NOT_FOUND", `Group '${groupId}' was not found.`, { groupId });
        }
        const visualState = (args.visualState ?? args.state ?? "current") as VisualStateKind;
        const updated = group.memberIds
          .filter((id) => Boolean(state.instances[id]))
          .map((id) => this.instances.update(state, id, { visualState }));
        this.logHistory(
          state,
          operation.op,
          `Highlighted group '${groupId}' as '${visualState}'`,
          updated.map((u) => u.id),
        );
        return { group: cloneUdve(group), components: updated };
      }

      case "set_active_component": {
        const id = String(args.id ?? "");
        if (args.clearOthers !== false) {
          for (const inst of Object.values(state.instances)) {
            if (inst.visualState === "active" || inst.visualState === "current") {
              inst.visualState = "default";
              inst.version += 1;
            }
          }
        }
        const active = this.instances.update(state, id, { visualState: "active" });
        this.logHistory(state, operation.op, `Set active component '${id}'`, [id]);
        return { component: active };
      }

      case "set_comparison_state": {
        const ids = Array.isArray(args.componentIds) ? (args.componentIds as string[]) : [];
        const updated = ids.map((id) => this.instances.update(state, id, { visualState: "compared" }));
        this.logHistory(state, operation.op, `Marked ${ids.length} components as compared`, ids);
        return { components: updated };
      }

      case "set_visited_state": {
        const ids = Array.isArray(args.componentIds) ? (args.componentIds as string[]) : [];
        const visualState: VisualStateKind = args.visited === false ? "unvisited" : "visited";
        const updated = ids.map((id) => this.instances.update(state, id, { visualState }));
        this.logHistory(state, operation.op, `Marked ${ids.length} components as ${visualState}`, ids);
        return { components: updated };
      }

      case "clear_highlights": {
        const ids = Array.isArray(args.componentIds) ? new Set(args.componentIds as string[]) : null;
        let clearedComponents = 0;
        let clearedRelationships = 0;
        const now = Date.now();
        for (const inst of Object.values(state.instances)) {
          if (ids && !ids.has(inst.id)) continue;
          if (inst.visualState !== "default") {
            inst.visualState = "default";
            inst.version += 1;
            inst.updatedAt = now;
            clearedComponents += 1;
          }
        }
        if (args.includeRelationships !== false) {
          for (const rel of Object.values(state.relationships)) {
            if (rel.visualState !== "default") {
              rel.visualState = "default";
              rel.version += 1;
              rel.updatedAt = now;
              clearedRelationships += 1;
            }
          }
        }
        this.logHistory(
          state,
          operation.op,
          `Cleared visual states (${clearedComponents} components, ${clearedRelationships} relationships)`,
        );
        return { clearedComponents, clearedRelationships };
      }

      case "arrange_components":
      case "arrange_tree":
      case "arrange_graph":
      case "arrange_grid": {
        const strategy: LayoutStrategy =
          operation.op === "arrange_tree"
            ? "tree"
            : operation.op === "arrange_graph"
              ? "graph"
              : operation.op === "arrange_grid"
                ? "grid"
                : ((args.strategy as LayoutStrategy) ?? "horizontal");
        const layoutResult = this.layout.arrange(state, {
          strategy,
          componentIds: args.componentIds as string[] | undefined,
          origin: args.origin as Position2D | undefined,
          spacingX: args.spacingX as number | undefined,
          spacingY: args.spacingY as number | undefined,
          columns: args.columns as number | undefined,
          rootId: args.rootId as string | undefined,
          radius: args.radius as number | undefined,
          iterations: args.iterations as number | undefined,
          respectOverrides: args.respectOverrides as boolean | undefined,
          overrides: args.overrides as Record<string, Position2D> | undefined,
        });
        this.logHistory(
          state,
          operation.op,
          `Arranged ${layoutResult.arrangedIds.length} components using '${strategy}'`,
          layoutResult.arrangedIds,
        );
        return layoutResult;
      }

      case "align_components": {
        const ids = Array.isArray(args.componentIds) ? (args.componentIds as string[]) : [];
        const mode = (args.mode as AlignMode) ?? "left";
        const alignedIds = this.layout.align(state, ids, mode);
        this.logHistory(state, operation.op, `Aligned ${alignedIds.length} components (${mode})`, alignedIds);
        return { alignedIds, mode };
      }

      case "distribute_components": {
        const ids = Array.isArray(args.componentIds) ? (args.componentIds as string[]) : [];
        const mode = (args.mode as DistributeMode) ?? "horizontal";
        const distributedIds = this.layout.distribute(state, ids, mode);
        this.logHistory(
          state,
          operation.op,
          `Distributed ${distributedIds.length} components (${mode})`,
          distributedIds,
        );
        return { distributedIds, mode };
      }

      case "fit_to_view": {
        const viewport = args.viewport as { width: number; height: number; padding: number } | undefined;
        return { ...this.layout.fitToView(state, viewport) };
      }
    }
  }

  /**
   * Executes a sequence of generic visual operations.
   * When atomic is true (default), rolls back the entire UdveCanvasState if any operation fails.
   */
  public executeBatch(
    state: UdveCanvasState,
    operations: UdveOperation[],
    options?: {
      atomic?: boolean;
      recordAnimationStep?: {
        title?: string;
        explanation: string;
        durationMs?: number;
        actions?: AnimationAction[];
      };
    },
  ): {
    count: number;
    results: Array<{ op: string; ok: boolean; result?: Record<string, unknown> }>;
    animationStep?: Record<string, unknown>;
  } {
    if (!Array.isArray(operations) || operations.length === 0) {
      throw new UdveError("INVALID_BATCH", "executeBatch requires a non-empty 'operations' array.");
    }
    if (operations.length > UDVE_SECURITY_LIMITS.MAX_BATCH_OPERATIONS) {
      throw new UdveError(
        "BATCH_LIMIT_EXCEEDED",
        `Batch exceeds maximum limit of ${UDVE_SECURITY_LIMITS.MAX_BATCH_OPERATIONS} operations.`,
      );
    }

    const atomic = options?.atomic !== false;
    const backup = atomic ? cloneUdve(state) : null;
    const results: Array<{ op: string; ok: boolean; result?: Record<string, unknown> }> = [];

    try {
      for (const operation of operations) {
        const result = this.executeOperation(state, operation);
        results.push({ op: operation.op, ok: true, result });
      }
    } catch (err) {
      if (backup) {
        Object.assign(state, backup);
      }
      throw err;
    }

    let animationStep: Record<string, unknown> | undefined;
    if (options?.recordAnimationStep) {
      animationStep = this.animation.recordStep(state, {
        title: options.recordAnimationStep.title,
        explanation: options.recordAnimationStep.explanation,
        durationMs: options.recordAnimationStep.durationMs,
        operations,
        actions: options.recordAnimationStep.actions,
      }) as unknown as Record<string, unknown>;
    }

    return {
      count: results.length,
      results,
      ...(animationStep ? { animationStep } : {}),
    };
  }

  // --------------------------------------------------------------------------
  // Visualization Sessions (Multiple Named Visualizations per Notebook Page)
  // --------------------------------------------------------------------------

  public manageSession(
    state: UdveCanvasState,
    action: "create" | "init" | "save" | "restore" | "reset" | "list" | "close",
    input: {
      id?: string;
      name?: string;
      domain?: string;
      notebookId: string;
      pageId: string;
      metadata?: Record<string, unknown>;
    },
  ): Record<string, unknown> {
    const now = Date.now();

    if (action === "list") {
      return {
        activeSessionId: state.activeSessionId,
        sessions: Object.values(state.sessions).map((s) => ({
          id: s.id,
          name: s.name,
          domain: s.domain,
          status: s.status,
          version: s.version,
          componentCount: s.componentCount,
          relationshipCount: s.relationshipCount,
          updatedAt: s.updatedAt,
        })),
      };
    }

    if (action === "create" || action === "init") {
      const id = input.id?.trim() || `viz_${now.toString(36)}_${Object.keys(state.sessions).length + 1}`;
      if (action === "init") {
        state.instances = {};
        state.relationships = {};
        state.groups = {};
        state.animation = {
          status: "idle",
          currentStepIndex: -1,
          speed: 1,
          steps: [],
          updatedAt: now,
        };
        state.layout = { updatedAt: now, overrides: {} };
      }
      const snapshot: VisualizationSessionSnapshot = {
        id,
        name: input.name?.trim() || id,
        domain: input.domain,
        notebookId: input.notebookId,
        pageId: input.pageId,
        status: "active",
        version: 1,
        componentCount: Object.keys(state.instances).length,
        relationshipCount: Object.keys(state.relationships).length,
        savedState: {
          instances: cloneUdve(state.instances),
          relationships: cloneUdve(state.relationships),
          groups: cloneUdve(state.groups),
          layout: cloneUdve(state.layout),
          animation: cloneUdve(state.animation),
        },
        metadata: input.metadata ? cloneUdve(input.metadata) : {},
        createdAt: now,
        updatedAt: now,
      };
      state.sessions[id] = snapshot;
      state.activeSessionId = id;
      return { session: this.summarizeSession(snapshot) };
    }

    const targetId = input.id?.trim() || state.activeSessionId;
    if (!targetId || !state.sessions[targetId]) {
      throw new UdveError(
        "VIZ_SESSION_NOT_FOUND",
        `Visualization session '${targetId ?? ""}' was not found.`,
        { available: Object.keys(state.sessions) },
      );
    }
    const session = state.sessions[targetId];

    if (action === "save") {
      session.savedState = {
        instances: cloneUdve(state.instances),
        relationships: cloneUdve(state.relationships),
        groups: cloneUdve(state.groups),
        layout: cloneUdve(state.layout),
        animation: cloneUdve(state.animation),
      };
      session.componentCount = Object.keys(state.instances).length;
      session.relationshipCount = Object.keys(state.relationships).length;
      session.status = "saved";
      session.version += 1;
      session.updatedAt = now;
      return { session: this.summarizeSession(session) };
    }

    if (action === "restore") {
      state.instances = cloneUdve(session.savedState.instances);
      state.relationships = cloneUdve(session.savedState.relationships);
      state.groups = cloneUdve(session.savedState.groups);
      state.layout = cloneUdve(session.savedState.layout);
      state.animation = cloneUdve(session.savedState.animation);
      session.status = "active";
      session.updatedAt = now;
      state.activeSessionId = session.id;
      return { session: this.summarizeSession(session) };
    }

    if (action === "reset") {
      state.instances = {};
      state.relationships = {};
      state.groups = {};
      state.layout = { updatedAt: now, overrides: {} };
      state.animation = {
        status: "idle",
        currentStepIndex: -1,
        speed: 1,
        steps: [],
        updatedAt: now,
      };
      session.componentCount = 0;
      session.relationshipCount = 0;
      session.version += 1;
      session.updatedAt = now;
      return { session: this.summarizeSession(session) };
    }

    // close
    session.status = "closed";
    session.updatedAt = now;
    if (state.activeSessionId === session.id) {
      state.activeSessionId = null;
    }
    return { session: this.summarizeSession(session) };
  }

  private summarizeSession(s: VisualizationSessionSnapshot) {
    return {
      id: s.id,
      name: s.name,
      domain: s.domain,
      notebookId: s.notebookId,
      pageId: s.pageId,
      status: s.status,
      version: s.version,
      componentCount: s.componentCount,
      relationshipCount: s.relationshipCount,
      metadata: s.metadata,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    };
  }

  public getVisualizationSummary(
    state: UdveCanvasState,
    filter?: {
      category?: VisualComponentCategory;
      type?: string;
      groupId?: string;
      visualState?: VisualStateKind;
    },
  ) {
    const components = this.instances.list(state, filter);
    const relationships = Object.values(state.relationships).map((r) => cloneUdve(r));
    const groups = Object.values(state.groups).map((g) => cloneUdve(g));

    return {
      schemaVersion: state.schemaVersion,
      activeSessionId: state.activeSessionId,
      counts: {
        components: Object.keys(state.instances).length,
        relationships: relationships.length,
        groups: groups.length,
        animationSteps: state.animation.steps.length,
        historyEntries: state.history.length,
      },
      components,
      relationships,
      groups,
      layout: cloneUdve(state.layout),
      animation: {
        status: state.animation.status,
        currentStepIndex: state.animation.currentStepIndex,
        totalSteps: state.animation.steps.length,
        speed: state.animation.speed,
        currentStep:
          state.animation.currentStepIndex >= 0 &&
          state.animation.currentStepIndex < state.animation.steps.length
            ? cloneUdve(state.animation.steps[state.animation.currentStepIndex])
            : null,
      },
      recentHistory: state.history.slice(-20).map((h) => cloneUdve(h)),
    };
  }
}

export const defaultVisualOperationService = new VisualOperationService();
