/**
 * SMART ZERO — Create, Connection, and Pointer Operation Handlers
 */

import { CONTRACT_VERSIONS } from "../versions";
import { ensureTargetId, upsertSemanticEntity } from "./registry";

import type { TransformationOperationRegistry } from "./registry";
import type { RelationshipChangeRecord } from "./types";

// Register deterministic create_* entity handlers
const SIMPLE_UPSERT_KINDS: Array<{
  opId: string;
  entityType: string;
  semanticRole: string;
  buildProps: (inputs: Record<string, unknown>) => {
    label: string;
    properties: Record<string, unknown>;
  };
}> = [
  {
    opId: "create_array",
    entityType: "ArrayCell",
    semanticRole: "primary",
    buildProps: (i) => ({
      label: String(i.label || "Array"),
      properties: {
        elements: Array.isArray(i.elements) ? i.elements : [],
        style: i.style,
      },
    }),
  },
  {
    opId: "create_tree",
    entityType: "TreeNode",
    semanticRole: "primary",
    buildProps: (i) => ({
      label: String(i.label || "Tree"),
      properties: { root: i.root, nodes: i.nodes, style: i.style },
    }),
  },
  {
    opId: "create_graph",
    entityType: "GraphNode",
    semanticRole: "primary",
    buildProps: (i) => ({
      label: String(i.label || "Graph"),
      properties: {
        nodes: i.nodes,
        edges: i.edges,
        directed: Boolean(i.directed),
        style: i.style,
      },
    }),
  },
  {
    opId: "create_linked_list",
    entityType: "ListNode",
    semanticRole: "primary",
    buildProps: (i) => ({
      label: String(i.label || "Linked List"),
      properties: {
        elements: i.elements,
        variant: i.variant || "singly",
        style: i.style,
      },
    }),
  },
  {
    opId: "create_stack",
    entityType: "ArrayCell",
    semanticRole: "stack",
    buildProps: (i) => ({
      label: String(i.label || "Stack"),
      properties: {
        elements: Array.isArray(i.elements) ? i.elements : [],
        structure: "stack",
        style: i.style,
      },
    }),
  },
  {
    opId: "create_queue",
    entityType: "ArrayCell",
    semanticRole: "queue",
    buildProps: (i) => ({
      label: String(i.label || "Queue"),
      properties: {
        elements: Array.isArray(i.elements) ? i.elements : [],
        structure: "queue",
        style: i.style,
      },
    }),
  },
  {
    opId: "create_matrix",
    entityType: "Table",
    semanticRole: "table",
    buildProps: (i) => ({
      label: String(i.label || "Matrix"),
      properties: {
        tableName: String(i.label || "Matrix"),
        variant: "matrix",
        columns: i.colHeaders || i.columns || [],
        headers: i.colHeaders || i.columns || [],
        rowHeaders: i.rowHeaders || [],
        rows: i.rows || [],
        highlights: i.highlights || [],
        isSupporting: true,
      },
    }),
  },
  {
    opId: "create_box",
    entityType: "Box",
    semanticRole: "container",
    buildProps: (i) => ({
      label: String(i.label || ""),
      properties: {
        role: i.role,
        style: i.style,
        relativeTo: i.relativeTo,
        placement: i.placement,
      },
    }),
  },
  {
    opId: "create_circle",
    entityType: "Circle",
    semanticRole: "node",
    buildProps: (i) => ({
      label: String(i.label || ""),
      properties: {
        role: i.role,
        style: i.style,
        relativeTo: i.relativeTo,
        placement: i.placement,
      },
    }),
  },
  {
    opId: "create_text",
    entityType: "Annotation",
    semanticRole: "label",
    buildProps: (i) => ({
      label: String(i.text || i.label || ""),
      properties: {
        color: (i.style as Record<string, unknown> | undefined)?.color,
        highlight: i.highlight,
        relativeTo: i.relativeTo,
        placement: i.placement,
      },
    }),
  },
  {
    opId: "create_divider",
    entityType: "Divider",
    semanticRole: "divider",
    buildProps: (i) => ({
      label: String(i.label || ""),
      properties: { width: i.width, style: i.style },
    }),
  },
  {
    opId: "create_explanation_block",
    entityType: "ExplanationBlock",
    semanticRole: "explanation",
    buildProps: (i) => ({
      label: String(i.title || i.label || "Explanation"),
      properties: {
        title: i.title,
        explanation: i.explanation,
        calculations: i.calculations,
        insight: i.insight,
        relativeTo: i.relativeTo,
        placement: i.placement || "below",
        isSupporting: true,
      },
    }),
  },
  {
    opId: "create_visual_element",
    entityType: "VisualElement",
    semanticRole: "visual_element",
    buildProps: (i) => ({
      label: String(i.label || i.title || i.elementType || "Element"),
      properties: {
        ...(typeof i.properties === "object" && i.properties
          ? (i.properties as Record<string, unknown>)
          : {}),
        elementType: i.elementType,
        title: i.title,
        relativeTo: i.relativeTo,
        placement: i.placement,
        style: i.style,
      },
    }),
  },
];

