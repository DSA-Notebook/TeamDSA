import React from "react";
import { vi } from "vitest";
import { CODES, CURSOR_TYPE, POINTER_BUTTON } from "@excalidraw/common";
import { Excalidraw } from "../index";
import { API } from "./helpers/api";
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
  wheelZoom,
  wheelPan,
  pressZoomShortcut,
  rightClickCanvas,
  queryContainer,
  registerInteractivityBeforeEach,
} from "./interactivity.test-helpers";

import type { MockInstance } from "vitest";
import type { ExcalidrawProps } from "../types";

registerInteractivityBeforeEach();

describe("interaction={{ enabled: { links } }}", () => {
  let onLinkOpenSpy: ReturnType<typeof vi.fn>;
  let windowOpenSpy: MockInstance<typeof window.open>;

  // prevent default inside the handler so the editor doesn't call
  // window.open (mocked anyway, defensively)
  const onLinkOpen: NonNullable<ExcalidrawProps["onLinkOpen"]> = (...args) => {
    onLinkOpenSpy(...args);
    args[1].preventDefault();
  };

  beforeEach(() => {
    onLinkOpenSpy = vi.fn();
    windowOpenSpy = vi.spyOn(window, "open").mockReturnValue(null);
  });

  afterEach(() => {
    windowOpenSpy.mockRestore();
  });

  // NOTE `API.createElement` does not propagate `link`, so it's set via
  // `API.updateElement` (same as laser.test.tsx)
  const addRect = (link: string | null = null) => {
    const rect = API.createElement({
      type: "rectangle",
      x: 20,
      y: 20,
      width: 120,
      height: 90,
    });
    API.setElements([rect]);
    if (link) {
      API.updateElement(rect, { link });
    }
    return rect;
  };

  // the link-mode pointerup relies on `hitLinkElement` being set during a
  // preceding pointermove (on non-touchscreen devices), so hover first
  const clickElementCenter = () => {
    mouse.reset();
    mouse.moveTo(80, 65);
    mouse.clickAt(80, 65);
  };

  it("{enabled: {links: true}}: editor is otherwise inert", async () => {
    await render(
      <Excalidraw
        interaction={{ enabled: { links: true } }}
        handleKeyboardGlobally={true}
      />,
    );

    expect(h.app.isLinksEnabled()).toBe(true);
    expect(h.state.viewModeEnabled).toBe(true);
    expect(queryContainer(".excalidraw--non-interactive")).not.toBe(null);

    const zoom = h.state.zoom.value;
    wheelZoom();
    expect(h.state.zoom.value).toBe(zoom);
    pressZoomShortcut(CODES.EQUAL);
    expect(h.state.zoom.value).toBe(zoom);

    rightClickCanvas();
    expect(h.state.contextMenu).toBe(null);
  });

  it("{enabled: {links: true}}: clicking a linked element opens the link", async () => {
    await render(
      <Excalidraw
        interaction={{ enabled: { links: true } }}
        onLinkOpen={onLinkOpen}
      />,
    );
    const linkedRect = addRect("https://excalidraw.com");

    // hovering a linked element shows the pointer cursor (view-mode style:
    // anywhere on the element counts, not just the link icon)
    mouse.reset();
    mouse.moveTo(80, 65);
    expect(GlobalTestState.interactiveCanvas.style.cursor).toBe(
      CURSOR_TYPE.POINTER,
    );

    mouse.clickAt(80, 65);

    expect(onLinkOpenSpy).toHaveBeenCalledTimes(1);
    expect(onLinkOpenSpy.mock.calls[0][0]).toMatchObject({
      id: linkedRect.id,
      link: "https://excalidraw.com",
    });
    // the custom event was defaultPrevented, so no window.open
    expect(windowOpenSpy).not.toHaveBeenCalled();
    // and the click didn't select the element
    expect(h.state.selectedElementIds).toEqual({});
  });

  it("{enabled: {links: true}}: clicking an element without a link does nothing", async () => {
    await render(
      <Excalidraw
        interaction={{ enabled: { links: true } }}
        onLinkOpen={onLinkOpen}
      />,
    );
    addRect(null);

    clickElementCenter();

    expect(onLinkOpenSpy).not.toHaveBeenCalled();
    expect(windowOpenSpy).not.toHaveBeenCalled();
    expect(h.state.selectedElementIds).toEqual({});
  });

  it("{enabled: {links: false}} and {} behave like interaction={false}", async () => {
    await render(
      <Excalidraw
        interaction={{ enabled: { links: false } }}
        onLinkOpen={onLinkOpen}
      />,
    );
    addRect("https://excalidraw.com");

    expect(h.app.isLinksEnabled()).toBe(false);
    expect(h.state.viewModeEnabled).toBe(true);
    expect(queryContainer(".excalidraw--non-interactive")).not.toBe(null);

    clickElementCenter();
    expect(onLinkOpenSpy).not.toHaveBeenCalled();

    // empty object form is equivalent
    GlobalTestState.renderResult.rerender(
      <Excalidraw interaction={{}} onLinkOpen={onLinkOpen} />,
    );
    expect(h.app.isLinksEnabled()).toBe(false);
    expect(h.state.viewModeEnabled).toBe(true);

    clickElementCenter();
    expect(onLinkOpenSpy).not.toHaveBeenCalled();
    expect(windowOpenSpy).not.toHaveBeenCalled();
  });

  it("interaction={false}: links are disabled", async () => {
    await render(<Excalidraw interaction={false} onLinkOpen={onLinkOpen} />);
    addRect("https://excalidraw.com");

    expect(h.app.isLinksEnabled()).toBe(false);

    clickElementCenter();
    expect(onLinkOpenSpy).not.toHaveBeenCalled();
    expect(windowOpenSpy).not.toHaveBeenCalled();
  });

  it("toggling enabled.links false → true at runtime enables link clicks", async () => {
    await render(
      <Excalidraw
        interaction={{ enabled: { links: false } }}
        onLinkOpen={onLinkOpen}
      />,
    );
    const linkedRect = addRect("https://excalidraw.com");

    clickElementCenter();
    expect(onLinkOpenSpy).not.toHaveBeenCalled();

    GlobalTestState.renderResult.rerender(
      <Excalidraw
        interaction={{ enabled: { links: true } }}
        onLinkOpen={onLinkOpen}
      />,
    );
    expect(h.app.isLinksEnabled()).toBe(true);
    // still non-interactive overall
    expect(h.state.viewModeEnabled).toBe(true);

    clickElementCenter();
    expect(onLinkOpenSpy).toHaveBeenCalledTimes(1);
    expect(onLinkOpenSpy.mock.calls[0][0]).toMatchObject({
      id: linkedRect.id,
    });
  });
});

