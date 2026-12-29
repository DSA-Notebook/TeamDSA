/**
 * Deterministic Visual Renderer
 *
 * Translates semantic Visual Teaching DSL actions into native Excalidraw elements.
 *
 * Architecture:
 *   AI (Featherless) -> Visual DSL -> THIS RENDERER -> Excalidraw Elements
 *
 * Key Design Principles:
 * 1. Pure & Deterministic: Same DSL input always yields the exact same Excalidraw elements.
 * 2. Decoupled from React & DOM: No hooks, no window/document references, runs anywhere.
 * 3. Native Constructors: Uses authentic `newElement`, `newTextElement`, `newArrowElement`
 *    from `@excalidraw/element`.
 * 4. Separate Semantic & Internal IDs: Excalidraw generates internal IDs; the renderer
 *    tracks semantic DSL IDs in a registry for relationship resolution (arrows, highlights).
 * 5. Robust Error Handling: Missing references (e.g. invalid arrow endpoints) log errors
 *    gracefully without crashing.
 */

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createVisualElementByType } from "./visual-elements/canvas-element-inserter";
import { renderArrayGrammar } from "./visual-grammar/array";
import { renderLinkedListGrammar } from "./visual-grammar/linked-list";
import { renderStackGrammar } from "./visual-grammar/stack";
import { renderQueueGrammar } from "./visual-grammar/queue";
import { renderTreeGrammar } from "./visual-grammar/tree";
import { renderGraphGrammar } from "./visual-grammar/graph";
import { renderMatrixGrammar } from "./visual-grammar/matrix";
import type { VisualAction } from "./visual-dsl";
import { RenderContext } from "./visual-renderer/render-context";
import type { RenderedRecord } from "./visual-renderer/styles-and-geometry";
import {
  renderCreateArrow,
  renderCreateBox,
  renderCreateCircle,
  renderCreateText,
  renderDelete,
  renderHighlight,
  renderMove,
  renderResize,
} from "./visual-renderer/primitive-actions";
import {
  renderAnnotatePointer,
  renderCreateDivider,
  renderCreateExplanationBlock,
} from "./visual-renderer/annotations";

export {
  SEMANTIC_STROKE_COLORS,
  SEMANTIC_BG_COLORS,
  BOX_SIZES,
  CIRCLE_SIZES,
  TEXT_FONT_SIZES,
  mapStrokeColor,
  mapBackgroundColor,
  mapFillStyle,
  mapStrokeStyle,
  LAYOUT,
  getElementBounds,
  getCenter,
  getTop,
  getBottom,
  DEFAULT_RENDER_OPTIONS,
  computeConnectionPoints,
  resolveArrowheads,
} from "./visual-renderer/styles-and-geometry";
export type {
  SizeDimensions,
  BoundingBox,
  RenderedRecord,
  RenderOptions,
  ConnectionPoints,
} from "./visual-renderer/styles-and-geometry";
export { RenderContext, computePosition } from "./visual-renderer/render-context";
export { commitSemanticConnector } from "./visual-renderer/primitive-actions";
export {
  renderAnnotatePointer,
  renderCreateExplanationBlock,
  renderCreateDivider,
} from "./visual-renderer/annotations";

// ============================================================================
// Public Dispatcher API
// ============================================================================

export interface RenderResult {
  elements: ExcalidrawElement[];
  registry: ReadonlyMap<string, RenderedRecord>;
  errors: readonly string[];
}

/**
 * Renders a single VisualAction into native Excalidraw elements.
 */
export function renderAction(
  action: VisualAction,
  context: RenderContext,
): ExcalidrawElement[] {
  switch (action.type) {
    case "create_box":
      return renderCreateBox(action, context);
    case "create_circle":
      return renderCreateCircle(action, context);
    case "create_text":
      return renderCreateText(action, context);
    case "create_arrow":
      return renderCreateArrow(action, context);
    case "highlight":
      return renderHighlight(action, context);
    case "delete":
      return renderDelete(action, context);
    case "move":
      return renderMove(action, context);
    case "resize":
      return renderResize(action, context);
    case "create_array":
      return renderArrayGrammar(action, context);
    case "create_linked_list":
      return renderLinkedListGrammar(action, context);
    case "create_stack":
      return renderStackGrammar(action, context);
    case "create_queue":
      return renderQueueGrammar(action, context);
    case "create_tree":
      return renderTreeGrammar(action, context);
    case "create_graph":
      return renderGraphGrammar(action, context);
    case "create_matrix":
      return renderMatrixGrammar(action, context);
    case "create_explanation_block":
      return renderCreateExplanationBlock(action, context);
    case "create_divider":
      return renderCreateDivider(action, context);
    case "annotate_pointer":
      return renderAnnotatePointer(action, context);
    case "create_visual_element": {
      const created = createVisualElementByType(action.elementType, {
        ...(action.properties || {}),
        id: action.id,
        label: action.label,
        title: action.title,
      });
      if (!created) {
        context.addError(
          `Unknown visual elementType '${action.elementType}' for '${action.id}'.`,
        );
        return [];
      }
      context.register(
        action.id,
        created.primaryElement,
        undefined,
        created.allElements,
      );
      return created.allElements;
    }
    default: {
      const exhaustiveCheck: never = action;
      context.addError(
        `Unsupported action type: ${(exhaustiveCheck as any)?.type}`,
      );
      return [];
    }
  }
}

