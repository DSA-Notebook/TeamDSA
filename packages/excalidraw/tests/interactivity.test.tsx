import React from "react";
import { CODES } from "@excalidraw/common";
import { actionZoomIn } from "../actions/actionCanvas";
import { Excalidraw } from "../index";
import { API } from "./helpers/api";
import { Keyboard, UI } from "./helpers/ui";
import { getTextEditor, updateTextEditor } from "./queries/dom";
import {
  act,
  fireEvent,
  GlobalTestState,
  mockBoundingClientRect,
  render,
  restoreOriginalGetBoundingClientRect,
  waitFor,
} from "./test-utils";
import {
  h,
  mouse,
  sleep,
  wheelZoom,
  wheelPan,
  pressZoomShortcut,
  rightClickCanvas,
  dispatchPaste,
  queryContainer,
  registerInteractivityBeforeEach,
} from "./interactivity.test-helpers";

import type { ExcalidrawElement } from "@excalidraw/element/types";

registerInteractivityBeforeEach();

describe("baseline (interactive & ui enabled by default)", () => {
  beforeEach(async () => {
    mockBoundingClientRect();
    await render(<Excalidraw autoFocus={true} handleKeyboardGlobally={true} />);
    await waitFor(() => expect(h.state.width).toBe(200));
    Object.assign(document, {
      elementFromPoint: () => GlobalTestState.canvas,
    });
  });

  afterEach(() => {
    restoreOriginalGetBoundingClientRect();
  });

  it("user input mechanisms used in this suite actually affect the editor", async () => {
    expect(h.state.viewModeEnabled).toBe(false);

    // ctrl+wheel zooms
    const initialZoom = h.state.zoom.value;
    wheelZoom();
    expect(h.state.zoom.value).toBeGreaterThan(initialZoom);

    // plain wheel pans
    const { scrollX, scrollY } = h.state;
    wheelPan();
    expect([h.state.scrollX, h.state.scrollY]).not.toEqual([scrollX, scrollY]);

    // ctrl+"=" zooms in
    const zoomBeforeKeyboard = h.state.zoom.value;
    pressZoomShortcut(CODES.EQUAL);
    expect(h.state.zoom.value).toBeGreaterThan(zoomBeforeKeyboard);

    // paste inserts elements
    await dispatchPaste();
    await waitFor(() => expect(h.elements.length).toBe(1));

    // right-click opens the context menu
    rightClickCanvas();
    expect(h.state.contextMenu).not.toBe(null);
    expect(UI.queryContextMenu()).not.toBe(null);
  });

  it("renders UI chrome", () => {
    expect(queryContainer(".layer-ui__wrapper")).not.toBe(null);
    expect(queryContainer(".App-toolbar")).not.toBe(null);
    expect(queryContainer(".excalidraw--non-interactive")).toBe(null);
    expect(queryContainer(".excalidraw--ui-hidden")).toBe(null);
  });
});

