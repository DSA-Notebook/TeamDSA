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

export function registerStructureTools(registerDsaTool: RegisterDsaToolFn): void {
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
}
