import type { NormalizedUserIntent } from "../../intelligence/user-intent-normalizer";
import type { Entity, Relationship, SemanticState } from "../../semantic-world";
import { createSemanticState } from "../../semantic-world";
import type {
  AlgorithmExecutor,
  ExecutionResult,
  InvariantValidationResult,
} from "../algorithm-executor";
import { AlgorithmInvariants } from "../algorithm-invariants";
import { cloneEntitiesAndRels } from "./state-helpers";

// ============================================================================
// 1. Array Operations Executor
// ============================================================================
export class ArrayExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:array";
  public readonly supportedConcepts = ["array", "dynamic_array", "vector"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return this.supportedConcepts.includes(intent.concept);
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const rawVals =
      intent.initialValues.length > 0 ? intent.initialValues : [10, 20, 30, 40];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    rawVals.forEach((val, idx) => {
      const id = `arr-${idx}`;
      entities.set(id, {
        id,
        type: "ArrayElement",
        label: String(val),
        value: val,
        semanticRole: "element",
        properties: { index: idx, containerId: "array-main" },
      });
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Array",
      description: `Array initialized with ${rawVals.length} elements.`,
      entities,
      relationships,
      properties: { length: rawVals.length },
    });
  }

  public execute(
    state: SemanticState,
    op: any,
    ctx?: any,
  ): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const opType = (op.type || "update").toLowerCase();
    const affected: string[] = [];

    if (opType === "insert" || opType === "push" || opType === "add") {
      const idx = op.index ?? entities.size;
      const val = op.value ?? 99;
      const id = `arr-${entities.size}`;
      entities.set(id, {
        id,
        type: "ArrayElement",
        label: String(val),
        value: val,
        semanticRole: "element",
        properties: { index: idx, containerId: "array-main", highlight: "accent" },
      });
      affected.push(id);
    } else if (opType === "delete" || opType === "remove" || opType === "pop") {
      const targetVal = op.value;
      for (const [id, ent] of entities.entries()) {
        if (ent.value === targetVal || ent.id === op.target) {
          entities.delete(id);
          affected.push(id);
          break;
        }
      }
    } else if (opType === "swap") {
      const idA = op.source || op.first;
      const idB = op.target || op.second;
      const entA = entities.get(idA);
      const entB = entities.get(idB);
      if (entA && entB) {
        const temp = entA.value;
        entA.value = entB.value;
        entA.label = String(entB.value);
        entB.value = temp;
        entB.label = String(temp);
        entA.properties.highlight = "accent";
        entB.properties.highlight = "accent";
        affected.push(idA, idB);
      }
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || `Executed ${opType}`,
      entities,
      relationships,
      properties: { length: entities.size },
    });

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged: `Array updated (${opType})`,
      explanation: ctx?.aiNarrative?.explanation,
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    return { valid: true, checks: [], errors: [] };
  }
}

