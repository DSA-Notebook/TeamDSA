import { getFontFamilyString, isRTL } from "@excalidraw/common";
import { getLineWidth, getWrappedTextLines } from "@excalidraw/element";
import { pointFrom, pointRotateRads } from "@excalidraw/math";

import type { getFontString } from "@excalidraw/common";
import type { ExcalidrawTextElement } from "@excalidraw/element/types";
import type { Radians } from "@excalidraw/math";

import type { AppState } from "../types";

export type WysiwygTextLayout = {
  angle: Radians;
  font: ReturnType<typeof getFontString>;
  height: number;
  lineHeightPx: number;
  textAlign: ExcalidrawTextElement["textAlign"];
  width: number;
  x: number;
  y: number;
};

export const getTransform = (
  width: number,
  height: number,
  angle: number,
  appState: AppState,
  maxWidth: number,
  maxHeight: number,
) => {
  const { zoom } = appState;
  const degree = (180 * angle) / Math.PI;
  let translateX = (width * (zoom.value - 1)) / 2;
  let translateY = (height * (zoom.value - 1)) / 2;
  if (width > maxWidth && zoom.value !== 1) {
    translateX = (maxWidth * (zoom.value - 1)) / 2;
  }
  if (height > maxHeight && zoom.value !== 1) {
    translateY = (maxHeight * (zoom.value - 1)) / 2;
  }
  return `translate(${translateX}px, ${translateY}px) scale(${zoom.value}) rotate(${degree}deg)`;
};

