import { ROUNDNESS } from "@excalidraw/common";
import { distanceToLineSegment, lineSegment, pointFrom } from "@excalidraw/math";
import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import type { GlobalPoint, LocalPoint } from "@excalidraw/math";
import { computeBucketFillPolygon } from "../src/bucketFill";
import { setup, polygonArea, isClosed } from "./bucketFill.test-helpers";

describe("computeBucketFillPolygon", () => {
  it("fills a simple rectangle and returns a closed polygon", () => {
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
    });
    const { elements, elementsMap } = setup([rect]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 50),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.ownerId).toBe(rect.id);
    expect(result.boundaryElementIds).toEqual([]);
    // transparent owner => the fill goes below it
    expect(result.insertion).toEqual({
      placement: "below",
      elementId: rect.id,
    });
    expect(isClosed(result.scenePoints)).toBe(true);
    expect(polygonArea(result.scenePoints)).toBeCloseTo(10000, -1);
  });

  it("fills a rotated rectangle", () => {
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      angle: Math.PI / 5,
      roundness: null,
    });
    const { elements, elementsMap } = setup([rect]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 50),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(isClosed(result.scenePoints)).toBe(true);
    expect(polygonArea(result.scenePoints)).toBeCloseTo(10000, -1);
  });

  it("fills an ellipse with a bounded point count", () => {
    const ellipse = API.createElement({
      type: "ellipse",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
    });
    const { elements, elementsMap } = setup([ellipse]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 50),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(isClosed(result.scenePoints)).toBe(true);
    // circle of r=50 ~ 7854; simplified polygon is slightly smaller
    expect(polygonArea(result.scenePoints)).toBeGreaterThan(7000);
    expect(polygonArea(result.scenePoints)).toBeLessThan(7900);
    expect(result.scenePoints.length).toBeLessThanOrEqual(64);
    expect(result.scenePoints.length).toBeGreaterThan(6);
  });

  it("fills a curved line polygon along its smoothed path", () => {
    // curved (`roundness`) lines render a curve fitted through the points;
    // the fill boundary must sample that curve, not cut corners along the
    // raw polyline
    const points = [
      pointFrom<LocalPoint>(0, 50),
      pointFrom<LocalPoint>(35, 0),
      pointFrom<LocalPoint>(100, 20),
      pointFrom<LocalPoint>(90, 80),
      pointFrom<LocalPoint>(30, 100),
      pointFrom<LocalPoint>(0, 50),
    ];
    const blob = API.createElement({
      type: "line",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      points,
      polygon: true,
      roundness: { type: ROUNDNESS.PROPORTIONAL_RADIUS },
    });
    const { elements, elementsMap } = setup([blob]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 50),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    // the smoothed curve bulges away from the polyline between sparse
    // points — some fill vertex must deviate from every polyline chord by
    // clearly more than the snap epsilon (a polyline-based boundary would
    // keep all vertices within ~1px of the chords)
    const chords = points
      .slice(0, -1)
      .map((p, i) => lineSegment(p as any, points[i + 1] as any));
    const maxDeviation = Math.max(
      ...result.scenePoints.map((vertex) =>
        Math.min(
          ...chords.map((chord) => distanceToLineSegment(vertex, chord as any)),
        ),
      ),
    );
    expect(maxDeviation).toBeGreaterThan(2);
  });

  it("fills a diamond", () => {
    // regression: a roundness:null diamond still has tiny (~2px chord) corner
    // arcs whose densely-subdivided segments used to be dropped by the
    // sub-epsilon length filter, disconnecting the outline at the corners
    const diamond = API.createElement({
      type: "diamond",
      x: 0,
      y: 0,
      width: 200,
      height: 150,
      roundness: null,
    });
    const { elements, elementsMap } = setup([diamond]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(100, 75),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(isClosed(result.scenePoints)).toBe(true);
    // diamond area = w*h/2 = 15000
    expect(polygonArea(result.scenePoints)).toBeCloseTo(15000, -3);
  });

  it("fills a freedraw loop with a hand-drawn closure gap", () => {
    // regression: isPathALoop accepts closure gaps up to LINE_CONFIRM_THRESHOLD
    // (8px), so the segment chain must be bridged explicitly or the region
    // reads as open even though it renders (and hit-tests) as closed.
    // Realistically dense points (~10px spacing, like actual drawing input) —
    // the boundary follows the streamline-smoothed centerline, which only
    // tracks the input at drawing-like densities
    const points: LocalPoint[] = [];
    const corners = [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
      [0, 5],
    ];
    for (let c = 0; c < corners.length - 1; c++) {
      const [ax, ay] = corners[c];
      const [bx, by] = corners[c + 1];
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 10);
      for (let s = 0; s < steps; s++) {
        points.push(
          pointFrom<LocalPoint>(
            ax + ((bx - ax) * s) / steps,
            ay + ((by - ay) * s) / steps,
          ),
        );
      }
    }
    points.push(pointFrom<LocalPoint>(0, 5));
    const freedraw = API.createElement({
      type: "freedraw",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      points,
    });
    const { elements, elementsMap } = setup([freedraw]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 50),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(isClosed(result.scenePoints)).toBe(true);
    expect(polygonArea(result.scenePoints)).toBeCloseTo(10000, -3);
  });

  it("fills an exactly-closed freedraw loop", () => {
    // the sibling of the gapped-closure test: last point === first point,
    // so no synthetic closing segment is needed at all
    const points: LocalPoint[] = [];
    const corners = [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
      [0, 0],
    ];
    for (let c = 0; c < corners.length - 1; c++) {
      const [ax, ay] = corners[c];
      const [bx, by] = corners[c + 1];
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 10);
      for (let s = 0; s < steps; s++) {
        points.push(
          pointFrom<LocalPoint>(
            ax + ((bx - ax) * s) / steps,
            ay + ((by - ay) * s) / steps,
          ),
        );
      }
    }
    points.push(pointFrom<LocalPoint>(0, 0));
    const freedraw = API.createElement({
      type: "freedraw",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      points,
    });
    const { elements, elementsMap } = setup([freedraw]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 50),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(isClosed(result.scenePoints)).toBe(true);
    expect(polygonArea(result.scenePoints)).toBeCloseTo(10000, -3);
  });

  it("fills a line polygon", () => {
    const triangle = API.createElement({
      type: "line",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      points: [
        pointFrom<LocalPoint>(0, 100),
        pointFrom<LocalPoint>(50, 0),
        pointFrom<LocalPoint>(100, 100),
        pointFrom<LocalPoint>(0, 100),
      ],
      polygon: true,
    });
    const { elements, elementsMap } = setup([triangle]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 70),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(isClosed(result.scenePoints)).toBe(true);
    expect(polygonArea(result.scenePoints)).toBeCloseTo(5000, -3);
  });

  it("fills the overlap region split by a rectangle below the owner", () => {
    const below = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
    });
    const owner = API.createElement({
      type: "rectangle",
      x: 50,
      y: 50,
      width: 100,
      height: 100,
      roundness: null,
    });
    // `owner` is drawn last => topmost => chosen as owner; `below` is lower
    // z-order but must still participate in the boundary graph.
    const { elements, elementsMap } = setup([below, owner]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(75, 75),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.ownerId).toBe(owner.id);
    expect(result.boundaryElementIds).toContain(below.id);
    // both participants are transparent => below the lowest one
    expect(result.insertion).toEqual({
      placement: "below",
      elementId: below.id,
    });
    // overlap region is the 50x50 square (50,50)-(100,100) => area 2500,
    // much smaller than either full 100x100 rectangle
    expect(polygonArea(result.scenePoints)).toBeGreaterThan(2300);
    expect(polygonArea(result.scenePoints)).toBeLessThan(2700);
  });

  it("fills the owner-minus-overlap region when clicking outside the overlap", () => {
    const below = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
    });
    const owner = API.createElement({
      type: "rectangle",
      x: 50,
      y: 50,
      width: 100,
      height: 100,
      roundness: null,
    });
    const { elements, elementsMap } = setup([below, owner]);

    // (130,130) is inside `owner` but outside `below`
    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(130, 130),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    // owner (10000) minus overlap (2500) => 7500
    expect(polygonArea(result.scenePoints)).toBeGreaterThan(7200);
    expect(polygonArea(result.scenePoints)).toBeLessThan(7800);
  });

  it("ignores outline portions hidden behind an opaque element on top", () => {
    // `hidden` sits below `owner`; the part of its outline inside `owner` is
    // covered by owner's opaque fill, so it must not act as a boundary
    const hidden = API.createElement({
      type: "rectangle",
      x: 40,
      y: 40,
      width: 100,
      height: 100,
      roundness: null,
    });
    const owner = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
      backgroundColor: "#ffd43b",
    });
    // owner drawn last => on top, with an opaque fill
    const { elements, elementsMap } = setup([hidden, owner]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(20, 20),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.ownerId).toBe(owner.id);
    // the whole visible owner fills (~10000); the hidden outline does NOT carve
    // out the ~6400 L-shape it would if it were visible
    expect(polygonArea(result.scenePoints)).toBeGreaterThan(9000);
  });

  it("respects outlines visible through a transparent element on top", () => {
    // same geometry, but `owner` is transparent, so the lower rectangle's
    // outline shows through and splits the region
    const lower = API.createElement({
      type: "rectangle",
      x: 40,
      y: 40,
      width: 100,
      height: 100,
      roundness: null,
    });
    const owner = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
      backgroundColor: "transparent",
    });
    const { elements, elementsMap } = setup([lower, owner]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(20, 20),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    // the visible outline carves out the overlap corner => ~6400 L-shape
    expect(polygonArea(result.scenePoints)).toBeGreaterThan(6000);
    expect(polygonArea(result.scenePoints)).toBeLessThan(7000);
  });

  it("ignores a text element's never-rendered backgroundColor", () => {
    // text elements inherit currentItemBackgroundColor on creation but never
    // paint it — such a text box overlapping the owner outline must neither
    // cover (clip) the outline nor act as a boundary
    const owner = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
    });
    const text = API.createElement({
      type: "text",
      x: 80,
      y: 40,
      width: 60,
      height: 25,
      backgroundColor: "#ffec99",
    });
    const { elements, elementsMap } = setup([owner, text]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 50),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(polygonArea(result.scenePoints)).toBeCloseTo(10000, -1);
  });

  it("does not treat a hachure-filled element as covering", () => {
    // hachure fill is see-through: the lower outline stays visible through it
    // and must still act as a boundary
    const lower = API.createElement({
      type: "rectangle",
      x: 40,
      y: 40,
      width: 100,
      height: 100,
      roundness: null,
    });
    const owner = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
      backgroundColor: "#ffd43b",
      fillStyle: "hachure",
    });
    const { elements, elementsMap } = setup([lower, owner]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(20, 20),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    // the outline visible through the hachure carves out the overlap corner
    expect(polygonArea(result.scenePoints)).toBeGreaterThan(6000);
    expect(polygonArea(result.scenePoints)).toBeLessThan(7000);
  });

  it("does not treat a semi-transparent element as covering", () => {
    const lower = API.createElement({
      type: "rectangle",
      x: 40,
      y: 40,
      width: 100,
      height: 100,
      roundness: null,
    });
    const owner = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
      backgroundColor: "#ffd43b",
      opacity: 50,
    });
    const { elements, elementsMap } = setup([lower, owner]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(20, 20),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    // the outline blended through the 50% fill still bounds the region
    expect(polygonArea(result.scenePoints)).toBeGreaterThan(6000);
    expect(polygonArea(result.scenePoints)).toBeLessThan(7000);
  });

  it.each([
    ["#RRGGBBAA hex", "#ffd43b80"],
    ["rgba()", "rgba(255, 212, 59, 0.5)"],
  ])(
    "does not treat a partial-alpha (%s) background as covering",
    (_label, backgroundColor) => {
      // same scene as the semi-transparent test, but the translucency comes
      // from the COLOR's alpha channel at full element opacity — the outline
      // blended through it is just as visible and must still bound the region
      const lower = API.createElement({
        type: "rectangle",
        x: 40,
        y: 40,
        width: 100,
        height: 100,
        roundness: null,
      });
      const owner = API.createElement({
        type: "rectangle",
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        roundness: null,
        backgroundColor,
      });
      const { elements, elementsMap } = setup([lower, owner]);

      const result = computeBucketFillPolygon({
        point: pointFrom<GlobalPoint>(20, 20),
        elements,
        elementsMap,
      });

      expect(result.ok).toBe(true);
      if (!result.ok) {
        return;
      }
      expect(polygonArea(result.scenePoints)).toBeGreaterThan(6000);
      expect(polygonArea(result.scenePoints)).toBeLessThan(7000);
    },
  );

  it("fills the whole top element when clicking an opaque overlap", () => {
    // clicking the overlap of two OPAQUE shapes fills the whole top shape, not
    // the small overlap: the lower outline is hidden behind the top shape's
    // opaque fill, so it does not subdivide the visible region
    const lower = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
      backgroundColor: "#ffd43b",
    });
    const top = API.createElement({
      type: "rectangle",
      x: 50,
      y: 50,
      width: 100,
      height: 100,
      roundness: null,
      backgroundColor: "#ffd43b",
    });
    const { elements, elementsMap } = setup([lower, top]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(75, 75), // inside the 50x50 overlap
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.ownerId).toBe(top.id);
    // the whole top rectangle (~10000), NOT the 50x50 overlap (~2500)
    expect(polygonArea(result.scenePoints)).toBeGreaterThan(9000);
    // the opaque owner would hide a fill beneath it => above it
    expect(result.insertion).toEqual({
      placement: "above",
      elementId: top.id,
    });
  });

  it("fills a rounded owner partially covered by a thin opaque overlap", () => {
    // regression: a thin opaque coverer crossing the owner's ROUNDED corners
    // left sub-pixel gaps in the clipped outline, opening the region. The
    // gapTolerance-based node merging in the arrangement bridges them.
    const rounded = { type: ROUNDNESS.ADAPTIVE_RADIUS } as const;
    const owner = API.createElement({
      type: "rectangle",
      x: 180,
      y: 650,
      width: 240,
      height: 195,
      roundness: rounded,
      backgroundColor: "#ffd43b",
    });
    const sideways = API.createElement({
      type: "rectangle",
      x: 5,
      y: 690,
      width: 230,
      height: 160,
      roundness: rounded,
      backgroundColor: "#ffd43b",
    });
    // thin opaque cover: its bottom edge overlaps the owner's top by ~5px,
    // crossing the owner's rounded top corners
    const cover = API.createElement({
      type: "rectangle",
      x: 110,
      y: 510,
      width: 245,
      height: 145,
      roundness: rounded,
      backgroundColor: "#a5d8ff",
    });
    const { elements, elementsMap } = setup([sideways, owner, cover]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(300, 740),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.ownerId).toBe(owner.id);
  });
});
