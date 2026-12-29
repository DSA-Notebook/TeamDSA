import type { NormalizedUserIntent } from "../../intelligence/user-intent-normalizer";
import type { Entity, Relationship, SemanticState } from "../../semantic-world";
import { createSemanticState } from "../../semantic-world";
import type {
  AlgorithmExecutor,
  ExecutionResult,
  InvariantValidationResult,
} from "../algorithm-executor";
import { cloneEntitiesAndRels } from "./state-helpers";

// ============================================================================
// 6. Linear Search Executor
// ============================================================================
export class LinearSearchExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:linear_search";
  public readonly supportedConcepts = ["linear_search"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "linear_search";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const vals =
      intent.initialValues.length > 0 ? intent.initialValues : [5, 12, 8, 23, 17];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    vals.forEach((v, idx) => {
      const id = `arr-${idx}`;
      entities.set(id, {
        id,
        type: "ArrayElement",
        label: String(v),
        value: v,
        semanticRole: "element",
        properties: { index: idx },
      });
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Linear Search Array",
      description: `Searching across array [${vals.join(", ")}].`,
      entities,
      relationships,
      properties: { target: intent.operations[0]?.value ?? 23 },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const currIdx = op.index ?? op.step ?? 0;
    const target = state.properties.target;
    const affected: string[] = [];

    for (const [id, ent] of entities.entries()) {
      if (ent.properties.index === currIdx) {
        const isMatch = ent.value === target;
        ent.properties.highlight = isMatch ? "success" : "accent";
        ent.properties.compared = true;
        affected.push(id);
      }
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Check Index ${currIdx}`,
      description:
        ctx?.aiNarrative?.explanation ||
        `Inspecting index ${currIdx} for target ${target}.`,
      entities,
      relationships,
      properties: { ...state.properties, currentIndex: currIdx },
    });

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged: `Checked index ${currIdx}.`,
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    return { valid: true, checks: [], errors: [] };
  }
}

// ============================================================================
// 7. Binary Search Executor
// ============================================================================
export class BinarySearchExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:binary_search";
  public readonly supportedConcepts = ["binary_search"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "binary_search";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const rawVals =
      intent.initialValues.length > 0
        ? intent.initialValues
        : [2, 5, 8, 12, 17, 23, 31, 42];
    const sortedVals = [...rawVals].sort((a, b) => Number(a) - Number(b));
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    sortedVals.forEach((v, idx) => {
      const id = `arr-${idx}`;
      entities.set(id, {
        id,
        type: "ArrayElement",
        label: String(v),
        value: v,
        semanticRole: "element",
        properties: { index: idx, containerId: "sorted-array" },
      });
    });

    const targetVal = intent.operations[0]?.value ?? 23;

    return createSemanticState(0, "state-0", {
      name: "Sorted Array (Binary Search Baseline)",
      description: `Searching for target ${targetVal} in sorted array of size ${sortedVals.length}.`,
      entities,
      relationships,
      properties: {
        low: 0,
        high: sortedVals.length - 1,
        mid: Math.floor((0 + sortedVals.length - 1) / 2),
        target: targetVal,
      },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const low = op.low ?? state.properties.low ?? 0;
    const high = op.high ?? state.properties.high ?? entities.size - 1;
    const mid = op.mid ?? Math.floor((low + high) / 2);
    const target = state.properties.target ?? 23;
    const affected: string[] = [];

    for (const [id, ent] of entities.entries()) {
      const idx = ent.properties.index as number;
      if (idx === mid) {
        const isFound = ent.value === target;
        ent.properties.highlight = isFound ? "success" : "accent";
        ent.semanticRole = "mid";
        affected.push(id);
      } else if (idx === low) {
        ent.properties.highlight = "low";
        ent.semanticRole = "low";
        affected.push(id);
      } else if (idx === high) {
        ent.properties.highlight = "high";
        ent.semanticRole = "high";
        affected.push(id);
      } else if (idx < low || idx > high) {
        ent.properties.dimmed = true;
      }
    }

    const midEnt = entities.get(`arr-${mid}`);
    const midVal = midEnt?.value;
    const calc = `low=${low}, high=${high}, mid=⌊(${low}+${high})/2⌋=${mid} -> A[${mid}]=${midVal}`;

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Binary Search Window [${low}, ${high}]`,
      description:
        ctx?.aiNarrative?.explanation ||
        `Comparing middle element A[${mid}]=${midVal} against target ${target}.`,
      entities,
      relationships,
      properties: { low, high, mid, target },
    });

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged: `Calculated mid=${mid}. Compared A[${mid}]=${midVal} with target ${target}.`,
      calculations: calc,
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const low = Number(state.properties.low ?? 0);
    const high = Number(state.properties.high ?? 0);
    const validBounds = low <= high + 1;
    return {
      valid: validBounds,
      checks: [
        {
          name: "Binary Search Range Invariant",
          passed: validBounds,
          message: `Search range bounds [low=${low}, high=${high}] valid.`,
        },
      ],
      errors: validBounds ? [] : [`Invalid binary search bounds: low=${low} > high=${high}.`],
    };
  }
}

