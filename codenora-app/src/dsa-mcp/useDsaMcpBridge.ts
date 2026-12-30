/**
 * DSA Notebook — Live Browser-to-MCP WebSocket Bridge Hook
 *
 * Connects the mounted Excalidraw whiteboard to `/ws/mcp` so external MCP agents
 * mutate the live canvas immediately, and manual user edits (drags, value edits,
 * annotations, selection) flow back to the canonical DsaStateEngine.
 */

import { useCallback, useRef, useState } from "react";
import { CaptureUpdateAction } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import {
  DsaStateEngine,
  type DsaNotebookState,
} from "../../../server/dsa/dsaStateModel";
import {
  LearningSessionEngine,
  type LearningSessionState,
} from "../../../server/dsa/learningSessionModel";

import {
  reconcileDsaCanvas,
  type DsaLayoutOverrides,
} from "./dsaCanvasRenderer";
import {
  getOrCreateSessionId,
  type BatchNotice,
  type BridgePageSnapshot,
  type DsaActionResult,
  type DsaMcpBridgeStatus,
  type LearningNavigationAction,
  type RecordCheckpointInput,
  type UpdateCheckpointStepInput,
  type UseDsaMcpBridgeOptions,
} from "./bridge/types";
import { useDsaBridgeSocketEffects } from "./bridge/useDsaBridgeSocket";
import { useDsaBridgeActions } from "./bridge/useDsaBridgeActions";

import type { NotebookBlock } from "../../../server/dsa/notebookBlockModel";

export type {
  UseDsaMcpBridgeOptions,
  DsaActionResult,
  LearningNavigationAction,
  RecordCheckpointInput,
  UpdateCheckpointStepInput,
  DsaMcpBridgeStatus,
};

