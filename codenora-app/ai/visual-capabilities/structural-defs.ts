/**
 * Foundational structural visual capability definitions.
 */

import type { VisualCapability } from "./types-and-tokens";

type CapabilityRegistrar = (cap: VisualCapability) => void;

export function registerStructuralCapabilities(register: CapabilityRegistrar): void {
  // ------------------------------------------------------------------------
  // 1. STRUCTURAL CAPABILITIES
  // ------------------------------------------------------------------------
  register({
    id: "Node",
    category: "structural",
    semanticMeaning:
      "Atomic discrete semantic entity or component in a graph, system, or topology.",
    supportedProperties: [
      "label",
      "value",
      "state",
      "highlight",
      "shape",
      "color",
      "diameter",
    ],
    layoutRequirements: {
      preferredLayout: "graph",
      minWidth: 60,
      minHeight: 60,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(
        64,
        Math.min(180, (String(c?.label || c?.value || "").length + 2) * 10),
      ),
      height: 64,
    }),
    animationCapabilities: [
      "CREATE",
      "REMOVE",
      "MOVE",
      "MUTATE",
      "HIGHLIGHT",
      "PULSE",
      "STATE_CHANGE",
    ],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight", "curved", "elbowed"],
    },
    accessibilityLabel: (e) =>
      `Node ${e?.label || e?.id || ""}: ${e?.value || ""}`,
    interactionBehavior: { selectable: true, inspectable: true },
  });

  register({
    id: "GenericEntity",
    category: "structural",
    semanticMeaning:
      "Universal foundational entity fallback when no specialized visual capability matches.",
    supportedProperties: [
      "label",
      "value",
      "state",
      "highlight",
      "shape",
      "color",
    ],
    layoutRequirements: {
      preferredLayout: "hybrid",
      minWidth: 60,
      minHeight: 60,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(
        64,
        Math.min(180, (String(c?.label || c?.value || "").length + 2) * 10),
      ),
      height: 64,
    }),
    animationCapabilities: [
      "CREATE",
      "REMOVE",
      "MOVE",
      "MUTATE",
      "HIGHLIGHT",
    ],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight", "curved", "elbowed"],
    },
    accessibilityLabel: (e) => `Entity ${e?.label || e?.id || ""}`,
    interactionBehavior: { selectable: true, inspectable: true },
  });

  register({
    id: "Container",
    category: "structural",
    semanticMeaning:
      "Bounded spatial enclosure grouping related sub-entities, subsystems, or execution scopes.",
    supportedProperties: ["label", "title", "borderStyle", "fill", "padding"],
    childrenTypes: ["Node", "Cell", "Card", "Row", "Table", "Process"],
    layoutRequirements: {
      preferredLayout: "hybrid",
      minWidth: 200,
      minHeight: 140,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(220, (c?.childrenCount || 1) * 80),
      height: Math.max(160, (c?.childrenCount || 1) * 60),
    }),
    animationCapabilities: [
      "CREATE",
      "REMOVE",
      "EXPAND",
      "COLLAPSE",
      "HIGHLIGHT",
    ],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["elbowed", "straight"],
    },
    accessibilityLabel: (e) => `Container ${e?.label || e?.id || ""}`,
    interactionBehavior: {
      selectable: true,
      expandable: true,
      inspectable: true,
    },
  });

  register({
    id: "Group",
    category: "structural",
    semanticMeaning:
      "Logical grouping of elements that share semantic coordination or lifecycle.",
    supportedProperties: ["label", "highlight", "role"],
    layoutRequirements: {
      preferredLayout: "hybrid",
      minWidth: 100,
      minHeight: 60,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 140, height: 80 }),
    animationCapabilities: ["CREATE", "REMOVE", "MOVE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight", "elbowed"],
    },
    accessibilityLabel: (e) => `Group ${e?.label || e?.id || ""}`,
  });

  register({
    id: "Card",
    category: "structural",
    semanticMeaning:
      "Structured informational card with title, property fields, and status badges.",
    supportedProperties: ["title", "fields", "badge", "highlight"],
    layoutRequirements: {
      preferredLayout: "grid",
      minWidth: 160,
      minHeight: 100,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(160, Math.min(260, String(c?.title || "").length * 11)),
      height: Math.max(90, 40 + (c?.fields?.length || 0) * 24),
    }),
    animationCapabilities: ["CREATE", "REMOVE", "MUTATE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight", "elbowed"],
    },
    accessibilityLabel: (e) => `Card ${e?.title || e?.id || ""}`,
    interactionBehavior: { selectable: true, inspectable: true },
  });

  register({
    id: "Panel",
    category: "structural",
    semanticMeaning:
      "Dedicated side or bottom display panel presenting technical metrics or live code.",
    supportedProperties: ["title", "content", "language"],
    layoutRequirements: {
      preferredLayout: "linear",
      minWidth: 260,
      minHeight: 140,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 280, height: 180 }),
    animationCapabilities: ["CREATE", "REMOVE", "EXPAND", "COLLAPSE"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: [],
    },
    accessibilityLabel: (e) => `Panel ${e?.title || ""}`,
  });

  register({
    id: "Cluster",
    category: "structural",
    semanticMeaning:
      "Densely coupled collection of nodes or components representing a sub-network or module.",
    supportedProperties: ["name", "density", "boundaryColor"],
    layoutRequirements: {
      preferredLayout: "radial",
      minWidth: 180,
      minHeight: 180,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: 120 + (c?.count || 3) * 20,
      height: 120 + (c?.count || 3) * 20,
    }),
    animationCapabilities: ["CREATE", "REMOVE", "PULSE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["curved", "straight"],
    },
    accessibilityLabel: (e) => `Cluster ${e?.name || ""}`,
  });

  register({
    id: "Tree",
    category: "structural",
    semanticMeaning:
      "Hierarchical parent-child tree data structure or taxonomy.",
    supportedProperties: [
      "rootId",
      "branchingFactor",
      "levelGap",
      "siblingGap",
    ],
    layoutRequirements: {
      preferredLayout: "tree",
      minWidth: 180,
      minHeight: 140,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(200, (c?.leavesCount || 2) * 80),
      height: (c?.depth || 2) * 100,
    }),
    animationCapabilities: ["CREATE", "REMOVE", "MOVE", "BRANCH", "MERGE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight", "curved"],
    },
    accessibilityLabel: (e) => `Tree ${e?.label || ""}`,
  });

  register({
    id: "Graph",
    category: "structural",
    semanticMeaning:
      "Interconnected network of vertices and directed or undirected relationships.",
    supportedProperties: ["directed", "weighted", "cyclic"],
    layoutRequirements: {
      preferredLayout: "graph",
      minWidth: 240,
      minHeight: 200,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(240, (c?.nodeCount || 4) * 60),
      height: Math.max(200, (c?.nodeCount || 4) * 50),
    }),
    animationCapabilities: [
      "CREATE",
      "REMOVE",
      "MOVE",
      "CONNECT",
      "DISCONNECT",
    ],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight", "curved"],
    },
    accessibilityLabel: (e) =>
      `Graph network with ${e?.nodeCount || 0} nodes`,
  });

  register({
    id: "Array",
    category: "structural",
    semanticMeaning:
      "Contiguous sequence of indexed slots representing sequential memory or buffer cells.",
    supportedProperties: [
      "length",
      "cellWidth",
      "cellHeight",
      "indicesVisible",
    ],
    layoutRequirements: {
      preferredLayout: "linear",
      minWidth: 160,
      minHeight: 60,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(160, (c?.length || 4) * 64),
      height: 70,
    }),
    animationCapabilities: [
      "CREATE",
      "REMOVE",
      "MUTATE",
      "MOVE",
      "HIGHLIGHT",
    ],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["elbowed", "straight"],
    },
    accessibilityLabel: (e) => `Array of size ${e?.length || 0}`,
  });

  register({
    id: "Matrix",
    category: "structural",
    semanticMeaning:
      "2D grid of values or mathematical elements indexed by row and column.",
    supportedProperties: ["rows", "cols", "cellGap"],
    layoutRequirements: {
      preferredLayout: "matrix",
      minWidth: 140,
      minHeight: 140,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(140, (c?.cols || 3) * 50),
      height: Math.max(140, (c?.rows || 3) * 50),
    }),
    animationCapabilities: ["CREATE", "REMOVE", "MUTATE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight"],
    },
    accessibilityLabel: (e) => `Matrix ${e?.rows || 0} by ${e?.cols || 0}`,
  });

  register({
    id: "Grid",
    category: "structural",
    semanticMeaning:
      "Multi-row and multi-column visual grid organizing independent or parallel items.",
    supportedProperties: ["columns", "rows", "gap"],
    layoutRequirements: {
      preferredLayout: "grid",
      minWidth: 200,
      minHeight: 160,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: (c?.columns || 3) * 120,
      height: (c?.rows || 2) * 100,
    }),
    animationCapabilities: ["CREATE", "REMOVE", "REORDER"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["elbowed", "straight"],
    },
    accessibilityLabel: (e) => `Grid layout`,
  });

  register({
    id: "Column",
    category: "structural",
    semanticMeaning: "Vertical column stack of entities or fields.",
    supportedProperties: ["width", "gap"],
    layoutRequirements: {
      preferredLayout: "linear",
      minWidth: 100,
      minHeight: 120,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: 120,
      height: Math.max(100, (c?.itemCount || 2) * 50),
    }),
    animationCapabilities: ["CREATE", "REMOVE", "MOVE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight", "elbowed"],
    },
    accessibilityLabel: (e) => `Column`,
  });

  register({
    id: "Row",
    category: "structural",
    semanticMeaning: "Horizontal row sequence of entities or fields.",
    supportedProperties: ["height", "gap"],
    layoutRequirements: {
      preferredLayout: "linear",
      minWidth: 160,
      minHeight: 50,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(160, (c?.itemCount || 3) * 80),
      height: 50,
    }),
    animationCapabilities: ["CREATE", "REMOVE", "MOVE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight", "elbowed"],
    },
    accessibilityLabel: (e) => `Row`,
  });
}