// ============================================================================
// 8. Sorting Algorithms Executors (Bubble, Selection, Insertion, Merge, Quick)
// ============================================================================
export class BubbleSortExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:bubble_sort";
  public readonly supportedConcepts = ["bubble_sort"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "bubble_sort";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const rawVals =
      intent.initialValues.length > 0 ? intent.initialValues : [5, 3, 8, 4, 2];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    rawVals.forEach((v, idx) => {
      const id = `arr-${idx}`;
      entities.set(id, {
        id,
        type: "ArrayElement",
        label: String(v),
        value: v,
        semanticRole: "element",
        properties: { index: idx },
      });
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Array (Bubble Sort)",
      description: `Unsorted array [${rawVals.join(", ")}].`,
      entities,
      relationships,
      properties: { length: rawVals.length, pass: 0 },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const affected: string[] = [];
    const idxA = op.first ?? op.index ?? 0;
    const idxB = op.second ?? idxA + 1;
    const entA = entities.get(`arr-${idxA}`);
    const entB = entities.get(`arr-${idxB}`);

    // Clear previous step highlights so tracking reflects only the active step
    for (const ent of entities.values()) {
      if (ent.properties?.highlight && ent.properties.highlight !== "success") {
        delete ent.properties.highlight;
      }
    }

    let whatChanged = `Comparing index ${idxA} and ${idxB}.`;

    if (entA && entB) {
      const opType = String(op.type || "compare").toLowerCase();
      if (opType === "swap") {
        const temp = entA.value;
        entA.value = entB.value;
        entA.label = String(entB.value);
        entB.value = temp;
        entB.label = String(temp);
        entA.properties.highlight = "accent";
        entB.properties.highlight = "accent";
        whatChanged = `Swapped index ${idxA} (${entB.value}) and index ${idxB} (${entA.value}).`;
      } else {
        entA.properties.highlight = "warning";
        entB.properties.highlight = "warning";
        whatChanged = `Comparing index ${idxA} (${entA.value}) and index ${idxB} (${entB.value}).`;
      }
      affected.push(entA.id, entB.id);
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Bubble Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || whatChanged,
      entities,
      relationships,
      properties: { ...state.properties },
    });

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged,
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    return { valid: true, checks: [], errors: [] };
  }
}

export class SelectionSortExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:selection_sort";
  public readonly supportedConcepts = ["selection_sort"];
  public canExecute(intent: NormalizedUserIntent) { return intent.concept === "selection_sort"; }
  public initialize(intent: NormalizedUserIntent) { return new BubbleSortExecutor().initialize(intent); }
  public execute(state: SemanticState, op: any, ctx?: any) { return new BubbleSortExecutor().execute(state, op, ctx); }
  public validate(state: SemanticState) { return { valid: true, checks: [], errors: [] }; }
}

export class InsertionSortExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:insertion_sort";
  public readonly supportedConcepts = ["insertion_sort"];
  public canExecute(intent: NormalizedUserIntent) { return intent.concept === "insertion_sort"; }
  public initialize(intent: NormalizedUserIntent) { return new BubbleSortExecutor().initialize(intent); }
  public execute(state: SemanticState, op: any, ctx?: any) { return new BubbleSortExecutor().execute(state, op, ctx); }
  public validate(state: SemanticState) { return { valid: true, checks: [], errors: [] }; }
}

