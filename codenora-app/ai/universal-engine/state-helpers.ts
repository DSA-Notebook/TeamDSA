/**
 * Semantic State Lookup & Fingerprinting Helpers
 */

import type { Entity, SemanticState } from "../semantic-world";

// Helper to resolve entity by canonical ID or alias
export const findEntityInMap = (
  map: Map<string, Entity>,
  rawTargetId: any,
): { entity: Entity; id: string } | undefined => {
  if (rawTargetId === undefined || rawTargetId === null) {
    return undefined;
  }
  const targetId = String(rawTargetId);
  if (!targetId) {
    return undefined;
  }
  if (map.has(targetId)) {
    return { entity: map.get(targetId)!, id: targetId };
  }
  for (const [id, ent] of map.entries()) {
    if (
      ent.properties?.rawId === targetId ||
      ent.properties?.isAliasOf === targetId ||
      (ent.properties?.rawId &&
        targetId.endsWith(`-${ent.properties.rawId}`))
    ) {
      return { entity: ent, id };
    }
  }
  const lower = targetId.toLowerCase();
  for (const [id, ent] of map.entries()) {
    if (ent.label && String(ent.label).toLowerCase() === lower) {
      return { entity: ent, id };
    }
  }
  return undefined;
};

// Helper to compute quick semantic state fingerprint for state progression check
export const computeStateFingerprint = (st: SemanticState): string => {
  const entKeys = Array.from(st.entities.keys()).sort();
  const entFp = entKeys
    .map((k) => {
      const e = st.entities.get(k)!;
      const propsFp = e.properties
        ? Object.keys(e.properties)
            .sort()
            .map((pk) => `${pk}:${(e.properties as any)[pk]}`)
            .join(";")
        : "";
      return `${k}:${e.value}:${e.state || ""}:${e.label || ""}:${propsFp}`;
    })
    .join("|");
  const relKeys = Array.from(st.relationships.keys()).sort();
  const relFp = relKeys
    .map((rk) => {
      const r = st.relationships.get(rk)!;
      return `${rk}:${r.source}->${r.target}:${r.type}:${r.label || ""}`;
    })
    .join("|");
  return `${entFp}#${relFp}`;
};
