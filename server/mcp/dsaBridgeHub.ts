import {buildLesson,validateLesson,type LessonPage} from "../dsa/problemLesson";
import {arrangeWorkspace, restoreLayout, type Bounds} from "../dsa/workspaceLayout";
import {defaultPreferences,preferencesSchema,type StudentPreferences} from "../dsa/studentPreferences";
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
  type UserCanvasSyncPayload,
} from "../dsa/dsaStateModel";
import {
  LearningSessionEngine,
  type InteractionStyle,
  type LearningSessionState,
  type LearningStepOperation,
} from "../dsa/learningSessionModel";
import {
  createMcpNotebookBlock,
  estimateNotebookBlockHeight,
  deleteMcpNotebookBlock,
  organizeBlocksIntoSection,
  updateMcpNotebookBlock,
  type ApproachStatus,
  type CreateMcpNotebookBlockInput,
  type NotebookBlock,
  type NoteAttachment,
  type SectionTint,
  type StickyCategory,
} from "../dsa/notebookBlockModel";
import { generateSocraticHint } from "../dsa/socraticHintEngine";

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

type BatchUpdate = { id: string; blocks: NotebookBlock[]; error?: string };
type UndoBatch = {
  id: string;
  tool: string;
  request: string;
  before: LessonPage;
  after: LessonPage;
  pending: LearningStepOperation[];
};
export type ServerToBrowserMessage =
  | {
      type: "dsa_state_snapshot";
      aiWritesPaused: boolean;
      sessionId: string;
      notebookId: string;
      pageId: string;
      state: DsaNotebookState;
      learningSession: LearningSessionState | null;
      notebookBlocks?: NotebookBlock[];
      activeMcpClients: number;
      lastToolCall?: { tool: string; timestamp: number };
    }
  | {
      type: "notebook_blocks_update";
      sessionId: string;
      notebookId: string;
      pageId: string;
      toolName: string;
      blocks: NotebookBlock[];
      timestamp: number;
    }
  | {
      type: "dsa_state_update";
      aiWritesPaused: boolean;
      sessionId: string;
      notebookId: string;
      pageId: string;
      toolName: string;
      state: DsaNotebookState;
      learningSession: LearningSessionState | null;
      batch?: BatchUpdate;
      replay?: boolean;
      timestamp: number;
    }
  | {
      type: "mcp_client_status";
      activeMcpClients: number;
    };

