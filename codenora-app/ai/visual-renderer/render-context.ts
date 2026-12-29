/**
 * RenderContext registry and deterministic positioning helper for visual rendering.
 */

import type {
  ExcalidrawElement,
  ExcalidrawTextElement,
} from "@excalidraw/element/types";

import type { SemanticPosition } from "../visual-dsl";
import { DEFAULT_RENDER_OPTIONS } from "./styles-and-geometry";
import type {
  BoundingBox,
  RenderedRecord,
  RenderOptions,
} from "./styles-and-geometry";

export class RenderContext {
  private registry = new Map<string, RenderedRecord>();
  private aliasMap = new Map<string, string>();
  private allElements: ExcalidrawElement[] = [];
  private errors: string[] = [];
  private lastRenderedId: string | null = null;
  public cursor: { x: number; y: number };
  public options: RenderOptions;

  constructor(options?: Partial<RenderOptions>) {
    this.options = { ...DEFAULT_RENDER_OPTIONS, ...options };
    this.cursor = { x: this.options.startX, y: this.options.startY };
  }

  getRecord(dslId: string): RenderedRecord | undefined {
    if (!dslId) {
      return undefined;
    }
    // 1. Direct exact match
    const exact = this.registry.get(dslId);
    if (exact) {
      return exact;
    }

    // 2. Lowercase direct match
    const lower = dslId.toLowerCase().trim();
    if (this.aliasMap.has(lower)) {
      const mappedId = this.aliasMap.get(lower)!;
      const rec = this.registry.get(mappedId);
      if (rec) {
        return rec;
      }
    }

    // 3. Suffix / prefix matches (e.g. 'arr-30' -> '30' or 'node-1-label' -> 'node-1')
    if (lower.endsWith("-label")) {
      const base = dslId.slice(0, -6);
      const rec = this.getRecord(base);
      if (rec) {
        return rec;
      }
    }

    const numMatch = lower.match(/\d+$/);
    if (numMatch && this.aliasMap.has(numMatch[0])) {
      const mappedId = this.aliasMap.get(numMatch[0])!;
      const rec = this.registry.get(mappedId);
      if (rec) {
        return rec;
      }
    }

    return undefined;
  }

  hasRecord(dslId: string): boolean {
    return this.getRecord(dslId) !== undefined;
  }

  hasDirect(dslId: string): boolean {
    return this.registry.has(dslId);
  }

  getLastRenderedRecord(): RenderedRecord | undefined {
    return this.lastRenderedId
      ? this.getRecord(this.lastRenderedId)
      : undefined;
  }

  getLastRenderedId(): string | null {
    return this.lastRenderedId;
  }

  getGap(axis: "horizontal" | "vertical" = "horizontal"): number {
    return axis === "horizontal"
      ? this.options.horizontalGap
      : this.options.verticalGap;
  }

  private registerAliases(dslId: string, role?: string, text?: string): void {
    const idLower = dslId.toLowerCase().trim();
    this.aliasMap.set(idLower, dslId);

    // Number extraction from ID (e.g. "arr-30" or "item-2" -> "30" or "2")
    const idNum = idLower.match(/\d+$/);
    if (idNum) {
      this.aliasMap.set(idNum[0], dslId);
      this.aliasMap.set(`arr-${idNum[0]}`, dslId);
      this.aliasMap.set(`array-${idNum[0]}`, dslId);
    }

    if (role) {
      this.aliasMap.set(role.toLowerCase().trim(), dslId);
    }

    if (text) {
      const cleanText = text.toLowerCase().trim();
      this.aliasMap.set(cleanText, dslId);
      const textNum = cleanText.match(/^\d+/);
      if (textNum) {
        this.aliasMap.set(textNum[0], dslId);
        this.aliasMap.set(`arr-${textNum[0]}`, dslId);
        this.aliasMap.set(`array-${textNum[0]}`, dslId);
      }
      if (cleanText.includes("mid")) {
        this.aliasMap.set("mid", dslId);
        this.aliasMap.set("midpoint", dslId);
      }
      if (cleanText.includes("root")) {
        this.aliasMap.set("root", dslId);
      }
      if (cleanText.includes("head")) {
        this.aliasMap.set("head", dslId);
      }
      if (cleanText.includes("top")) {
        this.aliasMap.set("top", dslId);
      }
    }
  }

  register(
    dslId: string,
    primaryElement: ExcalidrawElement,
    textElement: ExcalidrawTextElement | undefined,
    allElements: ExcalidrawElement[],
  ): RenderedRecord {
    const record: RenderedRecord = {
      dslId,
      primaryElement,
      textElement,
      allElements,
      bounds: {
        x: primaryElement.x,
        y: primaryElement.y,
        width: primaryElement.width,
        height: primaryElement.height,
      },
    };
    this.registry.set(dslId, record);
    this.registerAliases(
      dslId,
      primaryElement.customData?.role as string | undefined,
      textElement?.text,
    );
    this.lastRenderedId = dslId;
    this.allElements.push(...allElements);
    this.updateCursor(record.bounds);
    return record;
  }

  addOverlayElements(elements: ExcalidrawElement[]) {
    this.allElements.push(...elements);
  }

