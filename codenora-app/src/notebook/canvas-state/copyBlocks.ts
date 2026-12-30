import { generateNotebookBlockId } from "../notebookUtils";

import type { NotebookBlock } from "../notebookTypes";

export function copyBlocks(
  originals: readonly NotebookBlock[],
  current: readonly NotebookBlock[],
  dx: number,
  dy: number,
) {
  const now = Date.now();
  const ids = new Map(
    originals.map((b) => [b.id, generateNotebookBlockId(b.kind.slice(0, 3))]),
  );
  return originals.map((source): NotebookBlock => {
    const copy: NotebookBlock = {
      ...source,
      id: ids.get(source.id)!,
      x: source.x + dx,
      y: source.y + dy,
      author: "user",
      createdAt: now,
      updatedAt: now,
    };
    if (copy.kind === "section") {
      copy.title += " (Copy)";
      copy.orderIndex = current.filter((b) => b.kind === "section").length;
    } else if (copy.kind === "checklist") {
      copy.items = copy.items.map((item) => ({
        ...item,
        id: generateNotebookBlockId("ci"),
      }));
    } else if (copy.kind === "problem") {
      copy.examples = copy.examples.map((ex) => ({
        ...ex,
        id: generateNotebookBlockId("ex"),
      }));
    } else if (
      (copy.kind === "sticky" || copy.kind === "richtext") &&
      copy.attachment?.kind === "code_line"
    ) {
      const line = copy.attachment;
      copy.attachment = {
        ...line,
        codeBlockId: ids.get(line.codeBlockId) ?? line.codeBlockId,
      };
    }
    return copy;
  });
}
