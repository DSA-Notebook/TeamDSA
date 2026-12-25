/**
 * DSA Notebook — Learning Session Engine
 *
 * Pure, coordinate-independent learning session state model that pairs
 * step-by-step teaching explanations with canonical DsaNotebookState checkpoints,
 * semantic diffs ("what changed"), and safe student edit preservation.
 */

import {
  DsaStateEngine,
  DsaStateError,
  type DsaComparison,
  type DsaHighlight,
  type DsaNotebookState,
  type DsaPointer,
  type DsaStructure,
  type DsaVariable,
} from "./dsaStateModel";

export type InteractionStyle = "teach" | "practice" | "collaborate";
export type LearningStepSource = "ai" | "user";

export interface LearningStepOperation {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  summary: string;
  timestamp: number;
}

export interface LearningStepDiffItem {
  id: string;
  kind: "structure" | "pointer" | "variable" | "highlight" | "comparison";
  action: "created" | "updated" | "moved" | "removed" | "highlighted" | "compared";
  label: string;
  detail: string;
}

export interface LearningStep {
  id: string;
  index: number;
  title: string;
  explanation: string;
  source?: LearningStepSource;
  codeBlockId?: string | null;
  codeLine?: number | null;
  codeLines?: number[] | null;
  code?: string;
  codePreset?: string;
  operations: LearningStepOperation[];
  initialSnapshot: DsaNotebookState;
  currentSnapshot: DsaNotebookState;
  modifiedByUser: boolean;
  diffs: LearningStepDiffItem[];
  createdAt: number;
  updatedAt: number;
}

export interface LearningSessionState {
  id: string;
  title: string;
  topic?: string;
  mode: InteractionStyle;
  currentStepIndex: number;
  isPaused: boolean;
  steps: LearningStep[];
  createdAt: number;
  updatedAt: number;
}

export interface LearningProgressSummary {
  hasActiveSession: boolean;
  sessionId: string | null;
  title: string | null;
  mode: InteractionStyle;
  currentStepIndex: number;
  currentStepNumber: number;
  totalSteps: number;
  percentComplete: number;
  canGoPrevious: boolean;
  canGoNext: boolean;
  isPaused: boolean;
  currentStepModifiedByUser: boolean;
}

function cloneDsaState(state: DsaNotebookState): DsaNotebookState {
  return JSON.parse(JSON.stringify(state)) as DsaNotebookState;
}

function cloneLearningSession(session: LearningSessionState): LearningSessionState {
  return JSON.parse(JSON.stringify(session)) as LearningSessionState;
}

function formatPrimitive(value: unknown): string {
  if (typeof value === "string") return `"${value}"`;
  if (value === null) return "null";
  return String(value);
}

function summarizeStructure(struct: DsaStructure): string {
  switch (struct.kind) {
    case "array":
      return `Array [${struct.elements.map((el) => formatPrimitive(el.value)).join(", ")}]`;
    case "linked_list": {
      const sep = struct.doubly ? " <-> " : " -> ";
      const chain = struct.nodes.map((n) => formatPrimitive(n.value)).join(sep);
      return `${struct.doubly ? "DoublyLinkedList" : "LinkedList"} ${chain || "empty"}`;
    }
    case "stack": {
      const vals = struct.items.map((it) => formatPrimitive(it.value)).join(", ");
      const top =
        struct.items.length > 0
          ? ` (top: ${formatPrimitive(struct.items[struct.items.length - 1].value)})`
          : " (empty)";
      return `Stack [${vals}]${top}`;
    }
    case "queue": {
      const vals = struct.items.map((it) => formatPrimitive(it.value)).join(", ");
      return `Queue [${vals}]`;
    }
    case "tree": {
      const count = Object.keys(struct.nodes).length;
      const prefix = struct.variant === "bst" ? "BST" : "BinaryTree";
      return `${prefix} (${count} node${count === 1 ? "" : "s"})`;
    }
    case "graph": {
      const v = Object.keys(struct.nodes).length;
      const e = struct.edges.length;
      return `Graph (${v}V, ${e}E)`;
    }
    case "trie": {
      const n = Object.keys(struct.nodes).length;
      return `Trie (${n} node${n === 1 ? "" : "s"})`;
    }
    case "dp_table":
      return `DP Table (${struct.rows}×${struct.cols})`;
    case "hashmap":
      return `${struct.variant === "set" ? "HashSet" : "HashMap"} (${struct.entries.length})`;
    case "call_stack":
      return `Call Stack (${struct.frames.length} frame${struct.frames.length === 1 ? "" : "s"})`;
  }
}

