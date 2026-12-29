import { z } from "zod";

import {
  cellSchema as cell,
  comparisonOperandSchema,
  highlightStyleSchema,
  indexSchema as index,
  primitiveValueSchema,
  structureIdSchema as structureId,
  targetSessionFields,
  type RegisterDsaToolFn,
} from "./shared";

export function registerFreeformAndPointerTools(registerDsaTool: RegisterDsaToolFn): void {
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
}
