import type React from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { DsaNotebookState } from "../../../../server/dsa/dsaStateModel";
import {
  findNearbyAttachSuggestion,
  type AttachSuggestion,
} from "../noteInteractions";
import type {
  CodeCanvasBlock,
  NoteAttachment,
  NotebookBlock,
  RichTextBlock,
  StickyNoteBlock,
} from "../notebookTypes";
import {
  getBlocksInsideSection,
  getEstimatedBlockHeight,
} from "../notebookUtils";

export interface CanvasPointerActionsParams {
  blocks: readonly NotebookBlock[];
  blocksRef: MutableRefObject<readonly NotebookBlock[]>;
  dsaState?: DsaNotebookState | null;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  getDocWin: () => { doc: Document | undefined; win: Window | undefined };
  zoomRef: MutableRefObject<number>;
  multiSelectedIdsRef: MutableRefObject<Set<string>>;
  dragAttachHintRef: MutableRefObject<{
    blockId: string;
    suggestion: AttachSuggestion;
  } | null>;
  lastAnchorsRef: MutableRefObject<Map<string, { x: number; y: number }>>;
  activeTextareaRef: MutableRefObject<HTMLTextAreaElement | null>;
  onChangeBlocks: (next: NotebookBlock[]) => void;
  onShiftRegion?: (
    bounds: { x: number; y: number; width: number; height: number },
    dx: number,
    dy: number,
  ) => void;
  updateBlock: (id: string, patch: Partial<NotebookBlock>) => void;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setMultiSelectedIds: Dispatch<SetStateAction<Set<string>>>;
  setDragAttachHint: Dispatch<
    SetStateAction<{
      blockId: string;
      suggestion: AttachSuggestion;
    } | null>
  >;
  setCopiedCodeId: Dispatch<SetStateAction<string | null>>;
}

