/**
 * Universal DSA Visualization Engine (UDVE) — Central Visual Component Registry
 *
 * Separates immutable component definitions from mutable instances.
 * Registers all 6 categories (primitives, data, nodes, connections, containers,
 * indicators) covering virtually every DSA domain plus domain-independent primitives.
 */

import {
  UdveError,
  type CreateInstanceInput,
  type Dimensions2D,
  type PropertyFieldSpec,
  type RelationshipKind,
  type VisualComponentCategory,
  type VisualComponentDefinition,
  type VisualComponentInstance,
  type VisualComponentMetadata,
  type VisualStateKind,
} from "./types";

const ALL_VISUAL_STATES: VisualStateKind[] = [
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
];

const CORE_OPS = [
  "create",
  "update",
  "move",
  "resize",
  "duplicate",
  "delete",
  "set_visual_state",
  "highlight",
  "group",
];

interface ComponentSpecConfig {
  type: string;
  category: VisualComponentCategory;
  displayName: string;
  description: string;
  defaultDimensions: Dimensions2D;
  defaultProperties?: Record<string, unknown>;
  propertySchema?: Record<string, PropertyFieldSpec>;
  supportedOperations?: string[];
  canBeSource?: boolean;
  canBeTarget?: boolean;
  canContain?: boolean;
  recommendedRelationships?: RelationshipKind[];
  tags?: string[];
  version?: string;
}

const COMMON_STYLE_SCHEMA: Record<string, PropertyFieldSpec> = {
  label: { type: "string", description: "Primary text label." },
  strokeColor: { type: "color", description: "Optional border/stroke hex color." },
  backgroundColor: { type: "color", description: "Optional fill hex color." },
  note: { type: "string", description: "Optional secondary annotation or sub-label." },
};

function matchesFieldType(value: unknown, spec: PropertyFieldSpec): boolean {
  if (value === undefined) return !spec.required;
  switch (spec.type) {
    case "string":
    case "color":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "boolean":
      return typeof value === "boolean";
    case "array":
      return Array.isArray(value);
    case "object":
      return value !== null && typeof value === "object" && !Array.isArray(value);
    case "enum":
      return spec.enumValues ? spec.enumValues.includes(value as string | number | boolean) : true;
    case "any":
      return true;
  }
}

function buildDefinition(cfg: ComponentSpecConfig): VisualComponentDefinition {
  const version = cfg.version ?? "1.0.0";
  const propertySchema: Record<string, PropertyFieldSpec> = {
    ...COMMON_STYLE_SCHEMA,
    ...(cfg.propertySchema ?? {}),
  };
  const defaultProperties: Record<string, unknown> = {
    ...(cfg.defaultProperties ?? {}),
  };
  const requiredProperties = Object.entries(propertySchema)
    .filter(([, spec]) => Boolean(spec.required))
    .map(([key]) => key);

  const supportedOperations = cfg.supportedOperations ?? [
    ...CORE_OPS,
    ...(cfg.canBeSource !== false || cfg.canBeTarget !== false ? ["connect"] : []),
    ...(cfg.canContain ? ["add_child", "arrange_children"] : []),
  ];

  const metadata: VisualComponentMetadata = {
    type: cfg.type,
    category: cfg.category,
    version,
    displayName: cfg.displayName,
    description: cfg.description,
    defaultDimensions: { ...cfg.defaultDimensions },
    defaultProperties: { ...defaultProperties },
    requiredProperties,
    propertySchema,
    supportedOperations,
    supportedVisualStates: ALL_VISUAL_STATES,
    relationshipCapabilities: {
      canBeSource: cfg.canBeSource ?? true,
      canBeTarget: cfg.canBeTarget ?? true,
      canContain: cfg.canContain ?? false,
      recommendedRelationships: cfg.recommendedRelationships ?? ["directed_edge"],
    },
    tags: cfg.tags ?? [cfg.category],
  };

  return {
    type: cfg.type,
    category: cfg.category,
    version,
    defaultProperties,
    supportedOperations,
    validate(properties: unknown): { valid: boolean; errors: string[] } {
      if (properties === undefined || properties === null) {
        if (requiredProperties.length === 0) return { valid: true, errors: [] };
        return {
          valid: false,
          errors: requiredProperties.map((k) => `Missing required property '${k}'.`),
        };
      }
      if (typeof properties !== "object" || Array.isArray(properties)) {
        return { valid: false, errors: ["Properties must be a JSON object."] };
      }
      const obj = properties as Record<string, unknown>;
      const errors: string[] = [];
      for (const reqKey of requiredProperties) {
        if (obj[reqKey] === undefined || obj[reqKey] === null || obj[reqKey] === "") {
          errors.push(`Missing required property '${reqKey}' for component '${cfg.type}'.`);
        }
      }
      for (const [key, value] of Object.entries(obj)) {
        const spec = propertySchema[key];
        if (!spec) {
          // Allow extensible metadata keys cleanly without breaking generic composition
          continue;
        }
        if (!matchesFieldType(value, spec)) {
          errors.push(
            `Property '${key}' on '${cfg.type}' expected type '${spec.type}', got '${typeof value}'.`,
          );
        }
      }
      return { valid: errors.length === 0, errors };
    },
    create(
      input: CreateInstanceInput,
      resolvedId: string,
      zOrder: number,
    ): VisualComponentInstance {
      const mergedProps: Record<string, unknown> = {
        ...JSON.parse(JSON.stringify(defaultProperties)),
        ...(input.properties
          ? (JSON.parse(JSON.stringify(input.properties)) as Record<string, unknown>)
          : {}),
      };
      const validation = this.validate(mergedProps);
      if (!validation.valid) {
        throw new UdveError(
          "INVALID_COMPONENT_PROPERTIES",
          `Invalid properties for component '${cfg.type}': ${validation.errors.join(" ")}`,
          { type: cfg.type, errors: validation.errors },
        );
      }

      const now = Date.now();
      return {
        id: resolvedId,
        type: cfg.type,
        category: cfg.category,
        position: {
          x: input.position?.x ?? 200,
          y: input.position?.y ?? 200,
        },
        dimensions: {
          width: Math.max(8, input.dimensions?.width ?? cfg.defaultDimensions.width),
          height: Math.max(8, input.dimensions?.height ?? cfg.defaultDimensions.height),
        },
        properties: mergedProps,
        visualState: input.visualState ?? "default",
        zOrder: input.zOrder ?? zOrder,
        groupId: input.groupId ?? null,
        version: 1,
        metadata: input.metadata
          ? (JSON.parse(JSON.stringify(input.metadata)) as Record<string, unknown>)
          : {},
        createdAt: now,
        updatedAt: now,
      };
    },
    getMetadata(): VisualComponentMetadata {
      return JSON.parse(JSON.stringify(metadata)) as VisualComponentMetadata;
    },
  };
}

