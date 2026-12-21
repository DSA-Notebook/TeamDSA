import { describe, expect, it, afterEach } from "vitest";
import type { IncomingMessage } from "node:http";

import {
  VisualComponentRegistry,
  VisualOperationService,
  SlidingWindowRateLimiter,
  createEmptyUdveState,
  isWebSocketOriginAllowed,
  verifyMcpRequestAuth,
} from "../../server/udve";

describe("UDVE Core Engine (Registry, Instances, Relationships, Layout, Animation, Sessions, Security)", () => {
  const originalToken = process.env.UDVE_MCP_TOKEN;

  afterEach(() => {
    if (originalToken === undefined) {
      delete process.env.UDVE_MCP_TOKEN;
    } else {
      process.env.UDVE_MCP_TOKEN = originalToken;
    }
  });

  it("registers all 6 component categories, validates properties, and rejects unknown types", () => {
    const registry = new VisualComponentRegistry(true);
    const categories = registry.listCategories();
    expect(categories).toEqual(
      expect.arrayContaining([
        "primitive",
        "data",
        "node",
        "connection",
        "container",
        "indicator",
      ]),
    );

    const catalog = registry.getCatalogSummary();
    expect(catalog.totalComponents).toBeGreaterThanOrEqual(80);
    expect(catalog.capabilities.layoutStrategies).toContain("dp_table");
    expect(catalog.capabilities.relationshipKinds).toContain("weighted_edge");

    const invalid = registry.validateProperties("tree_node", { height: "not-a-number" });
    expect(invalid.valid).toBe(false);
    expect(invalid.errors.length).toBeGreaterThan(0);

    const valid = registry.validateProperties("tree_node", { value: 42, balanceFactor: 0 });
    expect(valid.valid).toBe(true);

    expect(() => registry.get("nonexistent_widget")).toThrow();
  });

  it("supports instance CRUD, optimistic version checks, duplication, groups, and safe cascade deletion", () => {
    const ops = new VisualOperationService();
    const state = createEmptyUdveState();

    const a = ops.instances.create(state, { id: "a", type: "graph_node", properties: { label: "A", value: 0 }, position: { x: 100, y: 100 } });
    const b = ops.instances.create(state, { id: "b", type: "graph_node", properties: { label: "B", value: 5 }, position: { x: 300, y: 100 } });
    expect(a.version).toBe(1);

    const updatedA = ops.instances.update(state, "a", { properties: { value: 1 }, expectedVersion: 1 });
    expect(updatedA.version).toBe(2);
    expect(() => ops.instances.update(state, "a", { properties: { value: 9 }, expectedVersion: 1 })).toThrow(/version conflict/i);

    const copyB = ops.instances.duplicate(state, "b", { newId: "b_copy" });
    expect(copyB.position.x).toBe(336);

    const rel = ops.relationships.create(state, { id: "e_ab", kind: "weighted_edge", sourceId: "a", targetId: "b", weight: 4 });
    expect(rel.anchors?.source.x).toBeGreaterThan(a.position.x);
    expect(rel.anchors?.target.x).toBeLessThan(b.position.x + b.dimensions.width);

    // Invalid endpoint must fail
    expect(() => ops.relationships.create(state, { sourceId: "a", targetId: "missing" })).toThrow();

    // Moving node re-anchors relationship
    ops.executeOperation(state, { op: "move_component", args: { id: "b", x: 500, y: 100 } });
    expect(state.relationships.e_ab.anchors!.target.x).toBeGreaterThan(480);

    // Groups
    const grp = ops.instances.createGroup(state, { id: "g1", label: "Frontier", memberIds: ["a", "b"] });
    expect(grp.memberIds).toEqual(["a", "b"]);

    // Deleting node cascades dependent relationship and cleans group membership
    const del = ops.executeOperation(state, { op: "delete_component", args: { id: "a" } });
    expect((del.removedRelationships as any[]).map((r) => r.id)).toContain("e_ab");
    expect(state.relationships.e_ab).toBeUndefined();
    expect(state.groups.g1.memberIds).toEqual(["b"]);
  });

  it("rolls back atomic batches on failure and executes valid batches with animation step recording", () => {
    const ops = new VisualOperationService();
    const state = createEmptyUdveState();

    expect(() =>
      ops.executeBatch(
        state,
        [
          { op: "create_component", args: { id: "n1", type: "basic_node", properties: { value: 1 } } },
          { op: "create_relationship", args: { sourceId: "n1", targetId: "does_not_exist" } },
        ],
        { atomic: true },
      ),
    ).toThrow();

    // Rolled back cleanly
    expect(Object.keys(state.instances)).toHaveLength(0);
    expect(Object.keys(state.relationships)).toHaveLength(0);

    const res = ops.executeBatch(
      state,
      [
        { op: "create_component", args: { id: "n1", type: "tree_node", properties: { value: 10 } } },
        { op: "create_component", args: { id: "n2", type: "tree_node", properties: { value: 20 } } },
        { op: "create_relationship", args: { id: "e1", kind: "parent_child", sourceId: "n1", targetId: "n2" } },
      ],
      {
        atomic: true,
        recordAnimationStep: {
          title: "Build tree",
          explanation: "Created root 10 and right child 20.",
        },
      },
    );

    expect(res.count).toBe(3);
    expect(state.animation.steps).toHaveLength(1);
    expect(state.animation.steps[0].diff.addedComponentIds).toEqual(expect.arrayContaining(["n1", "n2"]));
  });

  it("computes deterministic layouts (horizontal, tree, graph, dp_table, circular, force_directed, align, distribute, fitToView)", () => {
    const ops = new VisualOperationService();
    const state = createEmptyUdveState();

    ops.instances.create(state, { id: "root", type: "tree_node", properties: { value: 10 } });
    ops.instances.create(state, { id: "left", type: "tree_node", properties: { value: 5 } });
    ops.instances.create(state, { id: "right", type: "tree_node", properties: { value: 15 } });
    ops.relationships.create(state, { kind: "parent_child", sourceId: "root", targetId: "left" });
    ops.relationships.create(state, { kind: "parent_child", sourceId: "root", targetId: "right" });

    ops.layout.arrange(state, { strategy: "tree", rootId: "root", origin: { x: 200, y: 100 } });
    expect(state.instances.left.position.y).toBeGreaterThan(state.instances.root.position.y);
    expect(state.instances.left.position.x).toBeLessThan(state.instances.right.position.x);

    ops.layout.arrange(state, { strategy: "circular", origin: { x: 100, y: 100 }, radius: 120 });
    ops.layout.arrange(state, { strategy: "force_directed", origin: { x: 100, y: 100 }, iterations: 30 });
    const fit = ops.layout.fitToView(state);
    expect(fit.bounds.width).toBeGreaterThan(0);
    expect(fit.recommendedZoom).toBeGreaterThan(0);

    ops.layout.align(state, ["root", "left", "right"], "top");
    expect(state.instances.root.position.y).toBe(state.instances.left.position.y);

    ops.layout.distribute(state, ["root", "left", "right"], "horizontal");
    expect(state.layout.lastStrategy).toBe("force_directed");

    // DP grid honoring explicit row/col
    const dpState = createEmptyUdveState();
    ops.instances.create(dpState, { id: "c00", type: "matrix_cell", properties: { row: 0, col: 0, value: 0 } });
    ops.instances.create(dpState, { id: "c12", type: "matrix_cell", properties: { row: 1, col: 2, value: 5 } });
    ops.layout.arrange(dpState, { strategy: "dp_table", origin: { x: 50, y: 50 } });
    expect(dpState.instances.c12.position.x).toBeGreaterThan(dpState.instances.c00.position.x);
    expect(dpState.instances.c12.position.y).toBeGreaterThan(dpState.instances.c00.position.y);
  });

  it("controls animation playback and manages visualization sessions", () => {
    const ops = new VisualOperationService();
    const state = createEmptyUdveState();

    ops.instances.create(state, { id: "x", type: "basic_node", properties: { value: 1 } });
    ops.animation.recordStep(state, { explanation: "Step 1: x = 1" });

    ops.instances.update(state, "x", { properties: { value: 2 }, visualState: "active" });
    ops.animation.recordStep(state, { explanation: "Step 2: x = 2" });

    const prev = ops.animation.control(state, "previous");
    expect(prev.currentStepIndex).toBe(0);
    expect(state.instances.x.properties.value).toBe(1);

    const next = ops.animation.control(state, "next");
    expect(next.currentStepIndex).toBe(1);
    expect(state.instances.x.properties.value).toBe(2);

    const speed = ops.animation.control(state, "set_speed", { speed: 2 });
    expect(speed.speed).toBe(2);

    ops.manageSession(state, "create", { id: "s1", name: "Graph Demo", notebookId: "nb1", pageId: "p1" });
    ops.manageSession(state, "save", { id: "s1", notebookId: "nb1", pageId: "p1" });
    ops.manageSession(state, "reset", { id: "s1", notebookId: "nb1", pageId: "p1" });
    expect(Object.keys(state.instances)).toHaveLength(0);

    ops.manageSession(state, "restore", { id: "s1", notebookId: "nb1", pageId: "p1" });
    expect(state.instances.x.properties.value).toBe(2);
  });

  it("enforces optional token auth, origin allowlist, and rate limits", () => {
    process.env.UDVE_MCP_TOKEN = "secret-udve-token";
    const badReq = { headers: {} } as IncomingMessage;
    const goodReq = { headers: { authorization: "Bearer secret-udve-token" } } as IncomingMessage;
    expect(verifyMcpRequestAuth(badReq).authorized).toBe(false);
    expect(verifyMcpRequestAuth(goodReq).authorized).toBe(true);

    expect(isWebSocketOriginAllowed({ headers: { origin: "http://localhost:3001" } } as IncomingMessage)).toBe(true);
    expect(isWebSocketOriginAllowed({ headers: { origin: "https://evil.example.com" } } as IncomingMessage)).toBe(false);

    const limiter = new SlidingWindowRateLimiter(10_000, 2);
    expect(limiter.check("client").allowed).toBe(true);
    expect(limiter.check("client").allowed).toBe(true);
    expect(limiter.check("client").allowed).toBe(false);
  });
});