  seedRecord(dslId: string, element: ExcalidrawElement): void {
    if (this.registry.has(dslId)) {
      return;
    }
    const record: RenderedRecord = {
      dslId,
      primaryElement: element,
      textElement:
        element.type === "text"
          ? (element as ExcalidrawTextElement)
          : undefined,
      allElements: [element],
      bounds: {
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height,
      },
    };
    this.registry.set(dslId, record);
    this.registerAliases(
      dslId,
      element.customData?.role as string | undefined,
      element.type === "text"
        ? (element as ExcalidrawTextElement).text
        : undefined,
    );
  }

  updateRecordElements(
    dslId: string,
    newElements: ExcalidrawElement[],
    newBounds: BoundingBox,
  ) {
    const existing = this.registry.get(dslId);
    if (!existing) {
      return;
    }

    const oldIds = new Set(existing.allElements.map((e) => e.id));
    this.allElements = this.allElements.filter((e) => !oldIds.has(e.id));
    this.allElements.push(...newElements);

    existing.allElements = newElements;
    existing.primaryElement = newElements[0];
    existing.bounds = newBounds;
    this.updateCursor(newBounds);
  }

  updateEndpointElement(dslId: string, updatedEl: ExcalidrawElement): void {
    const existing = this.getRecord(dslId);
    if (!existing) {
      return;
    }
    existing.primaryElement = updatedEl;
    if (existing.allElements) {
      existing.allElements = existing.allElements.map((e) =>
        e.id === updatedEl.id ? updatedEl : e,
      );
    } else {
      existing.allElements = [updatedEl];
    }
    this.allElements = this.allElements.map((e) =>
      e.id === updatedEl.id ? updatedEl : e,
    );
  }

  deleteRecord(dslId: string): boolean {
    const existing = this.getRecord(dslId);
    if (!existing) {
      return false;
    }

    const actualId = existing.dslId;
    const oldIds = new Set(existing.allElements.map((e) => e.id));
    this.allElements = this.allElements.filter((e) => !oldIds.has(e.id));
    this.registry.delete(actualId);
    if (this.lastRenderedId === actualId) {
      this.lastRenderedId = null;
    }
    return true;
  }

  updateCursor(bounds: BoundingBox) {
    this.cursor.x = bounds.x + bounds.width + this.options.horizontalGap;
    this.cursor.y = bounds.y;
  }

  addError(error: string) {
    this.errors.push(error);
  }

  getErrors(): readonly string[] {
    return this.errors;
  }

  getAllElements(): readonly ExcalidrawElement[] {
    return this.allElements;
  }

  getRegistry(): ReadonlyMap<string, RenderedRecord> {
    return this.registry;
  }
}

// ============================================================================
// Layout Positioning System
// ============================================================================

export function computePosition(
  context: RenderContext,
  width: number,
  height: number,
  position?: SemanticPosition,
): { x: number; y: number } {
  const gapX = context.getGap("horizontal");
  const gapY = context.getGap("vertical");

  // If explicit anchor is specified, or placement is provided with last element as anchor
  const anchorId =
    position?.relativeTo ??
    (position?.placement || position?.slot !== undefined
      ? context.getLastRenderedId()
      : null);
  const anchor = anchorId ? context.getRecord(anchorId) : null;

  if (anchor) {
    const ab = anchor.bounds;
    const placement = position?.placement ?? "right_of";
    const align = position?.align ?? "center";

    let x = 0;
    let y = 0;

    switch (placement) {
      case "right_of":
        x = ab.x + ab.width + gapX;
        y =
          align === "start"
            ? ab.y
            : align === "end"
            ? ab.y + ab.height - height
            : ab.y + (ab.height - height) / 2;
        break;

      case "left_of":
        x = ab.x - width - gapX;
        y =
          align === "start"
            ? ab.y
            : align === "end"
            ? ab.y + ab.height - height
            : ab.y + (ab.height - height) / 2;
        break;

      case "below":
        x =
          align === "start"
            ? ab.x
            : align === "end"
            ? ab.x + ab.width - width
            : ab.x + (ab.width - width) / 2;
        y = ab.y + ab.height + gapY;
        break;

      case "above":
        x =
          align === "start"
            ? ab.x
            : align === "end"
            ? ab.x + ab.width - width
            : ab.x + (ab.width - width) / 2;
        y = ab.y - height - gapY;
        break;

      case "inside":
      case "center":
        x = ab.x + (ab.width - width) / 2;
        y = ab.y + (ab.height - height) / 2;
        break;
    }

    if (position?.slot !== undefined) {
      // Slot offset: for arrays or sequential slots (anchored at base element)
      x = ab.x + position.slot * (width + Math.floor(gapX / 4));
      y = ab.y;
    }

    return { x: Math.round(x), y: Math.round(y) };
  }

  // Fallback 1: if there is a previous element, place right_of previous
  const prev = context.getLastRenderedRecord();
  if (prev) {
    return {
      x: Math.round(prev.bounds.x + prev.bounds.width + gapX),
      y: Math.round(prev.bounds.y),
    };
  }

  // Fallback 2: initial cursor location
  return {
    x: Math.round(context.cursor.x),
    y: Math.round(context.cursor.y),
  };
}
