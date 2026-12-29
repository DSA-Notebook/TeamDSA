import type {
  GlobalPoint,
} from "@excalidraw/math";
import type {
  Bounds,
} from "@excalidraw/common";
import type {
  Heading,
} from "../heading";
import type {
  Arrowhead,
  ExcalidrawBindableElement,
  FixedPointBinding,
} from "../types";

export type GridAddress = [number, number] & { _brand: "gridaddress" };

export type Node = {
  f: number;
  g: number;
  h: number;
  closed: boolean;
  visited: boolean;
  parent: Node | null;
  pos: GlobalPoint;
  addr: GridAddress;
};

export type Grid = {
  row: number;
  col: number;
  data: (Node | null)[];
};

export type ElbowArrowState = {
  x: number;
  y: number;
  startBinding: FixedPointBinding | null;
  endBinding: FixedPointBinding | null;
  startArrowhead: Arrowhead | null;
  endArrowhead: Arrowhead | null;
};

export type ElbowArrowData = {
  dynamicAABBs: Bounds[];
  startDonglePosition: GlobalPoint | null;
  startGlobalPoint: GlobalPoint;
  startHeading: Heading;
  endDonglePosition: GlobalPoint | null;
  endGlobalPoint: GlobalPoint;
  endHeading: Heading;
  commonBounds: Bounds;
  hoveredStartElement: ExcalidrawBindableElement | null;
  hoveredEndElement: ExcalidrawBindableElement | null;
};

export const DEDUP_TRESHOLD = 1;

export const BASE_PADDING = 40;

export const MAX_POS = 1e6;