describe("interaction={false}", () => {
  let rectangle: ExcalidrawElement;

  beforeEach(async () => {
    mockBoundingClientRect();
    rectangle = API.createElement({
      type: "rectangle",
      x: 10,
      y: 10,
      width: 50,
      height: 50,
    });
    await render(
      <Excalidraw
        interaction={false}
        autoFocus={true}
        handleKeyboardGlobally={true}
        initialData={{ elements: [rectangle] }}
      />,
    );
    await waitFor(() => expect(h.state.width).toBe(200));
    Object.assign(document, {
      elementFromPoint: () => GlobalTestState.canvas,
    });
  });

  afterEach(() => {
    restoreOriginalGetBoundingClientRect();
  });

  it("forces viewModeEnabled", () => {
    expect(h.state.viewModeEnabled).toBe(true);
  });

  it("container gets the excalidraw--non-interactive class", () => {
    const container = queryContainer(".excalidraw-container")!;
    expect(container).not.toBe(null);
    expect(container.classList.contains("excalidraw--non-interactive")).toBe(
      true,
    );
  });

  it("wheel does not zoom or pan", () => {
    const { scrollX, scrollY } = h.state;
    const zoom = h.state.zoom.value;

    wheelZoom();
    expect(h.state.zoom.value).toBe(zoom);

    wheelPan();
    expect(h.state.scrollX).toBe(scrollX);
    expect(h.state.scrollY).toBe(scrollY);
  });

  it("keyboard zoom shortcuts are inert", () => {
    // zoom to != 100% first so ctrl+0 (reset zoom) would be observable
    act(() => {
      h.app.actionManager.executeAction(actionZoomIn, "api");
    });
    const zoom = h.state.zoom.value;
    expect(zoom).not.toBe(1);

    pressZoomShortcut(CODES.EQUAL);
    expect(h.state.zoom.value).toBe(zoom);

    pressZoomShortcut(CODES.MINUS);
    expect(h.state.zoom.value).toBe(zoom);

    pressZoomShortcut(CODES.ZERO);
    expect(h.state.zoom.value).toBe(zoom);

    // page-scroll keys are inert as well (navigation-only)
    const { scrollY } = h.state;
    fireEvent.keyDown(document, { key: "PageDown", code: "PageDown" });
    expect(h.state.scrollY).toBe(scrollY);
  });

  it("pointer down+drag neither selects nor pans", () => {
    const { scrollX, scrollY } = h.state;

    // drag starting on top of the rectangle
    mouse.downAt(30, 30);
    mouse.moveTo(80, 80);
    mouse.upAt(80, 80);

    expect(h.state.selectedElementIds).toEqual({});
    expect(h.state.scrollX).toBe(scrollX);
    expect(h.state.scrollY).toBe(scrollY);

    // plain click on the element doesn't select either
    mouse.reset();
    mouse.clickAt(30, 30);
    expect(h.state.selectedElementIds).toEqual({});
  });

  it("prevents the native context menu without opening Excalidraw's", () => {
    const event = rightClickCanvas();
    expect(event.defaultPrevented).toBe(true);
    expect(h.state.contextMenu).toBe(null);
    expect(UI.queryContextMenu()).toBe(null);
  });

  it("paste is inert", async () => {
    expect(h.elements.length).toBe(1);
    await dispatchPaste();
    // paste is async; give it time to (not) insert
    await act(async () => {
      await sleep(50);
    });
    expect(h.elements.length).toBe(1);
  });

  it("programmatic viewport API still works", () => {
    expect(h.state.zoom.value).toBe(1);

    act(() => {
      h.app.viewport.setViewport({
        target: [0, 0, 1000, 1000],
        fit: "scale-down",
        animation: false,
      });
    });

    // 200x100 viewport fitted to a 1000x1000 box
    expect(h.state.zoom.value).toBeCloseTo(0.1);
  });

  it("programmatic updateScene still works", () => {
    expect(h.elements.length).toBe(1);

    const other = API.createElement({
      type: "ellipse",
      x: 100,
      y: 100,
      width: 30,
      height: 30,
    });
    API.updateScene({ elements: [...h.elements, other] });

    expect(h.elements.length).toBe(2);
  });

  it('executeAction no-ops for user sources but works for "api"', () => {
    const zoom = h.state.zoom.value;

    act(() => {
      h.app.actionManager.executeAction(actionZoomIn, "ui");
    });
    expect(h.state.zoom.value).toBe(zoom);

    act(() => {
      h.app.actionManager.executeAction(actionZoomIn, "keyboard");
    });
    expect(h.state.zoom.value).toBe(zoom);

    act(() => {
      h.app.actionManager.executeAction(actionZoomIn, "api");
    });
    expect(h.state.zoom.value).toBeGreaterThan(zoom);
  });

  it("viewModeEnabled cannot be unset while non-interactive", async () => {
    API.updateScene({ appState: { viewModeEnabled: false } });
    await waitFor(() => {
      expect(h.state.viewModeEnabled).toBe(true);
    });
  });
});

