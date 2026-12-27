import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import { createStandaloneServer } from "../../server/index";
import { DsaBridgeHub, type ServerToBrowserMessage } from "../../server/mcp/dsaBridgeHub";

function waitForWsMessage(
  messages: ServerToBrowserMessage[],
  predicate: (msg: ServerToBrowserMessage) => boolean,
  timeoutMs = 5000,
): Promise<ServerToBrowserMessage> {
  const existing = messages.find(predicate);
  if (existing) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      const hit = messages.find(predicate);
      if (hit) {
        clearInterval(timer);
        resolve(hit);
        return;
      }
      if (Date.now() - start > timeoutMs) {
        clearInterval(timer);
        reject(new Error(`Timed out after ${timeoutMs}ms waiting for WebSocket message`));
      }
    }, 20);
  });
}

function parseToolJson(res: any): any {
  const text = res?.content?.[0]?.text;
  if (!text) {
    throw new Error(`Expected text tool response, got: ${JSON.stringify(res)}`);
  }
  return JSON.parse(text);
}

describe("DSA Notebook MCP End-to-End (Streamable HTTP + STDIO + Live Browser WS)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn().catch(() => {});
    }
  });

  async function bootServerAndBrowser() {
    const hub = new DsaBridgeHub();
    const standalone = createStandaloneServer({
      port: 0,
      dbPath: ":memory:",
      dsaHub: hub,
    });
    const { port, close } = await standalone.listen(0);
    cleanups.push(close);

    const received: ServerToBrowserMessage[] = [];
    const ws = new WebSocket(
      `ws://127.0.0.1:${port}/ws/mcp?sessionId=browser-e2e&notebookId=nb-e2e&notebookTitle=Algorithms&pageId=page-1`,
    );
    ws.on("message", (raw) => {
      received.push(JSON.parse(raw.toString("utf-8")) as ServerToBrowserMessage);
    });

    await new Promise<void>((resolve, reject) => {
      ws.on("open", () => resolve());
      ws.on("error", reject);
    });
    cleanups.push(async () => {
      ws.close();
    });

    await waitForWsMessage(received, (m) => m.type === "dsa_state_snapshot");
    return { port, ws, received };
  }

  it("publishes one validated lesson, retries safely and undoes the whole batch", async () => {
    const { port, ws, received } = await bootServerAndBrowser();
    const client = new Client({ name: "lesson-test", version: "1" });
    await client.connect(
      new StreamableHTTPClientTransport(
        new URL(`http://127.0.0.1:${port}/mcp?profile=core`),
      ),
    );
    cleanups.push(() => client.close());
    const call = (name: string, args = {}) =>
      client.callTool({ name, arguments: args });
    const plan = {
      batchId: "walk",
      title: "Maximum",
      statement: "Find the largest value.",
      initialStructures: [
        { tool: "create_array", args: { id: "a", values: [2, 5] } },
      ],
      approaches: [
        { title: "Scan", code: "best = nums[0]\nbest = max(best, nums[1])" },
      ],
      checkpoints: [
        { title: "Start", explanation: "Start at two.", codeLine: 1 },
        {
          title: "Update",
          explanation: "Five is larger.",
          codeLine: 2,
          operations: [
            { tool: "create_variable", args: { name: "best", value: 5 } },
          ],
        },
      ],
      insights: ["Check every element once."],
      mistakes: ["Do not assume positive values."],
    };
    expect(
      (
        await call("create_problem_lesson", {
          ...plan,
          checkpoints: [{ ...plan.checkpoints[1], codeLine: 99 }],
        })
      ).isError,
    ).toBe(true);
    expect(parseToolJson(await call("get_notebook_content")).blocks).toEqual(
      [],
    );
    expect(
      parseToolJson(await call("get_canvas_state")).state.structures,
    ).toEqual({});
    expect(
      parseToolJson(await call("create_problem_lesson", plan)),
    ).toMatchObject({
      batchId: "walk",
      steps: 2,
      validation: { ok: true, warnings: [] },
    });
    expect(
      parseToolJson(await call("create_problem_lesson", plan)).replayed,
    ).toBe(true);
    await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.batch?.id === "walk",
    );
    expect(
      received.filter(
        (m) =>
          m.type === "dsa_state_update" || m.type === "notebook_blocks_update",
      ),
    ).toHaveLength(1);
    const content = parseToolJson(await call("get_notebook_content"));
    expect(content.summary).toMatchObject({
      sections: 1,
      headings: 1,
      problems: 1,
      codeBlocks: 1,
      checkpoints: 1,
    });
    expect(content.learningSession.currentStepIndex).toBe(0);
    expect(
      content.learningSession.steps[1].currentSnapshot.variables.best.value,
    ).toBe(5);
    expect(parseToolJson(await call("validate_lesson"))).toMatchObject({
      ok: true,
      errors: [],
      warnings: [],
    });
    ws.send(JSON.stringify({ type: "undo_ai_batch", id: "walk" }));
    await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "undo_ai_batch",
    );
    expect(parseToolJson(await call("get_notebook_content"))).toMatchObject({
      blocks: [],
      learningSession: null,
    });
    expect(
      parseToolJson(await call("get_canvas_state")).state.structures,
    ).toEqual({});
    expect(
      parseToolJson(
        await call("run_operation", {
          operation: "organize_workspace",
          args: { preset: "teaching" },
        }),
      ).batchId,
    ).toBeTruthy();
  });

  it("keeps the last valid DP guide when a core MCP operation is rejected", async () => {
    const { port } = await bootServerAndBrowser();
    const client = new Client({ name: "guide-test", version: "1" });
    await client.connect(
      new StreamableHTTPClientTransport(
        new URL(`http://127.0.0.1:${port}/mcp?profile=core`),
      ),
    );
    cleanups.push(() => client.close());
    const run = (operation: string, args: Record<string, unknown>) =>
      client.callTool({ name: "run_operation", arguments: { operation, args } });
    const state = async () =>
      parseToolJson(await client.callTool({ name: "get_canvas_state", arguments: {} })).state;
    expect(
      (await client.callTool({
        name: "create_dp_table",
        arguments: { id: "paths", rows: 2, cols: 2 },
      })).isError,
    ).toBeFalsy();
    const guide = {
      active: { row: 1, col: 1 },
      dependencies: [{ row: 0, col: 1 }, { row: 1, col: 0 }],
    };
    expect(
      (await run("dp_explain", { structureId: "paths", ...guide })).isError,
    ).toBeFalsy();
    const before = await state();
    expect(before.structures.paths.guide).toMatchObject(guide);
    const invalid = await run("dp_explain", {
      structureId: "paths",
      active: { row: 2, col: 1 },
    });
    expect(invalid.isError).toBe(true);
    expect(await state()).toEqual(before);
  });

  it("shares notebook preferences through core reads and defaults new code to the chosen language",async()=>{
    const { port, ws,received } = await bootServerAndBrowser();
    const client = new Client({ name: "preference-test", version: "1" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp?profile=core`)));
    cleanups.push(() => client.close());
    const preferences={preferredLanguage:"java",explanationDepth:"concise",hideSolutionsOnRevisit:true,reducedMotion:true};
    ws.send(JSON.stringify({type:"student_preferences",notebookId:"nb-e2e",preferences}));
    const call = (name: string, args = {}) => client.callTool({ name, arguments: args });
    const result=await call("run_operation",{operation:"get_student_preferences",args:{}});
    expect(parseToolJson(result).preferences).toEqual(preferences);
    await call("create_notebook_block",{kind:"code",code:"return 4;"});
    await waitForWsMessage(received,m=>m.type==="notebook_blocks_update");
    expect(parseToolJson(await call("get_notebook_content"))).toMatchObject({
      preferences,blocks:[{language:"java",title:"Solution.java"}],
    });
  });

  it("guards paused pages across external calls but keeps local edits and reads live", async () => {
    const { port, ws, received } = await bootServerAndBrowser();
    const client = new Client({ name: "core-test", version: "1" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp?profile=core`)));
    cleanups.push(() => client.close());
    const { tools } = await client.listTools();
    expect(tools.length).toBeLessThanOrEqual(35);
    const call = (name: string, args = {}) => client.callTool({ name, arguments: args });
    ws.send(JSON.stringify({ type: "set_ai_pause", paused: true }));
    await waitForWsMessage(received, m => m.type === "dsa_state_update" && m.aiWritesPaused);
    expect(await call("create_array", { values: [1] })).toMatchObject({ isError: true });
    expect(await call("create_problem_note", { title: "Test", statement: "Test" })).toMatchObject({ isError: true });
    const args = { stackId: "calls", fnName: "visit" };
    expect(await call("run_operation", { operation: "call_stack_push", args })).toMatchObject({ isError: true });
    ws.send(JSON.stringify({ type: "dsa_user_action", toolName: "create_call_stack", args: { id: "calls", frames: [] } }));
    await waitForWsMessage(received, m => m.type === "dsa_state_update" && m.toolName === "create_call_stack");
    expect(JSON.stringify(await call("get_canvas_state"))).toContain("calls");
    ws.send(JSON.stringify({ type: "set_ai_pause", paused: false }));
    await waitForWsMessage(received, m => m.type === "dsa_state_update" && m.toolName === "resume_ai");
    expect((await call("run_operation", { operation: "call_stack_push", args })).isError).toBeFalsy();
  });

  it("creates a heading and structured problem in one core tool update", async () => {
    const { port, received } = await bootServerAndBrowser();
    const client = new Client({ name: "problem-notes", version: "1" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp?profile=core`)));
    cleanups.push(() => client.close());
    const call = (name: string, args = {}) => client.callTool({ name, arguments: args });
    const input = {
      title: "Two Sum", statement: "Return two indices whose values sum to the target.",
      examples: [{ input: "[2, 7], target = 9", output: "[0, 1]" }],
      difficulty: "easy", constraints: ["Use distinct indices."],
    };
    expect((await call("create_problem_note", { ...input, x: 12 })).isError).toBe(true);
    const pair = parseToolJson(await call("create_problem_note", input));
    expect(pair.heading).toMatchObject({ kind: "heading", level: 1, text: input.title });
    expect(pair.problem).toMatchObject({ kind: "problem", ...input, x: pair.heading.x });
    expect(pair.bounds.x + pair.bounds.width).toBeLessThanOrEqual(0);
    expect(pair.problem.y).toBeGreaterThan(pair.heading.y + 48);
    expect(await waitForWsMessage(received, m => m.type === "notebook_blocks_update"))
      .toMatchObject({ blocks: [pair.heading, pair.problem] });
    const second = parseToolJson(await call("create_problem_note", { title: "Maximum", statement: "Find the largest element." }));
    expect(second.heading.y >= pair.bounds.y + pair.bounds.height ||
      second.heading.x >= pair.bounds.x + pair.bounds.width).toBe(true);
    expect(parseToolJson(await call("get_notebook_content")).summary)
      .toMatchObject({ headings: 2, problems: 2, checkpoints: 0, sections: 0, dividers: 0 });
  });

  it("supports full 9-step external agent workflow over Streamable HTTP (/mcp) with live bidirectional WS sync", async () => {
    const { port, ws, received } = await bootServerAndBrowser();

    const client = new Client({ name: "e2e-http-agent", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${port}/mcp`),
    );
    await client.connect(transport);
    cleanups.push(async () => {
      await transport.close();
    });

    // 1. Discover MCP tools & resources
    const toolsRes = await client.listTools();
    const toolNames = toolsRes.tools.map((t) => t.name);
    expect(toolNames).toEqual(
      expect.arrayContaining([
        "create_array",
        "get_array",
        "update_array_element",
        "insert_element",
        "remove_element",
        "swap_elements",
        "create_pointer",
        "move_pointer",
        "remove_pointer",
        "create_variable",
        "set_variable",
        "compare_elements",
        "highlight_elements",
        "clear_highlights",
        "get_canvas_state",
        "list_structures",
        "list_sessions",
      ]),
    );

    const resourcesRes = await client.listResources();
    expect(resourcesRes.resources.map((r) => r.uri)).toEqual(
      expect.arrayContaining(["dsa://canvas/state", "dsa://sessions"]),
    );

    // 2. Create an array on the live canvas
    const createArrRes = parseToolJson(
      await client.callTool({
        name: "create_array",
        arguments: { id: "nums", label: "nums", values: [10, 25, 7, 42, 18] },
      }),
    );
    expect(createArrRes.browserConnected).toBe(true);
    expect(createArrRes.array.elements.map((e: any) => e.value)).toEqual([
      10, 25, 7, 42, 18,
    ]);

    await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "create_array",
    );

    // 3. Create & move pointers, plus variable
    await client.callTool({
      name: "create_pointer",
      arguments: { name: "i", arrayId: "nums", index: 0, bindingMode: "element" },
    });
    await client.callTool({
      name: "create_variable",
      arguments: { name: "largest", value: 10 },
    });
    await client.callTool({
      name: "move_pointer",
      arguments: { pointerId: "i", index: 1 },
    });

    // 4. Compare & highlight elements, update variable
    const cmpRes = parseToolJson(
      await client.callTool({
        name: "compare_elements",
        arguments: {
          left: { kind: "array_element", arrayId: "nums", index: 1 },
          right: { kind: "variable", variableName: "largest" },
          operator: ">",
          label: "New max check",
        },
      }),
    );
    expect(cmpRes.comparison.result).toBe(true);

    await client.callTool({
      name: "set_variable",
      arguments: { name: "largest", value: 25 },
    });
    await client.callTool({
      name: "highlight_elements",
      arguments: { arrayId: "nums", indices: [1], style: "found", replace: true },
    });

    // 5. Insert element at index 0 -> element-bound pointer 'i' shifts from 1 -> 2
    const insertRes = parseToolJson(
      await client.callTool({
        name: "insert_element",
        arguments: { arrayId: "nums", index: 0, value: 99 },
      }),
    );
    expect(insertRes.updatedPointers[0].targetIndex).toBe(2);

    const insertWsMsg = await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "insert_element",
    );
    if (insertWsMsg.type === "dsa_state_update") {
      expect(insertWsMsg.state.pointers.i.targetIndex).toBe(2);
      expect(insertWsMsg.state.structures.nums.elements[2].value).toBe(25);
    }

    // 6. Browser sends manual user edit + handwritten note + selection
    const el2 = insertRes.array.elements[2];
    ws.send(
      JSON.stringify({
        type: "user_canvas_sync",
        payload: {
          elementValueEdits: [
            {
              arrayId: "nums",
              elementId: el2.elementId,
              index: 2,
              value: "105",
            },
          ],
          userAnnotations: [
            {
              id: "user-note-1",
              type: "text",
              text: "Why did i shift after insert?",
              x: 320,
              y: 40,
              width: 200,
              height: 24,
            },
          ],
          selection: {
            elementIds: ["cell-rect-2"],
            dsaTargets: [
              {
                kind: "array_element",
                structureId: "nums",
                elementId: el2.elementId,
                index: 2,
              },
            ],
          },
        },
      }),
    );

    // Wait briefly for server to process WS message
    await new Promise((r) => setTimeout(r, 80));

    // 7. External agent reads latest state via tool AND MCP resource
    const latestStateRes = parseToolJson(
      await client.callTool({ name: "get_canvas_state", arguments: {} }),
    );
    expect(latestStateRes.state.structures.nums.elements[2].value).toBe(105);
    expect(latestStateRes.state.userAnnotations[0].text).toBe(
      "Why did i shift after insert?",
    );
    expect(latestStateRes.state.selection.dsaTargets[0].index).toBe(2);

    const resourceRead = await client.readResource({ uri: "dsa://canvas/state" });
    const resourceText = (resourceRead.contents[0] as any).text;
    expect(resourceText).toContain("Why did i shift after insert?");

    // 8. Agent continues mutating the visualization using the updated user state
    const nextCmp = parseToolJson(
      await client.callTool({
        name: "compare_elements",
        arguments: {
          left: { kind: "array_element", arrayId: "nums", index: 2 },
          right: { kind: "variable", variableName: "largest" },
          operator: ">",
        },
      }),
    );
    expect(nextCmp.comparison.left.value).toBe(105);
    expect(nextCmp.comparison.result).toBe(true);
  });

  it("bridges real STDIO MCP client (dist/mcp-stdio.mjs) to the live browser WebSocket", async () => {
    const { port, received } = await bootServerAndBrowser();

    const stdioBundle = path.resolve(process.cwd(), "dist/mcp-stdio.mjs");
    const client = new Client({ name: "e2e-stdio-agent", version: "1.0.0" });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [stdioBundle],
      env: {
        ...process.env,
        DSA_NOTEBOOK_URL: `http://127.0.0.1:${port}`,
      } as Record<string, string>,
      stderr: "pipe",
    });

    await client.connect(transport);
    cleanups.push(async () => {
      await transport.close();
    });

    const tools = await client.listTools();
    expect(tools.tools.length).toBeGreaterThanOrEqual(17);

    const res = parseToolJson(
      await client.callTool({
        name: "create_array",
        arguments: { id: "stdio_arr", values: [3, 6, 9] },
      }),
    );
    expect(res.array.id).toBe("stdio_arr");
    expect(res.browserConnected).toBe(true);

    await client.callTool({
      name: "create_pointer",
      arguments: { name: "mid", arrayId: "stdio_arr", index: 1 },
    });

    const wsUpdate = await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "create_pointer",
    );
    if (wsUpdate.type === "dsa_state_update") {
      expect(wsUpdate.state.structures.stdio_arr.elements.map((e) => e.value)).toEqual([
        3, 6, 9,
      ]);
      expect(wsUpdate.state.pointers.mid.targetIndex).toBe(1);
    }

    const stateRes = parseToolJson(
      await client.callTool({ name: "get_canvas_state", arguments: {} }),
    );
    expect(stateRes.state.structures.stdio_arr.elements).toHaveLength(3);
  }, 15000);

  it("synchronizes MCP learning sessions, browser Prev/Next navigation, student edits, and reset over Streamable HTTP + WS", async () => {
    const { port, ws, received } = await bootServerAndBrowser();

    const client = new Client({ name: "e2e-teacher-agent", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${port}/mcp`),
    );
    await client.connect(transport);
    cleanups.push(async () => {
      await transport.close();
    });

    // Discover 25 tools (17 DSA/session + 8 learning session) and 3 resources
    const toolsRes = await client.listTools();
    const toolNames = toolsRes.tools.map((t) => t.name);
    expect(toolNames).toContain("create_learning_session");
    expect(toolNames).toContain("add_learning_step");
    expect(toolNames).toContain("previous_learning_step");
    expect(toolNames).toContain("next_learning_step");
    expect(toolsRes.tools.length).toBeGreaterThanOrEqual(25);

    const resourcesRes = await client.listResources();
    expect(resourcesRes.resources.map((r) => r.uri)).toContain(
      "dsa://learning/session",
    );

    // Step 1 created incrementally
    await client.callTool({
      name: "create_array",
      arguments: { id: "nums", label: "nums", values: [10, 25, 7] },
    });
    await client.callTool({
      name: "create_pointer",
      arguments: { name: "i", arrayId: "nums", index: 0 },
    });
    await client.callTool({
      name: "create_variable",
      arguments: { name: "largest", value: 10 },
    });
    await client.callTool({
      name: "create_learning_session",
      arguments: {
        title: "Find Largest Element",
        initialStepTitle: "Initialize largest = 10",
        initialExplanation: "Assume the first element nums[0] = 10 is largest.",
      },
    });

    // Step 2
    await client.callTool({
      name: "move_pointer",
      arguments: { pointerId: "i", index: 1 },
    });
    await client.callTool({
      name: "set_variable",
      arguments: { name: "largest", value: 25 },
    });
    await client.callTool({
      name: "add_learning_step",
      arguments: {
        title: "Update largest to 25",
        explanation: "25 > 10 so update largest to 25.",
      },
    });

    const step2Ws = await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "add_learning_step",
    );
    if (step2Ws.type === "dsa_state_update") {
      expect(step2Ws.learningSession?.steps).toHaveLength(2);
      expect(step2Ws.learningSession?.currentStepIndex).toBe(1);
    }

    // Student edits array value on Step 2 directly from palette via dsa_user_action
    ws.send(
      JSON.stringify({
        type: "dsa_user_action",
        toolName: "update_array_element",
        args: { arrayId: "nums", index: 1, value: 50 },
      }),
    );
    const editedWs = await waitForWsMessage(
      received,
      (m) =>
        m.type === "dsa_state_update" &&
        m.toolName === "update_array_element" &&
        m.state.structures.nums.elements[1].value === 50,
    );
    if (editedWs.type === "dsa_state_update") {
      expect(editedWs.learningSession?.steps[1].modifiedByUser).toBe(true);
    }

    // Navigate backward via browser WS learning_nav
    ws.send(JSON.stringify({ type: "learning_nav", action: "previous" }));
    const prevWs = await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "learning_previous",
    );
    if (prevWs.type === "dsa_state_update") {
      expect(prevWs.learningSession?.currentStepIndex).toBe(0);
      expect(prevWs.state.variables.largest.value).toBe(10);
    }

    // Navigate forward via MCP next_learning_step -> student edit (50) is preserved!
    const nextRes = parseToolJson(
      await client.callTool({ name: "next_learning_step", arguments: {} }),
    );
    expect(nextRes.state.structures.nums.elements[1].value).toBe(50);
    expect(nextRes.step.modifiedByUser).toBe(true);

    const learningRes = await client.readResource({
      uri: "dsa://learning/session",
    });
    const learningJson = JSON.parse((learningRes.contents[0] as any).text);
    expect(learningJson.progress.totalSteps).toBe(2);
    expect(learningJson.progress.currentStepModifiedByUser).toBe(true);
  });

  it("discovers and executes Linked List, Stack, Queue, Tree/BST, and Graph MCP tools over Streamable HTTP with live WS sync", async () => {
    const { port, received } = await bootServerAndBrowser();

    const client = new Client({ name: "e2e-structures-agent", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${port}/mcp`),
    );
    await client.connect(transport);
    cleanups.push(async () => {
      await transport.close();
    });

    const toolsRes = await client.listTools();
    const names = toolsRes.tools.map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "create_linked_list",
        "linked_list_insert",
        "linked_list_remove",
        "linked_list_reverse",
        "create_stack",
        "stack_push",
        "stack_pop",
        "stack_peek",
        "create_queue",
        "queue_enqueue",
        "queue_dequeue",
        "queue_peek",
        "create_tree",
        "tree_insert_node",
        "tree_remove_node",
        "tree_search",
        "create_graph",
        "graph_add_node",
        "graph_add_edge",
        "graph_highlight_edge",
        "rename_structure",
        "duplicate_structure",
        "remove_structure",
      ]),
    );

    // Linked list
    const llRes = parseToolJson(
      await client.callTool({
        name: "create_linked_list",
        arguments: { id: "ll", values: [1, 2, 3], doubly: true },
      }),
    );
    expect(llRes.linkedList.nodes).toHaveLength(3);
    await client.callTool({
      name: "linked_list_reverse",
      arguments: { listId: "ll" },
    });

    // Stack
    await client.callTool({
      name: "create_stack",
      arguments: { id: "st", values: [10] },
    });
    const pushRes = parseToolJson(
      await client.callTool({
        name: "stack_push",
        arguments: { stackId: "st", value: 20 },
      }),
    );
    expect(pushRes.stack.items).toHaveLength(2);

    // Queue
    await client.callTool({
      name: "create_queue",
      arguments: { id: "q", values: ["a", "b"] },
    });
    const deqRes = parseToolJson(
      await client.callTool({ name: "queue_dequeue", arguments: { queueId: "q" } }),
    );
    expect(deqRes.dequeuedItem.value).toBe("a");

    // Tree / BST
    await client.callTool({
      name: "create_tree",
      arguments: { id: "bst", variant: "bst", values: [50, 30, 70] },
    });
    const searchRes = parseToolJson(
      await client.callTool({ name: "tree_search", arguments: { treeId: "bst", value: 70 } }),
    );
    expect(searchRes.found).toBe(true);

    // Graph
    await client.callTool({
      name: "create_graph",
      arguments: {
        id: "g",
        directed: true,
        weighted: true,
        nodes: ["A", "B", "C"],
        edges: [{ from: "A", to: "B", weight: 4 }],
      },
    });
    await client.callTool({
      name: "graph_highlight_edge",
      arguments: { graphId: "g", from: "A", to: "B", style: "found" },
    });

    const lastWs = await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "graph_highlight_edge",
    );
    if (lastWs.type === "dsa_state_update") {
      expect(Object.keys(lastWs.state.structures)).toEqual(
        expect.arrayContaining(["ll", "st", "q", "bst", "g"]),
      );
    }

    // Free-form building blocks + reactive expressions over Streamable HTTP
    expect(names).toEqual(
      expect.arrayContaining([
        "create_node",
        "connect_nodes",
        "assemble_structure",
        "simulate_node_structure",
        "step_pointer",
        "evaluate_expression",
        "create_trie",
        "create_dp_table",
      ]),
    );
    await client.callTool({
      name: "create_array",
      arguments: { id: "win", values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    });
    await client.callTool({
      name: "create_pointer",
      arguments: { name: "pi", structureId: "win", index: 0 },
    });
    await client.callTool({
      name: "create_pointer",
      arguments: { name: "pj", structureId: "win", index: 9 },
    });
    const lenRes = parseToolJson(
      await client.callTool({
        name: "create_variable",
        arguments: { name: "lenWin", expression: "pj - pi" },
      }),
    );
    expect(lenRes.variable.value).toBe(9);

    await client.callTool({
      name: "move_pointer",
      arguments: { pointerId: "pi", index: 2 },
    });
    const evalRes = parseToolJson(
      await client.callTool({
        name: "evaluate_expression",
        arguments: { expression: "lenWin" },
      }),
    );
    expect(evalRes.value).toBe(7);

    const assembled = parseToolJson(
      await client.callTool({
        name: "assemble_structure",
        arguments: { template: "singly_linked_list", values: [10, 20, 30] },
      }),
    );
    expect(assembled.nodeIds).toHaveLength(3);
  });

  it("shares manual record_step checkpoints and AI add_learning_step entries on one unified MCP timeline", async () => {
    const { port, ws, received } = await bootServerAndBrowser();

    const client = new Client({ name: "e2e-unified-timeline", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${port}/mcp`),
    );
    await client.connect(transport);
    cleanups.push(async () => {
      await transport.close();
    });

    await client.callTool({
      name: "create_array",
      arguments: { id: "nums", values: [10, 20, 30] },
    });
    await client.callTool({
      name: "create_pointer",
      arguments: { name: "i", arrayId: "nums", index: 0 },
    });

    // Browser records Step 1 manually with a bound code line
    ws.send(
      JSON.stringify({
        type: "learning_nav",
        action: "record_step",
        codeLine: 1,
        code: "i = 0\ni += 1",
        codePreset: "custom",
      }),
    );
    const cp1Ws = await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "learning_record_step",
    );
    if (cp1Ws.type === "dsa_state_update") {
      expect(cp1Ws.learningSession?.steps).toHaveLength(1);
      expect(cp1Ws.learningSession?.steps[0].source).toBe("user");
      expect(cp1Ws.learningSession?.steps[0].codeLine).toBe(1);
    }

    // MCP inspects the manual checkpoint directly
    const sessionAfterUser = parseToolJson(
      await client.callTool({ name: "get_learning_session", arguments: {} }),
    );
    expect(sessionAfterUser.session.steps).toHaveLength(1);
    expect(sessionAfterUser.session.steps[0].source).toBe("user");
    expect(sessionAfterUser.session.steps[0].codeLine).toBe(1);

    // MCP moves pointer and appends an AI step on the same timeline
    await client.callTool({
      name: "move_pointer",
      arguments: { pointerId: "i", index: 2 },
    });
    await client.callTool({
      name: "add_learning_step",
      arguments: {
        title: "AI Check index 2",
        explanation: "Inspecting nums[2] = 30.",
        codeLine: 2,
      },
    });
    const aiStepWs = await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "add_learning_step",
    );
    if (aiStepWs.type === "dsa_state_update") {
      expect(aiStepWs.learningSession?.steps).toHaveLength(2);
      expect(aiStepWs.learningSession?.steps[0].currentSnapshot.pointers.i.targetIndex).toBe(0);
      expect(aiStepWs.learningSession?.steps[1].source).toBe("ai");
      expect(aiStepWs.learningSession?.steps[1].codeLine).toBe(2);
    }

    // Browser jumps back to Step 1 -> MCP reads restored pointer index 0
    ws.send(JSON.stringify({ type: "learning_nav", action: "goto", stepIndex: 0 }));
    await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "learning_goto",
    );
    const restoredState = parseToolJson(
      await client.callTool({ name: "get_canvas_state", arguments: {} }),
    );
    expect(restoredState.state.pointers.i.targetIndex).toBe(0);

    // Browser clears the unified timeline -> MCP sees null session
    ws.send(JSON.stringify({ type: "learning_nav", action: "clear" }));
    await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "learning_clear",
    );
    const clearedSession = parseToolJson(
      await client.callTool({ name: "get_learning_session", arguments: {} }),
    );
    expect(clearedSession.session).toBeNull();
  });

  it("exposes teaching instructions and reusable prompts on HTTP and STDIO core/full profiles", async () => {
    const { port } = await bootServerAndBrowser();

    const httpClient = new Client({ name: "instructions-http", version: "1.0.0" });
    const httpTransport = new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${port}/mcp`),
    );
    await httpClient.connect(httpTransport);
    cleanups.push(async () => {
      await httpTransport.close();
    });

    const instructions = httpClient.getInstructions();
    expect(instructions).toContain("list_sessions");
    expect(instructions).toContain("create_learning_session");
    expect(instructions).toContain("go_to_learning_step");

    const promptsRes = await httpClient.listPrompts();
    expect(promptsRes.prompts.map((p) => p.name)).toEqual(
      expect.arrayContaining([
        "teach_concept",
        "walkthrough_algorithm",
        "socratic_hint",
        "review_notebook",
      ]),
    );

    const teachPrompt = await httpClient.getPrompt({
      name: "teach_concept",
      arguments: {
        concept: "Largest Element in an Array",
        example: "[14, 3, 27, 9, 41, 18]",
      },
    });
    const promptText =
      teachPrompt.messages[0]?.content.type === "text"
        ? teachPrompt.messages[0].content.text
        : "";
    expect(promptText).toContain("Largest Element in an Array");
    expect(promptText).toContain("[14, 3, 27, 9, 41, 18]");
    expect(promptText).toContain("codeBlockId");
    for (const text of [instructions, promptText]) {
      expect(text).toContain("create_problem_note");
      expect(text).toContain("divider");
      expect(text).toContain("checkpoint");
    }

    const stdioPath = path.resolve(process.cwd(), "dist/mcp-stdio.mjs");
    const stdioTransport = new StdioClientTransport({
      command: process.execPath,
      args: [stdioPath, "--standalone", "--profile=core"],
    });
    const stdioClient = new Client({ name: "instructions-stdio", version: "1.0.0" });
    await stdioClient.connect(stdioTransport);
    cleanups.push(async () => {
      await stdioTransport.close();
    });

    expect(stdioClient.getInstructions()).toContain("DSA Notebook");
    const stdioTools = await stdioClient.listTools();
    expect(stdioTools.tools.length).toBeLessThanOrEqual(35);
    expect(stdioTools.tools.map(t => t.name)).toContain("create_problem_note");
    const stdioPrompts = await stdioClient.listPrompts();
    expect(stdioPrompts.prompts.map((p) => p.name)).toContain("teach_concept");
  });
});
