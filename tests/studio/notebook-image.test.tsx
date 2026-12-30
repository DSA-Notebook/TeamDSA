import React from "react";
import { render } from "@testing-library/react";
import { expect, it } from "vitest";

import { notebookImageLayers } from "../../codenora-app/src/notebook/notebookImage";
import { createNotebookBlock } from "../../codenora-app/src/notebook/notebookUtils";
import { createDefaultPage } from "../../codenora-app/src/platform/storage/notebookStore";

it("includes visible notebook content in exports without disclosing hidden solutions", () => {
  const page = createDefaultPage("book", "Page", 0);
  const note = {
    ...createNotebookBlock("richtext"),
    content: "Loop invariant",
  };
  const code = { ...createNotebookBlock("code"), code: "return left" };
  const hidden = { ...createNotebookBlock("code"), code: "hidden answer" };
  page.notebookBlocks = [note, code, hidden];
  const { container } = render(
    <>
      <div data-notebook-block={note.id} />
      <div data-notebook-block={code.id} />
    </>,
  );
  const { above } = notebookImageLayers(page, container);
  const text = above
    .flatMap((el) => (el.type === "text" ? [el.text] : []))
    .join("\n");
  expect(text).toContain("Loop invariant");
  expect(text).toContain("return left");
  expect(text).not.toContain("hidden answer");
  expect(page.elements).toHaveLength(0);
});
