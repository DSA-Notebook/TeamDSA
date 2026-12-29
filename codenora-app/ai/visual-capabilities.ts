/**
 * Universal Visual Capability Registry — Cognora 6.0
 *
 * Centralized, domain-independent registry of visual capabilities.
 * Decouples educational topics from visual primitives.
 * Provides extensible classification, sizing rules, layout requirements,
 * state styles, connector capabilities, and accessibility metadata.
 */


import {
  ALL_CAN_RENDER_CAPABILITIES,
  CAN_RENDER_ACTOR,
  CAN_RENDER_ANNOTATION,
  CAN_RENDER_ARRAY,
  CAN_RENDER_CODE,
  CAN_RENDER_CONTAINER,
  CAN_RENDER_CURVE,
  CAN_RENDER_CYCLE,
  CAN_RENDER_EQUATION,
  CAN_RENDER_GRAPH,
  CAN_RENDER_GROUP,
  CAN_RENDER_HIERARCHY,
  CAN_RENDER_HIGHLIGHT,
  CAN_RENDER_LABEL,
  CAN_RENDER_MATRIX,
  CAN_RENDER_MEMORY,
  CAN_RENDER_MESSAGE,
  CAN_RENDER_NETWORK,
  CAN_RENDER_POINT,
  CAN_RENDER_POINTER,
  CAN_RENDER_PROCESS,
  CAN_RENDER_REFERENCE,
  CAN_RENDER_REQUEST,
  CAN_RENDER_RESPONSE,
  CAN_RENDER_SEQUENCE,
  CAN_RENDER_STATE,
  CAN_RENDER_STATE_TRANSITION,
  CAN_RENDER_TABLE,
  CAN_RENDER_TIMELINE,
  CAN_RENDER_TREE,
  CAN_RENDER_VECTOR,
} from "./visual-capabilities/types-and-tokens";
import type {
  VisualCapability,
  VisualCapabilityCategory,
  VisualCapabilityToken,
} from "./visual-capabilities/types-and-tokens";
import { registerStructuralCapabilities } from "./visual-capabilities/structural-defs";
import { registerRelationshipCapabilities } from "./visual-capabilities/relationship-defs";
import {
  registerInteractionCapabilities,
  registerStateCapabilities,
} from "./visual-capabilities/interaction-and-state-defs";
import { registerDomainAndAnnotationCapabilities } from "./visual-capabilities/domain-and-annotation-defs";

export {
  CAN_RENDER_STRUCTURE,
  CAN_RENDER_HIERARCHY,
  CAN_RENDER_TREE,
  CAN_RENDER_GRAPH,
  CAN_RENDER_ARRAY,
  CAN_RENDER_TABLE,
  CAN_RENDER_MATRIX,
  CAN_RENDER_SEQUENCE,
  CAN_RENDER_PROCESS,
  CAN_RENDER_STATE,
  CAN_RENDER_STATE_TRANSITION,
  CAN_RENDER_TIMELINE,
  CAN_RENDER_CYCLE,
  CAN_RENDER_COMPARISON,
  CAN_RENDER_BEFORE_AFTER,
  CAN_RENDER_CAUSALITY,
  CAN_RENDER_DATA_FLOW,
  CAN_RENDER_INFORMATION_FLOW,
  CAN_RENDER_NETWORK,
  CAN_RENDER_ACTOR,
  CAN_RENDER_MESSAGE,
  CAN_RENDER_REQUEST,
  CAN_RENDER_RESPONSE,
  CAN_RENDER_EQUATION,
  CAN_RENDER_VECTOR,
  CAN_RENDER_POINT,
  CAN_RENDER_CURVE,
  CAN_RENDER_MEMORY,
  CAN_RENDER_POINTER,
  CAN_RENDER_REFERENCE,
  CAN_RENDER_RANGE,
  CAN_RENDER_PATH,
  CAN_RENDER_HIGHLIGHT,
  CAN_RENDER_TRANSFORMATION,
  CAN_RENDER_GROUP,
  CAN_RENDER_CONTAINER,
  CAN_RENDER_LABEL,
  CAN_RENDER_ANNOTATION,
  CAN_RENDER_CODE,
  CAN_RENDER_SPATIAL_RELATIONSHIP,
  ALL_CAN_RENDER_CAPABILITIES,
} from "./visual-capabilities/types-and-tokens";
export type {
  VisualCapabilityCategory,
  VisualCapabilityToken,
  SupportedLayoutStrategy,
  DynamicDimensions,
  ConnectorCapabilities,
  LayoutRequirements,
  VisualCapability,
} from "./visual-capabilities/types-and-tokens";

// ============================================================================
// Visual Capability Registry Implementation
// ============================================================================

export class VisualCapabilityRegistry {
  private static instance: VisualCapabilityRegistry | null = null;
  private capabilities = new Map<string, VisualCapability>();
  private categoryIndex = new Map<VisualCapabilityCategory, Set<string>>();

  private constructor() {
    this.registerFoundationalCapabilities();
  }

