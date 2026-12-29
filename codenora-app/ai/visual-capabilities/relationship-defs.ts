/**
 * Foundational relationship visual capability definitions.
 */

import type { VisualCapability } from "./types-and-tokens";

type CapabilityRegistrar = (cap: VisualCapability) => void;

export function registerRelationshipCapabilities(register: CapabilityRegistrar): void {
  // ------------------------------------------------------------------------
  // 2. RELATIONSHIP CAPABILITIES
  // ------------------------------------------------------------------------
  register({
    id: "DirectedEdge",
    category: "relationships",
    semanticMeaning:
      "Directed directional arrow indicating transfer, dependency, cause, or invocation.",
    supportedProperties: [
      "label",
      "weight",
      "color",
      "style",
      "highlight",
      "arrowhead",
    ],
    layoutRequirements: {
      preferredLayout: "graph",
      minWidth: 40,
      minHeight: 20,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 60, height: 20 }),
    animationCapabilities: [
      "CONNECT",
      "DISCONNECT",
      "HIGHLIGHT",
      "TRANSFER",
      "FLOW",
    ],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: ["straight", "curved", "elbowed", "flow"],
    },
    accessibilityLabel: (e) =>
      `Directed connection from ${e?.source || ""} to ${e?.target || ""}${
        e?.label ? ` labeled ${e.label}` : ""
      }`,
  });

  register({
    id: "UndirectedEdge",
    category: "relationships",
    semanticMeaning:
      "Symmetric, bidirectional, or undirected relationship link between entities.",
    supportedProperties: ["label", "weight", "color", "style"],
    layoutRequirements: {
      preferredLayout: "graph",
      minWidth: 40,
      minHeight: 20,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 60, height: 20 }),
    animationCapabilities: ["CONNECT", "DISCONNECT", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: ["straight", "curved"],
    },
    accessibilityLabel: (e) =>
      `Undirected connection between ${e?.source || ""} and ${
        e?.target || ""
      }`,
  });

  register({
    id: "BidirectionalEdge",
    category: "relationships",
    semanticMeaning:
      "Two-way mutual communication or bidirectional link between entities.",
    supportedProperties: ["label", "color", "style"],
    layoutRequirements: {
      preferredLayout: "graph",
      minWidth: 40,
      minHeight: 20,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 60, height: 20 }),
    animationCapabilities: ["CONNECT", "DISCONNECT", "FLOW"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: ["straight", "curved"],
    },
    accessibilityLabel: (e) =>
      `Two-way connection between ${e?.source || ""} and ${e?.target || ""}`,
  });

  register({
    id: "Dependency",
    category: "relationships",
    semanticMeaning:
      "Prerequisite dependency edge indicating that one entity requires another.",
    supportedProperties: ["requiredInvariant", "severity"],
    layoutRequirements: {
      preferredLayout: "dag",
      minWidth: 40,
      minHeight: 20,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 60, height: 20 }),
    animationCapabilities: ["CONNECT", "DISCONNECT", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: ["elbowed", "straight"],
    },
    accessibilityLabel: (e) =>
      `${e?.source || ""} depends on ${e?.target || ""}`,
  });

  register({
    id: "Association",
    category: "relationships",
    semanticMeaning:
      "Loose structural or logical association between entities.",
    supportedProperties: ["label", "style"],
    layoutRequirements: {
      preferredLayout: "graph",
      minWidth: 40,
      minHeight: 20,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 50, height: 20 }),
    animationCapabilities: ["CONNECT", "DISCONNECT"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: ["straight"],
    },
    accessibilityLabel: (e) =>
      `Association between ${e?.source || ""} and ${e?.target || ""}`,
  });

  register({
    id: "Hierarchy",
    category: "relationships",
    semanticMeaning:
      "Parent-child structural inheritance or subordination link.",
    supportedProperties: ["depth", "order"],
    layoutRequirements: {
      preferredLayout: "tree",
      minWidth: 40,
      minHeight: 20,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 50, height: 20 }),
    animationCapabilities: ["CONNECT", "DISCONNECT", "BRANCH"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: ["straight", "curved"],
    },
    accessibilityLabel: (e) =>
      `${e?.source || ""} is parent of ${e?.target || ""}`,
  });

  register({
    id: "Reference",
    category: "relationships",
    semanticMeaning: "Memory pointer, reference, or address citation.",
    supportedProperties: ["pointerName", "offset"],
    layoutRequirements: {
      preferredLayout: "memory",
      minWidth: 40,
      minHeight: 20,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 50, height: 20 }),
    animationCapabilities: ["CONNECT", "MOVE", "DISCONNECT"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: ["curved", "elbowed"],
    },
    accessibilityLabel: (e) => `Reference pointing to ${e?.target || ""}`,
  });

  register({
    id: "Ownership",
    category: "relationships",
    semanticMeaning:
      "Exclusive ownership or lifecycle management relationship.",
    supportedProperties: ["role"],
    layoutRequirements: {
      preferredLayout: "tree",
      minWidth: 40,
      minHeight: 20,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 50, height: 20 }),
    animationCapabilities: ["CONNECT", "DISCONNECT"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: ["elbowed"],
    },
    accessibilityLabel: (e) => `${e?.source || ""} owns ${e?.target || ""}`,
  });

  register({
    id: "Flow",
    category: "relationships",
    semanticMeaning:
      "Directional stream or continuous flow of items, energy, or data.",
    supportedProperties: ["rate", "direction", "medium"],
    layoutRequirements: {
      preferredLayout: "sequence",
      minWidth: 50,
      minHeight: 20,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 60, height: 20 }),
    animationCapabilities: ["FLOW", "PULSE"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: ["straight", "curved"],
    },
    accessibilityLabel: (e) =>
      `Flow from ${e?.source || ""} to ${e?.target || ""}`,
  });

  register({
    id: "DataFlow",
    category: "relationships",
    semanticMeaning:
      "Discrete data transmission or message stream between computing nodes.",
    supportedProperties: ["payloadType", "schema"],
    layoutRequirements: {
      preferredLayout: "dag",
      minWidth: 50,
      minHeight: 20,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 60, height: 20 }),
    animationCapabilities: ["TRANSFER", "FLOW", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: ["elbowed", "straight"],
    },
    accessibilityLabel: (e) => `Data flow to ${e?.target || ""}`,
  });

  register({
    id: "ControlFlow",
    category: "relationships",
    semanticMeaning:
      "Execution transfer, call return, or algorithmic sequencing.",
    supportedProperties: ["condition", "callType"],
    layoutRequirements: {
      preferredLayout: "dag",
      minWidth: 50,
      minHeight: 20,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 60, height: 20 }),
    animationCapabilities: ["TRANSFER", "CONNECT"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: ["elbowed", "curved"],
    },
    accessibilityLabel: (e) => `Control flow transfer to ${e?.target || ""}`,
  });

  register({
    id: "CausalLink",
    category: "relationships",
    semanticMeaning:
      "Explicit causal dependency indicating that event A caused event B.",
    supportedProperties: ["causeStatement", "consequence"],
    layoutRequirements: {
      preferredLayout: "dag",
      minWidth: 50,
      minHeight: 20,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 60, height: 20 }),
    animationCapabilities: ["CONNECT", "HIGHLIGHT", "PULSE"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: ["curved", "straight"],
    },
    accessibilityLabel: (e) => `${e?.source || ""} causes ${e?.target || ""}`,
  });

  register({
    id: "SequenceLink",
    category: "relationships",
    semanticMeaning:
      "Strict temporal ordering connector between consecutive milestones.",
    supportedProperties: ["orderIndex", "timeDelta"],
    layoutRequirements: {
      preferredLayout: "sequence",
      minWidth: 50,
      minHeight: 20,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 60, height: 20 }),
    animationCapabilities: ["CONNECT", "FLOW"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: ["straight", "elbowed"],
    },
    accessibilityLabel: (e) => `Sequence step ${e?.orderIndex || ""}`,
  });
}
