import type { ExcalidrawElement } from "@excalidraw/element/types";
import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import {
  type DsaStateEngine,
  executeDsaMutation,
  type DsaNotebookState,
} from "../../../../server/dsa/dsaStateModel";

import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type {
  LearningSessionEngine,
  LearningSessionState,
} from "../../../../server/dsa/learningSessionModel";
import type { NotebookBlock } from "../../../../server/dsa/notebookBlockModel";
import type { DsaLayoutOverrides } from "../dsaCanvasRenderer";

export interface UseDsaMcpBridgeOptions {
  preferences?: import("../../../../server/dsa/studentPreferences").StudentPreferences;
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
  lessonLayout?: import("../../notebook/lessonLayout").LessonLayout;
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

type BatchNotice = { id: string; tool: string; error?: string };
export interface DsaMcpBridgeStatus {
  batchNotice?: BatchNotice;
  undoBatch: () => void;
  dismissBatch: () => void;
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
  getLayoutOverrides: () => DsaLayoutOverrides;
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
    if (existing) {
      return existing;
    }
    const created = `dsa_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 7)}`;
    win?.sessionStorage?.setItem(storageKey, created);
    return created;
  } catch {
    return `dsa_${Date.now().toString(36)}`;
  }
}

export type { BatchNotice };

export interface BridgeHistoryEntry {
  before: DsaNotebookState;
  after: DsaNotebookState;
  beforeLayout: DsaLayoutOverrides;
  afterLayout: DsaLayoutOverrides;
  fromCanvasDrag?: boolean;
}

export interface BridgePageSnapshot {
  dsa: DsaNotebookState;
  layout: DsaLayoutOverrides;
  learning: LearningSessionState | null;
}

export interface BridgeRefs {
  wsRef: MutableRefObject<WebSocket | null>;
  localDsaEngineRef: MutableRefObject<DsaStateEngine>;
  localLearningEngineRef: MutableRefObject<LearningSessionEngine>;
  undoStackRef: MutableRefObject<DsaNotebookState[]>;
  redoStackRef: MutableRefObject<DsaNotebookState[]>;
  dsaStateRef: MutableRefObject<DsaNotebookState | null>;
  layoutOverridesRef: MutableRefObject<DsaLayoutOverrides>;
  pageStatesRef: MutableRefObject<Map<string, BridgePageSnapshot>>;
  activeScopeKeyRef: MutableRefObject<string>;
  scopeMetaRef: MutableRefObject<{
    notebookId: string;
    notebookTitle: string;
    pageId: string;
  }>;
  initialNotebookBlocksRef: MutableRefObject<NotebookBlock[] | undefined>;
  onRemoteNotebookBlocksRef: MutableRefObject<
    ((blocks: NotebookBlock[]) => void) | undefined
  >;
  onHistoryRecordRef: MutableRefObject<
    ((entry: BridgeHistoryEntry) => void) | undefined
  >;
  onHistoryClearRef: MutableRefObject<(() => void) | undefined>;
  isApplyingRemoteRef: MutableRefObject<boolean>;
  prevElementsRef: MutableRefObject<readonly ExcalidrawElement[]>;
}

export interface BridgeCoreCallbacks {
  recordToolActivity: (event: { tool: string; timestamp: number }) => void;
  syncHistoryFlags: () => void;
  applyRemoteState: (
    nextState: DsaNotebookState,
    nextSession?: LearningSessionState | null,
    options?: { isReplay?: boolean },
  ) => void;
}

export interface BridgeSocketSetters {
  setBridgeConnected: Dispatch<SetStateAction<boolean>>;
  setActiveMcpClients: Dispatch<SetStateAction<number>>;
  setDsaState: Dispatch<SetStateAction<DsaNotebookState | null>>;
  setLearningSession: Dispatch<SetStateAction<LearningSessionState | null>>;
  setBatchNotice: Dispatch<SetStateAction<BatchNotice | undefined>>;
  setAiWritesPausedState: Dispatch<SetStateAction<boolean>>;
  setSaveStatus: Dispatch<SetStateAction<"saved" | "syncing">>;
}

export { runLocalDsaTool, getOrCreateSessionId };
export type { AppState, ExcalidrawImperativeAPI };