describe("browser zoom prevention (non-interactive)", () => {
  // fireEvent returns `false` when a handler called preventDefault()
  const firesCtrlWheel = () =>
    fireEvent.wheel(GlobalTestState.interactiveCanvas, {
      ctrlKey: true,
      deltaY: -100,
    });

  const firesPlainWheel = () =>
    fireEvent.wheel(GlobalTestState.interactiveCanvas, { deltaY: 40 });

  const firesCtrlZoomKey = () =>
    fireEvent.keyDown(document, { ctrlKey: true, code: CODES.EQUAL });

  it("prevents ctrl+wheel & keyboard zoom by default, keeps page scroll", async () => {
    await render(
      <Excalidraw interaction={false} handleKeyboardGlobally={true} />,
    );

    // browser zoom vectors get preventDefault-ed...
    expect(firesCtrlWheel()).toBe(false);
    expect(firesCtrlZoomKey()).toBe(false);
    // ...while regular scroll passes through to the page
    expect(firesPlainWheel()).toBe(true);
    // and the editor itself didn't zoom either
    expect(h.state.zoom.value).toBe(1);
  });

  it("enabled.browserZoom keeps the browser defaults", async () => {
    await render(
      <Excalidraw
        interaction={{ enabled: { browserZoom: true } }}
        handleKeyboardGlobally={true}
      />,
    );

    expect(
      queryContainer(".excalidraw-container")!.classList.contains(
        "excalidraw--allow-browser-zoom",
      ),
    ).toBe(true);

    expect(firesCtrlWheel()).toBe(true);
    expect(firesCtrlZoomKey()).toBe(true);
    expect(firesPlainWheel()).toBe(true);
    expect(h.state.zoom.value).toBe(1);
  });

  it("toggling enabled.browserZoom at runtime re-attaches listeners", async () => {
    await render(
      <Excalidraw interaction={false} handleKeyboardGlobally={true} />,
    );
    expect(firesCtrlWheel()).toBe(false);

    GlobalTestState.renderResult.rerender(
      <Excalidraw
        interaction={{ enabled: { browserZoom: true } }}
        handleKeyboardGlobally={true}
      />,
    );
    expect(firesCtrlWheel()).toBe(true);
  });
});

