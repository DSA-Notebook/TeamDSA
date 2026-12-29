import React from "react";
import { getNormalizedZoom } from "../scene";
import { AnimationController } from "../renderer/animation";

import type { AppState, ScrollConstraints } from "../types";

export const { h } = window;

// `mockBoundingClientRect()` makes the viewport 200 x 100
export const VIEWPORT = { width: 200, height: 100 };

export const makeState = (
  overrides: Partial<AppState> & {
    scrollConstraints: ScrollConstraints | null;
  },
): Pick<
  AppState,
  "scrollX" | "scrollY" | "zoom" | "width" | "height" | "scrollConstraints"
> => ({
  scrollX: 0,
  scrollY: 0,
  zoom: { value: getNormalizedZoom(1) },
  width: VIEWPORT.width,
  height: VIEWPORT.height,
  ...overrides,
});

/** A lock box with sensible defaults; pass `lockScroll`/`lockZoom`/`zoom`/
 * `overscroll`/`offsets` to override. */
export const makeLock = (
  overrides: Partial<ScrollConstraints> &
    Pick<ScrollConstraints, "x" | "y" | "width" | "height">,
): ScrollConstraints => ({
  lockScroll: false,
  lockZoom: false,
  zoom: 1,
  overscroll: 0,
  ...overrides,
});

export const waitForAnimationToStop = (key: string, maxFrames = 200) => {
  return React.act(
    () =>
      new Promise<void>((resolve) => {
        let remaining = maxFrames;
        const check = () => {
          if (!AnimationController.running(key) || --remaining <= 0) {
            resolve();
          } else {
            requestAnimationFrame(check);
          }
        };
        requestAnimationFrame(check);
      }),
  );
};