describe("interaction={{ enabled: { navigation } }}", () => {
  beforeEach(async () => {
    mockBoundingClientRect();
    await render(
      <Excalidraw
        interaction={{ enabled: { navigation: true } }}
        autoFocus={true}
        handleKeyboardGlobally={true}
        initialData={{
          elements: [
            API.createElement({
              type: "rectangle",
              x: 10,
              y: 10,
              width: 50,
              height: 50,
            }),
          ],
        }}
      />,
    );
    await waitFor(() => expect(h.state.width).toBe(200));
  });

  afterEach(() => {
    restoreOriginalGetBoundingClientRect();
  });

  it("wheel pans & ctrl+wheel zooms the canvas", () => {
    expect(h.app.isNavigationEnabled()).toBe(true);
    expect(h.state.viewModeEnabled).toBe(true);
    expect(queryContainer(".excalidraw--navigation")).not.toBe(null);

    const { scrollX, scrollY } = h.state;
    wheelPan();
    expect([h.state.scrollX, h.state.scrollY]).not.toEqual([scrollX, scrollY]);

    const zoom = h.state.zoom.value;
    wheelZoom();
    expect(h.state.zoom.value).toBeGreaterThan(zoom);
  });

  it("pointer drag pans without selecting", () => {
    // the grab cursor applies from mount (managed imperatively)
    expect(GlobalTestState.interactiveCanvas.style.cursor).toBe(
      CURSOR_TYPE.GRAB,
    );

    const { scrollX, scrollY } = h.state;

    mouse.downAt(80, 80);
    mouse.moveTo(30, 30);
    mouse.upAt(30, 30);

    expect([h.state.scrollX, h.state.scrollY]).not.toEqual([scrollX, scrollY]);
    expect(h.state.selectedElementIds).toEqual({});
  });

  it("supports page-scroll keys (PageUp/PageDown)", () => {
    const { scrollY } = h.state;
    fireEvent.keyDown(document, { key: "PageDown", code: "PageDown" });
    expect(h.state.scrollY).toBeLessThan(scrollY);

    fireEvent.keyDown(document, { key: "PageUp", code: "PageUp" });
    expect(h.state.scrollY).toBe(scrollY);

    // shift scrolls horizontally
    const { scrollX } = h.state;
    fireEvent.keyDown(document, {
      key: "PageDown",
      code: "PageDown",
      shiftKey: true,
    });
    expect(h.state.scrollX).toBeLessThan(scrollX);
    expect(h.state.scrollY).toBe(scrollY);
  });

  it("supports canvas zoom & zoom-to-fit keyboard shortcuts", () => {
    // ctrl+"=" zooms in (and is prevented from zooming the browser)
    const zoom = h.state.zoom.value;
    expect(
      fireEvent.keyDown(document, { ctrlKey: true, code: CODES.EQUAL }),
    ).toBe(false);
    expect(h.state.zoom.value).toBeGreaterThan(zoom);

    // ctrl+"0" resets zoom
    fireEvent.keyDown(document, { ctrlKey: true, code: CODES.ZERO });
    expect(h.state.zoom.value).toBe(1);

    // shift+"1" fits all elements
    const { scrollX, scrollY } = h.state;
    fireEvent.keyDown(document, { shiftKey: true, code: CODES.ONE });
    expect([h.state.scrollX, h.state.scrollY]).not.toEqual([scrollX, scrollY]);
  });

  it("editor is otherwise inert", () => {
    // non-navigation shortcuts stay disabled (e.g. select all)
    fireEvent.keyDown(document, { ctrlKey: true, key: "a", code: "KeyA" });
    expect(h.state.selectedElementIds).toEqual({});

    // no selection, no context menu
    mouse.reset();
    mouse.clickAt(30, 30);
    expect(h.state.selectedElementIds).toEqual({});

    rightClickCanvas();
    expect(h.state.contextMenu).toBe(null);
  });

  it("composes with links", async () => {
    const onLinkOpenSpy = vi.fn();
    const windowOpenSpy = vi.spyOn(window, "open").mockReturnValue(null);

    GlobalTestState.renderResult.rerender(
      <Excalidraw
        interaction={{ enabled: { navigation: true, links: true } }}
        autoFocus={true}
        handleKeyboardGlobally={true}
        onLinkOpen={(...args) => {
          onLinkOpenSpy(...args);
          args[1].preventDefault();
        }}
      />,
    );

    const rect = API.createElement({
      type: "rectangle",
      x: 20,
      y: 20,
      width: 120,
      height: 90,
    });
    API.setElements([rect]);
    API.updateElement(rect, { link: "https://excalidraw.com" });

    mouse.reset();
    mouse.moveTo(80, 65);
    mouse.clickAt(80, 65);

    expect(onLinkOpenSpy).toHaveBeenCalledTimes(1);
    expect(onLinkOpenSpy.mock.calls[0][0]).toMatchObject({ id: rect.id });
    windowOpenSpy.mockRestore();
  });

  it("toggling enabled.navigation at runtime re-attaches listeners", () => {
    GlobalTestState.renderResult.rerender(
      <Excalidraw
        interaction={{ enabled: { navigation: false } }}
        autoFocus={true}
        handleKeyboardGlobally={true}
      />,
    );
    const zoom = h.state.zoom.value;
    wheelZoom();
    expect(h.state.zoom.value).toBe(zoom);

    GlobalTestState.renderResult.rerender(
      <Excalidraw
        interaction={{ enabled: { navigation: true } }}
        autoFocus={true}
        handleKeyboardGlobally={true}
      />,
    );
    wheelZoom();
    expect(h.state.zoom.value).toBeGreaterThan(zoom);
  });
});