function serializeStructureForDelta(struct: DsaStructure): Record<string, unknown> {
  switch (struct.kind) {
    case "array":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        elements: struct.elements.map((el) => ({
          elementId: el.elementId,
          index: el.index,
          value: el.value,
        })),
      };
    case "linked_list":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        doubly: struct.doubly,
        headId: struct.headId,
        tailId: struct.tailId,
        nodes: struct.nodes.map((n) => ({
          nodeId: n.nodeId,
          value: n.value,
          nextId: n.nextId,
          prevId: n.prevId ?? null,
        })),
      };
    case "stack":
    case "queue":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        capacity: struct.capacity ?? null,
        items: struct.items.map((it) => ({
          elementId: it.elementId,
          index: it.index,
          value: it.value,
        })),
      };
    case "tree":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        variant: struct.variant,
        rootId: struct.rootId,
        nodes: Object.entries(struct.nodes)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([nid, n]) => [
            nid,
            {
              nodeId: n.nodeId,
              value: n.value,
              parentId: n.parentId,
              leftId: n.leftId,
              rightId: n.rightId,
            },
          ]),
      };
    case "graph":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        directed: struct.directed,
        weighted: struct.weighted,
        nodes: Object.entries(struct.nodes)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([nid, n]) => [
            nid,
            {
              nodeId: n.nodeId,
              label: n.label,
              value: n.value ?? null,
            },
          ]),
        edges: struct.edges
          .map((e) => ({
            edgeId: e.edgeId,
            from: e.from,
            to: e.to,
            weight: e.weight ?? null,
            label: e.label ?? null,
            highlight: e.highlight ?? null,
          }))
          .sort((a, b) => a.edgeId.localeCompare(b.edgeId)),
      };
    case "trie":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        rootId: struct.rootId,
        nodes: Object.entries(struct.nodes)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([nid, n]) => [nid, { char: n.char, isEnd: n.isEnd, children: n.children }]),
      };
    case "dp_table":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        rows: struct.rows,
        cols: struct.cols,
        values: struct.cells.map((row) => row.map((c) => c.value)),
      };
    case "hashmap":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        variant: struct.variant,
        entries: struct.entries.map((e) => ({
          entryId: e.entryId,
          key: e.key,
          value: e.value,
        })),
      };
    case "call_stack":
      return {
        kind: struct.kind,
        id: struct.id,
        label: struct.label ?? null,
        frames: struct.frames.map((f) => ({
          frameId: f.frameId,
          fnName: f.fnName,
          argsSummary: f.argsSummary,
          returnValue: f.returnValue ?? null,
          status: f.status,
        })),
      };
  }
}

function stripTransientFields(state: DsaNotebookState) {
  const sortedStructureEntries = Object.entries(state.structures)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, struct]) => [id, serializeStructureForDelta(struct)]);

  const sortedPointers = Object.entries(state.pointers)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, ptr]) => [
      id,
      {
        id: ptr.id,
        name: ptr.name,
        targetStructureId: ptr.targetStructureId,
        targetElementId: ptr.targetElementId,
        targetIndex: ptr.targetIndex,
        bindingMode: ptr.bindingMode,
        placement: ptr.placement,
        color: ptr.color ?? null,
        detachedReason: ptr.detachedReason ?? null,
      },
    ]);

  const sortedVariables = Object.entries(state.variables)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, variable]) => [
      name,
      {
        id: variable.id,
        name: variable.name,
        value: variable.value,
        expression: variable.expression ?? null,
        evaluationError: variable.evaluationError ?? null,
        label: variable.label ?? null,
        highlight: variable.highlight ?? null,
      },
    ]);

  const sortedNodes = Object.entries(state.nodes ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, n]) => [
      id,
      {
        nodeId: n.nodeId,
        kind: n.kind,
        value: n.value,
        label: n.label ?? null,
        fields: n.fields ?? {},
        meta: n.meta ?? null,
      },
    ]);

  const sortedEdges = Object.entries(state.edges ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, e]) => [
      id,
      {
        edgeId: e.edgeId,
        fromNodeId: e.fromNodeId,
        toNodeId: e.toNodeId,
        directed: e.directed,
        weight: e.weight ?? null,
        label: e.label ?? null,
        highlight: e.highlight ?? null,
      },
    ]);

  const sortedHighlights = Object.entries(state.highlights)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, hl]) => [
      id,
      {
        id: hl.id,
        structureId: hl.structureId,
        elementId: hl.elementId,
        index: hl.index,
        style: hl.style,
        label: hl.label ?? null,
      },
    ]);

  const comparisons = state.comparisons.map((cmp) => ({
    operator: cmp.operator ?? null,
    relation: cmp.relation,
    result: cmp.result ?? null,
    label: cmp.label ?? null,
    summary: cmp.summary,
    left: cmp.left,
    right: cmp.right,
  }));

  return {
    structures: sortedStructureEntries,
    nodes: sortedNodes,
    edges: sortedEdges,
    pointers: sortedPointers,
    variables: sortedVariables,
    highlights: sortedHighlights,
    comparisons,
  };
}

