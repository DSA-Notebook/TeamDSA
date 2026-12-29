/**
 * Initial Semantic State & Problem Formalization Builder
 */

import { formalizeProblem } from "../problem-model";
import type { ProblemModel } from "../problem-model";
import type { QuestionUnderstandingResult } from "../question-understanding";
import type { Entity, Relationship, SemanticState } from "../semantic-world";
import { createSemanticState } from "../semantic-world";
import type { VisualAction } from "../visual-dsl";
import { createSceneGraphFromActions } from "../scene-state";
import { decomposeConcept } from "../composition/semantic-decomposer";
import { selectVisualElementsForDecomposition } from "../composition/element-selector";
import type { AlgorithmExecutor } from "../executors/algorithm-executor";
import type { NormalizedUserIntent } from "../intelligence/user-intent-normalizer";

export interface InitialSemanticStateResult {
  candidateEntities: Entity[];
  candidateRelationships: Relationship[];
  initialActions: VisualAction[];
  filteredEntities: Entity[];
  problem: ProblemModel;
  state0Entities: Map<string, Entity>;
  state0Rels: Map<string, Relationship>;
  initialSemanticState: SemanticState;
}

export function buildInitialSemanticState(
  prompt: string,
  effectiveProposal: any,
  understanding: QuestionUnderstandingResult,
  normalizedIntent: NormalizedUserIntent,
  executor: AlgorithmExecutor | undefined,
): InitialSemanticStateResult {
  // 2. Formalize the Problem
  const candidateEntities: Entity[] = [...(effectiveProposal?.entities || [])];
  const candidateRelationships: Relationship[] = [
    ...(effectiveProposal?.relationships || []),
  ];

  // Identify all sources of initial visual actions
  const initialActions: VisualAction[] =
    effectiveProposal?.visual_actions ||
    (effectiveProposal as any)?.initialScene ||
    (effectiveProposal as any)?.initial_scene ||
    (effectiveProposal as any)?.visualLesson?.initialScene ||
    (effectiveProposal as any)?.visualLesson?.initial_scene ||
    (effectiveProposal as any)?.steps?.[0]?.visual_actions ||
    [];

  // If no explicit semantic entities were provided in raw proposal, extract them universally from visual actions
  if (candidateEntities.length === 0 && initialActions.length > 0) {
    const parsedGraph = createSceneGraphFromActions(initialActions);
    for (const ent of parsedGraph.entities.values()) {
      if (ent.properties?.isAliasOf) {
        continue;
      }
      candidateEntities.push({
        id: ent.id,
        type: ent.primitiveType || "GenericEntity",
        label: ent.label || ent.id,
        properties: ent.properties as any,
        state: ent.state,
        value: ent.value,
        semanticRole: ent.semanticRole || "component",
      });
    }
    for (const rel of parsedGraph.relationships.values()) {
      candidateRelationships.push({
        id: rel.id,
        source: rel.sourceEntityId,
        target: rel.targetEntityId,
        type: rel.type || "connects",
        direction: rel.properties?.directed !== false ? "forward" : "none",
        label: rel.label,
        properties: rel.properties || {},
      });
    }

    // Define action types that should not be extracted as visual node entities
    const NON_NODE_ACTION_TYPES = new Set([
      "create_tree",
      "create_graph",
      "create_array",
      "create_linked_list",
      "create_stack",
      "create_queue",
      "create_matrix",
      "create_container",
      "create_system",
      "create_timeline",
      "create_arrow",
      "connect",
      "create_relationship",
      "disconnect",
      "remove_arrow",
      "delete_arrow",
    ]);

    // Universal fallback for any action with an id not captured by scene graph
    for (const act of initialActions) {
      if ("id" in act && typeof (act as any).id === "string") {
        const actType = (act as any).type;
        const actId = (act as any).id;

        // Route relationships/arrows to candidateRelationships instead of entities
        const src = (act as any).from || (act as any).source;
        const tgt = (act as any).to || (act as any).target;
        if (
          src &&
          tgt &&
          (actType === "create_arrow" ||
            actType === "connect" ||
            actType === "create_relationship" ||
            /^arrow/i.test(actId) ||
            /^edge/i.test(actId) ||
            /^rel-/i.test(actId))
        ) {
          if (!candidateRelationships.some((r) => r.id === actId)) {
            candidateRelationships.push({
              id: actId,
              source: src,
              target: tgt,
              type: (act as any).relationType || "connects",
              direction: (act as any).directed !== false ? "forward" : "none",
              label: (act as any).label,
              properties: (act as any).properties || {},
            });
          }
          continue;
        }

        if (
          NON_NODE_ACTION_TYPES.has(actType) ||
          /^t\d+[-_]op\d+/i.test(actId) ||
          /^op-\d+/i.test(actId) ||
          /^step-\d+/i.test(actId) ||
          /^conn-/i.test(actId) ||
          /^trans-/i.test(actId) ||
          /^arrow/i.test(actId) ||
          /^edge/i.test(actId) ||
          /^rel-/i.test(actId) ||
          /^ptr-/i.test(actId) ||
          /^callout/i.test(actId) ||
          actId.toLowerCase() === "focuscomponent" ||
          actId.toLowerCase() === "activecomponents" ||
          actId.toLowerCase() === "create_arrow" ||
          actId.toLowerCase() === "root"
        ) {
          continue;
        }

        if (!candidateEntities.some((e) => e.id === actId)) {
          const label =
            ("label" in act && typeof (act as any).label === "string"
              ? (act as any).label
              : "text" in act && typeof (act as any).text === "string"
              ? (act as any).text
              : actId) || actId;
          candidateEntities.push({
            id: actId,
            type: act.type.replace("create_", ""),
            label,
            properties: (act as any).style || {},
            semanticRole: (act as any).role || "component",
          });
        }
      }
    }
  }

  // Collect all container IDs to prevent composite layout structures from leaking as visual entities
  const containerIds = new Set<string>();
  for (const act of initialActions) {
    if (
      (act as any).type &&
      (act as any).type.startsWith("create_") &&
      [
        "create_tree",
        "create_graph",
        "create_array",
        "create_linked_list",
        "create_stack",
        "create_queue",
        "create_container",
        "create_system",
        "create_timeline",
      ].includes((act as any).type) &&
      "id" in act &&
      typeof (act as any).id === "string"
    ) {
      containerIds.add((act as any).id);
    }
  }

  const filteredEntities = candidateEntities.filter(
    (e) => !containerIds.has(e.id),
  );

  if (
    filteredEntities.length === 0 &&
    executor &&
    executor.id !== "dsa:generic" &&
    executor.id !== "conceptual:generic"
  ) {
    const execInit = executor.initialize(normalizedIntent);
    for (const ent of execInit.entities.values()) {
      filteredEntities.push({ ...ent });
      candidateEntities.push({ ...ent });
    }
    for (const rel of execInit.relationships.values()) {
      candidateRelationships.push({ ...rel });
    }
  }
  if (filteredEntities.length === 0) {
    const baseElements =
      understanding.baselineElements ||
      understanding.metadata?.baselineElements ||
      (Array.isArray(understanding.inputs[0])
        ? (understanding.inputs[0] as unknown[])
        : undefined);
    if (Array.isArray(baseElements) && baseElements.length > 0) {
      const base = baseElements;
      const isLinkedList =
        !understanding.concept.toLowerCase().includes("array") &&
        !understanding.concept.toLowerCase().includes("stack") &&
        !understanding.concept.toLowerCase().includes("queue");
      const listId = "ll-main";

      let prevId: string | null = null;
      for (let i = 0; i < base.length; i++) {
        const val = base[i];
        const numVal =
          typeof val === "number"
            ? val
            : !isNaN(Number(val))
            ? Number(val)
            : val;
        const entId = `node-${val}`;
        const entObj: Entity = {
          id: entId,
          type: isLinkedList ? "LinkedListNode" : "GenericEntity",
          label: String(val),
          value: numVal,
          semanticRole:
            i === 0
              ? "head"
              : i === base.length - 1
              ? "tail"
              : "list-node",
          properties: {
            rawId: String(val),
            listId,
            containerId: listId,
            index: i,
          },
        };
        filteredEntities.push(entObj);
        candidateEntities.push(entObj);

        if (prevId) {
          const relId = `edge-${prevId}-${entId}`;
          const relObj: Relationship = {
            id: relId,
            source: prevId,
            target: entId,
            type: "next",
            direction: "forward",
            label: "next",
            properties: { directed: true },
          };
          candidateRelationships.push(relObj);
        }
        prevId = entId;
      }
    } else {
      const decomposition = decomposeConcept(prompt);
      const selection = selectVisualElementsForDecomposition(decomposition);
      const primaryDef = selection.primary.definition;
      const primaryId = "ent-1";
      const primaryEnt: Entity = {
        id: primaryId,
        type: primaryDef.type,
        label: decomposition.coreConcept || understanding.concept || primaryDef.displayName,
        properties: {
          elementType: primaryDef.type,
          category: primaryDef.category,
        },
        semanticRole: "root",
      };
      filteredEntities.push(primaryEnt);
      candidateEntities.push(primaryEnt);

      if (selection.supporting.length > 0) {
        selection.supporting.forEach((supp, idx) => {
          const suppId = `ent-${idx + 2}`;
          const suppEnt: Entity = {
            id: suppId,
            type: supp.definition.type,
            label: decomposition.entities[idx] || supp.definition.displayName,
            properties: {
              elementType: supp.definition.type,
              category: supp.definition.category,
              isSupporting: supp.definition.category === "tables",
            },
            semanticRole: supp.definition.category === "tables" ? "table" : "component",
          };
          filteredEntities.push(suppEnt);
          candidateEntities.push(suppEnt);
          candidateRelationships.push({
            id: `rel-${idx + 1}`,
            source: primaryId,
            target: suppId,
            type: "relates_to",
            direction: "forward",
            label: decomposition.relationships[idx]?.label || "supports",
            properties: {},
          });
        });
      } else {
        const concepts =
          understanding.importantConcepts.length > 1
            ? understanding.importantConcepts.slice(1)
            : [];
        for (let i = 0; i < concepts.length; i++) {
          const cName = concepts[i];
          const cId = `ent-${i + 2}`;
          const entObj: Entity = {
            id: cId,
            type: "GenericEntity",
            label: cName,
            properties: {},
            semanticRole: "component",
          };
          filteredEntities.push(entObj);
          candidateEntities.push(entObj);
          candidateRelationships.push({
            id: `rel-${i + 1}`,
            source: i === 0 ? primaryId : `ent-${i + 1}`,
            target: cId,
            type: "relates_to",
            direction: "forward",
            label: "flows_to",
            properties: {},
          });
        }
      }
    }
  }

  const problem = formalizeProblem(understanding, {
    entities: filteredEntities,
    relationships: candidateRelationships,
    objective: `Understand and verify ${understanding.concept}`,
  });

  // 3. Construct Semantic World
  const state0Entities = new Map<string, Entity>();
  filteredEntities.forEach((e) => state0Entities.set(e.id, { ...e }));
  const state0Rels = new Map<string, Relationship>();
  candidateRelationships.forEach((r) => state0Rels.set(r.id, { ...r }));

  // Baseline Guarantee: If prompt is an incremental construction from scratch
  // (e.g. "insert N elements in order"), State 0 must be genuinely empty
  const isIncrementalConstruction =
    understanding.parsedOperations.length >= 2 &&
    understanding.parsedOperations.some(
      (op) => op.op === "insert" || op.op === "add" || op.op === "push",
    );

  const specifiesExistingBase =
    /\b(into existing|given (?:a )?tree with|with nodes|with elements|starting with|already contains?)\b/i.test(
      prompt,
    ) ||
    /\b(?:into|in|from|on)\s+\[[\d\s,.-]+\]/i.test(prompt) ||
    Boolean(effectiveProposal?.entities && effectiveProposal.entities.length > 0);

  if (
    isIncrementalConstruction &&
    !specifiesExistingBase &&
    state0Entities.size >= 2
  ) {
    state0Entities.clear();
    state0Rels.clear();
    candidateEntities.length = 0;
    candidateRelationships.length = 0;
  }

  let initialRootId: string | undefined;
  for (const ent of state0Entities.values()) {
    if (ent.semanticRole === "root") {
      initialRootId = ent.id;
      break;
    }
  }

  const shortConcept =
    understanding.concept.length > 48
      ? `${understanding.concept
          .slice(0, 48)
          .replace(/\s+\S*$/, "")
          .replace(/[,;:\s]+$/, "")}...`
      : understanding.concept;

  const initialSemanticState = createSemanticState(0, "state-0", {
    name: `Overview: ${shortConcept}`,
    description:
      state0Entities.size === 0
        ? `Initial empty baseline for ${shortConcept}`
        : `Initial overview for ${shortConcept} with ${state0Entities.size} components.`,
    entities: state0Entities,
    relationships: state0Rels,
    properties: { phase: "initial", rootEntityId: initialRootId },
  });

  return {
    candidateEntities,
    candidateRelationships,
    initialActions,
    filteredEntities,
    problem,
    state0Entities,
    state0Rels,
    initialSemanticState,
  };
}
