/**
 * DSA Notebook — Live MCP-to-Whiteboard Session Bridge Hub
 *
 * Bridges MCP tool calls (from Streamable HTTP or STDIO proxy) to the active
 * browser Excalidraw session(s) over WebSocket (/ws/mcp), and synchronizes
 * manual browser edits back to the canonical DsaStateEngine.
 */

import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Duplex } from "node:stream";

import { WebSocketServer, WebSocket } from "ws";

import {
  DsaStateEngine,
  DsaStateError,
  type ComparisonOperandRef,
  type ComparisonOperator,
  type DsaHighlightStyle,
  type DsaNotebookState,
  type DsaPrimitiveValue,
  type PointerBindingMode,
  type PointerPlacement,
  type UserCanvasSyncPayload,
} from "../dsa/dsaStateModel";
import {
  LearningSessionEngine,
  type InteractionStyle,
  type LearningSessionState,
  type LearningStepOperation,
} from "../dsa/learningSessionModel";
import { defaultVisualOperationService } from "../udve/operations";
import {
  SlidingWindowRateLimiter,
  UDVE_SECURITY_LIMITS,
  isWebSocketOriginAllowed,
  resolveAllowedCorsOrigin,
  verifyMcpRequestAuth,
} from "../udve/security";
import {
  type AnimationAction,
  type CreateInstanceInput,
  type LayoutStrategy,
  type Position2D,
  type RelationshipDirection,
  type RelationshipKind,
  type UdveOperation,
  type VisualComponentCategory,
  type VisualRelationship,
  type VisualStateKind,
} from "../udve/types";

export interface BridgeSessionInfo {
  sessionId: string;
  notebookId: string;
  notebookTitle: string;
  pageId: string;
  connected: boolean;
  socketCount: number;
  lastActiveAt: number;
  lastToolCall?: {
    tool: string;
    timestamp: number;
  };
}

interface InternalBridgeSession {
  sessionId: string;
  notebookId: string;
  notebookTitle: string;
  pageId: string;
  sockets: Set<WebSocket>;
  lastActiveAt: number;
  lastToolCall?: {
    tool: string;
    timestamp: number;
  };
}

export type ServerToBrowserMessage =
  | {
      type: "dsa_state_snapshot";
      sessionId: string;
      notebookId: string;
      pageId: string;
      state: DsaNotebookState;
      learningSession: LearningSessionState | null;
      activeMcpClients: number;
      lastToolCall?: { tool: string; timestamp: number };
    }
  | {
      type: "dsa_state_update";
      sessionId: string;
      notebookId: string;
      pageId: string;
      toolName: string;
      state: DsaNotebookState;
      learningSession: LearningSessionState | null;
      replay?: boolean;
      timestamp: number;
    }
  | {
      type: "mcp_client_status";
      activeMcpClients: number;
    };

export type BrowserToServerMessage =
  | {
      type: "user_canvas_sync";
      payload: UserCanvasSyncPayload;
    }
  | {
      type: "notebook_switch";
      notebookId: string;
      notebookTitle?: string;
      pageId: string;
    }
  | {
      type: "dsa_user_action";
      toolName: string;
      args: Record<string, unknown>;
    }
  | {
      type: "dsa_restore_state";
      state: DsaNotebookState;
    }
  | {
      type: "learning_nav";
      action:
        | "previous"
        | "next"
        | "goto"
        | "replay"
        | "pause"
        | "resume"
        | "set_mode"
        | "reset_step"
        | "reset_lesson";
      stepIndex?: number;
      mode?: InteractionStyle;
    }
  | {
      type: "udve_action";
      toolName: string;
      args: Record<string, unknown>;
    }
  | {
      type: "udve_animation_nav";
      action:
        | "play"
        | "pause"
        | "resume"
        | "next"
        | "previous"
        | "reset"
        | "goto"
        | "set_speed"
        | "clear";
      stepIndex?: number;
      speed?: number;
    }
  | {
      type: "question_submitted";
      questionId: string;
      prompt: string;
      sceneX: number;
      sceneY: number;
      timestamp: number;
    }
  | {
      type: "ping";
    };

const DEFAULT_NOTEBOOK_ID = "default";
const DEFAULT_PAGE_ID = "page-1";
const MAX_BRIDGE_BODY_BYTES = 2 * 1024 * 1024;

function engineKey(notebookId: string, pageId: string): string {
  return `${notebookId}::${pageId}`;
}

export class DsaBridgeHub {
  private wss: WebSocketServer;
  private engines = new Map<string, DsaStateEngine>();
  private learningEngines = new Map<string, LearningSessionEngine>();
  private pendingOperations = new Map<string, LearningStepOperation[]>();
  private pendingQuestions = new Map<
    string,
    Array<{
      questionId: string;
      prompt: string;
      sceneX: number;
      sceneY: number;
      timestamp: number;
    }>
  >();
  private sessions = new Map<string, InternalBridgeSession>();
  private activeSessionId: string | null = null;
  private attachedServers = new WeakSet<object>();
  private activeHttpMcpSessions = 0;
  private lastStdioActivityAt = 0;
  private bridgeRateLimiter = new SlidingWindowRateLimiter();

  constructor() {
    this.wss = new WebSocketServer({ noServer: true });
    // Ensure default headless engine exists
    this.getOrCreateEngine(DEFAULT_NOTEBOOK_ID, DEFAULT_PAGE_ID);
    this.getOrCreateLearningEngine(DEFAULT_NOTEBOOK_ID, DEFAULT_PAGE_ID);
  }

  private getOrCreateLearningEngine(
    notebookId: string,
    pageId: string,
  ): LearningSessionEngine {
    const key = engineKey(notebookId, pageId);
    let learning = this.learningEngines.get(key);
    if (!learning) {
      learning = new LearningSessionEngine();
      this.learningEngines.set(key, learning);
    }
    return learning;
  }

  private recordPendingOperation(
    notebookId: string,
    pageId: string,
    toolName: string,
    args: Record<string, unknown>,
  ): void {
    const key = engineKey(notebookId, pageId);
    const list = this.pendingOperations.get(key) ?? [];
    list.push({
      id: `op-${Date.now().toString(36)}-${list.length + 1}`,
      tool: toolName,
      args: JSON.parse(JSON.stringify(args)) as Record<string, unknown>,
      summary: toolName,
      timestamp: Date.now(),
    });
    this.pendingOperations.set(key, list);
  }

