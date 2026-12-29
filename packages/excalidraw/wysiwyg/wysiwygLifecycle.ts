import {
  CODES,
  KEYS,
  MIME_TYPES,
  getFontString,
} from "@excalidraw/common";
import {
  bumpVersion,
  getBoundTextElement,
  getBoundTextElementId,
  getBoundTextMaxWidth,
  getContainerElement,
  getTextFromElements,
  getTextWidth,
  isArrowElement,
  isBoundToContainer,
  isTextElement,
  normalizeText,
  redrawTextBoundingBox,
  wrapText,
} from "@excalidraw/element";

import type {
  ExcalidrawLinearElement,
  ExcalidrawTextElement,
} from "@excalidraw/element/types";

import { actionSaveToActiveFile } from "../actions";
import {
  actionResetZoom,
  actionZoomIn,
  actionZoomOut,
} from "../actions/actionCanvas";
import {
  actionDecreaseFontSize,
  actionIncreaseFontSize,
} from "../actions/actionProperties";
import {
  parseClipboard,
  parseDataTransferEvent,
  parseDataTransferEventMimeTypes,
} from "../clipboard";

import { indentEditable, outdentEditable } from "./wysiwygDomHelpers";

import type { ParsedDataTranferList } from "../clipboard";
import type App from "../components/App";

export const createWysiwygTextarea = ({
  ownerDocument,
  element,
}: {
  ownerDocument: Document;
  element: ExcalidrawTextElement;
}) => {
  const editable = ownerDocument.createElement("textarea");

  editable.dir = "auto";
  editable.tabIndex = 0;
  editable.dataset.type = "wysiwyg";
  // prevent line wrapping on Safari
  editable.wrap = "off";
  editable.classList.add("excalidraw-wysiwyg");

  let whiteSpace = "pre";
  let wordBreak = "normal";

  if (isBoundToContainer(element) || !element.autoResize) {
    whiteSpace = "pre-wrap";
    wordBreak = "break-word";
  }
  Object.assign(editable.style, {
    position: "absolute",
    display: "inline-block",
    minHeight: "1em",
    backfaceVisibility: "hidden",
    margin: 0,
    padding: 0,
    border: 0,
    outline: 0,
    resize: "none",
    background: "transparent",
    overflow: "hidden",
    // must be specified because in dark mode canvas creates a stacking context
    zIndex: "var(--zIndex-wysiwyg)",
    wordBreak,
    // prevent line wrapping (`whitespace: nowrap` doesn't work on FF)
    whiteSpace,
    overflowWrap: "break-word",
    boxSizing: "content-box",
  });
  editable.value = element.originalText;

  return { editable, whiteSpace };
};

export const handleWysiwygPaste = async ({
  event,
  editable,
  element,
  app,
}: {
  event: ClipboardEvent;
  editable: HTMLTextAreaElement;
  element: ExcalidrawTextElement;
  app: App;
}) => {
  // we need to synchronously get the MIME types so we can preventDefault()
  // in the same tick (FF requires that)
  const mimeTypes = parseDataTransferEventMimeTypes(event);

  let dataList: ParsedDataTranferList | null = null;

  // when copy/pasting excalidraw elements, only paste the text content
  //
  // Note that these custom MIME types only work within the same family
  // of browsers, so won't work e.g. between chrome and firefox. We could
  // parse the text/plain for existence of excalidraw instead, but this
  // is an edge case
  if (
    mimeTypes.has(MIME_TYPES.excalidrawClipboard) ||
    mimeTypes.has(MIME_TYPES.excalidraw)
  ) {
    // must be called in the same tick
    event.preventDefault();

    dataList = await parseDataTransferEvent(event);

    try {
      const parsed = await parseClipboard(dataList);

      if (parsed.elements) {
        const text = getTextFromElements(parsed.elements);
        if (text) {
          const { selectionStart, selectionEnd, value } = editable;

          editable.value =
            value.slice(0, selectionStart) + text + value.slice(selectionEnd);

          const newPos = selectionStart + text.length;
          editable.selectionStart = editable.selectionEnd = newPos;

          editable.dispatchEvent(new Event("input"));
        }
      }

      // if excalidraw elements don't contain any text elements,
      // don't paste anything
      return;
    } catch {
      console.warn("failed to parse excalidraw clipboard data");
    }
  }

  dataList = dataList || (await parseDataTransferEvent(event));

  const textItem = dataList.findByType(MIME_TYPES.text);
  if (!textItem) {
    return;
  }
  const text = normalizeText(textItem.value);
  if (!text) {
    return;
  }
  const container = getContainerElement(
    element,
    app.scene.getNonDeletedElementsMap(),
  );

  const font = getFontString({
    fontSize: app.state.currentItemFontSize,
    fontFamily: app.state.currentItemFontFamily,
  });
  if (container) {
    const boundTextElement = getBoundTextElement(
      container,
      app.scene.getNonDeletedElementsMap(),
    );
    const wrappedText = wrapText(
      `${editable.value}${text}`,
      font,
      getBoundTextMaxWidth(container, boundTextElement),
    );
    const width = getTextWidth(wrappedText, font);
    editable.style.width = `${width}px`;
  }
};

