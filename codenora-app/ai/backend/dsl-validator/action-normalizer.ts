/**
 * Visual Teaching DSL Validator — Action Normalizer
 */

import { VALID_ACTION_TYPES } from "./constants";
import {
  normalizeSemanticColor,
  normalizePlacement,
  normalizePointerPlacement,
  normalizeArrowDirection,
  normalizeSemanticSize,
  normalizeSemanticFill,
  normalizeSemanticStrokeStyle,
  normalizeArrayElementHighlight,
} from "./token-normalizers";
import { isInternalIdentifierText } from "../../visual-reasoning/text-sanitizer";

/**
 * Normalizes a single VisualAction, mapping raw color names and positions
 * to canonical Visual DSL tokens.
 */
export function normalizeVisualAction(action: unknown): unknown {
  if (!action || typeof action !== "object" || Array.isArray(action)) {
    return action;
  }
  const act = { ...(action as Record<string, unknown>) };

  // Convert connector shorthand or connector-category create_visual_element -> create_arrow
  const CONNECTOR_VARIANT_RE =
    /^(?:co[nm]n?|connector)[-_](straight|elbow|orthogonal|curved|bezier|arc|bidirectional|dashed|dotted|branching)$/i;
  const rawActionConnMatch =
    typeof act.type === "string" ? act.type.match(CONNECTOR_VARIANT_RE) : null;
  if (rawActionConnMatch) {
    const variant = rawActionConnMatch[1].toLowerCase();
    act.type = "create_arrow";
    act.from = act.from || act.source || "";
    act.to = act.to || act.target || "";
    act.id =
      act.id || `arrow-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (variant === "bidirectional") {
      act.direction = act.direction || "bidirectional";
    }
    if (variant === "dashed" || variant === "dotted") {
      act.style = { ...((act.style as object) || {}), strokeStyle: variant };
    }
    if (variant === "elbow" || variant === "orthogonal") {
      act.style = { ...((act.style as object) || {}), elbowed: true };
    }
    if (typeof act.label === "string" && isInternalIdentifierText(act.label)) {
      delete act.label;
    }
  }

  if (act.type === "create_visual_element" && typeof act.elementType === "string") {
    // Repair common connector prefix typos (e.g. com_straight -> conn_straight)
    const connTypos = act.elementType.match(CONNECTOR_VARIANT_RE);
    if (connTypos) {
      const variant = connTypos[1].toLowerCase();
      act.elementType = `conn_${variant}`;
      const fromRef = act.from || act.source || (act.properties as any)?.from || (act.properties as any)?.source;
      const toRef = act.to || act.target || (act.properties as any)?.to || (act.properties as any)?.target;
      if (typeof fromRef === "string" && typeof toRef === "string" && fromRef && toRef) {
        act.type = "create_arrow";
        act.from = fromRef;
        act.to = toRef;
        if (variant === "bidirectional") {
          act.direction = act.direction || "bidirectional";
        }
        if (variant === "dashed" || variant === "dotted") {
          act.style = { ...((act.style as object) || {}), strokeStyle: variant };
        }
        if (variant === "elbow" || variant === "orthogonal") {
          act.style = { ...((act.style as object) || {}), elbowed: true };
        }
      }
    }
    if (typeof act.label === "string" && isInternalIdentifierText(act.label)) {
      delete act.label;
    }
    if (typeof act.title === "string" && isInternalIdentifierText(act.title)) {
      delete act.title;
    }
  }

  // Convert connect -> create_arrow
  if (act.type === "connect") {
    act.type = "create_arrow";
    act.from = act.from || act.source || "";
    act.to = act.to || act.target || "";
    act.id =
      act.id || `arrow-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  }

  // Convert disconnect -> delete
  if (act.type === "disconnect") {
    act.type = "delete";
    act.target = act.target || act.id || "";
  }

  // Preserve genuine label/value/properties updates; only convert state-only updates to highlight
  if (act.type === "update") {
    act.target = act.target || act.id || "";
    if (act.label === undefined && act.value === undefined && act.properties === undefined) {
      act.type = "highlight";
      act.color = act.color || "primary";
      act.message = act.state || "";
    }
  }

  // Convert shorthand model primitive creation types
  if (act.type === "box") {
    act.type = "create_box";
  }
  if (act.type === "circle") {
    act.type = "create_circle";
  }
  if (act.type === "arrow") {
    act.type = "create_arrow";
  }
  if (act.type === "text") {
    act.type = "create_text";
    act.text = act.text || act.content || "";
    act.id = act.id || act.target;
  }
  if (act.type === "array") {
    act.type = "create_array";
    if (Array.isArray(act.values) && !act.elements) {
      act.elements =
        act.values.length > 0
          ? act.values.map((v) =>
              typeof v === "object" && v !== null ? v : { value: String(v) },
            )
          : [{ value: "" }];
    }
    if (
      !act.elements ||
      !Array.isArray(act.elements) ||
      act.elements.length === 0
    ) {
      act.elements = [{ value: "" }];
    }
    act.id = act.id || act.target;
  }
  if (act.type === "tree") {
    act.type = "create_tree";
    if (!Array.isArray(act.nodes) || act.nodes.length === 0) {
      act.nodes = [{ id: "root", value: "" }];
      act.root = "root";
    }
    const nodesArr = act.nodes as Array<Record<string, unknown>>;
    if (!act.root && Array.isArray(nodesArr) && nodesArr.length > 0) {
      const firstNode = nodesArr[0];
      act.root = (firstNode?.id as string) || "root";
    }
    act.id = act.id || act.target;
  }
  if (act.type === "linked_list") {
    act.type = "create_linked_list";
    if (Array.isArray(act.values) && !act.elements) {
      act.elements =
        act.values.length > 0
          ? act.values.map((v) => ({ value: String(v) }))
          : [{ value: "" }];
    }
    if (
      !act.elements ||
      !Array.isArray(act.elements) ||
      act.elements.length === 0
    ) {
      act.elements = [{ value: "" }];
    }
    act.id = act.id || act.target;
  }
  if (act.type === "stack") {
    act.type = "create_stack";
    if (Array.isArray(act.values) && !act.elements) {
      act.elements =
        act.values.length > 0
          ? act.values.map((v) => ({ value: String(v) }))
          : [{ value: "" }];
    }
    if (
      !act.elements ||
      !Array.isArray(act.elements) ||
      act.elements.length === 0
    ) {
      act.elements = [{ value: "" }];
    }
    act.id = act.id || act.target;
  }
  if (act.type === "queue") {
    act.type = "create_queue";
    if (Array.isArray(act.values) && !act.elements) {
      act.elements =
        act.values.length > 0
          ? act.values.map((v) => ({ value: String(v) }))
          : [{ value: "" }];
    }
    if (
      !act.elements ||
      !Array.isArray(act.elements) ||
      act.elements.length === 0
    ) {
      act.elements = [{ value: "" }];
    }
    act.id = act.id || act.target;
  }
  if (act.type === "graph") {
    act.type = "create_graph";
    if (!Array.isArray(act.nodes) || act.nodes.length === 0) {
      act.nodes = [{ id: "n0", value: "" }];
    }
    if (!Array.isArray(act.edges)) {
      act.edges = [];
    }
    act.id = act.id || act.target;
  }
  if (act.type === "matrix") {
    act.type = "create_matrix";
  }
  if (act.type === "node") {
    act.type = "create_circle";
    act.id =
      act.id || act.target || `node-${Math.random().toString(36).slice(2, 6)}`;
    act.label = String(act.value ?? act.label ?? "");
  }
  if (act.type === "edge") {
    act.type = "create_arrow";
    act.from = String(act.from || act.source || "");
    act.to = String(act.to || act.target || "");
    act.id = act.id || `edge-${act.from}-${act.to}`;
  }
  if (act.type === "table" || act.type === "grid") {
    act.type = "create_matrix";
  }
  if (
    act.type === "container" ||
    act.type === "panel" ||
    act.type === "system" ||
    act.type === "timeline"
  ) {
    act.type = "create_box";
    act.label = String(act.label || act.title || act.id || "");
  }
  if (act.type === "divider") {
    act.type = "create_divider";
  }
  if (act.type === "pointer") {
    act.type = "annotate_pointer";
  }

  // Convert model step mutation actions
  if (act.type === "addNode") {
    act.type = "create_circle";
    const nodeId =
      act.nodeId || act.id || `node-${Math.random().toString(36).slice(2, 6)}`;
    act.id = act.target ? `${act.target}-${nodeId}` : String(nodeId);
    act.label = String(act.value ?? act.label ?? "");
  }
  if (act.type === "addEdge") {
    act.type = "create_arrow";
    act.from = act.target
      ? `${act.target}-${act.from}`
      : String(act.from || "");
    act.to = act.target ? `${act.target}-${act.to}` : String(act.to || "");
    act.id =
      act.id ||
      `arrow-${act.from}-${act.to}-${Math.random().toString(36).slice(2, 5)}`;
  }
  if (
    act.type === "removeNode" ||
    act.type === "deleteNode" ||
    act.type === "removeEdge" ||
    act.type === "deleteEdge"
  ) {
    act.type = "delete";
    act.target = String(act.nodeId || act.edgeId || act.target || act.id || "");
  }
  if (act.type === "updateArray") {
    act.type = "create_array";
    act.id = act.target || act.id || "array";
    act.elements = Array.isArray(act.values)
      ? act.values.length > 0
        ? act.values.map((v) => ({ value: String(v) }))
        : [{ value: "" }]
      : [{ value: "" }];
  }
  if (act.type === "updateText") {
    act.type = "create_text";
    act.id = act.target || act.id || "text";
    act.text = act.content || act.text || "";
  }
  if (act.type === "swapNodes") {
    act.type = "highlight";
    const nIds = Array.isArray(act.nodeIds) ? act.nodeIds : [];
    act.target =
      nIds.length > 0
        ? act.target
          ? `${act.target}-${nIds[0]}`
          : String(nIds[0])
        : String(act.target || "node");
    act.color = "warning";
    act.message =
      act.message ||
      (nIds.length >= 2 ? `Swap ${nIds[0]} and ${nIds[1]}` : "Swap nodes");
  }
  if (act.type === "highlight") {
    const nIds = Array.isArray(act.nodeIds) ? act.nodeIds : [];
    if (!act.target && nIds.length > 0) {
      act.target = nIds[0];
    } else if (
      act.target &&
      nIds.length > 0 &&
      !String(act.target).includes(String(nIds[0]))
    ) {
      act.target = `${act.target}-${nIds[0]}`;
    }
    if (act.style === "violation") {
      act.color = "danger";
    } else if (act.style === "compare") {
      act.color = "warning";
    } else if (act.style === "success") {
      act.color = "success";
    } else if (act.style === "active") {
      act.color = "primary";
    } else if (act.style === "info") {
      act.color = "info";
    } else if (!act.color && typeof act.style === "string") {
      act.color = normalizeSemanticColor(act.style) || "primary";
    }
  }

  if (
    typeof act.type === "string" &&
    !VALID_ACTION_TYPES.has(act.type) &&
    (act.type.startsWith("create_") ||
      act.type.startsWith("make_") ||
      Boolean(act.label) ||
      Boolean(act.text) ||
      Boolean(act.title))
  ) {
    const cleanCandidate = String(act.label || act.text || act.title || "").trim();
    if (cleanCandidate && !isInternalIdentifierText(cleanCandidate)) {
      act.label = cleanCandidate;
    } else if (typeof act.label === "string" && isInternalIdentifierText(act.label)) {
      delete act.label;
    }
    act.type = "create_box";
    if (!act.id && act.target) {
      act.id = act.target;
    }
  }

  // If creation action was translated from a mutation action targeting an ID, preserve that ID
  if (
    typeof act.type === "string" &&
    act.type.startsWith("create_") &&
    (!act.id || typeof act.id !== "string" || act.id.trim().length === 0)
  ) {
    if (typeof act.target === "string" && act.target.trim().length > 0) {
      act.id = act.target;
    }
  }

  // Normalize style
  if (act.style && typeof act.style === "object" && !Array.isArray(act.style)) {
    const st = { ...(act.style as Record<string, unknown>) };
    if (st.color !== undefined) {
      st.color = normalizeSemanticColor(st.color);
    }
    if (st.size !== undefined) {
      const normSize = normalizeSemanticSize(st.size);
      if (normSize !== undefined) {
        st.size = normSize;
      }
    }
    if (st.fill !== undefined) {
      const normFill = normalizeSemanticFill(st.fill);
      if (normFill !== undefined) {
        st.fill = normFill;
      }
    }
    if (st.strokeStyle !== undefined) {
      const normStroke = normalizeSemanticStrokeStyle(st.strokeStyle);
      if (normStroke !== undefined) {
        st.strokeStyle = normStroke;
      }
    }
    act.style = st;
  }

  // Normalize action-level color
  if (act.type === "highlight" && act.color !== undefined) {
    act.color = normalizeSemanticColor(act.color);
  }
  if (act.type === "annotate_pointer") {
    if (act.color !== undefined) {
      act.color = normalizeSemanticColor(act.color);
    }
    if (act.placement !== undefined) {
      const normPointerPlacement = normalizePointerPlacement(act.placement);
      if (normPointerPlacement !== undefined) {
        act.placement = normPointerPlacement;
      }
    }
  }

  // Normalize arrow direction
  if (act.type === "create_arrow" && act.direction !== undefined) {
    const normDir = normalizeArrowDirection(act.direction);
    if (normDir !== undefined) {
      act.direction = normDir;
    }
  }

  // Normalize resize size
  if (act.type === "resize" && typeof act.size === "string") {
    const normResize = normalizeSemanticSize(act.size);
    if (normResize !== undefined) {
      act.size = normResize;
    }
  }

  // Normalize position
  if (
    act.position &&
    typeof act.position === "object" &&
    !Array.isArray(act.position)
  ) {
    const pos = { ...(act.position as Record<string, unknown>) };
    if (pos.placement !== undefined) {
      const norm = normalizePlacement(pos.placement);
      if (norm !== undefined) {
        pos.placement = norm;
      }
    }
    act.position = pos;
  }

  // Normalize destination (for move action)
  if (
    act.destination &&
    typeof act.destination === "object" &&
    !Array.isArray(act.destination)
  ) {
    const dest = { ...(act.destination as Record<string, unknown>) };
    if (dest.placement !== undefined) {
      const norm = normalizePlacement(dest.placement);
      if (norm !== undefined) {
        dest.placement = norm;
      }
    }
    act.destination = dest;
  }

  // Normalize elements in compound structures
  if (act.type === "create_array" && Array.isArray(act.elements)) {
    act.elements = act.elements.map((el) => {
      if (!el || typeof el !== "object") {
        return el;
      }
      const elem = { ...(el as Record<string, unknown>) };
      if (elem.highlight !== undefined) {
        elem.highlight = normalizeArrayElementHighlight(elem.highlight);
      }
      return elem;
    });
  } else if (act.type === "create_linked_list" && Array.isArray(act.elements)) {
    act.elements = act.elements.map((el) => {
      if (!el || typeof el !== "object") {
        return el;
      }
      const elem = { ...(el as Record<string, unknown>) };
      if (elem.highlight !== undefined) {
        elem.highlight = normalizeArrayElementHighlight(elem.highlight);
      }
      return elem;
    });
  } else if (act.type === "create_stack" && Array.isArray(act.elements)) {
    act.elements = act.elements.map((el) => {
      if (!el || typeof el !== "object") {
        return el;
      }
      const elem = { ...(el as Record<string, unknown>) };
      if (elem.highlight !== undefined) {
        elem.highlight = normalizeArrayElementHighlight(elem.highlight);
      }
      return elem;
    });
  } else if (act.type === "create_tree" && Array.isArray(act.nodes)) {
    act.nodes = act.nodes.map((n) => {
      if (!n || typeof n !== "object") {
        return n;
      }
      const node = { ...(n as Record<string, unknown>) };
      if (node.highlight !== undefined) {
        node.highlight = normalizeArrayElementHighlight(node.highlight);
      }
      return node;
    });
  } else if (act.type === "create_graph") {
    if (Array.isArray(act.nodes)) {
      act.nodes = act.nodes.map((n) => {
        if (!n || typeof n !== "object") {
          return n;
        }
        const node = { ...(n as Record<string, unknown>) };
        if (node.highlight !== undefined) {
          node.highlight = normalizeArrayElementHighlight(node.highlight);
        }
        return node;
      });
    }
    if (Array.isArray(act.edges)) {
      act.edges = act.edges.map((e) => {
        if (!e || typeof e !== "object") {
          return e;
        }
        const edge = { ...(e as Record<string, unknown>) };
        if (edge.highlight !== undefined) {
          edge.highlight = normalizeArrayElementHighlight(edge.highlight);
        }
        return edge;
      });
    }
  } else if (act.type === "create_matrix" && Array.isArray(act.highlights)) {
    act.highlights = act.highlights.map((h) => {
      if (!h || typeof h !== "object") {
        return h;
      }
      const hl = { ...(h as Record<string, unknown>) };
      if (hl.color !== undefined) {
        hl.color = normalizeArrayElementHighlight(hl.color);
      }
      return hl;
    });
  }

  return act;
}
