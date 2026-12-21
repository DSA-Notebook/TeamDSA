/**
 * DSA Notebook — Official MCP Server Definition
 *
 * Registers stateful DSA tools and resources on an @modelcontextprotocol/sdk McpServer.
 * Delegates execution to any DsaToolExecutor (in-process DsaBridgeHub or STDIO HTTP bridge).
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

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
    kind: z.literal("variable"),
    variableName: z.string().describe("Name of an existing variable."),
  }),
]);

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

export function createDsaMcpServer(executor: DsaToolExecutor): McpServer {
  const server = new McpServer({
    name: "dsa-notebook",
    version: "1.0.0",
  });

  const registerDsaTool = (
    name: string,
    title: string,
    description: string,
    inputSchema: z.ZodRawShape,
  ) => {
    server.registerTool(
      name,
      {
        title,
        description,
        inputSchema,
      },
      (async (args: Record<string, unknown>) => {
        try {
          const result = await executor.executeTool(name, args);
          return formatSuccess(result);
        } catch (err) {
          return formatError(err);
        }
      }) as any,
    );
  };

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

  // 2. Semantic Pointers
  registerDsaTool(
    "create_pointer",
    "Create Pointer",
    "Create a semantic pointer (e.g. 'i', 'low', 'mid', 'high') bound to an array element or index.",
    {
      id: z
        .string()
        .optional()
        .describe("Optional pointer ID. Defaults to slugified name."),
      name: z.string().min(1).describe("Pointer label shown on canvas (e.g. 'i', 'mid')."),
      arrayId: z.string().describe("ID of the target array."),
      index: z.number().int().min(0).describe("Zero-based index to point to."),
      bindingMode: z
        .enum(["element", "index"])
        .optional()
        .describe("'element' (default) follows the element on insert/remove; 'index' stays pinned to the numeric index."),
      placement: z
        .enum(["above", "below"])
        .optional()
        .describe("Where to draw the pointer relative to the array cell (default 'above')."),
      color: z.string().optional().describe("Optional hex stroke color."),
      overwrite: z.boolean().optional().describe("Replace an existing pointer with the same ID."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "move_pointer",
    "Move Pointer",
    "Move an existing pointer (by ID or name) to a new array index (and optionally another array).",
    {
      pointerId: z.string().describe("Pointer ID or name to move."),
      index: z.number().int().min(0).describe("Target zero-based index."),
      arrayId: z
        .string()
        .optional()
        .describe("Optional target array ID if moving pointer to another array."),
      placement: z.enum(["above", "below"]).optional().describe("Optional placement update."),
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

  // 3. Variables
  registerDsaTool(
    "create_variable",
    "Create Variable",
    "Create a tracked named variable card on the whiteboard (e.g. 'largest = 10', 'sum = 0').",
    {
      name: z.string().min(1).describe("Variable name."),
      value: primitiveValueSchema.describe("Initial variable value."),
      label: z.string().optional().describe("Optional descriptive sub-label."),
      highlight: highlightStyleSchema.optional().describe("Optional highlight style."),
      overwrite: z.boolean().optional().describe("Replace existing variable if present."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "set_variable",
    "Set Variable",
    "Update an existing tracked variable's value on the whiteboard.",
    {
      name: z.string().min(1).describe("Variable name."),
      value: primitiveValueSchema.describe("Updated value."),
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
    "Compare two DSA values (array elements and/or variables), visualize the comparison on the canvas, and return the evaluated relation.",
    {
      left: comparisonOperandSchema.describe("Left operand (array_element or variable)."),
      right: comparisonOperandSchema.describe("Right operand (array_element or variable)."),
      operator: z
        .enum(["<", "<=", ">", ">=", "==", "!="])
        .optional()
        .describe("Optional comparison operator to evaluate boolean result."),
      label: z.string().optional().describe("Optional explanation note shown on the comparison badge."),
      highlightOperands: z
        .boolean()
        .optional()
        .describe("Whether to highlight compared array cells (default true)."),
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
    "Highlight one or more array indices semantically (e.g. 'current', 'target', 'found', 'visited', 'eliminated').",
    {
      arrayId: z.string().describe("ID of the array."),
      indices: z
        .array(z.number().int().min(0))
        .min(1)
        .describe("Zero-based indices to highlight."),
      style: highlightStyleSchema.optional().describe("Highlight style (default 'current')."),
      label: z.string().optional().describe("Optional short tag on the highlight."),
      replace: z
        .boolean()
        .optional()
        .describe("If true, clears existing highlights on this array first."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "clear_highlights",
    "Clear Highlights",
    "Clear highlights (and optionally active comparisons) on an array or across the entire canvas.",
    {
      arrayId: z.string().optional().describe("Optional array ID; clears all highlights if omitted."),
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
    "Read the full canonical DSA whiteboard state, including arrays, pointers, variables, highlights, comparisons, user-drawn annotations/notes, and current canvas selection.",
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
    "List connected browser whiteboard sessions and their active notebooks/pages.",
    {},
  );

  // 6. Learning Session & Visual Teaching Tools
  const interactionStyleSchema = z.enum(["teach", "practice", "collaborate"]);

  registerDsaTool(
    "create_learning_session",
    "Create Learning Session",
    "Start a structured step-by-step DSA visual lesson on the active whiteboard, optionally capturing Step 1 from the current canvas state and explanation.",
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
        .describe("Initial workspace mode ('teach' | 'practice' | 'collaborate'). Defaults to current mode."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "add_learning_step",
    "Add Learning Step",
    "Record the current canonical DSA whiteboard state and its associated teaching explanation as the next checkpoint step in the active learning session.",
    {
      title: z
        .string()
        .optional()
        .describe("Short step title, e.g. 'Compare index 1 (25) with largest (10)'."),
      explanation: z
        .string()
        .min(1)
        .describe("Clear teaching explanation describing what happened and why in this step."),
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
    "Navigate to a specific zero-based step index in the active learning session and synchronize the whiteboard canvas to that step's checkpoint while preserving handwritten notes.",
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
    "Refine or clarify the teaching explanation (and optional title) for the current or specified learning step.",
    {
      explanation: z.string().min(1).describe("Updated explanation text."),
      title: z.string().optional().describe("Optional updated step title."),
      stepIndex: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe("Optional zero-based step index; defaults to the current step."),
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

  // 7. Universal DSA Visualization Engine (UDVE) — Discovery & Generic Tools
  const udveCategorySchema = z.enum([
    "primitive",
    "data",
    "node",
    "connection",
    "container",
    "indicator",
  ]);

  const udveVisualStateSchema = z.enum([
    "default",
    "current",
    "visited",
    "unvisited",
    "active",
    "compared",
    "swapped",
    "selected",
    "sorted",
    "boundary",
    "pivot",
    "min",
    "max",
    "source",
    "destination",
    "shortest_path",
    "recursion_level",
    "dp_state",
    "dependency",
    "target",
    "found",
    "warning",
    "error",
    "eliminated",
    "pruned",
  ]);

  const udveRelationshipKindSchema = z.enum([
    "parent_child",
    "next",
    "previous",
    "pointer",
    "directed_edge",
    "undirected_edge",
    "curved_edge",
    "weighted_edge",
    "bidirectional_edge",
    "dependency",
    "ownership",
    "containment",
  ]);

  const udveLayoutStrategySchema = z.enum([
    "horizontal",
    "vertical",
    "grid",
    "dp_table",
    "tree",
    "graph",
    "circular",
    "hierarchical",
    "force_directed",
    "timeline",
    "memory",
    "recursion_tree",
  ]);

  const positionSchema = z.object({ x: z.number(), y: z.number() });
  const dimensionsSchema = z.object({
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
  });

  registerDsaTool(
    "discover_components",
    "Discover UDVE Visual Components",
    "Discover all registered visual component categories, types, default properties, property schemas, supported operations, relationship kinds, visual states, layout strategies, and animation capabilities. Call this first when planning a new visualization.",
    {
      category: udveCategorySchema.optional().describe("Filter by category."),
      type: z.string().optional().describe("Inspect a single component type schema."),
      includeSchemas: z.boolean().optional().describe("Include full property schemas (default true)."),
    },
  );

  registerDsaTool(
    "create_components",
    "Create UDVE Components",
    "Instantiate one or many reusable visual components (nodes, containers, cells, DP tables, stacks, queues, call frames, primitives, indicators) in a single call, optionally creating relationships and running an automatic layout.",
    {
      components: z
        .array(
          z.object({
            id: z.string().optional(),
            type: z.string().min(1),
            position: positionSchema.optional(),
            dimensions: dimensionsSchema.optional(),
            properties: z.record(z.unknown()).optional(),
            visualState: udveVisualStateSchema.optional(),
            zOrder: z.number().optional(),
            groupId: z.string().nullable().optional(),
            metadata: z.record(z.unknown()).optional(),
          }),
        )
        .min(1)
        .describe("List of component instances to create."),
      relationships: z
        .array(
          z.object({
            id: z.string().optional(),
            kind: udveRelationshipKindSchema.optional(),
            sourceId: z.string().min(1),
            targetId: z.string().min(1),
            label: z.string().optional(),
            weight: z.union([z.number(), z.string()]).optional(),
            direction: z.enum(["forward", "backward", "bidirectional", "none"]).optional(),
            curved: z.boolean().optional(),
            visualState: udveVisualStateSchema.optional(),
          }),
        )
        .optional()
        .describe("Optional relationships to create atomically after instantiation."),
      layout: udveLayoutStrategySchema
        .optional()
        .describe("Optional layout algorithm to auto-arrange the created components."),
      origin: positionSchema.optional().describe("Optional layout origin point."),
      rootId: z.string().optional().describe("Optional root component ID for tree/graph layouts."),
      columns: z.number().int().positive().optional().describe("Optional column count for grid/dp_table."),
      overwrite: z.boolean().optional().describe("Replace existing components/relationships with matching IDs."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "update_components",
    "Update UDVE Components",
    "Update properties, visual states, positions, dimensions, groups, or metadata of one or many component instances. Automatically re-anchors connected relationships.",
    {
      updates: z
        .array(
          z.object({
            id: z.string().min(1),
            position: positionSchema.partial().optional(),
            dimensions: dimensionsSchema.optional(),
            properties: z.record(z.unknown()).optional(),
            replaceProperties: z.boolean().optional(),
            visualState: udveVisualStateSchema.optional(),
            zOrder: z.number().optional(),
            groupId: z.string().nullable().optional(),
            metadata: z.record(z.unknown()).optional(),
            expectedVersion: z.number().int().optional(),
          }),
        )
        .min(1)
        .describe("Component patch entries."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "delete_components",
    "Delete UDVE Components",
    "Delete one or more component instances and safely cascade-delete all dependent relationships.",
    {
      ids: z.array(z.string().min(1)).min(1).describe("Component instance IDs to delete."),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "manage_relationships",
    "Manage UDVE Relationships",
    "Create, update, disconnect, or list explicit typed relationships (parent_child, next, previous, pointer, directed_edge, undirected_edge, weighted_edge, bidirectional_edge, curved_edge, dependency, ownership, containment).",
    {
      action: z.enum(["create", "update", "delete", "disconnect", "list"]),
      id: z.string().optional(),
      kind: udveRelationshipKindSchema.optional(),
      sourceId: z.string().optional(),
      targetId: z.string().optional(),
      componentId: z.string().optional(),
      label: z.string().optional(),
      weight: z.union([z.number(), z.string(), z.null()]).optional(),
      direction: z.enum(["forward", "backward", "bidirectional", "none"]).optional(),
      curved: z.boolean().optional(),
      visualState: udveVisualStateSchema.optional(),
      style: z
        .object({
          strokeColor: z.string().optional(),
          strokeWidth: z.number().optional(),
          strokeStyle: z.enum(["solid", "dashed", "dotted"]).optional(),
        })
        .optional(),
      relationships: z.array(z.record(z.unknown())).optional(),
      overwrite: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "apply_visual_state",
    "Apply Visual State / Highlights",
    "Highlight components, relationships, or groups with semantic visual states (current, visited, compared, swapped, pivot, min, max, source, destination, shortest_path, sorted, dp_state, pruned, etc.), or clear all highlights.",
    {
      componentIds: z.array(z.string()).optional(),
      relationshipIds: z.array(z.string()).optional(),
      groupId: z.string().optional(),
      visualState: udveVisualStateSchema.optional(),
      clear: z.boolean().optional().describe("If true, clears highlights on the selected targets or entire canvas."),
      includeRelationships: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "arrange_layout",
    "Arrange UDVE Layout",
    "Run deterministic layout algorithms (horizontal, vertical, grid, dp_table, tree, graph, circular, hierarchical, force_directed, timeline, memory, recursion_tree), align/distribute subsets, or calculate fit-to-view bounds without manual pixel math.",
    {
      strategy: udveLayoutStrategySchema.optional(),
      componentIds: z.array(z.string()).optional(),
      origin: positionSchema.optional(),
      spacingX: z.number().optional(),
      spacingY: z.number().optional(),
      columns: z.number().int().positive().optional(),
      rootId: z.string().optional(),
      radius: z.number().positive().optional(),
      iterations: z.number().int().positive().optional(),
      respectOverrides: z.boolean().optional(),
      overrides: z.record(positionSchema).optional(),
      align: z.enum(["left", "center", "right", "top", "middle", "bottom"]).optional(),
      distribute: z.enum(["horizontal", "vertical"]).optional(),
      fitToViewOnly: z.boolean().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "execute_visual_batch",
    "Execute Atomic Visual Operation Batch",
    "Execute an ordered batch of generic visual operations atomically (rolls back on any failure). Optionally records the batch as a simulation animation step.",
    {
      operations: z
        .array(
          z.object({
            op: z.string().min(1),
            args: z.record(z.unknown()).default({}),
          }),
        )
        .min(1),
      atomic: z.boolean().optional().describe("Rollback entire batch on failure (default true)."),
      recordAnimationStep: z
        .object({
          title: z.string().optional(),
          explanation: z.string().min(1),
          durationMs: z.number().optional(),
          actions: z.array(z.record(z.unknown())).optional(),
        })
        .optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "animate_step",
    "Record / Execute Animation Step",
    "Optionally apply operations and record an animation simulation step with explanation, duration, highlighted IDs, and automatic state diff.",
    {
      title: z.string().optional(),
      explanation: z.string().min(1),
      durationMs: z.number().optional(),
      operations: z
        .array(
          z.object({
            op: z.string().min(1),
            args: z.record(z.unknown()).default({}),
          }),
        )
        .optional(),
      actions: z.array(z.record(z.unknown())).optional(),
      highlightedIds: z.array(z.string()).optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "control_animation",
    "Control Animation Playback",
    "Control animation simulation playback (play, pause, resume, next, previous, reset, goto, set_speed, clear).",
    {
      action: z.enum(["play", "pause", "resume", "next", "previous", "reset", "goto", "set_speed", "clear"]),
      stepIndex: z.number().int().min(0).optional(),
      speed: z.number().positive().max(8).optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "manage_groups",
    "Manage Visual Groups",
    "Create, update, delete, or list logical groups framing related components.",
    {
      action: z.enum(["create", "update", "delete", "list"]),
      id: z.string().optional(),
      label: z.string().optional(),
      memberIds: z.array(z.string()).optional(),
      addMemberIds: z.array(z.string()).optional(),
      removeMemberIds: z.array(z.string()).optional(),
      color: z.string().optional(),
      backgroundColor: z.string().optional(),
      padding: z.number().optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "get_visualization_state",
    "Get UDVE Visualization State",
    "Inspect the complete canonical UDVE state (component instances, relationships, groups, layout metadata, animation state, recent history, user annotations, and current selection).",
    {
      category: udveCategorySchema.optional(),
      type: z.string().optional(),
      groupId: z.string().optional(),
      visualState: udveVisualStateSchema.optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "inspect_component",
    "Inspect UDVE Component",
    "Inspect a single component instance with its connected relationships and schema metadata, or list components matching filters.",
    {
      id: z.string().optional(),
      category: udveCategorySchema.optional(),
      type: z.string().optional(),
      groupId: z.string().optional(),
      visualState: udveVisualStateSchema.optional(),
      ...targetSessionFields,
    },
  );

  registerDsaTool(
    "manage_visualization_session",
    "Manage Visualization Session",
    "Create, initialize (clear canvas for a new simulation), save, restore, reset, list, or close named visualization sessions within a notebook/page.",
    {
      action: z.enum(["create", "init", "save", "restore", "reset", "list", "close"]),
      id: z.string().optional(),
      name: z.string().optional(),
      domain: z.string().optional(),
      metadata: z.record(z.unknown()).optional(),
      ...targetSessionFields,
    },
  );

  // 8. MCP Resources (3 legacy + 5 UDVE discovery/state resources)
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
    "pending-questions",
    "dsa://questions/pending",
    {
      title: "Pending Canvas Questions",
      description:
        "Natural-language questions submitted by the learner from Question objects placed on the DSA Notebook canvas.",
      mimeType: "application/json",
    },
    async () => {
      const questionsResult = await executor.executeTool(
        "get_pending_questions",
        {},
      );
      return {
        contents: [
          {
            uri: "dsa://questions/pending",
            mimeType: "application/json",
            text: JSON.stringify(questionsResult, null, 2),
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
    "udve-component-catalog",
    "udve://components/catalog",
    {
      title: "UDVE Visual Component Catalog",
      description:
        "Summary of all registered visual component categories, types, layout strategies, relationship kinds, and capabilities.",
      mimeType: "application/json",
    },
    async () => {
      const catalog = await executor.executeTool("discover_components", {
        includeSchemas: false,
      });
      return {
        contents: [
          {
            uri: "udve://components/catalog",
            mimeType: "application/json",
            text: JSON.stringify(catalog, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    "udve-component-schemas",
    "udve://components/schemas",
    {
      title: "UDVE Component Property Schemas",
      description:
        "Full property schemas, defaults, required fields, and relationship capabilities for every UDVE visual component.",
      mimeType: "application/json",
    },
    async () => {
      const schemas = await executor.executeTool("discover_components", {
        includeSchemas: true,
      });
      return {
        contents: [
          {
            uri: "udve://components/schemas",
            mimeType: "application/json",
            text: JSON.stringify(schemas, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    "udve-visualization-state",
    "udve://visualization/state",
    {
      title: "Canonical UDVE Visualization State",
      description:
        "Live UDVE components, relationships, groups, layout metadata, animation state, user annotations, and selection.",
      mimeType: "application/json",
    },
    async () => {
      const state = await executor.executeTool("get_visualization_state", {});
      return {
        contents: [
          {
            uri: "udve://visualization/state",
            mimeType: "application/json",
            text: JSON.stringify(state, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    "udve-operation-history",
    "udve://visualization/history",
    {
      title: "UDVE Operation History",
      description: "Recent visual operations and animation steps on the active visualization.",
      mimeType: "application/json",
    },
    async () => {
      const state = await executor.executeTool("get_visualization_state", {});
      return {
        contents: [
          {
            uri: "udve://visualization/history",
            mimeType: "application/json",
            text: JSON.stringify({ recentHistory: state.recentHistory ?? [] }, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    "udve-visualization-sessions",
    "udve://sessions/visualizations",
    {
      title: "UDVE Visualization Sessions",
      description: "Named visualization sessions stored inside the active notebook/page.",
      mimeType: "application/json",
    },
    async () => {
      const sessions = await executor.executeTool("manage_visualization_session", {
        action: "list",
      });
      return {
        contents: [
          {
            uri: "udve://sessions/visualizations",
            mimeType: "application/json",
            text: JSON.stringify(sessions, null, 2),
          },
        ],
      };
    },
  );

  return server;
}
