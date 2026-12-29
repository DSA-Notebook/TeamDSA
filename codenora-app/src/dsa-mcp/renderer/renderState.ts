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
import { renderArrayStructure } from "./arrayRenderer";
import { renderLinkedListStructure } from "./linkedListRenderer";
import { renderQueueStructure, renderStackStructure } from "./stackQueueRenderer";
import { renderGraphStructure, renderTreeStructure } from "./treeGraphRenderer";
import { renderDpTableStructure, renderTrieStructure } from "./trieDpRenderer";
import { getFreeformNodeDimensions, renderFreeformNodesAndEdges } from "./freeformRenderer";
import { renderCallStackStructure, renderHashMapStructure } from "./hashMapCallStackRenderer";
import {
  computeStructureOrigins,
  estimateStructureSize,
  renderPointersForStructure,
} from "./layoutAndPointers";

export function renderDsaStateToElements(
  state: DsaNotebookState,
  layoutOverrides: DsaLayoutOverrides = {},
  userElements: readonly ExcalidrawElement[] = [],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const cellGeomByElementId = new Map<string, CellGeometry>();
  const rectByKey = new Map<string, ExcalidrawElement>();
  const occupiedBoxes: BoxBounds[] = userElements
    .filter((e) => !e.isDeleted)
    .map((e) => ({
      x: e.x,
      y: e.y,
      width: Math.max(e.width, 40),
      height: Math.max(e.height, 24),
    }));

  const structures = Object.values(state.structures);
  const origins = computeStructureOrigins(state, layoutOverrides);
  let maxBottomY = ARRAY_START_Y;
  let hasBelowPointers = false;
  for (const ptr of Object.values(state.pointers)) {
    if (ptr.placement === "below" && ptr.targetElementId && !ptr.detachedReason) {
      hasBelowPointers = true;
    }
  }

  structures.forEach((structure) => {
    const origin = origins.get(structure.id) ?? {
      originX: ARRAY_START_X,
      originY: ARRAY_START_Y,
    };
    const { originX, originY } = origin;

    let structEls: ExcalidrawElement[] = [];
    switch (structure.kind) {
      case "array":
        structEls = renderArrayStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "linked_list":
        structEls = renderLinkedListStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "stack":
        structEls = renderStackStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "queue":
        structEls = renderQueueStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "tree":
        structEls = renderTreeStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "graph":
        structEls = renderGraphStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "trie":
        structEls = renderTrieStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "dp_table":
        structEls = renderDpTableStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "hashmap":
        structEls = renderHashMapStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
      case "call_stack":
        structEls = renderCallStackStructure(
          structure,
          originX,
          originY,
          state,
          cellGeomByElementId,
          rectByKey,
          occupiedBoxes,
        );
        break;
    }
    elements.push(...structEls);
    const guide=renderGuide(structure,state,originX,originY,cellGeomByElementId,{x:originX,y:originY,...estimateStructureSize(structure)});
    elements.push(...guide);
    occupiedBoxes.push(...guide);

    const attachedPointers = Object.values(state.pointers).filter(
      (p) => p.targetStructureId === structure.id,
    );
    const pointerEls = renderPointersForStructure(
      structure,
      originX,
      originY,
      attachedPointers,
      cellGeomByElementId,
      occupiedBoxes,
    );
    elements.push(...pointerEls);

    const windowCount = Object.values(state.windows ?? {}).filter(
      w => w.structureId === structure.id,
    ).length;
    const arrayFooter = (hasBelowPointers ? (windowCount?132:104) : windowCount ? 68 : 48)
      + Math.max(0, windowCount - 1) * 28;
    const est = estimateStructureSize(structure);
    // Only main-column structures push down the primary variable row when side-column aux structures sit to the right
    const isInMainColumn = originX <= ARRAY_START_X + 260;
    if (isInMainColumn) {
      maxBottomY = Math.max(
        maxBottomY,
        originY +
          (structure.kind === "array"
            ? CELL_HEIGHT + arrayFooter
            : est.height + (hasBelowPointers ? 56 : 16)),
      );
    }
  });

  // Render free-form building-block nodes & edges, plus pointers attached to them
  const freeformEls = renderFreeformNodesAndEdges(
    state,
    cellGeomByElementId,
    rectByKey,
    occupiedBoxes,
  );
  elements.push(...freeformEls);

  const canvasNodePointers = Object.values(state.pointers).filter(
    (p) =>
      p.targetKind === "node" ||
      p.targetKind === "null" ||
      p.targetStructureId === "__canvas__",
  );
  for (const n of Object.values(state.nodes ?? {})) {
    maxBottomY = Math.max(maxBottomY, n.y + 104);
  }
  if (canvasNodePointers.length > 0) {
    const dummyAnchor: ArrayStructure = {
      kind: "array",
      id: "__canvas__",
      elements: [],
      createdAt: 0,
      updatedAt: 0,
    };
    const hasNullCanvasPtrs = canvasNodePointers.some(
      (p) => !p.targetElementId || Boolean(p.detachedReason),
    );
    elements.push(
      ...renderPointersForStructure(
        dummyAnchor,
        ARRAY_START_X,
        maxBottomY + 6,
        canvasNodePointers,
        cellGeomByElementId,
        occupiedBoxes,
      ),
    );
    if (hasNullCanvasPtrs) {
      maxBottomY += 46;
    }
  }

  // Render Variables (Wrapped Multi-Row Grid of Literal & Live Reactive Formula Cards)
  const variables = Object.values(state.variables);
  const varsOrigin = layoutOverrides.__variables__ ?? {
    originX: ARRAY_START_X,
    originY:
      structures.length > 0 || Object.keys(state.nodes ?? {}).length > 0
        ? maxBottomY + 24
        : ARRAY_START_Y,
  };

  let varCursorX = varsOrigin.originX;
  let varCursorY = varsOrigin.originY;
  let varsBottomY = varsOrigin.originY;
  variables.forEach((variable) => {
    const headerText = variable.expression
      ? `${variable.name} = ${variable.expression}`
      : variable.name;
    const cardW = Math.max(VARIABLE_WIDTH, Math.ceil(headerText.length * 8.2) + 34);
    const pinnedOverride = layoutOverrides[variableLayoutKey(variable.name)];
    if (
      varCursorX > varsOrigin.originX &&
      varCursorX + cardW > varsOrigin.originX + VARIABLE_MAX_ROW_WIDTH
    ) {
      varCursorX = varsOrigin.originX;
      varCursorY += VARIABLE_HEIGHT + VARIABLE_GAP;
    }
    const slotX = varCursorX;
    const slotY = varCursorY;
    varCursorX += cardW + VARIABLE_GAP;

    const vx = pinnedOverride ? pinnedOverride.originX : slotX;
    const vy = pinnedOverride ? pinnedOverride.originY : slotY;
    varsBottomY = Math.max(varsBottomY, vy + VARIABLE_HEIGHT);
    const groupId = `var_group_${variable.name}`;
    const isAssertion = Boolean(variable.isAssertion);
    const assertionPass = isAssertion && !variable.evaluationError && Boolean(variable.value);
    const styleTokens = variable.evaluationError
      ? {
          stroke: PALETTE.rose500,
          fill: PALETTE.rose50,
          textPrimary: PALETTE.rose600,
          strokeWidth: 1.8,
        }
      : isAssertion
        ? assertionPass
          ? {
              stroke: PALETTE.emerald500,
              fill: PALETTE.emerald50,
              textPrimary: PALETTE.emerald600,
              strokeWidth: 2,
            }
          : {
              stroke: PALETTE.rose500,
              fill: PALETTE.rose50,
              textPrimary: PALETTE.rose600,
              strokeWidth: 1.8,
            }
        : mapSemanticStateToNodeTokens(variable.highlight);

    const rect = newElement({
      type: "rectangle",
      x: vx,
      y: vy,
      width: cardW,
      height: VARIABLE_HEIGHT,
      strokeColor: styleTokens.stroke,
      backgroundColor: styleTokens.fill,
      fillStyle: "solid",
      strokeWidth: styleTokens.strokeWidth,
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const nameText = createCenteredText(
      {
        text: headerText,
        fontSize: 11.5,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: variable.evaluationError
          ? PALETTE.rose600
          : isAssertion
            ? assertionPass
              ? PALETTE.emerald600
              : PALETTE.rose600
            : PALETTE.slate500,
        groupIds: [groupId],
      },
      vx + cardW / 2,
      vy + 17,
    );
    const valStr = variable.evaluationError
      ? "ERR"
      : isAssertion
        ? assertionPass
          ? "✓ PASS"
          : "✗ FAIL"
        : variable.isGoal
          ? variable.value ? (variable.name === "done" ? "Done" : "Found") : variable.name === "done" ? "In progress" : "Searching"
        : variable.value === null
          ? "null"
          : String(variable.value);
    const valueText = createCenteredText(
      {
        text: valStr,
        fontSize: 18,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: styleTokens.textPrimary,
        groupIds: [groupId],
      },
      vx + cardW / 2,
      vy + 41,
    );

    const stampedRect = stampDsaElement(rect, {
      dsaKey: `variable:${variable.name}:rect`,
      dsaKind: "variable",
      dsaVariableName: variable.name,
      dsaSubRole: "rect",
      dsaValue: variable.value,
      dsaExpectedX: Math.round(vx),
      dsaExpectedY: Math.round(vy),
    });
    rectByKey.set(`var:${variable.name}`, stampedRect);
    occupiedBoxes.push({
      x: vx,
      y: vy,
      width: cardW,
      height: VARIABLE_HEIGHT,
    });

    elements.push(
      stampedRect,
      stampDsaElement(nameText, {
        dsaKey: `variable:${variable.name}:name`,
        dsaKind: "variable",
        dsaVariableName: variable.name,
        dsaSubRole: "name",
      }),
      stampDsaElement(valueText, {
        dsaKey: `variable:${variable.name}:value`,
        dsaKind: "variable",
        dsaVariableName: variable.name,
        dsaSubRole: "value",
        dsaValue: variable.value,
      }),
    );
  });

  // Render Comparisons (perimeter-routed arrows + dynamically sized badge)
  const cmpOriginY =
    variables.length > 0
      ? varsBottomY + 28
      : maxBottomY + 28;

  state.comparisons.forEach((cmp, idx) => {
    const resolveRect = (op: ComparisonOperandResolved) =>
      op.kind === "array_element" || op.kind === "structure_node"
        ? rectByKey.get(`el:${op.elementId}`)
        : rectByKey.get(`var:${op.variableName}`);

    const leftRect = resolveRect(cmp.left);
    const rightRect = resolveRect(cmp.right);

    if (leftRect && rightRect) {
      const leftBottomClear =
        leftRect.customData?.dsaKind === "array_cell"
          ? leftRect.y + leftRect.height + 26
          : leftRect.y + leftRect.height + 6;
      const rightTopClear = rightRect.y - 6;

      let startX = leftRect.x + leftRect.width / 2;
      let startY = leftBottomClear;
      let points: LocalPoint[];

      if (Math.abs(leftRect.y - rightRect.y) < 20) {
        // Same row (e.g. comparing two array elements): route cleanly beneath index labels
        const endX = rightRect.x + rightRect.width / 2;
        const dipY = Math.max(leftBottomClear, rightRect.y + rightRect.height + 26) + 20;
        points = [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(0, dipY - startY),
          pointFrom<LocalPoint>(endX - startX, dipY - startY),
          pointFrom<LocalPoint>(endX - startX, 0),
        ];
      } else if (leftRect.y < rightRect.y) {
        // Left is above right (e.g. array cell -> variable card below)
        const endX = rightRect.x + rightRect.width / 2;
        const endY = rightTopClear;
        points = [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(endX - startX, endY - startY),
        ];
      } else {
        // Left is below right
        startY = leftRect.y - 6;
        const endX = rightRect.x + rightRect.width / 2;
        const endY =
          rightRect.customData?.dsaKind === "array_cell"
            ? rightRect.y + rightRect.height + 26
            : rightRect.y + rightRect.height + 6;
        points = [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(endX - startX, endY - startY),
        ];
      }

      const arrowStroke =
        cmp.result === true
          ? PALETTE.green600
          : cmp.result === false
            ? PALETTE.rose600
            : PALETTE.indigo500;

      const arrow = newArrowElement({
        type: "arrow",
        x: startX,
        y: startY,
        width: 1,
        height: 1,
        points,
        startArrowhead: null,
        endArrowhead: "arrow",
        strokeColor: arrowStroke,
        strokeStyle: "dashed",
        strokeWidth: 2,
        roughness: 0,
      });
      elements.push(
        stampDsaElement(arrow, {
          dsaKey: `comparison:${cmp.id}:arrow`,
          dsaKind: "comparison",
          dsaComparisonId: cmp.id,
          dsaSubRole: "arrow",
        }),
      );
    }

    const badgeText = cmp.label ? `${cmp.label}: ${cmp.summary}` : cmp.summary;
    const badgeColor =
      cmp.result === true
        ? {
            stroke: PALETTE.green500,
            fill: PALETTE.green50,
            text: PALETTE.green600,
          }
        : cmp.result === false
          ? {
              stroke: PALETTE.rose500,
              fill: PALETTE.rose50,
              text: PALETTE.rose600,
            }
          : {
              stroke: PALETTE.indigo500,
              fill: PALETTE.indigo50,
              text: PALETTE.indigo600,
            };

    const probeLabel = createCenteredText(
      {
        text: badgeText,
        fontSize: 13,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: badgeColor.text,
      },
      0,
      0,
    );
    const measuredTextW =
      probeLabel.width > 0 ? probeLabel.width : badgeText.length * 8.4;
    const badgeWidth = Math.max(240, Math.ceil(measuredTextW) + 38);
    const badgeHeight = Math.max(40, Math.ceil(probeLabel.height || 18) + 20);
    const badgeX = ARRAY_START_X;
    const badgeY = cmpOriginY + idx * (badgeHeight + 12);
    const groupId = `cmp_group_${cmp.id}`;

    const badgeRect = newElement({
      type: "rectangle",
      x: badgeX,
      y: badgeY,
      width: badgeWidth,
      height: badgeHeight,
      strokeColor: badgeColor.stroke,
      backgroundColor: badgeColor.fill,
      fillStyle: "solid",
      strokeWidth: 1.5,
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const badgeLabel = createCenteredText(
      {
        text: badgeText,
        fontSize: 13,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: badgeColor.text,
        groupIds: [groupId],
      },
      badgeX + badgeWidth / 2,
      badgeY + badgeHeight / 2,
    );
    elements.push(
      stampDsaElement(badgeRect, {
        dsaKey: `comparison:${cmp.id}:rect`,
        dsaKind: "comparison",
        dsaComparisonId: cmp.id,
        dsaSubRole: "rect",
      }),
      stampDsaElement(badgeLabel, {
        dsaKey: `comparison:${cmp.id}:label`,
        dsaKind: "comparison",
        dsaComparisonId: cmp.id,
        dsaSubRole: "label",
      }),
    );
  });

  return elements;
}

