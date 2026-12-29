import React from "react";
import { CODES } from "@excalidraw/common";
import {
  DefaultSidebar,
  Excalidraw,
  Footer,
  MainMenu,
} from "../index";
import { API } from "./helpers/api";
import { UI } from "./helpers/ui";
import {
  act,
  fireEvent,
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

registerInteractivityBeforeEach();

describe("ui={false}", () => {
  beforeEach(async () => {
    await render(
      <Excalidraw
        ui={false}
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
      >
        {/* children may be functional (e.g. excalidraw.com's <Collab/>),
            so they must mount even with the default UI disabled */}
        <div data-testid="host-child" />
      </Excalidraw>,
    );
  });

  it("renders canvases but no default UI chrome", () => {
    // canvas layers keep rendering
    expect(queryContainer("canvas.static")).not.toBe(null);
    expect(queryContainer("canvas.interactive")).not.toBe(null);
    expect(queryContainer(".SVGLayer")).not.toBe(null);
    expect(queryContainer(".excalidraw-textEditorContainer")).not.toBe(null);

    // The placement scaffold remains for host UI, but default controls don't.
    expect(queryContainer(".App-toolbar")).toBe(null);
    expect(queryContainer(".dropdown-menu-button")).toBe(null);
    expect(queryContainer(".default-sidebar-trigger")).toBe(null);
    expect(queryContainer(".layer-ui__wrapper__footer-left")).toBe(null);
    expect(queryContainer(".help-icon")).toBe(null);
  });

  it("host children still mount", () => {
    // functional children (e.g. collab) keep working
    expect(queryContainer("[data-testid='host-child']")).not.toBe(null);
  });

  it("container gets the excalidraw--ui-hidden class", () => {
    const container = queryContainer(".excalidraw-container")!;
    expect(container).not.toBe(null);
    expect(container.classList.contains("excalidraw--ui-hidden")).toBe(true);
    // ui-only mode must not force view mode / non-interactivity
    expect(container.classList.contains("excalidraw--non-interactive")).toBe(
      false,
    );
    expect(h.state.viewModeEnabled).toBe(false);
  });

  it("interaction still works (drawing via pointer)", () => {
    expect(h.elements.length).toBe(1);

    act(() => {
      h.app.setActiveTool({ type: "rectangle" });
    });
    mouse.downAt(100, 10);
    mouse.moveTo(150, 60);
    mouse.upAt(150, 60);

    expect(h.elements.length).toBe(2);
    expect(h.elements[1].type).toBe("rectangle");
  });

  it("right-click sets contextMenu state but renders no menu", () => {
    rightClickCanvas();
    expect(h.state.contextMenu).not.toBe(null);
    expect(UI.queryContextMenu()).toBe(null);
  });
});

describe("ui={{ enabled: ... }}", () => {
  beforeEach(() => {
    mockBoundingClientRect();
  });

  afterEach(() => {
    restoreOriginalGetBoundingClientRect();
  });

  const rectangle = () =>
    API.createElement({
      type: "rectangle",
      x: 10,
      y: 10,
      width: 50,
      height: 50,
    });

  const scrollAwayFromContent = async () => {
    act(() => {
      h.app.setState({ scrollX: -10_000, scrollY: -10_000 });
    });
    await waitFor(() => expect(h.state.scrolledOutside).toBe(true));
  };

  it("renders opted-in zoom controls while the rest of the default UI stays hidden", async () => {
    await render(<Excalidraw ui={{ enabled: { zoom: true } }} />);

    expect(queryContainer(".zoom-actions")).not.toBe(null);
    expect(queryContainer(".undo-redo-buttons")).toBe(null);
    expect(queryContainer(".App-toolbar")).toBe(null);
    expect(queryContainer(".dropdown-menu-button")).toBe(null);
    expect(queryContainer(".default-sidebar-trigger")).toBe(null);
    expect(queryContainer(".help-icon")).toBe(null);
    expect(
      queryContainer(".excalidraw-container")!.classList.contains(
        "excalidraw--ui-hidden",
      ),
    ).toBe(true);
  });

  it("renders an opted-in scroll-back-to-content control", async () => {
    await render(
      <Excalidraw
        ui={{ enabled: { scrollBackToContent: true } }}
        initialData={{ elements: [rectangle()] }}
      />,
    );

    expect(queryContainer(".zoom-actions")).toBe(null);
    expect(queryContainer(".scroll-back-to-content")).toBe(null);

    await scrollAwayFromContent();

    const scrollBackButton = queryContainer(".scroll-back-to-content");
    expect(scrollBackButton).not.toBe(null);
    fireEvent.click(scrollBackButton!);
    await waitFor(() => expect(h.state.scrolledOutside).toBe(false));
  });

  it("keeps omitted or false controls hidden", async () => {
    await render(
      <Excalidraw
        ui={{
          enabled: { zoom: false, scrollBackToContent: false },
        }}
        initialData={{ elements: [rectangle()] }}
      />,
    );

    await scrollAwayFromContent();

    expect(queryContainer(".zoom-actions")).toBe(null);
    expect(queryContainer(".scroll-back-to-content")).toBe(null);
  });

  it("supports the scroll-back-to-content control on mobile", async () => {
    await render(
      <Excalidraw
        ui={{ enabled: { scrollBackToContent: true } }}
        UIOptions={{ getFormFactor: () => "phone" }}
        initialData={{ elements: [rectangle()] }}
      />,
    );
    fireEvent.resize(window);
    await waitFor(() => expect(h.app.editorInterface.formFactor).toBe("phone"));

    await scrollAwayFromContent();

    expect(queryContainer(".scroll-back-to-content")).not.toBe(null);
    expect(queryContainer(".mobile-toolbar")).toBe(null);
  });
});

describe("ui={false} with host UI", () => {
  it("renders host outlets and dialogs invoked by host UI", async () => {
    const { container } = await render(
      <Excalidraw
        ui={false}
        renderTopLeftUI={() => <div data-testid="host-top-left" />}
        renderTopRightUI={() => <div data-testid="host-top-right" />}
      >
        <MainMenu>
          <MainMenu.Item onSelect={() => {}}>host menu item</MainMenu.Item>
          <MainMenu.DefaultItems.SaveAsImage />
        </MainMenu>
        <Footer>
          <div data-testid="host-footer" />
        </Footer>
        <DefaultSidebar.Trigger title="host sidebar" />
      </Excalidraw>,
    );

    expect(queryContainer("[data-testid='host-top-left']")).not.toBe(null);
    expect(queryContainer("[data-testid='host-top-right']")).not.toBe(null);
    expect(queryContainer("[data-testid='host-footer']")).not.toBe(null);
    expect(queryContainer("[aria-label='host sidebar']")).not.toBe(null);

    fireEvent.click(container.querySelector(".dropdown-menu-button")!);
    expect(container.textContent).toContain("host menu item");
    // The internal fallback menu must not be composed.
    expect(queryContainer("[data-testid='load-button']")).toBe(null);

    fireEvent.click(queryContainer("[data-testid='image-export-button']")!);
    await waitFor(() => {
      expect(document.querySelector(".ImageExportModal")).not.toBe(null);
    });
  });
});

describe("interaction={false} ui={false}", () => {
  beforeEach(async () => {
    mockBoundingClientRect();
    await render(
      <Excalidraw
        interaction={false}
        ui={false}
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

  it("renders canvases without chrome and stays fully inert", () => {
    expect(h.state.viewModeEnabled).toBe(true);

    // canvases and host-placement infrastructure render, default chrome does
    // not
    expect(queryContainer("canvas.static")).not.toBe(null);
    expect(queryContainer("canvas.interactive")).not.toBe(null);
    expect(queryContainer(".App-toolbar")).toBe(null);
    expect(queryContainer(".dropdown-menu-button")).toBe(null);

    const container = queryContainer(".excalidraw-container")!;
    expect(container.classList.contains("excalidraw--non-interactive")).toBe(
      true,
    );
    expect(container.classList.contains("excalidraw--ui-hidden")).toBe(true);

    // wheel / keyboard / pointer / contextmenu are all no-ops
    const { scrollX, scrollY } = h.state;
    const zoom = h.state.zoom.value;

    wheelZoom();
    wheelPan();
    pressZoomShortcut(CODES.EQUAL);
    expect(h.state.zoom.value).toBe(zoom);
    expect(h.state.scrollX).toBe(scrollX);
    expect(h.state.scrollY).toBe(scrollY);

    mouse.downAt(30, 30);
    mouse.moveTo(80, 80);
    mouse.upAt(80, 80);
    expect(h.state.selectedElementIds).toEqual({});
    expect(h.state.scrollX).toBe(scrollX);
    expect(h.state.scrollY).toBe(scrollY);

    rightClickCanvas();
    expect(h.state.contextMenu).toBe(null);
  });
});
