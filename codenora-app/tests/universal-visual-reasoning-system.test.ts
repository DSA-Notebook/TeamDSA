import { describe, it, expect } from "vitest";
import { UniversalConceptIntelligenceEngine } from "../ai/universal-engine";
import { evaluateBST } from "../ai/rules-invariants";

describe("Universal Visual Reasoning and Teaching System", () => {
  describe("1. Universal Knowledge Representation across Diverse Domains", () => {
    it("teaches DSA: Binary Search Tree insertion with invariant preservation", () => {
      const prompt =
        "Explain Binary Search Tree Insertion of key 25 into [20, 10, 30]";
      const result = UniversalConceptIntelligenceEngine.processQuestion(
        prompt,
        {
          entities: [
            {
              id: "root",
              type: "TreeNode",
              label: "20",
              value: 20,
              semanticRole: "root",
              properties: {},
            },
            {
              id: "left",
              type: "TreeNode",
              label: "10",
              value: 10,
              semanticRole: "tree-node",
              properties: {},
            },
            {
              id: "right",
              type: "TreeNode",
              label: "30",
              value: 30,
              semanticRole: "tree-node",
              properties: {},
            },
          ],
          relationships: [
            {
              id: "rel-root-left",
              source: "root",
              target: "left",
              type: "leftOf",
              direction: "forward",
              label: "L",
            },
            {
              id: "rel-root-right",
              source: "root",
              target: "right",
              type: "rightOf",
              direction: "forward",
              label: "R",
            },
          ],
          steps: [
            {
              title: "Compare 25 with Root (20)",
              explanation: "25 > 20, so branch right into right subtree.",
              operations: [
                {
                  type: "compare",
                  source: "root",
                  target: "node-25",
                  result: "25 > 20 -> Go Right",
                },
                { type: "highlight", target: "root", highlight: "warning" },
              ],
            },
            {
              title: "Compare 25 with Right Child (30)",
              explanation:
                "25 < 30 and left child is empty, so insert 25 as left child of 30.",
              operations: [
                {
                  type: "compare",
                  source: "right",
                  target: "node-25",
                  result: "25 < 30 -> Insert Left",
                },
                { type: "highlight", target: "right", highlight: "warning" },
              ],
            },
            {
              title: "Insert Node 25",
              explanation:
                "Node 25 is attached as left child of 30, maintaining BST order.",
              operations: [
                {
                  type: "create_entity",
                  id: "node-25",
                  label: "25",
                  value: 25,
                  entityType: "TreeNode",
                  role: "tree-node",
                },
                {
                  type: "connect",
                  source: "right",
                  target: "node-25",
                  relationType: "leftOf",
                  label: "L",
                },
                { type: "highlight", target: "node-25", highlight: "success" },
              ],
            },
          ],
        },
      );

      expect(result.authoritativeModel).toBeDefined();
      expect(result.authoritativeModel.states.length).toBe(
        result.authoritativeModel.transformations.length + 1,
      );
      expect(result.authoritativeModel.goalSatisfaction.satisfied).toBe(true);

      const finalState =
        result.authoritativeModel.states[
          result.authoritativeModel.states.length - 1
        ];
      const bstCheck = evaluateBST(finalState);
      expect(bstCheck.holds).toBe(true);
    });

    it("teaches Non-DSA: Computer Networking - TCP 3-Way Handshake", () => {
      const prompt = "Explain TCP 3-Way Handshake Connection Establishment";
      const result = UniversalConceptIntelligenceEngine.processQuestion(
        prompt,
        {
          entities: [
            {
              id: "client",
              type: "Host",
              label: "Client",
              semanticRole: "initiator",
              properties: { status: "CLOSED" },
            },
            {
              id: "server",
              type: "Host",
              label: "Server",
              semanticRole: "listener",
              properties: { status: "LISTEN" },
            },
          ],
          relationships: [
            {
              id: "rel-channel",
              source: "client",
              target: "server",
              type: "channel",
              direction: "none",
              label: "Network",
            },
          ],
          steps: [
            {
              title: "Step 1: SYN Sent",
              explanation:
                "Client sends SYN packet with sequence number J to Server and enters SYN_SENT state.",
              operations: [
                {
                  type: "update",
                  target: "client",
                  state: "SYN_SENT",
                  properties: { seq: 100 },
                },
                {
                  type: "flow",
                  from: "client",
                  to: "server",
                  packet: "SYN (seq=100)",
                },
              ],
            },
            {
              title: "Step 2: SYN-ACK Received",
              explanation:
                "Server receives SYN, replies with SYN-ACK (seq=300, ack=101), enters SYN_RCVD.",
              operations: [
                {
                  type: "update",
                  target: "server",
                  state: "SYN_RCVD",
                  properties: { seq: 300, ack: 101 },
                },
                {
                  type: "flow",
                  from: "server",
                  to: "client",
                  packet: "SYN-ACK (seq=300, ack=101)",
                },
              ],
            },
            {
              title: "Step 3: ACK and Established",
              explanation:
                "Client sends final ACK (ack=301), both endpoints transition to ESTABLISHED.",
              operations: [
                {
                  type: "update",
                  target: "client",
                  state: "ESTABLISHED",
                  properties: { ack: 301 },
                },
                { type: "update", target: "server", state: "ESTABLISHED" },
                {
                  type: "flow",
                  from: "client",
                  to: "server",
                  packet: "ACK (ack=301)",
                },
                {
                  type: "connect",
                  source: "client",
                  target: "server",
                  relationType: "session",
                  label: "TCP Established",
                },
              ],
            },
          ],
        },
      );

      expect(result.authoritativeModel).toBeDefined();
      expect(result.authoritativeModel.states.length).toBe(4);
      const finalState = result.authoritativeModel.states[3];
      expect(finalState.entities.get("client")?.state).toBe("ESTABLISHED");
      expect(finalState.entities.get("server")?.state).toBe("ESTABLISHED");
      expect(result.authoritativeModel.goalSatisfaction.satisfied).toBe(true);
    });

    it("teaches Non-DSA: Database Systems - SQL INNER JOIN", () => {
      const prompt =
        "Explain SQL Inner Join between Customers and Orders on customer_id";
      const result = UniversalConceptIntelligenceEngine.processQuestion(
        prompt,
        {
          entities: [
            {
              id: "cust-1",
              type: "TableRow",
              label: "Alice (ID: 1)",
              value: 1,
              properties: { table: "Customers" },
            },
            {
              id: "cust-2",
              type: "TableRow",
              label: "Bob (ID: 2)",
              value: 2,
              properties: { table: "Customers" },
            },
            {
              id: "ord-101",
              type: "TableRow",
              label: "Order 101 (Cust: 1, $50)",
              value: 1,
              properties: { table: "Orders" },
            },
            {
              id: "ord-102",
              type: "TableRow",
              label: "Order 102 (Cust: 3, $90)",
              value: 3,
              properties: { table: "Orders" },
            },
          ],
          steps: [
            {
              title: "Evaluate Row 1 Condition",
              explanation:
                "Order 101 customer_id (1) matches Alice (1). Rows qualify for join.",
              operations: [
                {
                  type: "compare",
                  entities: ["cust-1", "ord-101"],
                  highlight: "accent",
                  result: "1 == 1 (Match)",
                },
                {
                  type: "connect",
                  source: "cust-1",
                  target: "ord-101",
                  relationType: "matches",
                  label: "cust_id=1",
                },
              ],
            },
            {
              title: "Evaluate Non-Matching Row",
              explanation:
                "Order 102 customer_id (3) has no matching record in Customers table. It is filtered out.",
              operations: [
                {
                  type: "filter",
                  entities: ["ord-102"],
                  predicate: () => false,
                },
                { type: "highlight", target: "ord-102", highlight: "dimmed" },
              ],
            },
            {
              title: "Synthesize Joined Output Relation",
              explanation:
                "The matched customer and order rows are merged into the final result table record.",
              operations: [
                {
                  type: "create_entity",
                  id: "joined-1",
                  label: "Result: Alice - Order 101 ($50)",
                  entityType: "ResultRow",
                  properties: { customer: "Alice", orderId: 101, amount: 50 },
                },
                { type: "highlight", target: "joined-1", highlight: "success" },
              ],
            },
          ],
        },
      );

      expect(result.authoritativeModel).toBeDefined();
      expect(result.authoritativeModel.states.length).toBe(4);
      const finalState = result.authoritativeModel.states[3];
      expect(finalState.entities.has("joined-1")).toBe(true);
      expect(result.authoritativeModel.goalSatisfaction.satisfied).toBe(true);
    });

    it("teaches Non-DSA: Machine Learning - Gradient Descent Step", () => {
      const prompt =
        "Explain Gradient Descent optimization step with learning rate 0.1";
      const result = UniversalConceptIntelligenceEngine.processQuestion(
        prompt,
        {
          entities: [
            {
              id: "w",
              type: "Parameter",
              label: "Weight (w)",
              value: 5.0,
              properties: { learningRate: 0.1 },
            },
            {
              id: "grad",
              type: "Gradient",
              label: "Gradient (dL/dw)",
              value: 4.0,
              properties: {},
            },
            {
              id: "loss",
              type: "Loss",
              label: "Loss (L)",
              value: 16.0,
              properties: { nonNegative: true },
            },
          ],
          steps: [
            {
              title: "Compute Gradient at Current Weight",
              explanation:
                "Gradient dL/dw = 2*(w - 3) = 4.0 indicates loss increases in positive direction.",
              operations: [
                {
                  type: "compare",
                  entities: ["w", "grad"],
                  result: "dL/dw = +4.0",
                },
                { type: "highlight", target: "grad", highlight: "warning" },
              ],
            },
            {
              title: "Apply Gradient Descent Weight Update",
              explanation:
                "Update weight: w_new = w - eta * grad = 5.0 - 0.1 * 4.0 = 4.6. Loss decreases from 16 to 12.96.",
              operations: [
                {
                  type: "apply_equation",
                  target: "w",
                  formula: "w - eta * grad",
                  value: 4.6,
                },
                { type: "update", target: "loss", value: 12.96 },
                { type: "highlight", target: "w", highlight: "success" },
              ],
            },
          ],
        },
      );

      expect(result.authoritativeModel).toBeDefined();
      expect(result.authoritativeModel.states.length).toBe(3);
      const finalState = result.authoritativeModel.states[2];
      expect(finalState.entities.get("w")?.value).toBe(4.6);
      expect(finalState.entities.get("loss")?.value).toBe(12.96);
      expect(result.authoritativeModel.goalSatisfaction.satisfied).toBe(true);
    });
  });

  describe("2. General Transition Model & Semantic Change Operations", () => {
    it("executes swap, move, transform, and group without container branching", () => {
      const prompt = "Demonstrate general state transitions";
      const result = UniversalConceptIntelligenceEngine.processQuestion(
        prompt,
        {
          entities: [
            {
              id: "a",
              type: "Item",
              label: "Item A",
              value: 10,
              properties: { x: 100, y: 100 },
            },
            {
              id: "b",
              type: "Item",
              label: "Item B",
              value: 20,
              properties: { x: 200, y: 100 },
            },
          ],
          steps: [
            {
              title: "Swap values of A and B",
              explanation: "Swap Item A and Item B values.",
              operations: [{ type: "swap", source: "a", target: "b" }],
            },
            {
              title: "Move Item A to new coordinates",
              explanation: "Translate Item A to (150, 250).",
              operations: [
                { type: "move", target: "a", position: { x: 150, y: 250 } },
              ],
            },
            {
              title: "Group Items A and B into a Container",
              explanation: "Group both items into a single container entity.",
              operations: [
                {
                  type: "group",
                  groupId: "grp-1",
                  label: "Item Pair",
                  entities: ["a", "b"],
                },
              ],
            },
            {
              title: "Transform Item A into ProcessedItem",
              explanation: "Transform Item A type and status.",
              operations: [
                {
                  type: "transform",
                  target: "a",
                  toType: "ProcessedItem",
                  state: "completed",
                },
              ],
            },
          ],
        },
      );

      expect(result.authoritativeModel.states.length).toBe(
        result.authoritativeModel.transformations.length + 1,
      );
      expect(result.authoritativeModel.states.length).toBeGreaterThanOrEqual(2);

      const finalState =
        result.authoritativeModel.states[
          result.authoritativeModel.states.length - 1
        ];
      expect(finalState.entities.has("grp-1")).toBe(true);
      expect(finalState.entities.get("a")?.type).toBe("ProcessedItem");
      expect(finalState.entities.get("a")?.state).toBe("completed");
    });
  });
});
