import React from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { SZ_LAYERS } from "../../platform/constants/layers";
import type { NotebookRecord } from "../../platform/storage/notebookStore";
import type { useDsaMcpBridge } from "../../dsa-mcp/useDsaMcpBridge";
import type { LessonLayout } from "../../notebook/lessonLayout";
import { revealNotebookArea } from "../../notebook/notebookLayout";
import type { NotebookBlock, ProblemBlock } from "../../notebook/notebookTypes";
import { PROBLEM_DIFFICULTY_META } from "../../notebook/notebookTypes";
import { RichTextRenderer } from "../../notebook/RichTextRenderer";

export interface WhiteboardTopPromptsProps {
  notice: ReturnType<typeof useDsaMcpBridge>["batchNotice"];
  workspaceRelated: boolean;
  dsaMcpStatus: ReturnType<typeof useDsaMcpBridge>;
  pinnedProblem: ProblemBlock | null;
  isPinnedProblemExpanded: boolean;
  setIsPinnedProblemExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  notebookBlocks: NotebookBlock[];
  handleChangeNotebookBlocks: (nextBlocks: NotebookBlock[]) => void;
  handleNavigatePageLink: (pageName: string) => void;
  activeNotebook: NotebookRecord;
}

export const WhiteboardTopPrompts: React.FC<WhiteboardTopPromptsProps> = ({
  notice,
  workspaceRelated,
  dsaMcpStatus,
  pinnedProblem,
  isPinnedProblemExpanded,
  setIsPinnedProblemExpanded,
  notebookBlocks,
  handleChangeNotebookBlocks,
  handleNavigatePageLink,
  activeNotebook,
}) => {
  const workspace = { related: workspaceRelated };
  return (
    <>
                  {notice && !workspace.related && <div className="nb-batch-notice" role="status">
                    {notice.error ?? (notice.tool==="undo_ai_batch" ? "Change undone" :
                      <button type="button" disabled={!dsaMcpStatus.bridgeConnected} onClick={dsaMcpStatus.undoBatch}>
                        <span aria-hidden="true">↶</span> {notice.tool==="organize_workspace"?"Undo AI layout":"Undo AI lesson"}
                      </button>)}
                    <button type="button" aria-label="Dismiss AI notice" onClick={dsaMcpStatus.dismissBatch}>×</button>
                  </div>}
                  {!workspace.related && pinnedProblem && (
                    <div
                      data-testid="nb-pinned-problem-bar"
                      className="nb-pinned-problem-bar"
                      style={{ zIndex: SZ_LAYERS.FLOATING_CONTROLS }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                          padding: "6px 10px",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "7px", minWidth: 0 }}>
                          <span
                            style={{
                              fontSize: "10px",
                              fontWeight: 700,
                              padding: "1px 6px",
                              borderRadius: "999px",
                              background: PROBLEM_DIFFICULTY_META[pinnedProblem.difficulty].bg,
                              border: `1px solid ${PROBLEM_DIFFICULTY_META[pinnedProblem.difficulty].border}`,
                              color: PROBLEM_DIFFICULTY_META[pinnedProblem.difficulty].color,
                              flexShrink: 0,
                            }}
                          >
                            {PROBLEM_DIFFICULTY_META[pinnedProblem.difficulty].label}
                          </span>
                          <span
                            style={{
                              fontSize: "12.5px",
                              fontWeight: 700,
                              color: "#09090b",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {pinnedProblem.title}
                          </span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "2px", flexShrink: 0 }}>
                          <button
                            type="button"
                            className="nb-icon-btn"
                            onClick={() => setIsPinnedProblemExpanded((v) => !v)}
                          >
                            {isPinnedProblemExpanded ? "Hide" : "View"}
                          </button>
                          <button
                            type="button"
                            data-testid="nb-pinned-problem-unpin"
                            className="nb-icon-btn"
                            onClick={() =>
                              handleChangeNotebookBlocks(
                                notebookBlocks.map((b) =>
                                  b.id === pinnedProblem.id
                                    ? { ...b, pinned: false, updatedAt: Date.now() }
                                    : b,
                                ),
                              )
                            }
                          >
                            Unpin
                          </button>
                        </div>
                      </div>
                      {isPinnedProblemExpanded && (
                        <div
                          style={{
                            padding: "6px 12px 10px",
                            borderTop: "1px solid #f4f4f5",
                            maxHeight: "180px",
                            overflowY: "auto",
                          }}
                        >
                          <RichTextRenderer
                            content={pinnedProblem.statement}
                            compact
                            dsaState={dsaMcpStatus.dsaState}
                            onNavigatePageLink={handleNavigatePageLink}
                            existingPageNames={activeNotebook.pages.map((p) => p.name)}
                          />
                        </div>
                      )}
                    </div>
                  )}
    </>
  );
};

