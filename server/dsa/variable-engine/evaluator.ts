import type {
  DsaNode,
  DsaNotebookState,
  DsaPointer,
  DsaPrimitiveValue,
  DsaStructure,
} from "../dsaStateModel";
import { computeFreeformNodeChainIndex } from "../pointerEngine";
import type { ExprNode } from "./ast";

// Runtime Values (allows chaining like head.next.value or dp[r][c])
// ============================================================================

export type EvalRef =
  | { refKind: "primitive"; value: DsaPrimitiveValue }
  | { refKind: "pointer"; pointer: DsaPointer }
  | { refKind: "node"; node: DsaNode }
  | { refKind: "structure"; structure: DsaStructure }
  | { refKind: "struct_node"; structure: DsaStructure; elementId: string; index: number | null; value: DsaPrimitiveValue }
  | { refKind: "dp_row"; structure: Extract<DsaStructure, { kind: "dp_table" }>; row: number };

export function toPrimitive(ref: EvalRef, state: DsaNotebookState): DsaPrimitiveValue {
  switch (ref.refKind) {
    case "primitive":
      return ref.value;
    case "pointer": {
      if (ref.pointer.targetKind === "null") {
        return null;
      }
      if (ref.pointer.detachedReason || !ref.pointer.targetElementId) {
        throw new Error(`Pointer '${ref.pointer.name}' is detached.`);
      }
      if (ref.pointer.targetIndex !== null) {
        return ref.pointer.targetIndex;
      }
      return ref.pointer.resolvedValue ?? null;
    }
    case "node":
      return ref.node.value;
    case "struct_node":
      return ref.value;
    case "structure":
      return getStructureLength(ref.structure);
    case "dp_row": {
      const r = state.structures[ref.structure.id];
      return r?.kind === "dp_table" ? r.cols : 0;
    }
  }
}

function getStructureLength(s: DsaStructure): number {
  switch (s.kind) {
    case "array":
      return s.elements.length;
    case "linked_list":
      return s.nodes.length;
    case "stack":
    case "queue":
      return s.items.length;
    case "tree":
    case "trie":
    case "graph":
      return Object.keys(s.nodes).length;
    case "dp_table":
      return s.rows * s.cols;
    case "hashmap":
      return s.entries.length;
    case "call_stack":
      return s.frames.length;
  }
}

function toNumber(val: DsaPrimitiveValue, ctx: string): number {
  if (typeof val === "number") return val;
  if (typeof val === "boolean") return val ? 1 : 0;
  if (typeof val === "string" && val.trim() !== "" && !Number.isNaN(Number(val))) {
    return Number(val);
  }
  throw new Error(`Expected numeric value for ${ctx}, got ${JSON.stringify(val)}.`);
}

export function collectDependencies(node: ExprNode, out: Set<string>): void {
  switch (node.kind) {
    case "ident":
      out.add(node.name);
      break;
    case "unary":
      collectDependencies(node.arg, out);
      break;
    case "binary":
      collectDependencies(node.left, out);
      collectDependencies(node.right, out);
      break;
    case "ternary":
      collectDependencies(node.cond, out);
      collectDependencies(node.whenTrue, out);
      collectDependencies(node.whenFalse, out);
      break;
    case "member":
      collectDependencies(node.object, out);
      break;
    case "index":
      collectDependencies(node.object, out);
      collectDependencies(node.index, out);
      break;
    case "call":
      for (const a of node.args) collectDependencies(a, out);
      break;
    case "literal":
      break;
  }
}

function findStructureByName(
  state: DsaNotebookState,
  name: string,
): DsaStructure | undefined {
  if (state.structures[name]) return state.structures[name];
  const exact = Object.values(state.structures).find((s) => s.label === name);
  if (exact) return exact;
  const lower = name.toLowerCase();
  return Object.values(state.structures).find(
    (s) => s.id.toLowerCase() === lower || (s.label && s.label.toLowerCase() === lower),
  );
}

function findPointerByName(
  state: DsaNotebookState,
  name: string,
): DsaPointer | undefined {
  if (state.pointers[name]) return state.pointers[name];
  return Object.values(state.pointers).find((p) => p.name === name);
}

