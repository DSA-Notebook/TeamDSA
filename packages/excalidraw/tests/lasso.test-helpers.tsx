import { pointFrom } from "@excalidraw/math";
import { getElementLineSegments } from "@excalidraw/element";
import { Excalidraw } from "../index";
import { getLassoSelectedElementIds } from "../lasso/utils";
import { act, render } from "./test-utils";

import type {
  GlobalPoint,
  LocalPoint,
  Radians,
  ElementsSegmentsMap,
} from "@excalidraw/math";
import type { ExcalidrawElement } from "@excalidraw/element/types";

export const { h } = window;

export const registerLassoBeforeEach = () => {
  beforeEach(async () => {
    localStorage.clear();
    await render(<Excalidraw handleKeyboardGlobally={true} />);
    h.state.width = 1000;
    h.state.height = 1000;
  });
};

export const updatePath = (startPoint: GlobalPoint, points: LocalPoint[]) => {
  act(() => {
    h.app.lassoTrail.startPath(startPoint[0], startPoint[1]);

    points.forEach((point) => {
      h.app.lassoTrail.addPointToPath(
        startPoint[0] + point[0],
        startPoint[1] + point[1],
      );
    });

    const elementsSegments: ElementsSegmentsMap = new Map();
    for (const element of h.elements) {
      const segments = getElementLineSegments(
        element,
        h.app.scene.getElementsMapIncludingDeleted(),
      );
      elementsSegments.set(element.id, segments);
    }

    const result = getLassoSelectedElementIds({
      lassoPath:
        h.app.lassoTrail
          .getCurrentTrail()
          ?.originalPoints?.map((p) => pointFrom<GlobalPoint>(p[0], p[1])) ??
        [],
      elements: h.elements,
      elementsMap: h.scene.getNonDeletedElementsMap(),
      elementsSegments,
      intersectedElements: new Set(),
      enclosedElements: new Set(),
      mode: h.state.boxSelectionMode,
    });

    act(() =>
      h.app.lassoTrail.selectElementsFromIds(result.selectedElementIds),
    );

    h.app.lassoTrail.endPath();
  });
};

