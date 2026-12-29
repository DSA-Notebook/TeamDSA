import { renderGuide, rangeLabel } from "../structureGuides";
import { treeInfo, lostNodes, routeEdges } from "../../../../server/dsa/structureGuides";
import {
  newArrowElement,
  newElement,
  newElementWith,
  newTextElement,
  syncInvalidIndices,
} from "@excalidraw/element";
import { pointFrom, type LocalPoint } from "@excalidraw/math";
import type {
  ExcalidrawElement,
  ExcalidrawTextElement,
} from "@excalidraw/element/types";

import { createArrayCell } from "../../../ai/visual-primitives/array-cell";
import { createPointer } from "../../../ai/visual-primitives/pointer";
import {
  FONT_FAMILY,
  PALETTE,
  TOKENS,
  mapSemanticStateToEdgeTokens,
  mapSemanticStateToNodeTokens,
} from "../../../ai/visual-primitives/design-tokens";

import type {
  ArrayStructure,
  CallStackStructure,
  CanvasSelectionSummary,
  CanvasSelectionTarget,
  CanvasUserAnnotation,
  ComparisonOperandResolved,
  DpTableStructure,
  DsaHighlightStyle,
  DsaNode,
  DsaNotebookState,
  DsaPointer,
  DsaStructure,
  GraphStructure,
  HashMapStructure,
  LinkedListStructure,
  QueueStructure,
  StackStructure,
  TreeStructure,
  TrieStructure,
  UserCanvasSyncPayload,
} from "../../../../server/dsa/dsaStateModel";
import {
  ARRAY_START_X,
  ARRAY_START_Y,
  ARRAY_VERTICAL_SPACING,
  CELL_GAP,
  CELL_HEIGHT,
  CELL_WIDTH,
  VARIABLE_GAP,
  VARIABLE_HEIGHT,
  VARIABLE_MAX_ROW_WIDTH,
  VARIABLE_WIDTH,
  boxesOverlap,
  createCenteredText,
  mapHighlightToPrimitiveAndColors,
  stampDsaElement,
  stripStructureTitleSuffix,
  variableLayoutKey,
  type BoxBounds,
  type CellGeometry,
  type DsaLayoutOverrides,
} from "./primitives";
import { computeStructureOrigins } from "./layoutAndPointers";
import { renderDsaStateToElements } from "./renderState";

export function reconcileDsaCanvas(
  state: DsaNotebookState,
  currentElements: readonly ExcalidrawElement[],
  layoutOverrides: DsaLayoutOverrides = {},
): ExcalidrawElement[] {
  const preservedUserElements: ExcalidrawElement[] = [];
  const existingDsaByKey = new Map<string, ExcalidrawElement>();

  for (const el of currentElements) {
    if (el.isDeleted) continue;
    if (el.customData?.isDsaMcp) {
      const key = el.customData?.dsaKey as string | undefined;
      if (key) {
        existingDsaByKey.set(key, el);
      }
    } else {
      preservedUserElements.push(el);
    }
  }

  const freshDsaElements = renderDsaStateToElements(
    state,
    layoutOverrides,
    preservedUserElements,
  );
  const reconciledDsa = freshDsaElements.map((fresh) => {
    const key = fresh.customData?.dsaKey as string | undefined;
    const prev = key ? existingDsaByKey.get(key) : undefined;
    if (!prev || prev.type !== fresh.type) {
      return fresh;
    }

    const patch: Record<string, unknown> = {
      x: fresh.x,
      y: fresh.y,
      width: fresh.width,
      height: fresh.height,
      strokeColor: fresh.strokeColor,
      backgroundColor: fresh.backgroundColor,
      strokeWidth: fresh.strokeWidth,
      strokeStyle: fresh.strokeStyle,
      fillStyle: fresh.fillStyle,
      groupIds: fresh.groupIds,
      roundness: fresh.roundness,
      customData: fresh.customData,
    };
    if (fresh.type === "text") {
      patch.text = (fresh as ExcalidrawTextElement).text;
      patch.originalText = (fresh as ExcalidrawTextElement).originalText;
      patch.fontSize = (fresh as ExcalidrawTextElement).fontSize;
    }
    if (fresh.type === "arrow") {
      patch.points = (fresh as any).points;
      patch.startArrowhead = (fresh as any).startArrowhead;
      patch.endArrowhead = (fresh as any).endArrowhead;
    }

    return newElementWith(prev, patch as any);
  });

  return syncInvalidIndices([
    ...preservedUserElements,
    ...reconciledDsa,
  ]) as ExcalidrawElement[];
}