/**
 * Checks whether two snapshots differ semantically in DSA structures, pointers,
 * variables, highlights, or comparisons. Ignores annotations, selection, and timestamps.
 */
export function hasDsaSemanticDelta(
  a: DsaNotebookState | null | undefined,
  b: DsaNotebookState | null | undefined,
): boolean {
  if (!a && !b) return false;
  if (!a || !b) return true;
  return (
    JSON.stringify(stripTransientFields(a)) !==
    JSON.stringify(stripTransientFields(b))
  );
}

/**
 * Computes human-readable semantic diffs between two canonical DSA snapshots.
 */
export function computeDsaStateDiff(
  prev: DsaNotebookState | null | undefined,
  next: DsaNotebookState,
): LearningStepDiffItem[] {
  const diffs: LearningStepDiffItem[] = [];
  const prevStructures = prev?.structures ?? {};
  const prevPointers = prev?.pointers ?? {};
  const prevVariables = prev?.variables ?? {};
  const prevHighlights = prev?.highlights ?? {};
  const prevComparisons = prev?.comparisons ?? [];

  // Structures (all 6 kinds)
  for (const [id, nextStruct] of Object.entries(next.structures)) {
    const prevStruct = prevStructures[id];
    const displayName = nextStruct.label || nextStruct.id;
    const nextSummary = summarizeStructure(nextStruct);
    if (!prevStruct) {
      diffs.push({
        id: `diff-struct-add-${id}`,
        kind: "structure",
        action: "created",
        label: `${displayName} created`,
        detail: `${displayName}: ${nextSummary}`,
      });
    } else if (
      JSON.stringify(serializeStructureForDelta(prevStruct)) !==
      JSON.stringify(serializeStructureForDelta(nextStruct))
    ) {
      const prevSummary = summarizeStructure(prevStruct);
      diffs.push({
        id: `diff-struct-upd-${id}`,
        kind: "structure",
        action: "updated",
        label: `${displayName} updated`,
        detail: `${prevSummary} → ${nextSummary}`,
      });
    }
  }
  for (const [id, prevStruct] of Object.entries(prevStructures)) {
    if (!next.structures[id]) {
      const displayName = prevStruct.label || prevStruct.id;
      diffs.push({
        id: `diff-struct-rem-${id}`,
        kind: "structure",
        action: "removed",
        label: `${displayName} removed`,
        detail: `Removed ${prevStruct.kind} ${displayName}`,
      });
    }
  }

  // Pointers
  const formatPointerTarget = (ptr: DsaPointer) =>
    ptr.targetIndex !== null
      ? `${ptr.targetIndex}`
      : ptr.targetElementId
        ? ptr.targetElementId
        : "detached";
  const formatPointerTargetDetail = (ptr: DsaPointer) =>
    ptr.targetIndex !== null
      ? `index ${ptr.targetIndex}`
      : ptr.targetElementId
        ? `node ${ptr.targetElementId}`
        : "detached";

  for (const [id, nextPtr] of Object.entries(next.pointers)) {
    const prevPtr = prevPointers[id] as DsaPointer | undefined;
    if (!prevPtr) {
      diffs.push({
        id: `diff-ptr-add-${id}`,
        kind: "pointer",
        action: "created",
        label: `Pointer ${nextPtr.name} → ${formatPointerTarget(nextPtr)}`,
        detail: `Created pointer ${nextPtr.name} at ${formatPointerTargetDetail(nextPtr)}`,
      });
    } else if (
      prevPtr.targetIndex !== nextPtr.targetIndex ||
      prevPtr.targetElementId !== nextPtr.targetElementId ||
      prevPtr.targetStructureId !== nextPtr.targetStructureId
    ) {
      diffs.push({
        id: `diff-ptr-move-${id}`,
        kind: "pointer",
        action: "moved",
        label: `${nextPtr.name}: ${formatPointerTarget(prevPtr)} → ${formatPointerTarget(nextPtr)}`,
        detail: `Moved pointer ${nextPtr.name} from ${formatPointerTargetDetail(prevPtr)} to ${formatPointerTargetDetail(nextPtr)}`,
      });
    }
  }
  for (const [id, prevPtr] of Object.entries(prevPointers)) {
    if (!next.pointers[id]) {
      diffs.push({
        id: `diff-ptr-rem-${id}`,
        kind: "pointer",
        action: "removed",
        label: `Pointer ${prevPtr.name} removed`,
        detail: `Removed pointer ${prevPtr.name}`,
      });
    }
  }

  // Variables
  for (const [name, nextVar] of Object.entries(next.variables)) {
    const prevVar = prevVariables[name] as DsaVariable | undefined;
    if (!prevVar) {
      diffs.push({
        id: `diff-var-add-${name}`,
        kind: "variable",
        action: "created",
        label: `${name} = ${formatPrimitive(nextVar.value)}`,
        detail: nextVar.expression
          ? `Initialized reactive variable ${name} = ${nextVar.expression} (${formatPrimitive(nextVar.value)})`
          : `Initialized variable ${name} = ${formatPrimitive(nextVar.value)}`,
      });
    } else if (
      prevVar.value !== nextVar.value ||
      prevVar.expression !== nextVar.expression
    ) {
      diffs.push({
        id: `diff-var-upd-${name}`,
        kind: "variable",
        action: "updated",
        label: `${name}: ${formatPrimitive(prevVar.value)} → ${formatPrimitive(nextVar.value)}`,
        detail: nextVar.expression
          ? `Updated ${name} (${nextVar.expression}): ${formatPrimitive(prevVar.value)} → ${formatPrimitive(nextVar.value)}`
          : `Updated ${name} from ${formatPrimitive(prevVar.value)} to ${formatPrimitive(nextVar.value)}`,
      });
    }
  }
  for (const name of Object.keys(prevVariables)) {
    if (!next.variables[name]) {
      diffs.push({
        id: `diff-var-rem-${name}`,
        kind: "variable",
        action: "removed",
        label: `${name} removed`,
        detail: `Removed variable ${name}`,
      });
    }
  }

  // Highlights
  const nextHighlightList = Object.values(next.highlights) as DsaHighlight[];
  const highlightKey = (h: DsaHighlight) =>
    `${h.structureId}:${h.index ?? h.elementId}:${h.style}:${h.label ?? ""}`;
  const prevHighlightKeys = new Set(
    (Object.values(prevHighlights) as DsaHighlight[]).map(highlightKey),
  );
  const newHighlights = nextHighlightList.filter(
    (h) => !prevHighlightKeys.has(highlightKey(h)),
  );
  if (newHighlights.length > 0) {
    const idxSummary = newHighlights
      .map((h) => `[${h.index !== null ? h.index : h.elementId}] (${h.style})`)
      .join(", ");
    diffs.push({
      id: `diff-hl-${next.version}`,
      kind: "highlight",
      action: "highlighted",
      label: `Highlight ${idxSummary}`,
      detail: `Highlighted ${idxSummary}`,
    });
  } else if (
    Object.keys(prevHighlights).length > 0 &&
    nextHighlightList.length === 0
  ) {
    diffs.push({
      id: `diff-hl-clear-${next.version}`,
      kind: "highlight",
      action: "removed",
      label: "Highlights cleared",
      detail: "Cleared element highlights",
    });
  }

  // Comparisons
  if (next.comparisons.length > 0) {
    const latestCmp = next.comparisons[next.comparisons.length - 1] as DsaComparison;
    const prevLatest = prevComparisons[prevComparisons.length - 1] as
      | DsaComparison
      | undefined;
    const changed =
      !prevLatest ||
      prevLatest.summary !== latestCmp.summary ||
      prevComparisons.length !== next.comparisons.length;
    if (changed) {
      diffs.push({
        id: `diff-cmp-${latestCmp.id}`,
        kind: "comparison",
        action: "compared",
        label: latestCmp.summary,
        detail: latestCmp.label
          ? `${latestCmp.label}: ${latestCmp.summary}`
          : latestCmp.summary,
      });
    }
  }

  return diffs;
}

