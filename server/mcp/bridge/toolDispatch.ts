import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

import { DsaStateError } from "../../dsa/dsaStateModel";
import type { InteractionStyle, LearningStepOperation } from "../../dsa/learningSessionModel";
import {
  createMcpNotebookBlock,
  deleteMcpNotebookBlock,
  estimateNotebookBlockHeight,
  organizeBlocksIntoSection,
  updateMcpNotebookBlock,
  type ApproachStatus,
  type CreateMcpNotebookBlockInput,
  type NoteAttachment,
  type SectionTint,
  type StickyCategory,
} from "../../dsa/notebookBlockModel";
import { buildLesson, validateLesson, type LessonPage } from "../../dsa/problemLesson";
import { generateSocraticHint } from "../../dsa/socraticHintEngine";
import { defaultPreferences } from "../../dsa/studentPreferences";
import { arrangeWorkspace, restoreLayout } from "../../dsa/workspaceLayout";
import {
  engineKey,
  MAX_BRIDGE_BODY_BYTES,
  type BatchUpdate,
  type DsaBridgeHubCtx,
  type UndoBatch,
} from "./protocolTypes";

export async function executeBridgeTool(
    this: DsaBridgeHubCtx,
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


export async function handleBridgeHttpRequest(
    this: DsaBridgeHubCtx,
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