// ============================================================================
// Built-In Universal Component Definitions (6 Categories, 86 Components)
// ============================================================================

const BUILT_IN_SPECS: ComponentSpecConfig[] = [
  // ---- 1. Fundamental Visual Primitives (23) ----
  { type: "rectangle", category: "primitive", displayName: "Rectangle", description: "Basic rectangular shape.", defaultDimensions: { width: 120, height: 64 } },
  { type: "rounded_rectangle", category: "primitive", displayName: "Rounded Rectangle", description: "Rounded rectangular shape for cards and states.", defaultDimensions: { width: 132, height: 64 } },
  { type: "circle", category: "primitive", displayName: "Circle", description: "Circular shape for vertices and tokens.", defaultDimensions: { width: 64, height: 64 } },
  { type: "ellipse", category: "primitive", displayName: "Ellipse", description: "Elliptical shape for states or labels.", defaultDimensions: { width: 112, height: 64 } },
  { type: "line", category: "primitive", displayName: "Line", description: "Straight divider or connector line.", defaultDimensions: { width: 140, height: 12 }, propertySchema: { orientation: { type: "enum", enumValues: ["horizontal", "vertical", "diagonal"], description: "Line orientation." } } },
  { type: "arrow", category: "primitive", displayName: "Arrow", description: "Directed arrow indicator.", defaultDimensions: { width: 100, height: 24 }, propertySchema: { direction: { type: "enum", enumValues: ["right", "left", "up", "down"], description: "Arrow direction." } } },
  { type: "curved_arrow", category: "primitive", displayName: "Curved Arrow", description: "Curved directional arrow.", defaultDimensions: { width: 120, height: 48 } },
  { type: "connector", category: "primitive", displayName: "Connector", description: "Standalone visual connector stub.", defaultDimensions: { width: 96, height: 20 } },
  { type: "text_label", category: "primitive", displayName: "Text Label", description: "Plain text heading or caption.", defaultDimensions: { width: 140, height: 32 }, defaultProperties: { text: "Label", fontSize: 16 }, propertySchema: { text: { type: "string", description: "Text content." }, fontSize: { type: "number", description: "Font size in pixels." } } },
  { type: "number_label", category: "primitive", displayName: "Number Label", description: "Monospace numeric display.", defaultDimensions: { width: 56, height: 30 }, defaultProperties: { value: 0 }, propertySchema: { value: { type: "any", description: "Displayed number or symbol." } } },
  { type: "container", category: "primitive", displayName: "Container", description: "Generic framing box containing related elements.", defaultDimensions: { width: 320, height: 180 }, canContain: true, recommendedRelationships: ["containment"] },
  { type: "grid", category: "primitive", displayName: "Grid", description: "2D rectangular grid primitive.", defaultDimensions: { width: 280, height: 180 }, canContain: true, defaultProperties: { rows: 3, cols: 4, values: [] }, propertySchema: { rows: { type: "number", description: "Number of rows." }, cols: { type: "number", description: "Number of columns." }, values: { type: "array", description: "Optional 2D cell values." } } },
  { type: "cell", category: "primitive", displayName: "Cell", description: "Single atomic rectangular cell.", defaultDimensions: { width: 64, height: 56 }, defaultProperties: { value: "" }, propertySchema: { value: { type: "any", description: "Cell value." } } },
  { type: "badge", category: "primitive", displayName: "Badge", description: "Compact pill badge for status or metadata.", defaultDimensions: { width: 76, height: 26 }, defaultProperties: { text: "tag" }, propertySchema: { text: { type: "string", description: "Badge text." } } },
  { type: "boundary", category: "primitive", displayName: "Boundary", description: "Dashed bounding region for partitions or windows.", defaultDimensions: { width: 220, height: 96 }, canContain: true, defaultProperties: { label: "region" } },
  { type: "bracket", category: "primitive", displayName: "Bracket", description: "Spanning bracket marking a subarray or range.", defaultDimensions: { width: 180, height: 28 }, defaultProperties: { label: "range" } },
  { type: "divider", category: "primitive", displayName: "Divider", description: "Visual section separator.", defaultDimensions: { width: 240, height: 8 }, defaultProperties: { orientation: "horizontal" } },
  { type: "highlight", category: "primitive", displayName: "Highlight", description: "Translucent emphasis box overlay.", defaultDimensions: { width: 96, height: 72 }, defaultProperties: { label: "" } },
  { type: "annotation", category: "primitive", displayName: "Annotation", description: "Sticky note or explanatory callout box.", defaultDimensions: { width: 200, height: 72 }, defaultProperties: { text: "Note" }, propertySchema: { text: { type: "string", description: "Annotation text." } } },
  { type: "pointer", category: "primitive", displayName: "Pointer", description: "Labeled directional pointer arrow.", defaultDimensions: { width: 48, height: 56 }, defaultProperties: { name: "p", placement: "above" }, propertySchema: { name: { type: "string", description: "Pointer label." }, placement: { type: "enum", enumValues: ["above", "below", "left", "right"], description: "Pointer orientation." } }, recommendedRelationships: ["pointer"] },
  { type: "marker", category: "primitive", displayName: "Marker", description: "Small diamond/pin marker highlighting a spot.", defaultDimensions: { width: 28, height: 28 }, defaultProperties: { label: "!" } },
  { type: "group", category: "primitive", displayName: "Group", description: "Logical grouping frame.", defaultDimensions: { width: 280, height: 160 }, canContain: true, recommendedRelationships: ["containment"] },
  { type: "region", category: "primitive", displayName: "Region", description: "Named visual zone (e.g. Sorted, Unsorted, Heap).", defaultDimensions: { width: 260, height: 120 }, canContain: true, defaultProperties: { label: "Sorted Region" } },

  // ---- 2. Data Components (12) ----
  { type: "array_cell", category: "data", displayName: "Array Cell", description: "Indexed value cell for arrays.", defaultDimensions: { width: 64, height: 64 }, defaultProperties: { value: 0, index: 0 }, propertySchema: { value: { type: "any", description: "Element value." }, index: { type: "number", description: "Zero-based index." } }, tags: ["data", "array", "sorting", "searching"] },
  { type: "string_char", category: "data", displayName: "String Character", description: "Single indexed character cell for string algorithms.", defaultDimensions: { width: 52, height: 56 }, defaultProperties: { char: "a", index: 0 }, propertySchema: { char: { type: "string", description: "Character value." }, index: { type: "number", description: "Zero-based index." } }, tags: ["data", "string", "pattern-matching"] },
  { type: "matrix_cell", category: "data", displayName: "Matrix Cell", description: "2D cell tagged with row and column coordinates.", defaultDimensions: { width: 60, height: 54 }, defaultProperties: { value: 0, row: 0, col: 0 }, propertySchema: { value: { type: "any", description: "Cell value." }, row: { type: "number", description: "Row index." }, col: { type: "number", description: "Column index." } }, tags: ["data", "matrix", "dp", "grid"] },
  { type: "memory_cell", category: "data", displayName: "Memory Cell", description: "Memory slot displaying address and stored value.", defaultDimensions: { width: 128, height: 54 }, defaultProperties: { address: "0x100", value: 0, segment: "stack" }, propertySchema: { address: { type: "string", description: "Memory address." }, value: { type: "any", description: "Stored value." }, segment: { type: "enum", enumValues: ["stack", "heap", "static", "data"], description: "Memory segment." } }, recommendedRelationships: ["pointer", "ownership"], tags: ["data", "memory", "pointers"] },
  { type: "variable", category: "data", displayName: "Variable", description: "Named variable card showing identifier and value.", defaultDimensions: { width: 152, height: 56 }, defaultProperties: { name: "x", value: 0 }, propertySchema: { name: { type: "string", description: "Variable identifier." }, value: { type: "any", description: "Current value." } }, tags: ["data", "variables"] },
  { type: "data_pointer", category: "data", displayName: "Data Pointer", description: "Named pointer/double-pointer variable referencing another component.", defaultDimensions: { width: 110, height: 50 }, defaultProperties: { name: "ptr", level: 1, targetLabel: "" }, propertySchema: { name: { type: "string", description: "Pointer name." }, level: { type: "number", description: "Indirection level (1=*, 2=**)." }, targetLabel: { type: "string", description: "Target display text." } }, recommendedRelationships: ["pointer"], tags: ["data", "pointers", "memory"] },
  { type: "reference", category: "data", displayName: "Reference", description: "Semantic reference alias pointing to an object.", defaultDimensions: { width: 110, height: 44 }, defaultProperties: { name: "ref" }, recommendedRelationships: ["pointer", "ownership"], tags: ["data", "pointers"] },
  { type: "index_label", category: "data", displayName: "Index Label", description: "Compact index marker label (e.g. [0], i=2).", defaultDimensions: { width: 44, height: 22 }, defaultProperties: { text: "0" }, propertySchema: { text: { type: "string", description: "Index text." } }, tags: ["data", "array"] },
  { type: "range_boundary", category: "data", displayName: "Range Boundary", description: "Highlights an inclusive/exclusive [L, R] window or search range.", defaultDimensions: { width: 196, height: 34 }, defaultProperties: { label: "[low, high]" }, propertySchema: { left: { type: "number", description: "Start index." }, right: { type: "number", description: "End index." } }, tags: ["data", "binary-search", "sliding-window", "two-pointers"] },
  { type: "key_value_pair", category: "data", displayName: "Key-Value Pair", description: "Split key/value entry for hash tables, maps, and memoization.", defaultDimensions: { width: 156, height: 48 }, defaultProperties: { key: "k", value: "v" }, propertySchema: { key: { type: "any", description: "Entry key." }, value: { type: "any", description: "Entry value." } }, tags: ["data", "hash-table", "dp", "memoization"] },
  { type: "table_cell", category: "data", displayName: "Table Cell", description: "Generic cell for DP/lookup/truth tables.", defaultDimensions: { width: 68, height: 48 }, defaultProperties: { value: "", header: false }, propertySchema: { value: { type: "any", description: "Cell content." }, header: { type: "boolean", description: "Whether styled as header cell." } }, tags: ["data", "dp", "table"] },
  { type: "address_label", category: "data", displayName: "Address Label", description: "Monospace hex memory address badge.", defaultDimensions: { width: 76, height: 24 }, defaultProperties: { address: "0x00" }, propertySchema: { address: { type: "string", description: "Hex address string." } }, tags: ["data", "memory"] },

  // ---- 3. Node Components (11) ----
  { type: "basic_node", category: "node", displayName: "Basic Node", description: "Generic reusable node for any structure or flow.", defaultDimensions: { width: 76, height: 64 }, defaultProperties: { value: "N" }, propertySchema: { value: { type: "any", description: "Primary node value." }, subLabel: { type: "string", description: "Optional sub-label." } }, recommendedRelationships: ["directed_edge", "undirected_edge"] },
  { type: "linked_list_node", category: "node", displayName: "Linked List Node", description: "Singly linked list node with data and next pointer slot.", defaultDimensions: { width: 108, height: 56 }, defaultProperties: { value: 10, nextLabel: "•" }, propertySchema: { value: { type: "any", description: "Node data value." }, nextLabel: { type: "string", description: "Next slot text (e.g. 'null' or '•')." }, badge: { type: "string", description: "Optional badge (HEAD/TAIL)." } }, recommendedRelationships: ["next", "pointer"], tags: ["node", "linked-list"] },
  { type: "doubly_linked_list_node", category: "node", displayName: "Doubly Linked Node", description: "Doubly linked list node with prev, data, and next slots.", defaultDimensions: { width: 136, height: 56 }, defaultProperties: { value: 10, prevLabel: "•", nextLabel: "•" }, propertySchema: { value: { type: "any", description: "Node data value." }, prevLabel: { type: "string", description: "Previous pointer slot." }, nextLabel: { type: "string", description: "Next pointer slot." } }, recommendedRelationships: ["next", "previous", "pointer"], tags: ["node", "linked-list"] },
  { type: "tree_node", category: "node", displayName: "Tree Node", description: "Circular tree node supporting height, balance factor, and color (AVL/RBT).", defaultDimensions: { width: 68, height: 68 }, defaultProperties: { value: 10 }, propertySchema: { value: { type: "any", description: "Node key/value." }, height: { type: "number", description: "Optional subtree height." }, balanceFactor: { type: "number", description: "Optional AVL balance factor." }, badge: { type: "string", description: "Optional node badge." }, nodeColor: { type: "enum", enumValues: ["red", "black", "neutral"], description: "Optional Red-Black color." } }, recommendedRelationships: ["parent_child"], tags: ["node", "tree", "bst", "avl", "red-black", "segment-tree"] },
  { type: "graph_node", category: "node", displayName: "Graph Node", description: "Graph vertex displaying label and optional distance/cost value.", defaultDimensions: { width: 68, height: 68 }, defaultProperties: { label: "A" }, propertySchema: { label: { type: "string", description: "Vertex label." }, value: { type: "any", description: "Secondary metric (e.g. distance, in-degree)." }, distance: { type: "any", description: "Optional shortest path distance." } }, recommendedRelationships: ["directed_edge", "undirected_edge", "weighted_edge"], tags: ["node", "graph", "dijkstra", "bfs", "dfs", "flow"] },
  { type: "trie_node", category: "node", displayName: "Trie Node", description: "Prefix tree node indicating character and end-of-word marker.", defaultDimensions: { width: 62, height: 62 }, defaultProperties: { char: "a", isEnd: false }, propertySchema: { char: { type: "string", description: "Character label." }, isEnd: { type: "boolean", description: "End-of-word flag." } }, recommendedRelationships: ["parent_child"], tags: ["node", "trie", "string"] },
  { type: "expression_node", category: "node", displayName: "Expression Node", description: "AST/expression tree operator or operand node.", defaultDimensions: { width: 66, height: 66 }, defaultProperties: { value: "+", isOperator: true }, propertySchema: { value: { type: "any", description: "Operator or operand." }, isOperator: { type: "boolean", description: "True if operator node." } }, recommendedRelationships: ["parent_child"], tags: ["node", "tree", "expression"] },
  { type: "heap_node", category: "node", displayName: "Heap Node", description: "Heap tree node with value and backing array index badge.", defaultDimensions: { width: 68, height: 68 }, defaultProperties: { value: 10 }, propertySchema: { value: { type: "any", description: "Heap key." }, index: { type: "number", description: "Corresponding heap array index." } }, recommendedRelationships: ["parent_child"], tags: ["node", "heap", "priority-queue"] },
  { type: "decision_node", category: "node", displayName: "Decision Node", description: "Diamond decision/branch node for recursion, backtracking, or flowcharts.", defaultDimensions: { width: 112, height: 76 }, defaultProperties: { label: "x < y?" }, propertySchema: { condition: { type: "string", description: "Decision condition." } }, recommendedRelationships: ["directed_edge", "parent_child"], tags: ["node", "backtracking", "decision-tree", "flowchart"] },
  { type: "recursion_node", category: "node", displayName: "Recursion Node", description: "Recursion tree node showing function call and return value.", defaultDimensions: { width: 124, height: 58 }, defaultProperties: { call: "f(n)", returnValue: undefined, depth: 0 }, propertySchema: { call: { type: "string", description: "Function call expression." }, returnValue: { type: "any", description: "Returned value." }, depth: { type: "number", description: "Recursion depth." }, pruned: { type: "boolean", description: "Whether branch is pruned." } }, recommendedRelationships: ["parent_child", "dependency"], tags: ["node", "recursion", "backtracking", "dp"] },
  { type: "call_stack_frame", category: "node", displayName: "Call Stack Frame", description: "Function activation record showing signature, locals, and return.", defaultDimensions: { width: 220, height: 64 }, defaultProperties: { label: "fn()", locals: "", returnValue: undefined }, propertySchema: { label: { type: "string", description: "Function call signature." }, locals: { type: "string", description: "Formatted local variables." }, returnValue: { type: "any", description: "Computed return value." }, depth: { type: "number", description: "Stack depth." } }, recommendedRelationships: ["dependency", "next"], tags: ["node", "recursion", "call-stack"] },

  // ---- 4. Connection Components (10) ----
  { type: "directed_edge", category: "connection", displayName: "Directed Edge", description: "One-way arrow connection descriptor.", defaultDimensions: { width: 120, height: 24 }, recommendedRelationships: ["directed_edge"] },
  { type: "undirected_edge", category: "connection", displayName: "Undirected Edge", description: "Non-directional edge descriptor.", defaultDimensions: { width: 120, height: 24 }, recommendedRelationships: ["undirected_edge"] },
  { type: "curved_edge", category: "connection", displayName: "Curved Edge", description: "Curved connection for cycles or self-loops.", defaultDimensions: { width: 120, height: 48 }, recommendedRelationships: ["curved_edge"] },
  { type: "pointer_connection", category: "connection", displayName: "Pointer Connection", description: "Dashed/solid pointer arrow.", defaultDimensions: { width: 110, height: 24 }, recommendedRelationships: ["pointer"] },
  { type: "parent_child_connection", category: "connection", displayName: "Parent-Child Edge", description: "Tree hierarchy edge.", defaultDimensions: { width: 100, height: 40 }, recommendedRelationships: ["parent_child"] },
  { type: "next_connection", category: "connection", displayName: "Next Connection", description: "Linked list next reference.", defaultDimensions: { width: 80, height: 20 }, recommendedRelationships: ["next"] },
  { type: "previous_connection", category: "connection", displayName: "Previous Connection", description: "Doubly linked list previous reference.", defaultDimensions: { width: 80, height: 20 }, recommendedRelationships: ["previous"] },
  { type: "dependency_arrow", category: "connection", displayName: "Dependency Arrow", description: "DP or task dependency connector.", defaultDimensions: { width: 110, height: 24 }, recommendedRelationships: ["dependency"] },
  { type: "weighted_edge", category: "connection", displayName: "Weighted Edge", description: "Graph edge carrying weight/capacity/flow badge.", defaultDimensions: { width: 130, height: 28 }, defaultProperties: { weight: 1 }, propertySchema: { weight: { type: "any", description: "Edge weight or flow/capacity." } }, recommendedRelationships: ["weighted_edge"] },
  { type: "bidirectional_edge", category: "connection", displayName: "Bidirectional Edge", description: "Two-way arrow connection.", defaultDimensions: { width: 120, height: 24 }, recommendedRelationships: ["bidirectional_edge"] },

  // ---- 5. Container Components (12) ----
  { type: "array_container", category: "container", displayName: "Array Container", description: "Structured indexed array container holding ordered values.", defaultDimensions: { width: 320, height: 92 }, canContain: true, defaultProperties: { label: "array", values: [] }, propertySchema: { values: { type: "array", description: "Ordered values rendered inside the container." }, showIndices: { type: "boolean", description: "Whether to show index labels." } }, recommendedRelationships: ["containment", "pointer"], tags: ["container", "array"] },
  { type: "stack_container", category: "container", displayName: "Stack Container", description: "LIFO vertical stack container with top indicator and optional capacity.", defaultDimensions: { width: 148, height: 250 }, canContain: true, defaultProperties: { label: "Stack", items: [], capacity: undefined, showTop: true }, propertySchema: { items: { type: "array", description: "Stack elements (bottom → top)." }, capacity: { type: "number", description: "Optional maximum capacity." }, showTop: { type: "boolean", description: "Show TOP indicator." }, overflow: { type: "boolean", description: "Highlight overflow." }, underflow: { type: "boolean", description: "Highlight underflow." } }, recommendedRelationships: ["containment", "pointer"], tags: ["container", "stack", "monotonic-stack"] },
  { type: "queue_container", category: "container", displayName: "Queue Container", description: "FIFO horizontal queue container with FRONT and REAR indicators.", defaultDimensions: { width: 340, height: 108 }, canContain: true, defaultProperties: { label: "Queue", items: [], capacity: undefined }, propertySchema: { items: { type: "array", description: "Queue items (front → rear)." }, capacity: { type: "number", description: "Optional max capacity." } }, recommendedRelationships: ["containment", "pointer"], tags: ["container", "queue", "bfs"] },
  { type: "deque_container", category: "container", displayName: "Deque Container", description: "Double-ended queue container supporting front and rear operations.", defaultDimensions: { width: 340, height: 108 }, canContain: true, defaultProperties: { label: "Deque", items: [] }, propertySchema: { items: { type: "array", description: "Deque items (front → back)." } }, recommendedRelationships: ["containment"], tags: ["container", "deque", "monotonic-queue"] },
  { type: "grid_container", category: "container", displayName: "Grid Container", description: "2D grid container with optional row/col headers.", defaultDimensions: { width: 300, height: 220 }, canContain: true, defaultProperties: { label: "Grid", rows: 3, cols: 3, values: [] }, propertySchema: { rows: { type: "number", description: "Rows." }, cols: { type: "number", description: "Columns." }, values: { type: "array", description: "2D array of values." }, rowHeaders: { type: "array", description: "Optional row labels." }, colHeaders: { type: "array", description: "Optional column labels." } }, recommendedRelationships: ["containment", "dependency"], tags: ["container", "grid"] },
  { type: "matrix_container", category: "container", displayName: "Matrix Container", description: "2D mathematical/adjacency matrix with bracket styling.", defaultDimensions: { width: 280, height: 200 }, canContain: true, defaultProperties: { label: "Matrix", values: [] }, propertySchema: { values: { type: "array", description: "2D matrix values." }, rowHeaders: { type: "array", description: "Optional row headers." }, colHeaders: { type: "array", description: "Optional column headers." } }, tags: ["container", "matrix", "graph"] },
  { type: "dp_table", category: "container", displayName: "DP Table", description: "Dynamic programming tabulation grid with headers and highlighted states.", defaultDimensions: { width: 340, height: 220 }, canContain: true, defaultProperties: { label: "dp", rows: 3, cols: 4, values: [], activeCells: [], baseCaseCells: [] }, propertySchema: { rows: { type: "number", description: "Row count." }, cols: { type: "number", description: "Column count." }, values: { type: "array", description: "1D or 2D array of DP values." }, rowHeaders: { type: "array", description: "Row headers." }, colHeaders: { type: "array", description: "Column headers." }, activeCells: { type: "array", description: "Array of [r, c] active coords." }, baseCaseCells: { type: "array", description: "Array of [r, c] base case coords." } }, recommendedRelationships: ["dependency", "containment"], tags: ["container", "dp", "memoization", "tabulation"] },
  { type: "memory_layout", category: "container", displayName: "Memory Layout", description: "Stack/Heap memory region panel.", defaultDimensions: { width: 240, height: 240 }, canContain: true, defaultProperties: { label: "Heap Memory", segment: "heap" }, propertySchema: { segment: { type: "enum", enumValues: ["stack", "heap", "static", "data"], description: "Memory segment type." } }, recommendedRelationships: ["containment", "ownership"], tags: ["container", "memory"] },
  { type: "priority_queue_container", category: "container", displayName: "Priority Queue", description: "Ordered priority queue / min-max heap container.", defaultDimensions: { width: 320, height: 108 }, canContain: true, defaultProperties: { label: "Priority Queue", items: [], order: "min" }, propertySchema: { items: { type: "array", description: "Queued items." }, order: { type: "enum", enumValues: ["min", "max"], description: "Priority ordering." } }, tags: ["container", "heap", "dijkstra"] },
  { type: "hash_table_container", category: "container", displayName: "Hash Table", description: "Bucketed hash table container.", defaultDimensions: { width: 280, height: 240 }, canContain: true, defaultProperties: { label: "Hash Table", buckets: [] }, propertySchema: { buckets: { type: "array", description: "Array of bucket arrays or key-value entries." } }, tags: ["container", "hash-table"] },
  { type: "recursion_stack", category: "container", displayName: "Recursion Stack", description: "Vertical recursion frame stack container.", defaultDimensions: { width: 240, height: 260 }, canContain: true, defaultProperties: { label: "Recursion Stack", frames: [] }, propertySchema: { frames: { type: "array", description: "Ordered frame labels (bottom → top)." } }, tags: ["container", "recursion"] },
  { type: "call_stack", category: "container", displayName: "Call Stack", description: "Function call stack container holding activation frames.", defaultDimensions: { width: 240, height: 260 }, canContain: true, defaultProperties: { label: "Call Stack", frames: [] }, propertySchema: { frames: { type: "array", description: "Ordered call frames (bottom → top)." } }, tags: ["container", "recursion", "execution"] },

  // ---- 6. Execution Indicators (18) ----
  { type: "current_indicator", category: "indicator", displayName: "Current Indicator", description: "Highlights the currently inspected element.", defaultDimensions: { width: 92, height: 28 }, defaultProperties: { label: "CURRENT" } },
  { type: "visited_indicator", category: "indicator", displayName: "Visited Indicator", description: "Marks an element or vertex as visited.", defaultDimensions: { width: 84, height: 28 }, defaultProperties: { label: "VISITED" } },
  { type: "unvisited_indicator", category: "indicator", displayName: "Unvisited Indicator", description: "Marks an element as unvisited.", defaultDimensions: { width: 96, height: 28 }, defaultProperties: { label: "UNVISITED" } },
  { type: "active_indicator", category: "indicator", displayName: "Active Indicator", description: "Marks an active operation target.", defaultDimensions: { width: 82, height: 28 }, defaultProperties: { label: "ACTIVE" } },
  { type: "compared_indicator", category: "indicator", displayName: "Compared Indicator", description: "Marks elements being compared.", defaultDimensions: { width: 96, height: 28 }, defaultProperties: { label: "COMPARE" } },
  { type: "swapped_indicator", category: "indicator", displayName: "Swapped Indicator", description: "Marks recently swapped elements.", defaultDimensions: { width: 88, height: 28 }, defaultProperties: { label: "SWAP" } },
  { type: "selected_indicator", category: "indicator", displayName: "Selected Indicator", description: "Marks a selected element.", defaultDimensions: { width: 92, height: 28 }, defaultProperties: { label: "SELECTED" } },
  { type: "sorted_region", category: "indicator", displayName: "Sorted Region", description: "Marks a sorted subarray region.", defaultDimensions: { width: 180, height: 30 }, defaultProperties: { label: "SORTED" } },
  { type: "search_boundary", category: "indicator", displayName: "Search Boundary", description: "Marks active search bounds [L..R].", defaultDimensions: { width: 180, height: 30 }, defaultProperties: { label: "SEARCH RANGE" } },
  { type: "pivot_indicator", category: "indicator", displayName: "Pivot Indicator", description: "Marks the quicksort/partition pivot.", defaultDimensions: { width: 76, height: 28 }, defaultProperties: { label: "PIVOT" } },
  { type: "min_indicator", category: "indicator", displayName: "Min Indicator", description: "Marks the current minimum element.", defaultDimensions: { width: 68, height: 28 }, defaultProperties: { label: "MIN" } },
  { type: "max_indicator", category: "indicator", displayName: "Max Indicator", description: "Marks the current maximum element.", defaultDimensions: { width: 68, height: 28 }, defaultProperties: { label: "MAX" } },
  { type: "source_indicator", category: "indicator", displayName: "Source Indicator", description: "Marks the graph/flow source vertex.", defaultDimensions: { width: 84, height: 28 }, defaultProperties: { label: "SOURCE" } },
  { type: "destination_indicator", category: "indicator", displayName: "Destination Indicator", description: "Marks the graph/flow target/sink vertex.", defaultDimensions: { width: 108, height: 28 }, defaultProperties: { label: "DEST" } },
  { type: "shortest_path_indicator", category: "indicator", displayName: "Shortest Path", description: "Marks shortest-path highlight badge.", defaultDimensions: { width: 120, height: 28 }, defaultProperties: { label: "SHORTEST PATH" } },
  { type: "recursion_level_indicator", category: "indicator", displayName: "Recursion Level", description: "Indicates active recursion depth.", defaultDimensions: { width: 104, height: 28 }, defaultProperties: { label: "DEPTH 0" } },
  { type: "dp_state_indicator", category: "indicator", displayName: "DP State Indicator", description: "Marks active DP recurrence state.", defaultDimensions: { width: 100, height: 28 }, defaultProperties: { label: "dp[i][j]" } },
  { type: "dependency_state_indicator", category: "indicator", displayName: "Dependency State", description: "Marks prerequisite/dependency status.", defaultDimensions: { width: 112, height: 28 }, defaultProperties: { label: "DEPENDS ON" } },
];

