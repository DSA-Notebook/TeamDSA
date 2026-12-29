/**
 * SMART ZERO — Mutation, Highlight, Layout, Reorder & Grouping Handlers
 */

import { CONTRACT_VERSIONS } from "../versions";
import { cloneEntitySnapshot, ensureTargetId } from "./registry";

import type { TransformationOperationRegistry } from "./registry";

export function registerMutationHandlers(
  registry: Pick<typeof TransformationOperationRegistry, "register">,
): void {
  registry.register({
    operationId: "highlight",
    version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    requiredInputs: ["target"],
    defaultPreconditions: (op) => [
      {
        kind: "entity_exists",
        targetId: ensureTargetId(op, "target"),
        description: "Target entity exists to highlight",
      },
    ],
    defaultPostconditions: () => [],
    execute: (state, op) => {
      const targetId = ensureTargetId(op, "target");
      const existing = state.entities.get(targetId);
      if (!existing) {
        return {
          success: false,
          error: `highlight: target '${targetId}' not found`,
          semanticChanges: [],
          relationshipChanges: [],
        };
      }
      const before = cloneEntitySnapshot(existing);
      const next = {
        ...existing,
        properties: {
          ...(existing.properties || {}),
          highlighted: true,
          highlightColor: op.inputs.color || "yellow",
          emphasis: op.inputs.emphasis || "primary",
          message: op.inputs.message,
        },
      };
      state.entities.set(targetId, next);
      return {
        success: true,
        semanticChanges: [
          {
            entityId: targetId,
            changeType: "highlight",
            before,
            after: cloneEntitySnapshot(next),
          },
        ],
        relationshipChanges: [],
        inverse: {
          operationId: "unhighlight",
          targetIds: [targetId],
          inputs: { target: targetId },
        },
      };
    },
  });

  registry.register({
    operationId: "unhighlight",
    version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    requiredInputs: ["target"],
    defaultPreconditions: () => [],
    defaultPostconditions: () => [],
    execute: (state, op) => {
      const targetId = ensureTargetId(op, "target");
      const existing = state.entities.get(targetId);
      if (!existing) {
        return { success: true, semanticChanges: [], relationshipChanges: [] };
      }
      const before = cloneEntitySnapshot(existing);
      const props = { ...(existing.properties || {}) };
      const prevColor = props.highlightColor;
      props.highlighted = false;
      delete props.highlightColor;
      delete props.emphasis;
      const next = { ...existing, properties: props };
      state.entities.set(targetId, next);
      return {
        success: true,
        semanticChanges: [
          {
            entityId: targetId,
            changeType: "highlight",
            before,
            after: cloneEntitySnapshot(next),
          },
        ],
        relationshipChanges: [],
        inverse: {
          operationId: "highlight",
          targetIds: [targetId],
          inputs: { target: targetId, color: prevColor || "yellow" },
        },
      };
    },
  });

  for (const updateOp of ["update", "update_visual_element"] as const) {
    registry.register({
      operationId: updateOp,
      version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
      requiredInputs: ["target"],
      defaultPreconditions: (op) => [
        {
          kind: "entity_exists",
          targetId: ensureTargetId(op, "target"),
          description: `Entity must exist for ${updateOp}`,
        },
      ],
      defaultPostconditions: () => [],
      execute: (state, op) => {
        const targetId = ensureTargetId(op, "target");
        const existing = state.entities.get(targetId);
        if (!existing) {
          return {
            success: false,
            error: `${updateOp}: target '${targetId}' not found`,
            semanticChanges: [],
            relationshipChanges: [],
          };
        }
        const before = cloneEntitySnapshot(existing);
        const nextProps: Record<string, unknown> = {
          ...(existing.properties || {}),
        };
        for (const key of [
          "value",
          "state",
          "style",
          "rows",
          "columns",
          "series",
          "title",
        ]) {
          if (op.inputs[key] !== undefined) nextProps[key] = op.inputs[key];
        }
        if (op.inputs.properties && typeof op.inputs.properties === "object") {
          Object.assign(
            nextProps,
            op.inputs.properties as Record<string, unknown>,
          );
        }
        const next = {
          ...existing,
          label:
            op.inputs.label !== undefined
              ? String(op.inputs.label)
              : existing.label,
          properties: nextProps,
        };
        state.entities.set(targetId, next);
        return {
          success: true,
          semanticChanges: [
            {
              entityId: targetId,
              changeType: "update",
              before,
              after: cloneEntitySnapshot(next),
            },
          ],
          relationshipChanges: [],
          inverse: {
            operationId: "update",
            targetIds: [targetId],
            inputs: {
              target: targetId,
              label: before?.label,
              properties: before?.properties,
            },
          },
        };
      },
    });
  }

  registry.register({
    operationId: "move",
    version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    requiredInputs: ["target", "destination"],
    defaultPreconditions: (op) => [
      {
        kind: "entity_exists",
        targetId: ensureTargetId(op, "target"),
        description: "Target exists to move",
      },
    ],
    defaultPostconditions: () => [],
    execute: (state, op) => {
      const targetId = ensureTargetId(op, "target");
      const existing = state.entities.get(targetId);
      if (!existing) {
        return {
          success: false,
          error: `move: target '${targetId}' not found`,
          semanticChanges: [],
          relationshipChanges: [],
        };
      }
      const before = cloneEntitySnapshot(existing);
      const dest = op.inputs.destination as Record<string, unknown> | undefined;
      const next = {
        ...existing,
        properties: {
          ...(existing.properties || {}),
          relativeTo: dest?.relativeTo,
          placement: dest?.placement,
        },
      };
      state.entities.set(targetId, next);
      return {
        success: true,
        semanticChanges: [
          {
            entityId: targetId,
            changeType: "move",
            before,
            after: cloneEntitySnapshot(next),
          },
        ],
        relationshipChanges: [],
        inverse: {
          operationId: "move",
          targetIds: [targetId],
          inputs: {
            target: targetId,
            destination: {
              relativeTo: (
                before?.properties as Record<string, unknown> | undefined
              )?.relativeTo,
              placement: (
                before?.properties as Record<string, unknown> | undefined
              )?.placement,
            },
          },
        },
      };
    },
  });

  registry.register({
    operationId: "resize",
    version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    requiredInputs: ["target", "size"],
    defaultPreconditions: (op) => [
      {
        kind: "entity_exists",
        targetId: ensureTargetId(op, "target"),
        description: "Target exists to resize",
      },
    ],
    defaultPostconditions: () => [],
    execute: (state, op) => {
      const targetId = ensureTargetId(op, "target");
      const existing = state.entities.get(targetId);
      if (!existing) {
        return {
          success: false,
          error: `resize: target '${targetId}' not found`,
          semanticChanges: [],
          relationshipChanges: [],
        };
      }
      const before = cloneEntitySnapshot(existing);
      const next = {
        ...existing,
        properties: {
          ...(existing.properties || {}),
          sizeToken: op.inputs.size,
        },
      };
      state.entities.set(targetId, next);
      return {
        success: true,
        semanticChanges: [
          {
            entityId: targetId,
            changeType: "resize",
            before,
            after: cloneEntitySnapshot(next),
          },
        ],
        relationshipChanges: [],
        inverse: {
          operationId: "resize",
          targetIds: [targetId],
          inputs: {
            target: targetId,
            size:
              (before?.properties as Record<string, unknown> | undefined)
                ?.sizeToken || "md",
          },
        },
      };
    },
  });

  registry.register({
    operationId: "delete",
    version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    requiredInputs: ["target"],
    defaultPreconditions: () => [],
    defaultPostconditions: (op) => [
      {
        kind: "entity_absent",
        targetId: ensureTargetId(op, "target"),
        description: "Deleted entity is no longer present",
      },
    ],
    execute: (state, op) => {
      const targetId = ensureTargetId(op, "target");
      const existing = state.entities.get(targetId);
      if (!existing) {
        return { success: true, semanticChanges: [], relationshipChanges: [] };
      }
      const before = cloneEntitySnapshot(existing);
      state.entities.delete(targetId);
      return {
        success: true,
        semanticChanges: [{ entityId: targetId, changeType: "delete", before }],
        relationshipChanges: [],
        inverse: {
          operationId: "update",
          targetIds: [targetId],
          inputs: { target: targetId, ...(before || {}) },
        },
      };
    },
  });

  registry.register({
    operationId: "reorder",
    version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    requiredInputs: ["target"],
    defaultPreconditions: () => [],
    defaultPostconditions: () => [],
    execute: (state, op) => {
      const targetId = ensureTargetId(op, "target");
      const swapWith =
        typeof op.inputs.swapWith === "string" ? op.inputs.swapWith : undefined;
      const a = state.entities.get(targetId);
      if (!a) {
        return {
          success: false,
          error: `reorder: target '${targetId}' not found`,
          semanticChanges: [],
          relationshipChanges: [],
        };
      }
      if (swapWith) {
        const b = state.entities.get(swapWith);
        if (!b) {
          return {
            success: false,
            error: `reorder: swapWith '${swapWith}' not found`,
            semanticChanges: [],
            relationshipChanges: [],
          };
        }
        const beforeA = cloneEntitySnapshot(a);
        const beforeB = cloneEntitySnapshot(b);
        const nextA = {
          ...a,
          label: b.label,
          properties: { ...(a.properties || {}), value: b.properties?.value },
        };
        const nextB = {
          ...b,
          label: a.label,
          properties: { ...(b.properties || {}), value: a.properties?.value },
        };
        state.entities.set(targetId, nextA);
        state.entities.set(swapWith, nextB);
        return {
          success: true,
          semanticChanges: [
            {
              entityId: targetId,
              changeType: "update",
              before: beforeA,
              after: cloneEntitySnapshot(nextA),
            },
            {
              entityId: swapWith,
              changeType: "update",
              before: beforeB,
              after: cloneEntitySnapshot(nextB),
            },
          ],
          relationshipChanges: [],
          inverse: {
            operationId: "reorder",
            targetIds: [targetId, swapWith],
            inputs: { target: targetId, swapWith },
          },
        };
      }
      return { success: true, semanticChanges: [], relationshipChanges: [] };
    },
  });

  registry.register({
    operationId: "group",
    version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    requiredInputs: ["id", "targets"],
    defaultPreconditions: () => [],
    defaultPostconditions: () => [],
    execute: (state, op) => {
      const groupId = ensureTargetId(op, "group");
      const targets = Array.isArray(op.inputs.targets)
        ? op.inputs.targets.map(String)
        : op.targetIds;
      state.groups.set(groupId, {
        id: groupId,
        label: String(op.inputs.label || groupId),
        memberIds: targets,
        style: op.inputs.style,
      });
      return {
        success: true,
        semanticChanges: [
          {
            entityId: groupId,
            changeType: "group",
            after: { memberIds: targets },
          },
        ],
        relationshipChanges: [],
        inverse: {
          operationId: "ungroup",
          targetIds: [groupId],
          inputs: { target: groupId },
        },
      };
    },
  });

  registry.register({
    operationId: "ungroup",
    version: CONTRACT_VERSIONS.TRANSFORMATION_CONTRACT,
    requiredInputs: ["target"],
    defaultPreconditions: () => [],
    defaultPostconditions: () => [],
    execute: (state, op) => {
      const groupId = ensureTargetId(op, "group");
      const existing = state.groups.get(groupId);
      state.groups.delete(groupId);
      return {
        success: true,
        semanticChanges: existing
          ? [{ entityId: groupId, changeType: "ungroup", before: existing }]
          : [],
        relationshipChanges: [],
        inverse: existing
          ? {
              operationId: "group",
              targetIds: existing.memberIds || [],
              inputs: {
                id: groupId,
                targets: existing.memberIds || [],
                label: existing.label,
              },
            }
          : undefined,
      };
    },
  });
}
