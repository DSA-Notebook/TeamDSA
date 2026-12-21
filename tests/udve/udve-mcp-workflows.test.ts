// @vitest-environment node
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import { createStandaloneServer } from "../../server/index";
import { DsaBridgeHub, type ServerToBrowserMessage } from "../../server/mcp/dsaBridgeHub";

function parseJson(res: any): any {
  return JSON.parse(res.content[0].text);
}

function waitForMsg(
  msgs: ServerToBrowserMessage[],
  predicate: (m: ServerToBrowserMessage) => boolean,
  timeoutMs = 5000,
): Promise<ServerToBrowserMessage> {
  const existing = msgs.find(predicate);
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      const hit = msgs.find(predicate);
      if (hit) {
        clearInterval(timer);
        resolve(hit);
        return;
      }
      if (Date.now() - start > timeoutMs) {
        clearInterval(timer);
        reject(new Error(`Timed out waiting for WS message`));
      }
    }, 15);
  });
}

describe("UDVE End-to-End MCP Workflows (A–H) over Streamable HTTP & STDIO", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!().catch(() => {});
    }
  });

  async function startEnv() {
    const hub = new DsaBridgeHub();
    const standalone = createStandaloneServer({
      port: 0,
      dbPath: ":memory:",
      dsaHub: hub,
    });
    const { port, close } = await standalone.listen(0);
    const baseUrl = `http://127.0.0.1:${port}`;
    const messages: ServerToBrowserMessage[] = [];
    const ws = new WebSocket(
      `ws://127.0.0.1:${port}/ws/mcp?sessionId=udve-browser-1&notebookId=nb-e2e&pageId=p1`,
    );
    ws.on("message", (raw) => messages.push(JSON.parse(raw.toString("utf-8"))));
    await waitForMsg(messages, (m) => m.type === "dsa_state_snapshot");

    const client = new Client({ name: "antigravity-e2e", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`));
    await client.connect(transport);

    cleanups.push(async () => {
      await client.close();
      ws.close();
      await close();
    });

    return { client, ws, messages, baseUrl, port };
  }

  it("exposes discovery tools & resources and executes Workflows A–H over real Streamable HTTP MCP", async () => {
    const { client, ws, messages } = await startEnv();

    // 1. Discovery tool & resources
    const catalog = parseJson(
      await client.callTool({ name: "discover_components", arguments: { includeSchemas: false } }),
    );
    expect(catalog.totalComponents).toBeGreaterThanOrEqual(80);
    const resources = await client.listResources();
    const uris = resources.resources.map((r) => r.uri);
    expect(uris).toEqual(
      expect.arrayContaining([
        "dsa://canvas/state",
        "udve://components/catalog",
        "udve://components/schemas",
        "udve://visualization/state",
        "udve://visualization/history",
        "udve://sessions/visualizations",
      ]),
    );

    // Workflow A: Array (backward compatibility)
    await client.callTool({ name: "create_array", arguments: { id: "nums", values: [12, 4, 9] } });
    await client.callTool({ name: "swap_elements", arguments: { arrayId: "nums", indexA: 0, indexB: 1 } });
    await client.callTool({ name: "highlight_elements", arguments: { arrayId: "nums", indices: [0, 1], style: "found" } });
    const arr = parseJson(await client.callTool({ name: "get_array", arguments: { arrayId: "nums" } }));
    expect(arr.array.elements.map((e: any) => e.value)).toEqual([4, 12, 9]);

    // Workflow B: Linked List
    await client.callTool({
      name: "manage_visualization_session",
      arguments: { action: "init", id: "ll-demo", name: "Linked List", domain: "linked_list" },
    });
    await client.callTool({
      name: "create_components",
      arguments: {
        components: [
          { id: "ll1", type: "linked_list_node", properties: { value: 10, badge: "HEAD" } },
          { id: "ll2", type: "linked_list_node", properties: { value: 20 } },
          { id: "ll3", type: "linked_list_node", properties: { value: 30, badge: "TAIL", nextLabel: "null" } },
        ],
        relationships: [
          { id: "r12", kind: "next", sourceId: "ll1", targetId: "ll2" },
          { id: "r23", kind: "next", sourceId: "ll2", targetId: "ll3" },
        ],
        layout: "horizontal",
      },
    });
    const llState = parseJson(await client.callTool({ name: "get_visualization_state", arguments: {} }));
    expect(llState.counts.components).toBe(3);
    expect(llState.counts.relationships).toBe(2);

    // Workflow C: Stack
    await client.callTool({
      name: "execute_visual_batch",
      arguments: {
        operations: [
          { op: "create_component", args: { id: "stk", type: "stack_container", properties: { label: "Stack", items: [10, 20] } } },
          { op: "update_component_properties", args: { id: "stk", properties: { items: [10, 20, 30] }, visualState: "active" } },
        ],
      },
    });
    const stkInfo = parseJson(await client.callTool({ name: "inspect_component", arguments: { id: "stk" } }));
    expect(stkInfo.component.properties.items).toEqual([10, 20, 30]);

    // Workflow D: Binary Tree
    await client.callTool({
      name: "create_components",
      arguments: {
        components: [
          { id: "tr_root", type: "tree_node", properties: { value: 50 } },
          { id: "tr_l", type: "tree_node", properties: { value: 30 } },
          { id: "tr_r", type: "tree_node", properties: { value: 70 } },
        ],
        relationships: [
          { kind: "parent_child", sourceId: "tr_root", targetId: "tr_l" },
          { kind: "parent_child", sourceId: "tr_root", targetId: "tr_r" },
        ],
        layout: "tree",
        rootId: "tr_root",
      },
    });
    await client.callTool({
      name: "apply_visual_state",
      arguments: { componentIds: ["tr_root", "tr_l"], visualState: "visited" },
    });

    // Workflow E: Weighted Graph + Animation
    await client.callTool({
      name: "create_components",
      arguments: {
        components: [
          { id: "ga", type: "graph_node", properties: { label: "A", distance: 0 }, visualState: "source" },
          { id: "gb", type: "graph_node", properties: { label: "B", distance: 4 } },
          { id: "gc", type: "graph_node", properties: { label: "C", distance: 2 } },
        ],
        relationships: [
          { id: "eab", kind: "weighted_edge", sourceId: "ga", targetId: "gb", weight: 4 },
          { id: "eac", kind: "weighted_edge", sourceId: "ga", targetId: "gc", weight: 2 },
        ],
        layout: "graph",
        rootId: "ga",
      },
    });
    await client.callTool({
      name: "animate_step",
      arguments: {
        title: "Shortest path A -> C",
        explanation: "Relax edge A->C with weight 2.",
        operations: [
          { op: "update_relationship", args: { id: "eac", visualState: "shortest_path" } },
        ],
      },
    });

    // Workflow F: Dynamic Programming Table
    await client.callTool({
      name: "create_components",
      arguments: {
        components: [
          { id: "dp0", type: "dp_table", properties: { label: "fib", rows: 1, cols: 5, values: [[0, 1, 1, 2, 3]], baseCaseCells: [[0, 0], [0, 1]], activeCells: [[0, 4]] } },
        ],
      },
    });

    // Workflow G: Recursion
    await client.callTool({
      name: "create_components",
      arguments: {
        components: [
          { id: "cs1", type: "call_stack_frame", properties: { label: "fib(3)", returnValue: 2 } },
          { id: "cs2", type: "recursion_node", properties: { call: "fib(2)", returnValue: 1 } },
        ],
        relationships: [{ kind: "dependency", sourceId: "cs1", targetId: "cs2" }],
      },
    });

    // Workflow H: Human + AI Collaboration (manual move via WS -> read via MCP)
    ws.send(
      JSON.stringify({
        type: "user_canvas_sync",
        payload: {
          udve: {
            movedInstances: [{ id: "ga", x: 777, y: 333 }],
          },
        },
      }),
    );
    await waitForMsg(messages, (m) => m.type === "dsa_state_update" && m.toolName === "user_canvas_sync");

    const afterDrag = parseJson(await client.callTool({ name: "inspect_component", arguments: { id: "ga" } }));
    expect(afterDrag.component.position).toEqual({ x: 777, y: 333 });

    // Animation playback over MCP
    const animReset = parseJson(
      await client.callTool({ name: "control_animation", arguments: { action: "goto", stepIndex: 0 } }),
    );
    expect(animReset.currentStepIndex).toBe(0);
  });

  it("supports UDVE discovery and component creation over real STDIO bridge (dist/mcp-stdio.mjs)", async () => {
    const { baseUrl } = await startEnv();
    const stdioPath = path.resolve(process.cwd(), "dist/mcp-stdio.mjs");
    const stdioTransport = new StdioClientTransport({
      command: process.execPath,
      args: [stdioPath],
      env: { ...process.env, DSA_NOTEBOOK_URL: baseUrl },
    });
    const stdioClient = new Client({ name: "stdio-udve-test", version: "1.0.0" });
    await stdioClient.connect(stdioTransport);
    cleanups.push(async () => {
      await stdioClient.close();
    });

    const disc = parseJson(
      await stdioClient.callTool({ name: "discover_components", arguments: { category: "node" } }),
    );
    expect(disc.components.length).toBeGreaterThanOrEqual(10);

    const created = parseJson(
      await stdioClient.callTool({
        name: "create_components",
        arguments: {
          components: [{ id: "s_node", type: "tree_node", properties: { value: 99 } }],
        },
      }),
    );
    expect(created.components[0].id).toBe("s_node");
  });
});
