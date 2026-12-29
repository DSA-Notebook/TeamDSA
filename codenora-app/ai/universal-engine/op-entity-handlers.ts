/**
 * Operation Applicator: Entity, Relationship, and Flow Operations
 */

import type { Entity, Relationship } from "../semantic-world";
import { findEntityInMap } from "./state-helpers";

export function applyEntityOrRelationOp(
  op: any,
  opType: string,
  nextEntities: Map<string, Entity>,
  nextRels: Map<string, Relationship>,
  affectedEntities: string[],
): boolean {
  if (
    opType === "update" ||
    opType === "update_entity" ||
    opType === "update_node" ||
    opType === "change_state" ||
    opType === "change_value"
  ) {
    const tgt = op.target || op.entityId || op.id || (op as any).nodeId;
    const found = tgt ? findEntityInMap(nextEntities, tgt) : undefined;
    if (found) {
      const existing = found.entity;
      const nextVal =
        op.value !== undefined ? op.value : existing.value;
      const nextStateVal = op.state ?? op.toState ?? existing.state;
      nextEntities.set(found.id, {
        ...existing,
        label:
          op.label ??
          op.name ??
          (op.value !== undefined && typeof existing.value === "number"
            ? String(op.value)
            : existing.label),
        value: nextVal,
        state: nextStateVal,
        properties: {
          ...existing.properties,
          ...(op.properties || {}),
          color:
            op.color ?? op.style?.color ?? existing.properties?.color,
          highlight:
            op.style?.color ??
            op.properties?.highlight ??
            op.highlight ??
            existing.properties?.highlight,
        },
      });
      affectedEntities.push(found.id);
    }
  } else if (
    opType === "highlight" ||
    opType === "select" ||
    opType === "focus"
  ) {
    const tgt = op.target || op.entityId || op.id;
    const found = tgt ? findEntityInMap(nextEntities, tgt) : undefined;
    if (found) {
      found.entity.properties.highlight =
        op.color ||
        op.highlight ||
        (opType === "focus"
          ? "focus"
          : opType === "select"
          ? "accent"
          : "accent");
      if (opType === "select") {
        found.entity.state = "selected";
      } else if (opType === "focus") {
        found.entity.state = "focused";
      }
      affectedEntities.push(found.id);
    }
  } else if (opType === "unhighlight") {
    const tgt = op.target || op.entityId || op.id;
    const found = tgt ? findEntityInMap(nextEntities, tgt) : undefined;
    if (found) {
      delete found.entity.properties.highlight;
      affectedEntities.push(found.id);
    }
  } else if (opType === "move" || opType === "translate") {
    const tgt = op.target || op.entityId || op.id;
    const found = tgt ? findEntityInMap(nextEntities, tgt) : undefined;
    if (found) {
      found.entity.properties = {
        ...found.entity.properties,
        x: op.x ?? op.position?.x ?? found.entity.properties?.x,
        y: op.y ?? op.position?.y ?? found.entity.properties?.y,
        slot:
          op.slot ?? op.position?.slot ?? found.entity.properties?.slot,
        index: op.index ?? op.toIndex ?? found.entity.properties?.index,
        containerId:
          op.toContainer ??
          op.containerId ??
          found.entity.properties?.containerId,
      };
      affectedEntities.push(found.id);
    }
  } else if (opType === "compare") {
    const targets = op.entities || [
      op.source || op.entityA || op.target,
      op.target || op.entityB,
    ];
    for (const t of targets) {
      if (t) {
        const found = findEntityInMap(nextEntities, t);
        if (found) {
          found.entity.properties.highlight = op.highlight || "warning";
          found.entity.properties.comparedWith =
            op.target || op.entityB;
          if (op.result !== undefined) {
            found.entity.properties.comparisonResult = op.result;
          }
          affectedEntities.push(found.id);
        }
      }
    }
  } else if (opType === "swap" || opType === "reorder") {
    const entAId =
      op.source ||
      op.first ||
      (Array.isArray(op.entities) ? op.entities[0] : undefined);
    const entBId =
      op.target ||
      op.second ||
      (Array.isArray(op.entities) ? op.entities[1] : undefined);
    const foundA = entAId
      ? findEntityInMap(nextEntities, entAId)
      : undefined;
    const foundB = entBId
      ? findEntityInMap(nextEntities, entBId)
      : undefined;
    if (foundA && foundB) {
      const tempVal = foundA.entity.value;
      const tempLabel = foundA.entity.label;
      foundA.entity.value = foundB.entity.value;
      foundA.entity.label = foundB.entity.label;
      foundB.entity.value = tempVal;
      foundB.entity.label = tempLabel;
      foundA.entity.properties.highlight = op.highlight || "accent";
      foundB.entity.properties.highlight = op.highlight || "accent";
      affectedEntities.push(foundA.id, foundB.id);
    }
  } else if (opType === "insert") {
    const entId = op.id || op.entityId || op.entity?.id;
    if (entId) {
      const newEnt: Entity = {
        id: entId,
        type: op.entityType || op.entity?.type || "GenericEntity",
        label:
          op.label || op.entity?.label || String(op.value ?? entId),
        value: op.value ?? op.entity?.value,
        semanticRole: op.role || op.entity?.semanticRole || "component",
        state: op.state || "active",
        properties: {
          ...(op.entity?.properties || {}),
          ...(op.properties || {}),
          containerId: op.containerId || op.into,
          index: op.index,
          highlight: op.highlight || "accent",
        },
      };
      nextEntities.set(entId, newEnt);
      affectedEntities.push(entId);
    }
  } else if (opType === "transform") {
    const tgt = op.target || op.entityId || op.id;
    const found = tgt ? findEntityInMap(nextEntities, tgt) : undefined;
    if (found) {
      const existing = found.entity;
      nextEntities.set(found.id, {
        ...existing,
        type: op.toType || op.entityType || existing.type,
        label: op.label || existing.label,
        value: op.value ?? existing.value,
        state: op.state || op.toState || "transformed",
        properties: {
          ...existing.properties,
          ...(op.properties || {}),
          transformedFrom: existing.type,
          highlight: op.highlight || "accent",
        },
      });
      affectedEntities.push(found.id);
    }
  } else if (opType === "expand" || opType === "collapse") {
    const tgt = op.target || op.entityId || op.id;
    const isExpand = opType === "expand";
    const found = tgt ? findEntityInMap(nextEntities, tgt) : undefined;
    if (found) {
      found.entity.properties.expanded = isExpand;
      found.entity.properties.collapsed = !isExpand;
      affectedEntities.push(found.id);
    }
  } else if (opType === "filter") {
    const targets =
      op.entities ||
      (op.predicate ? Array.from(nextEntities.keys()) : []);
    for (const t of targets) {
      const found = findEntityInMap(nextEntities, t);
      if (found) {
        const matches =
          typeof op.predicate === "function"
            ? op.predicate(found.entity)
            : true;
        found.entity.properties.dimmed = !matches;
        found.entity.properties.filtered = matches;
        affectedEntities.push(found.id);
      }
    }
  } else if (opType === "group") {
    const groupId =
      op.groupId ||
      op.id ||
      `group-${Math.random().toString(36).slice(2, 6)}`;
    const memberIds: string[] = op.entities || op.members || [];
    nextEntities.set(groupId, {
      id: groupId,
      type: "Group",
      label: op.label || groupId,
      semanticRole: "container",
      properties: {
        members: memberIds,
        highlight: op.highlight,
      },
    });
    for (const mid of memberIds) {
      const found = findEntityInMap(nextEntities, mid);
      if (found) {
        found.entity.properties.groupId = groupId;
        found.entity.properties.containerId = groupId;
        affectedEntities.push(found.id);
      }
    }
    affectedEntities.push(groupId);
  } else if (opType === "merge") {
    const sources: string[] =
      op.sources || [op.source, op.target].filter(Boolean);
    const targetId = op.into || op.target || sources[0];
    const foundTarget = targetId
      ? findEntityInMap(nextEntities, targetId)
      : undefined;
    if (foundTarget) {
      foundTarget.entity.properties.mergedFrom = sources;
      foundTarget.entity.properties.highlight =
        op.highlight || "accent";
      affectedEntities.push(foundTarget.id);
    }
    for (const sId of sources) {
      if (foundTarget && sId === foundTarget.id) {
        continue;
      }
      const sFound = findEntityInMap(nextEntities, sId);
      if (sFound) {
        nextEntities.delete(sFound.id);
        affectedEntities.push(sFound.id);
      }
      // Purge all cells/sub-entities belonging to merged source container sId
      const toPurge: string[] = [];
      for (const [eId, ent] of nextEntities.entries()) {
        if (
          ent.properties?.containerId === sId ||
          ent.properties?.parentContainer === sId ||
          eId.startsWith(`${sId}-`)
        ) {
          toPurge.push(eId);
        }
      }
      for (const pId of toPurge) {
        nextEntities.delete(pId);
        affectedEntities.push(pId);
        for (const [rid, r] of nextRels.entries()) {
          if (r.source === pId || r.target === pId) {
            nextRels.delete(rid);
          }
        }
      }
    }
  } else if (opType === "split") {
    const srcId = op.source || op.target || op.id;
    const found = srcId
      ? findEntityInMap(nextEntities, srcId)
      : undefined;
    if (found && Array.isArray(op.fragments)) {
      for (const frag of op.fragments) {
        const fId =
          frag.id ||
          `${found.id}-frag-${Math.random().toString(36).slice(2, 6)}`;
        nextEntities.set(fId, {
          id: fId,
          type: frag.type || found.entity.type,
          label: frag.label || String(frag.value ?? fId),
          value: frag.value,
          semanticRole: "component",
          properties: {
            splitFrom: found.id,
            highlight: "accent",
          },
        });
        affectedEntities.push(fId);
      }
      affectedEntities.push(found.id);
    }
  } else if (
    opType === "flow" ||
    opType === "transfer" ||
    opType === "emit" ||
    opType === "receive"
  ) {
    const src = op.source || op.from;
    const tgt = op.target || op.to;
    if (src) {
      const sFound = findEntityInMap(nextEntities, src);
      if (sFound) {
        sFound.entity.properties.flowState =
          opType === "emit" ? "emitting" : "sending";
        affectedEntities.push(sFound.id);
      }
    }
    if (tgt) {
      const tFound = findEntityInMap(nextEntities, tgt);
      if (tFound) {
        tFound.entity.properties.flowState =
          opType === "receive" ? "receiving" : "received";
        if (op.packet || op.data || op.value) {
          tFound.entity.properties.receivedData =
            op.packet || op.data || op.value;
        }
        affectedEntities.push(tFound.id);
      }
    }
    if (src && tgt) {
      for (const rel of nextRels.values()) {
        if (
          (rel.source === src && rel.target === tgt) ||
          (rel.source === tgt && rel.target === src)
        ) {
          rel.properties = {
            ...(rel.properties || {}),
            highlight: "accent",
            flowActive: true,
          };
        }
      }
    }
  } else if (opType === "apply_rule" || opType === "apply_equation") {
    const tgt = op.target || op.entityId || op.id;
    const found = tgt ? findEntityInMap(nextEntities, tgt) : undefined;
    if (found) {
      found.entity.properties = {
        ...found.entity.properties,
        appliedRule: op.rule || op.formula || op.equation,
        highlight: op.highlight || "accent",
      };
      if (op.value !== undefined) {
        found.entity.value = op.value;
      }
      affectedEntities.push(found.id);
    }
  } else if (
    opType === "iterate" ||
    opType === "recurse" ||
    opType === "return"
  ) {
    const tgt = op.target || op.entityId || op.id;
    const found = tgt ? findEntityInMap(nextEntities, tgt) : undefined;
    if (found) {
      if (opType === "return") {
        found.entity.state = "returned";
        if (op.value !== undefined) {
          found.entity.properties.returnValue = op.value;
        }
      } else if (opType === "recurse") {
        found.entity.properties.recursionDepth =
          (Number(found.entity.properties?.recursionDepth) || 0) + 1;
      } else {
        found.entity.properties.iteration =
          (Number(found.entity.properties?.iteration) || 0) + 1;
      }
      found.entity.properties.highlight = op.highlight || "accent";
      affectedEntities.push(found.id);
    }
  } else if (opType === "resolve" || opType === "complete") {
    const tgt = op.target || op.entityId || op.id;
    const found = tgt ? findEntityInMap(nextEntities, tgt) : undefined;
    if (found) {
      found.entity.state = "completed";
      found.entity.properties.resolved = true;
      found.entity.properties.highlight = "success";
      affectedEntities.push(found.id);
    }
  } else if (opType === "bind") {
    const src = op.source || op.pointer || op.from;
    const tgt = op.target || op.entity || op.to;
    if (src && tgt) {
      const relId = `rel-bind-${src}-${tgt}`;
      nextRels.set(relId, {
        id: relId,
        source: src,
        target: tgt,
        type: "points_to",
        direction: "forward",
        label: op.label || "points_to",
        properties: { directed: true, highlight: "accent" },
      });
      affectedEntities.push(src, tgt);
    }
  } else if (opType === "unbind") {
    const src = op.source || op.pointer || op.from;
    if (src) {
      for (const [rid, r] of nextRels.entries()) {
        if (
          r.source === src &&
          (r.type === "points_to" || r.type === "references")
        ) {
          nextRels.delete(rid);
        }
      }
      affectedEntities.push(src);
    }
  } else if (opType === "change_relationship") {
    const relId = op.id || op.relationshipId;
    const rel = relId ? nextRels.get(relId) : undefined;
    if (rel) {
      if (op.label !== undefined) {
        rel.label = op.label;
      }
      if (op.relationType !== undefined) {
        rel.type = op.relationType;
      }
      if (op.direction !== undefined) {
        rel.direction = op.direction;
      }
      rel.properties = {
        ...(rel.properties || {}),
        ...(op.properties || {}),
        highlight: op.highlight || rel.properties?.highlight,
      };
      affectedEntities.push(rel.source, rel.target);
    }
  } else if (
    opType === "connect" ||
    opType === "connect_relation" ||
    opType === "connect_entities" ||
    opType === "create_arrow" ||
    opType === "create_edge"
  ) {
    const src = op.source || op.from;
    const tgt = op.target || op.to;
    if (src && tgt) {
      const relId =
        op.id ||
        `rel-${src}-${tgt}-${Math.random().toString(36).slice(2, 6)}`;
      nextRels.set(relId, {
        id: relId,
        source: src,
        target: tgt,
        type: op.relationType || op.role || op.type || "connects",
        direction:
          op.direction === "none" || op.directed === false
            ? "none"
            : op.direction || "forward",
        label: op.label,
        properties: {
          ...(op.properties || {}),
          color: op.color || op.style?.color,
          highlight: op.highlight,
        },
      });
      affectedEntities.push(src, tgt);
    }
  } else if (
    opType === "disconnect" ||
    opType === "disconnect_relation" ||
    opType === "disconnect_entities" ||
    opType === "delete_edge"
  ) {
    if (op.id) {
      nextRels.delete(op.id);
    } else if (op.source && op.target) {
      for (const [rid, r] of nextRels.entries()) {
        if (r.source === op.source && r.target === op.target) {
          nextRels.delete(rid);
        }
      }
    }
  } else if (
    opType === "create_entity" ||
    opType === "add_entity" ||
    opType === "create_box" ||
    opType === "create_circle" ||
    opType === "create" ||
    opType === "spawn"
  ) {
    const entId = op.id || op.entity?.id;
    if (entId) {
      // Guard against arrows, relationships, pointers, or operation tokens being created as box entities
      if (
        /^t\d+-op\d+$/i.test(entId) ||
        /^arrow/i.test(entId) ||
        /^edge/i.test(entId) ||
        /^rel-/i.test(entId) ||
        /^conn-/i.test(entId)
      ) {
        const s = op.source || op.from;
        const t = op.target || op.to;
        if (s && t) {
          const relId = entId;
          nextRels.set(relId, {
            id: relId,
            source: s,
            target: t,
            type: op.relationType || op.type || "connects",
            direction: op.directed !== false ? "forward" : "none",
            label: op.label,
            properties: op.properties || {},
          });
          affectedEntities.push(s, t);
        }
        return true;
      }

      nextEntities.set(entId, {
        id: entId,
        type:
          op.entityType ||
          op.entity?.type ||
          (opType === "create_circle"
            ? "CircleEntity"
            : "GenericEntity"),
        label: op.label || op.entity?.label || entId,
        value: op.value ?? op.entity?.value,
        properties:
          op.properties || op.entity?.properties || op.style || {},
        semanticRole: op.role || op.semanticRole || "component",
      });
      affectedEntities.push(entId);
    }
  } else if (
    opType === "delete_entity" ||
    opType === "remove_entity" ||
    opType === "delete" ||
    opType === "delete_node" ||
    opType === "destroy"
  ) {
    // op.target takes precedence because op.id is the operation's own ID
    const entId = op.target || op.entityId || op.id;
    if (entId) {
      const toDelete = new Set<string>();
      if (nextEntities.has(entId)) {
        toDelete.add(entId);
      }
      for (const [id, ent] of nextEntities.entries()) {
        if (
          id === entId ||
          id.startsWith(`${entId}-`) ||
          ent.properties?.containerId === entId ||
          ent.properties?.listId === entId ||
          ent.properties?.treeId === entId ||
          ent.properties?.graphId === entId ||
          ent.properties?.rawId === entId
        ) {
          toDelete.add(id);
        }
      }
      for (const delId of toDelete) {
        nextEntities.delete(delId);
        for (const [rid, r] of nextRels.entries()) {
          if (r.source === delId || r.target === delId) {
            nextRels.delete(rid);
          }
        }
        affectedEntities.push(delId);
      }
    }
  } else {
    return false;
  }

  return true;
}
