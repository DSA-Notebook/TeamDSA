import { pointFrom } from "@excalidraw/math";
import { getSelectedElements } from "../scene";
import { API } from "./helpers/api";
import { act } from "./test-utils";

import type { GlobalPoint, LocalPoint, Radians } from "@excalidraw/math";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import { h, updatePath, registerLassoBeforeEach } from "./lasso.test-helpers";

registerLassoBeforeEach();

describe("Special cases", () => {
  it("Select only frame if its children are also selected", () => {
    act(() => {
      const elements = [
        {
          id: "CaUA2mmuudojzY98_oVXo",
          type: "rectangle",
          x: -96.64353835077907,
          y: -270.1600585741129,
          width: 146.8359375,
          height: 104.921875,
          angle: 0,
          strokeColor: "#1e1e1e",
          backgroundColor: "transparent",
          fillStyle: "solid",
          strokeWidth: 2,
          strokeStyle: "solid",
          roughness: 1,
          opacity: 100,
          groupIds: [],
          frameId: "85VShCn1P9k81JqSeOg-c",
          index: "aE",
          roundness: {
            type: 3,
          },
          seed: 227442978,
          version: 15,
          versionNonce: 204983970,
          isDeleted: false,
          boundElements: [],
          updated: 1740959550684,
          link: null,
          locked: false,
        },
        {
          id: "RZzDDA1DBJHw5OzHVNDvc",
          type: "diamond",
          x: 126.64943039922093,
          y: -212.4920898241129,
          width: 102.55859375,
          height: 93.80078125,
          angle: 0,
          strokeColor: "#1e1e1e",
          backgroundColor: "transparent",
          fillStyle: "solid",
          strokeWidth: 2,
          strokeStyle: "solid",
          roughness: 1,
          opacity: 100,
          groupIds: [],
          frameId: "85VShCn1P9k81JqSeOg-c",
          index: "aH",
          roundness: {
            type: 2,
          },
          seed: 955233890,
          version: 14,
          versionNonce: 2135303358,
          isDeleted: false,
          boundElements: [],
          updated: 1740959550684,
          link: null,
          locked: false,
        },
        {
          id: "CSVDDbC9vxqgO2uDahcE9",
          type: "ellipse",
          x: -20.999007100779068,
          y: -87.0272460741129,
          width: 116.13671875,
          height: 70.7734375,
          angle: 0,
          strokeColor: "#1e1e1e",
          backgroundColor: "transparent",
          fillStyle: "solid",
          strokeWidth: 2,
          strokeStyle: "solid",
          roughness: 1,
          opacity: 100,
          groupIds: [],
          frameId: "85VShCn1P9k81JqSeOg-c",
          index: "aI",
          roundness: {
            type: 2,
          },
          seed: 807647870,
          version: 16,
          versionNonce: 455740962,
          isDeleted: false,
          boundElements: [],
          updated: 1740959550684,
          link: null,
          locked: false,
        },
        {
          id: "85VShCn1P9k81JqSeOg-c",
          type: "frame",
          x: -164.95603835077907,
          y: -353.5155273241129,
          width: 451.04296875,
          height: 397.09765625,
          angle: 0,
          strokeColor: "#bbb",
          backgroundColor: "transparent",
          fillStyle: "solid",
          strokeWidth: 2,
          strokeStyle: "solid",
          roughness: 0,
          opacity: 100,
          groupIds: [],
          frameId: null,
          index: "aJ",
          roundness: null,
          seed: 1134892578,
          version: 57,
          versionNonce: 1699466238,
          isDeleted: false,
          boundElements: [],
          updated: 1740959550367,
          link: null,
          locked: false,
          name: null,
        },
      ].map((e) => ({
        ...e,
        index: null,
        angle: e.angle as Radians,
      })) as ExcalidrawElement[];

      h.elements = elements;
      h.app.setState({ boxSelectionMode: "overlap" });
    });

    const startPoint = pointFrom<GlobalPoint>(-352, -64);
    const points = [
      [0, 0],
      [0.1015625, 0],
      [3.80078125, -1.05859375],
      [14.38671875, -5.10546875],
      [26.828125, -10.70703125],
      [38.17578125, -16.10546875],
      [49.6328125, -21.59375],
      [79.890625, -34.078125],
      [111.5859375, -46.4140625],
      [125.61328125, -51.265625],
      [139.20703125, -55.81640625],
      [151.046875, -60.27734375],
      [160.86328125, -64.140625],
      [170.15625, -67.51171875],
      [181.0234375, -71.5234375],
      [192.6796875, -75.79296875],
      [204.66015625, -80.19921875],
      [218.22265625, -85.6875],
      [233.359375, -91.9375],
      [264.22265625, -103.91796875],
      [280.390625, -109.80859375],
      [295.48046875, -114.99609375],
      [309.453125, -120.28125],
      [323.5546875, -126.125],
      [339.26953125, -132.6796875],
      [354.67578125, -139.64453125],
      [370.86328125, -146.53125],
      [384.70703125, -152.4921875],
      [394.7109375, -157.6796875],
      [405.6171875, -163.07421875],
      [416.390625, -167.96484375],
      [425.41796875, -171.6484375],
      [433.26171875, -174.78515625],
      [440.76953125, -177.68359375],
      [447.4140625, -179.71875],
      [453.3828125, -181.11328125],
      [458.421875, -182.13671875],
      [462.82421875, -182.5546875],
      [467.2109375, -182.640625],
      [472.09765625, -182.640625],
      [481.9609375, -182.640625],
      [487.23828125, -182.5859375],
      [492.03515625, -181.91796875],
      [496.76953125, -180.640625],
      [501.43359375, -179.2734375],
      [505.203125, -177.73046875],
      [508.33984375, -176.08984375],
      [511.8671875, -174.16796875],
      [515.9140625, -172.09375],
      [519.703125, -170.125],
      [523.6796875, -167.8828125],
      [528.109375, -165.3984375],
      [532.01953125, -163.3125],
      [535.28125, -161.65625],
      [537.62890625, -159.7734375],
      [539.0859375, -157.53125],
      [540.1640625, -155.7421875],
      [540.98046875, -154.2578125],
      [541.87890625, -152.33203125],
      [542.69140625, -150.0078125],
      [543.25390625, -147.671875],
      [543.90625, -145.125],
      [544.66796875, -142.01171875],
      [545.34375, -138.1484375],
      [546.03515625, -132.72265625],
      [546.41015625, -126.80078125],
      [546.44921875, -121.25390625],
      [546.38671875, -116.3046875],
      [545.21484375, -112],
      [541.50390625, -107.2421875],
      [536.515625, -102.83203125],
      [531.44140625, -98.95703125],
      [526.39453125, -95.23046875],
      [521.15234375, -91.9921875],
      [514.38671875, -87.984375],
      [506.953125, -83.19140625],
      [499.1171875, -77.52734375],
      [491.37109375, -71.6484375],
      [484.85546875, -66.3984375],
      [477.8203125, -60.21875],
      [469.921875, -53.26953125],
      [460.84765625, -45.6171875],
      [451.796875, -38.359375],
      [444.33984375, -32.48046875],
      [438.4296875, -27.68359375],
      [435.2109375, -24.84375],
      [433.07421875, -23.23828125],
      [429.7421875, -21.125],
      [424.8984375, -17.546875],
      [418.7421875, -13.01171875],
      [411.84375, -8.3359375],
      [404.80078125, -3.65625],
      [398.23828125, 0.6171875],
      [392.32421875, 4.74609375],
      [386.21875, 9.69921875],
      [379.7421875, 14.734375],
      [373.6015625, 19.95703125],
      [367.34375, 26.72265625],
      [360.73828125, 34.48046875],
      [354.1484375, 42.51953125],
      [347.21484375, 51.19140625],
      [340.59765625, 59.7265625],
      [334.46875, 67.703125],
      [328.9921875, 74.82421875],
      [323.78515625, 81.6796875],
      [318.6640625, 88.34375],
      [314.2109375, 93.8984375],
      [309.10546875, 100.66015625],
      [304.17578125, 107.2734375],
      [299.97265625, 112.421875],
      [295.890625, 117.99609375],
      [291.8828125, 123.4453125],
      [288.0078125, 128.25],
      [284.91796875, 132.265625],
      [282.453125, 135.66796875],
      [279.80078125, 139.16015625],
      [276.7734375, 143.53515625],
      [274.3515625, 147.6484375],
      [272.0859375, 151.0546875],
      [269.5546875, 154.37890625],
      [267.71484375, 156.73828125],
      [266.62890625, 158.484375],
      [265.5546875, 160.03125],
      [264.73828125, 161.30078125],
      [264.16015625, 162.51953125],
      [263.46484375, 163.734375],
      [262.9140625, 164.9453125],
      [262.05078125, 166.3046875],
      [261.234375, 167.390625],
      [260.46484375, 168.53515625],
      [259.5703125, 169.6640625],
      [258.9296875, 170.1875],
      [258.9296875, 170.1875],
    ] as LocalPoint[];

    updatePath(startPoint, points);

    const selectedElements = getSelectedElements(h.elements, h.state);
    expect(selectedElements.length).toBe(1);
    expect(selectedElements[0].type).toBe("frame");
  });

  it("respects boxSelectionMode ('contain' vs 'overlap') during lasso selection", () => {
    const rect1 = API.createElement({
      type: "rectangle",
      id: "rect1",
      x: 100,
      y: 100,
      width: 50,
      height: 50,
    });

    const rect2 = API.createElement({
      type: "rectangle",
      id: "rect2",
      x: 300,
      y: 300,
      width: 50,
      height: 50,
    });

    h.elements = [rect1, rect2];

    // Lasso path enclosing rect1 fully, and intersecting rect2 partially
    const startPoint = pointFrom<GlobalPoint>(80, 80);
    const lassoPoints = [
      [0, 0],
      [100, 0],
      [240, 240],
      [240, 320],
      [0, 320],
      [0, 0],
    ] as LocalPoint[];

    // 1) Test 'overlap' mode -> should select both rect1 (enclosed) and rect2 (intersected)
    act(() => h.app.setState({ boxSelectionMode: "overlap" }));
    updatePath(startPoint, lassoPoints);
    let selected = getSelectedElements(h.elements, h.state);
    expect(selected.map((el) => el.id)).toContain("rect1");
    expect(selected.map((el) => el.id)).toContain("rect2");

    // 2) Test 'contain' mode -> should select ONLY rect1 (enclosed), not rect2 (only intersected)
    act(() => h.app.setState({ boxSelectionMode: "contain" }));
    updatePath(startPoint, lassoPoints);
    selected = getSelectedElements(h.elements, h.state);
    expect(selected.map((el) => el.id)).toContain("rect1");
    expect(selected.map((el) => el.id)).not.toContain("rect2");
  });
});

