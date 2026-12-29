import { createPasteEvent, serializeAsClipboardJSON } from "../clipboard";
import { API } from "./helpers/api";
import { Keyboard, Pointer } from "./helpers/ui";
import { fireEvent, GlobalTestState } from "./test-utils";

export const { h } = window;

export const mouse = new Pointer("mouse");

export const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(() => resolve(null), ms));

// the wheel listener is attached natively on the excalidraw container
// (not via React), so we dispatch a bubbling wheel event from the canvas
export const wheelZoom = () => {
  fireEvent.wheel(GlobalTestState.interactiveCanvas, {
    ctrlKey: true,
    deltaY: -100,
  });
};

export const wheelPan = () => {
  fireEvent.wheel(GlobalTestState.interactiveCanvas, {
    deltaX: 30,
    deltaY: 40,
  });
};

// zoom shortcuts' keyTest matches on `event.code` (CODES.EQUAL/MINUS/ZERO)
export const pressZoomShortcut = (code: string) => {
  Keyboard.withModifierKeys({ ctrl: true }, () => {
    Keyboard.codePress(code);
  });
};

export const rightClickCanvas = () => {
  const event = new MouseEvent("contextmenu", {
    bubbles: true,
    cancelable: true,
    button: 2,
    clientX: 5,
    clientY: 5,
  });
  fireEvent(GlobalTestState.interactiveCanvas, event);
  return event;
};

export const dispatchPaste = async () => {
  const clipboardJSON = await serializeAsClipboardJSON({
    elements: [API.createElement({ type: "rectangle", width: 10, height: 10 })],
    files: null,
  });
  document.dispatchEvent(
    createPasteEvent({ types: { "text/plain": clipboardJSON } }),
  );
};

export const queryContainer = (selector: string) =>
  GlobalTestState.renderResult.container.querySelector(selector);

export const registerInteractivityBeforeEach = () => {
  beforeEach(() => {
  localStorage.clear();
  mouse.reset();
  });
};
