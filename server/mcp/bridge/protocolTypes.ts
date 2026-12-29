import type { WebSocket } from "ws";

import type { DsaNotebookState, UserCanvasSyncPayload } from "../../dsa/dsaStateModel";
import type { InteractionStyle, LearningSessionState, LearningStepOperation } from "../../dsa/learningSessionModel";
import type { NotebookBlock } from "../../dsa/notebookBlockModel";
import type { LessonPage } from "../../dsa/problemLesson";
import type { StudentPreferences } from "../../dsa/studentPreferences";
import type { Bounds } from "../../dsa/workspaceLayout";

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

export interface InternalBridgeSession {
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

export type BatchUpdate = { id: string; blocks: NotebookBlock[]; error?: string };
export type UndoBatch = {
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

export const DEFAULT_NOTEBOOK_ID = "default";
export const DEFAULT_PAGE_ID = "page-1";
export const MAX_BRIDGE_BODY_BYTES = 2 * 1024 * 1024;

export function engineKey(notebookId: string, pageId: string): string {
  return `${notebookId}::${pageId}`;
}


export interface DsaBridgeHubCtx {
  batches: Map<string, UndoBatch>;
  workspaceBounds: Map<string, { obstacles: Bounds[]; measured: Record<string, number> }>;
  pausedPages: Set<string>;
  engines: Map<string, import("../../dsa/dsaStateModel").DsaStateEngine>;
  learningEngines: Map<string, import("../../dsa/learningSessionModel").LearningSessionEngine>;
  preferences: Map<string, StudentPreferences>;
  notebookBlocksByPage: Map<string, NotebookBlock[]>;
  pendingOperations: Map<string, import("../../dsa/learningSessionModel").LearningStepOperation[]>;
  sessions: Map<string, InternalBridgeSession>;
  activeSessionId: string | null;
  getOrCreateLearningEngine(notebookId: string, pageId: string): import("../../dsa/learningSessionModel").LearningSessionEngine;
  recordPendingOperation(notebookId: string, pageId: string, tool: string, args: Record<string, unknown>, label?: string): void;
  consumePendingOperations(notebookId: string, pageId: string): import("../../dsa/learningSessionModel").LearningStepOperation[];
  getActiveMcpClientCount(): number;
  touchExternalMcpActivity(): void;
  getOrCreateEngine(notebookId: string, pageId: string): import("../../dsa/dsaStateModel").DsaStateEngine;
  sendToSocket(ws: WebSocket, msg: ServerToBrowserMessage): void;
  broadcastMcpStatus(): void;
  broadcastStateToNotebook(notebookId: string, pageId: string, tool: string, state: DsaNotebookState, learningSession: LearningSessionState | null, excludeSocket?: WebSocket, isReplay?: boolean, batch?: BatchUpdate): void;
  getNotebookBlocks(notebookId: string, pageId: string): NotebookBlock[];
  setNotebookBlocks(notebookId: string, pageId: string, blocks: readonly NotebookBlock[]): NotebookBlock[];
  broadcastNotebookBlocksToNotebook(notebookId: string, pageId: string, toolName: string, blocks: NotebookBlock[]): void;
  listSessions(): BridgeSessionInfo[];
  resolveTarget(args: Record<string, unknown>): { session: InternalBridgeSession | null; sessionId: string; notebookId: string; pageId: string; engine: import("../../dsa/dsaStateModel").DsaStateEngine };
  applyDsaMutationTool(engine: import("../../dsa/dsaStateModel").DsaStateEngine, toolName: string, args: Record<string, unknown>): Record<string, unknown> | null;
  executeTool(toolName: string, args?: Record<string, unknown>): Promise<Record<string, unknown>>;
}