/**
 * Topologically sorts VisualActions into a valid dependency execution order:
 * 1. Independent creation actions (boxes, circles, text)
 * 2. Relative creation actions (anchors resolved before dependents)
 * 3. Arrows (connecting created nodes)
 * 4. Highlights, moves, resizes (targeting created nodes)
 * 5. Deletions
 */
export function sortActionsByDependency(
  actions: VisualAction[],
): VisualAction[] {
  const creations: VisualAction[] = [];
  const arrows: VisualAction[] = [];
  const overlays: VisualAction[] = [];
  const deletions: VisualAction[] = [];

  for (const act of actions) {
    if (act.type === "create_arrow" || act.type === "annotate_pointer") {
      arrows.push(act);
    } else if (act.type === "delete") {
      deletions.push(act);
    } else if (
      act.type === "highlight" ||
      act.type === "move" ||
      act.type === "resize"
    ) {
      overlays.push(act);
    } else {
      creations.push(act);
    }
  }

  // Topologically sort creation actions based on position.relativeTo
  const sortedCreations: VisualAction[] = [];
  const createdIds = new Set<string>();

  // Pass 1: Creations with no relativeTo anchor come first
  const pendingRelative: VisualAction[] = [];
  for (const act of creations) {
    const id = "id" in act ? (act as { id?: string }).id : undefined;
    const rel =
      "position" in act && act.position ? act.position.relativeTo : undefined;

    if (!rel) {
      sortedCreations.push(act);
      if (id) {
        createdIds.add(id);
      }
    } else {
      pendingRelative.push(act);
    }
  }

  // Pass 2: Iteratively resolve relative creations as their anchors become available
  let maxPasses = pendingRelative.length + 2;
  while (pendingRelative.length > 0 && maxPasses-- > 0) {
    let progressed = false;
    for (let i = pendingRelative.length - 1; i >= 0; i--) {
      const act = pendingRelative[i];
      const id = "id" in act ? (act as { id?: string }).id : undefined;
      const rel =
        "position" in act && act.position ? act.position.relativeTo : undefined;

      if (rel && createdIds.has(rel)) {
        sortedCreations.push(act);
        if (id) {
          createdIds.add(id);
        }
        pendingRelative.splice(i, 1);
        progressed = true;
      }
    }
    if (!progressed) {
      // Break cycle or unresolved anchor by appending remaining items
      sortedCreations.push(...pendingRelative);
      break;
    }
  }

  return [...sortedCreations, ...arrows, ...overlays, ...deletions];
}

/**
 * Deterministically renders a batch of VisualAction commands into Excalidraw elements.
 */
export function renderActions(
  actions: VisualAction[],
  context?: RenderContext,
): RenderResult {
  const ctx = context ?? new RenderContext();
  const sorted = sortActionsByDependency(actions);

  for (const action of sorted) {
    renderAction(action, ctx);
  }

  return {
    elements: [...ctx.getAllElements()],
    registry: ctx.getRegistry(),
    errors: ctx.getErrors(),
  };
}

// ============================================================================
// Hardcoded Example Test Helper
// ============================================================================

export const EXAMPLE_BINARY_SEARCH_ACTIONS: VisualAction[] = [
  {
    type: "create_box",
    id: "node-1",
    label: "Binary Search",
    role: "generic",
  },
  {
    type: "create_box",
    id: "node-2",
    label: "Sorted Array",
    role: "array-element",
    position: {
      relativeTo: "node-1",
      placement: "below",
    },
  },
  {
    type: "create_arrow",
    id: "arrow-1",
    from: "node-1",
    to: "node-2",
    direction: "forward",
  },
];

/**
 * Executes the standard hardcoded example to verify the renderer pipeline.
 */
export function runExampleBinarySearchTest(): RenderResult {
  return renderActions(EXAMPLE_BINARY_SEARCH_ACTIONS);
}