/**
 * Applies a step snapshot onto a DsaStateEngine while preserving the active
 * whiteboard's freehand userAnnotations and current selection.
 */
export function mergeSnapshotPreservingAnnotations(
  dsaEngine: DsaStateEngine,
  snapshot: DsaNotebookState,
): DsaNotebookState {
  const liveState = dsaEngine.getSnapshot();
  const merged = cloneDsaState(snapshot);
  merged.notebookId = liveState.notebookId;
  merged.pageId = liveState.pageId;
  merged.version = liveState.version + 1;
  merged.updatedAt = Date.now();
  merged.userAnnotations = JSON.parse(
    JSON.stringify(liveState.userAnnotations),
  ) as DsaNotebookState["userAnnotations"];
  merged.selection = JSON.parse(
    JSON.stringify(liveState.selection),
  ) as DsaNotebookState["selection"];
  dsaEngine.loadSnapshot(merged);
  return dsaEngine.getSnapshot();
}

export class LearningSessionEngine {
  private session: LearningSessionState | null;
  private preferredMode: InteractionStyle;
  private idCounter = 1;

  constructor(
    initialSession: LearningSessionState | null = null,
    defaultMode: InteractionStyle = "teach",
  ) {
    this.session = initialSession ? cloneLearningSession(initialSession) : null;
    this.preferredMode = initialSession?.mode ?? defaultMode;
  }