describe("toggling `interaction` at runtime", () => {
  afterEach(() => {
    restoreOriginalGetBoundingClientRect();
  });

  it("clears transient state when disabled and re-enables input when re-enabled", async () => {
    mockBoundingClientRect();
    await render(<Excalidraw autoFocus={true} handleKeyboardGlobally={true} />);
    await waitFor(() => expect(h.state.width).toBe(200));

    // draw & select an element, open the context menu
    const rectangle = UI.createElement("rectangle", { x: 10, y: 10, size: 50 });
    expect(h.state.selectedElementIds[rectangle.id]).toBe(true);

    rightClickCanvas();
    expect(h.state.contextMenu).not.toBe(null);

    // flip to non-interactive
    GlobalTestState.renderResult.rerender(
      <Excalidraw
        interaction={false}
        autoFocus={true}
        handleKeyboardGlobally={true}
      />,
    );
    await waitFor(() => {
      expect(h.state.viewModeEnabled).toBe(true);
    });
    expect(h.state.contextMenu).toBe(null);
    expect(h.state.selectedElementIds).toEqual({});

    // input is dead now
    const zoom = h.state.zoom.value;
    wheelZoom();
    expect(h.state.zoom.value).toBe(zoom);

    mouse.reset();
    mouse.clickAt(30, 30);
    expect(h.state.selectedElementIds).toEqual({});

    // flip back to interactive
    GlobalTestState.renderResult.rerender(
      <Excalidraw autoFocus={true} handleKeyboardGlobally={true} />,
    );
    await waitFor(() => {
      expect(h.state.viewModeEnabled).toBe(false);
    });

    // drawing works again
    act(() => {
      h.app.setActiveTool({ type: "rectangle" });
    });
    mouse.reset();
    mouse.downAt(100, 10);
    mouse.moveTo(150, 60);
    mouse.upAt(150, 60);

    expect(h.elements.length).toBe(2);

    // and wheel zoom works again
    wheelZoom();
    expect(h.state.zoom.value).toBeGreaterThan(zoom);
  });

  it("deselects when disabled while already in view mode", async () => {
    mockBoundingClientRect();
    await render(
      <Excalidraw
        viewModeEnabled={true}
        autoFocus={true}
        handleKeyboardGlobally={true}
      />,
    );
    await waitFor(() => expect(h.state.width).toBe(200));

    const rectangle = API.createElement({ type: "rectangle" });
    API.setElements([rectangle]);
    API.setSelectedElements([rectangle]);
    expect(h.state.selectedElementIds[rectangle.id]).toBe(true);

    GlobalTestState.renderResult.rerender(
      <Excalidraw
        interaction={false}
        viewModeEnabled={true}
        autoFocus={true}
        handleKeyboardGlobally={true}
      />,
    );

    await waitFor(() => {
      expect(h.state.selectedElementIds).toEqual({});
    });
  });

  it("submits an active text editor when interaction is disabled", async () => {
    mockBoundingClientRect();
    await render(<Excalidraw autoFocus={true} handleKeyboardGlobally={true} />);
    await waitFor(() => expect(h.state.width).toBe(200));

    const text = API.createElement({
      type: "text",
      text: "before",
      x: 20,
      y: 20,
    });
    API.setElements([text]);
    API.setSelectedElements([text]);
    Keyboard.keyPress("Enter");

    const editor = await getTextEditor();
    updateTextEditor(editor, "committed before disable");

    GlobalTestState.renderResult.rerender(
      <Excalidraw
        interaction={false}
        autoFocus={true}
        handleKeyboardGlobally={true}
      />,
    );

    await waitFor(() => {
      expect(h.state.editingTextElement).toBe(null);
      expect(queryContainer(".excalidraw-wysiwyg")).toBe(null);
    });
    expect(h.elements.find((element) => element.id === text.id)).toMatchObject({
      originalText: "committed before disable",
    });

    // The detached editor must no longer have a live input listener.
    editor.value = "changed after disable";
    fireEvent.input(editor);
    expect(h.elements.find((element) => element.id === text.id)).toMatchObject({
      originalText: "committed before disable",
    });
  });

  it("commits and closes frame-name editing when interaction is disabled", async () => {
    mockBoundingClientRect();
    await render(<Excalidraw autoFocus={true} handleKeyboardGlobally={true} />);
    await waitFor(() => expect(h.state.width).toBe(200));

    const frame = API.createElement({
      type: "frame",
      x: 20,
      y: 30,
      width: 80,
      height: 50,
    });
    API.setElements([frame]);
    API.updateElement(frame, { name: "before" });
    act(() => h.setState({ editingFrame: frame.id }));

    const frameNameInput = await waitFor(() => {
      const input = queryContainer(".frame-name input");
      expect(input).not.toBe(null);
      return input as HTMLInputElement;
    });
    fireEvent.change(frameNameInput, { target: { value: "  committed  " } });

    GlobalTestState.renderResult.rerender(
      <Excalidraw
        interaction={false}
        autoFocus={true}
        handleKeyboardGlobally={true}
      />,
    );

    await waitFor(() => {
      expect(h.state.editingFrame).toBe(null);
      expect(queryContainer(".frame-name input")).toBe(null);
    });
    expect(h.elements.find((element) => element.id === frame.id)).toMatchObject(
      { name: "committed" },
    );
  });

  it("clears held-key state before interaction is re-enabled", async () => {
    mockBoundingClientRect();
    await render(<Excalidraw autoFocus={true} handleKeyboardGlobally={true} />);
    await waitFor(() => expect(h.state.width).toBe(200));

    // If the keyup occurs while non-interactive, App's keyup listener is not
    // attached. The transition itself must therefore clear this state.
    Keyboard.keyDown(" ");
    GlobalTestState.renderResult.rerender(
      <Excalidraw
        interaction={false}
        autoFocus={true}
        handleKeyboardGlobally={true}
      />,
    );
    await waitFor(() => expect(h.state.viewModeEnabled).toBe(true));
    Keyboard.keyUp(" ");

    GlobalTestState.renderResult.rerender(
      <Excalidraw autoFocus={true} handleKeyboardGlobally={true} />,
    );
    await waitFor(() => expect(h.state.viewModeEnabled).toBe(false));

    act(() => h.app.setActiveTool({ type: "rectangle" }));
    mouse.downAt(20, 20);
    mouse.moveTo(80, 70);
    mouse.upAt(80, 70);
    expect(h.elements).toHaveLength(1);
  });

  it("closes native-listener interaction surfaces when disabled", async () => {
    mockBoundingClientRect();
    await render(<Excalidraw autoFocus={true} handleKeyboardGlobally={true} />);
    await waitFor(() => expect(h.state.width).toBe(200));

    Keyboard.keyPress("i");
    await waitFor(() => {
      expect(queryContainer(".excalidraw-eye-dropper-preview")).not.toBe(null);
    });

    GlobalTestState.renderResult.rerender(
      <Excalidraw
        interaction={false}
        autoFocus={true}
        handleKeyboardGlobally={true}
      />,
    );
    await waitFor(() => {
      expect(queryContainer(".excalidraw-eye-dropper-preview")).toBe(null);
    });
  });
});