export const handleWysiwygKeydown = ({
  event,
  editable,
  app,
  updateWysiwygStyle,
  handleSubmit,
  markSubmittedViaKeyboard,
}: {
  event: KeyboardEvent;
  editable: HTMLTextAreaElement;
  app: App;
  updateWysiwygStyle: () => void;
  handleSubmit: () => void;
  markSubmittedViaKeyboard: () => void;
}) => {
  if (!event.shiftKey && actionZoomIn.keyTest(event)) {
    event.preventDefault();
    app.actionManager.executeAction(actionZoomIn);
    updateWysiwygStyle();
  } else if (!event.shiftKey && actionZoomOut.keyTest(event)) {
    event.preventDefault();
    app.actionManager.executeAction(actionZoomOut);
    updateWysiwygStyle();
  } else if (!event.shiftKey && actionResetZoom.keyTest(event)) {
    event.preventDefault();
    app.actionManager.executeAction(actionResetZoom);
    updateWysiwygStyle();
  } else if (actionDecreaseFontSize.keyTest(event)) {
    app.actionManager.executeAction(actionDecreaseFontSize);
  } else if (actionIncreaseFontSize.keyTest(event)) {
    app.actionManager.executeAction(actionIncreaseFontSize);
  } else if (event.key === KEYS.ESCAPE) {
    event.preventDefault();
    markSubmittedViaKeyboard();
    handleSubmit();
  } else if (actionSaveToActiveFile.keyTest(event)) {
    event.preventDefault();
    handleSubmit();
    app.actionManager.executeAction(actionSaveToActiveFile);
  } else if (event.key === KEYS.ENTER && event[KEYS.CTRL_OR_CMD]) {
    event.preventDefault();
    if (event.isComposing || event.keyCode === 229) {
      return;
    }
    markSubmittedViaKeyboard();
    handleSubmit();
  } else if (
    event.key === KEYS.TAB ||
    (event[KEYS.CTRL_OR_CMD] &&
      (event.code === CODES.BRACKET_LEFT || event.code === CODES.BRACKET_RIGHT))
  ) {
    event.preventDefault();
    if (event.isComposing) {
      return;
    } else if (event.shiftKey || event.code === CODES.BRACKET_LEFT) {
      outdentEditable(editable);
    } else {
      indentEditable(editable);
    }
    // We must send an input event to resize the element
    editable.dispatchEvent(new Event("input"));
  }
};

export const finalizeBoundTextOnSubmit = ({
  app,
  elementId,
  value,
}: {
  app: App;
  elementId: ExcalidrawTextElement["id"];
  value: string;
}) => {
  const updateElement = app.scene.getElement(
    elementId,
  ) as ExcalidrawTextElement;
  if (!updateElement) {
    return false;
  }
  const container = getContainerElement(
    updateElement,
    app.scene.getNonDeletedElementsMap(),
  );

  if (container) {
    if (value.trim()) {
      const boundTextElementId = getBoundTextElementId(container);
      if (!boundTextElementId || boundTextElementId !== elementId) {
        app.scene.mutateElement(container, {
          boundElements: (container.boundElements || []).concat({
            type: "text",
            id: elementId,
          }),
        });
      } else if (isArrowElement(container)) {
        // updating an arrow label may change bounds, prevent stale cache:
        bumpVersion(container);
      }
    } else {
      app.scene.mutateElement(container, {
        boundElements: container.boundElements?.filter(
          (ele) =>
            !isTextElement(
              ele as ExcalidrawTextElement | ExcalidrawLinearElement,
            ),
        ),
      });
    }

    redrawTextBoundingBox(updateElement, container, app.scene);
  }

  return true;
};
