/**
 * Visual Teaching DSL Validator — Single Action Validator
 */

import {
  VALID_ACTION_TYPES,
  VALID_COLORS,
  VALID_SIZES,
  VALID_PLACEMENTS,
  VALID_POINTER_PLACEMENTS,
  VALID_FILLS,
  VALID_STROKE_STYLES,
  VALID_ALIGNMENTS,
  VALID_DIRECTIONS,
  MAX_LABEL_LENGTH,
} from "./constants";
import { normalizeVisualAction } from "./action-normalizer";
import { VisualElementRegistry } from "../../visual-elements/element-registry";
import { validateChartData } from "../../visual-primitives/chart-primitive";
import { validateMoleculeStructure } from "../../visual-primitives/science-visualization";
import {
  isGenericPlaceholderText,
  isInternalIdentifierText,
} from "../../visual-reasoning/text-sanitizer";

import type {
  SemanticColor,
  SemanticFill,
  SemanticStrokeStyle,
  SemanticSize,
  LayoutPlacement,
  LayoutAlignment,
  ArrowDirection,
} from "../../visual-dsl";

/**
 * Validates a single VisualAction
 */
export function validateVisualAction(
  action: unknown,
  index: number,
  seenIds: Set<string>,
): string[] {
  const errors: string[] = [];
  const prefix = `visual_actions[${index}]`;

  if (!action || typeof action !== "object" || Array.isArray(action)) {
    return [`${prefix} must be an action object.`];
  }

  const act = normalizeVisualAction(action) as Record<string, unknown>;

  if (typeof act.type !== "string" || !VALID_ACTION_TYPES.has(act.type)) {
    errors.push(
      `${prefix}.type must be one of: ${Array.from(VALID_ACTION_TYPES).join(
        ", ",
      )}. Received: "${act.type}".`,
    );
    return errors;
  }

  // Creation actions must have unique ID
  const isCreation = [
    "create_box",
    "create_text",
    "create_circle",
    "create_arrow",
    "create_array",
    "create_linked_list",
    "create_stack",
    "create_queue",
    "create_tree",
    "create_graph",
    "create_matrix",
    "create_explanation_block",
    "create_divider",
    "annotate_pointer",
  ].includes(act.type);
  if (isCreation) {
    if (typeof act.id !== "string" || act.id.trim().length === 0) {
      errors.push(`${prefix}.id must be a non-empty string.`);
    } else if (seenIds.has(act.id)) {
      errors.push(
        `${prefix}.id '${act.id}' is duplicated. IDs must be unique within a batch.`,
      );
    } else {
      seenIds.add(act.id);
    }
  }

  // Manipulation actions must have target ID
  const isManipulation = ["highlight", "delete", "move", "resize"].includes(
    act.type,
  );
  if (isManipulation) {
    if (typeof act.target !== "string" || act.target.trim().length === 0) {
      errors.push(`${prefix}.target must be a non-empty string.`);
    }
  }

  // Type-specific validation
  switch (act.type) {
    case "create_box": {
      if (act.label !== undefined && typeof act.label !== "string") {
        errors.push(`${prefix}.label must be a string.`);
      } else if (typeof act.label === "string") {
        if (act.label.length > MAX_LABEL_LENGTH) {
          errors.push(
            `${prefix}.label exceeds maximum length of ${MAX_LABEL_LENGTH} characters.`,
          );
        }
        if (isGenericPlaceholderText(act.label) || isInternalIdentifierText(act.label)) {
          errors.push(
            `${prefix}.label '${act.label}' cannot be a generic placeholder or internal identifier.`,
          );
        }
      }
      break;
    }

    case "create_text": {
      if (typeof act.text !== "string") {
        errors.push(`${prefix}.text must be a string.`);
      } else {
        if (act.text.length > MAX_LABEL_LENGTH) {
          errors.push(
            `${prefix}.text exceeds maximum length of ${MAX_LABEL_LENGTH} characters.`,
          );
        }
        if (isGenericPlaceholderText(act.text) || isInternalIdentifierText(act.text)) {
          errors.push(
            `${prefix}.text '${act.text}' cannot be a generic placeholder or internal identifier.`,
          );
        }
      }
      break;
    }

    case "create_circle": {
      if (act.label !== undefined && typeof act.label !== "string") {
        errors.push(`${prefix}.label must be a string.`);
      } else if (typeof act.label === "string") {
        if (act.label.length > MAX_LABEL_LENGTH) {
          errors.push(
            `${prefix}.label exceeds maximum length of ${MAX_LABEL_LENGTH} characters.`,
          );
        }
        if (isGenericPlaceholderText(act.label) || isInternalIdentifierText(act.label)) {
          errors.push(
            `${prefix}.label '${act.label}' cannot be a generic placeholder or internal identifier.`,
          );
        }
      }
      break;
    }

    case "create_arrow": {
      if (typeof act.from !== "string" || act.from.trim().length === 0) {
        errors.push(`${prefix}.from must be a non-empty string.`);
      }
      if (typeof act.to !== "string" || act.to.trim().length === 0) {
        errors.push(`${prefix}.to must be a non-empty string.`);
      }
      if (typeof act.label === "string" && isInternalIdentifierText(act.label)) {
        errors.push(`${prefix}.label '${act.label}' cannot be an internal identifier.`);
      }
      if (
        act.direction !== undefined &&
        !VALID_DIRECTIONS.has(act.direction as ArrowDirection)
      ) {
        errors.push(
          `${prefix}.direction must be one of: ${Array.from(
            VALID_DIRECTIONS,
          ).join(", ")}.`,
        );
      }
      break;
    }

    case "create_array": {
      if (!Array.isArray(act.elements)) {
        errors.push(
          `${prefix}.elements must be an array of { value, highlight? }.`,
        );
      } else {
        act.elements.forEach((el: unknown, elIdx: number) => {
          if (!el || typeof el !== "object") {
            errors.push(`${prefix}.elements[${elIdx}] must be an object.`);
          } else if ((el as any).value === undefined) {
            errors.push(`${prefix}.elements[${elIdx}].value must be defined.`);
          }
        });
      }
      if (act.label !== undefined && typeof act.label !== "string") {
        errors.push(`${prefix}.label must be a string if provided.`);
      }
      break;
    }

    case "create_linked_list": {
      if (!Array.isArray(act.elements)) {
        errors.push(`${prefix}.elements must be an array of items.`);
      } else {
        act.elements.forEach((el: unknown, elIdx: number) => {
          if (!el || typeof el !== "object") {
            errors.push(`${prefix}.elements[${elIdx}] must be an object.`);
          } else if ((el as any).value === undefined) {
            errors.push(`${prefix}.elements[${elIdx}].value must be defined.`);
          }
        });
      }
      break;
    }

    case "create_stack": {
      if (!Array.isArray(act.elements)) {
        errors.push(`${prefix}.elements must be an array of items.`);
      } else {
        act.elements.forEach((el: unknown, elIdx: number) => {
          if (!el || typeof el !== "object") {
            errors.push(`${prefix}.elements[${elIdx}] must be an object.`);
          } else if ((el as any).value === undefined) {
            errors.push(`${prefix}.elements[${elIdx}].value must be defined.`);
          }
        });
      }
      break;
    }

    case "create_queue": {
      if (!Array.isArray(act.elements)) {
        errors.push(`${prefix}.elements must be an array of items.`);
      } else {
        act.elements.forEach((el: unknown, elIdx: number) => {
          if (!el || typeof el !== "object") {
            errors.push(`${prefix}.elements[${elIdx}] must be an object.`);
          } else if ((el as any).value === undefined) {
            errors.push(`${prefix}.elements[${elIdx}].value must be defined.`);
          }
        });
      }
      break;
    }

    case "create_tree": {
      if (!Array.isArray(act.nodes)) {
        errors.push(`${prefix}.nodes must be an array of nodes.`);
      } else if (act.nodes.length === 0) {
        if (act.root !== undefined && typeof act.root !== "string") {
          errors.push(`${prefix}.root, if provided, must be a string.`);
        }
      } else if (typeof act.root !== "string") {
        errors.push(`${prefix}.root must be a string.`);
      } else {
        const nodeIds = new Set(
          (act.nodes as Record<string, unknown>[]).map((n) => n.id),
        );
        if (!nodeIds.has(act.root)) {
          errors.push(`${prefix}.root must exist in nodes.`);
        }
        for (const node of act.nodes as Record<string, unknown>[]) {
          if (node.left && !nodeIds.has(node.left)) {
            errors.push(
              `${prefix} node ${node.id} left reference ${node.left} must exist in nodes.`,
            );
          }
          if (node.right && !nodeIds.has(node.right)) {
            errors.push(
              `${prefix} node ${node.id} right reference ${node.right} must exist in nodes.`,
            );
          }
          if (Array.isArray(node.children)) {
            for (const childId of node.children) {
              if (!nodeIds.has(childId)) {
                errors.push(
                  `${prefix} node ${node.id} child reference ${childId} must exist in nodes.`,
                );
              }
            }
          }
        }
      }
      break;
    }

    case "create_graph": {
      if (!Array.isArray(act.nodes)) {
        errors.push(`${prefix}.nodes must be an array of nodes.`);
      }
      if (!Array.isArray(act.edges)) {
        errors.push(`${prefix}.edges must be an array.`);
      }
      if (Array.isArray(act.nodes) && Array.isArray(act.edges)) {
        const nodeIds = new Set(
          (act.nodes as Record<string, unknown>[]).map((n) => n.id),
        );
        for (const edge of act.edges as Record<string, unknown>[]) {
          if (!nodeIds.has(edge.from)) {
            errors.push(
              `${prefix} edge from reference ${edge.from} must exist in nodes.`,
            );
          }
          if (!nodeIds.has(edge.to)) {
            errors.push(
              `${prefix} edge to reference ${edge.to} must exist in nodes.`,
            );
          }
        }
      }
      break;
    }

    case "create_matrix": {
      if (
        !Array.isArray(act.rows) ||
        act.rows.length === 0 ||
        !Array.isArray(act.rows[0])
      ) {
        errors.push(`${prefix}.rows must be a non-empty 2D array.`);
      }
      break;
    }

    case "create_visual_element": {
      const regDef =
        typeof act.elementType === "string"
          ? VisualElementRegistry.get(act.elementType)
          : undefined;
      if (
        typeof act.elementType !== "string" ||
        !regDef
      ) {
        errors.push(
          `${prefix}.elementType '${String(act.elementType)}' must be a registered visual element type.`,
        );
      } else if (regDef.category === "connectors") {
        errors.push(
          `${prefix}.elementType '${act.elementType}' is a connector and requires valid 'from' and 'to' relationship endpoints.`,
        );
      } else {
        if (
          typeof act.label === "string" &&
          (isGenericPlaceholderText(act.label) || isInternalIdentifierText(act.label))
        ) {
          errors.push(
            `${prefix}.label '${act.label}' cannot be a generic placeholder or internal identifier.`,
          );
        }
        if (
          typeof act.title === "string" &&
          (isGenericPlaceholderText(act.title) || isInternalIdentifierText(act.title))
        ) {
          errors.push(
            `${prefix}.title '${act.title}' cannot be a generic placeholder or internal identifier.`,
          );
        }
        if (act.properties && typeof act.properties === "object") {
          const p = act.properties as Record<string, any>;
          if (Array.isArray(p.nodes)) {
            for (const n of p.nodes) {
              if (n && typeof n.label === "string" && isGenericPlaceholderText(n.label)) {
                errors.push(
                  `${prefix}.properties.nodes contains generic placeholder label '${n.label}'.`,
                );
              }
            }
          }
          if (act.elementType.startsWith("chart_") && p.series) {
            const chartVal = validateChartData({
              id: String(act.id || "chart"),
              x: 0,
              y: 0,
              chartType: act.elementType.replace(/^chart_/, "") as any,
              series: p.series,
              selectedSeriesId: p.selectedSeriesId,
              selectedPoint: p.selectedPoint,
            });
            if (!chartVal.valid) {
              errors.push(...chartVal.errors.map((e) => `${prefix}: ${e}`));
            }
          }
          if (act.elementType === "science_molecule" && (p.atoms || p.bonds)) {
            const molVal = validateMoleculeStructure({
              id: String(act.id || "mol"),
              x: 0,
              y: 0,
              atoms: p.atoms,
              bonds: p.bonds,
            });
            if (!molVal.valid) {
              errors.push(...molVal.errors.map((e) => `${prefix}: ${e}`));
            }
          }
        }
      }
      break;
    }

    case "annotate_pointer": {
      if (typeof act.label !== "string" || act.label.trim().length === 0) {
        errors.push(`${prefix}.label must be a non-empty string.`);
      }
      if (typeof act.target !== "string" || act.target.trim().length === 0) {
        errors.push(`${prefix}.target must be a non-empty string.`);
      }
      if (!VALID_POINTER_PLACEMENTS.has(act.placement as string)) {
        errors.push(
          `${prefix}.placement must be one of: ${Array.from(
            VALID_POINTER_PLACEMENTS,
          ).join(", ")}.`,
        );
      }
      if (
        act.color !== undefined &&
        !VALID_COLORS.has(act.color as SemanticColor)
      ) {
        errors.push(
          `${prefix}.color must be a valid SemanticColor (${Array.from(
            VALID_COLORS,
          ).join(", ")}).`,
        );
      }
      break;
    }

    case "highlight": {
      if (
        act.color !== undefined &&
        !VALID_COLORS.has(act.color as SemanticColor)
      ) {
        errors.push(
          `${prefix}.color must be a valid SemanticColor (${Array.from(
            VALID_COLORS,
          ).join(", ")}).`,
        );
      }
      break;
    }

    case "move": {
      if (!act.destination && !act.to) {
        errors.push(
          `${prefix}: must have a destination or to field specifying placement.`,
        );
      }
      break;
    }

    case "resize": {
      if (
        act.size === undefined &&
        (!act.dimensions || typeof act.dimensions !== "object")
      ) {
        errors.push(
          `${prefix}: must have a 'size' string (sm/md/lg/xl) or 'dimensions' object.`,
        );
      }
      break;
    }

    case "create_explanation_block": {
      if (typeof act.title !== "string" || act.title.trim().length === 0) {
        errors.push(`${prefix}.title must be a non-empty string.`);
      }
      if (
        typeof act.explanation !== "string" ||
        act.explanation.trim().length === 0
      ) {
        errors.push(`${prefix}.explanation must be a non-empty string.`);
      }
      break;
    }
  }

  // Position validation
  if (act.position !== undefined) {
    if (typeof act.position !== "object" || act.position === null) {
      errors.push(`${prefix}.position must be an object.`);
    } else {
      const pos = act.position as Record<string, unknown>;
      if (
        pos.placement !== undefined &&
        !VALID_PLACEMENTS.has(pos.placement as LayoutPlacement)
      ) {
        errors.push(
          `${prefix}.position.placement must be one of: ${Array.from(
            VALID_PLACEMENTS,
          ).join(", ")}.`,
        );
      }
      if (
        pos.align !== undefined &&
        !VALID_ALIGNMENTS.has(pos.align as LayoutAlignment)
      ) {
        errors.push(
          `${prefix}.position.align must be one of: ${Array.from(
            VALID_ALIGNMENTS,
          ).join(", ")}.`,
        );
      }
    }
  }

  // Style validation
  if (act.style !== undefined) {
    if (typeof act.style !== "object" || act.style === null) {
      errors.push(`${prefix}.style must be an object.`);
    } else {
      const st = act.style as Record<string, unknown>;
      if (
        st.color !== undefined &&
        !VALID_COLORS.has(st.color as SemanticColor)
      ) {
        errors.push(
          `${prefix}.style.color must be a valid SemanticColor (${Array.from(
            VALID_COLORS,
          ).join(", ")}).`,
        );
      }
      if (st.size !== undefined && !VALID_SIZES.has(st.size as SemanticSize)) {
        errors.push(
          `${prefix}.style.size must be a valid SemanticSize (${Array.from(
            VALID_SIZES,
          ).join(", ")}).`,
        );
      }
      if (st.fill !== undefined && !VALID_FILLS.has(st.fill as SemanticFill)) {
        errors.push(
          `${prefix}.style.fill must be a valid SemanticFill (${Array.from(
            VALID_FILLS,
          ).join(", ")}).`,
        );
      }
      if (
        st.strokeStyle !== undefined &&
        !VALID_STROKE_STYLES.has(st.strokeStyle as SemanticStrokeStyle)
      ) {
        errors.push(
          `${prefix}.style.strokeStyle must be a valid SemanticStrokeStyle (${Array.from(
            VALID_STROKE_STYLES,
          ).join(", ")}).`,
        );
      }
    }
  }

  return errors;
}