export function registerCreateHandlers(
  registry: Pick<typeof TransformationOperationRegistry, "register">,
): void {
  for (const cfg of SIMPLE_UPSERT_KINDS) {
    registry.register({
      operationId: cfg.opId,
      version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
      requiredInputs: ["id"],
      defaultPreconditions: () => [],
      defaultPostconditions: (op) => [
        {
          kind: "entity_exists",
          targetId: ensureTargetId(op, cfg.opId),
          description: `Entity created/updated by ${cfg.opId}`,
        },
      ],
      execute: (state, op) => {
        const id = ensureTargetId(op, cfg.opId);
        const { label, properties } = cfg.buildProps(op.inputs);
        return upsertSemanticEntity(
          state,
          id,
          {
            id,
            type: cfg.entityType,
            label,
            semanticRole: cfg.semanticRole,
            properties,
          },
          "create",
        );
      },
    });
  }

  // Connection creation (`create_arrow`, `connect`)
  for (const connOp of ["create_arrow", "connect"] as const) {
    registry.register({
      operationId: connOp,
      version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
      requiredInputs: ["from", "to"],
      defaultPreconditions: () => [],
      defaultPostconditions: (op) => {
        const relId =
          ensureTargetId(op, "rel") ||
          `${String(op.inputs.from)}->${String(op.inputs.to)}`;
        return [
          {
            kind: "relationship_exists",
            targetId: relId,
            description: `Relationship ${relId} must exist after ${connOp}`,
          },
        ];
      },
      execute: (state, op) => {
        const from = String(op.inputs.from || "");
        const to = String(op.inputs.to || "");
        if (!from || !to) {
          return {
            success: false,
            error: `${connOp} requires 'from' and 'to'`,
            semanticChanges: [],
            relationshipChanges: [],
          };
        }
        const id =
          (typeof op.inputs.id === "string" && op.inputs.id) ||
          op.targetIds[0] ||
          `rel-${from}-${to}-${Date.now().toString(36)}`;
        const rel = {
          id,
          type: String(op.inputs.role || op.inputs.relationType || "connects"),
          sourceId: from,
          targetId: to,
          label: op.inputs.label ? String(op.inputs.label) : undefined,
          directed: op.inputs.direction !== "none",
        };
        state.relationships.set(id, rel);
        return {
          success: true,
          semanticChanges: [],
          relationshipChanges: [
            {
              relationshipId: id,
              changeType: "create",
              from,
              to,
              relationType: rel.type,
            },
          ],
          inverse: {
            operationId: "disconnect",
            targetIds: [id],
            inputs: { target: id, from, to },
          },
        };
      },
    });
  }

  registry.register({
    operationId: "disconnect",
    version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    requiredInputs: [],
    defaultPreconditions: () => [],
    defaultPostconditions: () => [],
    execute: (state, op) => {
      const target =
        typeof op.inputs.target === "string"
          ? op.inputs.target
          : op.targetIds[0];
      const from =
        typeof op.inputs.from === "string" ? op.inputs.from : undefined;
      const to = typeof op.inputs.to === "string" ? op.inputs.to : undefined;
      const removed: RelationshipChangeRecord[] = [];
      let firstRemoved: any;

      if (target && state.relationships.has(target)) {
        firstRemoved = state.relationships.get(target);
        state.relationships.delete(target);
        removed.push({
          relationshipId: target,
          changeType: "delete",
          from: firstRemoved?.sourceId,
          to: firstRemoved?.targetId,
        });
      } else if (from && to) {
        for (const [id, rel] of Array.from(state.relationships.entries())) {
          if (rel.sourceId === from && rel.targetId === to) {
            if (!firstRemoved) firstRemoved = rel;
            state.relationships.delete(id);
            removed.push({ relationshipId: id, changeType: "delete", from, to });
          }
        }
      }

      return {
        success: true,
        semanticChanges: [],
        relationshipChanges: removed,
        inverse: firstRemoved
          ? {
              operationId: "connect",
              targetIds: [firstRemoved.id],
              inputs: {
                id: firstRemoved.id,
                from: firstRemoved.sourceId,
                to: firstRemoved.targetId,
                label: firstRemoved.label,
              },
            }
          : undefined,
      };
    },
  });

  registry.register({
    operationId: "annotate_pointer",
    version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    requiredInputs: ["id", "label", "target", "placement"],
    defaultPreconditions: (op) =>
      typeof op.inputs.target === "string"
        ? [
            {
              kind: "entity_exists",
              targetId: op.inputs.target,
              description: `Pointer target '${op.inputs.target}' exists`,
            },
          ]
        : [],
    defaultPostconditions: (op) => [
      {
        kind: "entity_exists",
        targetId: ensureTargetId(op, "ptr"),
        description: "Pointer annotation exists",
      },
    ],
    execute: (state, op) => {
      const id = ensureTargetId(op, "ptr");
      const target = String(op.inputs.target || "");
      const label = String(op.inputs.label || "PTR");
      const placement = String(op.inputs.placement || "above");
      return upsertSemanticEntity(
        state,
        id,
        {
          id,
          type: "Pointer",
          label,
          semanticRole: "pointer",
          properties: {
            targetId: target,
            placement,
            color: op.inputs.color,
            offset: op.inputs.offset,
            relativeTo: target,
          },
        },
        "create",
      );
    },
  });
}
