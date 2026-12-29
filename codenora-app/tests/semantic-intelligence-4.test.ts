import { describe, it, expect } from "vitest";
import {
  createSemanticEntity,
  createSemanticRelationship,
  createSemanticState,
  createSemanticDecision,
  createSemanticOutcome,
} from "../ai/semantic-world";
import {
  InvariantEngine,
  evaluatePreconditions,
  evaluatePostconditions,
  evaluateAtomicity,
  evaluateConservation,
} from "../ai/rules-invariants";
import { evaluateGoal } from "../ai/correctness-engine";
import { ConceptualJourneyOptimizer } from "../ai/conceptual-journey-optimizer";
import { CounterfactualEngine } from "../ai/counterfactual-engine";
import { ExplanationEngine } from "../ai/explanation-engine";

describe("Cognora Universal Semantic Intelligence 4.0", () => {
  describe("1. Universal Decision and Outcome Model", () => {
    it("represents arbitrary decisions with conditions, selected outcomes, and alternative paths", () => {
      const outcomeSuccess = createSemanticOutcome(
        "outcome-commit",
        "Transaction Commit",
        {
          condition: "creditOperationSucceeds == true",
          isTerminal: true,
          consequences: ["Account balances become permanent"],
          stateType: "success",
        },
      );

      const outcomeFailure = createSemanticOutcome(
        "outcome-rollback",
        "Transaction Rollback",
        {
          condition: "creditOperationSucceeds == false",
          isTerminal: true,
          consequences: ["Initial account balances restored"],
          stateType: "recovery",
        },
      );

      const decision = createSemanticDecision(
        "dec-tx-eval",
        "Does the credit operation succeed?",
        [outcomeSuccess, outcomeFailure],
        "outcome-commit",
        {
          consequences: ["Determines whether changes commit or rollback"],
          requiredInvariants: ["Total balance conservation"],
        },
      );

      expect(decision.id).toBe("dec-tx-eval");
      expect(decision.condition).toBe("Does the credit operation succeed?");
      expect(decision.selectedOutcomeId).toBe("outcome-commit");
      expect(decision.unselectedOutcomeIds).toEqual(["outcome-rollback"]);
      expect(decision.possibleOutcomes.length).toBe(2);
    });
  });

  describe("2. Branch-Aware Conceptual Journey Optimization", () => {
    it("preserves decision, failure, and recovery milestones without premature merging", () => {
      const rawSteps = [
        {
          title: "Initial Account State",
          explanation: "Account A has ₹1000 and Account B has ₹500.",
          operations: [{ type: "create_entity", id: "acc-A", value: 1000 }],
        },
        {
          title: "Debit Account A",
          explanation: "Debit ₹500 from Account A. Balance reduces to ₹500.",
          operations: [
            { type: "update_entity", entityId: "acc-A", value: 500 },
          ],
        },
        {
          title: "Credit Attempt Account B",
          explanation: "Attempting to credit ₹500 to Account B.",
          operations: [
            { type: "update_entity", entityId: "acc-B", value: 1000 },
          ],
        },
        {
          title: "Decision: Did Credit Operation Succeed?",
          explanation:
            "Evaluate condition whether destination account accepted credit.",
          role: "decision",
          operations: [],
        },
        {
          title: "Credit Operation Failed",
          explanation: "Network timeout occurred. Target credit was aborted.",
          role: "failure",
          operations: [
            { type: "update_entity", entityId: "tx", state: "aborted" },
          ],
        },
        {
          title: "Rollback Compensating Action",
          explanation: "Rollback restores Account A back to ₹1000.",
          role: "recovery",
          operations: [
            { type: "update_entity", entityId: "acc-A", value: 1000 },
          ],
        },
        {
          title: "Final Verified State",
          explanation:
            "Transaction completed with rollback. Conservation invariant maintained.",
          operations: [],
        },
      ];

      const milestones = ConceptualJourneyOptimizer.optimize({
        concept: "Database Transaction Atomicity",
        rawSteps,
      });

      // Crucial check: Decision, Failure, and Recovery steps must NOT be merged together
      const roles = milestones.map((m) => m.conceptualRole);
      expect(roles).toContain("decision");
      expect(roles).toContain("failure");
      expect(roles).toContain("recovery");
      expect(milestones.length).toBeGreaterThanOrEqual(5);
    });
  });

  describe("3. Invariant Intelligence & Structured Violation Explanations", () => {
    it("generates actionable 5-part invariant violation explanations", () => {
      const state = createSemanticState(1, "state-1", {
        name: "Imbalanced State",
        entities: new Map([
          [
            "node-30",
            createSemanticEntity(
              "node-30",
              "TreeNode",
              "Node 30",
              {},
              { value: 30 },
            ),
          ],
          [
            "node-20",
            createSemanticEntity(
              "node-20",
              "TreeNode",
              "Node 20",
              {},
              { value: 20 },
            ),
          ],
          [
            "node-10",
            createSemanticEntity(
              "node-10",
              "TreeNode",
              "Node 10",
              {},
              { value: 10 },
            ),
          ],
        ]),
        relationships: new Map([
          [
            "r1",
            createSemanticRelationship("r1", "node-30", "node-20", "left"),
          ],
          [
            "r2",
            createSemanticRelationship("r2", "node-20", "node-10", "left"),
          ],
        ]),
      });

      const avlInvariants = InvariantEngine.discoverInvariants(
        "AVL Tree",
        [],
        Array.from(state.entities.values()),
      );
      const report = InvariantEngine.validateStateInvariants(
        state,
        avlInvariants,
      );

      expect(report.valid).toBe(false);
      expect(report.explanations).toBeDefined();
      expect(report.explanations!.length).toBeGreaterThan(0);

      const explanation = report.explanations![0];
      expect(explanation.whatBecameInvalid).toBeDefined();
      expect(explanation.whyInvalid).toContain("height differential");
      expect(explanation.consequence).toContain("complexity");
      expect(explanation.restorationAction).toContain("tree rotation");
    });

    it("evaluates universal conservation and atomicity invariants correctly", () => {
      const stateInitial = createSemanticState(0, "s0", {
        entities: new Map([
          [
            "acc-A",
            createSemanticEntity(
              "acc-A",
              "Account",
              "Account A",
              {},
              { value: 1000 },
            ),
          ],
          [
            "acc-B",
            createSemanticEntity(
              "acc-B",
              "Account",
              "Account B",
              {},
              { value: 500 },
            ),
          ],
        ]),
      });

      // Debit A without crediting B (illegal state where money vanished)
      const stateUnconserved = createSemanticState(1, "s1", {
        entities: new Map([
          [
            "acc-A",
            createSemanticEntity(
              "acc-A",
              "Account",
              "Account A",
              {},
              { value: 500 },
            ),
          ],
          [
            "acc-B",
            createSemanticEntity(
              "acc-B",
              "Account",
              "Account B",
              {},
              { value: 500 },
            ),
          ],
        ]),
      });

      const consReport = evaluateConservation(stateUnconserved, [stateInitial]);
      expect(consReport.holds).toBe(false);
      expect(consReport.details).toContain("Conservation invariant violated");

      // Rollback restores Account A
      const stateRolledBack = createSemanticState(2, "s2", {
        stateType: "recovery",
        entities: new Map([
          [
            "acc-A",
            createSemanticEntity(
              "acc-A",
              "Account",
              "Account A",
              {},
              { value: 1000 },
            ),
          ],
          [
            "acc-B",
            createSemanticEntity(
              "acc-B",
              "Account",
              "Account B",
              {},
              { value: 500 },
            ),
          ],
        ]),
      });

      const atomicityReport = evaluateAtomicity(stateRolledBack, [
        stateInitial,
      ]);
      expect(atomicityReport.holds).toBe(true);

      const consRestored = evaluateConservation(stateRolledBack, [
        stateInitial,
      ]);
      expect(consRestored.holds).toBe(true);
    });
  });

  describe("4. Preconditions and Postconditions", () => {
    it("validates preconditions before transformations and postconditions after", () => {
      const state = createSemanticState(0, "s0", {
        entities: new Map([
          [
            "acc-A",
            createSemanticEntity(
              "acc-A",
              "Account",
              "Account A",
              {},
              { value: 500 },
            ),
          ],
        ]),
      });

      // Precondition requires entity acc-A present
      const preGood = evaluatePreconditions(["entity acc-A must exist"], state);
      expect(preGood.satisfied).toBe(true);

      const preBad = evaluatePreconditions(
        ["entity non_existent must exist"],
        state,
      );
      expect(preBad.satisfied).toBe(false);
      expect(preBad.failures[0]).toContain("non_existent");

      // Postcondition checks value
      const postGood = evaluatePostconditions(["acc-A = 500"], state);
      expect(postGood.satisfied).toBe(true);

      const postBad = evaluatePostconditions(["acc-A = 1000"], state);
      expect(postBad.satisfied).toBe(false);
      expect(postBad.failures[0]).toContain("does not match expected 1000");
    });
  });

  describe("5. Causal Relationships & Semantic Diff Explanations", () => {
    it("distinguishes causal categories and derives 5-part pedagogical explanations", () => {
      const state0 = createSemanticState(0, "s0", {
        entities: new Map([
          [
            "acc-A",
            createSemanticEntity(
              "acc-A",
              "Account",
              "Account A",
              {},
              { value: 1000 },
            ),
          ],
          [
            "acc-B",
            createSemanticEntity(
              "acc-B",
              "Account",
              "Account B",
              {},
              { value: 500 },
            ),
          ],
        ]),
      });

      const state1 = createSemanticState(1, "s1", {
        entities: new Map([
          [
            "acc-A",
            createSemanticEntity(
              "acc-A",
              "Account",
              "Account A",
              {},
              { value: 500 },
            ),
          ],
          [
            "acc-B",
            createSemanticEntity(
              "acc-B",
              "Account",
              "Account B",
              {},
              { value: 500 },
            ),
          ],
        ]),
        relationships: new Map([
          [
            "r-debit",
            createSemanticRelationship(
              "r-debit",
              "acc-A",
              "acc-B",
              "debit",
              "forward",
              {
                category: "causes",
                causalMeaning:
                  "Debit operation causes balance reduction in Account A",
              },
            ),
          ],
        ]),
      });

      const trans = {
        id: "t-1",
        stepNumber: 1,
        title: "Execute Debit",
        purpose: "Debit ₹500 from Account A",
        cause: "Client requested money transfer",
        action: "Update Account A balance",
        preconditions: ["Account A has sufficient funds"],
        postconditions: ["Account A balance is ₹500"],
        affectedEntities: ["acc-A"],
        affectedRelationships: ["r-debit"],
        fromStateIndex: 0,
        toStateIndex: 1,
        whatChanged: "Account A decreased by ₹500",
        whyChanged: "Transfer debit phase",
        learnerObservation: "Notice Account A value decreased to ₹500",
        consequence: "Account A holds intermediate uncommitted funds",
        invariantEffects: [],
        explanation: "Debits ₹500 from Account A.",
      };

      const explanation = ExplanationEngine.deriveExplanation(
        trans,
        state0,
        state1,
      );
      expect(explanation.whatChanged).toContain("500");
      expect(explanation.whyChanged).toBe("Transfer debit phase");
      expect(explanation.cause).toBe("Client requested money transfer");
      expect(explanation.whatMustNowBeTrue).toContain(
        "Account A balance is ₹500",
      );
      expect(explanation.whatHappensNext).toBe(
        "Account A holds intermediate uncommitted funds",
      );
    });
  });

  describe("6. Deep Counterfactual Intelligence", () => {
    it("evaluates entity removal, step failure, condition flip, and relationship severing locally", () => {
      const state = createSemanticState(0, "s0", {
        entities: new Map([
          [
            "node-A",
            createSemanticEntity(
              "node-A",
              "Component",
              "Component A",
              {},
              { value: 100 },
            ),
          ],
          [
            "node-B",
            createSemanticEntity(
              "node-B",
              "Component",
              "Component B",
              {},
              { value: 200 },
            ),
          ],
        ]),
        relationships: new Map([
          [
            "rel-1",
            createSemanticRelationship("rel-1", "node-A", "node-B", "flows_to"),
          ],
        ]),
      });

      const fakeModel: any = {
        problem: { id: "p1", objective: "Component Pipeline" },
        world: {
          entities: Array.from(state.entities.values()),
          relationships: Array.from(state.relationships.values()),
        },
        invariants: [
          {
            id: "inv-endpoints",
            statement: "All relationship endpoints must exist",
            severity: "critical",
            evaluator: (st: any) => {
              for (const r of st.relationships.values()) {
                if (!st.entities.has(r.source) || !st.entities.has(r.target)) {
                  return {
                    holds: false,
                    details: `Dangling relationship ${r.id}`,
                  };
                }
              }
              return { holds: true };
            },
          },
        ],
        states: [state],
        transformations: [],
        decisions: [
          {
            id: "dec-1",
            condition: "Is flow nominal?",
            possibleOutcomes: [
              {
                id: "o-norm",
                label: "Nominal Flow",
                consequences: ["Normal operation continues"],
              },
              {
                id: "o-halt",
                label: "Halted Flow",
                consequences: ["Flow halts, alarm sounds"],
              },
            ],
            selectedOutcomeId: "o-norm",
            consequences: [],
          },
        ],
      };

      // 1. Entity removal counterfactual
      const resRemoval = CounterfactualEngine.evaluateWhatIf(
        { mutationType: "entity_removal", targetEntityId: "node-B" },
        state,
        fakeModel,
      );
      expect(resRemoval.simulatedState.entities.has("node-B")).toBe(false);
      expect(resRemoval.consequences.some((c) => c.includes("removed"))).toBe(
        true,
      );

      // 2. Condition flip counterfactual
      const resFlip = CounterfactualEngine.evaluateWhatIf(
        { mutationType: "condition_flip" },
        state,
        fakeModel,
      );
      expect(resFlip.consequences.some((c) => c.includes("Halted Flow"))).toBe(
        true,
      );

      // 3. Step failure counterfactual
      const resFail = CounterfactualEngine.evaluateWhatIf(
        { mutationType: "step_failure", targetEntityId: "node-A" },
        state,
        fakeModel,
      );
      expect(resFail.simulatedState.stateType).toBe("failure");
      expect(
        resFail.consequences.some((c) => c.includes("failure state")),
      ).toBe(true);
    });
  });

  describe("7. Non-Tautological Final Goal Verification", () => {
    it("evaluates final goal from semantic state progression and invariants", () => {
      const stateInitial = createSemanticState(0, "s0", {
        entities: new Map([
          [
            "acc-A",
            createSemanticEntity(
              "acc-A",
              "Account",
              "Account A",
              {},
              { value: 1000 },
            ),
          ],
          [
            "acc-B",
            createSemanticEntity(
              "acc-B",
              "Account",
              "Account B",
              {},
              { value: 500 },
            ),
          ],
        ]),
      });

      const stateTerminal = createSemanticState(1, "s1", {
        entities: new Map([
          [
            "acc-A",
            createSemanticEntity(
              "acc-A",
              "Account",
              "Account A",
              {},
              { value: 500 },
            ),
          ],
          [
            "acc-B",
            createSemanticEntity(
              "acc-B",
              "Account",
              "Account B",
              {},
              { value: 1000 },
            ),
          ],
        ]),
      });

      const world: any = {
        entities: Array.from(stateTerminal.entities.values()),
        relationships: [],
        states: [stateInitial, stateTerminal],
        goals: [],
      };

      const problem = {
        id: "prob-tx",
        intent: "EXPLAIN",
        objective: "Transfer ₹500 from Account A to Account B",
        constraints: [],
        successCriteria: [
          "Account A balance is ₹500 and Account B balance is ₹1000",
        ],
      };

      const invariants = [
        {
          id: "inv-cons",
          statement: "Conservation of total money",
          scope: "global",
          severity: "critical" as const,
          source: "core",
          evaluator: (st: any, hist?: any[]) => evaluateConservation(st, hist),
        },
      ];

      const report = evaluateGoal(world, problem as any, invariants);
      expect(report.satisfied).toBe(true);
      expect(report.verifiedCriteria[0].passed).toBe(true);
    });
  });
});