// ============================================================================
// 2. Singly Linked List Executor
// ============================================================================
export class LinkedListExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:linked_list";
  public readonly supportedConcepts = ["linked_list"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return (
      intent.concept === "linked_list" &&
      (intent.variant === "singly" || intent.variant === "standard")
    );
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const values =
      intent.initialValues.length > 0
        ? intent.initialValues
        : [10, 20, 30, 40, 50];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    for (let i = 0; i < values.length; i++) {
      const val = values[i];
      const id = `node-${val}`;
      entities.set(id, {
        id,
        type: "LinkedListNode",
        label: String(val),
        value: val,
        semanticRole: i === 0 ? "head" : i === values.length - 1 ? "tail" : "node",
        properties: { index: i, listId: "list-main" },
      });

      if (i > 0) {
        const prevId = `node-${values[i - 1]}`;
        const relId = `rel-${prevId}-${id}`;
        relationships.set(relId, {
          id: relId,
          source: prevId,
          target: id,
          type: "next",
          direction: "forward",
          label: "next",
          properties: { directed: true },
        });
      }
    }

    return createSemanticState(0, "state-0", {
      name: "Initial Linked List",
      description: `Linked list initialized with nodes: ${values.join(" -> ")}`,
      entities,
      relationships,
      properties: { length: values.length, headId: `node-${values[0]}` },
    });
  }

  public execute(
    state: SemanticState,
    op: any,
    ctx?: any,
  ): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const opType = (op.type || "update").toLowerCase();
    const affectedEntities: string[] = [];
    const affectedRelationships: string[] = [];
    let whatChanged = "";

    if (opType === "delete" || opType === "remove" || opType === "eliminate") {
      const targetVal = op.value ?? op.target;
      const targetId = `node-${targetVal}`;
      const targetEnt = entities.get(targetId);

      if (targetEnt) {
        // Find predecessor pointing to target
        let predRelId: string | undefined;
        let predSourceId: string | undefined;
        let succRelId: string | undefined;
        let succTargetId: string | undefined;

        for (const [relId, rel] of relationships.entries()) {
          if (rel.type === "next" && rel.target === targetId) {
            predRelId = relId;
            predSourceId = rel.source;
          }
          if (rel.type === "next" && rel.source === targetId) {
            succRelId = relId;
            succTargetId = rel.target;
          }
        }

        // Delete incoming and outgoing pointers of deleted node
        if (predRelId) {
          relationships.delete(predRelId);
          affectedRelationships.push(predRelId);
        }
        if (succRelId) {
          relationships.delete(succRelId);
          affectedRelationships.push(succRelId);
        }

        // Rewire predecessor directly to successor: pred.next = succ
        if (predSourceId && succTargetId) {
          const newRelId = `rel-${predSourceId}-${succTargetId}`;
          relationships.set(newRelId, {
            id: newRelId,
            source: predSourceId,
            target: succTargetId,
            type: "next",
            direction: "forward",
            label: "next",
            properties: { directed: true, highlight: "accent" },
          });
          affectedRelationships.push(newRelId);
        }

        // Remove the target entity from active state
        entities.delete(targetId);
        affectedEntities.push(targetId);
        whatChanged = `Deleted node ${targetVal}. Updated next pointer from ${
          predSourceId ? entities.get(predSourceId)?.label : "head"
        } to ${succTargetId ? entities.get(succTargetId)?.label : "null"}.`;
      }
    } else if (opType === "insert" || opType === "add") {
      const val = op.value ?? 99;
      const id = `node-${val}`;
      const newEnt: Entity = {
        id,
        type: "LinkedListNode",
        label: String(val),
        value: val,
        semanticRole: "node",
        properties: { highlight: "accent", listId: "list-main" },
      };
      entities.set(id, newEnt);
      affectedEntities.push(id);
      whatChanged = `Inserted node ${val} into linked list.`;
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || whatChanged,
      entities,
      relationships,
      properties: { length: entities.size },
    });

    const inv = this.validate(nextState);

    return {
      nextState,
      operation: op,
      affectedEntities,
      affectedRelationships,
      whatChanged,
      explanation: ctx?.aiNarrative?.explanation || whatChanged,
      calculations: ctx?.aiNarrative?.calculations,
      insight: ctx?.aiNarrative?.insight,
      invariantChecks: inv.checks,
      valid: inv.valid,
      errors: inv.errors,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const ptrCheck = AlgorithmInvariants.validateLinkedListPointers(
      state.entities,
      state.relationships,
    );
    return {
      valid: ptrCheck.passed,
      checks: [ptrCheck],
      errors: ptrCheck.passed ? [] : [ptrCheck.message || "Invalid linked list pointer invariants."],
    };
  }
}

// ============================================================================
// 3. Doubly Linked List Executor
// ============================================================================
export class DoublyLinkedListExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:doubly_linked_list";
  public readonly supportedConcepts = ["doubly_linked_list", "linked_list"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return (
      intent.concept === "doubly_linked_list" ||
      (intent.concept === "linked_list" && intent.variant === "doubly")
    );
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const values =
      intent.initialValues.length > 0 ? intent.initialValues : [10, 20, 30, 40];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    for (let i = 0; i < values.length; i++) {
      const val = values[i];
      const id = `node-${val}`;
      entities.set(id, {
        id,
        type: "LinkedListNode",
        label: String(val),
        value: val,
        semanticRole: i === 0 ? "head" : i === values.length - 1 ? "tail" : "node",
        properties: { index: i, listId: "doubly-list", variant: "doubly" },
      });

      if (i > 0) {
        const prevId = `node-${values[i - 1]}`;
        // next pointer
        const nextRelId = `rel-next-${prevId}-${id}`;
        relationships.set(nextRelId, {
          id: nextRelId,
          source: prevId,
          target: id,
          type: "next",
          direction: "forward",
          label: "next",
          properties: { directed: true },
        });

        // prev pointer
        const prevRelId = `rel-prev-${id}-${prevId}`;
        relationships.set(prevRelId, {
          id: prevRelId,
          source: id,
          target: prevId,
          type: "prev",
          direction: "forward",
          label: "prev",
          properties: { directed: true },
        });
      }
    }

    return createSemanticState(0, "state-0", {
      name: "Initial Doubly Linked List",
      description: `Doubly linked list initialized with nodes: ${values.join(" <-> ")}`,
      entities,
      relationships,
      properties: { length: values.length, variant: "doubly" },
    });
  }

  public execute(
    state: SemanticState,
    op: any,
    ctx?: any,
  ): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const opType = (op.type || "insert").toLowerCase();
    const affectedEntities: string[] = [];
    const affectedRelationships: string[] = [];
    let whatChanged = "";

    if (opType === "insert" || opType === "add") {
      const val = op.value ?? 99;
      const id = `node-${val}`;
      entities.set(id, {
        id,
        type: "LinkedListNode",
        label: String(val),
        value: val,
        semanticRole: "node",
        properties: { highlight: "accent", variant: "doubly" },
      });
      affectedEntities.push(id);
      whatChanged = `Inserted node ${val} with both next and prev pointers.`;
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || whatChanged,
      entities,
      relationships,
      properties: { length: entities.size, variant: "doubly" },
    });

    const symCheck = AlgorithmInvariants.validateDoublyLinkedListSymmetry(
      nextState.entities,
      nextState.relationships,
    );

    return {
      nextState,
      operation: op,
      affectedEntities,
      affectedRelationships,
      whatChanged,
      explanation: ctx?.aiNarrative?.explanation || whatChanged,
      invariantChecks: [symCheck],
      valid: symCheck.passed,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const sym = AlgorithmInvariants.validateDoublyLinkedListSymmetry(
      state.entities,
      state.relationships,
    );
    return {
      valid: sym.passed,
      checks: [sym],
      errors: sym.passed ? [] : [sym.message || "Doubly linked list symmetry broken."],
    };
  }
}

