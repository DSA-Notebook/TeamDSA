import { API } from "../tests/helpers/api";
import { Keyboard, Pointer } from "../tests/helpers/ui";
import { getTextEditor, updateTextEditor } from "../tests/queries/dom";

export const tab = "    ";
export const mouse = new Pointer("mouse");

export const exitTextEditorAndAssertSelection = async ({
  editor,
  selectedIds,
  nextText,
}: {
  editor: HTMLTextAreaElement;
  selectedIds: string[];
  nextText?: string;
}) => {
  if (nextText !== undefined) {
    updateTextEditor(editor, nextText);
  }

  Keyboard.exitTextEditor(editor);

  expect(await getTextEditor({ waitForEditor: false })).toBe(null);
  expect(window.h.state.editingTextElement).toBeNull();
  expect(API.getSelectedElements().map((element) => element.id)).toEqual(
    selectedIds,
  );
};