export const registerBasicLassoElementsBeforeEach = () => {
  beforeEach(() => {
    const elements: ExcalidrawElement[] = [
      {
        id: "FLZN67ISZbMV-RH8SzS9W",
        type: "rectangle",
        x: 0,
        y: 0,
        width: 107.11328125,
        height: 90.16015625,
        angle: 5.40271241072378,
        strokeColor: "#1e1e1e",
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth: 2,
        strokeStyle: "solid",
        roughness: 1,
        opacity: 100,
        groupIds: [],
        frameId: null,
        index: "a8",
        roundness: {
          type: 3,
        },
        seed: 1558764732,
        version: 43,
        versionNonce: 575357188,
        isDeleted: false,
        boundElements: [],
        updated: 1740723127946,
        link: null,
        locked: false,
      },
      {
        id: "T3TSAFUwp--pT2b_q7Y5U",
        type: "diamond",
        x: 349.822265625,
        y: -201.244140625,
        width: 123.3828125,
        height: 74.66796875,
        angle: 0.6498998717212414,
        strokeColor: "#1e1e1e",
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth: 2,
        strokeStyle: "solid",
        roughness: 1,
        opacity: 100,
        groupIds: [],
        frameId: null,
        index: "a9",
        roundness: {
          type: 2,
        },
        seed: 1720937276,
        version: 69,
        versionNonce: 1991578556,
        isDeleted: false,
        boundElements: [],
        updated: 1740723132096,
        link: null,
        locked: false,
      },
      {
        id: "a9RZwSeqlZHyhses2iYZ0",
        type: "ellipse",
        x: 188.259765625,
        y: -48.193359375,
        width: 146.8984375,
        height: 91.01171875,
        angle: 0.6070652964532064,
        strokeColor: "#1e1e1e",
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth: 2,
        strokeStyle: "solid",
        roughness: 1,
        opacity: 100,
        groupIds: [],
        frameId: null,
        index: "aA",
        roundness: {
          type: 2,
        },
        seed: 476696636,
        version: 38,
        versionNonce: 1903760444,
        isDeleted: false,
        boundElements: [],
        updated: 1740723125079,
        link: null,
        locked: false,
      },
      {
        id: "vCw17KEn9h4sY2KMdnq0G",
        type: "arrow",
        x: -257.388671875,
        y: 78.583984375,
        width: 168.4765625,
        height: 153.38671875,
        angle: 0,
        strokeColor: "#1e1e1e",
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth: 2,
        strokeStyle: "solid",
        roughness: 1,
        opacity: 100,
        groupIds: [],
        frameId: null,
        index: "aB",
        roundness: {
          type: 2,
        },
        seed: 1302309508,
        version: 19,
        versionNonce: 1230691388,
        isDeleted: false,
        boundElements: [],
        updated: 1740723110578,
        link: null,
        locked: false,
        points: [
          [0, 0],
          [168.4765625, -153.38671875],
        ],
        startBinding: null,
        endBinding: null,
        startArrowhead: null,
        endArrowhead: "arrow",
        elbowed: false,
      },
      {
        id: "dMsLoKhGsWQXpiKGWZ6Cn",
        type: "line",
        x: -113.748046875,
        y: -165.224609375,
        width: 206.12890625,
        height: 35.4140625,
        angle: 0,
        strokeColor: "#1e1e1e",
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth: 2,
        strokeStyle: "solid",
        roughness: 1,
        opacity: 100,
        groupIds: [],
        frameId: null,
        index: "aC",
        roundness: {
          type: 2,
        },
        seed: 514585788,
        version: 18,
        versionNonce: 1338507580,
        isDeleted: false,
        boundElements: [],
        updated: 1740723112995,
        link: null,
        locked: false,
        points: [
          [0, 0],
          [206.12890625, 35.4140625],
        ],
        startBinding: null,
        endBinding: null,
        startArrowhead: null,
        endArrowhead: null,
      },
      {
        id: "1GUDjUg8ibE_4qMFtdQiK",
        type: "freedraw",
        x: 384.404296875,
        y: 91.580078125,
        width: 537.55078125,
        height: 288.48046875,
        angle: 5.5342222396022285,
        strokeColor: "#1e1e1e",
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth: 2,
        strokeStyle: "solid",
        roughness: 1,
        opacity: 100,
        groupIds: [],
        frameId: null,
        index: "aD",
        roundness: null,
        seed: 103578044,
        version: 167,
        versionNonce: 1117299588,
        isDeleted: false,
        boundElements: [],
        updated: 1740723137180,
        link: null,
        locked: false,
        points: [
          [0, 0],
          [-0.10546875, 0],
          [-3.23046875, -0.859375],
          [-18.09765625, -4.6953125],
          [-54.40625, -13.765625],
          [-103.48046875, -23.05859375],
          [-155.6640625, -27.5390625],
          [-205.5703125, -27.96484375],
          [-239, -24.4765625],
          [-257.27734375, -17.0390625],
          [-270.1015625, -5.43359375],
          [-279.94140625, 12.12109375],
          [-286.828125, 36.6875],
          [-291.03515625, 65.63671875],
          [-292.5546875, 94.96875],
          [-291.8203125, 122.1875],
          [-286.140625, 144.703125],
          [-274.60546875, 160.01953125],
          [-257.1171875, 170.375],
          [-237.7890625, 176.1953125],
          [-218.85546875, 178.69921875],
          [-199.33984375, 181.56640625],
          [-182.4609375, 188.4765625],
          [-168.97265625, 200.14453125],
          [-160.83984375, 211.1875],
          [-156.40234375, 220.0703125],
          [-153.60546875, 226.12890625],
          [-151.3203125, 229.30078125],
          [-146.28125, 231.7421875],
          [-136.140625, 233.30859375],
          [-122.1953125, 233.80078125],
          [-108.66015625, 234.23828125],
          [-97.0234375, 235.0546875],
          [-89.6171875, 235.7421875],
          [-85.84375, 237.52734375],
          [-82.546875, 240.41796875],
          [-79.64453125, 243.2734375],
          [-75.71875, 245.99609375],
          [-69.734375, 248.4453125],
          [-59.6640625, 250.87890625],
          [-45.1171875, 252.4453125],
          [-23.9453125, 251.7265625],
          [7.41796875, 244.0546875],
          [48.58203125, 223.734375],
          [93.5078125, 192.859375],
          [135.8359375, 153.9453125],
          [168.875, 114.015625],
          [186.5625, 86.640625],
          [194.9765625, 71.19140625],
          [199.0234375, 62.671875],
          [199.875, 59.6171875],
          [200.1796875, 58.72265625],
          [200.4140625, 58.62109375],
          [200.87109375, 58.57421875],
          [203.1796875, 58.2734375],
          [208.72265625, 55.671875],
          [216.421875, 50.89453125],
          [224.546875, 45.265625],
          [234.40625, 36.30859375],
          [241.71484375, 28.14453125],
          [243.6875, 24.1171875],
          [244.6171875, 21.34375],
          [244.99609375, 18.5625],
          [243.78515625, 12.41015625],
          [237.6328125, -4.8125],
          [222.91796875, -36.03515625],
          [222.91796875, -36.03515625],
        ],
        pressures: [],
        simulatePressure: true,
      },
    ].map(
      (e) =>
        ({
          ...e,
          angle: e.angle as Radians,
          index: null,
        } as ExcalidrawElement),
    );

    act(() => {
      h.elements = elements;
      h.app.setActiveTool({ type: "lasso" });
      h.app.setState({ boxSelectionMode: "overlap" });
    });
  });
};