function resolveIdentifierRef(
  name: string,
  state: DsaNotebookState,
  computedValues: Record<string, DsaPrimitiveValue>,
): EvalRef {
  // 1. Pointers take priority for index/node reference expressions like i, j, head, tail
  const ptr = findPointerByName(state, name);
  if (ptr) {
    return { refKind: "pointer", pointer: ptr };
  }
  // 2. Computed / literal variables
  if (Object.prototype.hasOwnProperty.call(computedValues, name)) {
    return { refKind: "primitive", value: computedValues[name] };
  }
  if (state.variables[name]) {
    const v = state.variables[name];
    if (v.evaluationError) {
      throw new Error(`Variable '${name}' has an error: ${v.evaluationError}`);
    }
    return { refKind: "primitive", value: v.value };
  }
  // 3. Structures by id or label
  const struct = findStructureByName(state, name);
  if (struct) {
    return { refKind: "structure", structure: struct };
  }
  // 4. Free-form nodes by nodeId or label
  const nodes = state.nodes ?? {};
  if (nodes[name]) {
    return { refKind: "node", node: nodes[name] };
  }
  const byLabel = Object.values(nodes).find((n) => n.label === name);
  if (byLabel) {
    return { refKind: "node", node: byLabel };
  }

  throw new Error(`Unknown identifier '${name}'.`);
}

