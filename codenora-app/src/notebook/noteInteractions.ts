/**
 * DSA Notebook — Pure Canvas Interaction Helpers (Section 16)
 *
 * Drag-to-attach proximity detection, union bounding box computation for
 * multi-object section creation, and empty-canvas hit testing.
 */

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { DsaNotebookState } from "../../../server/dsa/dsaStateModel";
import type {
  CodeCanvasBlock,
  NoteAttachment,
  NotebookBlock,
  SectionBlock,
} from "./notebookTypes";
import { getEstimatedBlockHeight } from "./notebookUtils";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AttachSuggestion {
  attachment: NoteAttachment;
  anchor: { x: number; y: number };
  label: string;
  distance: number;
}

function rectToRectDistance(a: Rect, b: Rect): number {
  const dx = Math.max(0, b.x - (a.x + a.width), a.x - (b.x + b.width));
  const dy = Math.max(0, b.y - (a.y + a.height), a.y - (b.y + b.height));
  return Math.hypot(dx, dy);
}

/**
 * Finds the nearest attachable pointer, node, DSA structure, or code block
 * within `maxDistance` scene pixels edge-to-edge of the dragged note.
 */
export function findNearbyAttachSuggestion(
  dragRect: Rect,
  dragBlockId: string,
  blocks: readonly NotebookBlock[],
  dsaState: DsaNotebookState | null | undefined,
  sceneElements: readonly ExcalidrawElement[],
  maxDistance = 76,
): AttachSuggestion | null {
  let best: AttachSuggestion | null = null;
  const consider = (cand: AttachSuggestion) => {
    if (cand.distance > maxDistance) return;
    // Slight preference for pointers & nodes when nearly equidistant
    const effDist =
      cand.attachment.kind === "pointer"
        ? cand.distance - 10
        : cand.attachment.kind === "node"
          ? cand.distance - 6
          : cand.distance;
    const bestEff = best
      ? best.attachment.kind === "pointer"
        ? best.distance - 10
        : best.attachment.kind === "node"
          ? best.distance - 6
          : best.distance
      : Infinity;
    if (effDist < bestEff) {
      best = cand;
    }
  };

  // 1. Pointers (auto-follow)
  for (const el of sceneElements) {
    if (el.isDeleted) continue;
    if (
      el.customData?.dsaKind === "pointer" &&
      el.customData?.dsaSubRole === "badge_rect"
    ) {
      const pointerId = String(el.customData?.dsaPointerId ?? "");
      const pointerName = String(el.customData?.dsaPointerName ?? pointerId);
      if (!pointerId) continue;
      const dist = rectToRectDistance(dragRect, el);
      consider({
        attachment: { kind: "pointer", pointerId, pointerName },
        anchor: { x: el.x + el.width / 2, y: el.y },
        label: `ptr: ${pointerName}`,
        distance: dist,
      });
    }
  }

  // 2. DSA Structures (grouped bounding boxes)
  const structBounds = new Map<string, Rect>();
  for (const el of sceneElements) {
    if (el.isDeleted) continue;
    const sid = el.customData?.dsaStructureId as string | undefined;
    if (!sid) continue;
    const cur = structBounds.get(sid);
    if (!cur) {
      structBounds.set(sid, {
        x: el.x,
        y: el.y,
        width: el.width,
        height: el.height,
      });
    } else {
      const x1 = Math.min(cur.x, el.x);
      const y1 = Math.min(cur.y, el.y);
      const x2 = Math.max(cur.x + cur.width, el.x + el.width);
      const y2 = Math.max(cur.y + cur.height, el.y + el.height);
      structBounds.set(sid, { x: x1, y: y1, width: x2 - x1, height: y2 - y1 });
    }
  }
  for (const [sid, rect] of structBounds.entries()) {
    const struct = dsaState?.structures?.[sid];
    const label = struct?.label?.trim() || sid;
    const dist = rectToRectDistance(dragRect, rect);
    consider({
      attachment: { kind: "structure", structureId: sid, label },
      anchor: { x: rect.x + rect.width / 2, y: rect.y },
      label,
      distance: dist,
    });
  }

  // 3. Freeform DSA nodes
  for (const node of Object.values(dsaState?.nodes ?? {})) {
    const rect: Rect = { x: node.x, y: node.y, width: 64, height: 56 };
    const dist = rectToRectDistance(dragRect, rect);
    consider({
      attachment: {
        kind: "node",
        nodeId: node.nodeId,
        label: String(node.value ?? node.nodeId),
      },
      anchor: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
      label: `node ${node.value ?? node.nodeId}`,
      distance: dist,
    });
  }

  // 4. Nearby code blocks (attach to line 1 by default)
  for (const b of blocks) {
    if (b.kind !== "code" || b.id === dragBlockId || b.collapsed) continue;
    const cb = b as CodeCanvasBlock;
    const rect: Rect = {
      x: cb.x,
      y: cb.y,
      width: cb.width,
      height: getEstimatedBlockHeight(cb),
    };
    const dist = rectToRectDistance(dragRect, rect);
    consider({
      attachment: { kind: "code_line", codeBlockId: cb.id, line: 1 },
      anchor: { x: cb.x + cb.width, y: cb.y + 51 },
      label: `${cb.title || "code"}:L1`,
      distance: dist,
    });
  }

  return best;
}

export function computeUnionBounds(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function hitTestExcalidrawElements(
  scenePt: { x: number; y: number },
  elements: readonly ExcalidrawElement[],
  pad = 6,
): boolean {
  for (const el of elements) {
    if (el.isDeleted) continue;
    if (
      scenePt.x >= el.x - pad &&
      scenePt.x <= el.x + el.width + pad &&
      scenePt.y >= el.y - pad &&
      scenePt.y <= el.y + el.height + pad
    ) {
      return true;
    }
  }
  return false;
}

export function hitTestNonSectionBlocks(
  scenePt: { x: number; y: number },
  blocks: readonly NotebookBlock[],
): boolean {
  for (const b of blocks) {
    if (b.kind === "section") {
      // Only treat the section header bar as occupied so double-clicking empty interior lets you write!
      if (
        scenePt.x >= b.x &&
        scenePt.x <= b.x + b.width &&
        scenePt.y >= b.y &&
        scenePt.y <= b.y + 38
      ) {
        return true;
      }
      continue;
    }
    const h = getEstimatedBlockHeight(b);
    if (
      scenePt.x >= b.x &&
      scenePt.x <= b.x + b.width &&
      scenePt.y >= b.y &&
      scenePt.y <= b.y + h
    ) {
      return true;
    }
  }
  return false;
}

export function buildSectionAroundRects(
  rects: readonly Rect[],
  existing: readonly NotebookBlock[],
  title: string,
  tint: SectionBlock["tint"] = "blue",
  makeId: (prefix: string) => string,
): SectionBlock | null {
  const union = computeUnionBounds(rects);
  if (!union) return null;
  const padX = 28;
  const padTop = 52;
  const padBottom = 28;
  const now = Date.now();
  return {
    id: makeId("sec"),
    kind: "section",
    title: title.trim() || "New Section",
    tint,
    x: Math.round(union.x - padX),
    y: Math.round(union.y - padTop),
    width: Math.max(300, Math.round(union.width + padX * 2)),
    height: Math.max(180, Math.round(union.height + padTop + padBottom)),
    orderIndex: existing.filter((b) => b.kind === "section").length,
    createdAt: now,
    updatedAt: now,
  };
}
