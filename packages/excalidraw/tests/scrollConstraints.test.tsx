import { vi } from "vitest";
import { MAX_ZOOM } from "@excalidraw/common";
import { getNormalizedZoom } from "../scene";
import {
  snapBackToConstraints,
  SCROLL_CONSTRAINTS_SNAP_BACK_ANIMATION_KEY,
  SCROLL_TO_CONTENT_ANIMATION_KEY,
} from "../components/App.viewport";
import {
  constrainScrollState,
  getViewportForZoomWithScrollConstraints,
} from "../viewport";
import { AnimationController } from "../renderer/animation";
import { VIEWPORT, makeState, makeLock } from "./scrollConstraints.test-helpers";

import type { AppState } from "../types";

describe("constrainScrollState (pure)", () => {
  it("returns scroll/zoom unchanged when there is no lock", () => {
    const state = makeState({
      scrollX: 123,
      scrollY: -45,
      zoom: { value: getNormalizedZoom(0.5) },
      scrollConstraints: null,
    });

    expect(constrainScrollState(state)).toEqual({
      scrollX: 123,
      scrollY: -45,
      zoom: { value: getNormalizedZoom(0.5) },
    });
  });

  it("leaves scroll free when only zoom is locked", () => {
    const lock = makeLock({
      x: 0,
      y: 0,
      width: 1000,
      height: 1000,
      lockZoom: true,
      zoom: 0.2,
    });
    const result = constrainScrollState(
      makeState({ scrollX: 9999, scrollY: 9999, scrollConstraints: lock }),
    );
    expect(result.scrollX).toBe(9999);
    expect(result.scrollY).toBe(9999);
  });

  it("leaves zoom free when only scroll is locked", () => {
    const lock = makeLock({
      x: 0,
      y: 0,
      width: 1000,
      height: 1000,
      lockScroll: true,
    });
    // a zoom that would have been forced up by the old box-cover fit zoom
    // (0.2 for this box) stays as-is when only scroll is locked
    const { zoom } = constrainScrollState(
      makeState({
        zoom: { value: getNormalizedZoom(0.15) },
        scrollConstraints: lock,
      }),
    );
    expect(zoom.value).toBeCloseTo(0.15);
  });

  describe("scroll lock", () => {
    const lock = makeLock({
      x: 0,
      y: 0,
      width: 1000,
      height: 1000,
      lockScroll: true,
    });

    it("clamps scroll so the viewport can't leave the box", () => {
      // pan past the box's top-left corner → clamp to the corner (scroll 0)
      const corner = constrainScrollState(
        makeState({ scrollX: 100, scrollY: 100, scrollConstraints: lock }),
      );
      expect(corner.scrollX).toBeCloseTo(0);
      expect(corner.scrollY).toBeCloseTo(0);

      // pan past the box's far edges → clamp to width/height - boxSize
      const farEdge = constrainScrollState(
        makeState({ scrollX: -5000, scrollY: -5000, scrollConstraints: lock }),
      );
      expect(farEdge.scrollX).toBeCloseTo(VIEWPORT.width - lock.width); // -800
      expect(farEdge.scrollY).toBeCloseTo(VIEWPORT.height - lock.height); // -900
    });

    it("leaves an in-bounds viewport untouched", () => {
      const inBounds = makeState({
        scrollX: -100,
        scrollY: -100,
        zoom: { value: getNormalizedZoom(1) },
        scrollConstraints: lock,
      });
      expect(constrainScrollState(inBounds)).toMatchObject({
        scrollX: -100,
        scrollY: -100,
        zoom: { value: getNormalizedZoom(1) },
      });
    });

    it("centers the box when the viewport is larger than it", () => {
      // at zoom 0.1 the visible width (200/0.1 = 2000) exceeds the box (1000),
      // so there's no pan room → the box is centered on the axis
      const result = constrainScrollState(
        makeState({
          scrollX: 999,
          zoom: { value: getNormalizedZoom(0.1) },
          scrollConstraints: lock,
        }),
      );
      // centered: (min + max) / 2, min = w/zoom - (x+w), max = -x
      const centeredX = (VIEWPORT.width / 0.1 - lock.width + 0) / 2;
      expect(result.scrollX).toBeCloseTo(centeredX);
    });
  });
});