export const textPropertiesUpdated = (
  updatedTextElement: ExcalidrawTextElement,
  editable: HTMLTextAreaElement,
) => {
  if (!editable.style.fontFamily || !editable.style.fontSize) {
    return false;
  }
  const currentFont = editable.style.fontFamily.replace(/"/g, "");
  if (
    getFontFamilyString({ fontFamily: updatedTextElement.fontFamily }) !==
    currentFont
  ) {
    return true;
  }
  if (`${updatedTextElement.fontSize}px` !== editable.style.fontSize) {
    return true;
  }
  return false;
};

const getLineDirection = (text: string, offset: number) => {
  const hardLineStart = text.lastIndexOf("\n", Math.max(0, offset - 1)) + 1;
  const hardLineEnd = text.indexOf("\n", offset);
  const hardLineText = text.slice(
    hardLineStart,
    hardLineEnd === -1 ? text.length : hardLineEnd,
  );

  return isRTL(hardLineText) ? "rtl" : "ltr";
};

const getCaretBoundaryOffsets = (text: string) => {
  const offsets = [0];
  let offset = 0;

  for (const char of Array.from(text)) {
    offset += char.length;
    offsets.push(offset);
  }

  return offsets;
};

const getLineCaretOffsetFromNativeLayout = ({
  text,
  font,
  lineHeightPx,
  direction,
  targetX,
  ownerDocument,
}: {
  text: string;
  font: ReturnType<typeof getFontString>;
  lineHeightPx: number;
  direction: "ltr" | "rtl";
  targetX: number;
  ownerDocument: Document;
}) => {
  if (
    !text ||
    !ownerDocument.body ||
    typeof ownerDocument.createRange !== "function"
  ) {
    return null;
  }

  const offsets = getCaretBoundaryOffsets(text);
  const mirror = ownerDocument.createElement("div");
  const textNode = ownerDocument.createTextNode(text);
  const range = ownerDocument.createRange();
  const positions: number[] = [];

  mirror.dir = direction;
  Object.assign(mirror.style, {
    position: "fixed",
    top: "0",
    left: "0",
    margin: 0,
    padding: 0,
    border: 0,
    opacity: "0",
    pointerEvents: "none",
    whiteSpace: "pre",
    font,
    lineHeight: `${lineHeightPx}px`,
  });
  mirror.append(textNode);
  ownerDocument.body.append(mirror);

  try {
    for (const offset of offsets) {
      range.setStart(textNode, offset);
      range.setEnd(textNode, offset);
      const caretRect = range.getBoundingClientRect();

      if (!Number.isFinite(caretRect.left)) {
        return null;
      }

      positions.push(caretRect.left);
    }
  } catch {
    return null;
  } finally {
    mirror.remove();
  }

  const leftEdge = Math.min(...positions);
  let closestOffset = offsets[0];
  let closestDistance = Infinity;

  for (let index = 0; index < offsets.length; index++) {
    const distance = Math.abs(positions[index] - leftEdge - targetX);

    if (distance < closestDistance) {
      closestDistance = distance;
      closestOffset = offsets[index];
    }
  }

  return closestOffset;
};

export const getCaretIndexFromSceneCoords = ({
  initialCaretSceneCoords,
  currentTextLayout,
  text,
  whiteSpace,
  ownerDocument,
}: {
  initialCaretSceneCoords: { x: number; y: number } | null;
  currentTextLayout: WysiwygTextLayout | null;
  text: string;
  whiteSpace: string;
  ownerDocument: Document;
}) => {
  if (!initialCaretSceneCoords || !currentTextLayout) {
    return null;
  }

  const layout = currentTextLayout;
  const center = pointFrom(
    layout.x + layout.width / 2,
    layout.y + layout.height / 2,
  );
  const [unrotatedX, unrotatedY] = pointRotateRads(
    pointFrom(initialCaretSceneCoords.x, initialCaretSceneCoords.y),
    center,
    -layout.angle as Radians,
  );
  const localX = unrotatedX - layout.x;
  const localY = unrotatedY - layout.y;
  const lines = getWrappedTextLines(
    text,
    layout.font,
    whiteSpace === "pre-wrap" ? layout.width : Infinity,
  );
  const lineIndex = Math.max(
    0,
    Math.min(lines.length - 1, Math.floor(localY / layout.lineHeightPx)),
  );
  const line = lines[lineIndex];
  const direction = getLineDirection(text, line.start);
  const lineWidth = getLineWidth(line.text, layout.font);
  const lineStartX =
    layout.textAlign === "center"
      ? (layout.width - lineWidth) / 2
      : layout.textAlign === "right"
      ? layout.width - lineWidth
      : 0;
  const relativeX = localX - lineStartX;

  if (!line.text) {
    return line.start;
  }

  const lineCaretOffset = getLineCaretOffsetFromNativeLayout({
    text: line.text,
    font: layout.font,
    lineHeightPx: layout.lineHeightPx,
    direction,
    targetX: relativeX,
    ownerDocument,
  });

  return line.start + (lineCaretOffset || 0);
};

const TAB_SIZE = 4;
const TAB = " ".repeat(TAB_SIZE);
const RE_LEADING_TAB = new RegExp(`^ {1,${TAB_SIZE}}`);

/**
 * @returns indices of start positions of selected lines, in reverse order
 */
const getSelectedLinesStartIndices = (editable: HTMLTextAreaElement) => {
  let { selectionStart, selectionEnd, value } = editable;

  // chars before selectionStart on the same line
  const startOffset = value.slice(0, selectionStart).match(/[^\n]*$/)![0].length;
  // put caret at the start of the line
  selectionStart = selectionStart - startOffset;

  const selected = value.slice(selectionStart, selectionEnd);

  return selected
    .split("\n")
    .reduce(
      (startIndices, line, idx, lines) =>
        startIndices.concat(
          idx
            ? // curr line index is prev line's start + prev line's length + \n
              startIndices[idx - 1] + lines[idx - 1].length + 1
            : // first selected line
              selectionStart,
        ),
      [] as number[],
    )
    .reverse();
};

export const indentEditable = (editable: HTMLTextAreaElement) => {
  const { selectionStart, selectionEnd } = editable;
  const linesStartIndices = getSelectedLinesStartIndices(editable);

  let value = editable.value;
  linesStartIndices.forEach((startIndex: number) => {
    const startValue = value.slice(0, startIndex);
    const endValue = value.slice(startIndex);

    value = `${startValue}${TAB}${endValue}`;
  });

  editable.value = value;

  editable.selectionStart = selectionStart + TAB_SIZE;
  editable.selectionEnd = selectionEnd + TAB_SIZE * linesStartIndices.length;
};

export const outdentEditable = (editable: HTMLTextAreaElement) => {
  const { selectionStart, selectionEnd } = editable;
  const linesStartIndices = getSelectedLinesStartIndices(editable);
  const removedTabs: number[] = [];

  let value = editable.value;
  linesStartIndices.forEach((startIndex) => {
    const tabMatch = value
      .slice(startIndex, startIndex + TAB_SIZE)
      .match(RE_LEADING_TAB);

    if (tabMatch) {
      const startValue = value.slice(0, startIndex);
      const endValue = value.slice(startIndex + tabMatch[0].length);

      // Delete a tab from the line
      value = `${startValue}${endValue}`;
      removedTabs.push(startIndex);
    }
  });

  editable.value = value;

  if (removedTabs.length) {
    if (selectionStart > removedTabs[removedTabs.length - 1]) {
      editable.selectionStart = Math.max(
        selectionStart - TAB_SIZE,
        removedTabs[removedTabs.length - 1],
      );
    } else {
      // If the cursor is before the first tab removed, ex:
      // Line| #1
      //     Line #2
      // Lin|e #3
      // we should reset the selectionStart to his initial value.
      editable.selectionStart = selectionStart;
    }
    editable.selectionEnd = Math.max(
      editable.selectionStart,
      selectionEnd - TAB_SIZE * removedTabs.length,
    );
  }
};

export const isPropertiesTriggerOrContent = (
  target: EventTarget | null | undefined,
  ownerWindow: Window & typeof globalThis,
) => {
  const isPropertiesTrigger =
    target instanceof ownerWindow.HTMLElement &&
    target.classList.contains("properties-trigger");
  const isPropertiesContent =
    (target instanceof ownerWindow.HTMLElement ||
      target instanceof ownerWindow.SVGElement) &&
    !!(target as Element).closest(".properties-content");

  return { isPropertiesTrigger, isPropertiesContent };
};