describe("interaction={{ enabled: { embeds / interactiveContent } }}", () => {
  beforeEach(() => {
    mockBoundingClientRect();
  });

  afterEach(() => {
    restoreOriginalGetBoundingClientRect();
  });

  const addEmbeddable = () => {
    const embed = API.createElement({
      type: "embeddable",
      x: 20,
      y: 20,
      width: 120,
      height: 90,
    });
    API.setElements([embed]);
    API.updateElement(embed, {
      link: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });
    return embed;
  };

  it("embeds: hovering & clicking an embeddable activates it", async () => {
    await render(
      <Excalidraw
        interaction={{ enabled: { embeds: true } }}
        validateEmbeddable={true}
      />,
    );
    await waitFor(() => expect(h.state.width).toBe(200));
    const embed = addEmbeddable();

    expect(h.app.isEmbedsEnabled()).toBe(true);
    expect(h.app.isLinksEnabled()).toBe(false);
    expect(queryContainer(".excalidraw--embeds")).not.toBe(null);

    mouse.reset();
    mouse.moveTo(80, 65);
    expect(h.state.activeEmbeddable).toMatchObject({
      element: expect.objectContaining({ id: embed.id }),
      state: "hover",
    });

    mouse.clickAt(80, 65);
    // activation is deferred (see handleIframeLikeCenterClick)
    await waitFor(() => {
      expect(h.state.activeEmbeddable).toMatchObject({ state: "active" });
    });

    // clicking outside deactivates (clicks inside an active embed are
    // consumed by the embed itself)
    mouse.clickAt(5, 5);
    expect(h.state.activeEmbeddable).toBe(null);
  });

  it("without embeds allowed, embeddables stay inert", async () => {
    await render(<Excalidraw interaction={false} validateEmbeddable={true} />);
    await waitFor(() => expect(h.state.width).toBe(200));
    addEmbeddable();

    expect(h.app.isEmbedsEnabled()).toBe(false);
    expect(queryContainer(".excalidraw--embeds")).toBe(null);

    mouse.reset();
    mouse.moveTo(80, 65);
    mouse.clickAt(80, 65);
    expect(h.state.activeEmbeddable).toBe(null);
  });

  it("interactiveContent enables links & embeds together (additive)", async () => {
    await render(
      <Excalidraw interaction={{ enabled: { interactiveContent: true } }} />,
    );
    await waitFor(() => expect(h.state.width).toBe(200));

    expect(h.app.isLinksEnabled()).toBe(true);
    expect(h.app.isEmbedsEnabled()).toBe(true);
    // still non-interactive overall
    expect(h.state.viewModeEnabled).toBe(true);
    expect(h.app.isInteractionEnabled()).toBe(false);

    // additive: explicit false on individual keys doesn't override the
    // umbrella
    GlobalTestState.renderResult.rerender(
      <Excalidraw
        interaction={{
          enabled: { interactiveContent: true, links: false, embeds: false },
        }}
      />,
    );
    expect(h.app.isLinksEnabled()).toBe(true);
    expect(h.app.isEmbedsEnabled()).toBe(true);
  });
});

