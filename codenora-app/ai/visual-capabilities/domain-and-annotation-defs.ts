/**
 * Foundational data, computation, memory, math/science, timeline, and annotation capability definitions.
 */

import type { VisualCapability } from "./types-and-tokens";

type CapabilityRegistrar = (cap: VisualCapability) => void;

export function registerDomainAndAnnotationCapabilities(register: CapabilityRegistrar): void {
  // ------------------------------------------------------------------------
  // 5. DATA CAPABILITIES
  // ------------------------------------------------------------------------
  register({
    id: "Table",
    category: "data",
    semanticMeaning:
      "Structured tabular dataset with named schema headers, columns, and rows.",
    supportedProperties: [
      "tableName",
      "headers",
      "rows",
      "highlightRowIndex",
    ],
    layoutRequirements: {
      preferredLayout: "table",
      minWidth: 200,
      minHeight: 120,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(200, (c?.headers?.length || 2) * 90),
      height: Math.max(100, 40 + (c?.rows?.length || 1) * 32),
    }),
    animationCapabilities: ["CREATE", "REMOVE", "MUTATE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["elbowed", "straight"],
    },
    accessibilityLabel: (e) => `Table ${e?.tableName || ""}`,
    interactionBehavior: { selectable: true, inspectable: true },
  });

  register({
    id: "Database",
    category: "data",
    semanticMeaning:
      "Relational, document, or key-value storage engine maintaining ACID records.",
    supportedProperties: ["dbName", "engineType", "status"],
    layoutRequirements: {
      preferredLayout: "graph",
      minWidth: 100,
      minHeight: 110,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 110, height: 120 }),
    animationCapabilities: ["CREATE", "REMOVE", "PULSE", "MUTATE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["elbowed", "straight"],
    },
    accessibilityLabel: (e) => `Database ${e?.dbName || ""}`,
  });

  register({
    id: "Record",
    category: "data",
    semanticMeaning:
      "A single tabular record, tuple, or structured entity entry in a dataset.",
    supportedProperties: ["fields", "recordId", "highlight"],
    layoutRequirements: {
      preferredLayout: "table",
      minWidth: 160,
      minHeight: 36,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(
        160,
        (c?.fields ? Object.keys(c.fields).length : 2) * 80,
      ),
      height: 36,
    }),
    animationCapabilities: ["CREATE", "REMOVE", "MUTATE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight", "elbowed"],
    },
    accessibilityLabel: (e) => `Record ${e?.recordId || ""}`,
    interactionBehavior: { selectable: true, inspectable: true },
  });

  register({
    id: "Header",
    category: "data",
    semanticMeaning:
      "Schema column header or table title defining attribute names and types.",
    supportedProperties: ["title", "columns"],
    layoutRequirements: {
      preferredLayout: "table",
      minWidth: 160,
      minHeight: 32,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(160, (c?.columns?.length || 2) * 80),
      height: 32,
    }),
    animationCapabilities: ["CREATE", "REMOVE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: [],
    },
    accessibilityLabel: (e) => `Header: ${e?.title || ""}`,
  });

  register({
    id: "Cell",
    category: "data",
    semanticMeaning:
      "Individual data cell holding a single scalar value or address.",
    supportedProperties: ["value", "index", "highlight"],
    layoutRequirements: {
      preferredLayout: "matrix",
      minWidth: 50,
      minHeight: 40,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 56, height: 44 }),
    animationCapabilities: ["MUTATE", "HIGHLIGHT", "PULSE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight"],
    },
    accessibilityLabel: (e) => `Cell: ${e?.value || ""}`,
  });

  // ------------------------------------------------------------------------
  // 6. COMPUTATION CAPABILITIES
  // ------------------------------------------------------------------------
  register({
    id: "CallFrame",
    category: "computation",
    semanticMeaning:
      "Stack activation record representing an active function call, parameters, and scope.",
    supportedProperties: [
      "functionName",
      "parameters",
      "returnValue",
      "highlight",
    ],
    layoutRequirements: {
      preferredLayout: "memory",
      minWidth: 140,
      minHeight: 44,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(140, String(c?.functionName || "").length * 10 + 40),
      height: 44,
    }),
    animationCapabilities: ["CREATE", "REMOVE", "MUTATE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["elbowed", "straight"],
    },
    accessibilityLabel: (e) => `Call Frame: ${e?.functionName || ""}`,
    interactionBehavior: { selectable: true, inspectable: true },
  });

  register({
    id: "StackFrame",
    category: "computation",
    semanticMeaning:
      "Execution stack frame containing local variables and return address.",
    supportedProperties: ["name", "variables"],
    layoutRequirements: {
      preferredLayout: "memory",
      minWidth: 140,
      minHeight: 44,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 140, height: 44 }),
    animationCapabilities: ["CREATE", "REMOVE", "MUTATE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["elbowed"],
    },
    accessibilityLabel: (e) => `Stack Frame: ${e?.name || ""}`,
  });

  register({
    id: "Process",
    category: "computation",
    semanticMeaning:
      "Operating system process with PID, memory address space, and state.",
    supportedProperties: ["pid", "processName", "state"],
    layoutRequirements: {
      preferredLayout: "dag",
      minWidth: 120,
      minHeight: 60,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 130, height: 64 }),
    animationCapabilities: ["CREATE", "REMOVE", "MOVE", "STATE_CHANGE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight", "elbowed"],
    },
    accessibilityLabel: (e) =>
      `Process ${e?.pid || ""}: ${e?.processName || ""}`,
  });

  register({
    id: "Queue",
    category: "computation",
    semanticMeaning:
      "FIFO buffer or task queue holding jobs pending scheduling or dispatch.",
    supportedProperties: ["queueName", "length"],
    layoutRequirements: {
      preferredLayout: "linear",
      minWidth: 140,
      minHeight: 50,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(140, (c?.items?.length || 3) * 40),
      height: 50,
    }),
    animationCapabilities: ["CREATE", "REMOVE", "TRANSFER"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight"],
    },
    accessibilityLabel: (e) => `Queue ${e?.queueName || ""}`,
  });

  // ------------------------------------------------------------------------
  // 7. MEMORY CAPABILITIES
  // ------------------------------------------------------------------------
  register({
    id: "MemoryBlock",
    category: "memory",
    semanticMeaning:
      "Allocated memory chunk, heap buffer, or hardware register.",
    supportedProperties: ["address", "size", "allocated", "highlight"],
    layoutRequirements: {
      preferredLayout: "memory",
      minWidth: 120,
      minHeight: 46,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 130, height: 48 }),
    animationCapabilities: ["CREATE", "REMOVE", "MUTATE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["curved", "straight"],
    },
    accessibilityLabel: (e) => `Memory block at ${e?.address || ""}`,
  });

  register({
    id: "Pointer",
    category: "memory",
    semanticMeaning:
      "Reference pointing to an address, node, or pivot in a data structure.",
    supportedProperties: ["name", "targetId", "color"],
    layoutRequirements: {
      preferredLayout: "graph",
      minWidth: 50,
      minHeight: 30,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 60, height: 32 }),
    animationCapabilities: ["MOVE", "CREATE", "REMOVE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: false,
      supportedRoutings: ["curved", "straight"],
    },
    accessibilityLabel: (e) => `Pointer ${e?.name || ""}`,
  });

  // ------------------------------------------------------------------------
  // 8. MATHEMATICS & SCIENCE CAPABILITIES
  // ------------------------------------------------------------------------
  register({
    id: "Equation",
    category: "mathematics",
    semanticMeaning:
      "Mathematical expression, equality, recurrence relation, or proof step.",
    supportedProperties: ["formula", "label", "highlightTerm"],
    layoutRequirements: {
      preferredLayout: "linear",
      minWidth: 160,
      minHeight: 50,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(160, String(c?.formula || "").length * 12 + 40),
      height: 50,
    }),
    animationCapabilities: ["MUTATE", "CREATE", "REMOVE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight"],
    },
    accessibilityLabel: (e) => `Equation: ${e?.formula || ""}`,
  });

  register({
    id: "Axis",
    category: "mathematics",
    semanticMeaning: "Coordinate axis with labels, scale ticks, and bounds.",
    supportedProperties: ["orientation", "range", "label"],
    layoutRequirements: {
      preferredLayout: "coordinate",
      minWidth: 200,
      minHeight: 20,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 240, height: 30 }),
    animationCapabilities: ["CREATE", "REMOVE"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: [],
    },
    accessibilityLabel: (e) => `Axis ${e?.label || ""}`,
  });

  register({
    id: "Ray",
    category: "science",
    semanticMeaning:
      "Directional light ray, wave front, or particle path through media.",
    supportedProperties: ["angle", "medium", "refractionIndex"],
    layoutRequirements: {
      preferredLayout: "coordinate",
      minWidth: 80,
      minHeight: 40,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 120, height: 60 }),
    animationCapabilities: ["CREATE", "MOVE", "FLOW"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight"],
    },
    accessibilityLabel: (e) => `Ray in medium ${e?.medium || ""}`,
  });

  register({
    id: "Particle",
    category: "science",
    semanticMeaning:
      "Physical discrete particle, atom, molecule, or electron.",
    supportedProperties: ["charge", "velocity", "mass"],
    layoutRequirements: {
      preferredLayout: "coordinate",
      minWidth: 30,
      minHeight: 30,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 36, height: 36 }),
    animationCapabilities: ["MOVE", "CREATE", "REMOVE", "PULSE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight"],
    },
    accessibilityLabel: (e) => `Particle ${e?.label || ""}`,
  });

  // ------------------------------------------------------------------------
  // 9. ANNOTATION CAPABILITIES
  // ------------------------------------------------------------------------
  // ------------------------------------------------------------------------
  // 10. TIMELINE CAPABILITIES
  // ------------------------------------------------------------------------
  register({
    id: "Timeline",
    category: "timeline",
    semanticMeaning:
      "Linear chronological track representing sequence of state progressions.",
    supportedProperties: ["direction", "phases", "activeStep"],
    layoutRequirements: {
      preferredLayout: "timeline",
      minWidth: 320,
      minHeight: 60,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 360, height: 70 }),
    animationCapabilities: ["CREATE", "EXPAND", "FLOW"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight"],
    },
    accessibilityLabel: () => "Timeline track",
  });

  register({
    id: "TimelineEvent",
    category: "timeline",
    semanticMeaning:
      "Discrete milestone or event along a chronological timeline.",
    supportedProperties: ["time", "label", "status"],
    layoutRequirements: {
      preferredLayout: "timeline",
      minWidth: 80,
      minHeight: 40,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 90, height: 40 }),
    animationCapabilities: ["CREATE", "HIGHLIGHT", "STATE_CHANGE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight"],
    },
    accessibilityLabel: (e) => `Event: ${e?.label || ""}`,
  });

  register({
    id: "Phase",
    category: "timeline",
    semanticMeaning:
      "High-level conceptual phase enclosing multiple transformation events.",
    supportedProperties: ["name", "duration", "active"],
    layoutRequirements: {
      preferredLayout: "timeline",
      minWidth: 160,
      minHeight: 80,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 180, height: 90 }),
    animationCapabilities: ["CREATE", "EXPAND", "COLLAPSE"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: [],
    },
    accessibilityLabel: (e) => `Phase: ${e?.name || ""}`,
  });

  // ------------------------------------------------------------------------
  // 11. ANNOTATION CAPABILITIES
  // ------------------------------------------------------------------------
  register({
    id: "Callout",
    category: "annotation",
    semanticMeaning:
      "Prominent pedagogical callout highlighting what changed, why, and what to notice.",
    supportedProperties: ["title", "text", "role", "highlight"],
    layoutRequirements: {
      preferredLayout: "hybrid",
      minWidth: 160,
      minHeight: 60,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(
        160,
        Math.min(260, String(c?.text || "").length * 7 + 40),
      ),
      height: Math.max(
        60,
        Math.ceil(String(c?.text || "").length / 32) * 22 + 36,
      ),
    }),
    animationCapabilities: ["CREATE", "REMOVE", "MUTATE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: false,
      supportedRoutings: ["straight"],
    },
    accessibilityLabel: (e) => `Note: ${e?.text || ""}`,
  });

  register({
    id: "Badge",
    category: "annotation",
    semanticMeaning:
      "Compact status or invariant verification badge attached to an entity.",
    supportedProperties: ["text", "color", "variant"],
    layoutRequirements: {
      preferredLayout: "hybrid",
      minWidth: 60,
      minHeight: 26,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(60, String(c?.text || "").length * 8 + 20),
      height: 26,
    }),
    animationCapabilities: ["CREATE", "REMOVE", "STATE_CHANGE"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: [],
    },
    accessibilityLabel: (e) => `Badge: ${e?.text || ""}`,
  });

  register({
    id: "InvariantBadge",
    category: "annotation",
    semanticMeaning:
      "Verified executable correctness badge confirming invariant satisfaction.",
    supportedProperties: ["statement", "satisfied"],
    layoutRequirements: {
      preferredLayout: "hybrid",
      minWidth: 90,
      minHeight: 28,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(90, String(c?.statement || "").length * 8 + 24),
      height: 28,
    }),
    animationCapabilities: ["CREATE", "PULSE", "STATE_CHANGE"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: [],
    },
    accessibilityLabel: (e) => `Invariant: ${e?.statement || ""}`,
  });
}
