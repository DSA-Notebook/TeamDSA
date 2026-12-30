import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { DsaNotebookState } from "../../../server/dsa/dsaStateModel";
import type { DsaLayoutOverrides } from "../dsa-mcp/dsaCanvasRenderer";
import type { NotebookBlock } from "./notebookTypes";

export type UnifiedHistoryEntry =
  | { kind: "canvas"; timestamp: number }
  | {
      kind: "dsa";
      before: DsaNotebookState;
      after: DsaNotebookState;
      beforeLayout: DsaLayoutOverrides;
      afterLayout: DsaLayoutOverrides;
      timestamp: number;
    }
  | {
      kind: "blocks";
      before: NotebookBlock[];
      after: NotebookBlock[];
      idsKey: string;
      timestamp: number;
    }
  | {
      kind: "compound";
      canvas?: boolean;
      dsa?: {
        before: DsaNotebookState;
        after: DsaNotebookState;
        beforeLayout: DsaLayoutOverrides;
        afterLayout: DsaLayoutOverrides;
      };
      blocks?: {
        before: NotebookBlock[];
        after: NotebookBlock[];
      };
      timestamp: number;
    };

export interface CompoundHistoryRecordInput {
  canvas?: boolean;
  dsa?: DsaHistoryRecordInput;
  blocks?: {
    before: readonly NotebookBlock[];
    after: readonly NotebookBlock[];
  };
}

export interface DsaHistoryRecordInput {
  before: DsaNotebookState;
  after: DsaNotebookState;
  beforeLayout: DsaLayoutOverrides;
  afterLayout: DsaLayoutOverrides;
  fromCanvasDrag?: boolean;
}

export interface UnifiedHistoryCallbacks {
  undoCanvas: () => boolean;
  redoCanvas: () => boolean;
  applyDsa: (state: DsaNotebookState, layout: DsaLayoutOverrides) => void;
  applyBlocks: (blocks: NotebookBlock[]) => void;
  now?: () => number;
  maxEntries?: number;
}