export interface ManualCanvasDetectionResult {
  hasSemanticUpdates: boolean;
  needsLocalReconcile: boolean;
  syncPayload: UserCanvasSyncPayload;
}

export function detectManualCanvasEdits(params: {
  prevElements: readonly ExcalidrawElement[];
  currentElements: readonly ExcalidrawElement[];
  selectedElementIds?: Record<string, boolean> | null;
  currentState: DsaNotebookState | null;
  layoutOverrides: DsaLayoutOverrides;
}): ManualCanvasDetectionResult {
  const {
    prevElements,
    currentElements,
    selectedElementIds,
    currentState,
    layoutOverrides,
  } = params;

  const prevById = new Map(prevElements.map((e) => [e.id, e]));
  const syncPayload: UserCanvasSyncPayload = {};
  let hasSemanticUpdates = false;
  let needsLocalReconcile = false;

  const movedArrayOrigins = new Map<string, { originX: number; originY: number }>();
  const movedVarOrigins = new Map<string, { originX: number; originY: number }>();

  const elementValueEdits: NonNullable<UserCanvasSyncPayload["elementValueEdits"]> =
    [];
  const variableValueEdits: NonNullable<
    UserCanvasSyncPayload["variableValueEdits"]
  > = [];
  const structureLabelEdits: NonNullable<
    UserCanvasSyncPayload["structureLabelEdits"]
  > = [];

  const structuresList = currentState ? Object.values(currentState.structures) : [];
  const expectedOrigins = currentState
    ? computeStructureOrigins(currentState, layoutOverrides)
    : new Map<string, { originX: number; originY: number }>();

  const VALUE_EDITABLE_KINDS = new Set([
    "array_cell",
    "linked_list_node",
    "stack_item",
    "queue_item",
    "tree_node",
    "dp_cell",
  ]);
  const STRUCTURE_ELEMENT_KINDS = new Set([
    "array_cell",
    "linked_list_node",
    "stack_item",
    "stack_frame",
    "queue_item",
    "queue_frame",
    "tree_node",
    "trie_node",
    "dp_cell",
    "hashmap_entry",
    "call_frame",
    "graph_node",
  ]);
  const nodePositionEdits: NonNullable<UserCanvasSyncPayload["nodePositionEdits"]> = [];
  const nodeValueEdits: NonNullable<UserCanvasSyncPayload["nodeValueEdits"]> = [];
  const pointerMoves: NonNullable<UserCanvasSyncPayload["pointerMoves"]> = [];

  // Pre-collect drop target boxes for pointer drag-to-rebind
  const pointerDropTargets: Array<{
    cx: number;
    cy: number;
    x: number;
    y: number;
    width: number;
    height: number;
    targetKind: "structure" | "node";
    structureId?: string;
    elementId: string;
    index?: number;
  }> = [];
  for (const el of currentElements) {
    if (el.isDeleted || !el.customData?.isDsaMcp) continue;
    if (el.customData.dsaSubRole !== "rect") continue;
    const dk = String(el.customData.dsaKind || "");
    if (dk === "canvas_node" && el.customData.dsaNodeId) {
      pointerDropTargets.push({
        cx: el.x + el.width / 2,
        cy: el.y + el.height / 2,
        x: el.x,
        y: el.y,
        width: el.width,
        height: el.height,
        targetKind: "node",
        elementId: String(el.customData.dsaNodeId),
      });
    } else if (
      (dk === "array_cell" ||
        dk === "linked_list_node" ||
        dk === "stack_item" ||
        dk === "queue_item" ||
        dk === "tree_node" ||
        dk === "graph_node") &&
      el.customData.dsaStructureId &&
      el.customData.dsaElementId
    ) {
      pointerDropTargets.push({
        cx: el.x + el.width / 2,
        cy: el.y + el.height / 2,
        x: el.x,
        y: el.y,
        width: el.width,
        height: el.height,
        targetKind: "structure",
        structureId: String(el.customData.dsaStructureId),
        elementId: String(el.customData.dsaElementId),
        index:
          el.customData.dsaIndex !== undefined
            ? Number(el.customData.dsaIndex)
            : undefined,
      });
    }
  }

  for (const el of currentElements) {
    if (el.isDeleted || !el.customData?.isDsaMcp) continue;
    const prev = prevById.get(el.id);

    const dsaKind = String(el.customData.dsaKind || "");
    const isArrayCellRect =
      dsaKind === "array_cell" && el.customData.dsaSubRole === "rect";
    const isGenericAnchor = Boolean(el.customData.dsaIsAnchor);

    if (
      (isArrayCellRect || isGenericAnchor) &&
      currentState &&
      el.customData.dsaStructureId
    ) {
      const structId = String(el.customData.dsaStructureId);
      const offsetX = Number(el.customData.dsaAnchorOffsetX ?? 0);
      const offsetY = Number(el.customData.dsaAnchorOffsetY ?? 0);
      const expectedOrigin = expectedOrigins.get(structId) ?? {
        originX: ARRAY_START_X,
        originY: ARRAY_START_Y,
      };
      const nextOriginX = Math.round(el.x - offsetX);
      const nextOriginY = Math.round(el.y - offsetY);
      if (
        Math.abs(nextOriginX - expectedOrigin.originX) > 1 ||
        Math.abs(nextOriginY - expectedOrigin.originY) > 1
      ) {
        if (!movedArrayOrigins.has(structId)) {
          movedArrayOrigins.set(structId, {
            originX: nextOriginX,
            originY: nextOriginY,
          });
        }
      }
    }

    // Drag-to-rebind pointer detection
    if (
      dsaKind === "pointer" &&
      (el.customData.dsaSubRole === "badge_rect" ||
        el.customData.dsaSubRole === "detached_rect") &&
      el.customData.dsaPointerId &&
      prev &&
      currentState
    ) {
      const movedDist = Math.hypot(el.x - prev.x, el.y - prev.y);
      if (movedDist > 16) {
        const pointerId = String(el.customData.dsaPointerId);
        // Probe center (and slightly below badge_rect where the arrow tip points)
        const probeX = el.x + el.width / 2;
        const probeY =
          el.customData.dsaSubRole === "badge_rect"
            ? el.y + el.height + 28
            : el.y + el.height / 2;
        let bestTarget: (typeof pointerDropTargets)[number] | null = null;
        let bestScore = Infinity;
        for (const t of pointerDropTargets) {
          const inPaddedBox =
            probeX >= t.x - 28 &&
            probeX <= t.x + t.width + 28 &&
            probeY >= t.y - 44 &&
            probeY <= t.y + t.height + 44;
          const dist = Math.hypot(probeX - t.cx, probeY - t.cy);
          const distDirect = Math.hypot(
            el.x + el.width / 2 - t.cx,
            el.y + el.height / 2 - t.cy,
          );
          const score = Math.min(dist, distDirect);
          if ((inPaddedBox || score < 90) && score < bestScore) {
            bestScore = score;
            bestTarget = t;
          }
        }
        if (bestTarget) {
          pointerMoves.push({
            pointerId,
            targetKind: bestTarget.targetKind,
            structureId: bestTarget.structureId,
            elementId: bestTarget.elementId,
            index: bestTarget.index ?? null,
          });
          needsLocalReconcile = true;
        } else {
          // Snap pointer cleanly back to its bound target so visual & logical never desync
          needsLocalReconcile = true;
        }
      }
    }

    if (
      el.customData.dsaKind === "variable" &&
      el.customData.dsaSubRole === "rect" &&
      el.customData.dsaVariableName &&
      currentState
    ) {
      // Compare against immutable expected coordinates in customData because
      // Excalidraw mutates el.x / el.y in place during drags (prev === el).
      const expectedX =
        typeof el.customData.dsaExpectedX === "number"
          ? el.customData.dsaExpectedX
          : prev?.x;
      const expectedY =
        typeof el.customData.dsaExpectedY === "number"
          ? el.customData.dsaExpectedY
          : prev?.y;
      if (
        expectedX !== undefined &&
        expectedY !== undefined &&
        (Math.abs(el.x - expectedX) > 1 || Math.abs(el.y - expectedY) > 1)
      ) {
        movedVarOrigins.set(String(el.customData.dsaVariableName), {
          originX: Math.round(el.x),
          originY: Math.round(el.y),
        });
      }
    }

    if (
      el.type === "text" &&
      el.customData.dsaSubRole === "title" &&
      el.customData.dsaStructureId &&
      currentState
    ) {
      const currentText = (el as ExcalidrawTextElement).text.replace(/\r?\n/g, " ");
      const prevText =
        prev && prev.type === "text"
          ? (prev as ExcalidrawTextElement).text.replace(/\r?\n/g, " ")
          : currentText;
      if (currentText !== prevText) {
        const cleanLabel = stripStructureTitleSuffix(currentText);
        const structId = String(el.customData.dsaStructureId);
        if (cleanLabel && currentState.structures[structId]) {
          structureLabelEdits.push({
            structureId: structId,
            label: cleanLabel,
          });
        }
      }
    }

    if (
      el.type === "text" &&
      VALUE_EDITABLE_KINDS.has(dsaKind) &&
      el.customData.dsaSubRole === "value" &&
      el.customData.dsaStructureId &&
      el.customData.dsaElementId
    ) {
      const currentText = (el as ExcalidrawTextElement).text.replace(/\r?\n/g, "");
      const prevText =
        prev && prev.type === "text"
          ? (prev as ExcalidrawTextElement).text.replace(/\r?\n/g, "")
          : String(el.customData.dsaValue ?? "");
      if (currentText !== prevText) {
        const structId = String(el.customData.dsaStructureId);
        elementValueEdits.push({
          arrayId: dsaKind === "array_cell" ? structId : undefined,
          structureId: structId,
          elementId: String(el.customData.dsaElementId),
          index:
            el.customData.dsaIndex !== undefined
              ? Number(el.customData.dsaIndex)
              : undefined,
          row:
            el.customData.dsaRow !== undefined
              ? Number(el.customData.dsaRow)
              : undefined,
          col:
            el.customData.dsaCol !== undefined
              ? Number(el.customData.dsaCol)
              : undefined,
          value: currentText,
        });
      }
    }

    // Free-form canvas node drag detection
    if (
      dsaKind === "canvas_node" &&
      el.customData.dsaSubRole === "rect" &&
      el.customData.dsaNodeId &&
      currentState?.nodes?.[String(el.customData.dsaNodeId)]
    ) {
      const nodeId = String(el.customData.dsaNodeId);
      const modelNode = currentState.nodes[nodeId];
      if (Math.abs(el.x - modelNode.x) > 1 || Math.abs(el.y - modelNode.y) > 1) {
        nodePositionEdits.push({
          nodeId,
          x: Math.round(el.x),
          y: Math.round(el.y),
        });
      }
    }

    // Free-form canvas node inline edit detection
    if (
      el.type === "text" &&
      dsaKind === "canvas_node" &&
      el.customData.dsaSubRole === "value" &&
      el.customData.dsaNodeId
    ) {
      const currentText = (el as ExcalidrawTextElement).text.replace(/\r?\n/g, "");
      const prevText =
        prev && prev.type === "text"
          ? (prev as ExcalidrawTextElement).text.replace(/\r?\n/g, "")
          : String(el.customData.dsaValue ?? "");
      if (currentText !== prevText) {
        nodeValueEdits.push({
          nodeId: String(el.customData.dsaNodeId),
          value: currentText,
        });
      }
    }

    if (
      el.type === "text" &&
      dsaKind === "graph_node" &&
      el.customData.dsaSubRole === "label" &&
      el.customData.dsaStructureId &&
      el.customData.dsaElementId
    ) {
      const currentText = (el as ExcalidrawTextElement).text.replace(/\r?\n/g, "");
      const prevText =
        prev && prev.type === "text"
          ? (prev as ExcalidrawTextElement).text.replace(/\r?\n/g, "")
          : String(el.customData.dsaValue ?? "");
      if (currentText !== prevText) {
        elementValueEdits.push({
          structureId: String(el.customData.dsaStructureId),
          elementId: String(el.customData.dsaElementId),
          value: currentText,
        });
      }
    }

    if (
      el.type === "text" &&
      el.customData.dsaKind === "variable" &&
      el.customData.dsaSubRole === "value"
    ) {
      const currentText = (el as ExcalidrawTextElement).text.replace(/\r?\n/g, "");
      const prevText =
        prev && prev.type === "text"
          ? (prev as ExcalidrawTextElement).text.replace(/\r?\n/g, "")
          : String(el.customData.dsaValue ?? "");
      if (currentText !== prevText) {
        variableValueEdits.push({
          name: String(el.customData.dsaVariableName),
          value: currentText,
        });
      }
    }

    if (
      el.type === "text" &&
      el.customData.dsaKind === "variable" &&
      el.customData.dsaSubRole === "name" &&
      el.customData.dsaVariableName
    ) {
      const currentText = (el as ExcalidrawTextElement).text.replace(/\r?\n/g, " ").trim();
      const prevText =
        prev && prev.type === "text"
          ? (prev as ExcalidrawTextElement).text.replace(/\r?\n/g, " ").trim()
          : currentText;
      if (currentText !== prevText) {
        const eqIdx = currentText.indexOf("=");
        if (eqIdx !== -1) {
          const rhs = currentText.slice(eqIdx + 1).trim();
          if (rhs) {
            variableValueEdits.push({
              name: String(el.customData.dsaVariableName),
              value: `= ${rhs}`,
            });
          }
        }
      }
    }
  }

  for (const [arrayId, origin] of movedArrayOrigins.entries()) {
    layoutOverrides[arrayId] = origin;
    needsLocalReconcile = true;
  }

  for (const [varName, origin] of movedVarOrigins.entries()) {
    layoutOverrides[variableLayoutKey(varName)] = origin;
    needsLocalReconcile = true;
  }

  if (structureLabelEdits.length > 0) {
    syncPayload.structureLabelEdits = structureLabelEdits;
    hasSemanticUpdates = true;
    needsLocalReconcile = true;
  }

  if (elementValueEdits.length > 0) {
    syncPayload.elementValueEdits = elementValueEdits;
    hasSemanticUpdates = true;
  }

  if (variableValueEdits.length > 0) {
    syncPayload.variableValueEdits = variableValueEdits;
    hasSemanticUpdates = true;
  }

  if (nodePositionEdits.length > 0) {
    syncPayload.nodePositionEdits = nodePositionEdits;
    hasSemanticUpdates = true;
    needsLocalReconcile = true;
  }

  if (nodeValueEdits.length > 0) {
    syncPayload.nodeValueEdits = nodeValueEdits;
    hasSemanticUpdates = true;
  }

  if (pointerMoves.length > 0) {
    syncPayload.pointerMoves = pointerMoves;
    hasSemanticUpdates = true;
    needsLocalReconcile = true;
  }

  // Detect explicit deletion of entire DSA structures, pointers, or variables
  if (currentState) {
    const prevStructures = new Set<string>();
    const currStructures = new Set<string>();
    const prevPointers = new Set<string>();
    const currPointers = new Set<string>();
    const prevVars = new Set<string>();
    const currVars = new Set<string>();

    for (const el of prevElements) {
      if (el.isDeleted || !el.customData?.isDsaMcp) continue;
      const k = String(el.customData.dsaKind || "");
      if (STRUCTURE_ELEMENT_KINDS.has(k) && el.customData.dsaStructureId) {
        prevStructures.add(String(el.customData.dsaStructureId));
      } else if (k === "pointer" && el.customData.dsaPointerId) {
        prevPointers.add(String(el.customData.dsaPointerId));
      } else if (k === "variable" && el.customData.dsaVariableName) {
        prevVars.add(String(el.customData.dsaVariableName));
      }
    }

    for (const el of currentElements) {
      if (el.isDeleted || !el.customData?.isDsaMcp) continue;
      const k = String(el.customData.dsaKind || "");
      if (STRUCTURE_ELEMENT_KINDS.has(k) && el.customData.dsaStructureId) {
        currStructures.add(String(el.customData.dsaStructureId));
      } else if (k === "pointer" && el.customData.dsaPointerId) {
        currPointers.add(String(el.customData.dsaPointerId));
      } else if (k === "variable" && el.customData.dsaVariableName) {
        currVars.add(String(el.customData.dsaVariableName));
      }
    }

    const deletedStructureIds = Array.from(prevStructures).filter(
      (id) => !currStructures.has(id) && Boolean(currentState.structures[id]),
    );
    const deletedPointerIds = Array.from(prevPointers).filter(
      (id) => !currPointers.has(id) && Boolean(currentState.pointers[id]),
    );
    const deletedVariableNames = Array.from(prevVars).filter(
      (name) => !currVars.has(name) && Boolean(currentState.variables[name]),
    );

    if (deletedStructureIds.length > 0) {
      syncPayload.deletedStructureIds = deletedStructureIds;
      hasSemanticUpdates = true;
    }
    if (deletedPointerIds.length > 0) {
      syncPayload.deletedPointerIds = deletedPointerIds;
      hasSemanticUpdates = true;
    }
    if (deletedVariableNames.length > 0) {
      syncPayload.deletedVariableNames = deletedVariableNames;
      for (const name of deletedVariableNames) {
        delete layoutOverrides[variableLayoutKey(name)];
      }
      hasSemanticUpdates = true;
    }

    const prevNodes = new Set<string>();
    const currNodes = new Set<string>();
    const prevEdges = new Set<string>();
    const currEdges = new Set<string>();
    for (const el of prevElements) {
      if (el.isDeleted || !el.customData?.isDsaMcp) continue;
      if (el.customData.dsaKind === "canvas_node" && el.customData.dsaNodeId) {
        prevNodes.add(String(el.customData.dsaNodeId));
      } else if (el.customData.dsaKind === "canvas_edge" && el.customData.dsaEdgeId) {
        prevEdges.add(String(el.customData.dsaEdgeId));
      }
    }
    for (const el of currentElements) {
      if (el.isDeleted || !el.customData?.isDsaMcp) continue;
      if (el.customData.dsaKind === "canvas_node" && el.customData.dsaNodeId) {
        currNodes.add(String(el.customData.dsaNodeId));
      } else if (el.customData.dsaKind === "canvas_edge" && el.customData.dsaEdgeId) {
        currEdges.add(String(el.customData.dsaEdgeId));
      }
    }
    const deletedNodeIds = Array.from(prevNodes).filter(
      (id) => !currNodes.has(id) && Boolean(currentState.nodes?.[id]),
    );
    const deletedEdgeIds = Array.from(prevEdges).filter(
      (id) => !currEdges.has(id) && Boolean(currentState.edges?.[id]),
    );
    if (deletedNodeIds.length > 0) {
      syncPayload.deletedNodeIds = deletedNodeIds;
      hasSemanticUpdates = true;
    }
    if (deletedEdgeIds.length > 0) {
      syncPayload.deletedEdgeIds = deletedEdgeIds;
      hasSemanticUpdates = true;
    }
  }

  // Collect user-created annotations & drawings (all non-DSA elements)
  const userAnnotations: CanvasUserAnnotation[] = [];
  for (const el of currentElements) {
    if (el.isDeleted || el.customData?.isDsaMcp) continue;
    userAnnotations.push({
      id: el.id,
      type: el.type,
      text: el.type === "text" ? (el as ExcalidrawTextElement).text : undefined,
      x: Math.round(el.x),
      y: Math.round(el.y),
      width: Math.round(el.width),
      height: Math.round(el.height),
    });
  }

  const prevAnnotationsJson = JSON.stringify(
    currentState?.userAnnotations ?? [],
  );
  if (JSON.stringify(userAnnotations) !== prevAnnotationsJson) {
    syncPayload.userAnnotations = userAnnotations;
    hasSemanticUpdates = true;
  }

  // Extract current selection summary
  const selectedIds = selectedElementIds
    ? Object.entries(selectedElementIds)
        .filter(([, selected]) => Boolean(selected))
        .map(([id]) => id)
    : [];

  const elById = new Map(
    currentElements.filter((e) => !e.isDeleted).map((e) => [e.id, e]),
  );
  const dsaTargets: CanvasSelectionTarget[] = [];
  const seenTargets = new Set<string>();

  for (const id of selectedIds) {
    const el = elById.get(id);
    if (!el) continue;
    if (el.customData?.isDsaMcp) {
      const kind = el.customData.dsaKind as string | undefined;
      if (kind === "array_cell") {
        const key = `el:${String(el.customData.dsaElementId)}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "array_element",
            structureId: String(el.customData.dsaStructureId),
            elementId: String(el.customData.dsaElementId),
            index: Number(el.customData.dsaIndex),
          });
        }
      } else if (kind === "linked_list_node") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `ll:${sid}:${eid ?? "frame"}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "linked_list_node",
            structureId: sid,
            elementId: eid,
            index: el.customData.dsaIndex !== undefined ? Number(el.customData.dsaIndex) : undefined,
          });
        }
      } else if (kind === "stack_item" || kind === "stack_frame") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `stack:${sid}:${eid ?? "frame"}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "stack_item",
            structureId: sid,
            elementId: eid,
            index: el.customData.dsaIndex !== undefined ? Number(el.customData.dsaIndex) : undefined,
          });
        }
      } else if (kind === "queue_item" || kind === "queue_frame") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `queue:${sid}:${eid ?? "frame"}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "queue_item",
            structureId: sid,
            elementId: eid,
            index: el.customData.dsaIndex !== undefined ? Number(el.customData.dsaIndex) : undefined,
          });
        }
      } else if (kind === "tree_node") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `tree:${sid}:${eid ?? "frame"}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "tree_node",
            structureId: sid,
            elementId: eid,
          });
        }
      } else if (kind === "graph_node") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `graph_node:${sid}:${eid ?? "frame"}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "graph_node",
            structureId: sid,
            elementId: eid,
          });
        }
      } else if (kind === "graph_edge") {
        const sid = String(el.customData.dsaStructureId);
        const edgeId = el.customData.dsaEdgeId ? String(el.customData.dsaEdgeId) : undefined;
        const key = `graph_edge:${sid}:${edgeId ?? ""}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "graph_edge",
            structureId: sid,
            edgeId,
          });
        }
      } else if (kind === "trie_node") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `trie:${sid}:${eid ?? ""}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({ kind: "trie_node", structureId: sid, elementId: eid });
        }
      } else if (kind === "dp_cell") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `dp:${sid}:${eid ?? ""}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "dp_cell",
            structureId: sid,
            elementId: eid,
            row: el.customData.dsaRow !== undefined ? Number(el.customData.dsaRow) : undefined,
            col: el.customData.dsaCol !== undefined ? Number(el.customData.dsaCol) : undefined,
          });
        }
      } else if (kind === "hashmap_entry") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `hm:${sid}:${eid ?? "frame"}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "hashmap_entry",
            structureId: sid,
            elementId: eid,
            index: el.customData.dsaIndex !== undefined ? Number(el.customData.dsaIndex) : undefined,
          });
        }
      } else if (kind === "call_frame") {
        const sid = String(el.customData.dsaStructureId);
        const eid = el.customData.dsaElementId ? String(el.customData.dsaElementId) : undefined;
        const key = `cs:${sid}:${eid ?? "frame"}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "call_frame",
            structureId: sid,
            elementId: eid,
            index: el.customData.dsaIndex !== undefined ? Number(el.customData.dsaIndex) : undefined,
          });
        }
      } else if (kind === "canvas_node") {
        const nodeId = el.customData.dsaNodeId ? String(el.customData.dsaNodeId) : undefined;
        const key = `cnode:${nodeId ?? ""}`;
        if (nodeId && !seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({ kind: "canvas_node", nodeId });
        }
      } else if (kind === "canvas_edge") {
        const edgeId = el.customData.dsaEdgeId ? String(el.customData.dsaEdgeId) : undefined;
        const key = `cedge:${edgeId ?? ""}`;
        if (edgeId && !seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({ kind: "canvas_edge", edgeId });
        }
      } else if (kind === "pointer") {
        const key = `ptr:${String(el.customData.dsaPointerId)}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "pointer",
            pointerId: String(el.customData.dsaPointerId),
            structureId: el.customData.dsaStructureId
              ? String(el.customData.dsaStructureId)
              : undefined,
          });
        }
      } else if (kind === "variable") {
        const key = `var:${String(el.customData.dsaVariableName)}`;
        if (!seenTargets.has(key)) {
          seenTargets.add(key);
          dsaTargets.push({
            kind: "variable",
            variableName: String(el.customData.dsaVariableName),
          });
        }
      }
    } else {
      dsaTargets.push({
        kind: "annotation",
        annotationId: el.id,
      });
    }
  }

  const selection: CanvasSelectionSummary = {
    elementIds: selectedIds,
    dsaTargets,
  };
  const prevSelJson = JSON.stringify(
    currentState?.selection ?? { elementIds: [], dsaTargets: [] },
  );
  if (JSON.stringify(selection) !== prevSelJson) {
    syncPayload.selection = selection;
    hasSemanticUpdates = true;
  }

  return {
    hasSemanticUpdates,
    needsLocalReconcile,
    syncPayload,
  };
}
