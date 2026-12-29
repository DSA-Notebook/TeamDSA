import { describe, it, expect } from "vitest";
import {
  VisualReasoningEngine,
  VisualCapabilityRegistry,
  VisualEvidencePlanner,
  VisualCompositionPlanner,
  VisualElementPlanner,
  RelationshipPlanner,
  SpatialIntentPlanner,
  VisualTransformationPlanner,
} from "../ai/visual-reasoning";
import { createSemanticEntity, createSemanticState } from "../ai/semantic-world";
import { createConfidence } from "../ai/confidence-model";

import type { AuthoritativeSemanticModel } from "../ai/authoritative-model";

describe("Cognora 5.0 — Universal Visual Reasoning Engine", () => {
  // ==========================================================================
  // 1. Visual Capability Registry & Affordances
  // ==========================================================================
  describe("1. Visual Capability Registry & Dynamic Affordances", () => {
    it("contains foundational capabilities across all required categories", () => {
      const allCaps = VisualCapabilityRegistry.getAll();
      expect(allCaps.length).toBeGreaterThanOrEqual(20);

      const structural = VisualCapabilityRegistry.getByCategory("structural");
      const tabular = VisualCapabilityRegistry.getByCategory("tabular");
      const interaction = VisualCapabilityRegistry.getByCategory("interaction");
      const state = VisualCapabilityRegistry.getByCategory("state");
      const memory = VisualCapabilityRegistry.getByCategory("memory");
      const mathematical =
        VisualCapabilityRegistry.getByCategory("mathematical");
      const computation = VisualCapabilityRegistry.getByCategory("computation");

      expect(structural.length).toBeGreaterThan(0);
      expect(tabular.length).toBeGreaterThan(0);
      expect(interaction.length).toBeGreaterThan(0);
      expect(state.length).toBeGreaterThan(0);
      expect(memory.length).toBeGreaterThan(0);
      expect(mathematical.length).toBeGreaterThan(0);
      expect(computation.length).toBeGreaterThan(0);
    });

    it("dynamically resolves capabilities from roles, types, and labels without topic hardcoding", () => {
      // Endpoints & Actors
      expect(
        VisualCapabilityRegistry.resolveMatchingCapability("client", "Endpoint")
          .id,
      ).toBe("Client");
      expect(
        VisualCapabilityRegistry.resolveMatchingCapability("server", "Host").id,
      ).toBe("Server");
      expect(
        VisualCapabilityRegistry.resolveMatchingCapability(
          "actor",
          "Participant",
        ).id,
      ).toBe("Actor");

      // Tabular & Records
      expect(
        VisualCapabilityRegistry.resolveMatchingCapability("table", "Dataset")
          .id,
      ).toBe("Table");
      expect(
        VisualCapabilityRegistry.resolveMatchingCapability("record", "Row").id,
      ).toBe("Record");

      // Messages & Signals
      expect(
        VisualCapabilityRegistry.resolveMatchingCapability(
          "message",
          "Datagram",
        ).id,
      ).toBe("MessagePacket");

      // Automata & Decisions
      expect(
        VisualCapabilityRegistry.resolveMatchingCapability(
          "state_node",
          "State",
        ).id,
      ).toBe("StateNode");
      expect(
        VisualCapabilityRegistry.resolveMatchingCapability(
          "decision",
          "Condition",
        ).id,
      ).toBe("DecisionNode");

      // Physical & Mathematical
      expect(
        VisualCapabilityRegistry.resolveMatchingCapability("ray", "Beam").id,
      ).toBe("TrajectoryRay");
      expect(
        VisualCapabilityRegistry.resolveMatchingCapability(
          "equation",
          "Formula",
        ).id,
      ).toBe("EquationBlock");

      // Unknown invented term resolves gracefully to GenericEntity
      expect(
        VisualCapabilityRegistry.resolveMatchingCapability(
          "flux-distributor",
          "UnknownDevice",
        ).id,
      ).toBe("GenericEntity");
    });
  });

  // ==========================================================================
  // 2. Visual Evidence Planning (Priority, Clutter Elimination, Operation Distinction)
  // ==========================================================================
  describe("2. Visual Evidence Planning", () => {
    it("distinguishes persistent stateful entities from transient operational flows", () => {
      const mockModel: AuthoritativeSemanticModel = {
        id: "bank-transfer-model",
        problem: {
          concept: "Account Transfer",
          question: "Transfer funds from Account A to Account B",
          intent: "EXPLAIN",
          objective: "Demonstrate ACID transfer",
        } as any,
        world: {
          entities: [
            {
              id: "acc-a",
              label: "Account A (Balance: $500)",
              type: "Table",
              semanticRole: "table",
            },
            {
              id: "acc-b",
              label: "Account B (Balance: $200)",
              type: "Table",
              semanticRole: "table",
            },
            {
              id: "op-debit",
              label: "Debit $100",
              type: "Operation",
              semanticRole: "operation",
            },
            {
              id: "op-credit",
              label: "Credit $100",
              type: "Operation",
              semanticRole: "operation",
            },
          ],
          relationships: [
            {
              id: "rel-flow",
              source: "acc-a",
              target: "acc-b",
              type: "transfer",
              label: "Transfer $100",
            },
          ],
          states: [],
        } as any,
        rules: [],
        invariants: [],
        states: [
          createSemanticState(0, "Initial", {
            entities: new Map([
              [
                "acc-a",
                createSemanticEntity(
                  "acc-a",
                  "Table",
                  "Account A (Balance: $500)",
                  { balance: 500 },
                  { semanticRole: "table" },
                ),
              ],
              [
                "acc-b",
                createSemanticEntity(
                  "acc-b",
                  "Table",
                  "Account B (Balance: $200)",
                  { balance: 200 },
                  { semanticRole: "table" },
                ),
              ],
            ]),
            relationships: new Map(),
          }),
        ],
        transformations: [],
        derivedValuesByState: {},
        goalSatisfaction: {
          satisfied: true,
          objective: "Transfer",
          verifiedCriteria: [],
          summary: "OK",
        },
        strategy: "visual",
        confidence: createConfidence(1, "KNOWN", "High"),
        timestamp: Date.now(),
      };

      const evidencePlan = VisualEvidencePlanner.plan(mockModel);

      // Primary stateful entities are prioritized
      const accAEv = evidencePlan.items.get("acc-a");
      const accBEv = evidencePlan.items.get("acc-b");
      expect(accAEv).toBeDefined();
      expect(accAEv?.priority).toBe("PRIMARY");
      expect(accAEv?.shouldRender).toBe(true);

      expect(accBEv).toBeDefined();
      expect(accBEv?.priority).toBe("PRIMARY");
      expect(accBEv?.shouldRender).toBe(true);

      // Transient operational actions are demoted from static primary boxes to avoid clutter
      const debitEv = evidencePlan.items.get("op-debit");
      expect(debitEv?.priority).toBe("TEMPORARY");
      expect(debitEv?.shouldRender).toBe(false);
    });
  });

  // ==========================================================================
  // 3. Visual Composition Planning (Single & Composite Strategies)
  // ==========================================================================
  describe("3. Visual Composition Planning", () => {
    it("dynamically plans two-party interaction composition from topology", () => {
      const model: AuthoritativeSemanticModel = {
        id: "two-party-model",
        problem: {
          concept: "Protocol Flow",
          question: "Client to server request",
          intent: "EXPLAIN",
          objective: "Flow",
        } as any,
        world: {
          entities: [
            {
              id: "c1",
              label: "Client Host",
              type: "Client",
              semanticRole: "client",
            },
            {
              id: "s1",
              label: "Server Host",
              type: "Server",
              semanticRole: "server",
            },
          ],
          relationships: [
            {
              id: "r1",
              source: "c1",
              target: "s1",
              type: "request",
              label: "REQ",
            },
          ],
          states: [],
        } as any,
        rules: [],
        invariants: [],
        states: [createSemanticState(0, "Init")],
        transformations: [],
        derivedValuesByState: {},
        goalSatisfaction: {
          satisfied: true,
          objective: "Flow",
          verifiedCriteria: [],
          summary: "OK",
        },
        strategy: "visual",
        confidence: createConfidence(1, "KNOWN", "High"),
        timestamp: Date.now(),
      };

      const evPlan = VisualEvidencePlanner.plan(model);
      const compPlan = VisualCompositionPlanner.plan(model, evPlan);

      expect(compPlan.primaryStrategy).toBe("interaction");
      expect(compPlan.rationale).toContain("communication");
    });

    it("dynamically plans circular cycle composition for closed-loop graphs", () => {
      const model: AuthoritativeSemanticModel = {
        id: "cycle-model",
        problem: {
          concept: "Energy Cycle",
          question: "Closed biological cycle",
          intent: "EXPLAIN",
          objective: "Cycle",
        } as any,
        world: {
          entities: [
            { id: "stage1", label: "Stage 1", type: "GenericEntity" },
            { id: "stage2", label: "Stage 2", type: "GenericEntity" },
            { id: "stage3", label: "Stage 3", type: "GenericEntity" },
          ],
          relationships: [
            { id: "r12", source: "stage1", target: "stage2", type: "advances" },
            { id: "r23", source: "stage2", target: "stage3", type: "advances" },
            { id: "r31", source: "stage3", target: "stage1", type: "advances" },
          ],
          states: [],
        } as any,
        rules: [],
        invariants: [],
        states: [createSemanticState(0, "Init")],
        transformations: [],
        derivedValuesByState: {},
        goalSatisfaction: {
          satisfied: true,
          objective: "Cycle",
          verifiedCriteria: [],
          summary: "OK",
        },
        strategy: "visual",
        confidence: createConfidence(1, "KNOWN", "High"),
        timestamp: Date.now(),
      };

      const evPlan = VisualEvidencePlanner.plan(model);
      const compPlan = VisualCompositionPlanner.plan(model, evPlan);

      expect(compPlan.primaryStrategy).toBe("cycle");
      expect(compPlan.rationale).toContain("closed");
    });

    it("dynamically plans composite composition (tabular + flow) for transactional ledgers", () => {
      const model: AuthoritativeSemanticModel = {
        id: "tx-composite-model",
        problem: {
          concept: "Ledger Transaction",
          question: "Ledger update with state validation",
          intent: "EXPLAIN",
          objective: "Tx",
        } as any,
        world: {
          entities: [
            {
              id: "tbl-accounts",
              label: "Accounts Table",
              type: "Table",
              semanticRole: "table",
            },
            {
              id: "state-active",
              label: "ACTIVE",
              type: "StateNode",
              semanticRole: "state",
            },
            {
              id: "state-committed",
              label: "COMMITTED",
              type: "StateNode",
              semanticRole: "state",
            },
          ],
          relationships: [
            {
              id: "rel-trans",
              source: "state-active",
              target: "state-committed",
              type: "transition",
            },
          ],
          states: [],
        } as any,
        rules: [],
        invariants: [],
        states: [createSemanticState(0, "Init")],
        transformations: [],
        derivedValuesByState: {},
        goalSatisfaction: {
          satisfied: true,
          objective: "Tx",
          verifiedCriteria: [],
          summary: "OK",
        },
        strategy: "visual",
        confidence: createConfidence(1, "KNOWN", "High"),
        timestamp: Date.now(),
      };

      const evPlan = VisualEvidencePlanner.plan(model);
      const compPlan = VisualCompositionPlanner.plan(model, evPlan);

      expect(compPlan.isComposite).toBe(true);
      expect(compPlan.primaryStrategy).toBe("tabular");
      expect(compPlan.secondaryStrategies.length).toBeGreaterThan(0);
    });
  });

  // ==========================================================================
  // 4. Relationship & Connector Planning (Real Excalidraw Connectors)
  // ==========================================================================
  describe("4. Relationship & Connector Planning", () => {
    it("enforces real connectors with endpoint bindings, routing, and proper directions", () => {
      const model: AuthoritativeSemanticModel = {
        id: "rel-model",
        problem: {
          concept: "Message Flow",
          question: "Sender transmits packet to receiver",
          intent: "EXPLAIN",
          objective: "Transmit",
        } as any,
        world: {
          entities: [
            { id: "sender", label: "Sender", type: "Client" },
            { id: "receiver", label: "Receiver", type: "Server" },
          ],
          relationships: [
            {
              id: "flow-1",
              source: "sender",
              target: "receiver",
              type: "message",
              label: "DATA_PKT",
            },
            {
              id: "self-loop",
              source: "sender",
              target: "sender",
              type: "recurse",
            },
          ],
          states: [],
        } as any,
        rules: [],
        invariants: [],
        states: [createSemanticState(0, "Init")],
        transformations: [],
        derivedValuesByState: {},
        goalSatisfaction: {
          satisfied: true,
          objective: "Transmit",
          verifiedCriteria: [],
          summary: "OK",
        },
        strategy: "visual",
        confidence: createConfidence(1, "KNOWN", "High"),
        timestamp: Date.now(),
      };

      const evPlan = VisualEvidencePlanner.plan(model);
      const compPlan = VisualCompositionPlanner.plan(model, evPlan);
      const elPlan = VisualElementPlanner.plan(model, evPlan, compPlan);
      const relPlan = RelationshipPlanner.plan(model, elPlan, evPlan);

      // Legitimate relationship gets full connector specification
      const plannedRel = relPlan.relationships.get("flow-1");
      expect(plannedRel).toBeDefined();
      expect(plannedRel?.isConnectorNeeded).toBe(true);
      expect(plannedRel?.source).toBe("sender");
      expect(plannedRel?.target).toBe("receiver");
      expect(plannedRel?.direction).toBe("forward");
      expect(plannedRel?.routing).toBe("elbowed"); // Message transmissions use clean elbowed routing
      expect(plannedRel?.label).toBe("DATA_PKT");

      // Self-loops are rejected from cluttering the canvas
      expect(relPlan.relationships.has("self-loop")).toBe(false);
    });
  });

  // ==========================================================================
  // 5. Spatial Intent Planning & Reading Direction
  // ==========================================================================
  describe("5. Spatial Intent Planning", () => {
    it("formulates natural reading direction and hierarchical ranks", () => {
      const model: AuthoritativeSemanticModel = {
        id: "spatial-model",
        problem: {
          concept: "Pipeline Flow",
          question: "Multi-stage pipeline",
          intent: "EXPLAIN",
          objective: "Pipeline",
        } as any,
        world: {
          entities: [
            { id: "stage-fetch", label: "Fetch", type: "ProcessNode" },
            { id: "stage-decode", label: "Decode", type: "ProcessNode" },
            { id: "stage-execute", label: "Execute", type: "ProcessNode" },
          ],
          relationships: [
            {
              id: "r1",
              source: "stage-fetch",
              target: "stage-decode",
              type: "feeds",
            },
            {
              id: "r2",
              source: "stage-decode",
              target: "stage-execute",
              type: "feeds",
            },
          ],
          states: [],
        } as any,
        rules: [],
        invariants: [],
        states: [createSemanticState(0, "Init")],
        transformations: [],
        derivedValuesByState: {},
        goalSatisfaction: {
          satisfied: true,
          objective: "Pipeline",
          verifiedCriteria: [],
          summary: "OK",
        },
        strategy: "visual",
        confidence: createConfidence(1, "KNOWN", "High"),
        timestamp: Date.now(),
      };

      const evPlan = VisualEvidencePlanner.plan(model);
      const compPlan = VisualCompositionPlanner.plan(model, evPlan);
      const elPlan = VisualElementPlanner.plan(model, evPlan, compPlan);
      const relPlan = RelationshipPlanner.plan(model, elPlan, evPlan);
      const spatialPlan = SpatialIntentPlanner.plan(
        model,
        compPlan,
        elPlan,
        relPlan,
        evPlan,
      );

      expect(spatialPlan.readingDirection).toBe("left_to_right");
      const rFetch = spatialPlan.ranks.find((r) =>
        r.entityIds.includes("stage-fetch"),
      );
      const rDecode = spatialPlan.ranks.find((r) =>
        r.entityIds.includes("stage-decode"),
      );
      const rExecute = spatialPlan.ranks.find((r) =>
        r.entityIds.includes("stage-execute"),
      );
      expect(rFetch?.rankIndex).toBe(0);
      expect(rDecode?.rankIndex).toBe(1);
      expect(rExecute?.rankIndex).toBe(2);
      expect(spatialPlan.minSpacingX).toBeGreaterThanOrEqual(40);
    });
  });

  // ==========================================================================
  // 6. Visual Transformation Planning & Pedagogical Synchronization
  // ==========================================================================
  describe("6. Visual Transformation Planning", () => {
    it("generates structured pedagogical step plans answering the 5 educational questions", () => {
      const model: AuthoritativeSemanticModel = {
        id: "trans-model",
        problem: {
          concept: "State Switch",
          question: "Toggle active state",
          intent: "EXPLAIN",
          objective: "Toggle",
        } as any,
        world: {
          entities: [{ id: "node-1", label: "Node 1", type: "GenericEntity" }],
          relationships: [],
          states: [],
        } as any,
        rules: [],
        invariants: [],
        states: [
          createSemanticState(0, "Initial", {
            entities: new Map([
              [
                "node-1",
                createSemanticEntity("node-1", "GenericEntity", "Node 1", {
                  state: "idle",
                }),
              ],
            ]),
            relationships: new Map(),
          }),
          createSemanticState(1, "Active", {
            entities: new Map([
              [
                "node-1",
                createSemanticEntity("node-1", "GenericEntity", "Node 1", {
                  state: "active",
                }),
              ],
            ]),
            relationships: new Map(),
          }),
        ],
        transformations: [
          {
            id: "t1",
            stepNumber: 1,
            title: "Activate Node",
            explanation: "Node 1 switches state to active",
            whatChanged: "State became active",
            affectedEntities: ["node-1"],
            fromStateIndex: 0,
            toStateIndex: 1,
          } as any,
        ],
        derivedValuesByState: {},
        goalSatisfaction: {
          satisfied: true,
          objective: "Toggle",
          verifiedCriteria: [],
          summary: "OK",
        },
        strategy: "visual",
        confidence: createConfidence(1, "KNOWN", "High"),
        timestamp: Date.now(),
      };

      const evPlan = VisualEvidencePlanner.plan(model);
      const compPlan = VisualCompositionPlanner.plan(model, evPlan);
      const elPlan = VisualElementPlanner.plan(model, evPlan, compPlan);
      const relPlan = RelationshipPlanner.plan(model, elPlan, evPlan);
      const transPlan = VisualTransformationPlanner.plan(
        model,
        elPlan,
        relPlan,
      );

      expect(transPlan.dynamicStepCount).toBe(2);
      const step1 = transPlan.steps[1];
      expect(step1.stepIndex).toBe(1);
      expect(step1.whatChanged).toBeTruthy();
      expect(step1.whyChanged).toBeTruthy();
      expect(step1.learnerObservation).toBeTruthy();
      expect(step1.whatItEnables).toBeTruthy();
      expect(step1.mutatedEntities).toContain("node-1");
    });
  });

  // ==========================================================================
  // 7. Visual Quality Validator & Auto-Repair Engine
  // ==========================================================================
  describe("7. Visual Quality Validator & Auto-Repair", () => {
    it("evaluates visual quality and automatically repairs missing connectors or spacing issues", () => {
      const model: AuthoritativeSemanticModel = {
        id: "repair-test-model",
        problem: {
          concept: "Connected System",
          question: "Connected nodes",
          intent: "EXPLAIN",
          objective: "Connected",
        } as any,
        world: {
          entities: [
            { id: "n1", label: "Node 1", type: "GenericEntity" },
            { id: "n2", label: "Node 2", type: "GenericEntity" },
          ],
          relationships: [
            { id: "r12", source: "n1", target: "n2", type: "connects" },
          ],
          states: [],
        } as any,
        rules: [],
        invariants: [],
        states: [createSemanticState(0, "Init")],
        transformations: [],
        derivedValuesByState: {},
        goalSatisfaction: {
          satisfied: true,
          objective: "Connected",
          verifiedCriteria: [],
          summary: "OK",
        },
        strategy: "visual",
        confidence: createConfidence(1, "KNOWN", "High"),
        timestamp: Date.now(),
      };

      // Run master plan which invokes validator and auto-repair internally
      const plan = VisualReasoningEngine.plan(model);

      expect(plan.qualityReport).toBeDefined();
      expect(plan.qualityReport?.overallScore).toBeGreaterThanOrEqual(80);
      expect(
        plan.qualityReport?.dimensions.semanticCoverage,
      ).toBeGreaterThanOrEqual(70);
      expect(
        plan.qualityReport?.dimensions.relationshipVisibility,
      ).toBeGreaterThanOrEqual(70);
      expect(
        plan.qualityReport?.dimensions.collisionSafety,
      ).toBeGreaterThanOrEqual(70);
    });
  });
});