describe("Box selection mode (through the lasso tool)", () => {
  const drawLasso = (points: GlobalPoint[]) => {
    act(() => {
      h.app.lassoTrail.startPath(points[0][0], points[0][1]);
      points
        .slice(1)
        .forEach(([x, y]) => h.app.lassoTrail.addPointToPath(x, y));
      h.app.lassoTrail.endPath();
    });
  };

  const selectedIds = () => Object.keys(h.state.selectedElementIds).sort();

  describe("lasso enclosing one element and cutting through another", () => {
    // NOTE: the lasso wraps around `enclosed`, while its right edge (x = 320) cuts
    // through `crossed` (x = 300 to 350)
    const LASSO: GlobalPoint[] = (
      [
        [80, 80],
        [320, 80],
        [320, 220],
        [80, 220],
        [80, 80],
      ] as [number, number][]
    ).map(([x, y]) => pointFrom<GlobalPoint>(x, y));

    beforeEach(() => {
      act(() => {
        h.elements = [
          API.createElement({
            type: "rectangle",
            id: "enclosed",
            x: 100,
            y: 100,
            width: 50,
            height: 50,
          }),
          API.createElement({
            type: "rectangle",
            id: "crossed",
            x: 300,
            y: 100,
            width: 50,
            height: 50,
          }),
        ];
      });
    });

    it("selects only enclosed elements with the default mode ('contain')", () => {
      expect(h.state.boxSelectionMode).toBe("contain");

      drawLasso(LASSO);

      expect(selectedIds()).toEqual(["enclosed"]);
    });

    it("selects intersected elements as well in 'overlap' mode", () => {
      act(() => h.app.setState({ boxSelectionMode: "overlap" }));

      drawLasso(LASSO);

      expect(selectedIds()).toEqual(["crossed", "enclosed"]);
    });
  });

  it("does not treat an element as contained when the lasso cuts through it", () => {
    act(() => {
      h.elements = [
        API.createElement({
          type: "rectangle",
          id: "rect",
          x: 100,
          y: 100,
          width: 50,
          height: 50,
        }),
      ];
    });

    // NOTE: the lasso surrounding the rectangle, but with a spike poking through
    // its top edge into its interior: all four corners are inside the lasso
    // polygon, yet the rectangle is not fully contained
    const LASSO: GlobalPoint[] = (
      [
        [80, 80],
        [120, 80],
        [120, 125],
        [130, 125],
        [130, 80],
        [170, 80],
        [170, 170],
        [80, 170],
        [80, 80],
      ] as [number, number][]
    ).map(([x, y]) => pointFrom<GlobalPoint>(x, y));

    drawLasso(LASSO);

    expect(h.state.boxSelectionMode).toBe("contain");
    expect(selectedIds()).toEqual([]);

    // NOTE: the very same lasso still selects it in "overlap" mode
    act(() => h.app.setState({ boxSelectionMode: "overlap" }));

    drawLasso(LASSO);

    expect(selectedIds()).toEqual(["rect"]);
  });

  it("does not select a container whose label alone is enclosed", () => {
    act(() => {
      h.elements = [
        API.createElement({
          type: "rectangle",
          id: "container",
          x: 100,
          y: 100,
          width: 200,
          height: 100,
          boundElements: [{ type: "text", id: "label" }],
        }),
        API.createElement({
          type: "text",
          id: "label",
          x: 140,
          y: 130,
          width: 80,
          height: 25,
          containerId: "container",
        }),
      ];
    });

    // NOTE: the lasso wraps around the label only, staying well inside the
    // container it is bound to
    const LASSO: GlobalPoint[] = (
      [
        [130, 120],
        [230, 120],
        [230, 165],
        [130, 165],
        [130, 120],
      ] as [number, number][]
    ).map(([x, y]) => pointFrom<GlobalPoint>(x, y));

    expect(h.state.boxSelectionMode).toBe("contain");

    drawLasso(LASSO);

    expect(selectedIds()).toEqual([]);

    // NOTE: reaching the label is enough to select the container in "overlap"
    act(() => h.app.setState({ boxSelectionMode: "overlap" }));

    drawLasso(LASSO);

    expect(selectedIds()).toEqual(["container"]);
  });

  describe("lasso enclosing a single member of a group", () => {
    const LASSO: GlobalPoint[] = (
      [
        [80, 80],
        [200, 80],
        [200, 200],
        [80, 200],
        [80, 80],
      ] as [number, number][]
    ).map(([x, y]) => pointFrom<GlobalPoint>(x, y));

    beforeEach(() => {
      act(() => {
        h.elements = [
          API.createElement({
            type: "rectangle",
            id: "member1",
            x: 100,
            y: 100,
            width: 50,
            height: 50,
            groupIds: ["group"],
          }),
          API.createElement({
            type: "rectangle",
            id: "member2",
            x: 300,
            y: 100,
            width: 50,
            height: 50,
            groupIds: ["group"],
          }),
        ];
      });
    });

    it("selects nothing in 'contain' mode, as the group isn't complete", () => {
      expect(h.state.boxSelectionMode).toBe("contain");

      drawLasso(LASSO);

      expect(selectedIds()).toEqual([]);
    });

    it("selects the whole group in 'overlap' mode", () => {
      act(() => h.app.setState({ boxSelectionMode: "overlap" }));

      drawLasso(LASSO);

      expect(selectedIds()).toEqual(["member1", "member2"]);
    });

    it("selects the whole group once all its members are enclosed", () => {
      expect(h.state.boxSelectionMode).toBe("contain");

      drawLasso(
        (
          [
            [80, 80],
            [400, 80],
            [400, 200],
            [80, 200],
            [80, 80],
          ] as [number, number][]
        ).map(([x, y]) => pointFrom<GlobalPoint>(x, y)),
      );

      expect(selectedIds()).toEqual(["member1", "member2"]);
    });
  });

  it("contains an element whose frame-clipped part is enclosed", () => {
    act(() => {
      h.elements = [
        API.createElement({
          type: "frame",
          id: "frame",
          x: 0,
          y: 0,
          width: 200,
          height: 200,
        }),
        // NOTE: overflows the frame to the right, so only the x = 150 to 200
        // part of it is visible
        API.createElement({
          type: "rectangle",
          id: "overflowing",
          x: 150,
          y: 50,
          width: 100,
          height: 50,
          frameId: "frame",
        }),
      ];
    });

    // NOTE: wraps the visible part of the rectangle, while its right edge cuts
    // through the clipped-away part of it
    const LASSO: GlobalPoint[] = (
      [
        [140, 40],
        [210, 40],
        [210, 110],
        [140, 110],
        [140, 40],
      ] as [number, number][]
    ).map(([x, y]) => pointFrom<GlobalPoint>(x, y));

    expect(h.state.boxSelectionMode).toBe("contain");

    drawLasso(LASSO);

    expect(selectedIds()).toEqual(["overflowing"]);
  });

  it("contains elements without an outline, such as a freedraw dot", () => {
    act(() => {
      h.elements = [
        API.createElement({
          type: "freedraw",
          id: "dot",
          x: 100,
          y: 100,
          width: 0,
          height: 0,
          points: [pointFrom<LocalPoint>(0, 0)],
        }),
      ];
    });

    const LASSO: GlobalPoint[] = (
      [
        [80, 80],
        [120, 80],
        [120, 120],
        [80, 120],
        [80, 80],
      ] as [number, number][]
    ).map(([x, y]) => pointFrom<GlobalPoint>(x, y));

    expect(h.state.boxSelectionMode).toBe("contain");

    drawLasso(LASSO);

    expect(selectedIds()).toEqual(["dot"]);
  });

  it("contains elements whose outline lies exactly on the lasso path", () => {
    act(() => {
      h.elements = [
        API.createElement({
          type: "rectangle",
          id: "rect",
          x: 100,
          y: 100,
          width: 50,
          height: 50,
        }),
      ];
    });

    // NOTE: a lasso running exactly along one edge of the rectangle, from each
    // of the four sides in turn. Which side it is may not decide the outcome.
    const LASSOS = {
      right: [
        [80, 80],
        [150, 80],
        [150, 200],
        [80, 200],
      ],
      left: [
        [100, 80],
        [200, 80],
        [200, 200],
        [100, 200],
      ],
      top: [
        [80, 100],
        [200, 100],
        [200, 200],
        [80, 200],
      ],
      bottom: [
        [80, 50],
        [200, 50],
        [200, 150],
        [80, 150],
      ],
    } as Record<string, [number, number][]>;

    expect(h.state.boxSelectionMode).toBe("contain");

    for (const [side, lasso] of Object.entries(LASSOS)) {
      drawLasso(
        [...lasso, lasso[0]].map(([x, y]) => pointFrom<GlobalPoint>(x, y)),
      );

      expect([side, selectedIds()]).toEqual([side, ["rect"]]);
    }
  });
});