function resolveMemberRef(
  obj: EvalRef,
  prop: string,
  state: DsaNotebookState,
): EvalRef {
  const nodes = state.nodes ?? {};

  if (obj.refKind === "pointer") {
    const ptr = obj.pointer;
    if (ptr.targetKind === "null") {
      return { refKind: "primitive", value: null };
    }
    if (ptr.detachedReason || !ptr.targetElementId) {
      throw new Error(`Pointer '${ptr.name}' is detached.`);
    }
    if (prop === "index") {
      return { refKind: "primitive", value: ptr.targetIndex };
    }
    if (prop === "nodeId" || prop === "target") {
      return { refKind: "primitive", value: ptr.targetElementId };
    }
    if (prop === "value" || prop === "val" || prop === "data") {
      return { refKind: "primitive", value: ptr.resolvedValue ?? null };
    }

    // Structural hops (next, prev, left, right, parent)
    if (ptr.targetKind === "node" || ptr.targetStructureId === "__canvas__") {
      const node = nodes[ptr.targetElementId];
      if (!node) return { refKind: "primitive", value: null };
      const linkedId = node.fields?.[prop];
      if (linkedId && nodes[linkedId]) {
        return { refKind: "node", node: nodes[linkedId] };
      }
      if (prop === "label") {
        return { refKind: "primitive", value: node.label ?? node.nodeId };
      }
      return { refKind: "primitive", value: null };
    }

    const s = state.structures[ptr.targetStructureId];
    if (s?.kind === "linked_list") {
      const llNode = s.nodes.find((n) => n.nodeId === ptr.targetElementId);
      if (!llNode) return { refKind: "primitive", value: null };
      if (prop === "next" && llNode.nextId) {
        const idx = s.nodes.findIndex((n) => n.nodeId === llNode.nextId);
        if (idx !== -1) {
          return {
            refKind: "struct_node",
            structure: s,
            elementId: s.nodes[idx].nodeId,
            index: idx,
            value: s.nodes[idx].value,
          };
        }
      }
      if (prop === "prev" && llNode.prevId) {
        const idx = s.nodes.findIndex((n) => n.nodeId === llNode.prevId);
        if (idx !== -1) {
          return {
            refKind: "struct_node",
            structure: s,
            elementId: s.nodes[idx].nodeId,
            index: idx,
            value: s.nodes[idx].value,
          };
        }
      }
    }
    if (s?.kind === "tree") {
      const tn = s.nodes[ptr.targetElementId];
      if (!tn) return { refKind: "primitive", value: null };
      const childId =
        prop === "left"
          ? tn.leftId
          : prop === "right"
            ? tn.rightId
            : prop === "parent"
              ? tn.parentId
              : null;
      if (childId && s.nodes[childId]) {
        return {
          refKind: "struct_node",
          structure: s,
          elementId: childId,
          index: null,
          value: s.nodes[childId].value,
        };
      }
      return { refKind: "primitive", value: null };
    }
    throw new Error(`Pointer '${ptr.name}' has no property '${prop}'.`);
  }

  if (obj.refKind === "node") {
    const node = obj.node;
    if (prop === "value" || prop === "val" || prop === "data") {
      return { refKind: "primitive", value: node.value };
    }
    if (prop === "label") return { refKind: "primitive", value: node.label ?? node.nodeId };
    if (prop === "nodeId") return { refKind: "primitive", value: node.nodeId };
    if (prop === "index") {
      return {
        refKind: "primitive",
        value: computeFreeformNodeChainIndex(state, node.nodeId),
      };
    }
    const targetId = node.fields?.[prop];
    if (targetId && nodes[targetId]) {
      return { refKind: "node", node: nodes[targetId] };
    }
    return { refKind: "primitive", value: null };
  }

  if (obj.refKind === "struct_node") {
    if (prop === "value" || prop === "val" || prop === "data") {
      return { refKind: "primitive", value: obj.value };
    }
    if (prop === "index") return { refKind: "primitive", value: obj.index };
    if (prop === "nodeId") return { refKind: "primitive", value: obj.elementId };
    const s = obj.structure;
    if (s.kind === "linked_list") {
      const llNode = s.nodes.find((n) => n.nodeId === obj.elementId);
      const targetId =
        prop === "next" ? llNode?.nextId : prop === "prev" ? llNode?.prevId : null;
      if (targetId) {
        const idx = s.nodes.findIndex((n) => n.nodeId === targetId);
        if (idx !== -1) {
          return {
            refKind: "struct_node",
            structure: s,
            elementId: targetId,
            index: idx,
            value: s.nodes[idx].value,
          };
        }
      }
    }
    if (s.kind === "tree") {
      const tn = s.nodes[obj.elementId];
      const targetId =
        prop === "left"
          ? tn?.leftId
          : prop === "right"
            ? tn?.rightId
            : prop === "parent"
              ? tn?.parentId
              : null;
      if (targetId && s.nodes[targetId]) {
        return {
          refKind: "struct_node",
          structure: s,
          elementId: targetId,
          index: null,
          value: s.nodes[targetId].value,
        };
      }
    }
    return { refKind: "primitive", value: null };
  }

  if (obj.refKind === "structure") {
    const s = obj.structure;
    if (prop === "length" || prop === "size") {
      return { refKind: "primitive", value: getStructureLength(s) };
    }
    if (s.kind === "stack" && prop === "top") {
      return {
        refKind: "primitive",
        value: s.items.length > 0 ? s.items[s.items.length - 1].value : null,
      };
    }
    if (s.kind === "queue") {
      if (prop === "front") {
        return { refKind: "primitive", value: s.items.length > 0 ? s.items[0].value : null };
      }
      if (prop === "rear") {
        return {
          refKind: "primitive",
          value: s.items.length > 0 ? s.items[s.items.length - 1].value : null,
        };
      }
    }
    if (s.kind === "linked_list") {
      if (prop === "head") {
        const n = s.nodes[0];
        return n
          ? { refKind: "struct_node", structure: s, elementId: n.nodeId, index: 0, value: n.value }
          : { refKind: "primitive", value: null };
      }
      if (prop === "tail") {
        const n = s.nodes[s.nodes.length - 1];
        return n
          ? {
              refKind: "struct_node",
              structure: s,
              elementId: n.nodeId,
              index: s.nodes.length - 1,
              value: n.value,
            }
          : { refKind: "primitive", value: null };
      }
    }
    if (s.kind === "tree") {
      if (prop === "root" && s.rootId && s.nodes[s.rootId]) {
        return {
          refKind: "struct_node",
          structure: s,
          elementId: s.rootId,
          index: null,
          value: s.nodes[s.rootId].value,
        };
      }
      if (prop === "nodeCount") {
        return { refKind: "primitive", value: Object.keys(s.nodes).length };
      }
    }
    if (s.kind === "graph") {
      if (prop === "nodeCount") {
        return { refKind: "primitive", value: Object.keys(s.nodes).length };
      }
      if (prop === "edgeCount") {
        return { refKind: "primitive", value: s.edges.length };
      }
    }
    if (s.kind === "dp_table") {
      if (prop === "rows") return { refKind: "primitive", value: s.rows };
      if (prop === "cols") return { refKind: "primitive", value: s.cols };
    }
    if (s.kind === "call_stack") {
      if (prop === "depth") return { refKind: "primitive", value: s.frames.length };
      if (prop === "top") {
        const top = s.frames[s.frames.length - 1];
        return {
          refKind: "primitive",
          value: top ? `${top.fnName}(${top.argsSummary})` : null,
        };
      }
    }
    if (s.kind === "hashmap") {
      const hit = s.entries.find((e) => e.key === prop);
      if (hit) {
        return {
          refKind: "primitive",
          value: s.variant === "set" ? true : hit.value,
        };
      }
      return { refKind: "primitive", value: s.variant === "set" ? false : null };
    }
    throw new Error(`Structure '${s.id}' has no property '${prop}'.`);
  }

  throw new Error(`Cannot read property '${prop}' of ${obj.refKind}.`);
}

