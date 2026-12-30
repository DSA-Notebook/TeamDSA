import React from "react";

import { getCommonBounds } from "@excalidraw/excalidraw";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { blockBounds, visibleBlockBounds } from "../../notebook/notebookLayout";

import type { NotebookBlock } from "../../notebook/notebookTypes";

export function diagramBounds(
  elements: ReturnType<ExcalidrawImperativeAPI["getSceneElements"]>,
  heading?: NotebookBlock,
) {
  let [x, y, right, bottom] = getCommonBounds(elements);
  if (heading?.kind === "heading") {
    const box = blockBounds(heading);
    x = Math.min(x, box.x);
    y = Math.min(y, box.y);
    right = Math.max(right, box.x + box.width);
    bottom = Math.max(bottom, box.y + box.height);
  }
  return { x, y, width: right - x, height: bottom - y };
}

export function usePanelFraming(
  api: ExcalidrawImperativeAPI | null,
  blocks: NotebookBlock[],
  panel: boolean,
  outline: boolean,
  trace: boolean,
  pageId: string,
) {
  const wasTracing = React.useRef(false);
  const stage = React.useRef<HTMLDivElement>(null);
  const current = React.useRef(blocks);
  current.current = blocks;
  React.useEffect(() => {
    const root = stage.current;
    const win = root?.ownerDocument.defaultView;
    if (!root || !win || !api) {
      return;
    }
    const closedTrace = wasTracing.current && !trace;
    wasTracing.current = trace;
    let raf = 0;
    let width = api.getAppState().width;
    function fit(resized: boolean) {
      if (!api || api.isDestroyed || !root) {
        return;
      }
      const view = api.getAppState();
      const compact = view.width <= 980;
      const sheet = root.querySelector<HTMLElement>(".book-inspector");
      if (compact && panel && !trace) {
        return;
      }
      const elements = api.getSceneElements();
      const managed = elements.filter((el) => el.customData?.isDsaMcp);
      const focus = compact && (trace || closedTrace) && managed.length;
      const boxes = focus
        ? [
            diagramBounds(
              managed,
              root.querySelector(".starter-focus")
                ? current.current[0]
                : undefined,
            ),
          ]
        : visibleBlockBounds(current.current, root.querySelector(".nb-layer"));
      if (!focus && elements.length) {
        boxes.push(diagramBounds(elements));
      }
      if (!boxes.length) {
        return;
      }
      const x = Math.min(...boxes.map((b) => b.x));
      const y = Math.min(...boxes.map((b) => b.y));
      const target = {
        x,
        y,
        width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
        height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
      };
      const offsets = {
        left: !compact && outline ? 320 : 16,
        right: !compact && panel ? 400 : 16,
        top: compact
          ? trace
            ? 20
            : root.querySelector(".example-playback")
            ? 150
            : 76
          : 60,
        bottom: compact ? 132 + (sheet?.offsetHeight ?? 0) : 86,
      };
      const z = view.zoom.value;
      const left = (x + view.scrollX) * z;
      const top = (y + view.scrollY) * z;
      const right = left + target.width * z;
      const bottom = top + target.height * z;
      const fits =
        left >= offsets.left &&
        top >= offsets.top &&
        right <= view.width - offsets.right &&
        bottom <= view.height - offsets.bottom;
      if (fits || view.height - offsets.top - offsets.bottom < 80) {
        return;
      }
      // Do not zoom an intentionally magnified or far-away workspace into a thumbnail.
      if (
        !focus &&
        (target.width * z > view.width * 1.4 ||
          target.height * z > view.height * 1.4 ||
          right < 0 ||
          left > view.width ||
          bottom < 0 ||
          top > view.height)
      ) {
        return;
      }
      if (
        !resized &&
        !focus &&
        (!outline || left >= offsets.left) &&
        (!panel || right <= view.width - offsets.right)
      ) {
        return;
      }
      const room =
        target.width * z <= view.width - offsets.left - offsets.right &&
        target.height * z <= view.height - offsets.top - offsets.bottom;
      api.setViewport({ target, offsets, fit: room ? "none" : "scale-down" });
    }
    if (panel || outline || closedTrace) {
      raf = win.requestAnimationFrame(() => fit(false));
    }
    const observer =
      win.ResizeObserver &&
      new win.ResizeObserver(() => {
        if (Math.abs(root.clientWidth - width) < 20) {
          return;
        }
        width = root.clientWidth;
        win.cancelAnimationFrame(raf);
        raf = win.requestAnimationFrame(() => fit(true));
      });
    observer?.observe(root);
    return () => {
      observer?.disconnect();
      win.cancelAnimationFrame(raf);
    };
  }, [api, panel, trace, outline, pageId]);
  return stage;
}
