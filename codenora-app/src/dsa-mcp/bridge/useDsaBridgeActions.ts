import { useCallback, type Dispatch, type SetStateAction } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import type { DsaNotebookState } from "../../../../server/dsa/dsaStateModel";
import type { LearningSessionState } from "../../../../server/dsa/learningSessionModel";
import type { NotebookBlock } from "../../../../server/dsa/notebookBlockModel";
import {
  computeStructureOrigins,
  variableLayoutKey,
  type DsaLayoutOverrides,
} from "../dsaCanvasRenderer";
import {
  runLocalDsaTool,
  type BridgeCoreCallbacks,
  type BridgeRefs,
  type DsaActionResult,
  type LearningNavigationAction,
  type RecordCheckpointInput,
  type UpdateCheckpointStepInput,
} from "./types";

export interface UseDsaBridgeActionsParams {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  refs: BridgeRefs;
  callbacks: BridgeCoreCallbacks;
  convertClientToScenePoint: (
    clientX: number,
    clientY: number,
  ) => { x: number; y: number } | null;
  clearSelection: () => void;
  setLearningSession: Dispatch<SetStateAction<LearningSessionState | null>>;
}

export function useDsaBridgeActions({
  excalidrawAPI,
  refs,
  callbacks,
  convertClientToScenePoint,
  clearSelection,
  setLearningSession,
}: UseDsaBridgeActionsParams) {
  const {
    wsRef,
    localDsaEngineRef,
    localLearningEngineRef,
    undoStackRef,
    redoStackRef,
    layoutOverridesRef,
    scopeMetaRef,
    onHistoryRecordRef,
  } = refs;
  const { recordToolActivity, syncHistoryFlags, applyRemoteState } = callbacks;

  const executeDsaAction = useCallback(
    (
      toolName: string,
      args: Record<string, unknown>,
      dropClientPoint?: { clientX: number; clientY: number },
    ): DsaActionResult => {
      const normalizedArgs = { ...args };
      const preSnapshot = localDsaEngineRef.current.getSnapshot();
      const preLayout = JSON.parse(
        JSON.stringify(layoutOverridesRef.current),
      ) as DsaLayoutOverrides;

      if (
        (toolName === "duplicate_array" && typeof normalizedArgs.arrayId === "string") ||
        (toolName === "duplicate_structure" &&
          typeof normalizedArgs.structureId === "string")
      ) {
        const sourceId = String(
          toolName === "duplicate_array"
            ? normalizedArgs.arrayId
            : normalizedArgs.structureId,
        );
        const origPos = layoutOverridesRef.current[sourceId];
        const copyId =
          typeof normalizedArgs.newId === "string" &&
          normalizedArgs.newId.trim().length > 0
            ? normalizedArgs.newId.trim()
            : `${sourceId}_copy_${Object.keys(preSnapshot.structures).length + 1}`;
        normalizedArgs.newId = copyId;
        if (origPos) {
          layoutOverridesRef.current[copyId] = {
            originX: origPos.originX,
            originY: origPos.originY + 220,
          };
        }
      }

      if (dropClientPoint) {
        const scenePt = convertClientToScenePoint(
          dropClientPoint.clientX,
          dropClientPoint.clientY,
        );
        if (scenePt) {
          const createPrefixMap: Record<string, string> = {
            create_array: "arr",
            create_linked_list: "ll",
            create_stack: "stack",
            create_queue: "queue",
            create_tree: "tree",
            create_graph: "graph",
            create_trie: "trie",
            create_dp_table: "dp",
            create_hashmap: "map",
            create_call_stack: "cs",
          };
          const prefix = createPrefixMap[toolName];
          if (toolName === "create_node") {
            normalizedArgs.x = Math.max(40, scenePt.x - 44);
            normalizedArgs.y = Math.max(80, scenePt.y - 28);
          } else if (toolName === "assemble_structure") {
            normalizedArgs.originX = Math.max(40, scenePt.x - 100);
            normalizedArgs.originY = Math.max(80, scenePt.y - 36);
          } else if (prefix) {
            const existingCount = Object.keys(preSnapshot.structures).length;
            const resolvedId =
              typeof normalizedArgs.id === "string" &&
              normalizedArgs.id.trim().length > 0
                ? normalizedArgs.id.trim()
                : `${prefix}_${existingCount + 1}`;
            normalizedArgs.id = resolvedId;
            layoutOverridesRef.current[resolvedId] = {
              originX: Math.max(40, scenePt.x - 120),
              originY: Math.max(80, scenePt.y - 36),
            };
          } else if (toolName === "create_variable") {
            const varName =
              typeof normalizedArgs.name === "string"
                ? normalizedArgs.name.trim()
                : "";
            if (varName) {
              layoutOverridesRef.current[variableLayoutKey(varName)] = {
                originX: Math.max(40, scenePt.x - 80),
                originY: Math.max(80, scenePt.y - 24),
              };
            }
          }
        }
      }

      if (excalidrawAPI && !dropClientPoint && toolName === "assemble_structure") {
        const bottom = excalidrawAPI.getSceneElements().reduce(
          (y, el) => Math.max(y, el.y + el.height), 0,
        );
        if (bottom) normalizedArgs.originY ??= bottom + 104;
      }

      try {
        if (toolName === "load_pattern") {
          layoutOverridesRef.current = {};
        }
        if (toolName === "duplicate_bundle") {
          const origins = computeStructureOrigins(preSnapshot, layoutOverridesRef.current);
          normalizedArgs.copies = (args.copies as Array<{structureId: string; newId: string}>).map(copy => {
            const origin = origins.get(copy.structureId)!;
            return {...copy, originX: origin.originX + Number(args.dx), originY: origin.originY};
          });
        }
        runLocalDsaTool(localDsaEngineRef.current, toolName, normalizedArgs);
        if (toolName === "rename_variable") {
          const oldName = String(normalizedArgs.oldName ?? "").trim();
          const newName = String(normalizedArgs.newName ?? "").trim();
          if (oldName && newName && oldName !== newName) {
            const oldKey = variableLayoutKey(oldName);
            const newKey = variableLayoutKey(newName);
            if (layoutOverridesRef.current[oldKey]) {
              layoutOverridesRef.current[newKey] =
                layoutOverridesRef.current[oldKey];
              delete layoutOverridesRef.current[oldKey];
            }
          }
        } else if (toolName === "remove_variable") {
          const name = String(normalizedArgs.name ?? "").trim();
          if (name) {
            delete layoutOverridesRef.current[variableLayoutKey(name)];
          }
        }
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }

      undoStackRef.current = [...undoStackRef.current.slice(-49), preSnapshot];
      redoStackRef.current = [];
      syncHistoryFlags();

      const nextState = localDsaEngineRef.current.getSnapshot();
      onHistoryRecordRef.current?.({
        before: preSnapshot,
        after: nextState,
        beforeLayout: preLayout,
        afterLayout: JSON.parse(
          JSON.stringify(layoutOverridesRef.current),
        ) as DsaLayoutOverrides,
      });
      localLearningEngineRef.current.syncUserModification(nextState);
      const nextSession = localLearningEngineRef.current.getState();
      recordToolActivity({ tool: toolName, timestamp: Date.now() });
      applyRemoteState(nextState, nextSession);

      if (excalidrawAPI && !dropClientPoint &&
          (toolName.startsWith("create_") || toolName === "assemble_structure")) {
        const inserted = excalidrawAPI.getSceneElements().filter(el => {
          const id = el.customData?.dsaStructureId as string | undefined;
          const node = el.customData?.dsaNodeId as string | undefined;
          return (id && nextState.structures[id] && !preSnapshot.structures[id]) ||
            (node && nextState.nodes[node] && !preSnapshot.nodes[node]);
        });
        const view = excalidrawAPI.getAppState();
        if (inserted.some(el =>
          (el.y + el.height + view.scrollY) * view.zoom.value > view.height - 110 ||
          (el.y + view.scrollY) * view.zoom.value < 72 ||
          (el.x + el.width + view.scrollX) * view.zoom.value > view.width - 60 ||
          (el.x + view.scrollX) * view.zoom.value < 12
        )) {
          excalidrawAPI.setViewport({
            target: inserted, fit: "scale-down",
            offsets: { top: 72, bottom: 110, left: 12, right: 60 },
          });
        }
      }

      if (
        toolName === "remove_array" ||
        toolName === "remove_structure" ||
        toolName === "remove_node" ||
        toolName === "disconnect_nodes" ||
        toolName === "remove_pointer" ||
        toolName === "remove_variable"
      ) {
        clearSelection();
      }

      const ws = wsRef.current;
      if (ws && ws.readyState === 1) {
        ws.send(
          JSON.stringify({
            type: "dsa_user_action",
            toolName,
            args: normalizedArgs,
          }),
        );
      }

      return { ok: true };
    },
    [
      applyRemoteState,
      clearSelection,
      excalidrawAPI,
      convertClientToScenePoint,
      recordToolActivity,
      syncHistoryFlags,
    ],
  );

  const undoDsa = useCallback((): boolean => {
    const prevSnap = undoStackRef.current.pop();
    if (!prevSnap) {
      syncHistoryFlags();
      return false;
    }
    const currentSnap = localDsaEngineRef.current.getSnapshot();
    redoStackRef.current.push(currentSnap);
    syncHistoryFlags();

    localDsaEngineRef.current.loadSnapshot(prevSnap);
    localLearningEngineRef.current.syncUserModification(prevSnap);
    recordToolActivity({ tool: "undo_dsa", timestamp: Date.now() });
    applyRemoteState(prevSnap, localLearningEngineRef.current.getState());

    const ws = wsRef.current;
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: "dsa_restore_state", state: prevSnap }));
    }
    return true;
  }, [applyRemoteState, recordToolActivity, syncHistoryFlags]);

  const redoDsa = useCallback((): boolean => {
    const nextSnap = redoStackRef.current.pop();
    if (!nextSnap) {
      syncHistoryFlags();
      return false;
    }
    const currentSnap = localDsaEngineRef.current.getSnapshot();
    undoStackRef.current.push(currentSnap);
    syncHistoryFlags();

    localDsaEngineRef.current.loadSnapshot(nextSnap);
    localLearningEngineRef.current.syncUserModification(nextSnap);
    recordToolActivity({ tool: "redo_dsa", timestamp: Date.now() });
    applyRemoteState(nextSnap, localLearningEngineRef.current.getState());

    const ws = wsRef.current;
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: "dsa_restore_state", state: nextSnap }));
    }
    return true;
  }, [applyRemoteState, recordToolActivity, syncHistoryFlags]);

  const restoreDsaSnapshot = useCallback(
    (snapshot: DsaNotebookState) => {
      const scope = scopeMetaRef.current;
      if (snapshot.pageId !== scope.pageId || snapshot.notebookId !== scope.notebookId) return;
      const currentSnap = localDsaEngineRef.current.getSnapshot();
      const preLayout = JSON.parse(
        JSON.stringify(layoutOverridesRef.current),
      ) as DsaLayoutOverrides;
      undoStackRef.current = [...undoStackRef.current.slice(-49), currentSnap];
      redoStackRef.current = [];
      syncHistoryFlags();
      onHistoryRecordRef.current?.({
        before: currentSnap,
        after: snapshot,
        beforeLayout: preLayout,
        afterLayout: preLayout,
      });

      localDsaEngineRef.current.loadSnapshot(snapshot);
      localLearningEngineRef.current.syncUserModification(snapshot);
      recordToolActivity({ tool: "restore_trace_step", timestamp: Date.now() });
      applyRemoteState(snapshot, localLearningEngineRef.current.getState());

      const ws = wsRef.current;
      if (ws && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: "dsa_restore_state", state: snapshot }));
      }
    },
    [applyRemoteState, recordToolActivity, syncHistoryFlags],
  );

  const applyHistorySnapshot = useCallback(
    (snapshot: DsaNotebookState, layout?: DsaLayoutOverrides) => {
      const scope = scopeMetaRef.current;
      if (
        snapshot.pageId !== scope.pageId ||
        snapshot.notebookId !== scope.notebookId
      ) {
        return;
      }
      if (layout) {
        layoutOverridesRef.current = JSON.parse(
          JSON.stringify(layout),
        ) as DsaLayoutOverrides;
      }
      localDsaEngineRef.current.loadSnapshot(snapshot);
      localLearningEngineRef.current.syncUserModification(snapshot);
      recordToolActivity({ tool: "history_restore", timestamp: Date.now() });
      applyRemoteState(snapshot, localLearningEngineRef.current.getState());
      clearSelection();

      const ws = wsRef.current;
      if (ws && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: "dsa_restore_state", state: snapshot }));
      }
    },
    [applyRemoteState, clearSelection, recordToolActivity],
  );

  const navigateLearning = useCallback(
    (action: LearningNavigationAction, stepIndex?: number) => {
      const learning = localLearningEngineRef.current;
      const engine = localDsaEngineRef.current;
      let isReplay = false;
      try {
        switch (action) {
          case "previous":
            learning.previousStep(engine);
            break;
          case "next":
            learning.nextStep(engine);
            break;
          case "goto":
            if (typeof stepIndex === "number") {
              learning.goToStep(stepIndex, engine);
            }
            break;
          case "replay":
            learning.replayCurrentStep(engine);
            isReplay = true;
            break;
          case "pause":
            learning.setPaused(true);
            break;
          case "resume":
            learning.setPaused(false);
            break;
          case "reset_step":
            learning.resetStep(engine, stepIndex);
            break;
          case "reset_lesson":
            learning.resetLesson(engine);
            break;
          case "record_step":
            learning.recordCheckpoint({
              snapshot: engine.getSnapshot(),
            });
            break;
          case "clear":
            learning.clearSession();
            break;
        }
        applyRemoteState(engine.getSnapshot(), learning.getState(), {
          isReplay,
        });
      } catch {
        // Defer to remote hub if local snapshot isn't loaded
      }

      const ws = wsRef.current;
      if (ws && ws.readyState === 1) {
        ws.send(
          JSON.stringify({
            type: "learning_nav",
            action,
            stepIndex,
          }),
        );
      }
    },
    [applyRemoteState],
  );

  const recordCheckpoint = useCallback(
    (input: RecordCheckpointInput = {}) => {
      const learning = localLearningEngineRef.current;
      const engine = localDsaEngineRef.current;
      try {
        const res = learning.recordCheckpoint({
          snapshot: engine.getSnapshot(),
          title: input.title,
          explanation: input.explanation,
          codeBlockId: input.codeBlockId,
          codeLine: input.codeLine,
          codeLines: input.codeLines,
          code: input.code,
          codePreset: input.codePreset,
        });
        recordToolActivity({ tool: "record_step", timestamp: Date.now() });
        applyRemoteState(engine.getSnapshot(), res.session);
      } catch {
        // Defer to remote hub
      }

      const ws = wsRef.current;
      if (ws && ws.readyState === 1) {
        ws.send(
          JSON.stringify({
            type: "learning_nav",
            action: "record_step",
            ...input,
          }),
        );
      }
    },
    [applyRemoteState, recordToolActivity],
  );

  const updateCheckpointStep = useCallback(
    (input: UpdateCheckpointStepInput) => {
      const learning = localLearningEngineRef.current;
      const engine = localDsaEngineRef.current;
      try {
        learning.updateExplanation({
          stepIndex: input.stepIndex,
          title: input.title,
          explanation: input.explanation,
          codeLine: input.codeLine,
          codeLines: input.codeLines,
          codeBlockId: input.codeBlockId,
        });
        recordToolActivity({ tool: "update_step", timestamp: Date.now() });
        applyRemoteState(engine.getSnapshot(), learning.getState());
      } catch {
        // Defer to remote hub
      }

      const ws = wsRef.current;
      if (ws && ws.readyState === 1) {
        ws.send(
          JSON.stringify({
            type: "learning_nav",
            action: "update_step",
            ...input,
          }),
        );
      }
    },
    [applyRemoteState, recordToolActivity],
  );

  const syncNotebookBlocks = useCallback((blocks: NotebookBlock[]) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: "notebook_blocks_sync", blocks }));
    }
  }, []);

  const clearTimeline = useCallback(() => {
    localLearningEngineRef.current.clearSession();
    setLearningSession(null);
    recordToolActivity({ tool: "clear_timeline", timestamp: Date.now() });
    const ws = wsRef.current;
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: "learning_nav", action: "clear" }));
    }
  }, [recordToolActivity]);

  const shiftRegionDsa = useCallback(
    (
      bounds: { x: number; y: number; width: number; height: number },
      dx: number,
      dy: number,
    ) => {
      if (dx === 0 && dy === 0) return;
      const engine = localDsaEngineRef.current;
      const snapshot = engine.getSnapshot();
      const origins = computeStructureOrigins(snapshot, layoutOverridesRef.current);

      let movedAnyStructure = false;
      for (const [structId, origin] of origins.entries()) {
        if (
          origin.originX >= bounds.x - 40 &&
          origin.originX <= bounds.x + bounds.width + 40 &&
          origin.originY >= bounds.y - 40 &&
          origin.originY <= bounds.y + bounds.height + 40
        ) {
          layoutOverridesRef.current[structId] = {
            originX: origin.originX + dx,
            originY: origin.originY + dy,
          };
          movedAnyStructure = true;
        }
      }

      if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
        for (const el of excalidrawAPI.getSceneElements()) {
          if (
            el.isDeleted ||
            !el.customData?.isDsaMcp ||
            el.customData.dsaKind !== "variable" ||
            el.customData.dsaSubRole !== "rect" ||
            !el.customData.dsaVariableName
          ) {
            continue;
          }
          if (
            el.x >= bounds.x - 40 &&
            el.x <= bounds.x + bounds.width + 40 &&
            el.y >= bounds.y - 40 &&
            el.y <= bounds.y + bounds.height + 40
          ) {
            const varName = String(el.customData.dsaVariableName);
            layoutOverridesRef.current[variableLayoutKey(varName)] = {
              originX: Math.round(el.x + dx),
              originY: Math.round(el.y + dy),
            };
            movedAnyStructure = true;
          }
        }
      }

      const nodePositionEdits: Array<{ nodeId: string; x: number; y: number }> = [];
      for (const node of Object.values(snapshot.nodes ?? {})) {
        if (
          node.x >= bounds.x - 30 &&
          node.x <= bounds.x + bounds.width + 30 &&
          node.y >= bounds.y - 30 &&
          node.y <= bounds.y + bounds.height + 30
        ) {
          nodePositionEdits.push({
            nodeId: node.nodeId,
            x: node.x + dx,
            y: node.y + dy,
          });
        }
      }

      if (!movedAnyStructure && nodePositionEdits.length === 0) return;

      if (nodePositionEdits.length > 0) {
        engine.applyUserCanvasSync({ nodePositionEdits });
        const nextSnap = engine.getSnapshot();
        applyRemoteState(nextSnap, localLearningEngineRef.current.getState());
        const ws = wsRef.current;
        if (ws && ws.readyState === 1) {
          ws.send(
            JSON.stringify({
              type: "user_canvas_sync",
              payload: { nodePositionEdits },
            }),
          );
        }
      } else {
        applyRemoteState(snapshot);
      }
    },
    [applyRemoteState],
  );

  return {
    executeDsaAction,
    undoDsa,
    redoDsa,
    restoreDsaSnapshot,
    applyHistorySnapshot,
    navigateLearning,
    recordCheckpoint,
    updateCheckpointStep,
    syncNotebookBlocks,
    clearTimeline,
    shiftRegionDsa,
  };
}
