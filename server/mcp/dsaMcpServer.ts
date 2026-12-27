/**
 * DSA Notebook — Official MCP Server Definition
 *
 * Registers stateful DSA tools and resources on an @modelcontextprotocol/sdk McpServer.
 * Delegates execution to any DsaToolExecutor (in-process DsaBridgeHub or STDIO HTTP bridge).
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { zodToJsonSchema } from "zod-to-json-schema";
import { z } from "zod";

import { lessonSchema } from "../dsa/problemLesson";
import { DsaStateError } from "../dsa/dsaStateModel";

export interface DsaToolExecutor {
  executeTool(
    toolName: string,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;
}

const primitiveValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
]);

const highlightStyleSchema = z.enum([
  "current",
  "target",
  "found",
  "visited",
  "compare",
  "warning",
  "eliminated",
  "accent",
]);

const targetSessionFields = {
  sessionId: z
    .string()
    .optional()
    .describe("Optional browser session ID from list_sessions. Defaults to the active whiteboard session."),
  notebookId: z
    .string()
    .optional()
    .describe("Optional notebook ID to target. Defaults to the active notebook."),
  pageId: z
    .string()
    .optional()
    .describe("Optional page ID within the notebook."),
};

const comparisonOperandSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("array_element"),
    arrayId: z.string().describe("ID of the array containing the element."),
    index: z.number().int().min(0).describe("Zero-based index in the array."),
  }),
  z.object({
    kind: z.literal("structure_node"),
    structureId: z.string().describe("ID of any structure (array, linked_list, stack, queue, tree, graph)."),
    nodeId: z.string().optional().describe("Node/element ID (preferred for trees and graphs)."),
    index: z.number().int().min(0).optional().describe("Zero-based index for sequential structures."),
  }),
  z.object({
    kind: z.literal("variable"),
    variableName: z.string().describe("Name of an existing variable."),
  }),
]);

const problemWorkflow =
  "For a complete lesson prefer create_problem_lesson once with ordered initialStructures and checkpoints, then validate_lesson. It automatically lays out the notes, links code and starts at step one. Do not repeat the manual steps below. For a statement alone, use create_problem_note. It creates a level-1 heading and a structured problem block together. Include the statement, examples and constraints when known. A section title, sticky or lesson card cannot replace them. Reuse existing notes on follow-ups. If only one block is missing, add just that kind with create_notebook_block. Skip this for concept-only explanations, hints and edits.";
const optionalBlocks =
  "Use create_notebook_block selectively. Use kind 'section' to group related work or compare approaches, 'divider' to separate phases on a crowded page, and 'checkpoint' for a browsable view of an existing learning session when review or comparison helps. One checkpoint block displays all recorded steps. Use add_learning_step to record each step.";

export const DSA_MCP_INSTRUCTIONS = [
  "You are connected to DSA Notebook — a live, stateful Excalidraw DSA whiteboard.",
  "Your goal is to teach and visualize algorithms interactively on the canvas, not just print static text or jump straight to a final answer.",
  "",
  "Standard Interactive Workflow:",
  "1. Inspect first: call list_sessions, then get_canvas_state and get_notebook_content before editing.",
  "   - Read preferences in get_notebook_content. Match preferredLanguage and explanationDepth unless the learner specifies otherwise. Respect solutionHidden when offering hints.",
  "   - If multiple browser sessions are connected, pass the active/most recently active sessionId explicitly on every call and tell the learner which session/notebook you updated.",
  "   - Never overwrite or delete learner-authored blocks (author !== 'ai'). Place new AI blocks clear of existing blocks' (x, y, width, height) bounding boxes.",
  "   - If a tool returns AI_WRITES_PAUSED, stay read-only, inspect state, and ask the learner to resume canvas edits.",
  "2. Prefer atomic teaching. Use organize_workspace only when asked. In core, use describe_operation and run_operation for specialized tools including organize_workspace and get_student_preferences.",
  problemWorkflow,
  "Only when editing an existing lesson manually:",
  optionalBlocks,
  "   - Create a code block (kind: 'code') BEFORE calling create_learning_session so every step links cleanly via codeBlockId + 1-based codeLine (or codeLines).",
  "   - When useful, add a compact 'insight' sticky (loop invariant, common trap/initialization rationale, time & space complexity) and an optional 'checklist' for key edge cases.",
  "   - When grouping blocks, place them inside the section with explicit non-overlapping x/y coordinates (e.g. side-by-side columns with >= 24px gap).",
  "3. Only for manual edits or extending a timeline:",
  "   - Choose an illustrative example that exercises both update and non-update cases (e.g. do not make the input strictly sorted or put the answer at index 0 unless requested).",
  "   - Initialize the structure (create_array, create_linked_list, create_tree, create_graph, create_hashmap, etc.), semantic pointers (create_pointer), tracked variables/reactive formulas (create_variable with expression when dynamic), and initial highlights.",
  "   - Call create_learning_session with initialExplanation, initialStepTitle, codeBlockId, and codeLine to capture Step 1.",
  "   - For EACH meaningful iteration/transition: mutate the live whiteboard (move_pointer/step_pointer, compare_elements, set_variable, highlight_elements, swap_elements, etc.), then call add_learning_step with a crisp title, clear 'what + why + invariant' explanation, and matching codeBlockId + codeLine.",
  "   - Use semantic highlight styles consistently: 'target' (initial/goal), 'current' (active element), 'compare' (compared operand), 'found' (new best / match / answer), 'visited' (already processed), 'eliminated' (discarded search space), 'warning' (violation/trap).",
  "   - Finish with a clean final result step (clear_highlights with clearComparisons: true, mark processed cells 'visited', highlight the answer 'found', and optionally annotate_notebook attached to the winning element/node/pointer).",
  "For structural traces use create_window with rangeKind, linked_list_relink, stack_push or queue_enqueue with arrayIndex, tree_view, graph_traversal, dp_explain, hashmap_lookup and recursion_view. In core use describe_operation and run_operation. Inside create_problem_lesson checkpoints use these operation names directly.",
  "4. Rewind & verify:",
  "   - After recording all lesson steps, call go_to_learning_step({ stepIndex: 0 }) so the learner starts at Step 1 and can step forward/backward with Next/Previous (unless the user asked to leave the canvas on the final state).",
  "   - Verify with get_canvas_state. For a problem, check get_notebook_content for both the heading and the problem statement before finishing.",
  "5. Coaching & safety:",
  "   - When the learner asks for a hint or is stuck, call get_socratic_hint and ask a guiding question without spoiling the final answer.",
  "   - Pass the learner’s question to get_socratic_hint. Distinguish fixed-width windows, shortest qualifying windows (shrink while valid), and longest valid windows (repair violations). Explain the positivity assumption for sum thresholds.",
  "   - The explanation card follows the active step automatically. Keep one concise idea per step. Link only lines executed at that step and give the learner a prediction to test. Avoid one sticky per step.",
  "   - Never pass clearExisting: true to load_pattern unless the learner explicitly asks to replace existing work.",
  "   - Pass frames: [] to create_call_stack when starting recursion at depth 0.",
  "6. Chat response structure:",
  "   - Give a concise summary matching the whiteboard: (a) core idea & invariant, (b) matching code snippet with line numbers, (c) step-by-step trace matching recorded checkpoints, (d) time/space complexity & edge cases, (e) blocks added & sessionId updated.",
].join("\n");

function formatSuccess(result: Record<string, unknown>) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(result, null, 2),
      },
    ],
  };
}

function formatError(err: unknown) {
  if (err instanceof DsaStateError) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(
            {
              error: err.code,
              message: err.message,
              details: err.details,
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(
          {
            error: "TOOL_EXECUTION_ERROR",
            message: err instanceof Error ? err.message : String(err),
          },
          null,
          2,
        ),
      },
    ],
  };
}

// Only serialize the schema here. Keep recursive JSON Schema types out of
// the SDK's generic tool result inference.
const describeSchema = zodToJsonSchema as unknown as (schema: z.ZodTypeAny) => unknown;

const coreTools = new Set([
  "list_sessions", "get_canvas_state", "get_socratic_hint",
  "create_array", "update_array_element", "swap_elements", "create_problem_lesson",
  "create_linked_list", "create_stack", "create_queue", "create_tree", "create_graph",
  "create_dp_table", "validate_lesson", "create_hashmap", "load_pattern",
  "create_pointer", "move_pointer", "step_pointer", "create_variable", "set_variable",
  "evaluate_expression", "compare_elements", "highlight_elements", "clear_highlights",
  "create_learning_session", "add_learning_step", "get_learning_session", "go_to_learning_step",
  "get_notebook_content", "create_problem_note", "create_notebook_block", "annotate_notebook",
]);

export function createDsaMcpServer(
  executor: DsaToolExecutor,
  profile: "full" | "core" = "full",
): McpServer {
  const specialized = new Map<string, { description: string; shape: z.ZodRawShape }>();
  const server = new McpServer(
    {
      name: "dsa-notebook",
      version: "1.0.0",
    },
    {
      instructions: DSA_MCP_INSTRUCTIONS,
    },
  );

  const shapes = new Map<string,z.ZodRawShape>();
  const registerDsaTool = (
    name: string,
    title: string,
    description: string,
    inputSchema: z.ZodRawShape,
  ) => {
    shapes.set(name,inputSchema);
    if (profile === "core" && !coreTools.has(name)) {
      specialized.set(name, { description, shape: inputSchema });
      return;
    }
    server.registerTool(
      name,
      {
        title,
        description,
        inputSchema,
      },
      (async (args: Record<string, unknown>) => {
        try {
          if (name === "create_problem_lesson") {
            // Apply the same argument validation as standalone operations in both profiles.
            const plan = lessonSchema.parse(args);
            for (const op of [
              ...plan.initialStructures,
              ...plan.checkpoints.flatMap((step) => step.operations),
            ]) {
              const shape = shapes.get(op.tool);
              if (!shape || op.tool === "create_problem_lesson")
                throw new DsaStateError(
                  "INVALID_OPERATION",
                  "Unknown lesson operation: " + op.tool,
                );
              op.args = z.object(shape).strict().parse(op.args);
            }
            args = { ...args, ...plan };
          }
          const result = await executor.executeTool(name, args);
          return formatSuccess(result);
        } catch (err) {
          return formatError(err);
        }
      }) as any,
    );
  };

  const structureId = z.string().min(1);
  const index = z.number().int().nonnegative();
  const cell = z.object({ row: index, col: index });
  registerDsaTool(
    "linked_list_relink",
    "Reassign next",
    "Change next in a singly linked list using zero-based storage indices. Pass null for the end. Returns the previous and new links and unreachable node IDs. Save a temp pointer first to keep nodes reachable.",
    {
      structureId,
      fromIndex: index,
      toIndex: index.nullable(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "tree_view",
    "Inspect tree or BST",
    "Show depth and height in edges, highlight a subtree by root node ID (null clears), and report BST violations. Equal values belong on the right.",
    {
      structureId,
      showMetrics: z.boolean().optional(),
      subtreeRoot: z.string().nullable().optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "graph_traversal",
    "Trace a graph traversal",
    "Update vertices by node ID. Supply distance and parent for the optional table. Highlight a shortest path or cycle using adjacent vertex IDs, repeating the start to close a cycle. Empty route clears the highlight.",
    {
      structureId,
      showTable: z.boolean().optional(),
      vertices: z
        .array(
          z.object({
            nodeId: structureId,
            state: z.enum(["unvisited", "discovered", "processed"]),
            distance: z.number().nullable().optional(),
            parent: structureId.nullable().optional(),
          }),
        )
        .optional(),
      route: z.array(structureId).optional(),
      routeKind: z.enum(["path", "cycle"]).optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "dp_explain",
    "Explain DP dependencies",
    "Describe a DP cell and its recurrence, shade base cases and draw arrows from dependencies to the active cell. Coordinates are zero-based. Pass active null to clear arrows.",
    {
      structureId,
      meaning: z.string().optional(),
      recurrence: z.string().optional(),
      baseCases: z.array(cell).optional(),
      active: cell.nullable().optional(),
      dependencies: z.array(cell).optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "recursion_view",
    "Toggle recursion tree",
    "Show or hide the call tree alongside a call stack. Push and pop automatically track duplicate calls, memoized hits and returned values.",
    { structureId, showTree: z.boolean(), ...targetSessionFields },
  );

  // 1. Array CRUD & Mutations
  registerDsaTool(
    "create_array",
    "Create Array",
    "Create a stateful indexed array on the DSA Notebook whiteboard.",
    {
      id: z
        .string()
        .optional()
        .describe("Optional array ID (e.g. 'nums'). Auto-generated if omitted."),
      label: z
        .string()
        .optional()
        .describe("Human-readable label shown above the array (e.g. 'nums')."),
      values: z
        .array(primitiveValueSchema)
        .min(1)
        .describe("Ordered initial values for the array."),
      overwrite: z
        .boolean()
        .optional()
        .describe("If true, replaces an existing array with the same ID."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "get_array",
    "Get Array",
    "Inspect an array's elements, attached pointers, and active highlights.",
    {
      arrayId: z.string().describe("ID of the array to inspect."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "update_array_element",
    "Update Array Element",
    "Update the value at a specific array index while preserving element identity and pointers.",
    {
      arrayId: z.string().describe("ID of the target array."),
      index: z.number().int().min(0).describe("Zero-based index to update."),
      value: primitiveValueSchema.describe("New value for the element."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "insert_element",
    "Insert Array Element",
    "Insert a value at an index in an array. Automatically updates bound pointers according to each pointer's bindingMode ('element' shifts with element, 'index' stays at numeric index).",
    {
      arrayId: z.string().describe("ID of the target array."),
      index: z
        .number()
        .int()
        .min(0)
        .describe("Insertion index (0 .. array.length)."),
      value: primitiveValueSchema.describe("Value to insert."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "remove_element",
    "Remove Array Element",
    "Remove the element at an index from an array. Automatically updates or detaches bound pointers.",
    {
      arrayId: z.string().describe("ID of the target array."),
      index: z
        .number()
        .int()
        .min(0)
        .describe("Zero-based index of the element to remove."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "swap_elements",
    "Swap Array Elements",
    "Swap values between two indices in an array.",
    {
      arrayId: z.string().describe("ID of the target array."),
      indexA: z.number().int().min(0).describe("First zero-based index."),
      indexB: z.number().int().min(0).describe("Second zero-based index."),
      ...targetSessionFields,
    },
  );

  // 1b. Generic Structure Management
  registerDsaTool(
    "rename_structure",
    "Rename Structure",
    "Rename any DSA structure (array, linked list, stack, queue, tree, or graph) on the whiteboard.",
    {
      structureId: z.string().describe("ID of the structure to rename."),
      label: z.string().min(1).describe("New human-readable label."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "duplicate_structure",
    "Duplicate Structure",
    "Duplicate any DSA structure with fresh internal node/element IDs.",
    {
      structureId: z.string().describe("ID of the structure to duplicate."),
      newId: z.string().optional().describe("Optional ID for the copy."),
      label: z.string().optional().describe("Optional label for the copy."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "remove_structure",
    "Remove Structure",
    "Remove any DSA structure and its dependent pointers, highlights, and comparisons.",
    {
      structureId: z.string().describe("ID of the structure to remove."),
      ...targetSessionFields,
    },
  );

  // 1c. Linked List Operations
  registerDsaTool(
    "create_linked_list",
    "Create Linked List",
    "Create a singly or doubly linked list on the DSA Notebook whiteboard.",
    {
      id: z.string().optional().describe("Optional linked list ID."),
      label: z.string().optional().describe("Human-readable label (e.g. 'list')."),
      values: z.array(primitiveValueSchema).optional().describe("Ordered values from head to tail."),
      doubly: z.boolean().optional().describe("True for a doubly linked list with prev pointers (default false)."),
      overwrite: z.boolean().optional().describe("Replace existing structure with the same ID."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "get_linked_list",
    "Get Linked List",
    "Inspect a linked list's nodes, head/tail IDs, links, attached pointers, and highlights.",
    {
      listId: z.string().describe("ID of the linked list."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "linked_list_insert",
    "Insert Linked List Node",
    "Insert a node into a linked list at head, tail, or a specific index.",
    {
      listId: z.string().describe("ID of the linked list."),
      value: primitiveValueSchema.describe("Value for the new node."),
      position: z.enum(["head", "tail", "index"]).optional().describe("Insertion position (default 'tail', or 'index' when index is given)."),
      index: z.number().int().min(0).optional().describe("Zero-based insertion index when position is 'index'."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "linked_list_remove",
    "Remove Linked List Node",
    "Remove a node from a linked list by nodeId, index, or position ('head' | 'tail').",
    {
      listId: z.string().describe("ID of the linked list."),
      nodeId: z.string().optional().describe("Specific nodeId to remove."),
      index: z.number().int().min(0).optional().describe("Zero-based index to remove."),
      position: z.enum(["head", "tail", "index"]).optional().describe("Position to remove ('head' | 'tail' | 'index')."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "linked_list_update_node",
    "Update Linked List Node",
    "Update a linked list node's value by nodeId or index.",
    {
      listId: z.string().describe("ID of the linked list."),
      nodeId: z.string().optional().describe("Target nodeId."),
      index: z.number().int().min(0).optional().describe("Target zero-based index."),
      value: primitiveValueSchema.describe("New value."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "linked_list_reverse",
    "Reverse Linked List",
    "Reverse a linked list in place, rewiring head/tail and next/prev links while keeping element-bound pointers attached.",
    {
      listId: z.string().describe("ID of the linked list."),
      ...targetSessionFields,
    },
  );

  // 1d. Stack Operations (LIFO)
  registerDsaTool(
    "create_stack",
    "Create Stack",
    "Create a LIFO stack on the DSA Notebook whiteboard.",
    {
      id: z.string().optional().describe("Optional stack ID."),
      label: z.string().optional().describe("Human-readable label (e.g. 'stack')."),
      values: z.array(primitiveValueSchema).optional().describe("Initial values ordered bottom to top."),
      capacity: z.number().int().min(1).optional().describe("Optional maximum stack capacity."),
      overwrite: z.boolean().optional().describe("Replace existing structure with the same ID."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "get_stack",
    "Get Stack",
    "Inspect a stack's items, top item, size, pointers, and highlights.",
    {
      stackId: z.string().describe("ID of the stack."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "stack_push",
    "Push Stack",
    "Push a value. Supply arrayIndex for its source position in a monotonic stack.",
    {
      stackId: z.string().describe("ID of the stack."),
      arrayIndex:index.optional(),
      value: primitiveValueSchema.describe("Value to push."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "stack_pop",
    "Pop Stack",
    "Pop and return the top value from a stack.",
    {
      stackId: z.string().describe("ID of the stack."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "stack_peek",
    "Peek Stack",
    "Highlight and return the top item of a stack without removing it.",
    {
      stackId: z.string().describe("ID of the stack."),
      highlightStyle: highlightStyleSchema.optional().describe("Highlight style (default 'current')."),
      ...targetSessionFields,
    },
  );

  // 1e. Queue Operations (FIFO)
  registerDsaTool(
    "create_queue",
    "Create Queue",
    "Create a FIFO queue on the DSA Notebook whiteboard.",
    {
      id: z.string().optional().describe("Optional queue ID."),
      label: z.string().optional().describe("Human-readable label (e.g. 'queue')."),
      values: z.array(primitiveValueSchema).optional().describe("Initial values ordered front to rear."),
      capacity: z.number().int().min(1).optional().describe("Optional maximum queue capacity."),
      overwrite: z.boolean().optional().describe("Replace existing structure with the same ID."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "get_queue",
    "Get Queue",
    "Inspect a queue's items, front, rear, size, pointers, and highlights.",
    {
      queueId: z.string().describe("ID of the queue."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "queue_enqueue",
    "Enqueue",
    "Add a value to the rear of a queue.",
    {
      queueId: z.string().describe("ID of the queue."),
      arrayIndex:index.optional(),
      value: primitiveValueSchema.describe("Value to enqueue."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "queue_dequeue",
    "Dequeue",
    "Remove and return the front value from a queue.",
    {
      queueId: z.string().describe("ID of the queue."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "queue_peek",
    "Peek Queue",
    "Highlight and return the front item of a queue without removing it.",
    {
      queueId: z.string().describe("ID of the queue."),
      highlightStyle: highlightStyleSchema.optional().describe("Highlight style (default 'current')."),
      ...targetSessionFields,
    },
  );

  // 1f. Tree / BST Operations
  registerDsaTool(
    "create_tree",
    "Create Tree",
    "Create a binary tree or Binary Search Tree (BST) on the DSA Notebook whiteboard.",
    {
      id: z.string().optional().describe("Optional tree ID."),
      label: z.string().optional().describe("Human-readable label (e.g. 'bst')."),
      variant: z.enum(["binary", "bst"]).optional().describe("Tree variant ('binary' | 'bst', default 'binary')."),
      values: z
        .array(primitiveValueSchema)
        .optional()
        .describe("Initial values (inserted by BST rule if variant='bst', or level-order with null holes if variant='binary')."),
      nodes: z
        .array(
          z.object({
            nodeId: z.string(),
            value: primitiveValueSchema,
            leftId: z.string().nullable().optional(),
            rightId: z.string().nullable().optional(),
          }),
        )
        .optional()
        .describe("Optional explicit node list with leftId/rightId links."),
      rootId: z.string().nullable().optional().describe("Optional explicit rootId when supplying nodes."),
      overwrite: z.boolean().optional().describe("Replace existing structure with the same ID."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "get_tree",
    "Get Tree",
    "Inspect a tree's nodes, rootId, traversals (inorder/preorder/postorder/levelOrder), pointers, and highlights.",
    {
      treeId: z.string().describe("ID of the tree."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "tree_insert_node",
    "Insert Tree Node",
    "Insert a node into a binary tree or BST (by BST rule, explicit parentId/side, or level-order).",
    {
      treeId: z.string().describe("ID of the tree."),
      value: primitiveValueSchema.describe("Value for the new node."),
      parentId: z.string().optional().describe("Optional explicit parent nodeId."),
      side: z.enum(["left", "right"]).optional().describe("Optional child side when parentId is specified."),
      nodeId: z.string().optional().describe("Optional explicit nodeId."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "tree_remove_node",
    "Remove Tree Node",
    "Remove a node from a tree using BST deletion (default for BST) or subtree deletion.",
    {
      treeId: z.string().describe("ID of the tree."),
      nodeId: z.string().describe("ID of the node to remove."),
      mode: z.enum(["bst", "subtree"]).optional().describe("Deletion mode ('bst' | 'subtree')."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "tree_update_node",
    "Update Tree Node",
    "Update the value of a node in a tree.",
    {
      treeId: z.string().describe("ID of the tree."),
      nodeId: z.string().describe("ID of the node to update."),
      value: primitiveValueSchema.describe("New value."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "tree_search",
    "Search Tree",
    "Search for a value in a tree (BST-guided for BSTs, BFS for binary trees) and optionally highlight the visited path.",
    {
      treeId: z.string().describe("ID of the tree."),
      value: primitiveValueSchema.describe("Value to search for."),
      highlightPath: z.boolean().optional().describe("Highlight visited path and found node (default true)."),
      ...targetSessionFields,
    },
  );

  // 1g. Graph Operations
  registerDsaTool(
    "create_graph",
    "Create Graph",
    "Create a directed or undirected (optionally weighted) graph on the DSA Notebook whiteboard.",
    {
      id: z.string().optional().describe("Optional graph ID."),
      label: z.string().optional().describe("Human-readable label (e.g. 'graph')."),
      directed: z.boolean().optional().describe("True for directed edges (default false)."),
      weighted: z.boolean().optional().describe("True for weighted edges (inferred if any edge has weight)."),
      nodes: z
        .array(
          z.union([
            z.string(),
            z.object({
              nodeId: z.string().optional(),
              id: z.string().optional(),
              label: z.string().optional(),
              value: primitiveValueSchema.optional(),
            }),
          ]),
        )
        .optional()
        .describe("Initial vertex labels or node objects."),
      edges: z
        .array(
          z.object({
            edgeId: z.string().optional(),
            from: z.string(),
            to: z.string(),
            weight: z.number().optional(),
            label: z.string().optional(),
          }),
        )
        .optional()
        .describe("Initial edges connecting existing nodes."),
      overwrite: z.boolean().optional().describe("Replace existing structure with the same ID."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "get_graph",
    "Get Graph",
    "Inspect a graph's nodes, edges, adjacency list, pointers, and highlights.",
    {
      graphId: z.string().describe("ID of the graph."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "graph_add_node",
    "Add Graph Node",
    "Add a new vertex to a graph.",
    {
      graphId: z.string().describe("ID of the graph."),
      nodeId: z.string().optional().describe("Optional explicit vertex ID (defaults to label)."),
      label: z.string().min(1).describe("Vertex label shown inside the node circle."),
      value: primitiveValueSchema.optional().describe("Optional secondary value (e.g. distance or cost)."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "graph_remove_node",
    "Remove Graph Node",
    "Remove a vertex and all its incident edges from a graph.",
    {
      graphId: z.string().describe("ID of the graph."),
      nodeId: z.string().describe("Vertex ID to remove."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "graph_update_node",
    "Update Graph Node",
    "Update a graph vertex's label and/or secondary value.",
    {
      graphId: z.string().describe("ID of the graph."),
      nodeId: z.string().describe("Vertex ID to update."),
      label: z.string().optional().describe("New vertex label."),
      value: primitiveValueSchema.optional().describe("New secondary value."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "graph_add_edge",
    "Add Graph Edge",
    "Add an edge between two existing vertices in a graph.",
    {
      graphId: z.string().describe("ID of the graph."),
      from: z.string().describe("Source vertex ID."),
      to: z.string().describe("Target vertex ID."),
      weight: z.number().optional().describe("Optional numeric edge weight."),
      label: z.string().optional().describe("Optional edge label."),
      overwrite: z.boolean().optional().describe("Update existing edge if present."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "graph_remove_edge",
    "Remove Graph Edge",
    "Remove an edge from a graph by edgeId or by (from, to) endpoints.",
    {
      graphId: z.string().describe("ID of the graph."),
      edgeId: z.string().optional().describe("Specific edgeId to remove."),
      from: z.string().optional().describe("Source vertex ID."),
      to: z.string().optional().describe("Target vertex ID."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "graph_highlight_edge",
    "Highlight Graph Edge",
    "Highlight or clear highlight on a graph edge by edgeId or (from, to) endpoints.",
    {
      graphId: z.string().describe("ID of the graph."),
      edgeId: z.string().optional().describe("Specific edgeId."),
      from: z.string().optional().describe("Source vertex ID."),
      to: z.string().optional().describe("Target vertex ID."),
      style: highlightStyleSchema.nullable().optional().describe("Highlight style (null to clear)."),
      ...targetSessionFields,
    },
  );

  // 1h. Trie & DP Table Operations
  registerDsaTool(
    "create_trie",
    "Create Trie",
    "Create a prefix tree (Trie) on the DSA Notebook whiteboard.",
    {
      id: z.string().optional(),
      label: z.string().optional(),
      words: z.array(z.string()).optional(),
      overwrite: z.boolean().optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "get_trie",
    "Get Trie",
    "Inspect a Trie and all words stored in it.",
    {
      trieId: z.string(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "trie_insert",
    "Trie Insert Word",
    "Insert a word into a Trie.",
    {
      trieId: z.string(),
      word: z.string().min(1),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "trie_search",
    "Trie Search Word",
    "Search for a word or prefix in a Trie and optionally highlight the path.",
    {
      trieId: z.string(),
      word: z.string(),
      highlightPath: z.boolean().optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "create_dp_table",
    "Create DP Table",
    "Create a 2D Dynamic Programming table on the whiteboard.",
    {
      id: z.string().optional(),
      label: z.string().optional(),
      rows: z.number().int().min(1).optional(),
      cols: z.number().int().min(1).optional(),
      initialValue: primitiveValueSchema.optional(),
      values: z.array(z.array(primitiveValueSchema)).optional(),
      rowLabels: z.array(z.string()).optional(),
      colLabels: z.array(z.string()).optional(),
      overwrite: z.boolean().optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "get_dp_table",
    "Get DP Table",
    "Inspect a DP table's rows, columns, and cell values.",
    {
      dpId: z.string(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "dp_set_cell",
    "Set DP Cell",
    "Update a cell at (row, col) in a DP table.",
    {
      dpId: z.string(),
      row: z.number().int().min(0),
      col: z.number().int().min(0),
      value: primitiveValueSchema,
      highlightStyle: highlightStyleSchema.optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "dp_resize",
    "Resize DP Table",
    "Resize a DP table to new rows and cols dimensions.",
    {
      dpId: z.string(),
      rows: z.number().int().min(1),
      cols: z.number().int().min(1),
      fillValue: primitiveValueSchema.optional(),
      ...targetSessionFields,
    },
  );

  // 1i. Free-Form Building Blocks, Structural Connections, Assembly & Simulation
  const nodeKindSchema = z.enum([
    "list_node",
    "doubly_list_node",
    "tree_node",
    "trie_node",
    "graph_vertex",
    "array_cell",
    "stack_slot",
    "queue_slot",
    "dp_cell",
    "null_node",
  ]);

  registerDsaTool(
    "create_node",
    "Create Building-Block Node",
    "Place an individual free-form DSA building block node onto the canvas (list_node, doubly_list_node, tree_node, trie_node, graph_vertex, array_cell, stack_slot, queue_slot, dp_cell, or null_node).",
    {
      nodeId: z.string().optional(),
      kind: nodeKindSchema,
      value: primitiveValueSchema.optional(),
      label: z.string().optional(),
      x: z.number().optional(),
      y: z.number().optional(),
      meta: z.record(z.unknown()).optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "update_node",
    "Update Node",
    "Update a free-form canvas node's value, label, or metadata (e.g. meta.isEnd for trie nodes).",
    {
      nodeId: z.string(),
      value: primitiveValueSchema.optional(),
      label: z.string().optional(),
      meta: z.record(z.unknown()).optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "move_node",
    "Move Node",
    "Reposition a free-form canvas node to new (x, y) coordinates.",
    {
      nodeId: z.string(),
      x: z.number(),
      y: z.number(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "duplicate_node",
    "Duplicate Node",
    "Duplicate a free-form canvas node.",
    {
      nodeId: z.string(),
      newNodeId: z.string().optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "remove_node",
    "Remove Node",
    "Remove a free-form canvas node and clean up all incoming fields, incident edges, and pointers.",
    {
      nodeId: z.string(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "connect_nodes",
    "Connect Nodes",
    "Connect two free-form nodes using either a structural pointer field ('next', 'prev', 'left', 'right', 'parent', 'child:<ch>') or a custom/graph edge (field='edge'). Pass toNodeId=null to clear a field.",
    {
      fromNodeId: z.string(),
      toNodeId: z.string().nullable(),
      field: z.string().optional(),
      directed: z.boolean().optional(),
      weight: z.number().optional(),
      label: z.string().optional(),
      highlight: highlightStyleSchema.optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "disconnect_nodes",
    "Disconnect Nodes",
    "Remove an edge or clear a structural pointer field between free-form nodes.",
    {
      fromNodeId: z.string().optional(),
      field: z.string().optional(),
      toNodeId: z.string().optional(),
      edgeId: z.string().optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "assemble_structure",
    "Assemble Prebuilt Structure",
    "One-click template shortcut that constructs a complete structure out of individual reusable DsaNodes, structural fields, edges, and pointer variables (singly_linked_list, doubly_linked_list, circular_linked_list, binary_tree, bst, trie, graph).",
    {
      template: z.enum([
        "singly_linked_list",
        "doubly_linked_list",
        "circular_linked_list",
        "binary_tree",
        "bst",
        "trie",
        "graph",
      ]),
      values: z.array(primitiveValueSchema).optional(),
      words: z.array(z.string()).optional(),
      nodes: z.array(z.string()).optional(),
      edges: z
        .array(
          z.object({
            from: z.string(),
            to: z.string(),
            weight: z.number().optional(),
            label: z.string().optional(),
          }),
        )
        .optional(),
      directed: z.boolean().optional(),
      originX: z.number().optional(),
      originY: z.number().optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool(
    "simulate_node_structure",
    "Simulate Node Structure",
    "Run unified operations directly on manually constructed or assembled free-form node graphs (linked list insert_head/insert_tail/insert_at/delete_node/reverse/traverse, tree bst_insert/bst_search/traverse, graph bfs/dfs).",
    {
      startNodeId: z.string(),
      operation: z.enum([
        "insert_head",
        "insert_tail",
        "insert_at",
        "delete_node",
        "reverse",
        "traverse",
        "bst_insert",
        "bst_search",
        "bfs",
        "dfs",
      ]),
      value: primitiveValueSchema.optional(),
      index: z.number().int().min(0).optional(),
      traversalOrder: z
        .enum(["inorder", "preorder", "postorder", "levelOrder"])
        .optional(),
      ...targetSessionFields,
    },
  );

  // 2. Semantic Pointers
  registerDsaTool(
    "create_pointer",
    "Create Pointer",
    "Create a semantic pointer (e.g. 'i', 'low', 'curr', 'head') bound to an element or node in any structure.",
    {
      id: z
        .string()
        .optional()
        .describe("Optional pointer ID. Defaults to slugified name."),
      name: z.string().min(1).describe("Pointer label shown on canvas (e.g. 'i', 'mid', 'curr')."),
      arrayId: z.string().optional().describe("ID of the target array (alias for structureId)."),
      structureId: z.string().optional().describe("ID of any target structure (array, linked_list, stack, queue, tree, graph)."),
      index: z.number().int().min(0).optional().describe("Zero-based index for sequential structures."),
      nodeId: z.string().optional().describe("Target nodeId/elementId (required or preferred for trees and graphs)."),
      bindingMode: z
        .enum(["element", "index"])
        .optional()
        .describe("'element' (default) follows the element on insert/remove; 'index' stays pinned to the numeric index."),
      placement: z
        .enum(["above", "below"])
        .optional()
        .describe("Where to draw the pointer relative to the node/cell (default 'above')."),
      color: z.string().optional().describe("Optional hex stroke color."),
      overwrite: z.boolean().optional().describe("Replace an existing pointer with the same ID."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "move_pointer",
    "Move Pointer",
    "Move an existing pointer (by ID or name) to a new index or nodeId (and optionally another structure).",
    {
      pointerId: z.string().describe("Pointer ID or name to move."),
      index: z.number().int().min(0).optional().describe("Target zero-based index."),
      nodeId: z.string().optional().describe("Target nodeId/elementId."),
      arrayId: z
        .string()
        .optional()
        .describe("Optional target array ID (alias for structureId)."),
      structureId: z
        .string()
        .optional()
        .describe("Optional target structure ID if moving pointer to another structure."),
      placement: z.enum(["above", "below"]).optional().describe("Optional placement update."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "step_pointer",
    "Step Pointer",
    "Step a pointer one position in a direction ('next', 'prev', 'left', 'right', 'parent') across either a structured container or free-form node graph.",
    {
      pointerId: z.string(),
      direction: z.enum(["next", "prev", "left", "right", "parent"]),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "evaluate_expression",
    "Evaluate Expression",
    "Evaluate a live DSA expression against current pointers, variables, structures, and nodes (e.g. 'j - i', 'floor((i + j) / 2)', 'nums[i] + nums[j]', 'head.next.value').",
    {
      expression: z.string().min(1),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "remove_pointer",
    "Remove Pointer",
    "Remove a pointer from the whiteboard.",
    {
      pointerId: z.string().describe("Pointer ID or name to remove."),
      ...targetSessionFields,
    },
  );

  // 3. Variables (Literal & Reactive Expressions)
  registerDsaTool(
    "create_variable",
    "Create Variable",
    "Create a tracked variable card — either a literal value or a live reactive formula expression referencing pointers, variables, arrays, or nodes (e.g. expression: 'j - i', 'floor((i + j) / 2)', 'nums[i]').",
    {
      name: z.string().min(1).describe("Variable name."),
      value: primitiveValueSchema.optional().describe("Initial literal value (optional when expression is provided)."),
      expression: z.string().optional().describe("Optional live mathematical/reference expression that automatically recalculates."),
      label: z.string().optional().describe("Optional descriptive sub-label."),
      highlight: highlightStyleSchema.optional().describe("Optional highlight style."),
      overwrite: z.boolean().optional().describe("Replace existing variable if present."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "set_variable",
    "Set Variable",
    "Update a tracked variable's literal value or reactive expression (pass expression: null to switch back to literal).",
    {
      name: z.string().min(1).describe("Variable name."),
      value: primitiveValueSchema.optional().describe("Updated literal value."),
      expression: z.string().nullable().optional().describe("Updated reactive formula expression, or null to clear."),
      highlight: highlightStyleSchema.optional().describe("Optional highlight style."),
      createIfMissing: z
        .boolean()
        .optional()
        .describe("If true, creates the variable when it does not exist yet."),
      ...targetSessionFields,
    },
  );

  // 4. Comparisons & Highlights
  registerDsaTool(
    "compare_elements",
    "Compare Elements",
    "Compare two DSA values (array elements, structure nodes, and/or variables), visualize the comparison badge on the canvas, and return the evaluated relation and boolean result.",
    {
      left: comparisonOperandSchema.describe("Left operand (array_element, structure_node, or variable)."),
      right: comparisonOperandSchema.describe("Right operand (array_element, structure_node, or variable)."),
      operator: z
        .enum(["<", "<=", ">", ">=", "==", "!="])
        .optional()
        .describe("Optional comparison operator to evaluate boolean result."),
      label: z.string().optional().describe("Optional explanation note shown on the comparison badge."),
      highlightOperands: z
        .boolean()
        .optional()
        .describe("Whether to highlight compared cells/nodes (default true; set false to preserve custom highlights)."),
      append: z
        .boolean()
        .optional()
        .describe("If true, appends to active comparisons instead of replacing the previous one."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "highlight_elements",
    "Highlight Elements",
    "Highlight indices or nodeIds semantically across any DSA structure. Recommended styles: 'target' (initial/goal), 'current' (active), 'compare' (operand), 'found' (new best/answer), 'visited' (processed), 'eliminated' (discarded), 'warning' (trap).",
    {
      arrayId: z.string().optional().describe("ID of the array (alias for structureId)."),
      structureId: z.string().optional().describe("ID of any DSA structure."),
      indices: z
        .array(z.number().int().min(0))
        .optional()
        .describe("Zero-based indices to highlight (for sequential structures)."),
      nodeIds: z
        .array(z.string())
        .optional()
        .describe("Node/element IDs to highlight (for any structure, required for trees/graphs)."),
      style: highlightStyleSchema.optional().describe("Highlight style (default 'current')."),
      label: z.string().optional().describe("Optional short tag on the highlight."),
      replace: z
        .boolean()
        .optional()
        .describe("If true, clears existing highlights on this structure first."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "clear_highlights",
    "Clear Highlights",
    "Clear highlights (and optionally active comparisons and graph edge highlights) on a structure or across the entire canvas.",
    {
      arrayId: z.string().optional().describe("Optional array ID (alias for structureId); clears all highlights if omitted."),
      structureId: z.string().optional().describe("Optional structure ID; clears all highlights if omitted."),
      clearComparisons: z
        .boolean()
        .optional()
        .describe("Whether to also clear active comparisons (default true)."),
      ...targetSessionFields,
    },
  );

  // 5. Inspection & Session Discovery
  registerDsaTool(
    "get_canvas_state",
    "Get Canvas State",
    "Read the full canonical DSA whiteboard state (structures, pointers, variables, highlights, comparisons, user-drawn annotations, selection) plus active learningSession and learningProgress. Call before editing and again to verify final state.",
    {
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "list_structures",
    "List Structures",
    "List all DSA structures, pointers, and variables currently on the active whiteboard.",
    {
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "list_sessions",
    "List Sessions",
    "Call this first to list connected whiteboards. Inspect get_notebook_content then use create_problem_lesson for a complete new walkthrough. When multiple sessions are connected, pass the target sessionId explicitly on subsequent tool calls.",
    {},
  );

  // 6. Learning Session & Visual Teaching Tools
  const interactionStyleSchema = z.enum(["teach", "practice", "collaborate"]);

  registerDsaTool(
    "create_learning_session",
    "Create Learning Session",
    "Start the interactive timeline. For a new problem use create_problem_note first. A checkpoint block can display the recorded steps for review. To link steps to code lines, create a 'code' notebook block first and pass its ID as codeBlockId. Supply initialExplanation to capture Step 1 from the current canvas state.",
    {
      title: z.string().min(1).describe("Lesson title shown to the learner, e.g. 'Finding the Largest Element in an Array'."),
      topic: z.string().optional().describe("Optional DSA topic tag, e.g. 'Arrays / Linear Scan'."),
      initialExplanation: z
        .string()
        .optional()
        .describe("Optional Step 1 teaching explanation. When provided, captures the current canvas state as Step 1."),
      initialStepTitle: z
        .string()
        .optional()
        .describe("Optional short title for Step 1 when initialExplanation is provided."),
      mode: interactionStyleSchema
        .optional()
        .describe("(Deprecated / optional) Legacy workspace style hint ('teach' | 'practice' | 'collaborate'); workspace is now unified and modeless."),
      codeBlockId: z
        .string()
        .nullable()
        .optional()
        .describe("Optional canvas code block ID to link with Step 1."),
      codeLine: z
        .number()
        .int()
        .min(1)
        .nullable()
        .optional()
        .describe("Optional 1-based code line to associate with Step 1."),
      codeLines: z
        .array(z.number().int().min(1))
        .nullable()
        .optional()
        .describe("Optional list of 1-based code lines associated with Step 1."),
      code: z
        .string()
        .optional()
        .describe("Optional code snippet to associate with Step 1."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "add_learning_step",
    "Add Learning Step",
    "Record the current whiteboard state as the next checkpoint in the active learning session. Call AFTER mutating the canvas for each meaningful step; explain what changed, why (including invariant/edge-case notes), and pass codeBlockId + 1-based codeLine.",
    {
      title: z
        .string()
        .optional()
        .describe("Short step title, e.g. 'Compare index 1 (25) with largest (10)'."),
      explanation: z
        .string()
        .min(1)
        .describe("Clear teaching explanation describing what happened and why in this step."),
      codeBlockId: z
        .string()
        .nullable()
        .optional()
        .describe("Optional canvas code block ID to link with this step."),
      codeLine: z
        .number()
        .int()
        .min(1)
        .nullable()
        .optional()
        .describe("Optional 1-based code line to highlight when this step is active."),
      codeLines: z
        .array(z.number().int().min(1))
        .nullable()
        .optional()
        .describe("Optional list of 1-based code lines to highlight when this step is active."),
      code: z
        .string()
        .optional()
        .describe("Optional code snippet associated with this step."),
      operations: z
        .array(
          z.object({
            id: z.string(),
            tool: z.string(),
            args: z.record(z.unknown()),
            summary: z.string(),
            timestamp: z.number(),
          }),
        )
        .optional()
        .describe("Optional explicit operation log. If omitted, automatically attaches recent DSA operations performed since the previous step."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "get_learning_session",
    "Get Learning Session",
    "Inspect the active learning session, all recorded steps, diffs, current step index, and whether the learner has modified the current step.",
    {
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "go_to_learning_step",
    "Go To Learning Step",
    "Navigate to a specific zero-based step index in the active learning session and synchronize the whiteboard canvas to that checkpoint while preserving handwritten notes. After recording a full lesson, call with stepIndex: 0 so the learner starts at Step 1.",
    {
      stepIndex: z.number().int().min(0).describe("Zero-based step index to jump to."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "next_learning_step",
    "Next Learning Step",
    "Advance to the next teaching step and update the live whiteboard canvas accordingly.",
    {
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "previous_learning_step",
    "Previous Learning Step",
    "Return to the previous teaching step and restore the whiteboard canvas checkpoint while preserving handwritten annotations.",
    {
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "update_learning_explanation",
    "Update Learning Explanation",
    "Refine or clarify the teaching explanation, title, or linked code line/block for the current or specified learning step.",
    {
      explanation: z.string().min(1).optional().describe("Updated explanation text."),
      title: z.string().optional().describe("Optional updated step title."),
      codeLine: z.number().int().min(1).nullable().optional().describe("Optional 1-based code line link (null to unlink)."),
      codeLines: z.array(z.number().int().min(1)).nullable().optional().describe("Optional list of 1-based code lines (null to unlink)."),
      codeBlockId: z.string().nullable().optional().describe("Optional code block ID link (null to unlink)."),
      stepIndex: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe("Optional zero-based step index; defaults to the current step."),
      ...targetSessionFields,
    },
  );

  // 6c. Notebook Content Tools (Phase 3 — AI-Safe Collaboration)
  const noteAttachmentSchema = z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("pointer"), pointerId: z.string(), pointerName: z.string() }),
    z.object({ kind: z.literal("structure"), structureId: z.string(), label: z.string().optional() }),
    z.object({
      kind: z.literal("element"),
      structureId: z.string(),
      elementId: z.string().optional(),
      index: z.number().int().min(0).optional(),
      label: z.string().optional(),
    }),
    z.object({ kind: z.literal("node"), nodeId: z.string(), label: z.string().optional() }),
    z.object({ kind: z.literal("code_line"), codeBlockId: z.string(), line: z.number().int().min(1) }),
  ]);

  registerDsaTool(
    "create_problem_lesson",
    "Create a complete lesson",
    "Preferred for a new lesson on a page without a timeline. Supply content and ordered {tool,args} DSA operations. No coordinates needed. The first checkpoint is shown immediately. Use teachingStyle concept for short explanations. Validate afterwards. Reuse batchId when retrying.",
    { ...lessonSchema.shape, ...targetSessionFields },
  );
  registerDsaTool(
    "validate_lesson",
    "Check lesson integrity",
    "Read-only checks for pointer bounds, structure references, code links, formulas, overlaps and timeline entry. Review warnings and errors before presenting a lesson.",
    { ...targetSessionFields },
  );
  registerDsaTool(
    "organize_workspace",
    "Organize notebook blocks",
    "Only when requested by the learner. Arrange unlocked blocks using the notebook layout presets. Undo is available on the canvas.",
    {
      preset: z.enum(["grid", "teaching"]).default("teaching"),
      batchId: z.string().trim().min(1).optional(),
      ...targetSessionFields,
    },
  );
  registerDsaTool("get_student_preferences", "Get Student Preferences",
    "Read preferred code language, explanation depth, revision and motion preferences for the connected notebook.",
    { ...targetSessionFields },
  );
  registerDsaTool(
    "get_notebook_content",
    "Get Notebook Content",
    "Read student preferences and all notebook blocks on the active page (headings, notes, stickies, code blocks, problems, sections, checklists, checkpoint views) with bounding boxes and author tags. Call before creating blocks so new AI blocks never overlap or overwrite learner work.",
    { ...targetSessionFields },
  );

  registerDsaTool(
    "create_problem_note",
    "Create Problem Heading and Problem Note",
    "Use once for each new DSA problem. Adds a heading above a native problem block in one update. Inspect get_notebook_content first and reuse existing work. Omit coordinates for the column left of the default diagram, or set both at the heading's top left clear of diagrams. Keep the solution in separate blocks.",
    {
      title: z.string().trim().min(1).describe("Problem name, e.g. Minimum Size Subarray Sum."),
      heading: z.string().trim().min(1).optional().describe("Defaults to the title. Can add a topic or problem number."),
      statement: z.string().trim().min(1).describe("State the task, inputs and expected result without giving away the algorithm."),
      difficulty: z.enum(["easy", "medium", "hard"]).optional(),
      tags: z.array(z.string()).optional(),
      examples: z.array(z.object({ input: z.string(), output: z.string(), explanation: z.string().optional() })).optional(),
      constraints: z.array(z.string()).optional(),
      x: z.number().optional(),
      y: z.number().optional(),
      width: z.number().min(320).optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "create_notebook_block",
    "Create Notebook Block",
    "For a new problem use create_problem_note. For individual blocks use heading (text, level), problem (title, statement, examples, constraints), checkpoint (layout, showDiffs), section (title, tint, groupRole), divider (title), richtext, sticky, checklist or code. Omit x/y for automatic placement outside sections. Give explicit positions inside sections. Create code before linking steps.",
    {
      id: z.string().optional(),
      kind: z.enum(["heading", "richtext", "sticky", "code", "checklist", "section", "divider", "problem", "checkpoint"]),
      x: z.number().optional(),
      y: z.number().optional(),
      width: z.number().optional(),
      height: z.number().optional(),
      nearBlockId: z.string().optional().describe("Optional block ID to place beside without overlap."),
      sectionId: z.string().optional().describe("Optional section ID to place inside."),
      groupRole:z.enum(["problem","approach","general"]).optional(),
      title: z.string().optional(),
      level: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
      text: z.string().optional(),
      content: z.string().optional(),
      category: z.enum(["general", "observation", "important", "mistake", "insight", "question", "blank"]).optional(),
      language: z.enum(["python", "javascript", "typescript", "cpp", "java", "pseudocode"]).optional(),
      code: z.string().optional(),
      highlightedLines: z.array(z.number().int().min(1)).optional(),
      items: z.array(z.object({ text: z.string(), checked: z.boolean().optional() })).optional(),
      tint: z.enum(["neutral", "blue", "green", "amber", "purple", "rose"]).optional(),
      status: z.enum(["none", "rough", "failed", "working", "optimal"]).optional(),
      timeComplexity: z.string().optional(),
      spaceComplexity: z.string().optional(),
      difficulty: z.enum(["easy", "medium", "hard"]).optional(),
      tags: z.array(z.string()).optional(),
      statement: z.string().optional(),
      examples: z.array(z.object({ input: z.string(), output: z.string(), explanation: z.string().optional() })).optional(),
      constraints: z.array(z.string()).optional(),
      attachment: noteAttachmentSchema.optional(),
      layout: z.enum(["vertical", "horizontal"]).optional(),
      showDiffs: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "annotate_notebook",
    "Annotate Notebook (Non-Destructive)",
    "Place a concise AI-authored sticky annotation (question, observation, insight, or mistake) beside a target notebook block or attached to a pointer/structure/node/code line without modifying learner notes.",
    {
      content: z.string().min(1),
      category: z.enum(["question", "observation", "insight", "mistake"]).optional(),
      title: z.string().optional(),
      targetBlockId: z.string().optional().describe("Optional block ID to place the annotation beside."),
      attachment: noteAttachmentSchema.optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "update_notebook_block",
    "Update Notebook Block",
    "Update an AI-authored notebook block. Refuses to overwrite learner-authored blocks unless force: true is explicitly requested by the learner.",
    {
      blockId: z.string().min(1),
      patch: z.record(z.unknown()),
      force: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "delete_notebook_block",
    "Delete Notebook Block",
    "Delete an AI-authored notebook block. Refuses to delete learner-authored blocks unless force: true is explicitly requested by the learner.",
    {
      blockId: z.string().min(1),
      force: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "organize_notebook_sections",
    "Organize Blocks Into Section",
    "Wrap existing notebook blocks inside a new AI-created section frame while preserving every learner-authored block's exact text and content.",
    {
      title: z.string().min(1),
      blockIds: z.array(z.string().min(1)).min(1),
      tint: z.enum(["neutral", "blue", "green", "amber", "purple", "rose"]).optional(),
      status: z.enum(["none", "rough", "failed", "working", "optimal"]).optional(),
      timeComplexity: z.string().optional(),
      spaceComplexity: z.string().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "get_learning_progress",
    "Get Learning Progress",
    "Return concise progress metrics (step number, total steps, completion percentage, mode, and user-edit flag) for the active learning session.",
    {
      ...targetSessionFields,
    },
  );

  // 6b. HashMap / HashSet, Call Stack, Sliding Windows, Patterns & Socratic Hints
  registerDsaTool(
    "create_hashmap",
    "Create HashMap / HashSet",
    "Create a live key-value HashMap or HashSet structure on the canvas (accessible in formulas via map[key], has(map, key), map.size).",
    {
      id: z.string().optional(),
      label: z.string().optional(),
      variant: z.enum(["map", "set"]).optional(),
      entries: z
        .array(z.object({ key: z.union([z.string(), z.number()]), value: primitiveValueSchema.optional() }))
        .optional(),
      overwrite: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "hashmap_put",
    "Put HashMap / HashSet Entry",
    "Insert, update, or increment a key in a HashMap or add a key to a HashSet.",
    {
      mapId: z.string().min(1),
      key: z.union([z.string(), z.number()]),
      value: primitiveValueSchema.optional(),
      increment: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "hashmap_delete",
    "Delete HashMap / HashSet Entry",
    "Delete a key from a HashMap or HashSet.",
    {
      mapId: z.string().min(1),
      key: z.union([z.string(), z.number()]),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "hashmap_lookup",
    "Lookup HashMap / HashSet Key",
    "Look up a key in a HashMap or HashSet and highlight the matching entry if found.",
    {
      mapId: z.string().min(1),
      key: z.union([z.string(), z.number()]),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "create_call_stack",
    "Create Recursion Call Stack",
    "Create a visual recursion call stack showing active and waiting function frames with return values. Pass frames: [] for an empty stack. Omission starts with a sample dfs(root) frame.",
    {
      id: z.string().optional(),
      label: z.string().optional(),
      frames: z
        .array(
          z.object({
            fnName: z.string().min(1),
            argsSummary: z.string().optional(),
            returnValue: primitiveValueSchema.optional(),
            status: z.enum(["active", "waiting", "returned"]).optional(),
          }),
        )
        .optional(),
      overwrite: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "call_stack_push",
    "Push Call Stack Frame",
    "Push a new active recursion frame. Set memoized for an actual cached result.",
    {
      memoized:z.boolean().optional(),
      stackId: z.string().min(1),
      fnName: z.string().min(1),
      argsSummary: z.string().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "call_stack_pop",
    "Pop Call Stack Frame",
    "Return from the top active frame of a Call Stack with an optional return value.",
    {
      stackId: z.string().min(1),
      returnValue: primitiveValueSchema.optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "create_window",
    "Create Sliding Window Bracket",
    "Add a named range band between inclusive indices or pointers. Numeric ranges show their live sum.",
    {
      rangeKind:z.enum(["sorted","unsorted","partition","window"]).optional(),
      id: z.string().optional(),
      label: z.string().optional(),
      arrayId: z.string().optional(),
      structureId: z.string().optional(),
      startPointerId: z.string().optional(),
      endPointerId: z.string().optional(),
      startIndex: z.number().int().min(0).optional(),
      endIndex: z.number().int().min(0).optional(),
      color: z.string().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "remove_window",
    "Remove Sliding Window Bracket",
    "Remove a sliding-window range bracket from the canvas.",
    {
      windowId: z.string().min(1),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "load_pattern",
    "Load DSA Pattern Starter",
    "Populate the canvas with a ready-to-solve DSA pattern starter (two_pointers, binary_search, sliding_window, reverse_linked_list, fast_slow_pointers, bfs_graph).",
    {
      pattern: z.enum([
        "two_pointers",
        "binary_search",
        "sliding_window",
        "reverse_linked_list",
        "fast_slow_pointers",
        "bfs_graph",
      ]),
      clearExisting: z.boolean().optional().describe("Only set true when the user explicitly requests replacing existing work. Otherwise use a blank page."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "get_socratic_hint",
    "Get Socratic Hint (No Spoilers)",
    "Inspect the learner's live whiteboard state (arrays, linked lists, pointers, formulas, failing invariants, windows) and return a Socratic guiding question without spoiling the final answer.",
    {
      learnerQuestion: z.string().optional(),
      ...targetSessionFields,
    },
  );

  if (profile === "core") {
    const names = [...specialized.keys()] as [string, ...string[]];
    server.registerTool("describe_operation", {
      description: "Look up the arguments for a specialized notebook operation before calling run_operation.",
      inputSchema: { operation: z.enum(names) },
    }, async ({ operation }) => {
      const { description, shape } = specialized.get(operation)!;
      return formatSuccess({ description, inputSchema: describeSchema(z.object(shape)) });
    });
    server.registerTool("run_operation", {
      description: "Run a specialized notebook operation such as stack_push, graph_add_edge or call_stack_pop. Check describe_operation before running. For linked_list_reverse use args {listId}.",
      inputSchema: { operation: z.enum(names), args: z.record(z.unknown()) },
    }, async ({ operation, args }) => {
      try {
        const parsed = z.object(specialized.get(operation)!.shape).strict().parse(args);
        return formatSuccess(await executor.executeTool(operation, parsed));
      } catch (error) {
        return formatError(error);
      }
    });
  }

  // 7. MCP Resources
  server.registerResource(
    "canvas-state",
    "dsa://canvas/state",
    {
      title: "Active DSA Whiteboard State",
      description:
        "Canonical JSON snapshot of the active DSA Notebook canvas (structures, pointers, variables, highlights, user annotations, and selection).",
      mimeType: "application/json",
    },
    async () => {
      const stateResult = await executor.executeTool("get_canvas_state", {});
      return {
        contents: [
          {
            uri: "dsa://canvas/state",
            mimeType: "application/json",
            text: JSON.stringify(stateResult, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    "sessions",
    "dsa://sessions",
    {
      title: "Connected Whiteboard Sessions",
      description: "Active browser whiteboard sessions connected to DSA Notebook.",
      mimeType: "application/json",
    },
    async () => {
      const sessionsResult = await executor.executeTool("list_sessions", {});
      return {
        contents: [
          {
            uri: "dsa://sessions",
            mimeType: "application/json",
            text: JSON.stringify(sessionsResult, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    "learning-session",
    "dsa://learning/session",
    {
      title: "Active Learning Session",
      description:
        "Structured step-by-step teaching session, current step explanation, state checkpoints, semantic diffs, and learner progress.",
      mimeType: "application/json",
    },
    async () => {
      const sessionResult = await executor.executeTool(
        "get_learning_session",
        {},
      );
      return {
        contents: [
          {
            uri: "dsa://learning/session",
            mimeType: "application/json",
            text: JSON.stringify(sessionResult, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    "notebook-content",
    "dsa://notebook/content",
    {
      title: "Active Notebook Content",
      description:
        "All notebook blocks (headings, notes, stickies, code blocks, problem statements, sections, checkpoints) on the active page.",
      mimeType: "application/json",
    },
    async () => {
      const contentResult = await executor.executeTool(
        "get_notebook_content",
        {},
      );
      return {
        contents: [
          {
            uri: "dsa://notebook/content",
            mimeType: "application/json",
            text: JSON.stringify(contentResult, null, 2),
          },
        ],
      };
    },
  );

  // 8. MCP Teaching & Coaching Prompts
  server.registerPrompt(
    "teach_concept",
    {
      title: "Teach a DSA Concept Interactively",
      description:
        "Guide an interactive step-by-step DSA Notebook lesson with linked code, invariant sticky, edge-case checklist, checkpoints, and a rewind to Step 1.",
      argsSchema: {
        concept: z.string().min(1).describe("DSA concept to teach, e.g. 'Finding the Largest Element in an Array'."),
        example: z.string().optional().describe("Optional example input, e.g. '[14, 3, 27, 9, 41, 18]'."),
        language: z.string().optional().describe("Optional language override. Defaults to the notebook preference."),
      },
    },
    async ({ concept, example, language }) => ({
      description: `Interactive DSA Notebook lesson for: ${concept}`,
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: [
              `Teach the DSA concept "${concept}" interactively on the live DSA Notebook whiteboard.`,
              example ? `Use example input: ${example}.` : "Choose a small, illustrative example that shows both update and non-update cases (avoid trivial sorted inputs).",
              `Use ${language || "the preferredLanguage from get_notebook_content"} for the linked code block.`,
              "",
              "Follow this workflow:",
              "1. Call list_sessions, then get_canvas_state and get_notebook_content. Keep learner-authored blocks untouched and place new blocks clear of existing ones. Note which sessionId you updated.",
              problemWorkflow,
              "Use teachingStyle concept for a simple concept. Only follow the manual instructions below for incremental edits.",
              optionalBlocks,
              "2. Add linked code. Use a sticky for an insight or a checklist for edge cases only where helpful.",
              "3. Set up the initial data structure, pointers, tracked variables/formulas, and semantic highlights on the canvas. Call create_learning_session with initialExplanation, initialStepTitle, codeBlockId, and 1-based codeLine.",
              "4. Walk through each meaningful iteration incrementally: mutate the canvas (move_pointer, compare_elements with highlightOperands: false when keeping custom highlights, set_variable, highlight_elements), then call add_learning_step linked to the active codeBlockId + codeLine with a clear 'what + why + invariant' explanation.",
              "5. Finish with a clean result checkpoint (clear_highlights with clearComparisons: true, mark processed items 'visited', highlight the answer 'found', and annotate the key element only if useful).",
              "6. Call go_to_learning_step({ stepIndex: 0 }) so the learner starts at Step 1 and can step through with Next/Previous, then verify with get_canvas_state.",
              "7. End with a concise chat summary covering core idea, invariant, matching code, step trace, complexity, edge cases, and blocks added.",
            ].join("\n"),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "walkthrough_algorithm",
    {
      title: "Live Algorithm Walkthrough",
      description:
        "Trace an algorithm on a concrete input step by step with live comparisons, pointer movement, reactive variables, and checkpoints.",
      argsSchema: {
        algorithm: z.string().min(1).describe("Algorithm name, e.g. 'Binary Search' or 'Two Pointers'."),
        input: z.string().optional().describe("Optional input data, e.g. 'nums = [2, 5, 8, 12, 16], target = 12'."),
        language: z.string().optional().describe("Optional language override. Defaults to the notebook preference."),
      },
    },
    async ({ algorithm, input, language }) => ({
      description: `Live algorithm walkthrough for: ${algorithm}`,
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: [
              `Run a live step-by-step walkthrough of "${algorithm}" on the DSA Notebook whiteboard.`,
              input ? `Input: ${input}.` : "Choose a concise input that demonstrates the key decision branches.",
              `Use ${language || "the preferredLanguage from get_notebook_content"} if creating a code block.`,
              "Inspect with list_sessions, get_canvas_state, and get_notebook_content first.",
              problemWorkflow,
              optionalBlocks,
              "Only for manual edits: create a linked code block if none matches, record every meaningful state transition via create_learning_session + add_learning_step (linked via codeBlockId/codeLine), rewind to stepIndex 0, verify with get_canvas_state, and summarize the trace and complexity.",
            ].join("\n"),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "socratic_hint",
    {
      title: "Socratic Hint (No Spoilers)",
      description:
        "Coach the learner from their live whiteboard state using a guiding question without spoiling the final answer.",
      argsSchema: {
        question: z.string().optional().describe("Optional question from the learner."),
      },
    },
    async ({ question }) => ({
      description: "Non-spoiling Socratic hint from the live whiteboard state",
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: [
              "Inspect the live whiteboard using list_sessions, get_canvas_state, get_notebook_content, and get_socratic_hint.",
              question ? `Learner question: "${question}"` : "The learner wants a gentle nudge on their current canvas state.",
              "Do NOT spoil the full solution or overwrite learner work. Ask one crisp Socratic guiding question anchored to the exact structure, pointer, variable, or note on the canvas.",
            ].join("\n"),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "review_notebook",
    {
      title: "Non-Destructive Notebook Review",
      description:
        "Review learner notes, code, and canvas state and attach concise AI sticky annotations without editing learner-authored blocks.",
      argsSchema: {
        focus: z.string().optional().describe("Optional focus area, e.g. 'edge cases', 'time complexity', or 'invariant'."),
      },
    },
    async ({ focus }) => ({
      description: "Non-destructive review of the active DSA Notebook page",
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: [
              "Review the active DSA Notebook page non-destructively.",
              focus ? `Focus on: ${focus}.` : "Check invariants, potential bugs, edge cases, and complexity claims.",
              "Call list_sessions, get_notebook_content, and get_canvas_state first. NEVER modify or delete learner-authored blocks. Use annotate_notebook (question, observation, insight, or mistake) attached to the relevant block, pointer, structure, element, or code line, then summarize your feedback concisely in chat.",
            ].join("\n"),
          },
        },
      ],
    }),
  );

  return server;
}