  public static getInstance(): VisualCapabilityRegistry {
    if (!VisualCapabilityRegistry.instance) {
      VisualCapabilityRegistry.instance = new VisualCapabilityRegistry();
    }
    return VisualCapabilityRegistry.instance;
  }

  /**
   * Registers a new or upgraded visual capability.
   */
  public register(cap: VisualCapability): void {
    const normId = cap.id.trim();
    this.capabilities.set(normId, cap);
    this.capabilities.set(normId.toLowerCase(), cap);

    if (!this.categoryIndex.has(cap.category)) {
      this.categoryIndex.set(cap.category, new Set());
    }
    this.categoryIndex.get(cap.category)!.add(normId);
  }

  /**
   * Retrieves a capability by ID (case-insensitive).
   */
  public get(id: string): VisualCapability | undefined {
    return this.capabilities.get(id) || this.capabilities.get(id.toLowerCase());
  }

  /**
   * Checks if a capability exists.
   */
  public has(id: string): boolean {
    return this.capabilities.has(id) || this.capabilities.has(id.toLowerCase());
  }

  /**
   * Returns all capabilities belonging to a specific category.
   */
  public getByCategory(category: VisualCapabilityCategory): VisualCapability[] {
    const ids = this.categoryIndex.get(category);
    if (!ids) {
      return [];
    }
    return Array.from(ids)
      .map((id) => this.capabilities.get(id))
      .filter((c): c is VisualCapability => c !== undefined);
  }

  /**
   * Returns all canonical visual capabilities.
   */
  public getAll(): VisualCapability[] {
    const unique = new Map<string, VisualCapability>();
    for (const cap of this.capabilities.values()) {
      unique.set(cap.id, cap);
    }
    return Array.from(unique.values());
  }

  /**
   * Returns all registered visual capability categories.
   */
  public getCategories(): VisualCapabilityCategory[] {
    return Array.from(this.categoryIndex.keys());
  }

  /**
   * Checks whether a canonical visual capability token is supported by the registry.
   */
  public canRender(token: VisualCapabilityToken): boolean {
    return ALL_CAN_RENDER_CAPABILITIES.includes(token);
  }

  /**
   * Maps a CAN_RENDER_* token to matching registered visual capabilities.
   */
  public getCapabilitiesForToken(
    token: VisualCapabilityToken,
  ): VisualCapability[] {
    switch (token) {
      case CAN_RENDER_TREE:
      case CAN_RENDER_HIERARCHY:
        return [this.get("Tree"), this.get("Node")].filter(
          Boolean,
        ) as VisualCapability[];
      case CAN_RENDER_GRAPH:
      case CAN_RENDER_NETWORK:
        return [this.get("Graph"), this.get("Node")].filter(
          Boolean,
        ) as VisualCapability[];
      case CAN_RENDER_ARRAY:
      case CAN_RENDER_SEQUENCE:
        return [this.get("Array"), this.get("Cell")].filter(
          Boolean,
        ) as VisualCapability[];
      case CAN_RENDER_TABLE:
        return [this.get("Table"), this.get("Record")].filter(
          Boolean,
        ) as VisualCapability[];
      case CAN_RENDER_MATRIX:
        return [this.get("Matrix")].filter(Boolean) as VisualCapability[];
      case CAN_RENDER_PROCESS:
        return [this.get("Process"), this.get("Stage")].filter(
          Boolean,
        ) as VisualCapability[];
      case CAN_RENDER_STATE:
      case CAN_RENDER_STATE_TRANSITION:
        return [this.get("State")].filter(Boolean) as VisualCapability[];
      case CAN_RENDER_TIMELINE:
        return [this.get("Timeline"), this.get("Stage")].filter(
          Boolean,
        ) as VisualCapability[];
      case CAN_RENDER_CYCLE:
        return [this.get("Cycle"), this.get("Node")].filter(
          Boolean,
        ) as VisualCapability[];
      case CAN_RENDER_ACTOR:
        return [
          this.get("Actor"),
          this.get("Client"),
          this.get("Server"),
        ].filter(Boolean) as VisualCapability[];
      case CAN_RENDER_MESSAGE:
      case CAN_RENDER_REQUEST:
      case CAN_RENDER_RESPONSE:
        return [this.get("Message")].filter(Boolean) as VisualCapability[];
      case CAN_RENDER_EQUATION:
        return [this.get("Equation")].filter(Boolean) as VisualCapability[];
      case CAN_RENDER_VECTOR:
      case CAN_RENDER_POINT:
      case CAN_RENDER_CURVE:
        return [
          this.get("Particle"),
          this.get("Ray"),
          this.get("Object"),
        ].filter(Boolean) as VisualCapability[];
      case CAN_RENDER_MEMORY:
        return [
          this.get("MemoryBlock"),
          this.get("StackFrame"),
          this.get("CallFrame"),
        ].filter(Boolean) as VisualCapability[];
      case CAN_RENDER_POINTER:
      case CAN_RENDER_REFERENCE:
        return [this.get("Pointer"), this.get("Relationship")].filter(
          Boolean,
        ) as VisualCapability[];
      case CAN_RENDER_CONTAINER:
      case CAN_RENDER_GROUP:
        return [this.get("Container"), this.get("Group")].filter(
          Boolean,
        ) as VisualCapability[];
      case CAN_RENDER_ANNOTATION:
      case CAN_RENDER_LABEL:
      case CAN_RENDER_HIGHLIGHT:
        return [
          this.get("Annotation"),
          this.get("Callout"),
          this.get("Badge"),
        ].filter(Boolean) as VisualCapability[];
      case CAN_RENDER_CODE:
        return [this.get("Panel")].filter(Boolean) as VisualCapability[];
      default:
        return [this.get("GenericEntity") || this.get("Node")!].filter(
          Boolean,
        ) as VisualCapability[];
    }
  }

