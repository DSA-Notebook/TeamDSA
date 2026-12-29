import { distanceToLineSegment, lineSegment, pointFrom } from "@excalidraw/math";
import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import type { GlobalPoint, LocalPoint } from "@excalidraw/math";
import { computeBucketFillPolygon } from "../src/bucketFill";
import type { NonDeletedExcalidrawElement } from "../src/types";
import { setup, polygonArea, isClosed } from "./bucketFill.test-helpers";

describe("computeBucketFillPolygon", () => {
  it("fills a region enclosed only by open lines (owner-less)", () => {
    // 4 open lines forming a diamond; no closed element anywhere
    const mkLine = (pts: [number, number][]) =>
      API.createElement({
        type: "line",
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        points: pts.map(([x, y]) => pointFrom<LocalPoint>(x, y)),
      });
    const l1 = mkLine([
      [50, 0],
      [100, 50],
    ]);
    const l2 = mkLine([
      [100, 50],
      [50, 100],
    ]);
    const l3 = mkLine([
      [50, 100],
      [0, 50],
    ]);
    const l4 = mkLine([
      [0, 50],
      [50, 0],
    ]);
    const { elements, elementsMap } = setup([l1, l2, l3, l4]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 50),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.ownerId).toBeNull();
    expect(result.boundaryElementIds.sort()).toEqual(
      [l1.id, l2.id, l3.id, l4.id].sort(),
    );
    expect(isClosed(result.scenePoints)).toBe(true);
    // diamond with diagonals 100 => area 5000
    expect(polygonArea(result.scenePoints)).toBeCloseTo(5000, -3);
  });

  it("fills a loop formed by a single self-crossing open polyline", () => {
    // open polyline that crosses itself, enclosing a triangle
    const line = API.createElement({
      type: "line",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(100, 100),
        pointFrom<LocalPoint>(0, 100),
        pointFrom<LocalPoint>(100, 0),
      ],
    });
    const { elements, elementsMap } = setup([line]);

    // click inside the enclosed lower triangle (50,50)-(0,100)-(100,100)...
    // actually the loop is the triangle between the two crossing diagonals
    // and the bottom edge; its centroid is around (50, 83)
    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 80),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.ownerId).toBeNull();
    expect(result.boundaryElementIds).toEqual([line.id]);
    // triangle (50,50)-(0,100)-(100,100) => area 2500
    expect(polygonArea(result.scenePoints)).toBeCloseTo(2500, -3);
  });

  it("fills a region closed by an open line against a shape's outside wall", () => {
    // an open V-line whose two ends touch the rectangle's right edge,
    // enclosing a region OUTSIDE the rectangle
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
    });
    const line = API.createElement({
      type: "line",
      x: 100,
      y: 20,
      width: 60,
      height: 60,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(60, 30),
        pointFrom<LocalPoint>(0, 60),
      ],
    });
    const { elements, elementsMap } = setup([rect, line]);

    // inside the triangle right of the rectangle's wall
    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(115, 50),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.ownerId).toBeNull();
    expect(result.boundaryElementIds.sort()).toEqual([line.id, rect.id].sort());
    // triangle (100,20)-(160,50)-(100,80) => area 1800
    expect(polygonArea(result.scenePoints)).toBeCloseTo(1800, -3);
  });

  it("fills only the clicked lobe of a self-intersecting (figure-eight) polygon", () => {
    const line = API.createElement({
      type: "line",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(100, 100),
        pointFrom<LocalPoint>(100, 0),
        pointFrom<LocalPoint>(0, 100),
        pointFrom<LocalPoint>(0, 0),
      ],
      polygon: true,
    });
    const { elements, elementsMap } = setup([line]);

    // left lobe: triangle (0,0)-(50,50)-(0,100), centroid ~(17, 50)
    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(17, 50),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    // one lobe (area 2500), not the whole figure-eight
    expect(polygonArea(result.scenePoints)).toBeCloseTo(2500, -3);
  });

  it("handles a line retracing part of the owner's edge (collinear overlap)", () => {
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
    });
    // line running exactly along the rect's top edge, extending past it
    const retrace = API.createElement({
      type: "line",
      x: -50,
      y: 0,
      width: 200,
      height: 0,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(200, 0)],
    });
    const { elements, elementsMap } = setup([rect, retrace]);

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
    expect(isClosed(result.scenePoints)).toBe(true);
    expect(polygonArea(result.scenePoints)).toBeCloseTo(10000, -3);
  });

  it("bridges endpoint gaps up to gapTolerance without distorting the shape", () => {
    // triangle of open lines whose corners have ~5px gaps: bridged by the
    // default tolerance (8), unfillable with a stricter one
    const mkLine = (pts: [number, number][]) =>
      API.createElement({
        type: "line",
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        points: pts.map(([x, y]) => pointFrom<LocalPoint>(x, y)),
      });
    const l1 = mkLine([
      [4, 0],
      [96, 0],
    ]);
    const l2 = mkLine([
      [100, 4],
      [52, 96],
    ]);
    const l3 = mkLine([
      [48, 96],
      [0, 4],
    ]);
    const { elements, elementsMap } = setup([l1, l2, l3]);
    const point = pointFrom<GlobalPoint>(50, 30);

    const result = computeBucketFillPolygon({ point, elements, elementsMap });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    // fidelity: gaps are closed by ADDING connector edges, never by moving
    // vertices — every polygon vertex must lie (near-)on one of the strokes,
    // not be dragged toward a merged corner position
    const strokes = [
      lineSegment(pointFrom<GlobalPoint>(4, 0), pointFrom<GlobalPoint>(96, 0)),
      lineSegment(
        pointFrom<GlobalPoint>(100, 4),
        pointFrom<GlobalPoint>(52, 96),
      ),
      lineSegment(pointFrom<GlobalPoint>(48, 96), pointFrom<GlobalPoint>(0, 4)),
    ];
    for (const vertex of result.scenePoints) {
      const distance = Math.min(
        ...strokes.map((stroke) => distanceToLineSegment(vertex, stroke)),
      );
      expect(distance).toBeLessThanOrEqual(2);
    }

    const strict = computeBucketFillPolygon({
      point,
      elements,
      elementsMap,
      options: { gapTolerance: 2 },
    });
    expect(strict.ok).toBe(false);
  });

  it("bridges a stroke ending short of a long edge at the projection point", () => {
    // chord stopping 6px short of both rectangle walls: the nearest NODES on
    // those walls are the far-away corners, so bridging must split the wall
    // edge at the chord end's projection instead of snapping to a corner
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
    });
    const chord = API.createElement({
      type: "line",
      x: 6,
      y: 50,
      width: 88,
      height: 0,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(88, 0)],
    });
    const { elements, elementsMap } = setup([rect, chord]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 25),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    // upper half of the rectangle, not the whole thing
    expect(polygonArea(result.scenePoints)).toBeGreaterThan(4500);
    expect(polygonArea(result.scenePoints)).toBeLessThan(5500);
  });

  it("bounds bridge-grid indexing for scene-spanning edges", () => {
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
    });
    // The chord needs the bridge grid to reach both rectangle walls.
    const chord = API.createElement({
      type: "line",
      x: 6,
      y: 50,
      width: 88,
      height: 0,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(88, 0)],
    });
    // This open line's bounds touch the owner's local search area, so its full
    // million-pixel span joins the arrangement even though it does not bound
    // the clicked face.
    const sceneSpanning = API.createElement({
      type: "line",
      x: -500_000,
      y: 105,
      width: 1_000_000,
      height: 0,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(1_000_000, 0),
      ],
    });
    const { elements, elementsMap } = setup([rect, chord, sceneSpanning]);

    const originalSet = Map.prototype.set;
    let spatialBucketSets = 0;
    const setSpy = vi
      .spyOn(Map.prototype, "set")
      .mockImplementation(function (this: Map<unknown, unknown>, key, value) {
        if (typeof key === "string" && /^-?\d+:-?\d+$/.test(key)) {
          spatialBucketSets++;
          if (spatialBucketSets > 512) {
            throw new Error("spatial grid exceeded its bucket budget");
          }
        }
        return originalSet.call(this, key, value);
      });

    const result = (() => {
      try {
        return computeBucketFillPolygon({
          point: pointFrom<GlobalPoint>(50, 25),
          elements,
          elementsMap,
        });
      } finally {
        setSpy.mockRestore();
      }
    })();

    expect(result.ok).toBe(true);
    expect(spatialBucketSets).toBeLessThanOrEqual(512);
    if (result.ok) {
      expect(polygonArea(result.scenePoints)).toBeGreaterThan(4500);
      expect(polygonArea(result.scenePoints)).toBeLessThan(5500);
    }
  });

  const lineSquare = (half: number) => {
    const mkLine = (x: number, y: number, dx: number, dy: number) =>
      API.createElement({
        type: "line",
        x,
        y,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(dx, dy)],
      });
    return [
      mkLine(-half, -half, 2 * half, 0),
      mkLine(half, -half, 0, 2 * half),
      mkLine(half, half, -2 * half, 0),
      mkLine(-half, half, 0, -2 * half),
    ] as NonDeletedExcalidrawElement[];
  };

  it("the owner-less fallback keeps expanding past an empty first radius", () => {
    // regression: an empty candidate set at the first radius used to return
    // no_owner immediately — a 2,000px square of open lines around the
    // click has all its strokes beyond the initial 512px box
    const { elements, elementsMap } = setup(lineSquare(1000));

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(0, 0),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(polygonArea(result.scenePoints)).toBeCloseTo(4_000_000, -5);
  });

  it("the owner-less fallback accepts a complete face touching the frontier", () => {
    // regression: all four lines fit the first 512px box, but the ring's
    // vertices at ±508 graze the frontier — with every eligible element
    // already in range the face is complete and must be accepted, not
    // rejected as possibly-unfinished
    const { elements, elementsMap } = setup(lineSquare(508));

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(0, 0),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(polygonArea(result.scenePoints)).toBeCloseTo(1016 * 1016, -4);
  });

  it("a fully invisible closed element cannot own a fill", () => {
    // regression: a rect with transparent stroke AND transparent background
    // renders no pixels — clicking the seemingly empty canvas used to
    // conjure a fill out of it
    const ghost = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
      strokeColor: "transparent",
      backgroundColor: "transparent",
    });
    const { elements, elementsMap } = setup([ghost]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 50),
      elements,
      elementsMap,
    });

    expect(result).toEqual({ ok: false, reason: "no_owner" });
  });

  it("returns no_owner for open canvas", () => {
    const { elements, elementsMap } = setup([]);
    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(10, 10),
      elements,
      elementsMap,
    });
    expect(result).toEqual({ ok: false, reason: "no_owner" });
  });

  it("returns no_owner when clicking outside every closed shape", () => {
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 50,
      height: 50,
      roundness: null,
    });
    const { elements, elementsMap } = setup([rect]);
    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(500, 500),
      elements,
      elementsMap,
    });
    expect(result.ok).toBe(false);
  });

  it("returns too_complex when the segment cap is exceeded", () => {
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
      options: { maxBoundarySegments: 2 },
    });
    expect(result).toEqual({ ok: false, reason: "too_complex" });
  });

  it("does not re-enumerate dense segment pairs in every spatial cell", () => {
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
    });
    // Every divider occupies roughly 100 grid cells. Enumerating all pairs
    // independently in every shared cell turns these 1,000 segments into
    // ~50 million pair visits despite there being only ~500,000 pairs.
    const dividers = Array.from({ length: 1000 }, () =>
      API.createElement({
        type: "line",
        x: -10,
        y: 50,
        width: 120,
        height: 0,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(120, 0)],
      }),
    );
    const { elements, elementsMap } = setup([rect, ...dividers]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 25),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(polygonArea(result.scenePoints)).toBeCloseTo(5000, -1);
  }, 2000);
});