// ============================================================================
// Central Visual Component Registry
// ============================================================================

export class VisualComponentRegistry {
  private definitions = new Map<string, VisualComponentDefinition>();

  constructor(registerBuiltIns = true) {
    if (registerBuiltIns) {
      for (const spec of BUILT_IN_SPECS) {
        this.register(buildDefinition(spec));
      }
    }
  }

  public register(definition: VisualComponentDefinition): void {
    const key = definition.type.trim();
    if (!key) {
      throw new UdveError("INVALID_COMPONENT_TYPE", "Component type must be non-empty.");
    }
    this.definitions.set(key, definition);
  }

  public has(type: string): boolean {
    return this.definitions.has(type);
  }

  public get(type: string): VisualComponentDefinition {
    const def = this.definitions.get(type);
    if (!def) {
      throw new UdveError(
        "COMPONENT_TYPE_NOT_FOUND",
        `Unknown visual component type '${type}'. Call discover_components to list available types.`,
        {
          type,
          availableCategories: this.listCategories(),
        },
      );
    }
    return def;
  }

  public listCategories(): VisualComponentCategory[] {
    const set = new Set<VisualComponentCategory>();
    for (const def of this.definitions.values()) {
      set.add(def.category);
    }
    return Array.from(set);
  }

  public listDefinitions(filter?: {
    category?: VisualComponentCategory;
    tag?: string;
  }): VisualComponentMetadata[] {
    const all = Array.from(this.definitions.values()).map((d) => d.getMetadata());
    return all.filter((meta) => {
      if (filter?.category && meta.category !== filter.category) return false;
      if (filter?.tag && !meta.tags.includes(filter.tag)) return false;
      return true;
    });
  }