describe("zoom lock (pure)", () => {
  const base = { x: 0, y: 0, width: 1000, height: 1000 } as const;

  it("floors zoom-out at the locked zoom", () => {
    const { zoom } = constrainScrollState(
      makeState({
        zoom: { value: getNormalizedZoom(0.1) },
        scrollConstraints: makeLock({ ...base, lockZoom: true, zoom: 0.5 }),
      }),
    );
    expect(zoom.value).toBeCloseTo(0.5);
  });

  it("always allows zooming in up to MAX_ZOOM", () => {
    const { zoom } = constrainScrollState(
      makeState({
        zoom: { value: getNormalizedZoom(MAX_ZOOM) },
        scrollConstraints: makeLock({ ...base, lockZoom: true, zoom: 0.5 }),
      }),
    );
    expect(zoom.value).toBeCloseTo(MAX_ZOOM);
  });

  it("leaves an in-range zoom untouched", () => {
    const { zoom } = constrainScrollState(
      makeState({
        zoom: { value: getNormalizedZoom(1.5) },
        scrollConstraints: makeLock({ ...base, lockZoom: true, zoom: 0.5 }),
      }),
    );
    expect(zoom.value).toBeCloseTo(1.5);
  });
});

describe("offsets (pure)", () => {
  const base = { x: 0, y: 0, width: 1000, height: 1000 } as const;

  it("extends the scrollable area past each edge", () => {
    const offsets = { top: 10, right: 20, bottom: 30, left: 40 };
    const lock = makeLock({ ...base, lockScroll: true, offsets });

    // pan past the top-left corner → clamp to the offsets corner
    const topLeft = constrainScrollState(
      makeState({ scrollX: 999, scrollY: 999, scrollConstraints: lock }),
    );
    expect(topLeft.scrollX).toBeCloseTo(40); // left offset
    expect(topLeft.scrollY).toBeCloseTo(10); // top offset

    // pan past the far edges → clamp to width/height - boxSize - far offset
    const farEdge = constrainScrollState(
      makeState({ scrollX: -5000, scrollY: -5000, scrollConstraints: lock }),
    );
    expect(farEdge.scrollX).toBeCloseTo(VIEWPORT.width - base.width - 20); // -820
    expect(farEdge.scrollY).toBeCloseTo(VIEWPORT.height - base.height - 30); // -930
  });

  it("keeps the offsets a fixed screen distance regardless of zoom", () => {
    // 40 screen px of top offset at zoom 2 → 20 scene px
    const result = constrainScrollState(
      makeState({
        scrollY: 999,
        zoom: { value: getNormalizedZoom(2) },
        scrollConstraints: makeLock({
          ...base,
          lockScroll: true,
          offsets: { top: 40 },
        }),
      }),
    );
    expect(result.scrollY).toBeCloseTo(20);
  });

  it("defaults to no extra room", () => {
    const result = constrainScrollState(
      makeState({
        scrollX: 999,
        scrollConstraints: makeLock({ ...base, lockScroll: true }),
      }),
    );
    expect(result.scrollX).toBeCloseTo(0);
  });

  it("stacks with the rubberband overscroll", () => {
    const overscroll = 30; // screen px
    const result = constrainScrollState(
      makeState({
        scrollX: 999,
        scrollConstraints: makeLock({
          ...base,
          lockScroll: true,
          overscroll,
          offsets: { left: 40 },
        }),
      }),
      overscroll,
    );
    // left offset (40) + overscroll give (30) at zoom 1
    expect(result.scrollX).toBeCloseTo(70);
  });
});