  private nextId(prefix: string): string {
    const id = `${prefix}-${Date.now().toString(36)}-${this.idCounter}`;
    this.idCounter += 1;
    return id;
  }

  getState(): LearningSessionState | null {
    return this.session ? cloneLearningSession(this.session) : null;
  }

  loadState(nextSession: LearningSessionState | null): void {
    this.session = nextSession ? cloneLearningSession(nextSession) : null;
    if (nextSession) {
      this.preferredMode = nextSession.mode;
    }
  }

  getMode(): InteractionStyle {
    return this.session ? this.session.mode : this.preferredMode;
  }

  setMode(mode: InteractionStyle): LearningSessionState | null {
    this.preferredMode = mode;
    if (this.session) {
      this.session.mode = mode;
      this.session.updatedAt = Date.now();
    }
    return this.getState();
  }

  getCurrentStep(): LearningStep | null {
    if (!this.session) return null;
    const idx = this.session.currentStepIndex;
    if (idx < 0 || idx >= this.session.steps.length) return null;
    return JSON.parse(JSON.stringify(this.session.steps[idx])) as LearningStep;
  }

  private summarizeCheckpoint(
    snapshot: DsaNotebookState,
    diffs: LearningStepDiffItem[],
  ): string {
    if (diffs.length > 0) {
      return diffs
        .slice(0, 4)
        .map((d) => d.label)
        .join(" · ");
    }
    const ptrs = Object.values(snapshot.pointers).map((p) => {
      if (p.targetKind === "null") return `${p.name}:null`;
      if (p.detachedReason) return `${p.name}:detached`;
      if (p.targetIndex !== null) {
        return `${p.name}[${p.targetIndex}]=${formatPrimitive(p.resolvedValue)}`;
      }
      return `${p.name}=${formatPrimitive(p.resolvedValue)}`;
    });
    const vars = Object.values(snapshot.variables).map(
      (v) => `${v.name}=${v.evaluationError ? "ERR" : formatPrimitive(v.value)}`,
    );
    const combined = [...ptrs, ...vars];
    if (combined.length > 0) {
      return combined.slice(0, 5).join(", ");
    }
    return "Captured canvas checkpoint";
  }

  createSession(input: {
    id?: string;
    title: string;
    topic?: string;
    initialExplanation?: string;
    initialStepTitle?: string;
    snapshot?: DsaNotebookState;
    operations?: LearningStepOperation[];
    mode?: InteractionStyle;
    source?: LearningStepSource;
    codeBlockId?: string | null;
    codeLine?: number | null;
    codeLines?: number[] | null;
    code?: string;
    codePreset?: string;
  }): LearningSessionState {
    const title = input.title.trim();
    if (!title) {
      throw new DsaStateError("INVALID_INPUT", "Learning session title must be non-empty");
    }
    const now = Date.now();
    const mode = input.mode ?? this.preferredMode;
    this.preferredMode = mode;

    const steps: LearningStep[] = [];
    let currentStepIndex = -1;

    if (input.initialExplanation && input.snapshot) {
      const snap = cloneDsaState(input.snapshot);
      steps.push({
        id: this.nextId("step"),
        index: 0,
        title: input.initialStepTitle?.trim() || "Step 1: Setup",
        explanation: input.initialExplanation.trim(),
        source: input.source ?? "ai",
        ...(input.codeBlockId !== undefined ? { codeBlockId: input.codeBlockId } : {}),
        ...(input.codeLine !== undefined ? { codeLine: input.codeLine } : {}),
        ...(input.codeLines !== undefined ? { codeLines: input.codeLines } : {}),
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.codePreset !== undefined ? { codePreset: input.codePreset } : {}),
        operations: input.operations ? [...input.operations] : [],
        initialSnapshot: snap,
        currentSnapshot: cloneDsaState(snap),
        modifiedByUser: false,
        diffs: computeDsaStateDiff(null, snap),
        createdAt: now,
        updatedAt: now,
      });
      currentStepIndex = 0;
    }

