/**
 * Foundational interaction and state visual capability definitions.
 */

import type { VisualCapability } from "./types-and-tokens";

type CapabilityRegistrar = (cap: VisualCapability) => void;

export function registerInteractionCapabilities(register: CapabilityRegistrar): void {
  // ------------------------------------------------------------------------
  // 3. INTERACTION CAPABILITIES
  // ------------------------------------------------------------------------
  register({
    id: "Actor",
    category: "interaction",
    semanticMeaning:
      "Autonomous active participant, client, user, peer, or agent in a protocol or workflow.",
    supportedProperties: ["name", "role", "avatar", "highlight"],
    layoutRequirements: {
      preferredLayout: "swimlane",
      minWidth: 100,
      minHeight: 80,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(100, String(c?.name || "Actor").length * 11 + 30),
      height: 80,
    }),
    animationCapabilities: [
      "CREATE",
      "REMOVE",
      "MOVE",
      "HIGHLIGHT",
      "STATE_CHANGE",
    ],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight", "elbowed"],
    },
    accessibilityLabel: (e) => `Actor ${e?.name || e?.label || ""}`,
    interactionBehavior: { selectable: true, inspectable: true },
  });

  register({
    id: "Client",
    category: "interaction",
    semanticMeaning:
      "Client-side computing agent initiating requests or interactions across a boundary.",
    supportedProperties: ["name", "state", "ip", "highlight"],
    layoutRequirements: {
      preferredLayout: "swimlane",
      minWidth: 120,
      minHeight: 70,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(120, String(c?.name || "Client").length * 11 + 30),
      height: 70,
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
      supportedRoutings: ["straight", "elbowed"],
    },
    accessibilityLabel: (e) => `Client ${e?.name || ""}`,
    interactionBehavior: { selectable: true, inspectable: true },
  });

  register({
    id: "Server",
    category: "interaction",
    semanticMeaning:
      "Server-side or host computing entity processing requests and serving responses.",
    supportedProperties: ["name", "port", "state", "highlight"],
    layoutRequirements: {
      preferredLayout: "swimlane",
      minWidth: 120,
      minHeight: 70,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(120, String(c?.name || "Server").length * 11 + 30),
      height: 70,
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
      supportedRoutings: ["straight", "elbowed"],
    },
    accessibilityLabel: (e) => `Server ${e?.name || ""}`,
    interactionBehavior: { selectable: true, inspectable: true },
  });

  register({
    id: "Device",
    category: "interaction",
    semanticMeaning:
      "Hardware unit, sensor, actuator, or peripheral endpoint.",
    supportedProperties: ["deviceType", "reading", "status"],
    layoutRequirements: {
      preferredLayout: "graph",
      minWidth: 100,
      minHeight: 70,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 110, height: 70 }),
    animationCapabilities: ["CREATE", "REMOVE", "PULSE", "MUTATE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight", "elbowed"],
    },
    accessibilityLabel: (e) => `Device ${e?.name || ""}`,
  });

  register({
    id: "Component",
    category: "interaction",
    semanticMeaning:
      "Modular software component, sub-routine, or service module.",
    supportedProperties: ["componentName", "version", "status"],
    layoutRequirements: {
      preferredLayout: "dag",
      minWidth: 110,
      minHeight: 65,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(110, String(c?.name || "Component").length * 10),
      height: 65,
    }),
    animationCapabilities: ["CREATE", "REMOVE", "MOVE", "STATE_CHANGE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight", "elbowed"],
    },
    accessibilityLabel: (e) => `Component ${e?.name || ""}`,
    interactionBehavior: { selectable: true, inspectable: true },
  });

  register({
    id: "Message",
    category: "interaction",
    semanticMeaning:
      "Transient communication message, payload, or protocol packet in transit.",
    supportedProperties: ["payload", "messageType", "seq", "ack"],
    layoutRequirements: {
      preferredLayout: "sequence",
      minWidth: 70,
      minHeight: 34,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(
        70,
        String(c?.payload || c?.label || "Msg").length * 9 + 20,
      ),
      height: 34,
    }),
    animationCapabilities: ["TRANSFER", "CREATE", "REMOVE", "PULSE"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: [],
    },
    accessibilityLabel: (e) => `Message ${e?.payload || e?.label || ""}`,
  });

  register({
    id: "Packet",
    category: "interaction",
    semanticMeaning:
      "Discrete network packet with headers, sequence numbers, and payload.",
    supportedProperties: ["seq", "ack", "flags", "payloadSize"],
    layoutRequirements: {
      preferredLayout: "sequence",
      minWidth: 80,
      minHeight: 36,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(80, String(c?.label || "Packet").length * 9 + 24),
      height: 36,
    }),
    animationCapabilities: ["TRANSFER", "CREATE", "REMOVE"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: [],
    },
    accessibilityLabel: (e) => `Packet ${e?.label || ""}`,
  });

  register({
    id: "Request",
    category: "interaction",
    semanticMeaning:
      "Outbound request message seeking data or remote state mutation.",
    supportedProperties: ["method", "endpoint", "body"],
    layoutRequirements: {
      preferredLayout: "sequence",
      minWidth: 80,
      minHeight: 36,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(80, String(c?.method || "GET").length * 10 + 40),
      height: 36,
    }),
    animationCapabilities: ["TRANSFER", "CREATE", "REMOVE"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: [],
    },
    accessibilityLabel: (e) =>
      `Request ${e?.method || ""} ${e?.endpoint || ""}`,
  });

  register({
    id: "Response",
    category: "interaction",
    semanticMeaning:
      "Inbound or return message fulfilling a preceding request.",
    supportedProperties: ["statusCode", "payload"],
    layoutRequirements: {
      preferredLayout: "sequence",
      minWidth: 80,
      minHeight: 36,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(80, String(c?.statusCode || "200 OK").length * 9 + 30),
      height: 36,
    }),
    animationCapabilities: ["TRANSFER", "CREATE", "REMOVE"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: [],
    },
    accessibilityLabel: (e) => `Response ${e?.statusCode || ""}`,
  });

  register({
    id: "Signal",
    category: "interaction",
    semanticMeaning:
      "Instantaneous control signal, trigger, interrupt, or pulse.",
    supportedProperties: ["signalName", "level"],
    layoutRequirements: {
      preferredLayout: "graph",
      minWidth: 60,
      minHeight: 30,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 70, height: 30 }),
    animationCapabilities: ["PULSE", "CREATE", "REMOVE"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: [],
    },
    accessibilityLabel: (e) => `Signal ${e?.signalName || ""}`,
  });

  register({
    id: "Event",
    category: "interaction",
    semanticMeaning:
      "Observable state occurrence or event notification emitted by a component.",
    supportedProperties: ["eventName", "timestamp", "payload"],
    layoutRequirements: {
      preferredLayout: "timeline",
      minWidth: 80,
      minHeight: 36,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(80, String(c?.eventName || "Event").length * 9 + 20),
      height: 36,
    }),
    animationCapabilities: ["CREATE", "PULSE", "REMOVE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight"],
    },
    accessibilityLabel: (e) => `Event ${e?.eventName || ""}`,
  });

  register({
    id: "Channel",
    category: "interaction",
    semanticMeaning:
      "Communication conduit or FIFO queue mediating communication between actors.",
    supportedProperties: ["capacity", "bufferSize"],
    layoutRequirements: {
      preferredLayout: "linear",
      minWidth: 120,
      minHeight: 40,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 140, height: 44 }),
    animationCapabilities: ["FLOW", "CREATE", "REMOVE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight"],
    },
    accessibilityLabel: (e) => `Channel ${e?.name || ""}`,
  });

  register({
    id: "Connection",
    category: "interaction",
    semanticMeaning:
      "Active session connection or socket boundary between two endpoints.",
    supportedProperties: ["status", "protocol"],
    layoutRequirements: {
      preferredLayout: "swimlane",
      minWidth: 80,
      minHeight: 24,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 100, height: 30 }),
    animationCapabilities: ["CONNECT", "DISCONNECT", "STATE_CHANGE"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["straight"],
    },
    accessibilityLabel: (e) => `Connection status ${e?.status || ""}`,
  });

  register({
    id: "Boundary",
    category: "interaction",
    semanticMeaning:
      "Security boundary, network subnet boundary, or physical medium interface.",
    supportedProperties: ["boundaryName", "mediumLeft", "mediumRight"],
    layoutRequirements: {
      preferredLayout: "coordinate",
      minWidth: 200,
      minHeight: 2,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 280, height: 4 }),
    animationCapabilities: ["CREATE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: false,
      canBeTarget: false,
      supportedRoutings: [],
    },
    accessibilityLabel: (e) => `Boundary ${e?.boundaryName || ""}`,
  });
}

