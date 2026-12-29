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
// 17 & 18. BFS and DFS Graph Executors
// ============================================================================
export class BfsExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:bfs";
  public readonly supportedConcepts = ["bfs"];
  public canExecute(intent: NormalizedUserIntent) { return intent.concept === "bfs"; }
  public initialize(intent: NormalizedUserIntent) {
    return new GenericConceptualExecutor().initialize(intent);
  }
  public execute(state: SemanticState, op: any, ctx?: any) {
    return new GenericConceptualExecutor().execute(state, op, ctx);
  }
  public validate(state: SemanticState) { return { valid: true, checks: [], errors: [] }; }
}

export class DfsExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:dfs";
  public readonly supportedConcepts = ["dfs"];
  public canExecute(intent: NormalizedUserIntent) { return intent.concept === "dfs"; }
  public initialize(intent: NormalizedUserIntent) {
    return new GenericConceptualExecutor().initialize(intent);
  }
  public execute(state: SemanticState, op: any, ctx?: any) {
    return new GenericConceptualExecutor().execute(state, op, ctx);
  }
  public validate(state: SemanticState) { return { valid: true, checks: [], errors: [] }; }
}

// ============================================================================
// 19. Dijkstra's Algorithm Executor
// ============================================================================
export class DijkstraExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:dijkstra";
  public readonly supportedConcepts = ["dijkstra"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return intent.concept === "dijkstra";
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();

    // Canonical Dijkstra graph with 6 vertices: A (source), B, C, D, E, Z (destination)
    const nodes = ["A", "B", "C", "D", "E", "Z"];
    nodes.forEach((label, idx) => {
      const id = `node-${label}`;
      entities.set(id, {
        id,
        type: "GraphNode",
        label,
        value: idx === 0 ? 0 : undefined,
        semanticRole: idx === 0 ? "source" : idx === nodes.length - 1 ? "destination" : "node",
        properties: {
          distance: idx === 0 ? 0 : Infinity,
          visited: false,
          status: "UNVISITED",
          previous: null,
          highlight: idx === 0 ? "accent" : undefined,
        },
      });
    });

    // Edges with non-negative weights forming optimal path A -> C -> B -> D -> E -> Z (weight 12)
    const edges = [
      { from: "A", to: "B", weight: 4 },
      { from: "A", to: "C", weight: 2 },
      { from: "C", to: "B", weight: 1 },
      { from: "B", to: "D", weight: 5 },
      { from: "C", to: "D", weight: 8 },
      { from: "C", to: "E", weight: 10 },
      { from: "D", to: "E", weight: 2 },
      { from: "D", to: "Z", weight: 6 },
      { from: "E", to: "Z", weight: 2 },
    ];

    edges.forEach((e) => {
      const relId = `edge-${e.from}-${e.to}`;
      relationships.set(relId, {
        id: relId,
        source: `node-${e.from}`,
        target: `node-${e.to}`,
        type: "weighted_edge",
        direction: "forward",
        label: String(e.weight),
        properties: { weight: e.weight },
      });
    });

    // Authoritative Distance Table
    const tableHeaders = ["Node", "Distance", "Previous", "Status"];
    const tableRows = nodes.map((v, i) => [
      v,
      i === 0 ? "0" : "∞",
      "—",
      "UNVISITED",
    ]);

    entities.set("dist-table", {
      id: "dist-table",
      type: "TablePrimitive",
      label: "Distance Table",
      semanticRole: "table",
      properties: {
        tableName: "Distance Table",
        headers: tableHeaders,
        columns: tableHeaders,
        rows: tableRows,
        highlightRowIndex: 0,
        isSupporting: true,
      },
    });

    return createSemanticState(0, "state-0", {
      name: "Initial Weighted Graph (Dijkstra)",
      description: "Initialized shortest path distance table: dist[A]=0, dist[others]=∞.",
      entities,
      relationships,
      properties: { source: "node-A", target: "node-Z" },
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const affected: string[] = [];

    // Identify target node from op
    const targetKey = op.target ?? op.node ?? op.entityId ?? op.id;
    let targetNode = "node-A";
    if (typeof targetKey === "string") {
      targetNode = targetKey.startsWith("node-") ? targetKey : `node-${targetKey}`;
    }

    const ent = entities.get(targetNode);
    let calc = "";

    if (ent) {
      if (op.distance !== undefined) {
        ent.properties.distance = op.distance;
        ent.value = op.distance === Infinity ? undefined : op.distance;
        ent.label = `${ent.label.split(" ")[0]} (${op.distance === Infinity ? "∞" : op.distance})`;
      }
      if (op.previous !== undefined) {
        ent.properties.previous = op.previous;
      }
      if (op.visited !== undefined) {
        ent.properties.visited = op.visited;
        ent.properties.status = op.visited ? "VISITED" : "VISITING";
      }
      if (op.status) {
        ent.properties.status = op.status;
      }
      if (op.highlight) {
        ent.properties.highlight = op.highlight;
      }
      affected.push(targetNode);
      calc = `dist[${ent.label}] = ${ent.properties.distance}`;
    }

    // Synchronize Distance Table rows with authoritative node entity states
    const distTable = entities.get("dist-table");
    if (distTable) {
      const nodeEnts = Array.from(entities.values()).filter(
        (e) => e.type === "GraphNode" || e.semanticRole === "source" || e.semanticRole === "node" || e.semanticRole === "destination",
      );
      // Sort nodes alphabetically
      nodeEnts.sort((a, b) => (a.label || a.id).localeCompare(b.label || b.id));

      const updatedRows = nodeEnts.map((n) => {
        const rawLabel = (n.label || n.id).replace(/\s*\(.*\)/, "").replace(/^node-/, "");
        const d = n.properties.distance;
        const dStr = d === Infinity || d === undefined ? "∞" : String(d);
        const pStr = n.properties.previous || "—";
        const sStr = n.properties.status || (n.properties.visited ? "VISITED" : "UNVISITED");
        return [rawLabel, dStr, pStr, sStr];
      });

      distTable.properties.rows = updatedRows;
      const activeIdx = nodeEnts.findIndex((n) => n.id === targetNode);
      if (activeIdx >= 0) {
        distTable.properties.highlightRowIndex = activeIdx;
      }
      affected.push("dist-table");
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Relaxation Step ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || `Relaxed edges leading to ${ent?.label}.`,
      entities,
      relationships,
      properties: { ...state.properties },
    });

    const weightCheck = AlgorithmInvariants.validateDijkstraWeights(nextState.relationships);

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged: `Updated shortest path distance to ${ent?.label}.`,
      calculations: calc,
      valid: weightCheck.passed,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    const check = AlgorithmInvariants.validateDijkstraWeights(state.relationships);
    return {
      valid: check.passed,
      checks: [check],
      errors: check.passed ? [] : [check.message || "Negative edge weight found in Dijkstra graph."],
    };
  }
}

