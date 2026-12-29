import { describe, it, expect } from "vitest";
import { UniversalConceptIntelligenceEngine } from "../ai/universal-engine";
import {
  evaluateOrdering,
  evaluateRangeValidity,
  evaluateReferenceValidity,
  evaluateMathematicalConstraints,
} from "../ai/rules-invariants";
import { SemanticRepairEngine } from "../ai/correctness-engine";
import { ExplanationEngine } from "../ai/explanation-engine";
import { createSemanticState } from "../ai/semantic-world";

import type { SemanticWorld, Entity, Relationship } from "../ai/semantic-world";

describe("Universal Visual Reasoning and Teaching System", () => {
  describe("3. Executable Semantic Invariants and Correctness", () => {
    it("evaluates ordering invariants correctly", () => {
      const sortedEntities = new Map<string, Entity>([
        [
          "e1",
          {
            id: "e1",
            type: "Cell",
            label: "5",
            value: 5,
            properties: { index: 0 },
            semanticRole: "element",
          },
        ],
        [
          "e2",
          {
            id: "e2",
            type: "Cell",
            label: "10",
            value: 10,
            properties: { index: 1 },
            semanticRole: "element",
          },
        ],
        [
          "e3",
          {
            id: "e3",
            type: "Cell",
            label: "15",
            value: 15,
            properties: { index: 2 },
            semanticRole: "element",
          },
        ],
      ]);
      const sortedState = createSemanticState(0, "s-sorted", {
        entities: sortedEntities,
      });
      expect(evaluateOrdering(sortedState).holds).toBe(true);

      const unsortedEntities = new Map<string, Entity>([
        [
          "e1",
          {
            id: "e1",
            type: "Cell",
            label: "15",
            value: 15,
            properties: { index: 0 },
            semanticRole: "element",
          },
        ],
        [
          "e2",
          {
            id: "e2",
            type: "Cell",
            label: "10",
            value: 10,
            properties: { index: 1 },
            semanticRole: "element",
          },
        ],
      ]);
      const unsortedState = createSemanticState(0, "s-unsorted", {
        entities: unsortedEntities,
      });
      const unsortedRes = evaluateOrdering(unsortedState);
      expect(unsortedRes.holds).toBe(false);
      expect(unsortedRes.details).toContain("Ordering invariant violated");
    });

    it("evaluates reference validity and catches dangling relationships", () => {
      const validEntities = new Map<string, Entity>([
        [
          "n1",
          {
            id: "n1",
            type: "Node",
            label: "Node 1",
            properties: {},
            semanticRole: "node",
          },
        ],
        [
          "n2",
          {
            id: "n2",
            type: "Node",
            label: "Node 2",
            properties: {},
            semanticRole: "node",
          },
        ],
      ]);
      const validRels = new Map<string, Relationship>([
        [
          "r1",
          {
            id: "r1",
            source: "n1",
            target: "n2",
            type: "connects",
            direction: "forward",
          },
        ],
      ]);
      const validState = createSemanticState(0, "s-valid", {
        entities: validEntities,
        relationships: validRels,
      });
      expect(evaluateReferenceValidity(validState).holds).toBe(true);

      const danglingRels = new Map<string, Relationship>([
        [
          "r2",
          {
            id: "r2",
            source: "n1",
            target: "missing-node",
            type: "connects",
            direction: "forward",
          },
        ],
      ]);
      const danglingState = createSemanticState(0, "s-dangling", {
        entities: validEntities,
        relationships: danglingRels,
      });
      const dangRes = evaluateReferenceValidity(danglingState);
      expect(dangRes.holds).toBe(false);
      expect(dangRes.details).toContain("does not exist");
    });

    it("evaluates range validity for pointer indices and bounds", () => {
      const entities = new Map<string, Entity>([
        [
          "arr-0",
          {
            id: "arr-0",
            type: "ArrayCell",
            label: "10",
            value: 10,
            properties: { index: 0 },
            semanticRole: "cell",
          },
        ],
        [
          "arr-1",
          {
            id: "arr-1",
            type: "ArrayCell",
            label: "20",
            value: 20,
            properties: { index: 1 },
            semanticRole: "cell",
          },
        ],
        [
          "ptr",
          {
            id: "ptr",
            type: "Pointer",
            label: "P",
            value: 1,
            properties: { index: 1 },
            semanticRole: "pointer",
          },
        ],
      ]);
      const state = createSemanticState(0, "s-range", { entities });
      expect(evaluateRangeValidity(state).holds).toBe(true);

      // Out of bounds pointer index (index 5 in length 2 array)
      const badEntities = new Map<string, Entity>([
        ...entities,
        [
          "ptr",
          {
            id: "ptr",
            type: "Pointer",
            label: "P",
            value: 5,
            properties: { index: 5 },
            semanticRole: "pointer",
          },
        ],
      ]);
      const badState = createSemanticState(0, "s-bad-range", {
        entities: badEntities,
      });
      const badRes = evaluateRangeValidity(badState);
      expect(badRes.holds).toBe(false);
      expect(badRes.details).toContain("Pointer index out of range");
    });

    it("evaluates mathematical constraints including non-negativity and probability normalization", () => {
      const validProbEntities = new Map<string, Entity>([
        [
          "p1",
          {
            id: "p1",
            type: "Probability",
            label: "P(A)",
            value: 0.4,
            properties: { isProbability: true },
            semanticRole: "metric",
          },
        ],
        [
          "p2",
          {
            id: "p2",
            type: "Probability",
            label: "P(B)",
            value: 0.6,
            properties: { isProbability: true },
            semanticRole: "metric",
          },
        ],
      ]);
      const validProbState = createSemanticState(0, "s-prob", {
        entities: validProbEntities,
      });
      expect(evaluateMathematicalConstraints(validProbState).holds).toBe(true);

      const invalidProbEntities = new Map<string, Entity>([
        [
          "p1",
          {
            id: "p1",
            type: "Probability",
            label: "P(A)",
            value: 0.8,
            properties: { isProbability: true },
            semanticRole: "metric",
          },
        ],
        [
          "p2",
          {
            id: "p2",
            type: "Probability",
            label: "P(B)",
            value: 0.5,
            properties: { isProbability: true },
            semanticRole: "metric",
          },
        ],
      ]);
      const invalidProbState = createSemanticState(0, "s-bad-prob", {
        entities: invalidProbEntities,
      });
      const probRes = evaluateMathematicalConstraints(invalidProbState);
      expect(probRes.holds).toBe(false);
      expect(probRes.details).toContain("Probability constraint violated");
    });

    it("SemanticRepairEngine repairs safe anomalies and eliminates dangling links", () => {
      const world: SemanticWorld = {
        entities: [
          {
            id: "ent-1",
            type: "Node",
            label: "Node 1",
            semanticRole: "component",
            properties: {},
          },
          {
            id: "",
            type: "Node",
            label: "",
            semanticRole: "component",
            properties: {},
          }, // Unnamed entity
        ],
        relationships: [
          {
            id: "rel-1",
            source: "ent-1",
            target: "ghost-entity",
            type: "connects",
            direction: "forward",
          }, // Dangling
        ],
        properties: {},
        states: [],
        rules: [],
        constraints: [],
        goals: [],
        observations: [],
        derivedValues: [],
        dependencies: [],
        transformations: [],
        confidence: {
          value: 1,
          level: "KNOWN",
          reason: "test",
          source: "axiom",
        },
      };

      const { world: repairedWorld, repairedCount } =
        SemanticRepairEngine.repairSemanticWorld(world);
      expect(repairedCount).toBeGreaterThan(0);
      expect(repairedWorld.relationships.length).toBe(0); // Dangling link eliminated
      expect(
        repairedWorld.entities.every(
          (e) => e.id.length > 0 && e.label.length > 0,
        ),
      ).toBe(true);
    });
  });

  describe("4. Zero Metadata Leakage & Human-Facing Explanations", () => {
    it("scrubs internal IDs from whatChanged and connection explanations", () => {
      const s0Entities = new Map<string, Entity>([
        [
          "node-0",
          {
            id: "node-0",
            type: "Host",
            label: "Client Alpha",
            properties: {},
            semanticRole: "node",
          },
        ],
        [
          "node-1",
          {
            id: "node-1",
            type: "Host",
            label: "Server Beta",
            properties: {},
            semanticRole: "node",
          },
        ],
      ]);
      const s1Entities = new Map<string, Entity>([...s0Entities]);
      const s0Rels = new Map<string, Relationship>();
      const s1Rels = new Map<string, Relationship>([
        [
          "rel-node-0-node-1",
          {
            id: "rel-node-0-node-1",
            source: "node-0",
            target: "node-1",
            type: "connects",
            direction: "forward",
          },
        ],
      ]);

      const state0 = createSemanticState(0, "state-0", {
        entities: s0Entities,
        relationships: s0Rels,
      });
      const state1 = createSemanticState(1, "state-1", {
        entities: s1Entities,
        relationships: s1Rels,
      });

      const explanation = ExplanationEngine.deriveExplanation(
        {
          id: "t-1",
          stepNumber: 1,
          title: "Connect Client Alpha to Server Beta",
          action: "Connect endpoints",
          fromStateIndex: 0,
          toStateIndex: 1,
          affectedEntities: ["node-0", "node-1"],
        } as any,
        state0,
        state1,
      );

      // Verify that explanation uses entity labels, not raw IDs
      expect(explanation.whatChanged).toContain("Client Alpha");
      expect(explanation.whatChanged).toContain("Server Beta");
      expect(explanation.whatChanged).not.toContain("node-0");
      expect(explanation.whatChanged).not.toContain("node-1");

      // Verify all 7 pedagogical questions are addressed
      expect(explanation.whatChanged).toBeDefined();
      expect(explanation.whyChanged).toBeDefined();
      expect(explanation.cause).toBeDefined();
      expect(explanation.learnerObservation).toBeDefined();
      expect(explanation.whatMustNowBeTrue).toBeDefined();
      expect(explanation.consequence).toBeDefined();
      expect(explanation.whatHappensNext).toBeDefined();
    });

    it("inspectEntity resolves endpoint labels without leaking raw IDs", () => {
      const prompt = "Explain Network Packet Routing";
      const result = UniversalConceptIntelligenceEngine.processQuestion(
        prompt,
        {
          entities: [
            {
              id: "rt-alpha",
              type: "Router",
              label: "Router Alpha",
              semanticRole: "gateway",
              properties: {},
            },
            {
              id: "rt-beta",
              type: "Router",
              label: "Router Beta",
              semanticRole: "gateway",
              properties: {},
            },
          ],
          relationships: [
            {
              id: "edge-1",
              source: "rt-alpha",
              target: "rt-beta",
              type: "routes_to",
              direction: "forward",
            },
          ],
          steps: [
            {
              title: "Forward Packet from Alpha to Beta",
              explanation: "Forward packet across link.",
              operations: [
                {
                  type: "flow",
                  from: "rt-alpha",
                  to: "rt-beta",
                  packet: "Data Packet #42",
                },
              ],
            },
          ],
        },
      );

      const inspection = UniversalConceptIntelligenceEngine.inspectEntity(
        "rt-alpha",
        result.authoritativeModel,
        1,
      );
      expect(inspection).not.toBeNull();
      expect(inspection?.label).toBe("Router Alpha");

      // Check outgoing connection human label
      expect(inspection?.outgoingConnections.length).toBe(1);
      expect(inspection?.outgoingConnections[0].toLabel).toBe("Router Beta");
      expect(inspection?.causes[0]).toContain("Router Beta");
    });
  });
});