export function registerStateCapabilities(register: CapabilityRegistrar): void {
  // ------------------------------------------------------------------------
  // 4. STATE CAPABILITIES
  // ------------------------------------------------------------------------
  register({
    id: "State",
    category: "state",
    semanticMeaning:
      "Discrete state node in a finite state machine, lifecycle, or protocol.",
    supportedProperties: [
      "stateName",
      "isInitial",
      "isTerminal",
      "highlight",
    ],
    layoutRequirements: {
      preferredLayout: "graph",
      minWidth: 80,
      minHeight: 50,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(
        80,
        String(c?.stateName || c?.label || "").length * 10 + 30,
      ),
      height: 54,
    }),
    animationCapabilities: [
      "CREATE",
      "REMOVE",
      "STATE_CHANGE",
      "HIGHLIGHT",
      "PULSE",
    ],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["curved", "straight"],
    },
    accessibilityLabel: (e) => `State ${e?.stateName || e?.label || ""}`,
    interactionBehavior: { selectable: true, inspectable: true },
  });

  register({
    id: "Decision",
    category: "state",
    semanticMeaning:
      "Conditional decision point evaluating predicates to determine alternative branch paths.",
    supportedProperties: [
      "condition",
      "selectedOutcomeId",
      "possibleOutcomes",
    ],
    layoutRequirements: {
      preferredLayout: "dag",
      minWidth: 90,
      minHeight: 70,
      resizable: true,
    },
    dynamicSizingRules: (c) => ({
      width: Math.max(90, String(c?.condition || "").length * 8 + 30),
      height: 70,
    }),
    animationCapabilities: ["CREATE", "REMOVE", "BRANCH", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["elbowed", "straight"],
    },
    accessibilityLabel: (e) => `Decision: ${e?.condition || ""}`,
    interactionBehavior: { selectable: true, inspectable: true },
  });

  register({
    id: "ActiveState",
    category: "state",
    semanticMeaning:
      "Presently active, focused, or evaluating operational state.",
    supportedProperties: ["name", "timer"],
    layoutRequirements: {
      preferredLayout: "graph",
      minWidth: 80,
      minHeight: 50,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 90, height: 54 }),
    animationCapabilities: ["PULSE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["curved"],
    },
    accessibilityLabel: (e) => `Active State: ${e?.name || ""}`,
  });

  register({
    id: "FailureState",
    category: "state",
    semanticMeaning:
      "Exceptional error, timeout, crash, or invariant breach state requiring recovery.",
    supportedProperties: ["errorReason", "recoveryTargetId"],
    layoutRequirements: {
      preferredLayout: "dag",
      minWidth: 90,
      minHeight: 54,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 100, height: 56 }),
    animationCapabilities: ["CREATE", "PULSE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["elbowed", "curved"],
    },
    accessibilityLabel: (e) => `Failure: ${e?.errorReason || ""}`,
  });

  register({
    id: "RecoveryState",
    category: "state",
    semanticMeaning:
      "Restorative or compensation state reverting or repairing a prior failure.",
    supportedProperties: ["action", "restoredTargetId"],
    layoutRequirements: {
      preferredLayout: "dag",
      minWidth: 90,
      minHeight: 54,
      resizable: true,
    },
    dynamicSizingRules: () => ({ width: 100, height: 56 }),
    animationCapabilities: ["CREATE", "STATE_CHANGE", "HIGHLIGHT"],
    connectorCapabilities: {
      canBeSource: true,
      canBeTarget: true,
      supportedRoutings: ["elbowed", "curved"],
    },
    accessibilityLabel: (e) => `Recovery State`,
  });
}