// ============================================================================
// 20. Bellman-Ford Algorithm Executor
// ============================================================================
export class BellmanFordExecutor implements AlgorithmExecutor {
  public readonly id = "dsa:bellman_ford";
  public readonly supportedConcepts = ["bellman_ford"];
  public canExecute(intent: NormalizedUserIntent) { return intent.concept === "bellman_ford"; }
  public initialize(intent: NormalizedUserIntent) { return new DijkstraExecutor().initialize(intent); }
  public execute(state: SemanticState, op: any, ctx?: any) { return new DijkstraExecutor().execute(state, op, ctx); }
  public validate(state: SemanticState) { return { valid: true, checks: [], errors: [] }; }
}

// ============================================================================
// 21. Generic Conceptual Executor (Universal Fallback)
// ============================================================================
export class GenericConceptualExecutor implements AlgorithmExecutor {
  public readonly id = "conceptual:generic";
  public readonly supportedConcepts = ["general", "systems", "physics", "architecture"];

  public canExecute(intent: NormalizedUserIntent): boolean {
    return true; // Always can execute as universal fallback
  }

  public initialize(intent: NormalizedUserIntent): SemanticState {
    const entities = new Map<string, Entity>();
    const relationships = new Map<string, Relationship>();
    return createSemanticState(0, "state-0", {
      name: "Initial Concept Baseline",
      description: `Baseline concept model for: ${intent.rawPrompt}`,
      entities,
      relationships,
      properties: {},
    });
  }

  public execute(state: SemanticState, op: any, ctx?: any): ExecutionResult {
    const { entities, relationships } = cloneEntitiesAndRels(state);
    const affected: string[] = [];
    const entId = op.id || op.entityId || `concept-${entities.size + 1}`;

    if (!entities.has(entId) && (op.type === "create_entity" || op.type === "insert")) {
      entities.set(entId, {
        id: entId,
        type: op.entityType || "GenericConcept",
        label: op.label || entId,
        value: op.value,
        semanticRole: op.role || "component",
        properties: { highlight: "accent" },
      });
      affected.push(entId);
    }

    const nextIndex = (state.index ?? 0) + 1;
    const nextState = createSemanticState(nextIndex, `state-${nextIndex}`, {
      name: ctx?.aiNarrative?.title || `Transition ${nextIndex}`,
      description: ctx?.aiNarrative?.explanation || `Evolved conceptual state.`,
      entities,
      relationships,
      properties: {},
    });

    return {
      nextState,
      operation: op,
      affectedEntities: affected,
      affectedRelationships: [],
      whatChanged: "State evolved.",
      valid: true,
    };
  }

  public validate(state: SemanticState): InvariantValidationResult {
    return { valid: true, checks: [], errors: [] };
  }
}
