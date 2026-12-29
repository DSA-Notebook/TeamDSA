/**
 * Visual Teaching DSL Validator — Reference Validation, Sorting & Repair
 */

/**
 * Validates that an individual action's referenced targets (from, to, target, relativeTo)
 * resolve to known IDs (either from prior canvas elements or creation actions in the batch).
 */
export function validateSingleActionReferences(
  action: Record<string, unknown>,
  index: number,
  knownIds: Set<string>,
): string[] {
  const errors: string[] = [];
  const prefix = `Action ${index} (${action.type})`;
  const knownList = Array.from(knownIds).sort().join(", ");

  if (action.type === "create_arrow") {
    if (typeof action.from === "string" && !knownIds.has(action.from)) {
      errors.push(
        `${prefix} references unknown source '${action.from}'. Known IDs: [${knownList}].`,
      );
    }
    if (typeof action.to === "string" && !knownIds.has(action.to)) {
      errors.push(
        `${prefix} references unknown target '${action.to}'. Known IDs: [${knownList}].`,
      );
    }
  }

  if (action.type === "annotate_pointer") {
    if (typeof action.target === "string" && !knownIds.has(action.target)) {
      errors.push(
        `${prefix} references unknown target '${action.target}'. Known IDs: [${knownList}].`,
      );
    }
  }

  if (
    ["highlight", "delete", "move", "resize"].includes(action.type as string)
  ) {
    if (typeof action.target === "string" && !knownIds.has(action.target)) {
      const actType = action.type as string;
      const capitalized = actType.charAt(0).toUpperCase() + actType.slice(1);
      errors.push(
        `${capitalized} target '${action.target}' does not exist in visual actions or canvas. Known IDs: [${knownList}].`,
      );
    }
  }

  if (
    action.position &&
    typeof action.position === "object" &&
    "relativeTo" in (action.position as Record<string, unknown>)
  ) {
    const rel = (action.position as Record<string, unknown>).relativeTo;
    if (typeof rel === "string" && !knownIds.has(rel)) {
      errors.push(
        `${prefix} references unknown relativeTo anchor '${rel}'. Known IDs: [${knownList}].`,
      );
    }
  }

  return errors;
}

/**
 * Validates that all referenced targets in an array of actions resolve to known IDs.
 */
export function validateActionReferences<T = Record<string, unknown>>(
  actions: T[],
  existingIds: string[] = [],
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const knownIds = new Set<string>(existingIds);

  for (const act of actions) {
    const a = act as Record<string, unknown>;
    const id = a.id;
    if (typeof id === "string") {
      knownIds.add(id);
    }
    // Expand compound element IDs so downstream actions can reference them
    if (
      a.type === "create_array" &&
      typeof id === "string" &&
      Array.isArray(a.elements)
    ) {
      for (let i = 0; i < (a.elements as unknown[]).length; i++) {
        knownIds.add(`${id}-${i}`);
      }
    } else if (
      a.type === "create_linked_list" &&
      typeof id === "string" &&
      Array.isArray(a.elements)
    ) {
      for (let i = 0; i < (a.elements as unknown[]).length; i++) {
        const el = (a.elements as any)[i];
        knownIds.add(`${id}-${i}`);
        if (el && typeof el === "object" && el.id) {
          knownIds.add(`${id}-${el.id}`);
        }
      }
      knownIds.add(`${id}-null`);
    } else if (
      a.type === "create_stack" &&
      typeof id === "string" &&
      Array.isArray(a.elements)
    ) {
      for (let i = 0; i < (a.elements as unknown[]).length; i++) {
        knownIds.add(`${id}-${i}`);
      }
    } else if (
      a.type === "create_tree" &&
      typeof id === "string" &&
      Array.isArray(a.nodes)
    ) {
      for (const node of a.nodes as Record<string, unknown>[]) {
        if (typeof node.id === "string") {
          knownIds.add(`${id}-${node.id}`);
        }
      }
    } else if (
      a.type === "create_graph" &&
      typeof id === "string" &&
      Array.isArray(a.nodes)
    ) {
      for (const node of a.nodes as Record<string, unknown>[]) {
        if (typeof node.id === "string") {
          knownIds.add(`${id}-${node.id}`);
        }
      }
      if (Array.isArray(a.edges)) {
        for (const edge of a.edges as Record<string, unknown>[]) {
          if (typeof edge.from === "string" && typeof edge.to === "string") {
            knownIds.add(`${id}-edge-${edge.from}-${edge.to}`);
          }
        }
      }
    } else if (
      a.type === "create_matrix" &&
      typeof id === "string" &&
      Array.isArray(a.rows)
    ) {
      const rows = a.rows as unknown[][];
      for (let r = 0; r < rows.length; r++) {
        if (Array.isArray(rows[r])) {
          for (let c = 0; c < rows[r].length; c++) {
            knownIds.add(`${id}-${r}-${c}`);
          }
        }
      }
    }
  }

  actions.forEach((act, idx) => {
    if (act && typeof act === "object") {
      const errs = validateSingleActionReferences(
        act as Record<string, unknown>,
        idx,
        knownIds,
      );
      errors.push(...errs);
    }
  });

  return { valid: errors.length === 0, errors };
}

