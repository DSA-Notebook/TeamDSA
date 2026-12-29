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
  executeDsaMutation,
  type DsaNotebookState,
} from "../dsa/dsaStateModel";
import {
  LearningSessionEngine,
  type LearningSessionState,
  type LearningStepOperation,
} from "../dsa/learningSessionModel";
import type { NotebookBlock } from "../dsa/notebookBlockModel";
import type { StudentPreferences } from "../dsa/studentPreferences";
import type { Bounds } from "../dsa/workspaceLayout";
import { handleBrowserMessage as handleBrowserMessageImpl } from "./bridge/browserWsHandlers";
import {
  DEFAULT_NOTEBOOK_ID,
  DEFAULT_PAGE_ID,
  engineKey,
  type BatchUpdate,
  type BridgeSessionInfo,
  type BrowserToServerMessage,
  type DsaBridgeHubCtx,
  type InternalBridgeSession,
  type ServerToBrowserMessage,
  type UndoBatch,
} from "./bridge/protocolTypes";
import {
  executeBridgeTool,
  handleBridgeHttpRequest,
} from "./bridge/toolDispatch";

export type { BridgeSessionInfo, BrowserToServerMessage, ServerToBrowserMessage };

export class DsaBridgeHub {
  private wss: WebSocketServer;
  private batches = new Map<string,UndoBatch>();
  private workspaceBounds = new Map<string,{obstacles:Bounds[];measured:Record<string,number>}>();
  private pausedPages = new Set<string>();
  private engines = new Map<string, DsaStateEngine>();
  private learningEngines = new Map<string, LearningSessionEngine>();
  private preferences = new Map<string,StudentPreferences>();
  private notebookBlocksByPage = new Map<string, NotebookBlock[]>();
  private pendingOperations = new Map<string, LearningStepOperation[]>();
  private sessions = new Map<string, InternalBridgeSession>();
  private activeSessionId: string | null = null;
  private attachedServers = new WeakSet<object>();
  private activeHttpMcpSessions = 0;
  private lastStdioActivityAt = 0;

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
      aiWritesPaused: this.pausedPages.has(engineKey(session.notebookId, session.pageId)),
      sessionId: session.sessionId,
      notebookId: session.notebookId,
      pageId: session.pageId,
      state: targetEngine.getSnapshot(),
      learningSession: targetLearning.getState(),
      notebookBlocks: this.getNotebookBlocks(session.notebookId, session.pageId),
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
    return handleBrowserMessageImpl.call(
      this as unknown as DsaBridgeHubCtx,
      session,
      senderSocket,
      raw,
    );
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
    batch?: BatchUpdate,
  ): void {
    const timestamp = Date.now();
    for (const session of this.sessions.values()) {
      if (session.notebookId !== notebookId || session.pageId !== pageId) {
        continue;
      }
      const msg: ServerToBrowserMessage = {
        type: "dsa_state_update",
        aiWritesPaused: this.pausedPages.has(engineKey(notebookId, pageId)),
        sessionId: session.sessionId,
        notebookId,
        pageId,
        toolName,
        state,
        learningSession,
        ...(replay ? { replay: true } : {}),
        ...(batch ? {batch} : {}),
        timestamp,
      };
      for (const ws of session.sockets) {
        if (excludeSocket && ws === excludeSocket) continue;
        this.sendToSocket(ws, msg);
      }
    }
  }

  private getNotebookBlocks(notebookId: string, pageId: string): NotebookBlock[] {
    const blocks = this.notebookBlocksByPage.get(engineKey(notebookId, pageId));
    return blocks ? (JSON.parse(JSON.stringify(blocks)) as NotebookBlock[]) : [];
  }

  private setNotebookBlocks(
    notebookId: string,
    pageId: string,
    blocks: readonly NotebookBlock[],
  ): NotebookBlock[] {
    const cloned = JSON.parse(JSON.stringify(blocks)) as NotebookBlock[];
    this.notebookBlocksByPage.set(engineKey(notebookId, pageId), cloned);
    return cloned;
  }

  private broadcastNotebookBlocksToNotebook(
    notebookId: string,
    pageId: string,
    toolName: string,
    blocks: NotebookBlock[],
  ): void {
    const timestamp = Date.now();
    for (const session of this.sessions.values()) {
      if (session.notebookId !== notebookId || session.pageId !== pageId) {
        continue;
      }
      const msg: ServerToBrowserMessage = {
        type: "notebook_blocks_update",
        sessionId: session.sessionId,
        notebookId,
        pageId,
        toolName,
        blocks,
        timestamp,
      };
      for (const ws of session.sockets) {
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
    return executeDsaMutation(engine, toolName, args);
  }


  public async executeTool(
    toolName: string,
    args: Record<string, unknown> = {},
  ): Promise<Record<string, unknown>> {
    return executeBridgeTool.call(
      this as unknown as DsaBridgeHubCtx,
      toolName,
      args,
    );
  }

  public async handleBridgeHttp(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<boolean> {
    return handleBridgeHttpRequest.call(
      this as unknown as DsaBridgeHubCtx,
      req,
      res,
    );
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
