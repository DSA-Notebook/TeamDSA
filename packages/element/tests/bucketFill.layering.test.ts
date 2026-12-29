import { ROUNDNESS } from "@excalidraw/common";
import { pointFrom } from "@excalidraw/math";
import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import type { GlobalPoint, LocalPoint } from "@excalidraw/math";
import { computeBucketFillPolygon, isRestylableFill } from "../src/bucketFill";
import { getFreedrawStrokeCenterPoints } from "../src/shape";
import type { NonDeletedExcalidrawElement } from "../src/types";
import { setup, polygonArea, materializeFill } from "./bucketFill.test-helpers";

describe("computeBucketFillPolygon", () => {
  it("fill-compatible paint never becomes the owner", () => {
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
    });
    // a strokeless bg polygon (what a generated fill is — no marker, fills
    // are recognized by shape) sitting ON TOP of the rect. Hachure, so it
    // exercises the ownership exclusion in isolation without also acting
    // as an opaque coverer that would clip the rect's coincident outline
    const priorFill = API.createElement({
      type: "line",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(100, 0),
        pointFrom<LocalPoint>(100, 100),
        pointFrom<LocalPoint>(0, 100),
        pointFrom<LocalPoint>(0, 0),
      ],
      polygon: true,
      backgroundColor: "#b2f2bb",
      fillStyle: "hachure",
      strokeColor: "transparent",
    });
    const { elements, elementsMap } = setup([rect, priorFill]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 50),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    // owner is the rectangle, not the paint on top of it
    expect(result.ownerId).toBe(rect.id);
  });

  it("inserts below a visible non-contributor inside the region", () => {
    // a floating line inside the rect doesn't subdivide the region (its
    // dangling chain forms no face), so it isn't a contributor — but it's
    // visible, and an opaque fill above it would bury it
    const floating = API.createElement({
      type: "line",
      x: 30,
      y: 50,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(40, 0)],
    });
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
      backgroundColor: "transparent",
    });
    // scene order: line lowest — the fill must slot in below it
    const { elements, elementsMap } = setup([floating, rect]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(10, 10),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.insertion).toEqual({
      placement: "below",
      elementId: floating.id,
    });
  });

  it("inserts below a text label inside the region", () => {
    const label = API.createElement({
      type: "text",
      x: 30,
      y: 40,
      text: "hi",
    });
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
      backgroundColor: "transparent",
    });
    const { elements, elementsMap } = setup([label, rect]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(10, 10),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.insertion).toEqual({
      placement: "below",
      elementId: label.id,
    });
  });

  it("inserts above a covering non-participant (sub-region refill)", () => {
    // whole-rect fill exists; a line then subdivides the region and the top
    // half is filled anew — the new fill must go ABOVE the old opaque fill
    // (not below the participants, where the old fill would hide it)
    const oldFill = API.createElement({
      type: "line",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(100, 0),
        pointFrom<LocalPoint>(100, 100),
        pointFrom<LocalPoint>(0, 100),
        pointFrom<LocalPoint>(0, 0),
      ],
      polygon: true,
      backgroundColor: "#b2f2bb",
      fillStyle: "solid",
      strokeColor: "transparent",
    });
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
      backgroundColor: "transparent",
    });
    const splitter = API.createElement({
      type: "line",
      x: -5,
      y: 50,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(110, 0)],
    });
    const { elements, elementsMap } = setup([oldFill, rect, splitter]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 25),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.insertion).toEqual({
      placement: "above",
      elementId: oldFill.id,
    });
  });

  it("inserts above a coverer straddling the region edge (center outside)", () => {
    // regression: the coverer constraint must be evaluated for EVERY
    // element — an opaque strokeless rect straddling the region edge
    // contains the click while being neither a participant nor (with its
    // center outside the region) a sampled in-region mark; gating the
    // coverer check on those buried the fill beneath it
    const line = API.createElement({
      type: "line",
      x: -20,
      y: 100,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(240, 0)],
      strokeColor: "#1e1e1e",
    });
    const coverer = API.createElement({
      type: "rectangle",
      x: 160,
      y: 20,
      width: 100,
      height: 60,
      roundness: null,
      backgroundColor: "#ffc9c9",
      fillStyle: "solid",
      strokeColor: "transparent",
    });
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 200,
      height: 200,
      roundness: null,
      backgroundColor: "transparent",
    });
    // z-order: line (lowest), coverer, rect — the rect on top keeps the
    // coverer from clipping any face boundary
    const { elements, elementsMap } = setup([line, coverer, rect]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(170, 50),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.insertion).toEqual({
      placement: "above",
      elementId: coverer.id,
    });
  });

  it("inserts above an opaque coverer overlapping the region away from the click", () => {
    // same trio as above, but the click lands OUTSIDE the coverer: after a
    // fill the region must read uniformly filled (the raster flood-fill
    // outcome), so opaque paint overlapping the region anywhere — not just
    // under the click — must not poke through the new fill
    const line = API.createElement({
      type: "line",
      x: -20,
      y: 100,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(240, 0)],
      strokeColor: "#1e1e1e",
    });
    const coverer = API.createElement({
      type: "rectangle",
      x: 150,
      y: 20,
      width: 110,
      height: 60,
      roundness: null,
      backgroundColor: "#a5d8ff",
      fillStyle: "solid",
      strokeColor: "transparent",
    });
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 200,
      height: 200,
      roundness: null,
      backgroundColor: "transparent",
    });
    const { elements, elementsMap } = setup([line, coverer, rect]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(60, 50),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.insertion).toEqual({
      placement: "above",
      elementId: coverer.id,
    });
  });

  it("an opaque prior fill hides strokes beneath it from new fills", () => {
    // the line crossing the rect would normally split it in two — but it
    // lies UNDER an opaque fill, so the user can't see it and it must not
    // stop the new fill either
    const buried = API.createElement({
      type: "line",
      x: -5,
      y: 50,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(110, 0)],
    });
    const priorFill = API.createElement({
      type: "line",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(100, 0),
        pointFrom<LocalPoint>(100, 100),
        pointFrom<LocalPoint>(0, 100),
        pointFrom<LocalPoint>(0, 0),
      ],
      polygon: true,
      backgroundColor: "#b2f2bb",
      fillStyle: "solid",
      strokeColor: "transparent",
    });
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
      backgroundColor: "transparent",
    });
    // realistic fill stacking: buried line lowest, fill above it, owner on top
    const { elements, elementsMap } = setup([buried, priorFill, rect]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(50, 25),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    // the whole rect, not the top half the buried line would carve out
    expect(polygonArea(result.scenePoints)).toBeCloseTo(10000, -2);
    expect(result.boundaryElementIds).not.toContain(buried.id);
  });

  // a fill's polygon runs along the CENTERLINE of the strokes that bound it,
  // so once the fill counts as a coverer, a clip test without a boundary
  // margin eats those strokes on the next click and adjacent regions merge
  // (or the region falls open). Rounded corners are what trigger it: the
  // sampled arc midpoints land inside the fill ring within simplification
  // jitter. See final-review-04.md §11.
  it("a fill does not clip the strokes that bound it (fill-then-fill, transparent container on top)", () => {
    const upper = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      backgroundColor: "#ffd43b",
      fillStyle: "solid",
    });
    const lower = API.createElement({
      type: "rectangle",
      x: 50,
      y: 50,
      width: 100,
      height: 100,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      backgroundColor: "transparent",
    });

    // step 1: click the overlap — the lens between the two containers
    const first = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(75, 75),
      ...setup([upper, lower]),
    });
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }
    expect(polygonArea(first.scenePoints)).toBeGreaterThan(2000);
    expect(polygonArea(first.scenePoints)).toBeLessThan(2600);
    expect(first.insertion).toEqual({
      placement: "above",
      elementId: upper.id,
    });

    // step 2: materialize the lens fill at its computed insertion and click
    // the lower container's remaining region
    const second = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(120, 120),
      ...setup([upper, materializeFill(first.scenePoints), lower]),
    });
    expect(second.ok).toBe(true);
    if (!second.ok) {
      return;
    }
    // the lower container MINUS the lens (~7270), not the whole container
    // (~9530 — the regression: the fill flooded through the lens)
    expect(polygonArea(second.scenePoints)).toBeGreaterThan(6900);
    expect(polygonArea(second.scenePoints)).toBeLessThan(7700);
  });

  it("a fill does not clip the strokes that bound it (fill-then-fill, opaque container on top)", () => {
    const lower = API.createElement({
      type: "rectangle",
      x: 50,
      y: 50,
      width: 100,
      height: 100,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      backgroundColor: "transparent",
    });
    const upper = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      backgroundColor: "#ffd43b",
      fillStyle: "solid",
    });

    // step 1: click the overlap — the opaque container is on top, so the
    // region is its whole footprint
    const first = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(75, 75),
      ...setup([lower, upper]),
    });
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }
    expect(polygonArea(first.scenePoints)).toBeGreaterThan(9000);
    expect(polygonArea(first.scenePoints)).toBeLessThan(10000);
    expect(first.insertion).toEqual({
      placement: "above",
      elementId: upper.id,
    });

    // step 2: click the lower container's remaining region — before the
    // boundary-margin fix this failed outright (`open_region`)
    const second = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(120, 120),
      ...setup([lower, upper, materializeFill(first.scenePoints)]),
    });
    expect(second.ok).toBe(true);
    if (!second.ok) {
      return;
    }
    expect(polygonArea(second.scenePoints)).toBeGreaterThan(6900);
    expect(polygonArea(second.scenePoints)).toBeLessThan(7700);
  });

  it("isRestylableFill accepts strokeless bg polygons covering the region", () => {
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      roundness: null,
      backgroundColor: "transparent",
    });
    const { elements, elementsMap } = setup([rect]);
    const click = pointFrom<GlobalPoint>(50, 50);
    const result = computeBucketFillPolygon({
      point: click,
      elements,
      elementsMap,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const scenePoints = result.scenePoints;

    // NOTE deliberately no `customData.bucketFill` — restylability is
    // shape-based (the marker goes stale once the user restyles a fill)
    const mkFill = (size: number, overrides: object = {}) =>
      API.createElement({
        type: "line",
        x: 0,
        y: 0,
        points: [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(size, 0),
          pointFrom<LocalPoint>(size, size),
          pointFrom<LocalPoint>(0, size),
          pointFrom<LocalPoint>(0, 0),
        ],
        polygon: true,
        backgroundColor: "#b2f2bb",
        fillStyle: "solid",
        strokeColor: "transparent",
        ...overrides,
      });

    // fill-like polygon covering the clicked region -> restylable
    const fill = mkFill(100);
    expect(
      isRestylableFill({
        hitElement: fill,
        scenePoints,
        elementsMap: setup([fill, rect]).elementsMap,
      }),
    ).toBe(true);

    // a fill the user gave a visible stroke has been repurposed into an
    // outline (it participates as a boundary instead) -> not restylable
    const stroked = mkFill(100, { strokeColor: "#1e1e1e" });
    expect(
      isRestylableFill({
        hitElement: stroked,
        scenePoints,
        elementsMap: setup([stroked, rect]).elementsMap,
      }),
    ).toBe(false);

    // covers a smaller region than the computed one -> not restylable
    const subRegion = mkFill(20);
    expect(
      isRestylableFill({
        hitElement: subRegion,
        scenePoints,
        elementsMap: setup([subRegion, rect]).elementsMap,
      }),
    ).toBe(false);

    // a plain shape is never restylable
    expect(
      isRestylableFill({
        hitElement: rect,
        scenePoints,
        elementsMap,
      }),
    ).toBe(false);
  });

  it("a fill given a visible stroke afterwards acts as a boundary", () => {
    const strokedFill = API.createElement({
      type: "line",
      x: 50,
      y: 50,
      width: 100,
      height: 100,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(100, 0),
        pointFrom<LocalPoint>(100, 100),
        pointFrom<LocalPoint>(0, 100),
        pointFrom<LocalPoint>(0, 0),
      ],
      polygon: true,
      backgroundColor: "#b2f2bb",
      fillStyle: "solid",
      strokeColor: "#1e1e1e",
    });
    const outer = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 200,
      height: 200,
      roundness: null,
      backgroundColor: "transparent",
    });
    const { elements, elementsMap } = setup([strokedFill, outer]);

    const annulus = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(25, 100),
      elements,
      elementsMap,
    });

    expect(annulus.ok).toBe(true);
    if (!annulus.ok) {
      return;
    }
    // the stroked fill is a visible outline now: it islands the region
    expect(polygonArea(annulus.scenePoints)).toBeCloseTo(30000, -2);
    expect(annulus.boundaryElementIds).toContain(strokedFill.id);

    // ...but a fill still never becomes an OWNER: clicking inside it falls
    // through to the rect while the fill's outline bounds the region
    const inside = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(100, 100),
      elements,
      elementsMap,
    });
    expect(inside.ok).toBe(true);
    if (!inside.ok) {
      return;
    }
    expect(inside.ownerId).toBe(outer.id);
    expect(polygonArea(inside.scenePoints)).toBeCloseTo(10000, -2);
  });

  it("fills a sparse freedraw along its rendered (smoothed) centerline", () => {
    // raw freedraw points can sit 20px+ apart; the renderer draws a
    // streamline-smoothed path between them, so the fill boundary must
    // sample that same path, not the raw chords (which visibly poke out)
    // prettier-ignore
    const CIRCLE_POINTS: [number, number][] = [[240,120],[238.18,140.84],[232.76,161.04],[223.92,180],[211.93,197.13],[197.13,211.93],[180,223.92],[161.04,232.76],[140.84,238.18],[120,240],[99.16,238.18],[78.96,232.76],[60,223.92],[42.87,211.93],[28.07,197.13],[16.08,180],[7.24,161.04],[1.82,140.84],[0,120],[1.82,99.16],[7.24,78.96],[16.08,60],[28.07,42.87],[42.87,28.07],[60,16.08],[78.96,7.24],[99.16,1.82],[120,0],[140.84,1.82],[161.04,7.24],[180,16.08],[197.13,28.07],[211.93,42.87],[223.92,60],[232.76,78.96],[238.18,99.16],[239.93,115.81]];
    const circle = API.createElement({
      type: "freedraw",
      x: 0,
      y: 0,
      width: 240,
      height: 240,
      points: CIRCLE_POINTS.map((p) => pointFrom<LocalPoint>(p[0], p[1])),
    });
    const { elements, elementsMap } = setup([
      circle as NonDeletedExcalidrawElement,
    ]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(120, 120),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const distToPolyline = (p: GlobalPoint, poly: [number, number][]) => {
      let best = Infinity;
      for (let i = 0; i < poly.length - 1; i++) {
        const [ax, ay] = poly[i];
        const [bx, by] = poly[i + 1];
        const dx = bx - ax;
        const dy = by - ay;
        const l2 = dx * dx + dy * dy;
        const t = l2
          ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / l2))
          : 0;
        best = Math.min(
          best,
          Math.hypot(p[0] - (ax + t * dx), p[1] - (ay + t * dy)),
        );
      }
      return best;
    };
    const rawPolyline = [...CIRCLE_POINTS, CIRCLE_POINTS[0]];
    const smoothedPolyline = [
      ...getFreedrawStrokeCenterPoints(circle),
      CIRCLE_POINTS[0],
    ] as [number, number][];
    // every fill vertex lies ON the smoothed centerline (RDP only removes
    // vertices, it never moves them)...
    const deviationFromSmoothed = Math.max(
      ...result.scenePoints.map((v) => distToPolyline(v, smoothedPolyline)),
    );
    expect(deviationFromSmoothed).toBeLessThan(0.5);
    // ...and measurably OFF the raw polyline, proving the boundary follows
    // the rendered path rather than the raw chords
    const deviationFromRaw = Math.max(
      ...result.scenePoints.map((v) => distToPolyline(v, rawPolyline)),
    );
    expect(deviationFromRaw).toBeGreaterThan(1.5);
  });

  it("fills a freedraw whose closure only exists in the smoothed stroke", () => {
    // real-world repro: the raw ends sit ~21px apart and ~14px from the
    // rest of the raw path — but the RENDERED (smoothed) stroke passes
    // within ~3px of its own tail, which reads as visually closed and must
    // be bridgeable
    // prettier-ignore
    const BLOB_POINTS: [number, number][] = [[0,0],[0,-0.3],[0,-0.6],[-0.6,-0.6],[-2.1,-0.6],[-4.7,-0.6],[-7.9,-0.6],[-11.2,0.3],[-18.2,3.8],[-26.2,7.9],[-33.8,13.2],[-42.3,20.0],[-50.9,27.6],[-56.7,34.7],[-62.0,43.5],[-63.2,50.3],[-63.8,54.7],[-60.0,60.3],[-51.7,65.3],[-38.2,69.1],[-21.5,72.3],[-3.5,73.8],[16.5,75.0],[36.7,75.0],[66.7,75.0],[74.4,75.8],[76.1,75.8],[76.1,76.1],[75.6,76.7],[71.1,77.9],[59.7,80.5],[46.2,85.0],[33.5,89.1],[21.2,95.0],[12.6,101.1],[6.8,106.7],[4.4,112.6],[4.4,116.4],[5.6,119.9],[10.3,124.1],[18.8,127.3],[32.0,129.6],[47.3,131.7],[62.6,131.7],[80.5,131.7],[97.3,129.1],[114.4,126.4],[139.0,123.5],[147.0,122.0],[150.2,122.0],[152.9,121.7],[154.6,120.2],[155.8,118.5],[157.9,114.1],[162.0,104.9],[167.0,93.2],[172.3,81.4],[177.3,69.7],[181.4,60.6],[184.6,52.0],[186.4,46.2],[187.3,42.3],[187.8,39.7],[187.8,37.6],[187.8,36.2],[185.5,34.4],[181.1,32.0],[172.9,29.4],[158.7,25.0],[144.3,21.8],[128.2,19.1],[100.0,14.4],[90.8,13.2],[86.7,12.1],[85.8,11.5],[85.5,11.5],[85.5,11.2],[86.1,10.9],[87.6,9.7],[88.8,7.9],[89.4,6.5],[89.4,5.6],[89.4,4.4],[86.7,2.9],[81.4,1.5],[74.1,0.3],[62.6,-0.6],[50.9,-1.2],[42.0,-1.2],[31.7,-1.2],[23.2,-0.6],[17.1,0.6],[12.1,1.5],[9.7,2.1],[8.5,2.1],[7.9,2.1],[7.6,2.1],[7.3,2.1],[6.5,1.5],[4.7,0],[1.8,-1.2],[-1.5,-2.4],[-5.6,-2.9],[-10.0,-3.8],[-14.7,-4.1],[-17.6,-4.4],[-21.5,-5.3],[-23.8,-5.6],[-25.6,-5.9],[-26.8,-6.2],[-27.0,-6.2],[-27.3,-6.2],[-27.3,-5.3],[-27.3,-4.4],[-26.8,-2.9],[-25.9,-1.5],[-24.7,-0.3],[-24.1,0.3],[-23.2,1.2],[-22.6,1.5],[-22.0,1.8],[-21.8,2.1],[-21.5,2.1],[-21.5,2.1]];
    const blob = API.createElement({
      type: "freedraw",
      x: 0,
      y: 0,
      width: 252,
      height: 138,
      points: BLOB_POINTS.map((p) => pointFrom<LocalPoint>(p[0], p[1])),
    });
    const { elements, elementsMap } = setup([
      blob as NonDeletedExcalidrawElement,
    ]);

    const result = computeBucketFillPolygon({
      point: pointFrom<GlobalPoint>(126, 69),
      elements,
      elementsMap,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(polygonArea(result.scenePoints)).toBeGreaterThan(15000);
  });
});