/**
 * Topologically sorts VisualActions into a valid dependency execution order:
 * 1. Creation actions with independent / anchor positioning
 * 2. Creation actions with relative positioning (topologically ordered)
 * 3. Arrow connections (which depend on created elements)
 * 4. Highlights, moves, resizes (which depend on created elements)
 * 5. Deletions
 */
export function sortActionsByDependency<T = Record<string, unknown>>(
  actions: T[],
): T[] {
  const creations: T[] = [];
  const arrows: T[] = [];
  const overlays: T[] = [];
  const deletions: T[] = [];

  for (const item of actions) {
    const act = item as Record<string, unknown>;
    if (act.type === "create_arrow") {
      arrows.push(item);
    } else if (act.type === "delete") {
      deletions.push(item);
    } else if (["highlight", "move", "resize"].includes(act.type as string)) {
      overlays.push(item);
    } else {
      creations.push(item);
    }
  }

  // Topologically sort creation actions based on position.relativeTo
  const sortedCreations: T[] = [];
  const createdIds = new Set<string>();

  // Pass 1: Creations with no relativeTo anchor come first
  const pendingRelative: T[] = [];
  for (const item of creations) {
    const act = item as Record<string, unknown>;
    const id = act.id as string | undefined;
    const rel = (act.position as Record<string, unknown> | undefined)
      ?.relativeTo as string | undefined;

    if (!rel) {
      sortedCreations.push(item);
      if (id) {
        createdIds.add(id);
      }
    } else {
      pendingRelative.push(item);
    }
  }

  // Pass 2: Iteratively resolve relative creations as their anchors become available
  let maxPasses = pendingRelative.length + 2;
  while (pendingRelative.length > 0 && maxPasses-- > 0) {
    let progressed = false;
    for (let i = pendingRelative.length - 1; i >= 0; i--) {
      const item = pendingRelative[i];
      const act = item as Record<string, unknown>;
      const id = act.id as string | undefined;
      const rel = (act.position as Record<string, unknown> | undefined)
        ?.relativeTo as string | undefined;

      if (rel && createdIds.has(rel)) {
        sortedCreations.push(item);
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
 * Repairs dangling references using semantic aliases and topologically sorts actions by dependency.
 * Returns the repaired, ordered array of actions.
 */
export function repairOrReorderActions<T = Record<string, unknown>>(
  actions: T[],
  existingIds: string[] = [],
): T[] {
  return repairOrReorderActionsDetails(actions, existingIds).actions;
}

/**
 * Normalizes and repairs action targets using semantic aliases (labels, roles)
 * when an exact DSL ID has a known semantic counterpart. Returns detailed repair metadata.
 */
export function repairOrReorderActionsDetails<T = Record<string, unknown>>(
  actions: T[],
  existingIds: string[] = [],
): { actions: T[]; repaired: boolean; warnings: string[] } {
  const warnings: string[] = [];
  let repaired = false;

  const allKnownIds = new Set<string>(existingIds);
  const aliasToId = new Map<string, string>();

  // Seed aliases from existing IDs
  for (const id of existingIds) {
    allKnownIds.add(id);
    aliasToId.set(id.toLowerCase(), id);
  }

  // Pass 1: Index all creations in this batch and build semantic aliases
  for (const item of actions) {
    const act = item as Record<string, unknown>;
    const id = act.id as string | undefined;
    if (id) {
      allKnownIds.add(id);
      aliasToId.set(id.toLowerCase(), id);

      // Expand compound element IDs so downstream actions can reference them
      if (act.type === "create_array" && Array.isArray(act.elements)) {
        for (let i = 0; i < (act.elements as unknown[]).length; i++) {
          const elemId = `${id}-${i}`;
          allKnownIds.add(elemId);
          aliasToId.set(elemId.toLowerCase(), elemId);
        }
      } else if (
        act.type === "create_linked_list" &&
        Array.isArray(act.elements)
      ) {
        for (let i = 0; i < (act.elements as unknown[]).length; i++) {
          const el = (act.elements as any)[i];
          const elemId = `${id}-${i}`;
          allKnownIds.add(elemId);
          aliasToId.set(elemId.toLowerCase(), elemId);
          if (el && typeof el === "object" && el.id) {
            const rawElemId = `${id}-${el.id}`;
            allKnownIds.add(rawElemId);
            aliasToId.set(rawElemId.toLowerCase(), elemId);
          }
        }
        const nullId = `${id}-null`;
        allKnownIds.add(nullId);
        aliasToId.set(nullId.toLowerCase(), nullId);
      } else if (act.type === "create_stack" && Array.isArray(act.elements)) {
        for (let i = 0; i < (act.elements as unknown[]).length; i++) {
          const elemId = `${id}-${i}`;
          allKnownIds.add(elemId);
          aliasToId.set(elemId.toLowerCase(), elemId);
        }
      } else if (act.type === "create_tree" && Array.isArray(act.nodes)) {
        for (const node of act.nodes as Record<string, unknown>[]) {
          if (typeof node.id === "string") {
            const elemId = `${id}-${node.id}`;
            allKnownIds.add(elemId);
            aliasToId.set(elemId.toLowerCase(), elemId);

            // Map node semantic values
            const label = (node.label ?? node.value) as string | undefined;
            if (typeof label === "string" && label.trim().length > 0) {
              aliasToId.set(label.trim().toLowerCase(), elemId);
            }
          }
        }
      } else if (act.type === "create_graph" && Array.isArray(act.nodes)) {
        for (const node of act.nodes as Record<string, unknown>[]) {
          if (typeof node.id === "string") {
            const elemId = `${id}-${node.id}`;
            allKnownIds.add(elemId);
            aliasToId.set(elemId.toLowerCase(), elemId);

            const label = (node.label ?? node.value) as string | undefined;
            if (typeof label === "string" && label.trim().length > 0) {
              aliasToId.set(label.trim().toLowerCase(), elemId);
            }
          }
        }
        if (Array.isArray(act.edges)) {
          for (const edge of act.edges as Record<string, unknown>[]) {
            if (typeof edge.from === "string" && typeof edge.to === "string") {
              const edgeId = `${id}-edge-${edge.from}-${edge.to}`;
              allKnownIds.add(edgeId);
              aliasToId.set(edgeId.toLowerCase(), edgeId);
            }
          }
        }
      } else if (act.type === "create_matrix" && Array.isArray(act.rows)) {
        const rows = act.rows as unknown[][];
        for (let r = 0; r < rows.length; r++) {
          if (Array.isArray(rows[r])) {
            for (let c = 0; c < rows[r].length; c++) {
              const cellId = `${id}-${r}-${c}`;
              allKnownIds.add(cellId);
              aliasToId.set(cellId.toLowerCase(), cellId);
            }
          }
        }
      }

      // Map text label or number
      const label = (act.label ?? act.text) as string | undefined;
      if (typeof label === "string" && label.trim().length > 0) {
        const clean = label.trim().toLowerCase();
        aliasToId.set(clean, id);
        // Extract numbers e.g. "30 [MID]" -> "30"
        const numMatch = clean.match(/^\d+/);
        if (numMatch) {
          aliasToId.set(numMatch[0], id);
          aliasToId.set(`arr-${numMatch[0]}`, id);
          aliasToId.set(`array-${numMatch[0]}`, id);
        }
      }

      // Map role if present
      const role = act.role as string | undefined;
      if (typeof role === "string") {
        aliasToId.set(role.toLowerCase(), id);
      }
    }
  }

  // Pass 2: Repair dangling targets if a clear semantic alias exists
  const repairedActions: T[] = actions.map((item) => {
    const act = { ...(item as Record<string, unknown>) };

    const resolveAlias = (target: string): string | null => {
      if (allKnownIds.has(target)) {
        return target;
      }
      const lower = target.toLowerCase();
      if (aliasToId.has(lower)) {
        return aliasToId.get(lower)!;
      }
      // Check number suffix e.g. "arr-30" -> alias for "30"
      const numMatch = lower.match(/\d+$/);
      if (numMatch && aliasToId.has(numMatch[0])) {
        return aliasToId.get(numMatch[0])!;
      }
      return null;
    };

    if (act.type === "annotate_pointer" && typeof act.target === "string") {
      const resolved = resolveAlias(act.target);
      if (resolved && resolved !== act.target) {
        warnings.push(
          `Repaired annotate_pointer target from '${act.target}' to '${resolved}'.`,
        );
        repaired = true;
        act.target = resolved;
      }
    }

    if (
      ["highlight", "delete", "move", "resize"].includes(act.type as string) &&
      typeof act.target === "string"
    ) {
      const resolved = resolveAlias(act.target);
      if (resolved && resolved !== act.target) {
        warnings.push(
          `Repaired ${act.type} target from '${act.target}' to resolved ID '${resolved}'.`,
        );
        repaired = true;
        act.target = resolved;
      }
    }

    if (act.type === "create_arrow") {
      if (typeof act.from === "string") {
        const resolvedFrom = resolveAlias(act.from);
        if (resolvedFrom && resolvedFrom !== act.from) {
          warnings.push(
            `Repaired arrow source from '${act.from}' to resolved ID '${resolvedFrom}'.`,
          );
          repaired = true;
          act.from = resolvedFrom;
        }
      }
      if (typeof act.to === "string") {
        const resolvedTo = resolveAlias(act.to);
        if (resolvedTo && resolvedTo !== act.to) {
          warnings.push(
            `Repaired arrow target from '${act.to}' to resolved ID '${resolvedTo}'.`,
          );
          repaired = true;
          act.to = resolvedTo;
        }
      }
    }

    return act as T;
  });

  // Sort by dependency
  const sorted = sortActionsByDependency(repairedActions);

  return { actions: sorted, repaired, warnings };
}