export type BrowserToServerMessage =
  | {type:"undo_ai_batch";id:string}
  | {type:"workspace_bounds";obstacles:Bounds[]; measured:Record<string,number>}
  | {type:"student_preferences"; notebookId:string; preferences: StudentPreferences}
  | {
      type: "user_canvas_sync";
      payload: UserCanvasSyncPayload;
    }
  | {
      type: "set_ai_pause";
      paused: boolean;
    }
  | {
      type: "notebook_switch";
      initialState?: DsaNotebookState;
      initialLearningSession?: LearningSessionState | null;
      initialNotebookBlocks?: NotebookBlock[];
      notebookId: string;
      notebookTitle?: string;
      pageId: string;
    }
  | {
      type: "notebook_blocks_sync";
      blocks: NotebookBlock[];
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
        | "reset_lesson"
        | "record_step"
        | "update_step"
        | "clear";
      stepIndex?: number;
      mode?: InteractionStyle;
      title?: string;
      explanation?: string;
      codeBlockId?: string | null;
      codeLine?: number | null;
      codeLines?: number[] | null;
      code?: string;
      codePreset?: string;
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

    if (msg.type === "workspace_bounds") {
      this.workspaceBounds.set(engineKey(session.notebookId, session.pageId), {
        obstacles: msg.obstacles,
        measured: msg.measured,
      });
      return;
    }
    if (msg.type === "undo_ai_batch") {
      const { notebookId, pageId } = session;
      const key = engineKey(notebookId, pageId);
      const batch = this.batches.get(key);
      const engine = this.getOrCreateEngine(notebookId, pageId);
      const learning = this.getOrCreateLearningEngine(notebookId, pageId);
      const current = this.getNotebookBlocks(notebookId, pageId);
      const notify = (error?: string) =>
        this.broadcastStateToNotebook(
          notebookId,
          pageId,
          "undo_ai_batch",
          engine.getSnapshot(),
          learning.getState(),
          undefined,
          false,
          {
            id: msg.id,
            blocks: this.getNotebookBlocks(notebookId, pageId),
            error,
          },
        );
      if (!batch || batch.id !== msg.id) {
        notify("This undo has expired.");
        return;
      }
      if (batch.tool === "organize_workspace") {
        this.setNotebookBlocks(
          notebookId,
          pageId,
          restoreLayout(current, batch.before.blocks),
        );
      } else {
        const added = batch.after.blocks.slice(batch.before.blocks.length);
        const generated = new Map(added.map((b) => [b.id, b]));
        const timeline = learning.getState();
        const expected =
          batch.after.session?.steps[timeline?.currentStepIndex ?? 0]
            ?.currentSnapshot ?? batch.after.state;
        const content = (state: DsaNotebookState) =>
          JSON.stringify([
            state.structures,
            state.nodes,
            state.edges,
            state.variables,
            state.pointers,
            state.windows,
            state.highlights,
            state.ops,
          ]);
        if (
          current.some(
            (b) =>
              generated.has(b.id) &&
              b.updatedAt !== generated.get(b.id)?.updatedAt,
          ) ||
          timeline?.id !== batch.after.session?.id ||
          timeline?.steps.length !== batch.after.session?.steps.length ||
          timeline?.steps.some(
            (step, i) =>
              step.updatedAt !== batch.after.session?.steps[i]?.updatedAt,
          ) ||
          content(engine.getSnapshot()) !== content(expected)
        ) {
          notify("Lesson edited. Undo skipped to keep your changes.");
          return;
        }
        this.setNotebookBlocks(
          notebookId,
          pageId,
          current.filter((b) => !generated.has(b.id)),
        );
        engine.loadSnapshot(batch.before.state);
        learning.loadState(batch.before.session);
        this.pendingOperations.set(key, batch.pending);
      }
      this.batches.delete(key);
      notify();
      return;
    }
    if (msg.type === "set_ai_pause") {
      const { notebookId, pageId } = session;
      const key = engineKey(notebookId, pageId);
      if (msg.paused) this.pausedPages.add(key);
      else this.pausedPages.delete(key);
      this.broadcastStateToNotebook(
        notebookId, pageId, msg.paused ? "pause_ai" : "resume_ai",
        this.getOrCreateEngine(notebookId, pageId).getSnapshot(),
        this.getOrCreateLearningEngine(notebookId, pageId).getState(),
      );
      return;
    }

    if(msg.type==="student_preferences") {
      const parsed=preferencesSchema.safeParse(msg.preferences);
      if(session.notebookId===msg.notebookId && parsed.success) this.preferences.set(session.notebookId,parsed.data);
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
      if (msg.initialState && msg.initialState.pageId === session.pageId &&
          msg.initialState.notebookId === session.notebookId &&
          engine.getSnapshot().version === 1 && engine.isEmpty() && !learning.getState()) {
        engine.loadSnapshot(msg.initialState);
      }
      if (
        msg.initialLearningSession &&
        Array.isArray(msg.initialLearningSession.steps) &&
        msg.initialLearningSession.steps.length > 0 &&
        !learning.getState()
      ) {
        learning.loadState(msg.initialLearningSession);
      }
      // A status may have been edited in the index while another page was open.
      if (Array.isArray(msg.initialNotebookBlocks)) {
        const local = new Map(msg.initialNotebookBlocks.map(b=>[b.id,b]));
        const blocks=this.getNotebookBlocks(session.notebookId,session.pageId);
        this.setNotebookBlocks(session.notebookId,session.pageId,blocks.map(b=>{
          const newer=local.get(b.id);
          if (b.kind !== "problem" || newer?.kind !== "problem" || newer.updatedAt <= b.updatedAt) return b;
          return {...b,status:newer.status,updatedAt:newer.updatedAt,title:newer.title,statement:newer.statement,
            tags:newer.tags,difficulty:newer.difficulty,constraints:newer.constraints,examples:newer.examples,sourceUrl:newer.sourceUrl};
        }));
      }
      if (
        Array.isArray(msg.initialNotebookBlocks) &&
        msg.initialNotebookBlocks.length > 0 &&
        this.getNotebookBlocks(session.notebookId, session.pageId).length === 0
      ) {
        this.setNotebookBlocks(
          session.notebookId,
          session.pageId,
          msg.initialNotebookBlocks,
        );
      }
      this.sendToSocket(senderSocket, {
        type: "dsa_state_snapshot",
        aiWritesPaused: this.pausedPages.has(engineKey(session.notebookId, session.pageId)),
        sessionId: session.sessionId,
        notebookId: session.notebookId,
        pageId: session.pageId,
        state: engine.getSnapshot(),
        learningSession: learning.getState(),
        notebookBlocks: this.getNotebookBlocks(session.notebookId, session.pageId),
        activeMcpClients: this.getActiveMcpClientCount(),
        lastToolCall: session.lastToolCall,
      });
      return;
    }

    if (msg.type === "notebook_blocks_sync") {
      if (Array.isArray(msg.blocks)) {
        this.setNotebookBlocks(session.notebookId, session.pageId, msg.blocks);
      }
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
        if (msg.state.pageId !== session.pageId || msg.state.notebookId !== session.notebookId) return;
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
            if (learning.getState()) {
              learning.setPaused(true);
            }
            break;
          case "resume":
            if (learning.getState()) {
              learning.setPaused(false);
            }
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
          case "record_step":
            learning.recordCheckpoint({
              snapshot: engine.getSnapshot(),
              operations: this.consumePendingOperations(
                session.notebookId,
                session.pageId,
              ),
              title: msg.title,
              explanation: msg.explanation,
              codeBlockId: msg.codeBlockId,
              codeLine: msg.codeLine,
              codeLines: msg.codeLines,
              code: msg.code,
              codePreset: msg.codePreset,
            });
            break;
          case "update_step":
            learning.updateExplanation({
              stepIndex: msg.stepIndex,
              title: msg.title,
              explanation: msg.explanation,
              codeLine: msg.codeLine,
              codeLines: msg.codeLines,
              codeBlockId: msg.codeBlockId,
            });
            break;
          case "clear":
            learning.clearSession();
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
    this.touchExternalMcpActivity();

    if (toolName === "list_sessions") {
      return {
        activeSessionId: this.activeSessionId,
        sessions: this.listSessions(),
      };
    }

    const target = this.resolveTarget(args);
    const { engine, notebookId, pageId, sessionId, session } = target;
    const learningEngine = this.getOrCreateLearningEngine(notebookId, pageId);

    let batch:BatchUpdate|undefined;
    let mutating = false;
    let isReplay = false;
    let payload: Record<string, unknown>;

    // Browser edits use the WebSocket handler. Guard external writes before
    // dispatch so HTTP, STDIO and explicit page targeting share the same gate.
    if (this.pausedPages.has(engineKey(notebookId, pageId)) &&
        !toolName.startsWith("get_") &&
        !["list_structures", "evaluate_expression","validate_lesson"].includes(toolName)) {
      throw new DsaStateError("AI_WRITES_PAUSED", "Canvas edits are paused on this page. Wait for the learner to resume.");
    }
    const dsaMutationPayload = this.applyDsaMutationTool(engine, toolName, args);
    if (dsaMutationPayload !== null) {
      mutating = true;
      payload = dsaMutationPayload;
      this.recordPendingOperation(notebookId, pageId, toolName, args);
    } else {
      switch (toolName) {
        case "get_array": {
          payload = engine.getArray(args.arrayId as string);
          break;
        }
        case "get_linked_list": {
          payload = engine.getLinkedList(args.listId as string);
          break;
        }
        case "get_stack": {
          payload = engine.getStack(args.stackId as string);
          break;
        }
        case "get_queue": {
          payload = engine.getQueue(args.queueId as string);
          break;
        }
        case "get_tree": {
          payload = engine.getTree(args.treeId as string);
          break;
        }
        case "get_graph": {
          payload = engine.getGraph(args.graphId as string);
          break;
        }
        case "get_trie": {
          payload = engine.getTrie(args.trieId as string);
          break;
        }
        case "get_dp_table": {
          payload = engine.getDpTable(args.dpId as string);
          break;
        }
        case "evaluate_expression": {
          payload = engine.evaluateExpression(args.expression as string);
          break;
        }
        case "get_socratic_hint": {
          payload = {
            ...generateSocraticHint(
              engine.getSnapshot(),
              args.learnerQuestion as string | undefined,
              learningEngine.getProgress().title ?? "",
            ),
          };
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
            source: "ai",
            codeBlockId: args.codeBlockId as string | null | undefined,
            codeLine: args.codeLine as number | null | undefined,
            codeLines: args.codeLines as number[] | null | undefined,
            code: args.code as string | undefined,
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
            source: "ai",
            codeBlockId: args.codeBlockId as string | null | undefined,
            codeLine: args.codeLine as number | null | undefined,
            codeLines: args.codeLines as number[] | null | undefined,
            code: args.code as string | undefined,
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
            explanation: args.explanation as string | undefined,
            title: args.title as string | undefined,
            stepIndex: args.stepIndex as number | undefined,
            codeLine: args.codeLine as number | null | undefined,
            codeLines: args.codeLines as number[] | null | undefined,
            codeBlockId: args.codeBlockId as string | null | undefined,
          });
          payload = {
            step,
            session: learningEngine.getState(),
            progress: learningEngine.getProgress(),
          };
          break;
        }
        case "validate_lesson":
          payload = validateLesson({
            blocks: this.getNotebookBlocks(notebookId, pageId),
            state: engine.getSnapshot(),
            session: learningEngine.getState(),
          });
          break;
        case "create_problem_lesson":
        case "organize_workspace": {
          const key = engineKey(notebookId, pageId);
          const id = String(args.batchId ?? randomUUID());
          const request = JSON.stringify(args);
          const previous = this.batches.get(key);
          if (previous?.id === id) {
            if (previous.tool !== toolName || previous.request !== request)
              throw new DsaStateError(
                "BATCH_CONFLICT",
                "Use a distinct batchId per operation.",
              );
            payload = {
              batchId: id,
              replayed: true,
              validation: validateLesson(previous.after),
            };
            break;
          }
          const before = {
            blocks: this.getNotebookBlocks(notebookId, pageId),
            state: engine.getSnapshot(),
            session: learningEngine.getState(),
          };
          const bounds = this.workspaceBounds.get(key);
          const after =
            toolName === "create_problem_lesson"
              ? buildLesson(
                  before,
                  args,
                  this.preferences.get(notebookId) ?? defaultPreferences,
                  bounds,
                )
              : {
                  ...before,
                  blocks: arrangeWorkspace(
                    before.blocks,
                    args.preset === "grid" ? "grid" : "teaching",
                    bounds?.obstacles,
                    bounds?.measured,
                  ),
                };
          const validation = validateLesson(after);
          const pending = [...(this.pendingOperations.get(key) ?? [])];
          if (toolName === "create_problem_lesson") {
            engine.loadSnapshot(after.state);
            learningEngine.loadState(after.session);
            this.pendingOperations.set(key, []);
          }
          this.setNotebookBlocks(notebookId, pageId, after.blocks);
          this.batches.set(key, {
            id,
            tool: toolName,
            request,
            before,
            after,
            pending,
          });
          batch = { id, blocks: after.blocks };
          mutating = true;
          payload = {
            batchId: id,
            blockIds: after.blocks
              .slice(
                toolName === "create_problem_lesson" ? before.blocks.length : 0,
              )
              .map((b) => b.id),
            steps: after.session?.steps.length ?? 0,
            validation,
          };
          break;
        }
        case "get_student_preferences":
          payload = {
            preferences: this.preferences.get(notebookId) ?? defaultPreferences,
          };
          break;
        case "get_notebook_content": {
          const blocks = this.getNotebookBlocks(notebookId, pageId);
          const summary = {
            headings: blocks.filter((b) => b.kind === "heading").length,
            sections: blocks.filter((b) => b.kind === "section").length,
            notes: blocks.filter(
              (b) => b.kind === "richtext" || b.kind === "sticky",
            ).length,
            codeBlocks: blocks.filter((b) => b.kind === "code").length,
            dividers: blocks.filter((b) => b.kind === "divider").length,
            problems: blocks.filter((b) => b.kind === "problem").length,
            checkpoints: blocks.filter((b) => b.kind === "checkpoint").length,
            learnerAuthored: blocks.filter((b) => b.author !== "ai").length,
            aiAuthored: blocks.filter((b) => b.author === "ai").length,
          };
          payload = {
            preferences: this.preferences.get(notebookId) ?? defaultPreferences,
            blockCount: blocks.length,
            blocks,
            summary,
            learningSession: learningEngine.getState(),
            learningProgress: learningEngine.getProgress(),
          };
          break;
        }
        case "create_problem_note": {
          if ((args.x == null) !== (args.y == null)) {
            throw new DsaStateError(
              "INVALID_POSITION",
              "Supply both x and y or omit both.",
            );
          }
          const current = this.getNotebookBlocks(notebookId, pageId);
          const bounds = this.workspaceBounds.get(engineKey(notebookId, pageId));
          const width = Math.round(Number(args.width ?? 480));
          const heading = createMcpNotebookBlock(current, {
            kind: "heading",
            level: 1,
            text: (args.heading ?? args.title) as string,
            width,
            x: 0,
            y: 0,
          });
          const problem = createMcpNotebookBlock(current, {
            kind: "problem",
            title: args.title as string,
            statement: args.statement as string,
            difficulty:
              args.difficulty as CreateMcpNotebookBlockInput["difficulty"],
            tags: args.tags as string[] | undefined,
            constraints: args.constraints as string[] | undefined,
            examples: args.examples as CreateMcpNotebookBlockInput["examples"],
            width,
            x: 0,
            y: 0,
          });
          // Reserve the pair as a single rectangle so another note cannot split it.
          const offset = estimateNotebookBlockHeight(heading) + 20;
          const height = offset + estimateNotebookBlockHeight(problem);
          // The default DSA diagram starts at x=120. Keep problem notes to its left.
          const position =
            args.x == null
              ? { x: -width, y: 100 }
              : {
                  x: Math.round(Number(args.x)),
                  y: Math.round(Number(args.y)),
                };
          if (args.x == null) {
            for (const block of [...current].sort((a, b) => a.y - b.y)) {
              if (block.x >= 24 || block.x + block.width <= position.x - 24)
                continue;
              if (block.y >= position.y + height + 24) break;
              const bh = Math.max(
                estimateNotebookBlockHeight(block),
                bounds?.measured?.[block.id] ?? 0,
              );
              position.y = Math.max(position.y, block.y + bh + 24);
            }
          }
          heading.x = problem.x = position.x;
          heading.y = position.y;
          problem.y = position.y + offset;
          const next = this.setNotebookBlocks(notebookId, pageId, [
            ...current,
            heading,
            problem,
          ]);
          this.broadcastNotebookBlocksToNotebook(
            notebookId,
            pageId,
            toolName,
            next,
          );
          payload = {
            heading,
            problem,
            bounds: { ...position, width, height },
            blockCount: next.length,
          };
          break;
        }
        case "create_notebook_block": {
          const current = this.getNotebookBlocks(notebookId, pageId);
          const bounds = this.workspaceBounds.get(engineKey(notebookId, pageId));
          const hasDsaOrProblem =
            Object.keys(engine.getSnapshot().structures).length > 0 ||
            current.some((b) => b.kind === "problem");
          const block = createMcpNotebookBlock(
            current,
            {
              language: this.preferences.get(notebookId)?.preferredLanguage,
              ...args,
            } as unknown as CreateMcpNotebookBlockInput,
            {
              obstacles: bounds?.obstacles,
              measured: bounds?.measured,
              reserveDiagramZone: hasDsaOrProblem,
            },
          );
          let updatedExisting = current;
          if (typeof args.sectionId === "string" && args.sectionId) {
            const blockBottom = block.y + estimateNotebookBlockHeight(block);
            updatedExisting = current.map((b) => {
              if (b.kind === "section" && b.id === args.sectionId) {
                const neededHeight = blockBottom - b.y + 20;
                if (neededHeight > b.height) {
                  return { ...b, height: Math.round(neededHeight), updatedAt: Date.now() };
                }
              }
              return b;
            });
          }
          const next = this.setNotebookBlocks(notebookId, pageId, [
            ...updatedExisting,
            block,
          ]);
          this.broadcastNotebookBlocksToNotebook(
            notebookId,
            pageId,
            "create_notebook_block",
            next,
          );
          payload = { block, blockCount: next.length };
          break;
        }
        case "update_notebook_block": {
          const current = this.getNotebookBlocks(notebookId, pageId);
          const { blocks: next, updated } = updateMcpNotebookBlock(
            current,
            args.blockId as string,
            (args.patch as Record<string, unknown>) ?? {},
            Boolean(args.force),
          );
          this.setNotebookBlocks(notebookId, pageId, next);
          this.broadcastNotebookBlocksToNotebook(
            notebookId,
            pageId,
            "update_notebook_block",
            next,
          );
          payload = { block: updated };
          break;
        }
        case "delete_notebook_block": {
          const current = this.getNotebookBlocks(notebookId, pageId);
          const { blocks: next, deletedId } = deleteMcpNotebookBlock(
            current,
            args.blockId as string,
            Boolean(args.force),
          );
          this.setNotebookBlocks(notebookId, pageId, next);
          this.broadcastNotebookBlocksToNotebook(
            notebookId,
            pageId,
            "delete_notebook_block",
            next,
          );
          payload = { deletedId, blockCount: next.length };
          break;
        }
        case "annotate_notebook": {
          const current = this.getNotebookBlocks(notebookId, pageId);
          const bounds = this.workspaceBounds.get(engineKey(notebookId, pageId));
          const hasDsaOrProblem =
            Object.keys(engine.getSnapshot().structures).length > 0 ||
            current.some((b) => b.kind === "problem");
          const category =
            (args.category as StickyCategory | undefined) ?? "question";
          const block = createMcpNotebookBlock(
            current,
            {
              kind: "sticky",
              category,
              content: args.content as string,
              title: args.title as string | undefined,
              nearBlockId: args.targetBlockId as string | undefined,
              attachment: args.attachment as NoteAttachment | undefined,
            },
            {
              obstacles: bounds?.obstacles,
              measured: bounds?.measured,
              reserveDiagramZone: hasDsaOrProblem,
            },
          );
          const next = this.setNotebookBlocks(notebookId, pageId, [
            ...current,
            block,
          ]);
          this.broadcastNotebookBlocksToNotebook(
            notebookId,
            pageId,
            "annotate_notebook",
            next,
          );
          payload = { block, blockCount: next.length };
          break;
        }
        case "organize_notebook_sections": {
          const current = this.getNotebookBlocks(notebookId, pageId);
          const { blocks: next, section } = organizeBlocksIntoSection(current, {
            title: (args.title as string) || "Organized Section",
            blockIds: (args.blockIds as string[]) ?? [],
            tint: args.tint as SectionTint | undefined,
            status: args.status as ApproachStatus | undefined,
            timeComplexity: args.timeComplexity as string | undefined,
            spaceComplexity: args.spaceComplexity as string | undefined,
          });
          this.setNotebookBlocks(notebookId, pageId, next);
          this.broadcastNotebookBlocksToNotebook(
            notebookId,
            pageId,
            "organize_notebook_sections",
            next,
          );
          payload = { section, blockCount: next.length };
          break;
        }
        case "get_learning_progress": {
          payload = {
            progress: learningEngine.getProgress(),
            currentStep: learningEngine.getCurrentStep(),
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
        batch,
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
      let rawBody = "";
      let totalBytes = 0;

      try {
        await new Promise<void>((resolve, reject) => {
          req.on("data", (chunk: Buffer) => {
            totalBytes += chunk.length;
            if (totalBytes > MAX_BRIDGE_BODY_BYTES) {
              reject(new DsaStateError("BODY_TOO_LARGE", "Request body exceeds 2 MB."));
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
