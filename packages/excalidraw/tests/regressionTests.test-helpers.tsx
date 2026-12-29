import React from "react";
import { vi } from "vitest";
import { reseed, MQ_MIN_WIDTH_DESKTOP } from "@excalidraw/common";
import { setDateTimeForTests } from "@excalidraw/common";
import { Excalidraw } from "../index";
import * as StaticScene from "../renderer/staticScene";
import { API } from "./helpers/api";
import { Pointer } from "./helpers/ui";
import { checkpointHistory, render, unmountComponent } from "./test-utils";

const { h } = window;

export const renderStaticScene = vi.spyOn(StaticScene, "renderStaticScene");

export const mouse = new Pointer("mouse");
export const finger1 = new Pointer("touch", 1);
export const finger2 = new Pointer("touch", 2);

/**
 * This is always called at the end of your test, so usually you don't need to call it.
 * However, if you have a long test, you might want to call it during the test so it's easier
 * to debug where a test failure came from.
 */
export const checkpoint = (name: string) => {
  expect(renderStaticScene.mock.calls.length).toMatchSnapshot(
    `[${name}] number of renders`,
  );
  expect(h.state).toMatchSnapshot(`[${name}] appState`);
  expect(h.elements.length).toMatchSnapshot(`[${name}] number of elements`);
  h.elements.forEach((element, i) =>
    expect(element).toMatchSnapshot(`[${name}] element ${i}`),
  );

  checkpointHistory(h.history, name);
};

export const registerRegressionHooks = () => {
  beforeEach(async () => {
    unmountComponent();

    localStorage.clear();
    renderStaticScene.mockClear();
    reseed(7);
    setDateTimeForTests("201933152653");

    mouse.reset();
    finger1.reset();
    finger2.reset();

    await render(<Excalidraw handleKeyboardGlobally={true} />);
    API.setAppState({ height: 768, width: MQ_MIN_WIDTH_DESKTOP });
  });

  afterEach(() => {
    checkpoint("end of test");
  });
};