  public validateProperties(
    type: string,
    properties: unknown,
  ): { valid: boolean; errors: string[] } {
    return this.get(type).validate(properties);
  }

  public createInstance(
    input: CreateInstanceInput,
    resolvedId: string,
    zOrder = 1,
  ): VisualComponentInstance {
    return this.get(input.type).create(input, resolvedId, zOrder);
  }

  public getCatalogSummary(filter?: {
    category?: VisualComponentCategory;
    type?: string;
    includeSchemas?: boolean;
  }): {
    totalComponents: number;
    categories: Array<{
      category: VisualComponentCategory;
      count: number;
      types: string[];
    }>;
    components: Array<Partial<VisualComponentMetadata>>;
    capabilities: {
      relationshipKinds: RelationshipKind[];
      visualStates: VisualStateKind[];
      layoutStrategies: string[];
      animationActions: string[];
    };
  } {
    const allMeta = this.listDefinitions(
      filter?.category ? { category: filter.category } : undefined,
    );
    const filtered = filter?.type
      ? allMeta.filter((m) => m.type === filter.type)
      : allMeta;

    const categoryMap = new Map<VisualComponentCategory, string[]>();
    for (const meta of allMeta) {
      const list = categoryMap.get(meta.category) ?? [];
      list.push(meta.type);
      categoryMap.set(meta.category, list);
    }

    const categories = Array.from(categoryMap.entries()).map(([category, types]) => ({
      category,
      count: types.length,
      types,
    }));

    const includeSchemas = filter?.includeSchemas !== false;
    const components = filtered.map((m) =>
      includeSchemas
        ? m
        : {
            type: m.type,
            category: m.category,
            displayName: m.displayName,
            description: m.description,
            defaultDimensions: m.defaultDimensions,
            supportedOperations: m.supportedOperations,
          },
    );

    return {
      totalComponents: this.definitions.size,
      categories,
      components,
      capabilities: {
        relationshipKinds: [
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
        ],
        visualStates: ALL_VISUAL_STATES,
        layoutStrategies: [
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
        ],
        animationActions: [
          "move",
          "swap",
          "insert",
          "delete",
          "connect",
          "disconnect",
          "highlight",
          "state_transition",
          "property_update",
          "parallel",
        ],
      },
    };
  }
}

export const defaultVisualComponentRegistry = new VisualComponentRegistry(true);