export interface WhiteboardBottomPromptsProps {
  workspaceRelated: boolean;
  hidingSolution: boolean;
  dsaMcpStatus: ReturnType<typeof useDsaMcpBridge>;
  isLessonDismissed: boolean;
  setIsLessonDismissed: React.Dispatch<React.SetStateAction<boolean>>;
  attached: boolean;
  lessonOffscreen: boolean;
  standaloneApi: ExcalidrawImperativeAPI | null;
  layout: LessonLayout | undefined;
  hasCanvasContent: boolean;
  isPaletteOpen: boolean;
  setIsPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isVarPanelOpen: boolean;
  setIsVarPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsMcpModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export const WhiteboardBottomPrompts: React.FC<WhiteboardBottomPromptsProps> = ({
  workspaceRelated,
  hidingSolution,
  dsaMcpStatus,
  isLessonDismissed,
  setIsLessonDismissed,
  attached,
  lessonOffscreen,
  standaloneApi,
  layout,
  hasCanvasContent,
  isPaletteOpen,
  setIsPaletteOpen,
  isVarPanelOpen,
  setIsVarPanelOpen,
  setIsMcpModalOpen,
}) => {
  const workspace = { related: workspaceRelated };
  return (
    <>
                  {!workspace.related && !hidingSolution && dsaMcpStatus.learningSession && (isLessonDismissed || (attached && lessonOffscreen)) && (
                    <div className="notebook-lesson-restore"
                      style={{
                        position: "absolute",
                        bottom: "68px",
                        left: "50%",
                        transform: "translateX(-50%)",
                        zIndex: SZ_LAYERS.FLOATING_CONTROLS,
                        pointerEvents: "auto",
                      }}
                    >
                      <button
                        type="button"
                        data-testid="lesson-restore-pill"
                        onClick={() => {
                          if (isLessonDismissed) setIsLessonDismissed(false);
                          else if (attached && standaloneApi && layout) {
                            revealNotebookArea(standaloneApi, layout, { force: true });
                          }
                        }}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          height: "30px",
                          padding: "0 12px",
                          borderRadius: "9999px",
                          border: "1px solid var(--studio-accent-border, #bfdbfe)",
                          background: "var(--studio-surface, rgba(255, 255, 255, 0.96))",
                          color: "var(--studio-accent-text, #2563eb)",
                          fontSize: "12px",
                          fontWeight: 600,
                          boxShadow: "var(--studio-shadow-md, 0 2px 10px rgba(9, 9, 11, 0.08))",
                          cursor: "pointer",
                        }}
                      >
                        <span>{isLessonDismissed ? "Show timeline" : "Find lesson"}</span>
                        <span style={{ color: "var(--studio-text-muted, #71717a)", fontWeight: 500 }}>
                          ({Math.max(1, dsaMcpStatus.learningSession.currentStepIndex + 1)}/
                          {dsaMcpStatus.learningSession.steps.length})
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Whisper-quiet Non-blocking Empty-State Prompt */}
                  {!hasCanvasContent && !isPaletteOpen && !isVarPanelOpen && !dsaMcpStatus.learningSession && (
                    <div
                      data-testid="dsa-empty-state"
                      style={{
                        position: "absolute",
                        bottom: "70px",
                        left: "50%",
                        transform: "translateX(-50%)",
                        pointerEvents: "none",
                        zIndex: SZ_LAYERS.FLOATING_CONTROLS - 1,
                      }}
                    >
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "10px",
                          padding: "6px 8px 6px 14px",
                          borderRadius: "9999px",
                          border: "1px solid #e4e4e7",
                          background: "rgba(255, 255, 255, 0.92)",
                          backdropFilter: "blur(8px)",
                          pointerEvents: "auto",
                          boxShadow: "0 2px 10px rgba(9, 9, 11, 0.06)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <span style={{ fontSize: "12px", color: "#52525b" }}>
                          Blank canvas
                        </span>
                        <button
                          type="button"
                          data-testid="empty-state-open-palette-btn"
                          onClick={() => {
                            setIsVarPanelOpen(false);
                            setIsPaletteOpen(true);
                          }}
                          style={{
                            padding: "5px 12px",
                            fontSize: "12px",
                            fontWeight: 500,
                            color: "#ffffff",
                            backgroundColor: "#2563eb",
                            border: "none",
                            borderRadius: "9999px",
                            cursor: "pointer",
                          }}
                        >
                          + Insert
                        </button>
                        <button
                          type="button"
                          data-testid="empty-state-connect-mcp-btn"
                          onClick={() => setIsMcpModalOpen(true)}
                          style={{
                            padding: "5px 10px",
                            fontSize: "12px",
                            fontWeight: 500,
                            color: "#52525b",
                            backgroundColor: "transparent",
                            border: "none",
                            borderRadius: "9999px",
                            cursor: "pointer",
                          }}
                        >
                          Connect AI
                        </button>
                      </div>
                    </div>
                  )}
    </>
  );
};