function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export class UnifiedHistoryManager {
  private undoStack: UnifiedHistoryEntry[] = [];
  private redoStack: UnifiedHistoryEntry[] = [];
  private listeners = new Set<() => void>();
  private isApplying = false;
  private readonly maxEntries: number;
  private readonly now: () => number;

  constructor(private callbacks: UnifiedHistoryCallbacks) {
    this.maxEntries = callbacks.maxEntries ?? 60;
    this.now = callbacks.now ?? (() => Date.now());
  }

  public setCallbacks(callbacks: UnifiedHistoryCallbacks) {
    this.callbacks = callbacks;
  }

  public get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public get undoCount(): number {
    return this.undoStack.length;
  }

  public get redoCount(): number {
    return this.redoStack.length;
  }

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit() {
    this.listeners.forEach((listener) => listener());
  }

  private pushUndo(entry: UnifiedHistoryEntry) {
    this.undoStack.push(entry);
    if (this.undoStack.length > this.maxEntries) {
      this.undoStack = this.undoStack.slice(-this.maxEntries);
    }
    this.redoStack = [];
    this.emit();
  }

  public recordCanvas = (hasElementChanges: boolean) => {
    if (this.isApplying || !hasElementChanges) return;
    this.pushUndo({ kind: "canvas", timestamp: this.now() });
  };

  public recordDsa = (input: DsaHistoryRecordInput) => {
    if (this.isApplying) return;
    const timestamp = this.now();
    const entry: UnifiedHistoryEntry = {
      kind: "dsa",
      before: cloneValue(input.before),
      after: cloneValue(input.after),
      beforeLayout: cloneValue(input.beforeLayout),
      afterLayout: cloneValue(input.afterLayout),
      timestamp,
    };

    const top = this.undoStack[this.undoStack.length - 1];
    if (
      input.fromCanvasDrag &&
      top?.kind === "canvas" &&
      timestamp - top.timestamp <= 300
    ) {
      this.undoStack[this.undoStack.length - 1] = entry;
      this.redoStack = [];
      this.emit();
      return;
    }

    this.pushUndo(entry);
  };

  public recordBlocks = (
    before: readonly NotebookBlock[],
    after: readonly NotebookBlock[],
  ) => {
    if (this.isApplying) return;
    const beforeJson = JSON.stringify(before);
    const afterJson = JSON.stringify(after);
    if (beforeJson === afterJson) return;

    const timestamp = this.now();
    const beforeIds = before.map((b) => b.id).join(",");
    const afterIds = after.map((b) => b.id).join(",");
    const clonedBefore = JSON.parse(beforeJson) as NotebookBlock[];
    const clonedAfter = JSON.parse(afterJson) as NotebookBlock[];

    const top = this.undoStack[this.undoStack.length - 1];
    if (
      top?.kind === "blocks" &&
      top.idsKey === afterIds &&
      beforeIds === afterIds &&
      timestamp - top.timestamp < 600
    ) {
      top.after = clonedAfter;
      top.timestamp = timestamp;
      this.redoStack = [];
      this.emit();
      return;
    }

    this.pushUndo({
      kind: "blocks",
      before: clonedBefore,
      after: clonedAfter,
      idsKey: afterIds,
      timestamp,
    });
  };

  public recordCompound = (
    input: CompoundHistoryRecordInput,
    applyFn?: () => void,
  ) => {
    if (this.isApplying) return;
    if (!input.canvas && !input.dsa && !input.blocks) return;
    this.pushUndo({
      kind: "compound",
      canvas: input.canvas,
      dsa: input.dsa
        ? {
            before: cloneValue(input.dsa.before),
            after: cloneValue(input.dsa.after),
            beforeLayout: cloneValue(input.dsa.beforeLayout),
            afterLayout: cloneValue(input.dsa.afterLayout),
          }
        : undefined,
      blocks: input.blocks
        ? {
            before: cloneValue([...input.blocks.before]),
            after: cloneValue([...input.blocks.after]),
          }
        : undefined,
      timestamp: this.now(),
    });
    if (applyFn) {
      this.isApplying = true;
      try {
        applyFn();
      } finally {
        this.isApplying = false;
      }
    }
  };

  public undo = (): boolean => {
    if (this.isApplying || this.undoStack.length === 0) return false;
    this.isApplying = true;
    try {
      while (this.undoStack.length > 0) {
        const entry = this.undoStack.pop()!;
        if (entry.kind === "canvas") {
          const applied = this.callbacks.undoCanvas();
          if (!applied) {
            continue;
          }
          this.redoStack.push(entry);
          this.emit();
          return true;
        }
        if (entry.kind === "compound") {
          let applied = false;
          if (entry.dsa) {
            this.callbacks.applyDsa(
              cloneValue(entry.dsa.before),
              cloneValue(entry.dsa.beforeLayout),
            );
            applied = true;
          }
          if (entry.blocks) {
            this.callbacks.applyBlocks(cloneValue(entry.blocks.before));
            applied = true;
          }
          if (entry.canvas) {
            const canvasOk = this.callbacks.undoCanvas();
            applied = applied || canvasOk;
          }
          if (!applied) continue;
          this.redoStack.push(entry);
          this.emit();
          return true;
        }
        if (entry.kind === "dsa") {
          this.callbacks.applyDsa(
            cloneValue(entry.before),
            cloneValue(entry.beforeLayout),
          );
          this.redoStack.push(entry);
          this.emit();
          return true;
        }
        this.callbacks.applyBlocks(cloneValue(entry.before));
        this.redoStack.push(entry);
        this.emit();
        return true;
      }
      this.emit();
      return false;
    } finally {
      this.isApplying = false;
    }
  };

  public redo = (): boolean => {
    if (this.isApplying || this.redoStack.length === 0) return false;
    this.isApplying = true;
    try {
      while (this.redoStack.length > 0) {
        const entry = this.redoStack.pop()!;
        if (entry.kind === "canvas") {
          const applied = this.callbacks.redoCanvas();
          if (!applied) {
            continue;
          }
          this.undoStack.push(entry);
          this.emit();
          return true;
        }
        if (entry.kind === "compound") {
          let applied = false;
          if (entry.dsa) {
            this.callbacks.applyDsa(
              cloneValue(entry.dsa.after),
              cloneValue(entry.dsa.afterLayout),
            );
            applied = true;
          }
          if (entry.blocks) {
            this.callbacks.applyBlocks(cloneValue(entry.blocks.after));
            applied = true;
          }
          if (entry.canvas) {
            const canvasOk = this.callbacks.redoCanvas();
            applied = applied || canvasOk;
          }
          if (!applied) continue;
          this.undoStack.push(entry);
          this.emit();
          return true;
        }
        if (entry.kind === "dsa") {
          this.callbacks.applyDsa(
            cloneValue(entry.after),
            cloneValue(entry.afterLayout),
          );
          this.undoStack.push(entry);
          this.emit();
          return true;
        }
        this.callbacks.applyBlocks(cloneValue(entry.after));
        this.undoStack.push(entry);
        this.emit();
        return true;
      }
      this.emit();
      return false;
    } finally {
      this.isApplying = false;
    }
  };

  public clear = () => {
    if (this.undoStack.length === 0 && this.redoStack.length === 0) {
      return;
    }
    this.undoStack = [];
    this.redoStack = [];
    this.emit();
  };
}

