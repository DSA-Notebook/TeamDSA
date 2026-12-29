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
import { getFreeformNodeDimensions } from "./freeformRenderer";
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

export function estimateStructureSize(struct: DsaStructure): { width: number; height: number } {
  switch (struct.kind) {
    case "array":
      return {
        width: Math.max(120, struct.elements.length * (CELL_WIDTH + CELL_GAP)),
        height: 120,
      };
    case "linked_list":
      return {
        width: Math.max(220, 84 + Math.max(1, struct.nodes.length) * (struct.doubly ? 154 : 132) + 60),
        height: struct.relink?170:120,
      };
    case "stack": {
      const slots = Math.max(struct.items.length, struct.capacity ?? 0, 3);
      return {
        width: 260,
        height: slots * 50 + 68,
      };
    }
    case "queue":
      return {
        width: Math.max(300, Math.max(3, struct.items.length) * (CELL_WIDTH + CELL_GAP) + 120),
        height: 150,
      };
    case "tree": {
      const count = Object.keys(struct.nodes).length;
      const depth = Math.max(1,treeInfo(struct).height+1);
      return {
        width: Math.max(240, count * 84),
        height: depth * 96 + 70,
      };
    }
    case "graph": {
      const n = Object.keys(struct.nodes).length;
      const r = n <= 2 ? 60 : Math.max(105, Math.min(220, n * 34));
      return {
        width: Math.max(320,r*2+110)+(struct.guide?.showTable?294:0),
        height: Math.max(r*2+110,struct.guide?.showTable?n*29+48:0),
      };
    }
    case "trie": {
      const count = Object.keys(struct.nodes).length;
      return {
        width: Math.max(220, count * 68),
        height: Math.max(180, Math.ceil(Math.log2(count + 1)) * 90 + 60),
      };
    }
    case "dp_table":
      return {
        width: Math.max(200, struct.cols * 58 + 40),
        height: struct.rows * 44 + 70,
      };
    case "hashmap":
      return {
        width: struct.variant === "set" ? Math.max(180, Math.min(420, struct.entries.length * 70)) : 200,
        height: Math.max(70, (struct.variant === "set" ? Math.ceil(Math.max(1, struct.entries.length) / 5) * 44 : Math.max(1, struct.entries.length) * 38) + 46),
      };
    case "call_stack":
      return {
        width: struct.showTree===false?244:640+20*Math.max(0,...(struct.calls??[]).map(c=>c.depth)),
        height: Math.max(76,struct.showTree===false?0:(struct.calls?.length??0)*34+20, Math.max(1, struct.frames.length) * 46 + 44),
      };
  }
}

export function computeStructureOrigins(
  state: DsaNotebookState,
  layoutOverrides: DsaLayoutOverrides = {},
): Map<string, { originX: number; originY: number }> {
  const origins = new Map<string, { originX: number; originY: number }>();
  const structures = Object.values(state.structures);
  // Free-form nodes and manually positioned structures share the same scene.
  // Reserve their bounds before placing automatic rows and the side column.
  const occupied: BoxBounds[] = Object.values(state.nodes ?? {}).map(node => {
    const { width, height } = getFreeformNodeDimensions(node);
    // A circular return edge and a below-node pointer extend beyond the cell.
    const list = node.kind === "list_node" || node.kind === "doubly_list_node";
    return { x: node.x, y: node.y, width, height: height + (list ? 80 : 0) };
  });
  for (const structure of structures) {
    const override = layoutOverrides[structure.id] ?? state.bundleOrigins?.[structure.id];
    if (override) {
      origins.set(structure.id, override);
      occupied.push({
        x: override.originX, y: override.originY, ...estimateStructureSize(structure),
      });
    }
  }

  occupied.sort((a, b) => a.y - b.y);
  let cursorY = ARRAY_START_Y;
  let sideCursorY = ARRAY_START_Y;
  const primaryWidth = structures.reduce((width, struct, index) =>
    index && (struct.kind === "hashmap" || struct.kind === "call_stack")
      ? width : Math.max(width, estimateStructureSize(struct).width), 320);

  structures.forEach((struct, index) => {
    if (origins.has(struct.id)) return;
    const side = index > 0 && (struct.kind === "hashmap" || struct.kind === "call_stack");
    const x = side ? ARRAY_START_X + primaryWidth + 64 : ARRAY_START_X;
    const { width, height } = estimateStructureSize(struct);
    let y = side ? sideCursorY : cursorY;
    const clearance = struct.kind==="dp_table"&&struct.guide?130:102;
    for (const box of occupied) {
      if (x >= box.x + box.width + 20 || x + width + 20 <= box.x) continue;
      if (y - clearance < box.y + box.height && y + height + 24 > box.y) {
        y = box.y + box.height + clearance;
      }
    }
    origins.set(struct.id, { originX: x, originY: y });
    occupied.push({ x, y, width, height });
    const bands=Object.values(state.windows??{}).filter(w=>w.structureId===struct.id).length;
    const below=Object.values(state.pointers).some(p=>p.targetStructureId===struct.id&&p.placement==="below");
    const nextGap=height+110+(struct.kind==="array"?28*bands:0)+(below?64:0);
    if (side) sideCursorY = y + nextGap;
    else cursorY = y + nextGap;
  });

  return origins;
}

