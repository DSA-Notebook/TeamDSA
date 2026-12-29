import { describe, it, expect } from "vitest";
import { inferEntityHierarchy, hasHigherPriority } from "../ai/visual-reasoning/visual-hierarchy";
import { sanitizeVisualText, compressSemanticPayload } from "../ai/visual-reasoning/text-sanitizer";
import { VisualInformationSelector } from "../ai/visual-reasoning/visual-information-selector";
import { computeOptimalRoute, polylineIntersectsBox } from "../ai/visual-reasoning/connector-router";
import { planRelationshipLabel } from "../ai/visual-reasoning/relationship-label-planner";
import { computeOptimalCalloutPosition } from "../ai/visual-reasoning/callout-planner";
import { doBoxesOverlap } from "./universal-composition-5.test-helpers";

import type { BoundingBox } from "../ai/connector-renderer";

describe("Cognora Universal Visual Rendering Intelligence 5.0", () => {
  // ==========================================================================
  // 1. Universal Visual Hierarchy
  // ==========================================================================
  describe("1. Universal Visual Hierarchy", () => {
    it("correctly infers PRIMARY hierarchy for structural and focal primitives", () => {
      expect(inferEntityHierarchy({ primitiveType: "Table" })).toBe("PRIMARY");
      expect(inferEntityHierarchy({ primitiveType: "ClientEndpoint" })).toBe(
        "PRIMARY",
      );
      expect(inferEntityHierarchy({ primitiveType: "ServerEndpoint" })).toBe(
        "PRIMARY",
      );
      expect(inferEntityHierarchy({ primitiveType: "TreeNode" })).toBe(
        "PRIMARY",
      );
      expect(inferEntityHierarchy({ primitiveType: "ArrayCell" })).toBe(
        "PRIMARY",
      );
      expect(inferEntityHierarchy({ semanticRole: "focal" })).toBe("PRIMARY");
    });

    it("correctly infers SECONDARY hierarchy for payload and transition primitives", () => {
      expect(inferEntityHierarchy({ primitiveType: "MessagePacket" })).toBe(
        "SECONDARY",
      );
      expect(inferEntityHierarchy({ primitiveType: "TrajectoryRay" })).toBe(
        "SECONDARY",
      );
      expect(inferEntityHierarchy({ primitiveType: "EquationBlock" })).toBe(
        "SECONDARY",
      );
      expect(inferEntityHierarchy({ semanticRole: "message" })).toBe(
        "SECONDARY",
      );
    });

    it("correctly infers EXPLANATORY hierarchy for annotations and callouts", () => {
      expect(inferEntityHierarchy({ primitiveType: "Annotation" })).toBe(
        "EXPLANATORY",
      );
      expect(inferEntityHierarchy({ primitiveType: "Callout" })).toBe(
        "EXPLANATORY",
      );
      expect(inferEntityHierarchy({ semanticRole: "callout" })).toBe(
        "EXPLANATORY",
      );
    });

    it("enforces strict priority ordering: PRIMARY > SECONDARY > TERTIARY", () => {
      expect(hasHigherPriority("PRIMARY", "SECONDARY")).toBe(true);
      expect(hasHigherPriority("SECONDARY", "TERTIARY")).toBe(true);
      expect(hasHigherPriority("TERTIARY", "PRIMARY")).toBe(false);
    });
  });

  // ==========================================================================
  // 2. Text Sanitization & Semantic Payload Compression
  // ==========================================================================
  describe("2. Text Sanitization & Semantic Compression", () => {
    it("sanitizes escaped HTML, control characters, and internal IDs", () => {
      const dirty =
        "&lt;div class=&quot;header&quot;&gt;Hello &amp; Welcome&lt;/div&gt;";
      const clean = sanitizeVisualText(dirty);
      expect(clean).toBe('<div class="header">Hello & Welcome</div>');

      const uuidPrefix = "entity_1928471209384: Database Row 42";
      expect(sanitizeVisualText(uuidPrefix)).toBe("Database Row 42");

      const objArtifact = "[object Object] Memory Location 0x7FFF";
      expect(sanitizeVisualText(objArtifact)).toBe("Memory Location 0x7FFF");
    });

    it("preserves legitimate mathematical notation, code, and SQL", () => {
      const math = "\\sum_{i=1}^n x_i = O(n \\log n)";
      expect(sanitizeVisualText(math)).toBe(math);

      const sql = "SELECT id, balance FROM accounts WHERE user_id = 42";
      expect(sanitizeVisualText(sql)).toBe(sql);

      const protocol = "SYN-ACK seq=300 ack=101";
      expect(sanitizeVisualText(protocol)).toBe(protocol);
    });

    it("compresses HTTP protocol response into clean title and subtitle", () => {
      const rawHttp =
        "HTTP/1.1 200 OK\nContent-Type: text/html\n<html><body>Content</body></html>";
      const compressed = compressSemanticPayload(rawHttp, 24);
      expect(compressed.title).toBe("HTTP 200 OK");
      expect(compressed.subtitle).toBe("HTML document");
      expect(compressed.fullDetail).toContain("Content-Type: text/html");
    });

    it("compresses TCP control frames into readable title", () => {
      const rawTcp = "SYN, seq=100, ack=0, win=65535";
      const compressed = compressSemanticPayload(rawTcp, 20);
      expect(compressed.title).toBe("SYN seq=100");
    });

    it("intelligently truncates long general text with ellipsis", () => {
      const longText =
        "This is an extremely long relationship description that should never stretch across canvas";
      const compressed = compressSemanticPayload(longText, 25);
      expect(compressed.title.length).toBeLessThanOrEqual(25);
      expect(compressed.title.endsWith("...")).toBe(true);
    });
  });

  // ==========================================================================
  // 3. Visual Information Selector
  // ==========================================================================
  describe("3. Visual Information Selector", () => {
    it("selects primary entities for canvas and suppresses transient operations", () => {
      const plan = VisualInformationSelector.select({
        entities: [
          {
            id: "acc-a",
            label: "Account A ($500)",
            primitiveType: "TableRecord",
            semanticRole: "source_account",
          },
          {
            id: "acc-b",
            label: "Account B ($200)",
            primitiveType: "TableRecord",
            semanticRole: "dest_account",
          },
          {
            id: "op-debit",
            label: "Debit $100",
            semanticRole: "transient_action",
            properties: { isOperation: true },
          },
        ],
        relationships: [
          {
            id: "rel-transfer",
            source: "acc-a",
            target: "acc-b",
            label: "Transfer $100",
          },
        ],
      });

      expect(plan.entities.get("acc-a")?.shouldRenderOnCanvas).toBe(true);
      expect(plan.entities.get("acc-b")?.shouldRenderOnCanvas).toBe(true);
      expect(plan.entities.get("op-debit")?.shouldRenderOnCanvas).toBe(false);
      expect(plan.entities.get("op-debit")?.destination).toBe("suppressed");
      expect(plan.relationships.get("rel-transfer")?.shouldRenderOnCanvas).toBe(
        true,
      );
    });

    it("compresses tertiary labels when scene density is high", () => {
      const plan = VisualInformationSelector.select({
        entities: [
          { id: "n1", label: "Node 1", primitiveType: "GraphNode" },
          { id: "n2", label: "Node 2", primitiveType: "GraphNode" },
        ],
        relationships: [
          {
            id: "r1",
            source: "n1",
            target: "n2",
            label:
              "Extremely verbose relationship information that should compress",
          },
        ],
        sceneDensity: 0.8,
      });

      const relPlan = plan.relationships.get("r1");
      expect(relPlan?.renderedLabel).toBeDefined();
      expect(relPlan!.renderedLabel!.length).toBeLessThanOrEqual(24);
    });
  });

  // ==========================================================================
  // 4. Obstacle-Aware Connector Router
  // ==========================================================================
  describe("4. Obstacle-Aware Connector Router", () => {
    it("chooses direct route when no obstacles lie in between", () => {
      const src: BoundingBox = { x: 100, y: 100, width: 100, height: 60 };
      const tgt: BoundingBox = { x: 400, y: 100, width: 100, height: 60 };
      const obstacles: BoundingBox[] = [];

      const route = computeOptimalRoute(src, tgt, obstacles);
      expect(route.name).toBe("direct");
      expect(route.isElbowed).toBe(false);
      expect(route.points.length).toBe(2);
    });

    it("routes around intermediate obstacle box via flank path", () => {
      const src: BoundingBox = { x: 100, y: 100, width: 100, height: 60 };
      const tgt: BoundingBox = { x: 500, y: 100, width: 100, height: 60 };
      // Intermediate blocking obstacle
      const obstacle: BoundingBox = { x: 280, y: 80, width: 100, height: 100 };

      const route = computeOptimalRoute(src, tgt, [obstacle]);
      expect(route.name).not.toBe("direct");
      expect(route.isElbowed).toBe(true);
      expect(route.points.length).toBeGreaterThan(2);

      // Verify that polyline does not intersect the obstacle
      const worldPoints = route.points.map((p) => ({
        x: route.startX + p[0],
        y: route.startY + p[1],
      }));
      const intersects = polylineIntersectsBox(worldPoints, obstacle, 8);
      expect(intersects).toBe(false);
    });

    it("assigns distinct parallel track lanes when multiple connectors share endpoints", () => {
      const src: BoundingBox = { x: 100, y: 100, width: 120, height: 60 };
      const tgt: BoundingBox = { x: 400, y: 100, width: 120, height: 60 };

      const routeLane0 = computeOptimalRoute(src, tgt, [], {
        laneIndex: 0,
        totalLanes: 2,
      });
      const routeLane1 = computeOptimalRoute(src, tgt, [], {
        laneIndex: 1,
        totalLanes: 2,
      });

      // Start Y positions should be separated by at least 20px
      expect(
        Math.abs(routeLane0.startY - routeLane1.startY),
      ).toBeGreaterThanOrEqual(20);
    });
  });

  // ==========================================================================
  // 5. Relationship Label Planner
  // ==========================================================================
  describe("5. Relationship Label Planner", () => {
    it("places label strictly outside source and target node bounding boxes", () => {
      const src: BoundingBox = { x: 100, y: 100, width: 120, height: 60 };
      const tgt: BoundingBox = { x: 400, y: 100, width: 120, height: 60 };
      const route = computeOptimalRoute(src, tgt, []);

      const labelResult = planRelationshipLabel({
        id: "rel-1",
        rawLabel: "SYN (seq=100)",
        route,
        sourceBounds: src,
        targetBounds: tgt,
        obstacles: [],
      });

      expect(labelResult).not.toBeNull();
      const labelBox: BoundingBox = {
        x: labelResult!.x,
        y: labelResult!.y,
        width: labelResult!.width,
        height: labelResult!.height,
      };

      // Must not overlap source or target
      expect(doBoxesOverlap(labelBox, src, 4)).toBe(false);
      expect(doBoxesOverlap(labelBox, tgt, 4)).toBe(false);

      // Must produce pill backdrop and text elements
      expect(labelResult!.elements.length).toBe(2);
      expect(labelResult!.elements[0].type).toBe("rectangle"); // backdrop
      expect(labelResult!.elements[1].type).toBe("text"); // text
    });
  });

  // ==========================================================================
  // 6. Adaptive Callout Placement
  // ==========================================================================
  describe("6. Adaptive Callout Placement", () => {
    it("positions annotation around anchor without occluding anchor or obstacles", () => {
      const anchor: BoundingBox = { x: 200, y: 200, width: 120, height: 60 };
      const obstacles: BoundingBox[] = [
        { x: 200, y: 140, width: 120, height: 50 }, // obstacle directly above anchor
      ];

      const pos = computeOptimalCalloutPosition({
        anchorBounds: anchor,
        calloutWidth: 140,
        calloutHeight: 36,
        obstacles,
        preferredPlacement: "above",
      });

      const calloutBox: BoundingBox = {
        x: pos.x,
        y: pos.y,
        width: 140,
        height: 36,
      };

      // Since obstacle is above, it should adaptively pick another slot (e.g. right or below)
      expect(doBoxesOverlap(calloutBox, anchor, 4)).toBe(false);
      expect(doBoxesOverlap(calloutBox, obstacles[0], 4)).toBe(false);
    });
  });
});
