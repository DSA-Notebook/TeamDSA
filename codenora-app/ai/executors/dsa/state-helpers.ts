import type { Entity, Relationship, SemanticState } from "../../semantic-world";

// ============================================================================
// Helper: Clone State
// ============================================================================
export function cloneEntitiesAndRels(state: SemanticState): {
  entities: Map<string, Entity>;
  relationships: Map<string, Relationship>;
} {
  const entities = new Map<string, Entity>();
  for (const [id, e] of state.entities.entries()) {
    entities.set(id, { ...e, properties: { ...e.properties } });
  }
  const relationships = new Map<string, Relationship>();
  for (const [id, r] of state.relationships.entries()) {
    relationships.set(id, {
      ...r,
      properties: r.properties ? { ...r.properties } : undefined,
    });
  }
  return { entities, relationships };
}