export function renderPointersForStructure(
  structure: DsaStructure,
  originX: number,
  originY: number,
  pointers: DsaPointer[],
  cellGeomByElementId: Map<string, CellGeometry>,
  occupiedBoxes: BoxBounds[],
): ExcalidrawElement[] {
  const elements: ExcalidrawElement[] = [];
  const boundGroups = new Map<string, DsaPointer[]>();
  const detached: DsaPointer[] = [];

  for (const ptr of pointers) {
    if (!ptr.targetElementId || Boolean(ptr.detachedReason)) {
      detached.push(ptr);
      continue;
    }
    const groupKey = `${ptr.targetElementId}:${ptr.placement}`;
    const list = boundGroups.get(groupKey) || [];
    list.push(ptr);
    boundGroups.set(groupKey, list);
  }

  for (const group of boundGroups.values()) {
    group.forEach((ptr, slotIdx) => {
      const geom = ptr.targetElementId
        ? cellGeomByElementId.get(ptr.targetElementId)
        : undefined;
      if (!geom) return;

      const temp=/^temp(?:orary)?\d*$/i.test(ptr.name);
      const labelTextEl = createCenteredText(
        {
          text: ptr.name,
          fontSize: 13,
          fontFamily: FONT_FAMILY.MONO,
          strokeColor:temp?"#92400e":ptr.color || PALETTE.purple600,
        },
        0,
        0,
      );
      const pillW = Math.max(30, Math.ceil(labelTextEl.width) + 16);
      const pillH = 24;
      const spread = (slotIdx - (group.length - 1) / 2) * (pillW + 8);
      const anchorX = geom.x + geom.width / 2 + spread;
      const stroke = temp?"#b45309":ptr.color || PALETTE.purple600;
      const groupId = `ptr_${ptr.id}-group`;

      if (ptr.placement === "above") {
        const pillCenterY = geom.y - 54;
        const arrowStartY = pillCenterY + pillH / 2 + 2;
        const arrowTargetY = geom.y - 6;

        const prim = createPointer({
          id: `ptr_${ptr.id}`,
          x: anchorX,
          y: arrowStartY,
          targetX: anchorX,
          targetY: arrowTargetY,
          label: ptr.name,
          highlight: "target",
          placement: "above",
        });

        const badgeRect = newElement({
          type: "rectangle",
          x: Math.round(anchorX - pillW / 2),
          y: Math.round(pillCenterY - pillH / 2),
          width: pillW,
          height: pillH,
          strokeColor: stroke,
          backgroundColor:temp?"#fef3c7":PALETTE.purple50,
          fillStyle: "solid",
          strokeWidth: 1.5,
          roughness: 0,
          roundness: { type: 3 },
          groupIds: [groupId],
        });

        const badgeLabel = createCenteredText(
          {
            text: ptr.name,
            fontSize: 13,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: stroke,
            groupIds: [groupId],
          },
          anchorX,
          pillCenterY,
        );

        const arrowEl = prim.allElements.find((e) => e.type === "arrow");
        elements.push(
          stampDsaElement(badgeRect, {
            dsaKey: `pointer:${ptr.id}:badge_rect`,
            dsaKind: "pointer",
            dsaPointerId: ptr.id,
            dsaPointerName: ptr.name,
            dsaStructureId: ptr.targetStructureId,
            dsaElementId: ptr.targetElementId,
            dsaIndex: ptr.targetIndex,
            dsaSubRole: "badge_rect",
          }),
          stampDsaElement(badgeLabel, {
            dsaKey: `pointer:${ptr.id}:label`,
            dsaKind: "pointer",
            dsaPointerId: ptr.id,
            dsaPointerName: ptr.name,
            dsaStructureId: ptr.targetStructureId,
            dsaElementId: ptr.targetElementId,
            dsaIndex: ptr.targetIndex,
            dsaSubRole: "label",
          }),
        );
        if (arrowEl) {
          elements.push(
            stampDsaElement(
              newElementWith(arrowEl, { strokeColor: stroke, groupIds: [groupId] }),
              {
                dsaKey: `pointer:${ptr.id}:arrow`,
                dsaKind: "pointer",
                dsaPointerId: ptr.id,
                dsaPointerName: ptr.name,
                dsaStructureId: ptr.targetStructureId,
                dsaElementId: ptr.targetElementId,
                dsaIndex: ptr.targetIndex,
                dsaSubRole: "arrow",
              },
            ),
          );
        }

        occupiedBoxes.push({
          x: badgeRect.x,
          y: badgeRect.y,
          width: pillW,
          height: arrowTargetY - badgeRect.y,
        });
      } else {
        const arrowTargetY = geom.y + geom.height + 28;
        const arrowStartY = geom.y + geom.height + 58;
        const pillCenterY = arrowStartY + pillH / 2 + 4;

        const prim = createPointer({
          id: `ptr_${ptr.id}`,
          x: anchorX,
          y: arrowStartY,
          targetX: anchorX,
          targetY: arrowTargetY,
          label: ptr.name,
          highlight: "target",
          placement: "below",
        });

        const badgeRect = newElement({
          type: "rectangle",
          x: Math.round(anchorX - pillW / 2),
          y: Math.round(pillCenterY - pillH / 2),
          width: pillW,
          height: pillH,
          strokeColor: stroke,
          backgroundColor:temp?"#fef3c7":PALETTE.purple50,
          fillStyle: "solid",
          strokeWidth: 1.5,
          roughness: 0,
          roundness: { type: 3 },
          groupIds: [groupId],
        });

        const badgeLabel = createCenteredText(
          {
            text: ptr.name,
            fontSize: 13,
            fontFamily: FONT_FAMILY.MONO,
            strokeColor: stroke,
            groupIds: [groupId],
          },
          anchorX,
          pillCenterY,
        );

        const arrowEl = prim.allElements.find((e) => e.type === "arrow");
        elements.push(
          stampDsaElement(badgeRect, {
            dsaKey: `pointer:${ptr.id}:badge_rect`,
            dsaKind: "pointer",
            dsaPointerId: ptr.id,
            dsaPointerName: ptr.name,
            dsaStructureId: ptr.targetStructureId,
            dsaElementId: ptr.targetElementId,
            dsaIndex: ptr.targetIndex,
            dsaSubRole: "badge_rect",
          }),
          stampDsaElement(badgeLabel, {
            dsaKey: `pointer:${ptr.id}:label`,
            dsaKind: "pointer",
            dsaPointerId: ptr.id,
            dsaPointerName: ptr.name,
            dsaStructureId: ptr.targetStructureId,
            dsaElementId: ptr.targetElementId,
            dsaIndex: ptr.targetIndex,
            dsaSubRole: "label",
          }),
        );
        if (arrowEl) {
          elements.push(
            stampDsaElement(
              newElementWith(arrowEl, { strokeColor: stroke, groupIds: [groupId] }),
              {
                dsaKey: `pointer:${ptr.id}:arrow`,
                dsaKind: "pointer",
                dsaPointerId: ptr.id,
                dsaPointerName: ptr.name,
                dsaStructureId: ptr.targetStructureId,
                dsaElementId: ptr.targetElementId,
                dsaIndex: ptr.targetIndex,
                dsaSubRole: "arrow",
              },
            ),
          );
        }

        occupiedBoxes.push({
          x: badgeRect.x,
          y: arrowTargetY,
          width: pillW,
          height: badgeRect.y + pillH - arrowTargetY,
        });
      }
    });
  }

  // Render detached & intentional null pointers visibly while staying inside the viewport
  const isCanvasDummy = structure.id === "__canvas__";
  const estRight = isCanvasDummy
    ? originX
    : originX + estimateStructureSize(structure).width + 28;
  detached.forEach((ptr, idx) => {
    const isIntentionalNull = ptr.targetKind === "null" && !ptr.detachedReason;
    const strokeCol = isIntentionalNull
      ? ptr.color || PALETTE.purple600
      : PALETTE.rose500;
    const textCol = isIntentionalNull
      ? ptr.color || PALETTE.purple600
      : PALETTE.rose600;
    const fillCol = isIntentionalNull ? PALETTE.slate50 : PALETTE.rose50;
    const labelStr = `${ptr.name} -> null`;
    const measured = createCenteredText(
      {
        text: labelStr,
        fontSize: 12.5,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: textCol,
      },
      0,
      0,
    );
    const badgeW = Math.max(114, Math.ceil(measured.width) + 24);
    const badgeH = 28;

    // For intentional canvas null pointers, place neatly near originX; for detached structure pointers, place beside structure
    let badgeX = isCanvasDummy ? originX + idx * (badgeW + 12) : estRight;
    let badgeY = isCanvasDummy ? originY : originY + idx * 40;
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate: BoxBounds = {
        x: badgeX,
        y: badgeY,
        width: badgeW,
        height: badgeH,
      };
      if (!occupiedBoxes.some((b) => boxesOverlap(candidate, b, 10))) {
        break;
      }
      if (attempt < 6) {
        badgeY += 40;
      } else if (attempt === 6) {
        badgeX = originX;
        badgeY = Math.max(110, originY - 136);
      } else {
        badgeX += badgeW + 14;
      }
    }

    occupiedBoxes.push({
      x: badgeX,
      y: badgeY,
      width: badgeW,
      height: badgeH,
    });

    const groupId = `ptr_detached_${ptr.id}`;
    const box = newElement({
      type: "rectangle",
      x: badgeX,
      y: badgeY,
      width: badgeW,
      height: badgeH,
      strokeColor: strokeCol,
      backgroundColor: fillCol,
      fillStyle: "solid",
      strokeWidth: 1.5,
      strokeStyle: "dashed",
      roughness: 0,
      roundness: { type: 3 },
      groupIds: [groupId],
    });
    const text = createCenteredText(
      {
        text: labelStr,
        fontSize: 12.5,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: textCol,
        groupIds: [groupId],
      },
      badgeX + badgeW / 2,
      badgeY + badgeH / 2,
    );
    elements.push(
      stampDsaElement(box, {
        dsaKey: `pointer_detached:${ptr.id}:rect`,
        dsaKind: "pointer",
        dsaPointerId: ptr.id,
        dsaPointerName: ptr.name,
        dsaStructureId: ptr.targetStructureId,
        dsaSubRole: "detached_rect",
      }),
      stampDsaElement(text, {
        dsaKey: `pointer_detached:${ptr.id}:label`,
        dsaKind: "pointer",
        dsaPointerId: ptr.id,
        dsaPointerName: ptr.name,
        dsaStructureId: ptr.targetStructureId,
        dsaSubRole: "detached_label",
      }),
    );
  });

  return elements;
}

