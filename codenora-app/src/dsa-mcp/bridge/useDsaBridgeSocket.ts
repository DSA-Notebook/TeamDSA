import { useEffect } from "react";
import { CaptureUpdateAction } from "@excalidraw/element";
import type { AppState, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  DsaStateEngine,
  type DsaNotebookState,
} from "../../../../server/dsa/dsaStateModel";
import type { LearningSessionState } from "../../../../server/dsa/learningSessionModel";
import type { ServerToBrowserMessage } from "../../../../server/mcp/dsaBridgeHub";
import type { NotebookBlock } from "../../../../server/dsa/notebookBlockModel";
import {
  detectManualCanvasEdits,
  reconcileDsaCanvas,
  type DsaLayoutOverrides,
} from "../dsaCanvasRenderer";
import type {
  BridgeCoreCallbacks,
  BridgeRefs,
  BridgeSocketSetters,
  UseDsaMcpBridgeOptions,
} from "./types";

export interface UseDsaBridgeSocketParams {
  options: UseDsaMcpBridgeOptions;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  notebookId: string;
  notebookTitle: string;
  pageId: string;
  initialState?: DsaNotebookState;
  initialLearningSession?: LearningSessionState | null;
  initialNotebookBlocks?: NotebookBlock[];
  ownerDocument?: Document | null;
  ownerWindow?: Window | null;
  lessonLayout?: UseDsaMcpBridgeOptions["lessonLayout"];
  enabled: boolean;
  sessionId: string;
  bridgeConnected: boolean;
  refs: BridgeRefs;
  callbacks: BridgeCoreCallbacks;
  setters: BridgeSocketSetters;
}

export function useDsaBridgeSocketEffects({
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
}: UseDsaBridgeSocketParams): void {
  const {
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
  } = refs;
  const { recordToolActivity, syncHistoryFlags, applyRemoteState } = callbacks;
  const {
    setBridgeConnected,
    setActiveMcpClients,
    setDsaState,
    setLearningSession,
    setBatchNotice,
    setAiWritesPausedState,
    setSaveStatus,
  } = setters;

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
}