function resolveIndexRef(
  obj: EvalRef,
  indexVal: DsaPrimitiveValue,
): EvalRef {
  if (obj.refKind === "dp_row") {
    const col = Math.trunc(toNumber(indexVal, "column index"));
    const cell = obj.structure.cells[obj.row]?.[col];
    if (!cell) {
      throw new Error(`DP index [${obj.row}][${col}] out of bounds.`);
    }
    return { refKind: "primitive", value: cell.value };
  }
  if (obj.refKind !== "structure") {
    throw new Error("Index access '[...]' is only supported on structures.");
  }
  const s = obj.structure;
  if (s.kind === "hashmap") {
    const keyStr = String(indexVal ?? "");
    const hit = s.entries.find((e) => e.key === keyStr);
    return {
      refKind: "primitive",
      value: hit ? (s.variant === "set" ? true : hit.value) : s.variant === "set" ? false : null,
    };
  }
  const idx = Math.trunc(toNumber(indexVal, "index"));
  if (s.kind === "dp_table") {
    if (idx < 0 || idx >= s.rows) {
      throw new Error(`DP row index ${idx} out of bounds (0..${s.rows - 1}).`);
    }
    return { refKind: "dp_row", structure: s, row: idx };
  }
  if (s.kind === "array") {
    const el = s.elements[idx];
    if (!el) throw new Error(`Index ${idx} out of bounds for array '${s.id}'.`);
    return { refKind: "primitive", value: el.value };
  }
  if (s.kind === "linked_list") {
    const node = s.nodes[idx];
    if (!node) throw new Error(`Index ${idx} out of bounds for list '${s.id}'.`);
    return {
      refKind: "struct_node",
      structure: s,
      elementId: node.nodeId,
      index: idx,
      value: node.value,
    };
  }
  if (s.kind === "stack" || s.kind === "queue") {
    const item = s.items[idx];
    if (!item) throw new Error(`Index ${idx} out of bounds for ${s.kind} '${s.id}'.`);
    return { refKind: "primitive", value: item.value };
  }
  throw new Error(`Index access is not supported for '${s.kind}'.`);
}

