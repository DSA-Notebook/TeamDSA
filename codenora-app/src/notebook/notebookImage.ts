import { FONT_FAMILY, getFontString } from "@excalidraw/common";
import { convertToExcalidrawElements, wrapText } from "@excalidraw/element";

import { studyBlock } from "./notebookTransfer";
import { getEstimatedBlockHeight } from "./notebookUtils";

import type { NotebookBlock } from "./notebookTypes";
import type { NotebookPageRecord } from "../platform/storage/notebookStore";

function blockText(block: NotebookBlock) {
  switch (block.kind) {
    case "heading":
      return block.text;
    case "section":
      return [block.title, block.timeComplexity, block.spaceComplexity]
        .filter(Boolean)
        .join(" · ");
    case "sticky":
      return [block.title || block.category, block.content].join("\n");
    case "code":
      return [block.title || block.language, block.code].join("\n");
    case "divider":
      return block.label || "";
    default:
      return studyBlock(block).replace(/^### /, "");
  }
}

// Build export-only objects in scene coordinates. Screenshots of the viewport
// would lose off-screen cards and bake in selection handles and toolbars.
export function notebookImageLayers(page: NotebookPageRecord, stage: Element) {
  const visible = new Set(
    Array.from(stage.querySelectorAll("[data-notebook-block]"), (node) =>
      node.getAttribute("data-notebook-block"),
    ),
  );
  type Shapes = NonNullable<Parameters<typeof convertToExcalidrawElements>[0]>;
  const background: Shapes = [];
  const foreground: Shapes = [];

  function card(
    x: number,
    y: number,
    width: number,
    height: number,
    content: string,
    kind: NotebookBlock["kind"] | "lesson",
  ) {
    const section = kind === "section";
    const plain = section || kind === "heading" || kind === "divider";
    const fontSize = kind === "heading" ? 22 : kind === "code" ? 14 : 16;
    const fontFamily =
      kind === "code" ? FONT_FAMILY.Cascadia : FONT_FAMILY.Helvetica;
    const text = wrapText(
      content,
      getFontString({ fontSize, fontFamily }),
      Math.max(1, width - 20),
    );
    const boxHeight = plain
      ? height
      : Math.max(height, text.split("\n").length * fontSize * 1.3 + 20);
    if (kind !== "heading") {
      (section ? background : foreground).push({
        type: "rectangle",
        x,
        y,
        width,
        height: kind === "divider" ? 1 : boxHeight,
        roughness: 0,
        strokeWidth: 1,
        strokeColor: "#94a3b8",
        fillStyle: "solid",
        backgroundColor: plain
          ? "transparent"
          : kind === "sticky"
          ? "#fef3c7"
          : "#f8fafc",
      });
    }
    if (text) {
      foreground.push({
        type: "text",
        text,
        x: x + 10,
        y: y + (plain ? 3 : 10),
        fontFamily,
        fontSize,
        strokeColor: "#1e293b",
      });
    }
  }

  for (const block of page.notebookBlocks ?? []) {
    if (!visible.has(block.id)) {
      continue;
    }
    const text = blockText(block);
    card(
      block.x,
      block.y,
      block.width,
      getEstimatedBlockHeight(block),
      block.collapsed ? text.split("\n")[0] : text,
      block.kind,
    );
  }

  const session = page.learningSession;
  const step = session?.steps[session.currentStepIndex];
  const layout = page.lessonLayout;
  if (
    step &&
    layout &&
    stage.querySelector('[data-testid="learning-session-card"]')
  ) {
    card(
      layout.x,
      layout.y,
      layout.width,
      layout.height,
      [step.title, step.explanation, step.code].filter(Boolean).join("\n"),
      "lesson",
    );
  }
  return {
    behind: convertToExcalidrawElements(background),
    above: convertToExcalidrawElements(foreground),
  };
}