    this.session = {
      id: input.id?.trim() || this.nextId("lesson"),
      title,
      topic: input.topic?.trim() || undefined,
      mode,
      currentStepIndex,
      isPaused: false,
      steps,
      createdAt: now,
      updatedAt: now,
    };

    return this.getState()!;
  }

  addStep(input: {
    id?: string;
    title?: string;
    explanation?: string;
    snapshot: DsaNotebookState;
    operations?: LearningStepOperation[];
    source?: LearningStepSource;
    codeBlockId?: string | null;
    codeLine?: number | null;
    codeLines?: number[] | null;
    code?: string;
    codePreset?: string;
  }): LearningStep {
    if (!this.session) {
      throw new DsaStateError(
        "NO_ACTIVE_SESSION",
        "Create a learning session before adding steps.",
      );
    }
    const source: LearningStepSource = input.source ?? "ai";
    const trimmedExplanation = input.explanation?.trim() ?? "";
    if (source !== "user" && !trimmedExplanation) {
      throw new DsaStateError("INVALID_INPUT", "Step explanation must be non-empty");
    }

    const now = Date.now();
    const nextIndex = this.session.steps.length;
    const prevStep =
      nextIndex > 0 ? this.session.steps[nextIndex - 1] : undefined;
    const snap = cloneDsaState(input.snapshot);
    const diffs = computeDsaStateDiff(prevStep?.initialSnapshot ?? null, snap);

    const step: LearningStep = {
      id: input.id?.trim() || this.nextId("step"),
      index: nextIndex,
      title: input.title?.trim() || `Step ${nextIndex + 1}`,
      explanation: trimmedExplanation || this.summarizeCheckpoint(snap, diffs),
      source,
      ...(input.codeBlockId !== undefined ? { codeBlockId: input.codeBlockId } : {}),
      ...(input.codeLine !== undefined ? { codeLine: input.codeLine } : {}),
      ...(input.codeLines !== undefined ? { codeLines: input.codeLines } : {}),
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.codePreset !== undefined ? { codePreset: input.codePreset } : {}),
      operations: input.operations ? [...input.operations] : [],
      initialSnapshot: snap,
      currentSnapshot: cloneDsaState(snap),
      modifiedByUser: false,
      diffs,
      createdAt: now,
      updatedAt: now,
    };

    this.session.steps.push(step);
    this.session.currentStepIndex = nextIndex;
    this.session.updatedAt = now;

    return JSON.parse(JSON.stringify(step)) as LearningStep;
  }

  recordCheckpoint(input: {
    snapshot: DsaNotebookState;
    title?: string;
    explanation?: string;
    operations?: LearningStepOperation[];
    codeBlockId?: string | null;
    codeLine?: number | null;
    codeLines?: number[] | null;
    code?: string;
    codePreset?: string;
    sessionTitle?: string;
  }): { session: LearningSessionState; step: LearningStep } {
    const snap = cloneDsaState(input.snapshot);
    if (!this.session) {
      this.createSession({
        title: input.sessionTitle?.trim() || "Checkpoint Timeline",
        mode: this.preferredMode,
      });
    }

    const session = this.session!;
    // In a dry-run sequence (Step 1 -> user edits canvas -> + Step),
    // syncUserModification temporarily staged those edits on the active step.
    // Restore the active step back to its original initialSnapshot before
    // appending the new checkpoint so earlier checkpoints stay uncorrupted.
    const activeIdx = session.currentStepIndex;
    if (activeIdx >= 0 && activeIdx < session.steps.length) {
      const activeStep = session.steps[activeIdx];
      if (activeStep.modifiedByUser) {
        const prevOfActive =
          activeIdx > 0 ? session.steps[activeIdx - 1] : undefined;
        activeStep.currentSnapshot = cloneDsaState(activeStep.initialSnapshot);
        activeStep.modifiedByUser = false;
        activeStep.diffs = computeDsaStateDiff(
          prevOfActive?.initialSnapshot ?? null,
          activeStep.initialSnapshot,
        );
        activeStep.updatedAt = Date.now();
      }
    }

    const step = this.addStep({
      title: input.title,
      explanation: input.explanation,
      snapshot: snap,
      operations: input.operations,
      source: "user",
      codeBlockId: input.codeBlockId,
      codeLine: input.codeLine,
      codeLines: input.codeLines,
      code: input.code,
      codePreset: input.codePreset,
    });

    return {
      session: this.getState()!,
      step,
    };
  }

  goToStep(
    stepIndex: number,
    dsaEngine: DsaStateEngine,
  ): {
    session: LearningSessionState;
    step: LearningStep;
    restoredState: DsaNotebookState;
  } {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }
    if (
      !Number.isInteger(stepIndex) ||
      stepIndex < 0 ||
      stepIndex >= this.session.steps.length
    ) {
      throw new DsaStateError(
        "INVALID_STEP_INDEX",
        `Step index ${stepIndex} is out of bounds (0..${Math.max(0, this.session.steps.length - 1)}).`,
        { stepIndex, totalSteps: this.session.steps.length },
      );
    }

    this.session.currentStepIndex = stepIndex;
    this.session.updatedAt = Date.now();
    const targetStep = this.session.steps[stepIndex];
    const restoredState = mergeSnapshotPreservingAnnotations(
      dsaEngine,
      targetStep.currentSnapshot,
    );

    return {
      session: this.getState()!,
      step: JSON.parse(JSON.stringify(targetStep)) as LearningStep,
      restoredState,
    };
  }

  nextStep(dsaEngine: DsaStateEngine) {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }
    if (this.session.steps.length === 0) {
      throw new DsaStateError("EMPTY_SESSION", "Learning session has no steps yet.");
    }
    const target = Math.min(
      this.session.currentStepIndex + 1,
      this.session.steps.length - 1,
    );
    return this.goToStep(target, dsaEngine);
  }

  previousStep(dsaEngine: DsaStateEngine) {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }
    if (this.session.steps.length === 0) {
      throw new DsaStateError("EMPTY_SESSION", "Learning session has no steps yet.");
    }
    const target = Math.max(this.session.currentStepIndex - 1, 0);
    return this.goToStep(target, dsaEngine);
  }

  replayCurrentStep(dsaEngine: DsaStateEngine) {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }
    if (
      this.session.currentStepIndex < 0 ||
      this.session.currentStepIndex >= this.session.steps.length
    ) {
      throw new DsaStateError("EMPTY_SESSION", "No step selected to replay.");
    }
    return this.goToStep(this.session.currentStepIndex, dsaEngine);
  }

  updateExplanation(input: {
    explanation?: string;
    title?: string;
    stepIndex?: number;
    codeLine?: number | null;
    codeLines?: number[] | null;
    codeBlockId?: string | null;
  }): LearningStep {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }
    const hasAnyField =
      input.explanation !== undefined ||
      input.title !== undefined ||
      input.codeLine !== undefined ||
      input.codeLines !== undefined ||
      input.codeBlockId !== undefined;
    if (!hasAnyField) {
      throw new DsaStateError(
        "INVALID_INPUT",
        "Provide at least one field to update on the step.",
      );
    }
    if (input.explanation !== undefined && !input.explanation.trim()) {
      throw new DsaStateError("INVALID_INPUT", "Explanation must be non-empty");
    }
    const targetIndex =
      input.stepIndex !== undefined
        ? input.stepIndex
        : this.session.currentStepIndex;
    if (
      !Number.isInteger(targetIndex) ||
      targetIndex < 0 ||
      targetIndex >= this.session.steps.length
    ) {
      throw new DsaStateError(
        "INVALID_STEP_INDEX",
        `Step index ${targetIndex} is invalid.`,
      );
    }
    const step = this.session.steps[targetIndex];
    if (input.explanation !== undefined) {
      step.explanation = input.explanation.trim();
    }
    if (input.title !== undefined && input.title.trim()) {
      step.title = input.title.trim();
    }
    if (input.codeLine !== undefined) {
      step.codeLine = input.codeLine;
    }
    if (input.codeLines !== undefined) {
      step.codeLines = input.codeLines;
    }
    if (input.codeBlockId !== undefined) {
      step.codeBlockId = input.codeBlockId;
    }
    step.updatedAt = Date.now();
    this.session.updatedAt = step.updatedAt;
    return JSON.parse(JSON.stringify(step)) as LearningStep;
  }

  setPaused(isPaused: boolean): LearningSessionState {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }
    this.session.isPaused = isPaused;
    this.session.updatedAt = Date.now();
    return this.getState()!;
  }

  /**
   * Saves manual student edits onto the active step's currentSnapshot so that
   * navigating Next -> Previous preserves the student's modified values, while
   * keeping initialSnapshot intact for explicit Reset Step / Reset Lesson.
   */
  syncUserModification(latestDsaState: DsaNotebookState): {
    updated: boolean;
    step: LearningStep | null;
  } {
    if (!this.session) {
      return { updated: false, step: null };
    }
    const idx = this.session.currentStepIndex;
    if (idx < 0 || idx >= this.session.steps.length) {
      return { updated: false, step: null };
    }

    const step = this.session.steps[idx];
    const snap = cloneDsaState(latestDsaState);
    const modified = hasDsaSemanticDelta(step.initialSnapshot, snap);
    const prevStep = idx > 0 ? this.session.steps[idx - 1] : undefined;

    step.currentSnapshot = snap;
    step.modifiedByUser = modified;
    step.diffs = computeDsaStateDiff(
      prevStep?.currentSnapshot ?? prevStep?.initialSnapshot ?? null,
      snap,
    );
    step.updatedAt = Date.now();
    this.session.updatedAt = step.updatedAt;

    return {
      updated: true,
      step: JSON.parse(JSON.stringify(step)) as LearningStep,
    };
  }

  resetStep(
    dsaEngine: DsaStateEngine,
    stepIndex?: number,
  ): {
    session: LearningSessionState;
    step: LearningStep;
    restoredState: DsaNotebookState;
  } {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }
    const targetIndex =
      stepIndex !== undefined ? stepIndex : this.session.currentStepIndex;
    if (
      !Number.isInteger(targetIndex) ||
      targetIndex < 0 ||
      targetIndex >= this.session.steps.length
    ) {
      throw new DsaStateError(
        "INVALID_STEP_INDEX",
        `Step index ${targetIndex} is invalid.`,
      );
    }

    const step = this.session.steps[targetIndex];
    const prevStep =
      targetIndex > 0 ? this.session.steps[targetIndex - 1] : undefined;
    step.currentSnapshot = cloneDsaState(step.initialSnapshot);
    step.modifiedByUser = false;
    step.diffs = computeDsaStateDiff(
      prevStep?.initialSnapshot ?? null,
      step.currentSnapshot,
    );
    step.updatedAt = Date.now();
    this.session.currentStepIndex = targetIndex;
    this.session.updatedAt = step.updatedAt;

    const restoredState = mergeSnapshotPreservingAnnotations(
      dsaEngine,
      step.currentSnapshot,
    );

    return {
      session: this.getState()!,
      step: JSON.parse(JSON.stringify(step)) as LearningStep,
      restoredState,
    };
  }

  resetLesson(dsaEngine: DsaStateEngine): {
    session: LearningSessionState;
    step: LearningStep | null;
    restoredState: DsaNotebookState;
  } {
    if (!this.session) {
      throw new DsaStateError("NO_ACTIVE_SESSION", "No active learning session.");
    }

    const now = Date.now();
    for (let i = 0; i < this.session.steps.length; i += 1) {
      const step = this.session.steps[i];
      const prevStep = i > 0 ? this.session.steps[i - 1] : undefined;
      step.currentSnapshot = cloneDsaState(step.initialSnapshot);
      step.modifiedByUser = false;
      step.diffs = computeDsaStateDiff(
        prevStep?.initialSnapshot ?? null,
        step.currentSnapshot,
      );
      step.updatedAt = now;
    }

    this.session.isPaused = false;
    this.session.updatedAt = now;

    if (this.session.steps.length === 0) {
      return {
        session: this.getState()!,
        step: null,
        restoredState: dsaEngine.getSnapshot(),
      };
    }

    const nav = this.goToStep(0, dsaEngine);
    return {
      session: nav.session,
      step: nav.step,
      restoredState: nav.restoredState,
    };
  }

  clearSession(): void {
    this.session = null;
  }

  getProgress(): LearningProgressSummary {
    if (!this.session) {
      return {
        hasActiveSession: false,
        sessionId: null,
        title: null,
        mode: this.preferredMode,
        currentStepIndex: -1,
        currentStepNumber: 0,
        totalSteps: 0,
        percentComplete: 0,
        canGoPrevious: false,
        canGoNext: false,
        isPaused: false,
        currentStepModifiedByUser: false,
      };
    }

    const totalSteps = this.session.steps.length;
    const currentStepIndex = this.session.currentStepIndex;
    const currentStepNumber =
      currentStepIndex >= 0 && totalSteps > 0 ? currentStepIndex + 1 : 0;
    const percentComplete =
      totalSteps > 0 && currentStepNumber > 0
        ? Math.round((currentStepNumber / totalSteps) * 100)
        : 0;
    const activeStep =
      currentStepIndex >= 0 ? this.session.steps[currentStepIndex] : null;

    return {
      hasActiveSession: true,
      sessionId: this.session.id,
      title: this.session.title,
      mode: this.session.mode,
      currentStepIndex,
      currentStepNumber,
      totalSteps,
      percentComplete,
      canGoPrevious: currentStepIndex > 0,
      canGoNext: currentStepIndex >= 0 && currentStepIndex < totalSteps - 1,
      isPaused: this.session.isPaused,
      currentStepModifiedByUser: Boolean(activeStep?.modifiedByUser),
    };
  }
}