  private consumePendingOperations(
    notebookId: string,
    pageId: string,
  ): LearningStepOperation[] {
    const key = engineKey(notebookId, pageId);
    const list = this.pendingOperations.get(key) ?? [];
    this.pendingOperations.set(key, []);
    return list;
  }

  public getActiveMcpClientCount(): number {
    const stdioRecent = Date.now() - this.lastStdioActivityAt < 5 * 60_000 ? 1 : 0;
    return this.activeHttpMcpSessions + stdioRecent;
  }

  public setActiveHttpMcpSessions(count: number): void {
    this.activeHttpMcpSessions = Math.max(0, count);
    this.broadcastMcpStatus();
  }

  public touchExternalMcpActivity(): void {
    const prev = this.getActiveMcpClientCount();
    this.lastStdioActivityAt = Date.now();
    if (this.getActiveMcpClientCount() !== prev) {
      this.broadcastMcpStatus();
    }
  }

  private getOrCreateEngine(notebookId: string, pageId: string): DsaStateEngine {
    const key = engineKey(notebookId, pageId);
    let engine = this.engines.get(key);
    if (!engine) {
      engine = new DsaStateEngine(notebookId, pageId);
      this.engines.set(key, engine);
    }
    return engine;
  }

  public attach(httpServer: any): void {
    if (!httpServer || this.attachedServers.has(httpServer)) {
      return;
    }
    this.attachedServers.add(httpServer);

    httpServer.on(
      "upgrade",
      (req: IncomingMessage, socket: Duplex, head: Buffer) => {
        try {
          const url = new URL(
            req.url || "",
            `http://${req.headers.host || "localhost"}`,
          );
          if (url.pathname !== "/ws/mcp") {
            return;
          }
          this.handleUpgrade(req, socket, head, url);
        } catch {
          // Ignore malformed upgrade URLs
        }
      },
    );
  }

