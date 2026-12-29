/**
 * Operation Applicator: Graph, Visual Element, and Layout Annotation Operations
 */

import type { Entity, Relationship } from "../semantic-world";
import { VisualElementRegistry } from "../visual-elements/element-registry";
import { applyEntityOrRelationOp } from "./op-entity-handlers";
import { applyStructureOp } from "./op-structure-handlers";
import { findEntityInMap } from "./state-helpers";

export function applyVisualOp(
  op: any,
  opType: string,
  nextEntities: Map<string, Entity>,
  nextRels: Map<string, Relationship>,
  affectedEntities: string[],
): boolean {
  if (
    opType === "create_graph" &&
    Array.isArray((op as any).nodes)
  ) {
    const g = op as any;
    const graphId = g.id || "graph";
    const newNodeIds = new Set(
      g.nodes.map((node: any) =>
        node.id.startsWith(`${graphId}-`)
          ? node.id
          : `${graphId}-${node.id}`,
      ),
    );
    // Purge stale nodes belonging to this graph and replace edges cleanly (avoid edge-/rel- duplication)
    for (const [eId, ent] of nextEntities.entries()) {
      if (
        (ent.properties?.graphId === graphId ||
          eId.startsWith(`${graphId}-`)) &&
        !newNodeIds.has(eId)
      ) {
        nextEntities.delete(eId);
      }
    }
    for (const [rId, rel] of nextRels.entries()) {
      if (
        rId.startsWith(`edge-${graphId}-`) ||
        rId.startsWith(`rel-${graphId}-`) ||
        rel.source.startsWith(`${graphId}-`) ||
        rel.target.startsWith(`${graphId}-`)
      ) {
        nextRels.delete(rId);
      }
    }
    for (const node of g.nodes) {
      const nodeId = node.id.startsWith(`${graphId}-`)
        ? node.id
        : `${graphId}-${node.id}`;
      const existing = nextEntities.get(nodeId);
      nextEntities.set(nodeId, {
        id: nodeId,
        type: "GraphNode",
        label: node.label || String(node.value ?? node.id),
        value: node.value ?? node.label,
        semanticRole: "graph-node",
        properties: {
          ...(existing?.properties || {}),
          rawId: node.id,
          graphId,
          highlight: node.highlight,
        },
      });
      affectedEntities.push(nodeId);
    }
    if (Array.isArray(g.edges)) {
      for (const edge of g.edges) {
        const fromId = edge.from.startsWith(`${graphId}-`)
          ? edge.from
          : `${graphId}-${edge.from}`;
        const toId = edge.to.startsWith(`${graphId}-`)
          ? edge.to
          : `${graphId}-${edge.to}`;
        const relId = edge.id || `edge-${fromId}-${toId}`;
        nextRels.set(relId, {
          id: relId,
          source: fromId,
          target: toId,
          type: edge.directed === false ? "connects" : edge.label || "sendsTo",
          direction: edge.directed === false ? "none" : "forward",
          label: edge.label ?? (edge.weight != null ? String(edge.weight) : undefined),
          properties: {
            directed: edge.directed !== false && g.directed !== false,
            weight: edge.weight,
            highlight: edge.highlight,
          },
        });
      }
    }
  } else if (opType === "create_visual_element") {
    const ve = op as any;
    const entId = ve.id;
    const elType = ve.elementType;
    if (!entId || typeof elType !== "string" || !VisualElementRegistry.has(elType)) {
      console.warn(
        `[COGNORA][OP][ERROR] Invalid create_visual_element: id=${String(entId)} elementType=${String(elType)}`,
      );
      return true;
    }
    const regDef = VisualElementRegistry.get(elType)!;
    nextEntities.set(entId, {
      id: entId,
      type: elType,
      label: ve.label || ve.title || regDef.displayName || elType,
      value: ve.label || ve.title || elType,
      semanticRole:
        ve.properties?.semanticRole ||
        (regDef.category === "tables" ? "table" : "visual-element"),
      properties: {
        ...(ve.properties || {}),
        title: ve.title,
        elementType: elType,
        color: ve.style?.color,
        fill: ve.style?.fill,
        highlight: ve.style?.color || ve.highlight,
        isSupporting: regDef.category === "tables",
        relativeTo: ve.position?.relativeTo,
        placement: ve.position?.placement,
      },
    });
    affectedEntities.push(entId);
  } else if (opType === "update_visual_element" || opType === "update_table") {
    const tgt = op.target || op.entityId || op.id;
    const found = tgt ? findEntityInMap(nextEntities, tgt) : undefined;
    if (found) {
      const existing = found.entity;
      nextEntities.set(found.id, {
        ...existing,
        label: op.label ?? op.title ?? existing.label,
        value: op.value ?? op.label ?? existing.value,
        state: op.state ?? existing.state,
        properties: {
          ...existing.properties,
          ...(op.properties || {}),
          ...(op.rows !== undefined ? { rows: op.rows } : {}),
          ...(op.columns !== undefined ? { columns: op.columns } : {}),
          ...(op.headers !== undefined ? { headers: op.headers } : {}),
          ...(op.highlightRowIndex !== undefined
            ? { highlightRowIndex: op.highlightRowIndex }
            : {}),
          ...(op.highlightCells !== undefined
            ? { highlightCells: op.highlightCells }
            : {}),
          ...(op.series !== undefined ? { series: op.series } : {}),
          ...(op.categories !== undefined
            ? { categories: op.categories }
            : {}),
          highlight:
            op.style?.color ??
            op.properties?.highlight ??
            op.highlight ??
            existing.properties?.highlight,
        },
      });
      affectedEntities.push(found.id);
    } else {
      console.warn(
        `[COGNORA][OP][ERROR] ${opType} target not found: ${String(tgt)}`,
      );
    }
  } else if (opType === "create_text") {
    const txt = op as any;
    const txtId = txt.id || `text-${Date.now().toString(36)}`;
    nextEntities.set(txtId, {
      id: txtId,
      type: "Annotation",
      label: txt.text || txt.label || "",
      semanticRole: txt.role || "label",
      properties: {
        color: txt.style?.color,
        highlight: txt.highlight,
        relativeTo: txt.relativeTo,
        placement: txt.placement,
      },
    });
    affectedEntities.push(txtId);
  } else if (opType === "annotate_pointer") {
    const ptr = op as any;
    const ptrId = ptr.id || `ptr-${Date.now().toString(36)}`;
    nextEntities.set(ptrId, {
      id: ptrId,
      type: "Pointer",
      label: ptr.label || "PTR",
      semanticRole: "pointer",
      properties: {
        targetId: ptr.target,
        relativeTo: ptr.target,
        placement: ptr.placement || "above",
        color: ptr.color,
        offset: ptr.offset,
      },
    });
    affectedEntities.push(ptrId);
  } else if (opType === "resize") {
    const r = op as any;
    const targetId = r.target || r.id;
    const existing = targetId ? nextEntities.get(targetId) : undefined;
    if (existing) {
      nextEntities.set(targetId, {
        ...existing,
        properties: {
          ...(existing.properties || {}),
          sizeToken: r.size || "md",
        },
      });
      affectedEntities.push(targetId);
    }
  } else if (opType === "create_divider") {
    const div = op as any;
    const divId = div.id || `divider-${Date.now().toString(36)}`;
    nextEntities.set(divId, {
      id: divId,
      type: "Divider",
      label: div.label || "",
      semanticRole: "divider",
      properties: {
        width: div.width,
        style: div.style,
      },
    });
    affectedEntities.push(divId);
  } else if (opType === "create_explanation_block") {
    const blk = op as any;
    const blkId = blk.id || `explain-${Date.now().toString(36)}`;
    nextEntities.set(blkId, {
      id: blkId,
      type: "ExplanationBlock",
      label: blk.title || blk.label || "Explanation",
      semanticRole: "explanation",
      properties: {
        title: blk.title,
        explanation: blk.explanation,
        calculations: blk.calculations,
        insight: blk.insight,
        relativeTo: blk.relativeTo,
        placement: blk.placement || "below",
        isSupporting: true,
      },
    });
    affectedEntities.push(blkId);
  } else if (
    opType === "create_container" ||
    opType === "create_swimlane" ||
    opType === "create_timeline"
  ) {
    const cont = op as any;
    const contId = cont.id || `${opType}-${Date.now().toString(36)}`;
    nextEntities.set(contId, {
      id: contId,
      type: "VisualElement",
      label: cont.label || cont.title || opType,
      semanticRole: opType.replace("create_", ""),
      properties: {
        ...cont,
        elementType: opType.replace("create_", ""),
      },
    });
    affectedEntities.push(contId);
  } else {
    return false;
  }

  return true;
}

/**
 * Non-destructive operation applicator to mutate entity and relationship maps.
 */
export function applyOperationsToMaps(
  ops: any[],
  nextEntities: Map<string, Entity>,
  nextRels: Map<string, Relationship>,
  affectedEntities: string[],
  understandingConcept: string,
): void {
  for (const op of ops) {
    if (!op || typeof op !== "object") {
      continue;
    }
    const opType = (op.type || "").toLowerCase();

    if (
      applyEntityOrRelationOp(
        op,
        opType,
        nextEntities,
        nextRels,
        affectedEntities,
      )
    ) {
      continue;
    }

    if (
      applyStructureOp(
        op,
        opType,
        nextEntities,
        nextRels,
        affectedEntities,
        understandingConcept,
      )
    ) {
      continue;
    }

    if (applyVisualOp(op, opType, nextEntities, nextRels, affectedEntities)) {
      continue;
    }

    if (opType) {
      console.warn(
        `[COGNORA][OP][UNSUPPORTED] Unhandled operation type '${opType}'`,
        op,
      );
    }
  }
}
