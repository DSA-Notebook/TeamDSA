import { WebSocket } from "ws";

import { DsaStateError, type DsaNotebookState } from "../../dsa/dsaStateModel";
import { defaultPreferences, preferencesSchema } from "../../dsa/studentPreferences";
import { restoreLayout } from "../../dsa/workspaceLayout";
import {
  DEFAULT_NOTEBOOK_ID,
  DEFAULT_PAGE_ID,
  engineKey,
  type BrowserToServerMessage,
  type DsaBridgeHubCtx,
  type InternalBridgeSession,
  type ServerToBrowserMessage,
} from "./protocolTypes";

export function handleBrowserMessage(
    this: DsaBridgeHubCtx,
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

