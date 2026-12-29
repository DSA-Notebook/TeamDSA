import { colorToHex, THEME, applyDarkModeFilter } from "@excalidraw/common";
import type { ExcalidrawTextElement } from "@excalidraw/element/types";
import { Excalidraw } from "../index";
import { API } from "../tests/helpers/api";
import { Keyboard, UI } from "../tests/helpers/ui";
import { getTextEditor, updateTextEditor } from "../tests/queries/dom";
import { act, render, unmountComponent } from "../tests/test-utils";
import {
  mockBoundingClientRect,
  restoreOriginalGetBoundingClientRect,
} from "../tests/test-utils";
import { actionTextAutoResize } from "../actions/actionTextAutoResize";
import { mouse } from "./textWysiwyg.test.helpers";

const { h } = window;

unmountComponent();

describe("textWysiwyg", () => {
  describe("Test text wrapping", () => {
    const { h } = window;
    const dimensions = { height: 400, width: 800 };

    beforeAll(() => {
      mockBoundingClientRect(dimensions);
    });

    beforeEach(async () => {
      await render(<Excalidraw handleKeyboardGlobally={true} />);
      // @ts-ignore
      h.app.refreshEditorInterface();

      API.setElements([]);
    });

    afterAll(() => {
      restoreOriginalGetBoundingClientRect();
    });

    it("should keep width when editing a wrapped text", async () => {
      const text = API.createElement({
        type: "text",
        text: "Excalidraw\nEditor",
      });

      API.setElements([text]);

      const prevWidth = text.width;
      const prevHeight = text.height;
      const prevText = text.text;

      // text is wrapped
      UI.resize(text, "e", [-20, 0]);
      expect(text.width).not.toEqual(prevWidth);
      expect(text.height).not.toEqual(prevHeight);
      expect(text.text).not.toEqual(prevText);
      expect(text.autoResize).toBe(false);

      const wrappedWidth = text.width;
      const wrappedHeight = text.height;
      const wrappedText = text.text;

      // edit text
      UI.clickTool("selection");
      mouse.doubleClickAt(text.x + text.width / 2, text.y + text.height / 2);
      const editor = await getTextEditor();
      expect(editor).not.toBe(null);
      expect(h.state.editingTextElement?.id).toBe(text.id);
      expect(h.elements.length).toBe(1);

      const nextText = `${wrappedText} is great!`;
      updateTextEditor(editor, nextText);
      Keyboard.exitTextEditor(editor);

      expect(h.elements[0].width).toEqual(wrappedWidth);
      expect(h.elements[0].height).toBeGreaterThan(wrappedHeight);

      // remove all texts and then add it back editing
      updateTextEditor(editor, "");
      updateTextEditor(editor, nextText);
      Keyboard.exitTextEditor(editor);

      expect(h.elements[0].width).toEqual(wrappedWidth);
    });

    it("should restore original text after unwrapping a wrapped text", async () => {
      const originalText = "Excalidraw\neditor\nis great!";
      const text = API.createElement({
        type: "text",
        text: originalText,
      });
      API.setElements([text]);

      // wrap
      UI.resize(text, "e", [-40, 0]);
      // enter text editing mode
      UI.clickTool("selection");
      mouse.doubleClickAt(text.x + text.width / 2, text.y + text.height / 2);
      const editor = await getTextEditor();
      Keyboard.exitTextEditor(editor);
      // restore after unwrapping
      UI.resize(text, "e", [40, 0]);
      expect((h.elements[0] as ExcalidrawTextElement).text).toBe(originalText);

      // wrap again and add a new line
      UI.resize(text, "e", [-30, 0]);
      const wrappedText = text.text;
      UI.clickTool("selection");
      mouse.doubleClickAt(text.x + text.width / 2, text.y + text.height / 2);
      updateTextEditor(editor, `${wrappedText}\nA new line!`);
      Keyboard.exitTextEditor(editor);
      // remove the newly added line
      UI.clickTool("selection");
      mouse.doubleClickAt(text.x + text.width / 2, text.y + text.height / 2);
      updateTextEditor(editor, wrappedText);
      Keyboard.exitTextEditor(editor);
      // unwrap
      UI.resize(text, "e", [30, 0]);
      // expect the text to be restored the same
      expect((h.elements[0] as ExcalidrawTextElement).text).toBe(originalText);
    });
  });

  describe("Test theme change", () => {
    const { h } = window;

    // Helper to compare colors (browser may return rgb format)
    const colorsAreEqual = (color1: string, color2: string) => {
      return colorToHex(color1) === colorToHex(color2);
    };

    beforeEach(async () => {
      await render(
        <Excalidraw
          handleKeyboardGlobally={true}
          initialData={{
            appState: {
              theme: THEME.LIGHT,
            },
          }}
        />,
      );
      API.setElements([]);
    });

    it("should update textarea color when theme changes to dark mode and back", async () => {
      const originalColor = "#ff0000";

      const textElement = API.createElement({
        type: "text",
        text: "test",
        strokeColor: originalColor,
      });

      API.setElements([textElement]);

      mouse.doubleClickOn(textElement as ExcalidrawTextElement);

      const editor = await getTextEditor({ waitForEditor: true });

      expect(colorsAreEqual(editor.style.color, originalColor)).toBe(true);

      act(() => {
        h.setState({ theme: THEME.DARK });
        // Trigger element mutation to fire onChange callback
        h.app.scene.mutateElement(textElement, {});
      });
      expect(
        colorsAreEqual(editor.style.color, applyDarkModeFilter(originalColor)),
      ).toBe(true);

      act(() => {
        h.setState({ theme: THEME.LIGHT });
        h.app.scene.mutateElement(textElement, {});
      });
      expect(colorsAreEqual(editor.style.color, originalColor)).toBe(true);
    });
  });

  describe("autoResize handle", () => {
    beforeEach(async () => {
      await render(<Excalidraw handleKeyboardGlobally={true} />);
      API.setElements([]);
    });

    /**
     * a fixed-width text wrapped onto two lines. `originalText`/`autoResize`
     * are set after the fact — `API.createElement` accepts neither, and would
     * otherwise leave an autogrowing element whose `originalText` still holds
     * the line break.
     */
    const wrappedText = (
      overrides: Partial<ExcalidrawTextElement> = {},
    ): ExcalidrawTextElement =>
      ({
        ...API.createElement({
          type: "text",
          id: "text",
          x: 100,
          y: 100,
          width: 300,
          height: 50,
          text: "this is it my friends\nald aksdl askdlasdk",
        }),
        originalText: "this is it my friends ald aksdl askdlasdk",
        autoResize: false,
        ...overrides,
      } as ExcalidrawTextElement);

    // unwrapping resizes the box, so whichever edge the alignment pins has to
    // stay put — otherwise the text slides out from under itself
    it.each([
      { textAlign: "left" as const, edge: (t: ExcalidrawTextElement) => t.x },
      {
        textAlign: "right" as const,
        edge: (t: ExcalidrawTextElement) => t.x + t.width,
      },
      {
        textAlign: "center" as const,
        edge: (t: ExcalidrawTextElement) => t.x + t.width / 2,
      },
    ])("keeps the $textAlign anchor when unwrapping", ({ textAlign, edge }) => {
      API.setElements([wrappedText({ textAlign })]);
      API.setAppState({ selectedElementIds: { text: true } });
      expect((h.elements[0] as ExcalidrawTextElement).autoResize).toBe(false);
      const before = edge(h.elements[0] as ExcalidrawTextElement);

      API.executeAction(actionTextAutoResize);

      const text = h.elements[0] as ExcalidrawTextElement;
      expect(text.autoResize).toBe(true);
      // the box really did change size, so the assertion isn't vacuous
      expect(text.width).not.toBeCloseTo(300, 0);
      expect(edge(text)).toBeCloseTo(before, 4);
    });

    it.each([
      {
        verticalAlign: "top" as const,
        edge: (t: ExcalidrawTextElement) => t.y,
      },
      {
        verticalAlign: "bottom" as const,
        edge: (t: ExcalidrawTextElement) => t.y + t.height,
      },
      {
        verticalAlign: "middle" as const,
        edge: (t: ExcalidrawTextElement) => t.y + t.height / 2,
      },
    ])(
      "keeps the $verticalAlign anchor when unwrapping",
      ({ verticalAlign, edge }) => {
        API.setElements([wrappedText({ verticalAlign })]);
        API.setAppState({ selectedElementIds: { text: true } });
        expect((h.elements[0] as ExcalidrawTextElement).autoResize).toBe(false);
        const before = edge(h.elements[0] as ExcalidrawTextElement);

        API.executeAction(actionTextAutoResize);

        const text = h.elements[0] as ExcalidrawTextElement;
        expect(edge(text)).toBeCloseTo(before, 4);
      },
    );
  });

  describe("history", () => {
    beforeEach(async () => {
      await render(<Excalidraw handleKeyboardGlobally={true} />);
      API.setElements([]);
    });

    // Creating a text used to land in two history entries — the empty element,
    // then its content — so the first undo restored a live, zero-content
    // element. For a text bound to an arrow endpoint that also left the
    // endpoint occupied by something invisible.
    //
    // The invariant behind the single-undo behaviour is that creating the
    // element must not be captured on its own. Pointerup has more than one
    // capture site and they don't all fire in every environment, so assert the
    // stack directly rather than only the observable undo.
    it("does not open a history entry until the text is submitted", async () => {
      const stackSize = () => (h.history as any).undoStack.length;

      UI.clickTool("text");
      const before = stackSize();

      mouse.clickAt(400, 400);
      const editor = await getTextEditor();
      expect(stackSize()).toBe(before);

      updateTextEditor(editor, "plain");
      Keyboard.exitTextEditor(editor);
      expect(stackSize()).toBe(before + 1);
    });

    it("removes a plain text in a single undo", async () => {
      UI.clickTool("text");
      mouse.clickAt(400, 400);
      const editor = await getTextEditor();
      updateTextEditor(editor, "plain");
      Keyboard.exitTextEditor(editor);

      Keyboard.undo();

      expect(h.elements.filter((el) => !el.isDeleted)).toHaveLength(0);
    });
  });
});