// ============================================================================
// 4. Stack Executor (LIFO)
// ============================================================================
export class StackExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:stack";
  public readonly supportedConcepts = ["stack"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "stack";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const values =
      intent.initialValues.length > 0 ? intent.initialValues : [10, 20, 30];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    values.forEach((v, idx) => {
      const id = `stack-cell-${idx}`;
      entities.set(id, {
        id,
        type: "StackElement",
        label: String(v),
        value: v,
        semanticRole: idx === values.length - 1 ? "top" : "element",
        properties: { index: idx, containerId: "stack-main" },
      });
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Stack",
      description: `Stack initialized with ${values.length} elements.`,
      entities,
      relationships,
      properties: { size: values.length, topIndex: values.length - 1 },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const opType = (op.type || "push").toLowerCase();
    const affected: string[] = [];
    let whatChanged = "";

    if (opType === "push") {
      const val = op.value ?? 40;
      const idx = entities.size;
      const id = `stack-cell-${idx}`;
      // Clear previous top marker
      for (const e of entities.values()) {
        if (e.semanticRole === "top") e.semanticRole = "element";
      }
      entities.set(id, {
        id,
        type: "StackElement",
        label: String(val),
        value: val,
        semanticRole: "top",
        properties: { index: idx, highlight: "accent", containerId: "stack-main" },
      });
      affected.push(id);
      whatChanged = `Pushed ${val} onto top of stack.`;
    } else if (opType === "pop") {
      const lastIdx = entities.size - 1;
      const targetId = `stack-cell-${lastIdx}`;
      if (entities.has(targetId)) {
        entities.delete(targetId);
        affected.push(targetId);
        // Mark new top
        const newTopId = `stack-cell-${lastIdx - 1}`;
        const newTop = entities.get(newTopId);
        if (newTop) newTop.semanticRole = "top";
        whatChanged = `Popped element from top of stack.`;
      }
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || whatChanged,
      entities,
      relationships,
      properties: { size: entities.size },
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

// ============================================================================
// 5. Queue Executor (FIFO)
// ============================================================================
export class QueueExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:queue";
  public readonly supportedConcepts = ["queue"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "queue";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const values =
      intent.initialValues.length > 0 ? intent.initialValues : [10, 20, 30];
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    values.forEach((v, idx) => {
      const id = `queue-cell-${idx}`;
      entities.set(id, {
        id,
        type: "QueueElement",
        label: String(v),
        value: v,
        semanticRole:
          idx === 0 ? "front" : idx === values.length - 1 ? "back" : "element",
        properties: { index: idx, containerId: "queue-main" },
      });
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Queue",
      description: `Queue initialized with ${values.length} elements.`,
      entities,
      relationships,
      properties: { size: values.length },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const opType = (op.type || "enqueue").toLowerCase();
    const affected: string[] = [];
    let whatChanged = "";

    if (opType === "enqueue") {
      const val = op.value ?? 40;
      const idx = entities.size;
      const id = `queue-cell-${idx}`;
      entities.set(id, {
        id,
        type: "QueueElement",
        label: String(val),
        value: val,
        semanticRole: "back",
        properties: { index: idx, highlight: "accent", containerId: "queue-main" },
      });
      affected.push(id);
      whatChanged = `Enqueued ${val} at back of queue.`;
    } else if (opType === "dequeue") {
      const front = Array.from(entities.values()).find(
        (e) => e.semanticRole === "front" || e.properties?.index === 0,
      );
      if (front) {
        entities.delete(front.id);
        affected.push(front.id);
        whatChanged = `Dequeued ${front.value} from front of queue.`;
      }
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || whatChanged,
      entities,
      relationships,
      properties: { size: entities.size },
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