export function createCanvasPointerActions({
  blocks,
  blocksRef,
  dsaState,
  excalidrawAPI,
  getDocWin,
  zoomRef,
  multiSelectedIdsRef,
  dragAttachHintRef,
  lastAnchorsRef,
  activeTextareaRef,
  onChangeBlocks,
  onShiftRegion,
  updateBlock,
  setSelectedId,
  setMultiSelectedIds,
  setDragAttachHint,
  setCopiedCodeId,
}: CanvasPointerActionsParams) {
  // Forward unhandled wheel events to Excalidraw canvas so zoom/pan feels seamless
  const handleWheelPassThrough = (e: React.WheelEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      (target?.closest(".lesson-body,.lesson-track,.lesson-options") &&
        !e.ctrlKey &&
        !e.metaKey) ||
      target?.closest(".nb-code-view") ||
      target?.closest(".nb-sticky-body") ||
      target?.tagName === "TEXTAREA"
    ) {
      return;
    }
    const { doc, win } = getDocWin();
    const canvasEl = doc?.querySelector(
      ".excalidraw__canvas",
    ) as HTMLCanvasElement | null;
    const winGlobal = win as (Window & typeof globalThis) | undefined;
    if (canvasEl && winGlobal?.WheelEvent) {
      canvasEl.dispatchEvent(
        new winGlobal.WheelEvent("wheel", {
          deltaX: e.deltaX,
          deltaY: e.deltaY,
          deltaMode: e.deltaMode,
          clientX: e.clientX,
          clientY: e.clientY,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          shiftKey: e.shiftKey,
          altKey: e.altKey,
          bubbles: true,
          cancelable: true,
        }),
      );
    }
  };

  // Pointer drag helper (handles both single blocks and Section + contained children + Excalidraw elements)
  const startDrag = (e: React.PointerEvent, block: NotebookBlock) => {
    if (block.locked || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, input, select, textarea")) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(block.id);

    const { win } = getDocWin();
    if (!win) return;

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = block.x;
    const origY = block.y;
    const origWidth = block.width;
    const origHeight =
      block.kind === "section" ? block.height : getEstimatedBlockHeight(block);

    const isPartOfMultiDrag =
      block.kind !== "section" &&
      !e.shiftKey &&
      multiSelectedIdsRef.current.size > 1 &&
      multiSelectedIdsRef.current.has(block.id);

    const childIds =
      block.kind === "section"
        ? new Set(
            getBlocksInsideSection(blocksRef.current, block.id).map(
              (c) => c.id,
            ),
          )
        : isPartOfMultiDrag
        ? new Set(
            Array.from(multiSelectedIdsRef.current).filter((id) => {
              if (id === block.id) return false;
              const blk = blocksRef.current.find((b) => b.id === id);
              return Boolean(blk && !blk.locked && blk.kind !== "section");
            }),
          )
        : new Set<string>();
    const childOrigins = new Map<string, { x: number; y: number }>();
    for (const b of blocksRef.current) {
      if (childIds.has(b.id)) {
        childOrigins.set(b.id, { x: b.x, y: b.y });
      }
    }

    let lastDx = 0;
    let lastDy = 0;
    let didMove = false;
    const supportsDragAttach =
      !isPartOfMultiDrag &&
      (block.kind === "sticky" || block.kind === "richtext");
    dragAttachHintRef.current = null;

    const onMove = (mv: PointerEvent) => {
      const z = zoomRef.current || 1;
      const dx = Math.round((mv.clientX - startClientX) / z);
      const dy = Math.round((mv.clientY - startClientY) / z);
      const stepDx = dx - lastDx;
      const stepDy = dy - lastDy;
      if (stepDx === 0 && stepDy === 0) return;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) didMove = true;

      const curBounds = {
        x: origX + lastDx,
        y: origY + lastDy,
        width: origWidth,
        height: origHeight,
      };
      const nextBounds = {
        x: origX + dx,
        y: origY + dy,
        width: origWidth,
        height: origHeight,
      };
      lastDx = dx;
      lastDy = dy;

      const now = Date.now();
      const next = blocksRef.current.map((b) => {
        if (b.id === block.id) {
          return { ...b, x: origX + dx, y: origY + dy, updatedAt: now };
        }
        const co = childOrigins.get(b.id);
        if (co) {
          return { ...b, x: co.x + dx, y: co.y + dy, updatedAt: now };
        }
        return b;
      });
      onChangeBlocks(next);

      if (block.kind === "section" && onShiftRegion) {
        onShiftRegion(curBounds, stepDx, stepDy);
      }

      if (supportsDragAttach) {
        const suggestion = findNearbyAttachSuggestion(
          nextBounds,
          block.id,
          next,
          dsaState,
          excalidrawAPI?.getSceneElements?.() ?? [],
          76,
        );
        if (suggestion) {
          const hint = { blockId: block.id, suggestion };
          dragAttachHintRef.current = hint;
          setDragAttachHint(hint);
        } else if (dragAttachHintRef.current) {
          dragAttachHintRef.current = null;
          setDragAttachHint(null);
        }
      }
    };

    const onUp = () => {
      win.removeEventListener("pointermove", onMove);
      win.removeEventListener("pointerup", onUp);
      const hint = dragAttachHintRef.current;
      dragAttachHintRef.current = null;
      setDragAttachHint(null);
      if (hint && hint.blockId === block.id) {
        lastAnchorsRef.current.set(block.id, hint.suggestion.anchor);
        updateBlock(block.id, { attachment: hint.suggestion.attachment });
      } else if (isPartOfMultiDrag && !didMove) {
        setMultiSelectedIds(new Set([block.id]));
        setSelectedId(block.id);
      }
    };

    win.addEventListener("pointermove", onMove);
    win.addEventListener("pointerup", onUp);
  };

  const startResize = (
    e: React.PointerEvent,
    block: NotebookBlock,
    mode: "width" | "both",
  ) => {
    if (block.locked || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const { win } = getDocWin();
    if (!win) return;

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origW = block.width;
    const origH =
      block.kind === "section"
        ? block.height
        : block.height ?? getEstimatedBlockHeight(block);

    const minW = block.kind === "section" ? 240 : 180;
    const minH = block.kind === "section" ? 140 : 100;

    const onMove = (mv: PointerEvent) => {
      const z = zoomRef.current || 1;
      const nextW = Math.max(
        minW,
        Math.round(origW + (mv.clientX - startClientX) / z),
      );
      const patch: Partial<NotebookBlock> = { width: nextW };
      if (mode === "both") {
        patch.height = Math.max(
          minH,
          Math.round(origH + (mv.clientY - startClientY) / z),
        );
      }
      updateBlock(block.id, patch);
    };

    const onUp = () => {
      win.removeEventListener("pointermove", onMove);
      win.removeEventListener("pointerup", onUp);
    };

    win.addEventListener("pointermove", onMove);
    win.addEventListener("pointerup", onUp);
  };

  const applyRichTextFormat = (
    block: RichTextBlock | StickyNoteBlock,
    wrapper: {
      prefix: string;
      suffix?: string;
      linePrefix?: string;
      placeholder?: string;
    },
  ) => {
    const ta = activeTextareaRef.current;
    const cur = block.content;
    if (!ta) {
      updateBlock(block.id, {
        content: `${cur}${cur ? "\n" : ""}${
          wrapper.linePrefix ?? wrapper.prefix
        }${wrapper.placeholder ?? "text"}${wrapper.suffix ?? ""}`,
      });
      return;
    }
    const start = ta.selectionStart ?? cur.length;
    const end = ta.selectionEnd ?? cur.length;
    const selected = cur.slice(start, end);

    let nextContent: string;
    let nextCursorStart: number;
    let nextCursorEnd: number;

    if (wrapper.linePrefix) {
      const lineStart = cur.lastIndexOf("\n", start - 1) + 1;
      const before = cur.slice(0, lineStart);
      const after = cur.slice(lineStart);
      nextContent = `${before}${wrapper.linePrefix}${after}`;
      nextCursorStart = start + wrapper.linePrefix.length;
      nextCursorEnd = end + wrapper.linePrefix.length;
    } else {
      const inner = selected || wrapper.placeholder || "text";
      const suffix = wrapper.suffix ?? wrapper.prefix;
      nextContent = `${cur.slice(0, start)}${
        wrapper.prefix
      }${inner}${suffix}${cur.slice(end)}`;
      nextCursorStart = start + wrapper.prefix.length;
      nextCursorEnd = nextCursorStart + inner.length;
    }

    updateBlock(block.id, { content: nextContent });
    const { win } = getDocWin();
    win?.requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(nextCursorStart, nextCursorEnd);
    });
  };

  const handleCopyCode = async (block: CodeCanvasBlock) => {
    const { win } = getDocWin();
    try {
      await win?.navigator?.clipboard?.writeText(block.code);
      setCopiedCodeId(block.id);
      win?.setTimeout(
        () => setCopiedCodeId((id) => (id === block.id ? null : id)),
        1600,
      );
    } catch {
      // Ignore clipboard failures in headless contexts
    }
  };

  // Resolve semantic attachment anchor coordinates in Excalidraw scene space
  const resolveAttachmentAnchor = (
    att: NoteAttachment,
  ): { x: number; y: number } | null => {
    if (att.kind === "code_line") {
      const codeBlock = blocksRef.current.find(
        (b): b is CodeCanvasBlock =>
          b.kind === "code" && b.id === att.codeBlockId,
      );
      if (!codeBlock || codeBlock.collapsed) return null;
      return {
        x: codeBlock.x + codeBlock.width,
        y: codeBlock.y + 42 + (att.line - 0.5) * 18.6,
      };
    }

    const els = excalidrawAPI?.getSceneElements?.() ?? [];
    if (att.kind === "pointer") {
      const ptrEl = els.find(
        (e) =>
          !e.isDeleted &&
          e.customData?.dsaKind === "pointer" &&
          (e.customData?.dsaPointerId === att.pointerId ||
            e.customData?.dsaPointerName === att.pointerName) &&
          e.customData?.dsaSubRole === "badge_rect",
      );
      if (ptrEl) {
        return { x: ptrEl.x + ptrEl.width / 2, y: ptrEl.y };
      }
      return null;
    }

    if (att.kind === "node") {
      const nodeEl = els.find(
        (e) => !e.isDeleted && e.customData?.dsaNodeId === att.nodeId,
      );
      if (nodeEl) {
        return {
          x: nodeEl.x + nodeEl.width / 2,
          y: nodeEl.y + nodeEl.height / 2,
        };
      }
      const dsaNode = dsaState?.nodes?.[att.nodeId];
      if (dsaNode) return { x: dsaNode.x + 32, y: dsaNode.y + 28 };
      return null;
    }

    if (att.kind === "element") {
      const targetEl = els.find(
        (e) =>
          !e.isDeleted &&
          e.customData?.dsaStructureId === att.structureId &&
          ((att.elementId && e.customData?.dsaElementId === att.elementId) ||
            (att.index !== undefined && e.customData?.dsaIndex === att.index)),
      );
      if (targetEl) {
        return {
          x: targetEl.x + targetEl.width / 2,
          y: targetEl.y + targetEl.height / 2,
        };
      }
      return null;
    }

    if (att.kind === "structure") {
      const structEls = els.filter(
        (e) => !e.isDeleted && e.customData?.dsaStructureId === att.structureId,
      );
      if (structEls.length === 0) return null;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      for (const el of structEls) {
        minX = Math.min(minX, el.x);
        minY = Math.min(minY, el.y);
        maxX = Math.max(maxX, el.x + el.width);
      }
      return { x: (minX + maxX) / 2, y: minY };
    }

    return null;
  };

  const formatAttachmentLabel = (att: NoteAttachment): string => {
    switch (att.kind) {
      case "pointer":
        return `ptr: ${att.pointerName}`;
      case "structure":
        return att.label || att.structureId;
      case "element":
        return att.label || `${att.structureId}[${att.index ?? 0}]`;
      case "node":
        return att.label || att.nodeId;
      case "code_line": {
        const cb = blocks.find((b) => b.id === att.codeBlockId) as
          | CodeCanvasBlock
          | undefined;
        return `${cb?.title || "code"}:L${att.line}`;
      }
    }
  };

  return {
    handleWheelPassThrough,
    startDrag,
    startResize,
    applyRichTextFormat,
    handleCopyCode,
    resolveAttachmentAnchor,
    formatAttachmentLabel,
  };
}