  private handleUpgrade(
    req: IncomingMessage,
    socket: Duplex,
    head: Buffer,
    url: URL,
  ): void {
    if (!isWebSocketOriginAllowed(req)) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }
    const auth = verifyMcpRequestAuth(req, url.searchParams.get("token"));
    if (!auth.authorized) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }
    const sessionId =
      url.searchParams.get("sessionId")?.trim() || `sess_${randomUUID().slice(0, 8)}`;
    const notebookId =
      url.searchParams.get("notebookId")?.trim() || DEFAULT_NOTEBOOK_ID;
    const notebookTitle =
      url.searchParams.get("notebookTitle")?.trim() || "DSA Notebook";
    const pageId = url.searchParams.get("pageId")?.trim() || DEFAULT_PAGE_ID;

    this.wss.handleUpgrade(req, socket, head, (ws) => {
      this.registerBrowserSocket(ws, {
        sessionId,
        notebookId,
        notebookTitle,
        pageId,
      });
    });
  }

  private registerBrowserSocket(
    ws: WebSocket,
    meta: {
      sessionId: string;
      notebookId: string;
      notebookTitle: string;
      pageId: string;
    },
  ): void {
    let session = this.sessions.get(meta.sessionId);
    if (!session) {
      session = {
        sessionId: meta.sessionId,
        notebookId: meta.notebookId,
        notebookTitle: meta.notebookTitle,
        pageId: meta.pageId,
        sockets: new Set(),
        lastActiveAt: Date.now(),
      };
      this.sessions.set(meta.sessionId, session);
    } else {
      session.notebookId = meta.notebookId;
      session.notebookTitle = meta.notebookTitle;
      session.pageId = meta.pageId;
      session.lastActiveAt = Date.now();
    }

    session.sockets.add(ws);
    this.activeSessionId = session.sessionId;

    // If an MCP client already created DSA state in the default pre-browser engine,
    // adopt it into the first connected notebook page if that page is currently empty.
    const defaultEngine = this.engines.get(
      engineKey(DEFAULT_NOTEBOOK_ID, DEFAULT_PAGE_ID),
    );
    const targetEngine = this.getOrCreateEngine(session.notebookId, session.pageId);
    const defaultLearning = this.learningEngines.get(
      engineKey(DEFAULT_NOTEBOOK_ID, DEFAULT_PAGE_ID),
    );
    const targetLearning = this.getOrCreateLearningEngine(
      session.notebookId,
      session.pageId,
    );

    if (
      defaultEngine &&
      defaultEngine !== targetEngine &&
      !defaultEngine.isEmpty() &&
      targetEngine.isEmpty()
    ) {
      const snap = defaultEngine.getSnapshot();
      snap.notebookId = session.notebookId;
      snap.pageId = session.pageId;
      targetEngine.loadSnapshot(snap);
      this.engines.set(
        engineKey(DEFAULT_NOTEBOOK_ID, DEFAULT_PAGE_ID),
        new DsaStateEngine(DEFAULT_NOTEBOOK_ID, DEFAULT_PAGE_ID),
      );
      if (defaultLearning?.getState() && !targetLearning.getState()) {
        targetLearning.loadState(defaultLearning.getState());
        defaultLearning.clearSession();
      }
      const defaultOps = this.consumePendingOperations(
        DEFAULT_NOTEBOOK_ID,
        DEFAULT_PAGE_ID,
      );
      if (defaultOps.length > 0) {
        const targetKey = engineKey(session.notebookId, session.pageId);
        this.pendingOperations.set(targetKey, [
          ...(this.pendingOperations.get(targetKey) ?? []),
          ...defaultOps,
        ]);
      }
    }

    this.sendToSocket(ws, {
      type: "dsa_state_snapshot",
      sessionId: session.sessionId,
      notebookId: session.notebookId,
      pageId: session.pageId,
      state: targetEngine.getSnapshot(),
      learningSession: targetLearning.getState(),
      activeMcpClients: this.getActiveMcpClientCount(),
      lastToolCall: session.lastToolCall,
    });

    ws.on("message", (raw) => {
      this.handleBrowserMessage(session!, ws, raw.toString("utf-8"));
    });

    ws.on("close", () => {
      session!.sockets.delete(ws);
      session!.lastActiveAt = Date.now();
      if (this.activeSessionId === session!.sessionId && session!.sockets.size === 0) {
        // Promote another connected session if one exists
        const fallback = Array.from(this.sessions.values()).find(
          (s) => s.sockets.size > 0,
        );
        if (fallback) {
          this.activeSessionId = fallback.sessionId;
        }
      }
    });
  }

  private handleBrowserMessage(
    session: InternalBridgeSession,
    senderSocket: WebSocket,
    raw: string,
  ): void {
    let msg: BrowserToServerMessage;
    try {
      msg = JSON.parse(raw) as BrowserToServerMessage;
    } catch {
      return;
    }

    session.lastActiveAt = Date.now();
    this.activeSessionId = session.sessionId;

    if (msg.type === "ping") {
      if (senderSocket.readyState === WebSocket.OPEN) {
        senderSocket.send(JSON.stringify({ type: "pong" }));
      }
      return;
    }

    if (msg.type === "question_submitted") {
      const key = engineKey(session.notebookId, session.pageId);
      const list = this.pendingQuestions.get(key) ?? [];
      list.push({
        questionId: msg.questionId,
        prompt: String(msg.prompt || "").slice(0, 4000),
        sceneX: Number(msg.sceneX) || 0,
        sceneY: Number(msg.sceneY) || 0,
        timestamp: Number(msg.timestamp) || Date.now(),
      });
      this.pendingQuestions.set(key, list.slice(-50));
      return;
    }

    if (msg.type === "notebook_switch") {
      session.notebookId = msg.notebookId || DEFAULT_NOTEBOOK_ID;
      session.notebookTitle = msg.notebookTitle || session.notebookTitle;
      session.pageId = msg.pageId || DEFAULT_PAGE_ID;
      const engine = this.getOrCreateEngine(session.notebookId, session.pageId);
      const learning = this.getOrCreateLearningEngine(
        session.notebookId,
        session.pageId,
      );
      this.sendToSocket(senderSocket, {
        type: "dsa_state_snapshot",
        sessionId: session.sessionId,
        notebookId: session.notebookId,
        pageId: session.pageId,
        state: engine.getSnapshot(),
        learningSession: learning.getState(),
        activeMcpClients: this.getActiveMcpClientCount(),
        lastToolCall: session.lastToolCall,
      });
      return;
    }

    if (msg.type === "user_canvas_sync") {
      const engine = this.getOrCreateEngine(session.notebookId, session.pageId);
      const learning = this.getOrCreateLearningEngine(
        session.notebookId,
        session.pageId,
      );
      const { semanticChanged, state } = engine.applyUserCanvasSync(msg.payload);
      if (semanticChanged) {
        learning.syncUserModification(state);
        // Broadcast to all sockets (including sender so Modified indicator syncs cleanly)
        this.broadcastStateToNotebook(
          session.notebookId,
          session.pageId,
          "user_canvas_sync",
          state,
          learning.getState(),
        );
      }
      return;
    }

    if (msg.type === "dsa_user_action") {
      const engine = this.getOrCreateEngine(session.notebookId, session.pageId);
      const learning = this.getOrCreateLearningEngine(
        session.notebookId,
        session.pageId,
      );
      try {
        this.applyDsaMutationTool(engine, msg.toolName, msg.args ?? {});
        const latest = engine.getSnapshot();
        learning.syncUserModification(latest);
        this.broadcastStateToNotebook(
          session.notebookId,
          session.pageId,
          msg.toolName,
          latest,
          learning.getState(),
        );
      } catch {
        // Ignore invalid manual shortcut payloads silently in WS handler; UI validates locally too
      }
      return;
    }

    if (msg.type === "dsa_restore_state") {
      const engine = this.getOrCreateEngine(session.notebookId, session.pageId);
      const learning = this.getOrCreateLearningEngine(
        session.notebookId,
        session.pageId,
      );
      try {
        engine.loadSnapshot(msg.state);
        const latest = engine.getSnapshot();
        learning.syncUserModification(latest);
        this.broadcastStateToNotebook(
          session.notebookId,
          session.pageId,
          "dsa_restore_state",
          latest,
          learning.getState(),
        );
      } catch {
        // Ignore invalid restore payloads cleanly
      }
      return;
    }

    if (msg.type === "learning_nav") {
      const engine = this.getOrCreateEngine(session.notebookId, session.pageId);
      const learning = this.getOrCreateLearningEngine(
        session.notebookId,
        session.pageId,
      );
      try {
        let isReplay = false;
        switch (msg.action) {
          case "previous":
            learning.previousStep(engine);
            break;
          case "next":
            learning.nextStep(engine);
            break;
          case "goto":
            if (typeof msg.stepIndex === "number") {
              learning.goToStep(msg.stepIndex, engine);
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
          case "set_mode":
            if (msg.mode) {
              learning.setMode(msg.mode);
            }
            break;
          case "reset_step":
            learning.resetStep(engine, msg.stepIndex);
            break;
          case "reset_lesson":
            learning.resetLesson(engine);
            break;
        }
        this.broadcastStateToNotebook(
          session.notebookId,
          session.pageId,
          `learning_${msg.action}`,
          engine.getSnapshot(),
          learning.getState(),
          undefined,
          isReplay,
        );
      } catch {
        // Ignore out-of-bounds navigation requests cleanly
      }
      return;
    }

    if (msg.type === "udve_action") {
      const engine = this.getOrCreateEngine(session.notebookId, session.pageId);
      const learning = this.getOrCreateLearningEngine(
        session.notebookId,
        session.pageId,
      );
      try {
        const res = this.applyUdveTool(
          engine,
          session.notebookId,
          session.pageId,
          msg.toolName,
          msg.args ?? {},
        );
        if (res && res.mutating) {
          const latest = engine.getSnapshot();
          learning.syncUserModification(latest);
          this.broadcastStateToNotebook(
            session.notebookId,
            session.pageId,
            msg.toolName,
            latest,
            learning.getState(),
          );
        }
      } catch {
        // Ignore invalid UI-triggered UDVE mutations cleanly
      }
      return;
    }

    if (msg.type === "udve_animation_nav") {
      const engine = this.getOrCreateEngine(session.notebookId, session.pageId);
      const learning = this.getOrCreateLearningEngine(
        session.notebookId,
        session.pageId,
      );
      try {
        engine.runUdveOperation((udve) =>
          defaultVisualOperationService.animation.control(udve, msg.action, {
            stepIndex: msg.stepIndex,
            speed: msg.speed,
          }),
        );
        const latest = engine.getSnapshot();
        this.broadcastStateToNotebook(
          session.notebookId,
          session.pageId,
          `udve_animation_${msg.action}`,
          latest,
          learning.getState(),
        );
      } catch {
        // Ignore out-of-bounds animation navigation cleanly
      }
    }
  }

  private sendToSocket(ws: WebSocket, msg: ServerToBrowserMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  private broadcastMcpStatus(): void {
    const msg: ServerToBrowserMessage = {
      type: "mcp_client_status",
      activeMcpClients: this.getActiveMcpClientCount(),
    };
    for (const session of this.sessions.values()) {
      for (const ws of session.sockets) {
        this.sendToSocket(ws, msg);
      }
    }
  }

  private broadcastStateToNotebook(
    notebookId: string,
    pageId: string,
    toolName: string,
    state: DsaNotebookState,
    learningSession: LearningSessionState | null,
    excludeSocket?: WebSocket,
    replay?: boolean,
  ): void {
    const timestamp = Date.now();
    for (const session of this.sessions.values()) {
      if (session.notebookId !== notebookId || session.pageId !== pageId) {
        continue;
      }
      const msg: ServerToBrowserMessage = {
        type: "dsa_state_update",
        sessionId: session.sessionId,
        notebookId,
        pageId,
        toolName,
        state,
        learningSession,
        ...(replay ? { replay: true } : {}),
        timestamp,
      };
      for (const ws of session.sockets) {
        if (excludeSocket && ws === excludeSocket) continue;
        this.sendToSocket(ws, msg);
      }
    }
  }

  public listSessions(): BridgeSessionInfo[] {
    return Array.from(this.sessions.values())
      .map((s) => ({
        sessionId: s.sessionId,
        notebookId: s.notebookId,
        notebookTitle: s.notebookTitle,
        pageId: s.pageId,
        connected: s.sockets.size > 0,
        socketCount: s.sockets.size,
        lastActiveAt: s.lastActiveAt,
        lastToolCall: s.lastToolCall,
      }))
      .sort((a, b) => b.lastActiveAt - a.lastActiveAt);
  }

  private resolveTarget(args: Record<string, unknown>): {
    sessionId: string;
    notebookId: string;
    pageId: string;
    engine: DsaStateEngine;
    session?: InternalBridgeSession;
  } {
    const requestedSessionId =
      typeof args.sessionId === "string" ? args.sessionId.trim() : "";
    const requestedNotebookId =
      typeof args.notebookId === "string" ? args.notebookId.trim() : "";
    const requestedPageId =
      typeof args.pageId === "string" ? args.pageId.trim() : "";

    if (requestedSessionId) {
      const session = this.sessions.get(requestedSessionId);
      if (!session) {
        throw new DsaStateError(
          "SESSION_NOT_FOUND",
          `Session '${requestedSessionId}' was not found.`,
          {
            sessionId: requestedSessionId,
            activeSessions: this.listSessions(),
          },
        );
      }
      const pageId = requestedPageId || session.pageId;
      return {
        sessionId: session.sessionId,
        notebookId: session.notebookId,
        pageId,
        engine: this.getOrCreateEngine(session.notebookId, pageId),
        session,
      };
    }

    if (requestedNotebookId) {
      const matching = Array.from(this.sessions.values()).find(
        (s) => s.notebookId === requestedNotebookId && s.sockets.size > 0,
      );
      const pageId = requestedPageId || matching?.pageId || DEFAULT_PAGE_ID;
      return {
        sessionId: matching?.sessionId || "headless",
        notebookId: requestedNotebookId,
        pageId,
        engine: this.getOrCreateEngine(requestedNotebookId, pageId),
        session: matching,
      };
    }

    // Prefer active connected browser session
    if (this.activeSessionId) {
      const active = this.sessions.get(this.activeSessionId);
      if (active && active.sockets.size > 0) {
        const pageId = requestedPageId || active.pageId;
        return {
          sessionId: active.sessionId,
          notebookId: active.notebookId,
          pageId,
          engine: this.getOrCreateEngine(active.notebookId, pageId),
          session: active,
        };
      }
    }

    const anyConnected = Array.from(this.sessions.values())
      .filter((s) => s.sockets.size > 0)
      .sort((a, b) => b.lastActiveAt - a.lastActiveAt)[0];

    if (anyConnected) {
      const pageId = requestedPageId || anyConnected.pageId;
      this.activeSessionId = anyConnected.sessionId;
      return {
        sessionId: anyConnected.sessionId,
        notebookId: anyConnected.notebookId,
        pageId,
        engine: this.getOrCreateEngine(anyConnected.notebookId, pageId),
        session: anyConnected,
      };
    }

    // Headless / pre-browser fallback
    const pageId = requestedPageId || DEFAULT_PAGE_ID;
    return {
      sessionId: "default",
      notebookId: DEFAULT_NOTEBOOK_ID,
      pageId,
      engine: this.getOrCreateEngine(DEFAULT_NOTEBOOK_ID, pageId),
    };
  }

  private applyDsaMutationTool(
    engine: DsaStateEngine,
    toolName: string,
    args: Record<string, unknown>,
  ): Record<string, unknown> | null {
    switch (toolName) {
      case "create_array":
        return engine.createArray({
          id: args.id as string | undefined,
          label: args.label as string | undefined,
          values: args.values as DsaPrimitiveValue[],
          overwrite: args.overwrite as boolean | undefined,
        });
      case "update_array_element":
        return engine.updateArrayElement({
          arrayId: args.arrayId as string,
          index: args.index as number,
          value: args.value as DsaPrimitiveValue,
        });
      case "insert_element":
        return engine.insertElement({
          arrayId: args.arrayId as string,
          index: args.index as number,
          value: args.value as DsaPrimitiveValue,
        });
      case "remove_element":
        return engine.removeElement({
          arrayId: args.arrayId as string,
          index: args.index as number,
        });
      case "swap_elements":
        return engine.swapElements({
          arrayId: args.arrayId as string,
          indexA: args.indexA as number,
          indexB: args.indexB as number,
        });
      case "create_pointer":
        return engine.createPointer({
          id: args.id as string | undefined,
          name: args.name as string,
          arrayId: args.arrayId as string,
          index: args.index as number,
          bindingMode: args.bindingMode as PointerBindingMode | undefined,
          placement: args.placement as PointerPlacement | undefined,
          color: args.color as string | undefined,
          overwrite: args.overwrite as boolean | undefined,
        });
      case "move_pointer":
        return engine.movePointer({
          pointerId: args.pointerId as string,
          index: args.index as number,
          arrayId: args.arrayId as string | undefined,
          placement: args.placement as PointerPlacement | undefined,
        });
      case "remove_pointer":
        return engine.removePointer({
          pointerId: args.pointerId as string,
        });
      case "create_variable":
        return engine.createVariable({
          name: args.name as string,
          value: args.value as DsaPrimitiveValue,
          label: args.label as string | undefined,
          highlight: args.highlight as DsaHighlightStyle | undefined,
          overwrite: args.overwrite as boolean | undefined,
        });
      case "set_variable":
        return engine.setVariable({
          name: args.name as string,
          value: args.value as DsaPrimitiveValue,
          highlight: args.highlight as DsaHighlightStyle | undefined,
          createIfMissing: args.createIfMissing as boolean | undefined,
        });
      case "compare_elements":
        return engine.compareElements({
          left: args.left as ComparisonOperandRef,
          right: args.right as ComparisonOperandRef,
          operator: args.operator as ComparisonOperator | undefined,
          label: args.label as string | undefined,
          highlightOperands: args.highlightOperands as boolean | undefined,
          append: args.append as boolean | undefined,
        });
      case "highlight_elements":
        return engine.highlightElements({
          arrayId: args.arrayId as string,
          indices: args.indices as number[],
          style: args.style as DsaHighlightStyle | undefined,
          label: args.label as string | undefined,
          replace: args.replace as boolean | undefined,
        });
      case "clear_highlights":
        return engine.clearHighlights({
          arrayId: args.arrayId as string | undefined,
          clearComparisons: args.clearComparisons as boolean | undefined,
        });
      case "rename_array":
        return engine.renameArray({
          arrayId: args.arrayId as string,
          label: args.label as string,
        });
      case "duplicate_array":
        return engine.duplicateArray({
          arrayId: args.arrayId as string,
          newId: args.newId as string | undefined,
          label: args.label as string | undefined,
        });
      case "remove_array":
        return engine.removeArray({
          arrayId: args.arrayId as string,
        });
      case "update_pointer":
        return engine.updatePointer({
          pointerId: args.pointerId as string,
          name: args.name as string | undefined,
          arrayId: args.arrayId as string | undefined,
          index: args.index as number | undefined,
          bindingMode: args.bindingMode as PointerBindingMode | undefined,
        });
      case "rename_variable":
        return engine.renameVariable({
          oldName: args.oldName as string,
          newName: args.newName as string,
        });
      case "remove_variable":
        return engine.removeVariable({
          name: args.name as string,
        });
      default:
        return null;
    }
  }

  private applyUdveTool(
    engine: DsaStateEngine,
    notebookId: string,
    pageId: string,
    toolName: string,
    args: Record<string, unknown>,
  ): { mutating: boolean; payload: Record<string, unknown> } | null {
    const ops = defaultVisualOperationService;

    switch (toolName) {
      case "discover_components": {
        const catalog = ops.registry.getCatalogSummary({
          category: args.category as VisualComponentCategory | undefined,
          type: args.type as string | undefined,
          includeSchemas: args.includeSchemas as boolean | undefined,
        });
        return { mutating: false, payload: catalog };
      }

      case "create_components": {
        const result = engine.runUdveOperation((udve) => {
          const items = Array.isArray(args.components)
            ? (args.components as CreateInstanceInput[])
            : args.type
              ? [args as unknown as CreateInstanceInput]
              : [];
          if (items.length === 0) {
            throw new DsaStateError(
              "INVALID_INPUT",
              "create_components requires a non-empty 'components' array.",
            );
          }
          const created = items.map((item) =>
            ops.instances.create(udve, item, { overwrite: Boolean(args.overwrite) }),
          );
          const inlineRels = Array.isArray(args.relationships)
            ? (args.relationships as Array<{
                id?: string;
                kind?: RelationshipKind;
                sourceId: string;
                targetId: string;
                label?: string;
                weight?: number | string;
                direction?: RelationshipDirection;
                curved?: boolean;
                visualState?: VisualStateKind;
              }>)
            : [];
          const createdRels = inlineRels.map((rel) =>
            ops.relationships.create(udve, {
              ...rel,
              overwrite: Boolean(args.overwrite),
            }),
          );
          let layoutResult: Record<string, unknown> | undefined;
          if (typeof args.layout === "string" && args.layout.trim()) {
            layoutResult = ops.layout.arrange(udve, {
              strategy: args.layout as LayoutStrategy,
              componentIds: created.map((c) => c.id),
              origin: args.origin as Position2D | undefined,
              rootId: args.rootId as string | undefined,
              columns: args.columns as number | undefined,
            });
          }
          return {
            components: created,
            relationships: createdRels,
            ...(layoutResult ? { layout: layoutResult } : {}),
          };
        });
        return { mutating: true, payload: result };
      }

      case "update_components": {
        const result = engine.runUdveOperation((udve) => {
          const updates = Array.isArray(args.updates)
            ? (args.updates as Array<Record<string, unknown>>)
            : args.id
              ? [args]
              : [];
          if (updates.length === 0) {
            throw new DsaStateError(
              "INVALID_INPUT",
              "update_components requires 'updates' array or component 'id'.",
            );
          }
          const updated = updates.map((u) => {
            const id = String(u.id ?? "");
            const inst = ops.instances.update(udve, id, {
              position: u.position as Partial<Position2D> | undefined,
              dimensions: u.dimensions as Partial<{ width: number; height: number }> | undefined,
              properties: u.properties as Record<string, unknown> | undefined,
              replaceProperties: Boolean(u.replaceProperties),
              visualState: u.visualState as VisualStateKind | undefined,
              zOrder: u.zOrder as number | undefined,
              groupId: u.groupId as string | null | undefined,
              metadata: u.metadata as Record<string, unknown> | undefined,
              expectedVersion: u.expectedVersion as number | undefined,
            });
            ops.relationships.reanchorForComponent(udve, id);
            return inst;
          });
          return { components: updated };
        });
        return { mutating: true, payload: result };
      }

      case "delete_components": {
        const result = engine.runUdveOperation((udve) => {
          const ids = Array.isArray(args.ids)
            ? (args.ids as string[])
            : args.id
              ? [String(args.id)]
              : [];
          const removedComponents = [];
          const removedRelationships = [];
          for (const id of ids) {
            removedComponents.push(ops.instances.delete(udve, id));
            removedRelationships.push(...ops.relationships.removeDependents(udve, id));
          }
          return { removedComponents, removedRelationships };
        });
        return { mutating: true, payload: result };
      }

      case "manage_relationships": {
        const action = String(args.action ?? "list");
        if (action === "list") {
          const list = ops.relationships.list(engine.getUdveState(), {
            sourceId: args.sourceId as string | undefined,
            targetId: args.targetId as string | undefined,
            componentId: args.componentId as string | undefined,
            kind: args.kind as RelationshipKind | undefined,
            visualState: args.visualState as VisualStateKind | undefined,
          });
          return { mutating: false, payload: { relationships: list } };
        }
        const result = engine.runUdveOperation((udve) => {
          if (action === "create") {
            const rels = Array.isArray(args.relationships)
              ? (args.relationships as Array<Record<string, unknown>>)
              : [args];
            const created = rels.map((r) =>
              ops.relationships.create(udve, {
                id: r.id as string | undefined,
                kind: r.kind as RelationshipKind | undefined,
                sourceId: String(r.sourceId ?? ""),
                targetId: String(r.targetId ?? ""),
                label: r.label as string | undefined,
                weight: r.weight as number | string | undefined,
                direction: r.direction as RelationshipDirection | undefined,
                curved: r.curved as boolean | undefined,
                visualState: r.visualState as VisualStateKind | undefined,
                style: r.style as VisualRelationship["style"] | undefined,
                metadata: r.metadata as Record<string, unknown> | undefined,
                overwrite: Boolean(r.overwrite ?? args.overwrite),
              }),
            );
            return { relationships: created };
          }
          if (action === "update") {
            const rel = ops.relationships.update(udve, String(args.id ?? ""), {
              kind: args.kind as RelationshipKind | undefined,
              sourceId: args.sourceId as string | undefined,
              targetId: args.targetId as string | undefined,
              label: args.label as string | undefined,
              weight: args.weight as number | string | null | undefined,
              direction: args.direction as RelationshipDirection | undefined,
              curved: args.curved as boolean | undefined,
              visualState: args.visualState as VisualStateKind | undefined,
              style: args.style as VisualRelationship["style"] | undefined,
              metadata: args.metadata as Record<string, unknown> | undefined,
            });
            return { relationship: rel };
          }
          if (action === "delete" || action === "disconnect") {
            if (typeof args.id === "string" && args.id.trim()) {
              return { removed: [ops.relationships.delete(udve, args.id.trim())] };
            }
            return {
              removed: ops.relationships.disconnectBetween(
                udve,
                String(args.sourceId ?? ""),
                String(args.targetId ?? ""),
                args.kind as RelationshipKind | undefined,
              ),
            };
          }
          throw new DsaStateError("INVALID_ACTION", `Unsupported relationship action '${action}'.`);
        });
        return { mutating: true, payload: result };
      }

      case "apply_visual_state": {
        const result = engine.runUdveOperation((udve) => {
          if (args.clear) {
            return ops.executeOperation(udve, {
              op: "clear_highlights",
              args: {
                componentIds: args.componentIds,
                includeRelationships: args.includeRelationships,
              },
            });
          }
          const visualState = (args.visualState ?? "current") as VisualStateKind;
          const compIds = Array.isArray(args.componentIds) ? (args.componentIds as string[]) : [];
          const relIds = Array.isArray(args.relationshipIds) ? (args.relationshipIds as string[]) : [];
          const updatedComponents = compIds.map((id) =>
            ops.instances.update(udve, id, { visualState }),
          );
          const updatedRelationships = relIds.map((id) =>
            ops.relationships.update(udve, id, { visualState }),
          );
          if (typeof args.groupId === "string" && args.groupId.trim()) {
            const groupRes = ops.executeOperation(udve, {
              op: "highlight_group",
              args: { groupId: args.groupId.trim(), visualState },
            });
            return {
              components: updatedComponents,
              relationships: updatedRelationships,
              group: groupRes.group,
            };
          }
          return {
            components: updatedComponents,
            relationships: updatedRelationships,
          };
        });
        return { mutating: true, payload: result };
      }

      case "arrange_layout": {
        const result = engine.runUdveOperation((udve) => {
          if (args.fitToViewOnly) {
            return {
              fitToView: ops.layout.fitToView(
                udve,
                args.viewport as { width: number; height: number; padding: number } | undefined,
              ),
            };
          }
          if (args.align) {
            return {
              alignedIds: ops.layout.align(
                udve,
                Array.isArray(args.componentIds) ? (args.componentIds as string[]) : [],
                args.align as "left" | "center" | "right" | "top" | "middle" | "bottom",
              ),
            };
          }
          if (args.distribute) {
            return {
              distributedIds: ops.layout.distribute(
                udve,
                Array.isArray(args.componentIds) ? (args.componentIds as string[]) : [],
                args.distribute as "horizontal" | "vertical",
              ),
            };
          }
          const layout = ops.layout.arrange(udve, {
            strategy: (args.strategy as LayoutStrategy) ?? "horizontal",
            componentIds: args.componentIds as string[] | undefined,
            origin: args.origin as Position2D | undefined,
            spacingX: args.spacingX as number | undefined,
            spacingY: args.spacingY as number | undefined,
            columns: args.columns as number | undefined,
            rootId: args.rootId as string | undefined,
            radius: args.radius as number | undefined,
            iterations: args.iterations as number | undefined,
            respectOverrides: args.respectOverrides as boolean | undefined,
            overrides: args.overrides as Record<string, Position2D> | undefined,
          });
          return {
            ...layout,
            fitToView: ops.layout.fitToView(udve),
          };
        });
        return { mutating: true, payload: result };
      }

      case "execute_visual_batch": {
        const operations = Array.isArray(args.operations)
          ? (args.operations as UdveOperation[])
          : [];
        const result = engine.runUdveOperation((udve) =>
          ops.executeBatch(udve, operations, {
            atomic: args.atomic !== false,
            recordAnimationStep: args.recordAnimationStep as
              | {
                  title?: string;
                  explanation: string;
                  durationMs?: number;
                  actions?: AnimationAction[];
                }
              | undefined,
          }),
        );
        return { mutating: true, payload: result };
      }

      case "animate_step": {
        const result = engine.runUdveOperation((udve) => {
          const operations = Array.isArray(args.operations)
            ? (args.operations as UdveOperation[])
            : [];
          if (operations.length > 0) {
            ops.executeBatch(udve, operations, { atomic: true });
          }
          const step = ops.animation.recordStep(udve, {
            title: args.title as string | undefined,
            explanation: String(args.explanation ?? "Step"),
            durationMs: args.durationMs as number | undefined,
            operations,
            actions: Array.isArray(args.actions) ? (args.actions as AnimationAction[]) : undefined,
            highlightedIds: Array.isArray(args.highlightedIds)
              ? (args.highlightedIds as string[])
              : undefined,
          });
          return {
            step,
            totalSteps: udve.animation.steps.length,
            currentStepIndex: udve.animation.currentStepIndex,
          };
        });
        return { mutating: true, payload: result };
      }

      case "control_animation": {
        const result = engine.runUdveOperation((udve) =>
          ops.animation.control(
            udve,
            args.action as
              | "play"
              | "pause"
              | "resume"
              | "next"
              | "previous"
              | "reset"
              | "goto"
              | "set_speed"
              | "clear",
            {
              stepIndex: args.stepIndex as number | undefined,
              speed: args.speed as number | undefined,
            },
          ),
        );
        return { mutating: true, payload: result };
      }

      case "manage_groups": {
        const action = String(args.action ?? "list");
        if (action === "list") {
          return {
            mutating: false,
            payload: { groups: Object.values(engine.getUdveState().groups) },
          };
        }
        const result = engine.runUdveOperation((udve) => {
          if (action === "create") {
            return {
              group: ops.instances.createGroup(udve, {
                id: args.id as string | undefined,
                label: String(args.label ?? "Group"),
                memberIds: Array.isArray(args.memberIds) ? (args.memberIds as string[]) : [],
                color: args.color as string | undefined,
                backgroundColor: args.backgroundColor as string | undefined,
                padding: args.padding as number | undefined,
              }),
            };
          }
          if (action === "update") {
            return {
              group: ops.instances.updateGroup(udve, String(args.id ?? ""), {
                label: args.label as string | undefined,
                addMemberIds: args.addMemberIds as string[] | undefined,
                removeMemberIds: args.removeMemberIds as string[] | undefined,
                color: args.color as string | undefined,
                backgroundColor: args.backgroundColor as string | undefined,
                padding: args.padding as number | undefined,
              }),
            };
          }
          if (action === "delete") {
            return { removedGroup: ops.instances.deleteGroup(udve, String(args.id ?? "")) };
          }
          throw new DsaStateError("INVALID_ACTION", `Unsupported group action '${action}'.`);
        });
        return { mutating: true, payload: result };
      }

      case "get_visualization_state": {
        const summary = ops.getVisualizationSummary(engine.getUdveState(), {
          category: args.category as VisualComponentCategory | undefined,
          type: args.type as string | undefined,
          groupId: args.groupId as string | undefined,
          visualState: args.visualState as VisualStateKind | undefined,
        });
        const fullState = engine.getCanvasState();
        return {
          mutating: false,
          payload: {
            ...summary,
            userAnnotations: fullState.userAnnotations,
            selection: fullState.selection,
          },
        };
      }

      case "inspect_component": {
        const udve = engine.getUdveState();
        if (typeof args.id === "string" && args.id.trim()) {
          const component = ops.instances.get(udve, args.id.trim());
          const relationships = ops.relationships.list(udve, { componentId: component.id });
          const metadata = ops.registry.get(component.type).getMetadata();
          return {
            mutating: false,
            payload: { component, relationships, metadata },
          };
        }
        const components = ops.instances.list(udve, {
          category: args.category as VisualComponentCategory | undefined,
          type: args.type as string | undefined,
          groupId: args.groupId as string | undefined,
          visualState: args.visualState as VisualStateKind | undefined,
        });
        return { mutating: false, payload: { count: components.length, components } };
      }

      case "manage_visualization_session": {
        const action = String(args.action ?? "list") as
          | "create"
          | "init"
          | "save"
          | "restore"
          | "reset"
          | "list"
          | "close";
        const mutating = action !== "list";
        const result = engine.runUdveOperation(
          (udve) =>
            ops.manageSession(udve, action, {
              id: args.id as string | undefined,
              name: args.name as string | undefined,
              domain: args.domain as string | undefined,
              notebookId,
              pageId,
              metadata: args.metadata as Record<string, unknown> | undefined,
            }),
          mutating,
        );
        return { mutating, payload: result };
      }

      default:
        return null;
    }
  }

  public async executeTool(
    toolName: string,
    args: Record<string, unknown> = {},
  ): Promise<Record<string, unknown>> {
    this.touchExternalMcpActivity();

    if (toolName === "list_sessions") {
      return {
        activeSessionId: this.activeSessionId,
        sessions: this.listSessions(),
      };
    }

    if (toolName === "discover_components") {
      const catalog = defaultVisualOperationService.registry.getCatalogSummary({
        category: args.category as VisualComponentCategory | undefined,
        type: args.type as string | undefined,
        includeSchemas: args.includeSchemas as boolean | undefined,
      });
      return { ...catalog };
    }

    const target = this.resolveTarget(args);
    const { engine, notebookId, pageId, sessionId, session } = target;
    const learningEngine = this.getOrCreateLearningEngine(notebookId, pageId);

    let mutating = false;
    let isReplay = false;
    let payload: Record<string, unknown>;

    const udveResult = this.applyUdveTool(engine, notebookId, pageId, toolName, args);
    const dsaMutationPayload = udveResult
      ? null
      : this.applyDsaMutationTool(engine, toolName, args);
    if (udveResult) {
      mutating = udveResult.mutating;
      payload = udveResult.payload;
      if (mutating) {
        this.recordPendingOperation(notebookId, pageId, toolName, args);
      }
    } else if (dsaMutationPayload !== null) {
      mutating = true;
      payload = dsaMutationPayload;
      this.recordPendingOperation(notebookId, pageId, toolName, args);
    } else {
      switch (toolName) {
        case "get_array": {
          payload = engine.getArray(args.arrayId as string);
          break;
        }
        case "get_canvas_state": {
          payload = {
            state: engine.getCanvasState(),
            learningSession: learningEngine.getState(),
            learningProgress: learningEngine.getProgress(),
          };
          break;
        }
        case "list_structures": {
          payload = engine.listStructures();
          break;
        }
        case "create_learning_session": {
          mutating = true;
          const initialExplanation = args.initialExplanation as
            | string
            | undefined;
          const ops = initialExplanation
            ? this.consumePendingOperations(notebookId, pageId)
            : undefined;
          const created = learningEngine.createSession({
            id: args.id as string | undefined,
            title: args.title as string,
            topic: args.topic as string | undefined,
            initialExplanation,
            initialStepTitle: args.initialStepTitle as string | undefined,
            mode: args.mode as InteractionStyle | undefined,
            snapshot: initialExplanation ? engine.getSnapshot() : undefined,
            operations: ops,
          });
          payload = {
            session: created,
            progress: learningEngine.getProgress(),
          };
          break;
        }
        case "add_learning_step": {
          mutating = true;
          const providedOps = Array.isArray(args.operations)
            ? (args.operations as LearningStepOperation[])
            : undefined;
          const ops =
            providedOps ?? this.consumePendingOperations(notebookId, pageId);
          const step = learningEngine.addStep({
            id: args.id as string | undefined,
            title: args.title as string | undefined,
            explanation: args.explanation as string,
            snapshot: engine.getSnapshot(),
            operations: ops,
          });
          payload = {
            step,
            session: learningEngine.getState(),
            progress: learningEngine.getProgress(),
          };
          break;
        }
        case "get_learning_session": {
          payload = {
            session: learningEngine.getState(),
            currentStep: learningEngine.getCurrentStep(),
            progress: learningEngine.getProgress(),
          };
          break;
        }
        case "go_to_learning_step": {
          mutating = true;
          const nav = learningEngine.goToStep(args.stepIndex as number, engine);
          payload = {
            session: nav.session,
            step: nav.step,
            state: nav.restoredState,
            progress: learningEngine.getProgress(),
          };
          break;
        }
        case "next_learning_step": {
          mutating = true;
          const nav = learningEngine.nextStep(engine);
          payload = {
            session: nav.session,
            step: nav.step,
            state: nav.restoredState,
            progress: learningEngine.getProgress(),
          };
          break;
        }
        case "previous_learning_step": {
          mutating = true;
          const nav = learningEngine.previousStep(engine);
          payload = {
            session: nav.session,
            step: nav.step,
            state: nav.restoredState,
            progress: learningEngine.getProgress(),
          };
          break;
        }
        case "update_learning_explanation": {
          mutating = true;
          const step = learningEngine.updateExplanation({
            explanation: args.explanation as string,
            title: args.title as string | undefined,
            stepIndex: args.stepIndex as number | undefined,
          });
          payload = {
            step,
            session: learningEngine.getState(),
            progress: learningEngine.getProgress(),
          };
          break;
        }
        case "get_learning_progress": {
          payload = {
            progress: learningEngine.getProgress(),
            currentStep: learningEngine.getCurrentStep(),
          };
          break;
        }
        case "get_pending_questions": {
          const key = engineKey(notebookId, pageId);
          payload = {
            questions: this.pendingQuestions.get(key) ?? [],
          };
          break;
        }
        default: {
          throw new DsaStateError(
            "UNKNOWN_TOOL",
            `Unknown DSA MCP tool '${toolName}'.`,
            { toolName },
          );
        }
      }
    }

    const latest = engine.getSnapshot();
    const latestSession = learningEngine.getState();
    if (mutating) {
      if (session) {
        session.lastToolCall = { tool: toolName, timestamp: Date.now() };
        session.lastActiveAt = Date.now();
      }
      this.broadcastStateToNotebook(
        notebookId,
        pageId,
        toolName,
        latest,
        latestSession,
        undefined,
        isReplay,
      );
    }

    return {
      sessionId,
      notebookId,
      pageId,
      version: latest.version,
      browserConnected: Boolean(session && session.sockets.size > 0),
      ...payload,
    };
  }

  public async handleBridgeHttp(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<boolean> {
    const rawUrl = req.url || "/";
    const pathPart = rawUrl.split("?")[0];
    if (!pathPart.startsWith("/api/mcp-bridge")) {
      return false;
    }

    const corsOrigin = resolveAllowedCorsOrigin(req);
    res.setHeader("Access-Control-Allow-Origin", corsOrigin);
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-MCP-Token, X-UDVE-Token",
    );
    if (req.method === "OPTIONS") {
      res.statusCode = 204;
      res.end();
      return true;
    }

    if (req.method === "GET" && pathPart === "/api/mcp-bridge/health") {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          ok: true,
          activeSessionId: this.activeSessionId,
          sessions: this.listSessions(),
          activeMcpClients: this.getActiveMcpClientCount(),
        }),
      );
      return true;
    }

    const auth = verifyMcpRequestAuth(req);
    if (!auth.authorized) {
      res.statusCode = 401;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          ok: false,
          error: { code: "UNAUTHORIZED", message: auth.reason ?? "Unauthorized" },
        }),
      );
      return true;
    }

    if (req.method === "GET" && pathPart === "/api/mcp-bridge/sessions") {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          ok: true,
          activeSessionId: this.activeSessionId,
          sessions: this.listSessions(),
        }),
      );
      return true;
    }

    if (req.method === "POST" && pathPart === "/api/mcp-bridge/execute") {
      const rate = this.bridgeRateLimiter.check(this.bridgeRateLimiter.getClientKey(req));
      if (!rate.allowed) {
        res.statusCode = 429;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            ok: false,
            error: {
              code: "RATE_LIMITED",
              message: "Too many MCP bridge requests.",
              details: { retryAfterMs: rate.retryAfterMs },
            },
          }),
        );
        return true;
      }

      let rawBody = "";
      let totalBytes = 0;

      try {
        await new Promise<void>((resolve, reject) => {
          req.on("data", (chunk: Buffer) => {
            totalBytes += chunk.length;
            if (totalBytes > Math.max(MAX_BRIDGE_BODY_BYTES, UDVE_SECURITY_LIMITS.MAX_HTTP_BODY_BYTES)) {
              reject(new DsaStateError("BODY_TOO_LARGE", "Request body exceeds limit."));
              return;
            }
            rawBody += chunk.toString("utf-8");
          });
          req.on("end", () => resolve());
          req.on("error", reject);
        });

        const parsed = rawBody ? JSON.parse(rawBody) : {};
        const tool = typeof parsed.tool === "string" ? parsed.tool : "";
        const args =
          parsed.args && typeof parsed.args === "object" ? parsed.args : {};
        const result = await this.executeTool(tool, args);

        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ ok: true, result }));
      } catch (err) {
        const isDsaErr = err instanceof DsaStateError;
        res.statusCode = isDsaErr ? 400 : 500;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            ok: false,
            error: {
              code: isDsaErr ? err.code : "BRIDGE_EXECUTION_ERROR",
              message: err instanceof Error ? err.message : String(err),
              details: isDsaErr ? err.details : undefined,
            },
          }),
        );
      }
      return true;
    }

    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ok: false, error: { code: "NOT_FOUND", message: "Bridge route not found" } }));
    return true;
  }

  public close(): void {
    for (const session of this.sessions.values()) {
      for (const ws of session.sockets) {
        ws.terminate();
      }
      session.sockets.clear();
    }
    this.wss.close();
  }
}

export const dsaBridgeHub = new DsaBridgeHub();