  /**
   * Finds the best matching visual capability for a given semantic role, primitive name, or concept keyword.
   */
  public findMatching(query: string): VisualCapability {
    const q = query.trim().toLowerCase();

    // 1. Direct match
    const direct = this.get(q);
    if (direct) {
      return direct;
    }

    // 2. Semantic role aliases
    if (
      /\b(queue|queueitem|queue_element|queue-element|fifo)\b/i.test(q) ||
      /\b(front|back)\b/i.test(q) && q.includes("queue")
    ) {
      return this.get("QueueItem") || this.get("Cell") || this.get("Array")!;
    }
    if (
      /\b(callframe|callstack|activation|activation frame|call stack|stackframe)\b/i.test(
        q,
      )
    ) {
      return this.get("CallFrame") || this.get("StackFrame")!;
    }
    if (/\bclient\b/i.test(q)) {
      return this.get("Client")!;
    }
    if (/\b(actor|browser|sender|origin|caller)\b/i.test(q)) {
      return this.get("Actor") || this.get("Client")!;
    }
    if (/\b(server|backend|receiver|target|host|service)\b/i.test(q)) {
      return this.get("Server")!;
    }
    if (
      /\b(message|packet|syn|ack|payload|signal|token)\b/i.test(q) ||
      (/\bframe\b/i.test(q) && !/\b(call|stack|activation)\b/i.test(q))
    ) {
      return this.get("Message")!;
    }
    if (/\b(tree|branch|root|leaf|treenode)\b/i.test(q)) {
      return this.get("Tree") || this.get("Node")!;
    }
    if (/\b(graph|vertex|node|graphnode)\b/i.test(q)) {
      return this.get("Graph") || this.get("Node")!;
    }
    if (/\b(array|slot|element|cell|arraycell)\b/i.test(q)) {
      return this.get("Array") || this.get("Cell")!;
    }
    if (/\b(record|row|tuple|entry)\b/i.test(q)) {
      return this.get("Record") || this.get("Cell") || this.get("Table")!;
    }
    if (/\b(table|database|db|relation|schema)\b/i.test(q)) {
      return this.get("Table") || this.get("Database")!;
    }
    if (/\b(stack)\b/i.test(q)) {
      return this.get("StackFrame") || this.get("CallFrame")!;
    }
    if (/\b(memory|heap|address|pointer|register|buffer)\b/i.test(q)) {
      return this.get("MemoryBlock") || this.get("Pointer")!;
    }
    if (/\b(state|statemachine|status|phase)\b/i.test(q)) {
      return this.get("State")!;
    }
    if (/\b(decision|condition|branch|choice)\b/i.test(q)) {
      return this.get("Decision")!;
    }
    if (/\b(equation|formula|math|variable|constant)\b/i.test(q)) {
      return this.get("Equation")!;
    }
    if (/\b(ray|beam|light|laser|radiation|optical)\b/i.test(q)) {
      return this.get("Ray")!;
    }
    if (/\b(particle|wave|energy|force|velocity|vector|boundary)\b/i.test(q)) {
      return this.get("Particle") || this.get("Object")!;
    }
    if (/\b(callout|note|explanation|warning|badge|invariant)\b/i.test(q)) {
      return this.get("Callout") || this.get("Badge")!;
    }

    // Default universal fallback
    return this.get("GenericEntity") || this.get("Node")!;
  }

  /**
   * Lists all unique registered capabilities.
   */
  public listAll(): VisualCapability[] {
    const seen = new Set<string>();
    const list: VisualCapability[] = [];
    for (const [key, cap] of this.capabilities.entries()) {
      if (!seen.has(cap.id)) {
        seen.add(cap.id);
        list.push(cap);
      }
    }
    return list;
  }

  // ==========================================================================
  // Foundational Capabilities Registration
  // ==========================================================================

  private registerFoundationalCapabilities(): void {
    const reg = (cap: VisualCapability) => this.register(cap);
    registerStructuralCapabilities(reg);
    registerRelationshipCapabilities(reg);
    registerInteractionCapabilities(reg);
    registerStateCapabilities(reg);
    registerDomainAndAnnotationCapabilities(reg);
  }
}

/** Global singleton accessor */
export const visualCapabilities = VisualCapabilityRegistry.getInstance();
