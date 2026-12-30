import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  CaptureUpdateAction,
  duplicateElements,
  getSelectedElements,
  newElementWith,
  syncInvalidIndices,
} from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { hitTestExcalidrawElements } from "../noteInteractions";

import { copyBlocks } from "./copyBlocks";

import type { useNotebookInteractions } from "../useNotebookInteractions";
import type { NotebookBlock } from "../notebookTypes";

import type { NotebookCanvasLayerProps } from "./canvasHelpers";

type Bundle = { blocks: NotebookBlock[]; elements: ExcalidrawElement[] };

function selectedIds(elements: readonly ExcalidrawElement[]) {
  return Object.fromEntries(
    elements
      .filter((el) => !(el.type === "text" && el.containerId))
      .map((el) => [el.id, true as const]),
  );
}

// Independently editing one end of a binding, or a renderer-owned node,
// would leave the rest of the scene inconsistent.
function protectedReason({ blocks, elements }: Bundle) {
  const ids = new Set(elements.map((el) => el.id));
  if (
    elements.some(
      (el) => el.customData?.isDsaMcp || el.customData?.dsaStructureId,
    )
  ) {
    return "Select DSA structures separately";
  }
  if (
    blocks.some((b) => b.kind === "section") ||
    elements.some(
      (el) =>
        el.frameId ||
        el.type === "frame" ||
        el.type === "magicframe" ||
        el.boundElements?.some((bound) => !ids.has(bound.id)) ||
        (el.type === "text" && el.containerId && !ids.has(el.containerId)) ||
        (el.type === "arrow" &&
          [el.startBinding, el.endBinding].some(
            (b) => b && !ids.has(b.elementId),
          )),
    )
  ) {
    return "Select linked objects together, outside frames and sections";
  }
  return null;
}