describe("interaction={{ enabled: { tools } }}", () => {
  const onPointerDownSpy = vi.fn();
  const onPointerUpSpy = vi.fn();
  const onPointerUpdateSpy = vi.fn();

  const renderWithInteraction = async (
    interaction: ExcalidrawProps["interaction"],
  ) => {
    await render(
      <Excalidraw
        interaction={interaction}
        autoFocus={true}
        handleKeyboardGlobally={true}
        onPointerDown={onPointerDownSpy}
        onPointerUp={onPointerUpSpy}
        onPointerUpdate={onPointerUpdateSpy}
        initialData={{
          elements: [
            API.createElement({
              type: "rectangle",
              x: 10,
              y: 10,
              width: 50,
              height: 50,
            }),
          ],
        }}
      />,
    );
    await waitFor(() => expect(h.state.width).toBe(200));
    Object.assign(document, {
      elementFromPoint: () => GlobalTestState.canvas,
    });
  };

  const rerenderWithInteraction = (
    interaction: ExcalidrawProps["interaction"],
  ) => {
    GlobalTestState.renderResult.rerender(
      <Excalidraw
        interaction={interaction}
        autoFocus={true}
        handleKeyboardGlobally={true}
        onPointerDown={onPointerDownSpy}
        onPointerUp={onPointerUpSpy}
        onPointerUpdate={onPointerUpdateSpy}
      />,
    );
  };

  beforeEach(() => {
    onPointerDownSpy.mockClear();
    onPointerUpSpy.mockClear();
    onPointerUpdateSpy.mockClear();
    mockBoundingClientRect();
  });

  afterEach(() => {
    restoreOriginalGetBoundingClientRect();
  });

  it("laser: pointer strokes draw the laser trail without editing effects", async () => {
    await renderWithInteraction({ enabled: { tools: { laser: true } } });

    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });
    expect(h.app.isToolSupported(h.state.activeTool.type)).toBe(true);
    expect(h.state.viewModeEnabled).toBe(true);
    expect(h.app.isInteractionEnabled()).toBe(false);

    const { scrollX, scrollY } = h.state;

    // stroke starting on top of the rectangle
    mouse.downAt(30, 30);
    expect(h.app.laserTrails.localTrail.hasCurrentTrail).toBe(true);
    expect(onPointerDownSpy).toHaveBeenCalledTimes(1);
    expect(onPointerDownSpy.mock.calls[0][0]).toMatchObject({ type: "laser" });

    mouse.moveTo(80, 80);
    mouse.upAt(80, 80);
    expect(h.app.laserTrails.localTrail.hasCurrentTrail).toBe(false);

    // no selection, no panning, no scene changes
    expect(h.state.selectedElementIds).toEqual({});
    expect([h.state.scrollX, h.state.scrollY]).toEqual([scrollX, scrollY]);
    expect(h.elements.length).toBe(1);
  });

  it("laser: pointer positions broadcast via onPointerUpdate", async () => {
    await renderWithInteraction({ enabled: { tools: { laser: true } } });

    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });

    // between strokes (plain hover)
    mouse.moveTo(50, 50);
    expect(onPointerUpdateSpy).toHaveBeenCalled();
    expect(onPointerUpdateSpy.mock.calls.at(-1)![0].pointer.tool).toBe("laser");

    // during a stroke
    onPointerUpdateSpy.mockClear();
    mouse.downAt(30, 30);
    mouse.moveTo(60, 60);
    mouse.upAt(60, 60);
    expect(
      onPointerUpdateSpy.mock.calls.some(
        ([payload]) => payload.button === "down",
      ),
    ).toBe(true);
    expect(onPointerUpdateSpy.mock.calls.at(-1)![0].button).toBe("up");
  });

  it("custom: onPointerDown/onPointerUp keep dispatching when enabled", async () => {
    await renderWithInteraction({ enabled: { tools: { custom: true } } });

    act(() => {
      h.app.setActiveTool({
        type: "custom",
        customType: "comment",
        locked: true,
      });
    });
    expect(h.app.isToolSupported(h.state.activeTool.type)).toBe(true);

    mouse.downAt(40, 40);
    expect(onPointerDownSpy).toHaveBeenCalledTimes(1);
    expect(onPointerDownSpy.mock.calls[0][0]).toMatchObject({
      type: "custom",
      customType: "comment",
    });

    mouse.upAt(40, 40);
    expect(onPointerUpSpy).toHaveBeenCalledTimes(1);
    expect(onPointerUpSpy.mock.calls[0][0]).toMatchObject({
      type: "custom",
      customType: "comment",
    });

    // tool stays active (activated with `locked: true`), scene untouched
    expect(h.state.activeTool.type).toBe("custom");
    expect(h.state.selectedElementIds).toEqual({});
    expect(h.elements.length).toBe(1);
  });

  it("pointer input stays inert when the active tool is not enabled", async () => {
    await renderWithInteraction({ enabled: { tools: { laser: true } } });

    // default (selection) tool is not in the enabled set
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.isToolSupported(h.state.activeTool.type)).toBe(false);

    mouse.downAt(30, 30);
    mouse.moveTo(80, 80);
    mouse.upAt(80, 80);
    expect(h.state.selectedElementIds).toEqual({});
    expect(onPointerDownSpy).not.toHaveBeenCalled();
    expect(onPointerUpdateSpy).not.toHaveBeenCalled();

    // a custom tool isn't covered by `tools.laser` — the switch itself is
    // refused
    act(() => {
      h.app.setActiveTool({
        type: "custom",
        customType: "comment",
        locked: true,
      });
    });
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.isToolSupported(h.state.activeTool.type)).toBe(false);
    mouse.reset();
    mouse.downAt(40, 40);
    expect(onPointerDownSpy).not.toHaveBeenCalled();
    expect(h.app.laserTrails.localTrail.hasCurrentTrail).toBe(false);
  });

  it("setActiveTool only activates enabled tools while non-interactive", async () => {
    await renderWithInteraction({ enabled: { tools: { laser: true } } });

    // enabled tool activates
    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });
    expect(h.state.activeTool.type).toBe("laser");

    // tools outside the enabled set are refused
    act(() => {
      h.app.setActiveTool({ type: "rectangle" });
    });
    expect(h.state.activeTool.type).toBe("laser");

    act(() => {
      h.app.setActiveTool({ type: "hand" });
    });
    expect(h.state.activeTool.type).toBe("laser");
  });

  it("active tool resets to selection when it loses its interaction exception", async () => {
    await renderWithInteraction({ enabled: { tools: { laser: true } } });

    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });
    expect(h.state.activeTool.type).toBe("laser");

    // exception removed (e.g. presenter → viewer) → neutral default
    rerenderWithInteraction(false);
    expect(h.state.activeTool.type).toBe("selection");
    expect(queryContainer(".excalidraw--tools")).toBe(null);

    // re-enabling the exception doesn't restore the tool — tool selection
    // stays host-driven
    rerenderWithInteraction({ enabled: { tools: { laser: true } } });
    expect(h.state.activeTool.type).toBe("selection");
  });

  it("interaction={false} refuses tool switching and keeps the laser inert", async () => {
    await renderWithInteraction(false);

    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });
    // the switch is refused — no tool is enabled while fully non-interactive
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.isToolSupported(h.state.activeTool.type)).toBe(false);

    mouse.downAt(30, 30);
    mouse.moveTo(80, 80);
    mouse.upAt(80, 80);
    expect(h.app.laserTrails.localTrail.hasCurrentTrail).toBe(false);
    expect(onPointerDownSpy).not.toHaveBeenCalled();
    expect(onPointerUpdateSpy).not.toHaveBeenCalled();
  });

  it("container gets the excalidraw--tools class only while the active tool is enabled", async () => {
    await renderWithInteraction({ enabled: { tools: { laser: true } } });

    // selection active — not in the enabled set
    expect(queryContainer(".excalidraw--tools")).toBe(null);

    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });
    expect(queryContainer(".excalidraw--tools")).not.toBe(null);

    rerenderWithInteraction(false);
    expect(queryContainer(".excalidraw--tools")).toBe(null);
  });

  it("editor is otherwise inert (keyboard, context menu, wheel, eraser button)", async () => {
    await renderWithInteraction({ enabled: { tools: { laser: true } } });

    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });

    // letter shortcuts don't switch tools
    fireEvent.keyDown(document, { key: "r", code: "KeyR" });
    fireEvent.keyDown(document, { key: "v", code: "KeyV" });
    expect(h.state.activeTool.type).toBe("laser");

    // the pen's hardware eraser button doesn't switch tools either
    fireEvent.pointerDown(GlobalTestState.interactiveCanvas, {
      button: POINTER_BUTTON.ERASER,
      clientX: 30,
      clientY: 30,
    });
    expect(h.state.activeTool.type).toBe("laser");
    fireEvent.pointerUp(GlobalTestState.interactiveCanvas, {
      button: POINTER_BUTTON.ERASER,
      clientX: 30,
      clientY: 30,
    });

    rightClickCanvas();
    expect(h.state.contextMenu).toBe(null);

    // wheel stays with the page (no navigation enabled)
    const { scrollX, scrollY } = h.state;
    const zoom = h.state.zoom.value;
    wheelPan();
    wheelZoom();
    expect([h.state.scrollX, h.state.scrollY]).toEqual([scrollX, scrollY]);
    expect(h.state.zoom.value).toBe(zoom);
  });

  it("composes with navigation: drag draws the laser, wheel pans", async () => {
    await renderWithInteraction({
      enabled: { navigation: true, tools: { laser: true } },
    });

    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });

    wheelPan();
    const { scrollX, scrollY } = h.state;
    expect([scrollX, scrollY]).not.toEqual([0, 0]);

    // primary-pointer drag goes to the laser, not panning
    mouse.downAt(30, 30);
    expect(h.app.laserTrails.localTrail.hasCurrentTrail).toBe(true);
    mouse.moveTo(80, 80);
    mouse.upAt(80, 80);
    expect([h.state.scrollX, h.state.scrollY]).toEqual([scrollX, scrollY]);
  });

  it("disabling the tool exception mid-stroke ends the trail", async () => {
    await renderWithInteraction({ enabled: { tools: { laser: true } } });

    act(() => {
      h.app.setActiveTool({ type: "laser" });
    });

    mouse.downAt(30, 30);
    expect(h.app.laserTrails.localTrail.hasCurrentTrail).toBe(true);

    rerenderWithInteraction(false);
    expect(h.app.laserTrails.localTrail.hasCurrentTrail).toBe(false);

    mouse.upAt(30, 30);
    expect(h.app.laserTrails.localTrail.hasCurrentTrail).toBe(false);
  });
});