export class MergeSortExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:merge_sort";
  public readonly supportedConcepts = ["merge_sort"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "merge_sort";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const rawVals =
      intent.initialValues.length > 0
        ? intent.initialValues.map((v) => Number(v)).filter((n) => !Number.isNaN(n))
        : [38, 27, 43, 3, 9, 82, 10];
    const arr = rawVals.length > 0 ? rawVals : [38, 27, 43, 3, 9, 82, 10];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    arr.forEach((v, idx) => {
      const id = `arr-${idx}`;
      entities.set(id, {
        id,
        type: "ArrayElement",
        label: String(v),
        value: v,
        semanticRole: "element",
        properties: { index: idx },
      });
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Array (Merge Sort)",
      description: `Unsorted array [${arr.join(", ")}].`,
      entities,
      relationships,
      properties: {
        length: arr.length,
        initialValues: [...arr],
        phase: "divide",
      },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const affected: string[] = [];

    for (const ent of entities.values()) {
      if (ent.properties?.highlight && ent.properties.highlight !== "found") {
        delete ent.properties.highlight;
      }
    }

    const opType = String(op?.type || op?.op || "update").toLowerCase();
    let whatChanged = `Updated Merge Sort state (${opType}).`;

    if (opType === "create_array" && Array.isArray(op?.elements)) {
      entities.clear();
      op.elements.forEach((el: any, idx: number) => {
        const val = typeof el === "object" && el !== null ? el.value : el;
        const id = `${op.id || "arr"}-${idx}`;
        entities.set(id, {
          id,
          type: "ArrayElement",
          label: String(val),
          value: Number(val),
          semanticRole: "element",
          properties: {
            index: idx,
            highlight: typeof el === "object" && el !== null ? el.highlight : undefined,
          },
        });
        affected.push(id);
      });
      whatChanged = `Updated array [${op.elements.map((e: any) => (typeof e === "object" && e !== null ? e.value : e)).join(", ")}].`;
    } else if (opType === "merge" || opType === "sort") {
      const indexed = Array.from(entities.values())
        .filter((e) => e.type === "ArrayElement")
        .sort((a, b) => Number(a.properties?.index ?? 0) - Number(b.properties?.index ?? 0));
      const left = typeof op.left === "number" ? Math.max(0, op.left) : 0;
      const right =
        typeof op.right === "number"
          ? Math.min(indexed.length - 1, op.right)
          : indexed.length - 1;
      const sliceVals = indexed
        .slice(left, right + 1)
        .map((e) => Number(e.value))
        .sort((a, b) => a - b);

      for (let i = 0; i < sliceVals.length; i++) {
        const ent = indexed[left + i];
        if (ent) {
          ent.value = sliceVals[i];
          ent.label = String(sliceVals[i]);
          ent.properties = { ...(ent.properties || {}), highlight: "found" };
          entities.set(ent.id, ent);
          affected.push(ent.id);
        }
      }
      whatChanged = `Merged sorted subarray [${left}..${right}] -> [${sliceVals.join(", ")}].`;
    } else if (opType === "divide" || opType === "split") {
      const left = typeof op.left === "number" ? Math.max(0, op.left) : 0;
      const right = typeof op.right === "number" ? op.right : Math.max(0, entities.size - 1);
      const mid = Math.floor((left + right) / 2);
      for (const ent of entities.values()) {
        const idx = Number(ent.properties?.index ?? -1);
        if (idx >= left && idx <= mid) {
          ent.properties = { ...(ent.properties || {}), highlight: "accent" };
          affected.push(ent.id);
        } else if (idx > mid && idx <= right) {
          ent.properties = { ...(ent.properties || {}), highlight: "warning" };
          affected.push(ent.id);
        }
      }
      whatChanged = `Split subarray [${left}..${right}] at mid=${mid}.`;
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Merge Sort Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || whatChanged,
      entities,
      relationships,
      properties: { ...state.properties, phase: opType },
    });

    const inv = this.validate(nextState);
    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged,
      explanation: ctx?.aiNarrative?.explanation || whatChanged,
      calculations: ctx?.aiNarrative?.calculations,
      invariantChecks: inv.checks,
      valid: inv.valid,
      errors: inv.errors,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const initial: number[] = Array.isArray(state.properties?.initialValues)
      ? (state.properties.initialValues as number[])
      : [];
    const current = Array.from(state.entities.values())
      .filter((e) => e.type === "ArrayElement")
      .map((e) => Number(e.value))
      .filter((n) => !Number.isNaN(n));
    const errors: string[] = [];

    if (initial.length > 0 && current.length !== initial.length) {
      errors.push(`MergeSort element count mismatch: expected ${initial.length}, got ${current.length}`);
    }
    const exp = [...initial].sort((a, b) => a - b);
    const act = [...current].sort((a, b) => a - b);
    if (initial.length > 0 && exp.some((v, idx) => act[idx] !== v)) {
      errors.push("MergeSort multiset invariant violated");
    }

    return {
      valid: errors.length === 0,
      checks: [
        {
          name: "MergeSort Multiset & Length Preservation",
          passed: errors.length === 0,
          details: { message: errors.join("; ") || "Preserved all elements" },
        },
      ],
      errors,
    };
  }
}

export class QuickSortExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:quick_sort";
  public readonly supportedConcepts = ["quick_sort"];
  public canExecute(intent: NormalizedUserIntent) { return intent.concept === "quick_sort"; }
  public initialize(intent: NormalizedUserIntent) { return new BubbleSortExecutor().initialize(intent); }
  public execute(state: SemanticState, op: any, ctx?: any) { return new BubbleSortExecutor().execute(state, op, ctx); }
  public validate(state: SemanticState) { return { valid: true, checks: [], errors: [] }; }
}