export function useMixedSelection(
  { history, onMixedSelectionChange }: NotebookCanvasLayerProps,
  actions: ReturnType<typeof useNotebookInteractions>,
  count: number,
) {
  const {
    excalidrawAPI: api,
    blocks,
    multiSelectedIds,
    excalidrawSelectedIds,
    setMultiSelectedIds,
    setSelectedId,
    setDeleted,
    editingId,
    getDocWin,
    onChangeBlocks,
    activeTool,
    layerRef,
  } = actions;
  const [clipboard, setClipboard] = useState<Bundle | null>(null);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const cancelDrag = useRef<(() => void) | null>(null);
  const selectedBlocks = blocks.filter((b) => multiSelectedIds.has(b.id));
  const selectedElementIds = Object.fromEntries(
    excalidrawSelectedIds.map((id) => [id, true as const]),
  );
  const elements =
    api && selectedBlocks.length && excalidrawSelectedIds.length
      ? getSelectedElements(
          api.getSceneElements(),
          { selectedElementIds },
          { includeBoundTextElement: true, includeElementsInFrames: true },
        )
      : [];
  const selection = { blocks: selectedBlocks, elements };
  const active = !!elements.length && !editingId && activeTool === "selection";
  const reason = protectedReason(selection);
  const locked = [...selectedBlocks, ...elements].some((item) => item.locked);
  const disabled = !!reason || locked;
  useLayoutEffect(() => {
    onMixedSelectionChange?.(active);
    return () => onMixedSelectionChange?.(false);
  }, [active, onMixedSelectionChange]);
  useEffect(
    () => () => cancelDrag.current?.(),
    [api, multiSelectedIds, excalidrawSelectedIds],
  );

  function commit(
    next: NotebookBlock[],
    scene: readonly ExcalidrawElement[],
    selected = selectedElementIds,
  ) {
    if (!api || api.isDestroyed || api.getAppState().viewModeEnabled) {
      return;
    }
    const apply = () => {
      // Excalidraw publishes the canvas history delta during React commit.
      // Keep that commit inside recordCompound's recording guard.
      flushSync(() => {
        api.updateScene({
          elements: scene,
          appState: {
            selectedElementIds: selected,
            selectedGroupIds: {},
            editingGroupId: null,
          },
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
        onChangeBlocks(next);
      });
    };
    if (history) {
      history.recordCompound(
        { canvas: true, blocks: { before: blocks, after: next } },
        apply,
      );
    } else {
      apply();
    }
  }

  function change(op: "delete" | "lock" | "move", dx = 0, dy = 0) {
    if (
      !api ||
      !active ||
      reason ||
      (locked && op !== "lock") ||
      api.getAppState().viewModeEnabled
    ) {
      return;
    }
    const ids = new Set(elements.map((el) => el.id));
    const patch = (item: { x: number; y: number }) =>
      op === "move" ? { x: item.x + dx, y: item.y + dy } : { locked: !locked };
    const next =
      op === "delete"
        ? blocks.filter((b) => !multiSelectedIds.has(b.id))
        : blocks.map((b) =>
            multiSelectedIds.has(b.id)
              ? { ...b, ...patch(b), updatedAt: Date.now() }
              : b,
          );
    const scene = api
      .getSceneElementsIncludingDeleted()
      .map((el) =>
        ids.has(el.id)
          ? newElementWith(
              el,
              op === "delete" ? { isDeleted: true } : patch(el),
            )
          : el,
      );
    commit(next, scene, op === "delete" ? {} : selectedElementIds);
    if (op === "delete") {
      setSelectedId(null);
      setMultiSelectedIds(new Set());
      if (history) {
        setDeleted({
          items: selectedBlocks.map((block) => ({
            block,
            index: blocks.indexOf(block),
          })),
          selectionCount: count,
        });
      }
    }
  }

  function duplicate(bundle: Bundle | null = selection) {
    if (
      !api ||
      !bundle ||
      protectedReason(bundle) ||
      (bundle === selection && disabled)
    ) {
      return;
    }
    const { duplicatedElements } = duplicateElements({
      type: "everything",
      elements: bundle.elements,
      overrides: ({ origElement }) => ({
        x: origElement.x + 32,
        y: origElement.y + 32,
        index: null,
      }),
    });
    const copies = copyBlocks(bundle.blocks, blocks, 32, 32);
    const scene = syncInvalidIndices([
      ...api.getSceneElementsIncludingDeleted(),
      ...duplicatedElements,
    ]);
    commit([...blocks, ...copies], scene, selectedIds(duplicatedElements));
    setSelectedId(copies[0].id);
    setMultiSelectedIds(new Set(copies.map((b) => b.id)));
  }

  function copy() {
    if (!disabled) {
      setClipboard(JSON.parse(JSON.stringify(selection)));
    }
  }

  useEffect(() => {
    const { win } = getDocWin();
    if (!win || !api || (!active && !clipboard)) {
      return;
    }
    function ignore(e: Event) {
      return (
        editingId ||
        (e.target as HTMLElement | null)?.closest?.(
          "input,textarea,select,[contenteditable=true],[role=dialog]",
        )
      );
    }
    function keydown(e: KeyboardEvent) {
      if (ignore(e) || e.isComposing || e.altKey || e.defaultPrevented) {
        return;
      }
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && key === "v" && clipboard && !e.shiftKey) {
        duplicate(clipboard);
      } else if (!active) {
        return;
      } else if (mod && key === "d" && !e.shiftKey) {
        duplicate();
      } else if (mod && key === "g" && !e.shiftKey && !reason) {
        actions.setShowCreateSectionPopover(true);
      } else if (mod && key === "l" && e.shiftKey) {
        change("lock");
      } else if (mod && !e.shiftKey && (key === "c" || key === "x")) {
        copy();
        if (key === "x") {
          change("delete");
        }
      } else if (!mod && (key === "backspace" || key === "delete")) {
        change("delete");
      } else if (
        !mod &&
        ["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)
      ) {
        const step = e.shiftKey ? 10 : 1;
        change(
          "move",
          key === "arrowleft" ? -step : key === "arrowright" ? step : 0,
          key === "arrowup" ? -step : key === "arrowdown" ? step : 0,
        );
      } else {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
    }
    function pointerdown(e: PointerEvent) {
      if (
        !active ||
        !api ||
        e.button !== 0 ||
        e.shiftKey ||
        e.ctrlKey ||
        e.metaKey ||
        ignore(e)
      ) {
        return;
      }
      const target = e.target as HTMLElement;
      const blockId = target.closest?.<HTMLElement>("[data-notebook-block]")
        ?.dataset.notebookBlock;
      const state = api.getAppState();
      const z = state.zoom.value;
      if (
        blockId
          ? !multiSelectedIds.has(blockId)
          : !target.closest?.("canvas") ||
            !hitTestExcalidrawElements(
              {
                x: (e.clientX - state.offsetLeft) / z - state.scrollX,
                y: (e.clientY - state.offsetTop) / z - state.scrollY,
              },
              elements,
            )
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (disabled || !win || !layerRef.current) {
        return;
      }
      let dx = 0;
      let dy = 0;
      const move = (event: PointerEvent) => {
        dx = Math.round((event.clientX - e.clientX) / z);
        dy = Math.round((event.clientY - e.clientY) / z);
        setDrag({ dx, dy });
      };
      const cancel = () => {
        win.removeEventListener("pointermove", move);
        win.removeEventListener("pointerup", up);
        win.removeEventListener("pointercancel", cancel);
        win.removeEventListener("blur", cancel);
        cancelDrag.current = null;
        setDrag(null);
      };
      const up = () => {
        cancel();
        if (dx || dy) {
          change("move", dx, dy);
        }
      };
      cancelDrag.current = cancel;
      win.addEventListener("pointermove", move);
      win.addEventListener("pointerup", up);
      win.addEventListener("pointercancel", cancel);
      win.addEventListener("blur", cancel);
    }
    const clearClipboard = () => setClipboard(null);
    win.addEventListener("keydown", keydown, true);
    win.addEventListener("pointerdown", pointerdown, true);
    win.addEventListener("blur", clearClipboard);
    win.addEventListener("copy", clearClipboard, true);
    win.addEventListener("cut", clearClipboard, true);
    return () => {
      win.removeEventListener("keydown", keydown, true);
      win.removeEventListener("pointerdown", pointerdown, true);
      win.removeEventListener("blur", clearClipboard);
      win.removeEventListener("copy", clearClipboard, true);
      win.removeEventListener("cut", clearClipboard, true);
    };
  });

  return {
    active,
    reason,
    locked,
    disabled,
    drag,
    copy,
    canPaste: !!clipboard,
    paste: () => duplicate(clipboard),
    duplicate: () => duplicate(),
    remove: () => change("delete"),
    toggleLock: () => change("lock"),
  };
}