export function useDsaMcpBridge(
  options: UseDsaMcpBridgeOptions,
): DsaMcpBridgeStatus {
  const {
    excalidrawAPI,
    notebookId = "default",
    notebookTitle = "DSA Notebook",
    pageId = "page-1",
    initialState,
    initialLearningSession,
    initialNotebookBlocks,
    onRemoteNotebookBlocks,
    onHistoryRecord,
    onHistoryClear,
    ownerDocument,
    lessonLayout,
    ownerWindow,
    enabled = true,
  } = options;

  const [sessionId] = useState<string>(() => getOrCreateSessionId(ownerWindow));
  const [bridgeConnected, setBridgeConnected] = useState(false);
  const [activeMcpClients, setActiveMcpClients] = useState(0);
  const [dsaState, setDsaState] = useState<DsaNotebookState | null>(null);
  const [learningSession, setLearningSession] =
    useState<LearningSessionState | null>(null);
  const [batchNotice, setBatchNotice] = useState<BatchNotice>();
  const [aiWritesPaused, setAiWritesPausedState] = useState(false);

  const [replayFlashVersion, setReplayFlashVersion] = useState(0);
  const [lastToolEvent, setLastToolEvent] = useState<{
    tool: string;
    timestamp: number;
  } | null>(null);
  const [recentToolEvents, setRecentToolEvents] = useState<
    Array<{ tool: string; timestamp: number }>
  >([]);
  const [saveStatus, setSaveStatus] = useState<"saved" | "syncing">("saved");
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const localDsaEngineRef = useRef<DsaStateEngine>(
    new DsaStateEngine(notebookId, pageId),
  );
  const localLearningEngineRef = useRef<LearningSessionEngine>(
    new LearningSessionEngine(),
  );
  const undoStackRef = useRef<DsaNotebookState[]>([]);
  const redoStackRef = useRef<DsaNotebookState[]>([]);
  const dsaStateRef = useRef<DsaNotebookState | null>(null);
  const layoutOverridesRef = useRef<DsaLayoutOverrides>({});
  const pageStatesRef = useRef<Map<string, BridgePageSnapshot>>(new Map());
  const activeScopeKeyRef = useRef(
    initialState || initialLearningSession ? "" : `${notebookId}::${pageId}`,
  );
  const scopeMetaRef = useRef({ notebookId, notebookTitle, pageId });
  scopeMetaRef.current = { notebookId, notebookTitle, pageId };
  const initialNotebookBlocksRef = useRef<NotebookBlock[] | undefined>(
    initialNotebookBlocks,
  );
  initialNotebookBlocksRef.current = initialNotebookBlocks;
  const onRemoteNotebookBlocksRef = useRef(onRemoteNotebookBlocks);
  onRemoteNotebookBlocksRef.current = onRemoteNotebookBlocks;
  const onHistoryRecordRef = useRef(onHistoryRecord);
  onHistoryRecordRef.current = onHistoryRecord;
  const onHistoryClearRef = useRef(onHistoryClear);
  onHistoryClearRef.current = onHistoryClear;
  const isApplyingRemoteRef = useRef(false);
  const prevElementsRef = useRef<readonly ExcalidrawElement[]>([]);

  const recordToolActivity = useCallback(
    (event: { tool: string; timestamp: number }) => {
      setLastToolEvent(event);
      setRecentToolEvents((prev) => [event, ...prev].slice(0, 15));
    },
    [],
  );

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(redoStackRef.current.length > 0);
  }, []);

  const applyRemoteState = useCallback(
    (
      nextState: DsaNotebookState,
      nextSession?: LearningSessionState | null,
      options?: { isReplay?: boolean },
    ) => {
      localDsaEngineRef.current.loadSnapshot(nextState);
      dsaStateRef.current = nextState;
      setDsaState(nextState);

      if (nextSession !== undefined) {
        localLearningEngineRef.current.loadState(nextSession);
        setLearningSession(nextSession);
      }
      if (options?.isReplay) {
        setReplayFlashVersion((v) => v + 1);
      }

      if (!excalidrawAPI) {
        return;
      }
      const currentElements = excalidrawAPI.getSceneElementsIncludingDeleted();
      const nextElements = reconcileDsaCanvas(
        nextState,
        currentElements,
        layoutOverridesRef.current,
      );

      isApplyingRemoteRef.current = true;
      try {
        excalidrawAPI.updateScene({
          elements: nextElements as any,
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        prevElementsRef.current = nextElements;
      } finally {
        queueMicrotask(() => {
          isApplyingRemoteRef.current = false;
        });
      }
    },
    [excalidrawAPI],
  );

  const refs = {
    wsRef,
    localDsaEngineRef,
    localLearningEngineRef,
    undoStackRef,
    redoStackRef,
    dsaStateRef,
    layoutOverridesRef,
    pageStatesRef,
    activeScopeKeyRef,
    scopeMetaRef,
    initialNotebookBlocksRef,
    onRemoteNotebookBlocksRef,
    onHistoryRecordRef,
    onHistoryClearRef,
    isApplyingRemoteRef,
    prevElementsRef,
  };
  const callbacks = {
    recordToolActivity,
    syncHistoryFlags,
    applyRemoteState,
  };
  const setters = {
    setBridgeConnected,
    setActiveMcpClients,
    setDsaState,
    setLearningSession,
    setBatchNotice,
    setAiWritesPausedState,
    setSaveStatus,
  };

  useDsaBridgeSocketEffects({
    options,
    excalidrawAPI,
    notebookId,
    notebookTitle,
    pageId,
    initialState,
    initialLearningSession,
    initialNotebookBlocks,
    ownerDocument,
    ownerWindow,
    lessonLayout,
    enabled,
    sessionId,
    bridgeConnected,
    refs,
    callbacks,
    setters,
  });

  const convertClientToScenePoint = useCallback(
    (clientX: number, clientY: number) => {
      if (!excalidrawAPI) {
        return null;
      }
      const appState = excalidrawAPI.getAppState?.() as
        | {
            offsetLeft?: number;
            offsetTop?: number;
            scrollX?: number;
            scrollY?: number;
            zoom?: { value?: number };
          }
        | undefined;
      const zoom = appState?.zoom?.value || 1;
      const offsetLeft = appState?.offsetLeft ?? 0;
      const offsetTop = appState?.offsetTop ?? 0;
      const scrollX = appState?.scrollX ?? 0;
      const scrollY = appState?.scrollY ?? 0;
      return {
        x: Math.round((clientX - offsetLeft) / zoom - scrollX),
        y: Math.round((clientY - offsetTop) / zoom - scrollY),
      };
    },
    [excalidrawAPI],
  );

  const setAiWritesPaused = useCallback((paused: boolean) => {
    const ws = wsRef.current;
    if (ws?.readyState === 1) {
      ws.send(JSON.stringify({ type: "set_ai_pause", paused }));
    }
  }, []);

  const clearSelection = useCallback(() => {
    if (!excalidrawAPI) {
      return;
    }
    try {
      isApplyingRemoteRef.current = true;
      excalidrawAPI.updateScene({
        appState: { selectedElementIds: {} } as any,
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    } catch {
      // Ignore in mocked/headless tests
    } finally {
      queueMicrotask(() => {
        isApplyingRemoteRef.current = false;
      });
    }
  }, [excalidrawAPI]);

  const {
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
  } = useDsaBridgeActions({
    excalidrawAPI,
    refs,
    callbacks,
    convertClientToScenePoint,
    clearSelection,
    setLearningSession,
  });

  const origin = ownerWindow?.location?.origin || "http://localhost:3000";

  return {
    bridgeConnected,
    activeMcpClients,
    sessionId,
    dsaState,
    learningSession,
    replayFlashVersion,
    lastToolEvent,
    recentToolEvents,
    saveStatus,
    aiWritesPaused,
    batchNotice,
    dismissBatch: () => setBatchNotice(undefined),
    undoBatch: () => {
      const ws = wsRef.current;
      if (batchNotice && ws?.readyState === 1) {
        ws.send(JSON.stringify({ type: "undo_ai_batch", id: batchNotice.id }));
      }
    },
    canUndo,
    canRedo,
    httpEndpointUrl: `${origin}/mcp`,
    setAiWritesPaused,
    executeDsaAction,
    undoDsa,
    redoDsa,
    restoreDsaSnapshot,
    getLayoutOverrides: () => ({ ...layoutOverridesRef.current }),
    applyHistorySnapshot,
    clearSelection,
    navigateLearning,
    recordCheckpoint,
    updateCheckpointStep,
    syncNotebookBlocks,
    clearTimeline,
    shiftRegionDsa,
    convertClientToScenePoint,
  };
}
