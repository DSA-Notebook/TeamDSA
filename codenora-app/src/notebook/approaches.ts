import type { NotebookPageRecord as Page } from "../platform/storage/notebookStore";
import {
  zeroOps,
  type DsaNotebookState as State,
} from "../../../server/dsa/dsaStateModel";
import type {
  NotebookBlock,
  ProblemBlock,
  SectionBlock,
} from "./notebookTypes";
import { inside, type Bounds } from "../../../server/dsa/workspaceLayout";

export function problemOf(page?: Page) {
  return page?.notebookBlocks?.find(
    (b): b is ProblemBlock =>
      b.kind === "problem" &&
      (!page.sharedProblemId || page.sharedProblemId === b.id),
  );
}
export function syncProblem(pages: Page[], active: string) {
  const source = pages.find((p) => p.id === active);
  const problem = problemOf(source);
  if (!problem || !source?.problemGroupId) return pages;
  const comparison = source.notebookBlocks?.find(
    (b) => b.kind === "comparison",
  );
  return pages.map((p) => {
    if (p.id === active || p.problemGroupId !== source.problemGroupId) return p;
    const local = problemOf(p);
    if (!local) return p;
    // Text is shared. Position and revision visibility belong to the page.
    return {
      ...p,
      notebookBlocks: p.notebookBlocks?.map((b) =>
        b.kind === "comparison" &&
        comparison?.kind === "comparison" &&
        comparison.ideas
          ? { ...b, ideas: comparison.ideas }
          : b !== local
          ? b
          : {
              ...b,
              title: problem.title,
              statement: problem.statement,
              examples: problem.examples,
              constraints: problem.constraints,
              tags: problem.tags,
              difficulty: problem.difficulty,
              sourceUrl: problem.sourceUrl,
              status: problem.status,
              updatedAt: problem.updatedAt,
            },
      ),
    };
  });
}
export function firstInput(page: Page, live?: State | null) {
  const initial =
    (page.problemGroupId ? page.initialInput : undefined) ??
    page.learningSession?.steps[0]?.initialSnapshot ??
    page.initialInput ??
    live ??
    page.dsaState;
  if (!initial) return;
  return {
    ...initial,
    highlights: {},
    comparisons: [],
    userAnnotations: [],
    selection: { elementIds: [], dsaTargets: [] },
    ops: { ...zeroOps },
  };
}
export function captureInput(previous: State | undefined, next: State) {
  if (
    !Object.keys(next.structures).length &&
    !Object.keys(next.nodes).length &&
    !Object.keys(next.variables).length
  )
    return previous;
  if (!previous) return next;
  // During setup retain each input as it was first created, before dry-run writes.
  return {
    ...previous,
    structures: { ...next.structures, ...previous.structures },
    nodes: { ...next.nodes, ...previous.nodes },
    edges: { ...next.edges, ...previous.edges },
    variables: { ...next.variables, ...previous.variables },
    pointers: { ...next.pointers, ...previous.pointers },
    windows: { ...next.windows, ...previous.windows },
  };
}

export function resetRegion(
  current: State,
  initial: State,
  section: SectionBlock,
  elements: readonly (Bounds & { customData?: Record<string, unknown> })[],
) {
  const selected = new Set<string>();
  for (const el of elements) {
    if (!inside(el, section)) continue;
    for (const key of [
      "dsaStructureId",
      "dsaVariableName",
      "dsaNodeId",
      "dsaPointerId",
    ]) {
      const id = el.customData?.[key];
      if (typeof id === "string") selected.add(key + ":" + id);
    }
  }
  const structures = { ...current.structures },
    variables = { ...current.variables },
    nodes = { ...current.nodes },
    pointers = { ...current.pointers };
  const ids = new Set<string>();
  let changed = false;
  for (const id of Object.keys(structures))
    if (selected.has("dsaStructureId:" + id) && initial.structures[id]) {
      structures[id] = initial.structures[id];
      ids.add(id);
      changed = true;
    }
  for (const name of Object.keys(variables))
    if (selected.has("dsaVariableName:" + name) && initial.variables[name]) {
      variables[name] = initial.variables[name];
      changed = true;
    }
  for (const id of Object.keys(nodes))
    if (selected.has("dsaNodeId:" + id) && initial.nodes[id]) {
      nodes[id] = { ...initial.nodes[id], x: nodes[id].x, y: nodes[id].y };
      changed = true;
    }
  for (const [id, p] of Object.entries(pointers))
    if (
      (ids.has(p.targetStructureId) || selected.has("dsaPointerId:" + id)) &&
      initial.pointers[id]
    ) {
      pointers[id] = initial.pointers[id];
      changed = true;
    }
  if (!changed) return;
  const highlights = Object.fromEntries(
    Object.entries(current.highlights).filter(
      ([, h]) => !ids.has(h.structureId),
    ),
  );
  return {
    ...current,
    structures,
    variables,
    nodes,
    pointers,
    highlights,
    version: current.version + 1,
    updatedAt: Date.now(),
  };
}