describe("rubberband overscroll (pure)", () => {
  const base = { x: 0, y: 0, width: 1000, height: 1000 } as const;

  it("allows scroll overscroll up to `overscroll` screen pixels", () => {
    const overscroll = 30; // screen px
    const result = constrainScrollState(
      makeState({
        scrollX: 999,
        scrollConstraints: makeLock({ ...base, lockScroll: true, overscroll }),
      }),
      overscroll,
    );
    expect(result.scrollX).toBeCloseTo(overscroll / 1); // 30 (zoom 1)
  });

  it("keeps the overscroll a fixed screen distance regardless of zoom", () => {
    const overscroll = 30; // screen px
    const result = constrainScrollState(
      makeState({
        scrollX: 999,
        zoom: { value: getNormalizedZoom(2) },
        scrollConstraints: makeLock({ ...base, lockScroll: true, overscroll }),
      }),
      overscroll,
    );
    // 30 screen px at zoom 2 -> 15 scene px of overscroll
    expect(result.scrollX).toBeCloseTo(overscroll / 2); // 15
  });

  it("hard-clamps when overscroll is 0 (default)", () => {
    const result = constrainScrollState(
      makeState({
        scrollX: 999,
        scrollConstraints: makeLock({ ...base, lockScroll: true }),
      }),
    );
    expect(result.scrollX).toBeCloseTo(0);
  });

  it("gives ±overscroll around center when the box can't cover the viewport", () => {
    const overscroll = 30; // screen px
    // at zoom 0.1 the visible width (200/0.1 = 2000) exceeds the box (1000),
    // so the box rests centered (scrollX 500) — but overscroll must still
    // allow give around that resting position, regardless of the free space
    const state = makeState({
      scrollX: 9999,
      zoom: { value: getNormalizedZoom(0.1) },
      scrollConstraints: makeLock({ ...base, lockScroll: true, overscroll }),
    });

    // 30 screen px at zoom 0.1 -> 300 scene px of give past center
    expect(constrainScrollState(state, overscroll).scrollX).toBeCloseTo(
      500 + 300,
    );
    // the hard clamp still rests at dead center
    expect(constrainScrollState(state).scrollX).toBeCloseTo(500);
  });
});

describe("animateToConstraints (rubberband snap-back)", () => {
  afterEach(() => {
    AnimationController.reset();
  });

  const lock = makeLock({
    x: 0,
    y: 0,
    width: 1000,
    height: 1000,
    lockScroll: true,
  });

  it("starts an animation toward the box when overscrolled", () => {
    const onFrame = vi.fn();
    // scrollX 200 is outside the hard range [-800, 0]
    snapBackToConstraints(
      makeState({ scrollX: 200, scrollConstraints: lock }),
      onFrame,
    );
    expect(
      AnimationController.running(SCROLL_CONSTRAINTS_SNAP_BACK_ANIMATION_KEY),
    ).toBe(true);
    expect(onFrame).toHaveBeenCalled();
  });

  it("is a no-op when already within the box", () => {
    const onFrame = vi.fn();
    snapBackToConstraints(
      makeState({ scrollX: -100, scrollConstraints: lock }),
      onFrame,
    );
    expect(
      AnimationController.running(SCROLL_CONSTRAINTS_SNAP_BACK_ANIMATION_KEY),
    ).toBe(false);
    expect(onFrame).not.toHaveBeenCalled();
  });

  it("does not supersede an active viewport navigation", () => {
    AnimationController.start(SCROLL_TO_CONTENT_ANIMATION_KEY, () => ({}));

    snapBackToConstraints(
      makeState({ scrollX: 200, scrollConstraints: lock }),
      vi.fn(),
    );

    expect(AnimationController.running(SCROLL_TO_CONTENT_ANIMATION_KEY)).toBe(
      true,
    );
    expect(
      AnimationController.running(SCROLL_CONSTRAINTS_SNAP_BACK_ANIMATION_KEY),
    ).toBe(false);
  });
});

describe("getViewportForZoomWithScrollConstraints", () => {
  it("preserves the screen-space overscroll distance while zooming", () => {
    const state = {
      ...makeState({
        scrollY: 50,
        scrollConstraints: makeLock({
          x: 0,
          y: 0,
          width: 1000,
          height: 1000,
          lockScroll: true,
          overscroll: 50,
        }),
      }),
      offsetLeft: 0,
      offsetTop: 0,
    } as AppState;

    const viewport = getViewportForZoomWithScrollConstraints(
      {
        viewportX: 0,
        viewportY: 0,
        nextZoom: getNormalizedZoom(2),
      },
      state,
    );
    const restingViewport = constrainScrollState({ ...state, ...viewport });

    expect(viewport.zoom.value).toBe(2);
    expect(
      (viewport.scrollY - restingViewport.scrollY) * viewport.zoom.value,
    ).toBeCloseTo(50);
  });
});