export function evalNode(
  node: ExprNode,
  state: DsaNotebookState,
  computedValues: Record<string, DsaPrimitiveValue>,
): EvalRef {
  switch (node.kind) {
    case "literal":
      return { refKind: "primitive", value: node.value };
    case "ident":
      return resolveIdentifierRef(node.name, state, computedValues);
    case "member": {
      const obj = evalNode(node.object, state, computedValues);
      return resolveMemberRef(obj, node.property, state);
    }
    case "index": {
      const obj = evalNode(node.object, state, computedValues);
      const idx = toPrimitive(evalNode(node.index, state, computedValues), state);
      return resolveIndexRef(obj, idx);
    }
    case "unary": {
      const v = toPrimitive(evalNode(node.arg, state, computedValues), state);
      if (node.op === "-") return { refKind: "primitive", value: -toNumber(v, "unary -") };
      if (node.op === "+") return { refKind: "primitive", value: toNumber(v, "unary +") };
      if (node.op === "!") return { refKind: "primitive", value: !v };
      throw new Error(`Unsupported unary operator '${node.op}'.`);
    }
    case "ternary": {
      const cond = toPrimitive(evalNode(node.cond, state, computedValues), state);
      return cond
        ? evalNode(node.whenTrue, state, computedValues)
        : evalNode(node.whenFalse, state, computedValues);
    }
    case "call": {
      const fnLower = node.name.toLowerCase();
      const canonicalFn =
        fnLower === "length" || fnLower === "size" || fnLower === "count"
          ? "len"
          : fnLower === "average" || fnLower === "mean"
            ? "avg"
            : fnLower === "contains" || fnLower === "includes"
              ? "has"
              : fnLower === "sorted" ||
                  fnLower === "is_sorted" ||
                  fnLower === "issorted"
                ? "isSorted"
                : fnLower;

      // Helper to extract numeric slice from a structure (e.g. sum(nums, l, r), min(nums, l, r), max(nums, l, r))
      const resolveNumericSlice = (
        argNodes: ExprNode[],
        fnName: string,
      ): number[] | null => {
        if (argNodes.length === 0) return null;
        const firstRef = evalNode(argNodes[0], state, computedValues);
        if (firstRef.refKind !== "structure") return null;
        const s = firstRef.structure;
        const rawList: DsaPrimitiveValue[] =
          s.kind === "array"
            ? s.elements.map((e) => e.value)
            : s.kind === "linked_list"
              ? s.nodes.map((n) => n.value)
              : s.kind === "stack" || s.kind === "queue"
                ? s.items.map((it) => it.value)
                : [];
        if (rawList.length === 0) return [];
        const startRaw =
          argNodes.length >= 2
            ? Math.trunc(
                toNumber(
                  toPrimitive(evalNode(argNodes[1], state, computedValues), state),
                  `${fnName} start`,
                ),
              )
            : 0;
        const endRaw =
          argNodes.length >= 3
            ? Math.trunc(
                toNumber(
                  toPrimitive(evalNode(argNodes[2], state, computedValues), state),
                  `${fnName} end`,
                ),
              )
            : rawList.length - 1;
        const lo = Math.max(0, Math.min(startRaw, endRaw));
        const hi = Math.min(rawList.length - 1, Math.max(startRaw, endRaw));
        const nums: number[] = [];
        for (let k = lo; k <= hi; k++) {
          nums.push(toNumber(rawList[k], `${fnName}()[${k}]`));
        }
        return nums;
      };

      if (canonicalFn === "has" && node.args.length >= 2) {
        const firstRef = evalNode(node.args[0], state, computedValues);
        const keyVal = String(
          toPrimitive(evalNode(node.args[1], state, computedValues), state) ?? "",
        );
        if (firstRef.refKind === "structure" && firstRef.structure.kind === "hashmap") {
          return {
            refKind: "primitive",
            value: firstRef.structure.entries.some((e) => e.key === keyVal),
          };
        }
        if (firstRef.refKind === "structure" && firstRef.structure.kind === "array") {
          return {
            refKind: "primitive",
            value: firstRef.structure.elements.some(
              (e) => String(e.value) === keyVal,
            ),
          };
        }
        return { refKind: "primitive", value: false };
      }

      if (canonicalFn === "sum") {
        const slice = resolveNumericSlice(node.args, "sum");
        if (slice !== null) {
          return {
            refKind: "primitive",
            value: slice.reduce((acc, n) => acc + n, 0),
          };
        }
      }
      if (canonicalFn === "avg") {
        const slice = resolveNumericSlice(node.args, "avg");
        if (slice !== null) {
          return {
            refKind: "primitive",
            value:
              slice.length === 0
                ? 0
                : Math.round(
                    (slice.reduce((acc, n) => acc + n, 0) / slice.length) * 100,
                  ) / 100,
          };
        }
      }
      if (canonicalFn === "isSorted") {
        const slice = resolveNumericSlice(node.args, "isSorted");
        if (slice !== null) {
          let sorted = true;
          for (let k = 1; k < slice.length; k++) {
            if (slice[k] < slice[k - 1]) {
              sorted = false;
              break;
            }
          }
          return { refKind: "primitive", value: sorted };
        }
      }
      if (canonicalFn === "min") {
        const slice = resolveNumericSlice(node.args, "min");
        if (slice !== null) {
          return {
            refKind: "primitive",
            value: slice.length === 0 ? null : Math.min(...slice),
          };
        }
      }
      if (canonicalFn === "max") {
        const slice = resolveNumericSlice(node.args, "max");
        if (slice !== null) {
          return {
            refKind: "primitive",
            value: slice.length === 0 ? null : Math.max(...slice),
          };
        }
      }

      const vals = node.args.map((a) =>
        toPrimitive(evalNode(a, state, computedValues), state),
      );
      switch (canonicalFn) {
        case "floor":
          return { refKind: "primitive", value: Math.floor(toNumber(vals[0], "floor()")) };
        case "ceil":
          return { refKind: "primitive", value: Math.ceil(toNumber(vals[0], "ceil()")) };
        case "round":
          return { refKind: "primitive", value: Math.round(toNumber(vals[0], "round()")) };
        case "abs":
          return { refKind: "primitive", value: Math.abs(toNumber(vals[0], "abs()")) };
        case "sqrt":
          return { refKind: "primitive", value: Math.sqrt(toNumber(vals[0], "sqrt()")) };
        case "pow":
          return {
            refKind: "primitive",
            value: Math.pow(toNumber(vals[0], "pow()"), toNumber(vals[1], "pow()")),
          };
        case "sum":
          return {
            refKind: "primitive",
            value: vals.reduce<number>((acc, v) => acc + toNumber(v, "sum()"), 0),
          };
        case "avg":
          if (vals.length === 0) throw new Error("avg() requires at least 1 argument.");
          return {
            refKind: "primitive",
            value:
              Math.round(
                (vals.reduce<number>((acc, v) => acc + toNumber(v, "avg()"), 0) /
                  vals.length) *
                  100,
              ) / 100,
          };
        case "min":
          if (vals.length === 0) throw new Error("min() requires at least 1 argument.");
          return { refKind: "primitive", value: Math.min(...vals.map((v) => toNumber(v, "min()"))) };
        case "max":
          if (vals.length === 0) throw new Error("max() requires at least 1 argument.");
          return { refKind: "primitive", value: Math.max(...vals.map((v) => toNumber(v, "max()"))) };
        case "len": {
          const argRef = evalNode(node.args[0], state, computedValues);
          if (argRef.refKind === "structure") {
            return { refKind: "primitive", value: getStructureLength(argRef.structure) };
          }
          const strVal = toPrimitive(argRef, state);
          return { refKind: "primitive", value: typeof strVal === "string" ? strVal.length : 0 };
        }
        default:
          throw new Error(`Unknown function '${node.name}'.`);
      }
    }
    case "binary": {
      const left = toPrimitive(evalNode(node.left, state, computedValues), state);
      if (node.op === "&&") {
        if (!left) return { refKind: "primitive", value: false };
        const right = toPrimitive(evalNode(node.right, state, computedValues), state);
        return { refKind: "primitive", value: Boolean(right) };
      }
      if (node.op === "||") {
        if (left) return { refKind: "primitive", value: left };
        const right = toPrimitive(evalNode(node.right, state, computedValues), state);
        return { refKind: "primitive", value: right };
      }
      const right = toPrimitive(evalNode(node.right, state, computedValues), state);

      switch (node.op) {
        case "+":
          if (typeof left === "string" || typeof right === "string") {
            return { refKind: "primitive", value: `${String(left ?? "")}${String(right ?? "")}` };
          }
          return { refKind: "primitive", value: toNumber(left, "+") + toNumber(right, "+") };
        case "-":
          return { refKind: "primitive", value: toNumber(left, "-") - toNumber(right, "-") };
        case "*":
          return { refKind: "primitive", value: toNumber(left, "*") * toNumber(right, "*") };
        case "/": {
          const denom = toNumber(right, "/");
          if (denom === 0) throw new Error("Division by zero.");
          return { refKind: "primitive", value: toNumber(left, "/") / denom };
        }
        case "%": {
          const denom = toNumber(right, "%");
          if (denom === 0) throw new Error("Modulo by zero.");
          return { refKind: "primitive", value: toNumber(left, "%") % denom };
        }
        case "<":
          return { refKind: "primitive", value: toNumber(left, "<") < toNumber(right, "<") };
        case "<=":
          return { refKind: "primitive", value: toNumber(left, "<=") <= toNumber(right, "<=") };
        case ">":
          return { refKind: "primitive", value: toNumber(left, ">") > toNumber(right, ">") };
        case ">=":
          return { refKind: "primitive", value: toNumber(left, ">=") >= toNumber(right, ">=") };
        case "==":
          return { refKind: "primitive", value: left === right };
        case "!=":
          return { refKind: "primitive", value: left !== right };
        default:
          throw new Error(`Unsupported binary operator '${node.op}'.`);
      }
    }
  }
}

// ============================================================================
