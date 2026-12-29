import type { ExcalidrawElement } from "@excalidraw/element/types";

export interface MathBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MathPrimitiveResult {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
  bounds: MathBounds;
  worldToCanvas?: (wx: number, wy: number) => { x: number; y: number };
}

export function stampIds(elements: ExcalidrawElement[]): void {
  for (const el of elements) {
    const dslId = el.customData?.dslId as string | undefined;
    if (dslId) {
      (el as any).id = dslId;
    }
  }
}
