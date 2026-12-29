/**
 * DSA Notebook — Live Browser-to-MCP WebSocket Bridge Hook
 *
 * Connects the mounted Excalidraw whiteboard to `/ws/mcp` so external MCP agents
 * mutate the live canvas immediately, and manual user edits (drags, value edits,
 * annotations, selection) flow back to the canonical DsaStateEngine.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { CaptureUpdateAction } from "@excalidraw/element";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { AppState, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  DsaStateEngine,
  executeDsaMutation,
  type DsaNotebookState,
} from "../../../server/dsa/dsaStateModel";
import {
  LearningSessionEngine,
  type LearningSessionState,
} from "../../../server/dsa/learningSessionModel";
import type { ServerToBrowserMessage } from "../../../server/mcp/dsaBridgeHub";
import type { NotebookBlock } from "../../../server/dsa/notebookBlockModel";
import {
  computeStructureOrigins,
  detectManualCanvasEdits,
  reconcileDsaCanvas,
  variableLayoutKey,
  type DsaLayoutOverrides,
} from "./dsaCanvasRenderer";

export interface UseDsaMcpBridgeOptions {
  preferences?: import("../../../server/dsa/studentPreferences").StudentPreferences;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  notebookId?: string;
  notebookTitle?: string;
  pageId?: string;
  initialState?: DsaNotebookState;
  initialLearningSession?: LearningSessionState | null;
  initialNotebookBlocks?: NotebookBlock[];
  onRemoteNotebookBlocks?: (blocks: NotebookBlock[]) => void;
  onHistoryRecord?: (entry: {
    before: DsaNotebookState;
    after: DsaNotebookState;
    beforeLayout: DsaLayoutOverrides;
    afterLayout: DsaLayoutOverrides;
    fromCanvasDrag?: boolean;
  }) => void;
  onHistoryClear?: () => void;
  pageElements?: readonly ExcalidrawElement[];
  pageView?: Partial<AppState>;
  ownerWindow?: Window | null;
  ownerDocument?: Document | null;
  lessonLayout?: import("../notebook/lessonLayout").LessonLayout;
  enabled?: boolean;
}

export interface DsaActionResult {
  ok: boolean;
  error?: string;
}

export type LearningNavigationAction =
  | "previous"
  | "next"
  | "goto"
  | "replay"
  | "pause"
  | "resume"
  | "reset_step"
  | "reset_lesson"
  | "record_step"
  | "clear";

export interface RecordCheckpointInput {
  title?: string;
  explanation?: string;
  codeBlockId?: string | null;
  codeLine?: number | null;
  codeLines?: number[] | null;
  code?: string;
  codePreset?: string;
}

export interface UpdateCheckpointStepInput {
  stepIndex?: number;
  title?: string;
  explanation?: string;
  codeLine?: number | null;
  codeLines?: number[] | null;
  codeBlockId?: string | null;
}

type BatchNotice = { id:string; tool:string; error?:string };
export interface DsaMcpBridgeStatus {
  batchNotice?:BatchNotice;
  undoBatch:()=>void;
  dismissBatch:()=>void;
  bridgeConnected: boolean;
  activeMcpClients: number;
  sessionId: string;
  dsaState: DsaNotebookState | null;
  learningSession: LearningSessionState | null;
  replayFlashVersion: number;
  lastToolEvent: { tool: string; timestamp: number } | null;
  recentToolEvents: Array<{ tool: string; timestamp: number }>;
  saveStatus: "saved" | "syncing";
  aiWritesPaused: boolean;
  canUndo: boolean;
  canRedo: boolean;
  httpEndpointUrl: string;
  setAiWritesPaused: (paused: boolean) => void;
  executeDsaAction: (
    toolName: string,
    args: Record<string, unknown>,
    dropClientPoint?: { clientX: number; clientY: number },
  ) => DsaActionResult;
  undoDsa: () => boolean;
  redoDsa: () => boolean;
  restoreDsaSnapshot: (snapshot: DsaNotebookState) => void;
  applyHistorySnapshot: (
    snapshot: DsaNotebookState,
    layout?: DsaLayoutOverrides,
  ) => void;
  clearSelection: () => void;
  navigateLearning: (
    action: LearningNavigationAction,
    stepIndex?: number,
  ) => void;
  recordCheckpoint: (input?: RecordCheckpointInput) => void;
  updateCheckpointStep: (input: UpdateCheckpointStepInput) => void;
  syncNotebookBlocks: (blocks: NotebookBlock[]) => void;
  clearTimeline: () => void;
  shiftRegionDsa: (
    bounds: { x: number; y: number; width: number; height: number },
    dx: number,
    dy: number,
  ) => void;
  convertClientToScenePoint: (
    clientX: number,
    clientY: number,
  ) => { x: number; y: number } | null;
}

function runLocalDsaTool(
  engine: DsaStateEngine,
  toolName: string,
  args: Record<string, unknown>,
): void {
  executeDsaMutation(engine, toolName, args);
}

function getOrCreateSessionId(win?: Window | null): string {
  const storageKey = "dsa_notebook_mcp_session_id";
  try {
    const existing = win?.sessionStorage?.getItem(storageKey);
    if (existing) return existing;
    const created = `dsa_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    win?.sessionStorage?.setItem(storageKey, created);
    return created;
  } catch {
    return `dsa_${Date.now().toString(36)}`;
  }
}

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
    ownerDocument,lessonLayout,
    ownerWindow,
    enabled = true,
  } = options;

  const [sessionId] = useState<string>(() => getOrCreateSessionId(ownerWindow));
  const [bridgeConnected, setBridgeConnected] = useState(false);
  const [activeMcpClients, setActiveMcpClients] = useState(0);
  const [dsaState, setDsaState] = useState<DsaNotebookState | null>(null);
  const [learningSession, setLearningSession] =
    useState<LearningSessionState | null>(null);
  const [batchNotice,setBatchNotice]=useState<BatchNotice>();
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
  const pageStatesRef = useRef<
    Map<
      string,
      {
        dsa: DsaNotebookState;
        layout: DsaLayoutOverrides;
        learning: LearningSessionState | null;
      }
    >
  >(new Map());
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

      if (!excalidrawAPI) return;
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

  // Establish WebSocket connection to /ws/mcp (kept stable across page/notebook switches)
  useEffect(() => {
    if (!enabled || !ownerWindow) return;
    const WebSocketCtor = (ownerWindow as any).WebSocket as
      | typeof WebSocket
      | undefined;
    if (!WebSocketCtor || !ownerWindow.location?.host) {
      return;
    }

    const protocol =
      ownerWindow.location.protocol === "https:" ? "wss:" : "ws:";

    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (disposed) return;
      try {
        const meta = scopeMetaRef.current;
        const wsUrl = `${protocol}//${ownerWindow.location.host}/ws/mcp?sessionId=${encodeURIComponent(
          sessionId,
        )}&notebookId=${encodeURIComponent(meta.notebookId)}&notebookTitle=${encodeURIComponent(
          meta.notebookTitle,
        )}&pageId=${encodeURIComponent(meta.pageId)}`;
        const ws = new WebSocketCtor(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (disposed) {
            ws.close();
            return;
          }
          setBridgeConnected(true);
          // The active page may have changed during the handshake.
          ws.send(JSON.stringify({
            type: "notebook_switch",
            ...scopeMetaRef.current,
            initialState: localDsaEngineRef.current.getSnapshot(),
            initialLearningSession: localLearningEngineRef.current.getState(),
            initialNotebookBlocks: initialNotebookBlocksRef.current,
          }));
        };

        ws.onmessage = (event) => {
          if (disposed) return;
          try {
            const msg = JSON.parse(String(event.data)) as ServerToBrowserMessage;
            if (msg.type === "notebook_blocks_update") {
              const scope = scopeMetaRef.current;
              if (scope.notebookId !== msg.notebookId || scope.pageId !== msg.pageId) return;
              recordToolActivity({ tool: msg.toolName, timestamp: msg.timestamp });
              onRemoteNotebookBlocksRef.current?.(msg.blocks);
              return;
            }
            if (msg.type !== "mcp_client_status") {
              const scope = scopeMetaRef.current;
              if (scope.notebookId !== msg.notebookId || scope.pageId !== msg.pageId) return;
              setAiWritesPausedState(msg.aiWritesPaused);
              // Wait for notebook_switch to seed a fresh hub from persisted state / timeline.
              if (
                msg.type === "dsa_state_snapshot" &&
                msg.state.version === 1 &&
                !msg.learningSession &&
                (localDsaEngineRef.current.getSnapshot().version > 1 ||
                  Boolean(localLearningEngineRef.current.getState()?.steps.length))
              ) {
                return;
              }
            }
            if (msg.type === "dsa_state_snapshot") {
              setActiveMcpClients(msg.activeMcpClients);
              if (msg.lastToolCall) {
                recordToolActivity(msg.lastToolCall);
              }
              if (
                Array.isArray(msg.notebookBlocks) &&
                msg.notebookBlocks.length > 0 &&
                (initialNotebookBlocksRef.current?.length ?? 0) === 0
              ) {
                onRemoteNotebookBlocksRef.current?.(msg.notebookBlocks);
              }
              applyRemoteState(msg.state, msg.learningSession ?? null);
            } else if (msg.type === "dsa_state_update") {
              if(msg.batch){
                const {id,blocks,error}=msg.batch;
                setBatchNotice({id,tool:msg.toolName,error});
                if(error)return;
                onRemoteNotebookBlocksRef.current?.(blocks);
                if(msg.toolName!=="organize_workspace"){
                  undoStackRef.current=[];
                  redoStackRef.current=[];
                  syncHistoryFlags();
                  onHistoryClearRef.current?.();
                }
              }
              recordToolActivity({ tool: msg.toolName, timestamp: msg.timestamp });
              applyRemoteState(msg.state, msg.learningSession ?? null, {
                isReplay: Boolean(msg.replay),
              });
            } else if (msg.type === "mcp_client_status") {
              setActiveMcpClients(msg.activeMcpClients);
            }
          } catch {
            // Ignore malformed socket frames
          }
        };

        ws.onclose = () => {
          if (disposed) return;
          setBridgeConnected(false);
          wsRef.current = null;
          reconnectTimer = setTimeout(connect, 2000);
        };

        ws.onerror = () => {
          // Handled by onclose reconnect
        };
      } catch {
        setBridgeConnected(false);
      }
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setBridgeConnected(false);
    };
  }, [enabled, ownerWindow, sessionId, applyRemoteState, recordToolActivity]);

  // Isolate DSA state per (notebookId, pageId) and notify bridge on switch
  useEffect(() => {
    const nextScopeKey = `${notebookId}::${pageId}`;
    const prevScopeKey = activeScopeKeyRef.current;

    if (nextScopeKey !== prevScopeKey) {
      setBatchNotice(undefined);
      setAiWritesPausedState(false);
      // Save outgoing page state (including unified checkpoint timeline)
      if (prevScopeKey) {
        pageStatesRef.current.set(prevScopeKey, {
          dsa: localDsaEngineRef.current.getSnapshot(),
          layout: { ...layoutOverridesRef.current },
          learning: localLearningEngineRef.current.getState(),
        });
      }
      activeScopeKeyRef.current = nextScopeKey;

      // Restore incoming page state or start clean
      const saved = pageStatesRef.current.get(nextScopeKey);
      if (saved) {
        layoutOverridesRef.current = { ...saved.layout };
        localDsaEngineRef.current.loadSnapshot(saved.dsa);
        localLearningEngineRef.current.loadState(saved.learning ?? null);
        setLearningSession(saved.learning ?? null);
      } else {
        layoutOverridesRef.current = {};
        localDsaEngineRef.current = new DsaStateEngine(notebookId, pageId);
        if (initialState?.pageId === pageId && initialState.notebookId === notebookId) {
          localDsaEngineRef.current.loadSnapshot(initialState);
        }
        if (initialLearningSession && initialLearningSession.steps.length > 0) {
          localLearningEngineRef.current.loadState(initialLearningSession);
          setLearningSession(initialLearningSession);
        } else {
          localLearningEngineRef.current.clearSession();
          setLearningSession(null);
        }
      }

      undoStackRef.current = [];
      redoStackRef.current = [];
      syncHistoryFlags();

      const nextSnap = localDsaEngineRef.current.getSnapshot();
      dsaStateRef.current = nextSnap;
      setDsaState(nextSnap);

      if (excalidrawAPI) {
        // Project the incoming drawing and semantic snapshot together. Applying
        // the drawing first would look like a deletion on the outgoing page.
        queueMicrotask(() => {
          if (activeScopeKeyRef.current !== nextScopeKey) return;
          const currentElements = options.pageElements ?? [];
          const nextElements = reconcileDsaCanvas(
            nextSnap,
            currentElements,
            layoutOverridesRef.current,
          );
          isApplyingRemoteRef.current = true;
          try {
            excalidrawAPI.updateScene({
              elements: nextElements as any,
              appState: {
                selectedElementIds: {}, selectedGroupIds: {},
                scrollX: options.pageView?.scrollX ?? 0,
                scrollY: options.pageView?.scrollY ?? 0,
                zoom: options.pageView?.zoom ?? { value: 1 as AppState["zoom"]["value"] },
              },
              captureUpdate: CaptureUpdateAction.NEVER,
            });
            excalidrawAPI.history?.clear();
            prevElementsRef.current = nextElements;
          } finally {
            queueMicrotask(() => {
              isApplyingRemoteRef.current = false;
            });
          }
        });
      }
    }

    const ws = wsRef.current;
    if (ws && ws.readyState === 1) {
      ws.send(
        JSON.stringify({
          type: "notebook_switch",
          notebookId,
          notebookTitle,
          pageId,
          initialState: localDsaEngineRef.current.getSnapshot(),
          initialLearningSession: localLearningEngineRef.current.getState(),
          initialNotebookBlocks: initialNotebookBlocksRef.current,
        }),
      );
    }
  }, [notebookId, notebookTitle, pageId, excalidrawAPI, syncHistoryFlags]);

  useEffect(()=>{
    const ws=wsRef.current;
    if (bridgeConnected && ws?.readyState===1 && options.preferences)
      ws.send(JSON.stringify({type:"student_preferences",notebookId,preferences:options.preferences}));
  },[notebookId,bridgeConnected,options.preferences]);

  // Send only geometry for layout. Freehand content stays in the notebook.
  useEffect(()=>{
    if(!ownerWindow||!excalidrawAPI||!bridgeConnected||!enabled)return;
    let timer=0;
    let last="";
    const send=()=>{
      const ws=wsRef.current;
      if(ws?.readyState!==1||excalidrawAPI.isDestroyed)return;
      const obstacles=excalidrawAPI.getSceneElements().map(({x,y,width,height})=>({x,y,width,height}));
      if(lessonLayout?.placement==="attached")obstacles.push(lessonLayout);
      const measured:Record<string,number>={};
      ownerDocument?.querySelectorAll<HTMLElement>("[data-notebook-block]").forEach(el=>{
        measured[el.dataset.notebookBlock!]=el.offsetHeight;
      });
      const message=JSON.stringify({type:"workspace_bounds",obstacles,measured});
      if(last!==message){ws.send(message);last=message;}
    };
    const schedule=()=>{
      ownerWindow.clearTimeout(timer);
      timer=ownerWindow.setTimeout(send,120);
    };
    schedule();
    const off=excalidrawAPI.onChange(schedule);
    return ()=>{off();ownerWindow.clearTimeout(timer);};
  },[ownerDocument,lessonLayout,ownerWindow,excalidrawAPI,bridgeConnected,enabled,pageId,notebookId,initialNotebookBlocks]);

  // Listen to manual user changes on the Excalidraw canvas
  useEffect(() => {
    if (!excalidrawAPI || !enabled) return;

    prevElementsRef.current = excalidrawAPI.getSceneElementsIncludingDeleted();
    if (dsaStateRef.current) {
      applyRemoteState(dsaStateRef.current);
    }

    const unsubscribe = excalidrawAPI.onChange((elements, appState) => {
      if (isApplyingRemoteRef.current) {
        prevElementsRef.current = elements;
        return;
      }

      // Defer reconciliation and sync while the user is actively dragging or typing inline
      const isActivelyInteracting = Boolean(
        (appState as any)?.selectedElementsAreBeingDragged ||
          (appState as any)?.draggingElement ||
          (appState as any)?.editingTextElement ||
          (appState as any)?.resizingElement,
      );
      if (isActivelyInteracting) {
        return;
      }

      const preManualSnapshot = localDsaEngineRef.current.getSnapshot();
      const preManualLayout = JSON.parse(
        JSON.stringify(layoutOverridesRef.current),
      ) as DsaLayoutOverrides;

      const detection = detectManualCanvasEdits({
        prevElements: prevElementsRef.current,
        currentElements: elements,
        selectedElementIds: appState?.selectedElementIds as
          | Record<string, boolean>
          | undefined,
        currentState: dsaStateRef.current,
        layoutOverrides: layoutOverridesRef.current,
      });

      let latestStateForReconcile = dsaStateRef.current;
      const layoutChanged =
        JSON.stringify(preManualLayout) !==
        JSON.stringify(layoutOverridesRef.current);

      if (detection.hasSemanticUpdates) {
        // Apply semantic edits (pointer drags, value edits, node moves) FIRST so reconciliation
        // immediately snaps pointers and updates reactive formula cards on canvas in one frame.
        const { state: syncedLocalState } =
          localDsaEngineRef.current.applyUserCanvasSync(detection.syncPayload);
        localLearningEngineRef.current.syncUserModification(syncedLocalState);
        dsaStateRef.current = syncedLocalState;
        latestStateForReconcile = syncedLocalState;
        setDsaState(syncedLocalState);
        setLearningSession(localLearningEngineRef.current.getState());

        // Send deltas in order before a page switch or the next user action.
        const ws = wsRef.current;
        if (ws?.readyState === 1) {
          ws.send(JSON.stringify({ type: "user_canvas_sync", payload: detection.syncPayload }));
        }
        setSaveStatus("saved");
      }

      const hasUndoableDsaMutation =
        layoutChanged ||
        Boolean(detection.syncPayload.elementValueEdits?.length) ||
        Boolean(detection.syncPayload.variableValueEdits?.length) ||
        Boolean(detection.syncPayload.structureLabelEdits?.length) ||
        Boolean(detection.syncPayload.nodePositionEdits?.length) ||
        Boolean(detection.syncPayload.nodeValueEdits?.length) ||
        Boolean(detection.syncPayload.pointerMoves?.length) ||
        Boolean(detection.syncPayload.deletedStructureIds?.length) ||
        Boolean(detection.syncPayload.deletedPointerIds?.length) ||
        Boolean(detection.syncPayload.deletedVariableNames?.length) ||
        Boolean(detection.syncPayload.deletedNodeIds?.length) ||
        Boolean(detection.syncPayload.deletedEdgeIds?.length);

      if (hasUndoableDsaMutation) {
        undoStackRef.current = [
          ...undoStackRef.current.slice(-49),
          preManualSnapshot,
        ];
        redoStackRef.current = [];
        syncHistoryFlags();
        if (latestStateForReconcile) {
          onHistoryRecordRef.current?.({
            before: preManualSnapshot,
            after: latestStateForReconcile,
            beforeLayout: preManualLayout,
            afterLayout: JSON.parse(
              JSON.stringify(layoutOverridesRef.current),
            ) as DsaLayoutOverrides,
            fromCanvasDrag: true,
          });
        }
      }

      const shouldReconcile =
        detection.needsLocalReconcile ||
        Boolean(detection.syncPayload.pointerMoves?.length) ||
        Boolean(detection.syncPayload.elementValueEdits?.length) ||
        Boolean(detection.syncPayload.nodeValueEdits?.length) ||
        Boolean(detection.syncPayload.variableValueEdits?.length) ||
        Boolean(detection.syncPayload.structureLabelEdits?.length);

      if (shouldReconcile && latestStateForReconcile) {
        const reanchored = reconcileDsaCanvas(
          latestStateForReconcile,
          elements,
          layoutOverridesRef.current,
        );
        isApplyingRemoteRef.current = true;
        try {
          excalidrawAPI.updateScene({
            elements: reanchored as any,
            captureUpdate: CaptureUpdateAction.NEVER,
          });
          prevElementsRef.current = reanchored;
        } finally {
          queueMicrotask(() => {
            isApplyingRemoteRef.current = false;
          });
        }
      } else {
        prevElementsRef.current = elements;
      }
    });

    return () => {
      unsubscribe();
    };
  }, [excalidrawAPI, enabled, applyRemoteState]);

  const convertClientToScenePoint = useCallback(
    (clientX: number, clientY: number) => {
      if (!excalidrawAPI) return null;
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
    if (!excalidrawAPI) return;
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
    dismissBatch:()=>setBatchNotice(undefined),
    undoBatch:()=>{
      const ws=wsRef.current;
      if(batchNotice&&ws?.readyState===1)ws.send(JSON.stringify({type:"undo_ai_batch",id:batchNotice.id}));
    },
    canUndo,
    canRedo,
    httpEndpointUrl: `${origin}/mcp`,
    setAiWritesPaused,
    executeDsaAction,
    undoDsa,
    redoDsa,
    restoreDsaSnapshot,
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
