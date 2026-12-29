/**
 * Operation Applicator: Composite Data Structure Operations
 * (Trees, Linked Lists, Stacks, Queues, Matrices, Arrays, Tables)
 */

import type { Entity, Relationship } from "../semantic-world";

export function applyStructureOp(
  op: any,
  opType: string,
  nextEntities: Map<string, Entity>,
  nextRels: Map<string, Relationship>,
  affectedEntities: string[],
  understandingConcept: string,
): boolean {
  if (
    opType === "create_tree" &&
    Array.isArray((op as any).nodes)
  ) {
    const tree = op as any;
    const treeId = tree.id || "tree";
    const rootNodeId = tree.root
      ? tree.root.startsWith(`${treeId}-`)
        ? tree.root
        : `${treeId}-${tree.root}`
      : undefined;

    // Clear existing tree hierarchy relationships
    for (const [rid, r] of nextRels.entries()) {
      if (
        r.type === "leftOf" ||
        r.type === "rightOf" ||
        r.type === "parentOf" ||
        r.type === "left" ||
        r.type === "right"
      ) {
        nextRels.delete(rid);
      }
    }

    // Collect all new canonical node IDs for this tree
    const currentTreeCanonicalIds = new Set<string>();
    const currentTreeRawIds = new Set<string>();
    for (const node of tree.nodes) {
      const canonicalId = node.id.startsWith(`${treeId}-`)
        ? node.id
        : `${treeId}-${node.id}`;
      currentTreeCanonicalIds.add(canonicalId);
      currentTreeRawIds.add(node.id);
    }

    // Purge any stale tree nodes from nextEntities that belong to this tree but are absent from the new snapshot
    const staleNodeIds: string[] = [];
    for (const [eId, ent] of nextEntities.entries()) {
      const entTreeId = ent.properties?.treeId as string | undefined;
      const rawId =
        (ent.properties?.rawId as string | undefined) || eId;
      const isTreeEntity =
        ent.type === "TreeNode" ||
        ent.semanticRole === "root" ||
        ent.semanticRole === "tree-node" ||
        entTreeId === treeId;
      if (isTreeEntity) {
        if (
          !currentTreeCanonicalIds.has(eId) &&
          !currentTreeRawIds.has(rawId) &&
          !currentTreeRawIds.has(eId)
        ) {
          staleNodeIds.push(eId);
        } else if (
          !currentTreeCanonicalIds.has(eId) &&
          (currentTreeRawIds.has(rawId) || currentTreeRawIds.has(eId))
        ) {
          // Duplicate un-namespaced alias: purge to preserve single canonical identity
          staleNodeIds.push(eId);
        }
      }
    }
    for (const sId of staleNodeIds) {
      nextEntities.delete(sId);
      affectedEntities.push(sId);
    }

    for (const node of tree.nodes) {
      const nodeId = node.id.startsWith(`${treeId}-`)
        ? node.id
        : `${treeId}-${node.id}`;
      const existing = nextEntities.get(nodeId);
      const isRoot = node.id === tree.root || nodeId === rootNodeId;
      const rawNodeLabel =
        typeof (node as any).label === "string"
          ? (node as any).label
          : undefined;
      const bfMatch = rawNodeLabel?.match(/bf\s*[:=]\s*([+-]?\d+)/i);
      const parsedBalanceFactor =
        typeof (node as any).balanceFactor === "number"
          ? (node as any).balanceFactor
          : bfMatch
          ? parseInt(bfMatch[1], 10)
          : existing?.properties?.balanceFactor;
      nextEntities.set(nodeId, {
        id: nodeId,
        type: "TreeNode",
        label: String(node.value ?? node.id),
        value: node.value,
        semanticRole: isRoot ? "root" : "tree-node",
        properties: {
          ...(existing?.properties || {}),
          rawId: node.id,
          treeId,
          highlight: node.highlight,
          balanceFactor: parsedBalanceFactor,
          left: node.left
            ? node.left.startsWith(`${treeId}-`)
              ? node.left
              : `${treeId}-${node.left}`
            : undefined,
          right: node.right
            ? node.right.startsWith(`${treeId}-`)
              ? node.right
              : `${treeId}-${node.right}`
            : undefined,
        },
      });
      affectedEntities.push(nodeId);

      if (node.left) {
        const leftId = node.left.startsWith(`${treeId}-`)
          ? node.left
          : `${treeId}-${node.left}`;
        const relId = `rel-${nodeId}-${leftId}`;
        nextRels.set(relId, {
          id: relId,
          source: nodeId,
          target: leftId,
          type: "leftOf",
          direction: "forward",
          label: "L",
          properties: {
            directed: true,
            branch: "left",
            originalType: "leftOf",
          },
        });
      }

      if (node.right) {
        const rightId = node.right.startsWith(`${treeId}-`)
          ? node.right
          : `${treeId}-${node.right}`;
        const relId = `rel-${nodeId}-${rightId}`;
        nextRels.set(relId, {
          id: relId,
          source: nodeId,
          target: rightId,
          type: "rightOf",
          direction: "forward",
          label: "R",
          properties: {
            directed: true,
            branch: "right",
            originalType: "rightOf",
          },
        });
      }

      if (node.children && Array.isArray(node.children)) {
        for (const child of node.children) {
          const childId = child.startsWith(`${treeId}-`)
            ? child
            : `${treeId}-${child}`;
          const relId = `rel-${nodeId}-${childId}`;
          nextRels.set(relId, {
            id: relId,
            source: nodeId,
            target: childId,
            type: "parentOf",
            direction: "forward",
            properties: {
              directed: true,
              originalType: "parentOf",
            },
          });
        }
      }
    }
  } else if (
    opType === "create_linked_list" &&
    Array.isArray((op as any).elements)
  ) {
    const list = op as any;
    const listId = list.id || "list";
    const isDoubly =
      list.variant === "doubly" ||
      list.doubly === true ||
      understandingConcept.toLowerCase().includes("doubl");

    // Collect all current elements in this list snapshot
    const currentListCanonicalIds = new Set<string>();
    const currentListValues = new Set<any>();
    for (let elIdx = 0; elIdx < list.elements.length; elIdx++) {
      const el = list.elements[elIdx];
      const rawId = el.id ? String(el.id) : undefined;
      const nodeId =
        rawId ||
        (el.value !== undefined ? `node-${el.value}` : `${listId}-${elIdx}`);
      currentListCanonicalIds.add(nodeId);
      if (el.value !== undefined) {
        currentListValues.add(el.value);
      }
    }

    // Clear existing list relationships for this list to prevent stale arrows
    for (const [rid, r] of nextRels.entries()) {
      if (
        r.type === "next" ||
        r.type === "previous" ||
        r.id.startsWith(`edge-${listId}`) ||
        r.id.startsWith("edge-node-") ||
        r.id.startsWith("rel-node-")
      ) {
        nextRels.delete(rid);
      }
    }

    // Purge any stale list nodes from nextEntities that belong to this list but are absent in this step,
    // or any old duplicate representations of nodes in this list
    const staleNodeIds: string[] = [];
    const seenValues = new Set<any>();
    for (const [eId, ent] of nextEntities.entries()) {
      const entListId =
        (ent.properties?.listId as string | undefined) ||
        (ent.properties?.containerId as string | undefined);
      const isListEntity =
        ent.type === "LinkedListNode" ||
        ent.semanticRole === "head" ||
        ent.semanticRole === "tail" ||
        ent.semanticRole === "list-node" ||
        entListId === listId ||
        eId.startsWith(`${listId}-`) ||
        eId.startsWith("node-");
      if (isListEntity) {
        const isCurrentVal =
          ent.value !== undefined && currentListValues.has(ent.value);
        if (!isCurrentVal) {
          staleNodeIds.push(eId);
        } else if (
          seenValues.has(ent.value) ||
          (!currentListCanonicalIds.has(eId) && !eId.startsWith("node-"))
        ) {
          staleNodeIds.push(eId);
        } else {
          seenValues.add(ent.value);
        }
      }
    }
    for (const sId of staleNodeIds) {
      nextEntities.delete(sId);
      affectedEntities.push(sId);
      for (const [rid, r] of nextRels.entries()) {
        if (r.source === sId || r.target === sId) {
          nextRels.delete(rid);
        }
      }
    }

    let prevNodeId: string | null = null;
    for (let elIdx = 0; elIdx < list.elements.length; elIdx++) {
      const el = list.elements[elIdx];
      const rawId = el.id ? String(el.id) : undefined;
      const nodeId =
        rawId ||
        (el.value !== undefined ? `node-${el.value}` : `${listId}-${elIdx}`);
      const existing = nextEntities.get(nodeId);
      const entObj: Entity = {
        id: nodeId,
        type: "LinkedListNode",
        label: String(el.value ?? el.label ?? elIdx),
        value: el.value,
        semanticRole:
          elIdx === 0
            ? "head"
            : elIdx === list.elements.length - 1
            ? "tail"
            : "list-node",
        properties: {
          ...(existing?.properties || {}),
          rawId: rawId || String(el.value ?? elIdx),
          listId,
          containerId: listId,
          index: elIdx,
          variant: isDoubly ? "doubly" : "singly",
          highlight: el.highlight ?? existing?.properties?.highlight,
        },
      };
      nextEntities.set(nodeId, entObj);
      affectedEntities.push(nodeId);

      if (rawId && rawId !== nodeId) {
        const aliasId = `${listId}-${rawId}`;
        if (!nextEntities.has(aliasId)) {
          nextEntities.set(aliasId, {
            ...entObj,
            id: aliasId,
            properties: {
              ...entObj.properties,
              isAliasOf: nodeId,
            },
          });
        }
      }

      if (prevNodeId) {
        const relNext = `edge-${prevNodeId}-${nodeId}`;
        nextRels.set(relNext, {
          id: relNext,
          source: prevNodeId,
          target: nodeId,
          type: "next",
          direction: "forward",
          label: "next",
          properties: { directed: true },
        });
        if (isDoubly) {
          const relPrev = `edge-${nodeId}-${prevNodeId}`;
          nextRels.set(relPrev, {
            id: relPrev,
            source: nodeId,
            target: prevNodeId,
            type: "previous",
            direction: "forward",
            label: "prev",
            properties: { directed: true },
          });
        }
      }
      prevNodeId = nodeId;
    }
  } else if (
    opType === "create_stack" &&
    Array.isArray((op as any).elements)
  ) {
    const stack = op as any;
    const stackId = stack.id || "stack";
    // Purge stale frames belonging to this stack beyond or from previous snapshot
    for (const [eId, ent] of nextEntities.entries()) {
      if (
        ent.properties?.containerId === stackId ||
        eId.startsWith(`${stackId}-`)
      ) {
        const idx = Number(
          ent.properties?.index ?? eId.replace(`${stackId}-`, ""),
        );
        if (!isNaN(idx) && idx >= stack.elements.length) {
          nextEntities.delete(eId);
          affectedEntities.push(eId);
        }
      }
    }
    for (let elIdx = 0; elIdx < stack.elements.length; elIdx++) {
      const el = stack.elements[elIdx];
      const frameId = `${stackId}-${elIdx}`;
      const existing = nextEntities.get(frameId);
      nextEntities.set(frameId, {
        id: frameId,
        type: "StackFrame",
        label: String(el.value ?? elIdx),
        value: el.value,
        semanticRole: elIdx === 0 ? "top" : "stack-element",
        properties: {
          ...(existing?.properties || {}),
          index: elIdx,
          containerId: stackId,
          stackLabel: stack.label,
          highlight: el.highlight,
        },
      });
      affectedEntities.push(frameId);
    }
  } else if (
    opType === "create_queue" &&
    Array.isArray((op as any).elements)
  ) {
    const queue = op as any;
    const queueId = queue.id || "queue";
    // Purge stale queue items when queue shrinks
    for (const [eId, ent] of nextEntities.entries()) {
      if (
        ent.properties?.containerId === queueId ||
        eId.startsWith(`${queueId}-`)
      ) {
        const idx = Number(
          ent.properties?.index ?? eId.replace(`${queueId}-`, ""),
        );
        if (!isNaN(idx) && idx >= queue.elements.length) {
          nextEntities.delete(eId);
          affectedEntities.push(eId);
        }
      }
    }
    for (let elIdx = 0; elIdx < queue.elements.length; elIdx++) {
      const el = queue.elements[elIdx];
      const cellId = `${queueId}-${elIdx}`;
      const existing = nextEntities.get(cellId);
      nextEntities.set(cellId, {
        id: cellId,
        type: "QueueItem",
        label: String(el.value ?? elIdx),
        value: el.value,
        semanticRole:
          elIdx === 0
            ? "front"
            : elIdx === queue.elements.length - 1
            ? "back"
            : "queue-element",
        properties: {
          ...(existing?.properties || {}),
          index: elIdx,
          containerId: queueId,
          queueLabel: queue.label,
          highlight: el.highlight,
          isSupporting: true,
        },
      });
      affectedEntities.push(cellId);
    }
  } else if (opType === "create_matrix") {
    const mat = op as any;
    const matId = mat.id || "matrix";
    const rowHighlight = mat.highlights?.[0]?.row;
    nextEntities.set(matId, {
      id: matId,
      type: "Table",
      label: mat.label || "Table",
      value: mat.label || "Table",
      semanticRole: "table",
      properties: {
        tableName: mat.label || "Table",
        columns: mat.colHeaders || [],
        headers: mat.colHeaders || [],
        rows: mat.rows || [],
        highlights: mat.highlights || [],
        highlightRowIndex: rowHighlight,
        isSupporting: true,
      },
    });
    affectedEntities.push(matId);
  } else if (
    opType === "create_array" &&
    Array.isArray((op as any).elements)
  ) {
    const arr = op as any;
    const arrId = arr.id || "array";

    // If this array replaces or merges previous containers, purge those obsolete containers
    const replacedContainers: string[] = Array.isArray(arr.replaces)
      ? arr.replaces
      : arr.replaces
      ? [arr.replaces]
      : Array.isArray(arr.sources)
      ? arr.sources
      : Array.isArray(arr.mergedFrom)
      ? arr.mergedFrom
      : [];
    for (const repId of replacedContainers) {
      if (repId === arrId) {
        continue;
      }
      const toPurge: string[] = [];
      for (const [eId, ent] of nextEntities.entries()) {
        if (
          ent.properties?.containerId === repId ||
          ent.properties?.parentContainer === repId ||
          eId.startsWith(`${repId}-`) ||
          eId === repId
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

    // Clean up stale cells previously belonging to this array beyond its new size
    for (const [eId, ent] of nextEntities.entries()) {
      if (
        ent.properties?.containerId === arrId ||
        eId.startsWith(`${arrId}-`)
      ) {
        const idx = Number(
          ent.properties?.index ?? eId.replace(`${arrId}-`, ""),
        );
        if (!isNaN(idx) && idx >= arr.elements.length) {
          nextEntities.delete(eId);
          affectedEntities.push(eId);
        }
      }
    }

    for (let elIdx = 0; elIdx < arr.elements.length; elIdx++) {
      const el = arr.elements[elIdx];
      const cellId = `${arrId}-${elIdx}`;
      const existing = nextEntities.get(cellId);
      nextEntities.set(cellId, {
        id: cellId,
        type: "ArrayCell",
        label: String(el.value ?? elIdx),
        value: el.value,
        semanticRole: "array-element",
        properties: {
          ...(existing?.properties || {}),
          index: elIdx,
          containerId: arrId,
          highlight: el.highlight ?? existing?.properties?.highlight,
        },
      });
      affectedEntities.push(cellId);
    }
  } else if (opType === "create_table") {
    const tbl = op as any;
    const tblId = tbl.id || "table-main";
    nextEntities.set(tblId, {
      id: tblId,
      type: "TablePrimitive",
      label: tbl.label || "Distance Table",
      semanticRole: "table",
      properties: {
        headers: tbl.headers || [],
        rows: tbl.rows || [],
        highlight: tbl.highlight,
        isSupporting: true,
      },
    });
    affectedEntities.push(tblId);
  } else {
    return false;
  }

  return true;
}