export interface UseUnifiedHistoryOptions {
  scopeKey: string;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  applyDsa: (state: DsaNotebookState, layout: DsaLayoutOverrides) => void;
  applyBlocks: (blocks: NotebookBlock[]) => void;
}

export function useUnifiedHistory({
  scopeKey,
  excalidrawAPI,
  applyDsa,
  applyBlocks,
}: UseUnifiedHistoryOptions) {
  const apiRef = useRef(excalidrawAPI);
  apiRef.current = excalidrawAPI;
  const applyDsaRef = useRef(applyDsa);
  applyDsaRef.current = applyDsa;
  const applyBlocksRef = useRef(applyBlocks);
  applyBlocksRef.current = applyBlocks;

  const manager = useMemo(
    () =>
      new UnifiedHistoryManager({
        undoCanvas: () => apiRef.current?.history?.undo?.() ?? false,
        redoCanvas: () => apiRef.current?.history?.redo?.() ?? false,
        applyDsa: (state, layout) => applyDsaRef.current(state, layout),
        applyBlocks: (blocks) => applyBlocksRef.current(blocks),
      }),
    [],
  );

  const [flags, setFlags] = useState({ canUndo: false, canRedo: false });
  useEffect(() => {
    const sync = () => {
      setFlags((prev) =>
        prev.canUndo === manager.canUndo && prev.canRedo === manager.canRedo
          ? prev
          : { canUndo: manager.canUndo, canRedo: manager.canRedo },
      );
    };
    sync();
    return manager.subscribe(sync);
  }, [manager]);

  // Clear history when switching notebooks or pages
  const prevScopeRef = useRef(scopeKey);
  useEffect(() => {
    if (prevScopeRef.current !== scopeKey) {
      prevScopeRef.current = scopeKey;
      manager.clear();
    }
  }, [scopeKey, manager]);

  // Attach manager as Excalidraw's external history controller & record element changes
  useEffect(() => {
    if (!excalidrawAPI?.history) return;
    const isDsaOnlyDelta = (delta: {
      elements: {
        added: Record<string, unknown>;
        removed: Record<string, unknown>;
        updated: Record<string, unknown>;
      };
    }) => {
      const ids = [
        ...Object.keys(delta.elements.added),
        ...Object.keys(delta.elements.removed),
        ...Object.keys(delta.elements.updated),
      ];
      if (ids.length === 0) return false;
      const byId = new Map(
        excalidrawAPI
          .getSceneElementsIncludingDeleted()
          .map((el) => [el.id, el]),
      );
      return ids.every((id) => Boolean(byId.get(id)?.customData?.isDsaMcp));
    };
    const unsubRecord = excalidrawAPI.history.onRecord((delta) => {
      if (delta.elements.isEmpty() || isDsaOnlyDelta(delta)) return;
      manager.recordCanvas(true);
    });
    const controller = {
      canUndo: () => manager.canUndo,
      canRedo: () => manager.canRedo,
      undo: () => manager.undo(),
      redo: () => manager.redo(),
      subscribe: manager.subscribe,
      shouldRecordDelta: (delta: {
        elements: {
          added: Record<string, unknown>;
          removed: Record<string, unknown>;
          updated: Record<string, unknown>;
        };
      }) => !isDsaOnlyDelta(delta),
    };
    excalidrawAPI.history.setExternalController(controller);
    return () => {
      unsubRecord();
      excalidrawAPI.history.setExternalController(null);
    };
  }, [excalidrawAPI, manager]);

  const undo = useCallback(() => manager.undo(), [manager]);
  const redo = useCallback(() => manager.redo(), [manager]);
  const clear = useCallback(() => manager.clear(), [manager]);
  const recordDsa = useCallback(
    (input: DsaHistoryRecordInput) => manager.recordDsa(input),
    [manager],
  );
  const recordBlocks = useCallback(
    (before: readonly NotebookBlock[], after: readonly NotebookBlock[]) =>
      manager.recordBlocks(before, after),
    [manager],
  );
  const recordCompound = useCallback(
    (input: CompoundHistoryRecordInput, applyFn?: () => void) =>
      manager.recordCompound(input, applyFn),
    [manager],
  );

  return {
    subscribe: manager.subscribe,
    canUndo: flags.canUndo,
    canRedo: flags.canRedo,
    undo,
    redo,
    clear,
    recordDsa,
    recordBlocks,
    recordCompound,
  };
}
