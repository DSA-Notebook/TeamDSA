import React from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { LearningSessionCard } from "../../dsa-mcp/LearningSessionCard";
import type { useDsaMcpBridge } from "../../dsa-mcp/useDsaMcpBridge";
import { linkedCodeArea, type LessonLayout } from "../../notebook/lessonLayout";
import { blockBounds } from "../../notebook/notebookLayout";
import type { NotebookBlock } from "../../notebook/notebookTypes";
import { createNotebookBlock } from "../../notebook/notebookUtils";

export interface WhiteboardLessonCardProps {
  activePageId: string;
  layout: LessonLayout;
  saveLessonLayout: (next: LessonLayout) => void;
  setLessonOffscreen: (offscreen: boolean) => void;
  dsaMcpStatus: ReturnType<typeof useDsaMcpBridge>;
  win: Window | undefined;
  notebookBlocks: NotebookBlock[];
  attached: boolean;
  standaloneApi: ExcalidrawImperativeAPI | null;
  isOutlineOpen: boolean;
  isPaletteOpen: boolean;
  isVarPanelOpen: boolean;
  handleFocusNotebookBlock: (block: NotebookBlock, area?: { x: number; y: number; width: number; height: number }) => void;
  setIsPaletteOpen: (open: boolean) => void;
  setIsOutlineOpen: (open: boolean) => void;
  setCodeRequest: React.Dispatch<React.SetStateAction<number>>;
  setIsVarPanelOpen: (open: boolean) => void;
  handleChangeNotebookBlocks: (nextBlocks: NotebookBlock[]) => void;
  setIsLessonDismissed: (dismissed: boolean) => void;
}

export const WhiteboardLessonCard: React.FC<WhiteboardLessonCardProps> = ({
  activePageId,
  layout,
  saveLessonLayout,
  setLessonOffscreen,
  dsaMcpStatus,
  win,
  notebookBlocks,
  attached,
  standaloneApi,
  isOutlineOpen,
  isPaletteOpen,
  isVarPanelOpen,
  handleFocusNotebookBlock,
  setIsPaletteOpen,
  setIsOutlineOpen,
  setCodeRequest,
  setIsVarPanelOpen,
  handleChangeNotebookBlocks,
  setIsLessonDismissed,
}) => {
  if (!dsaMcpStatus.learningSession) return null;
  return (
    <LearningSessionCard
      key={activePageId}
      layout={layout}
      onLayoutChange={saveLessonLayout}
      onOffscreenChange={setLessonOffscreen}
      session={dsaMcpStatus.learningSession}
      replayFlashVersion={dsaMcpStatus.replayFlashVersion}
      dsaState={dsaMcpStatus.dsaState}
      ownerWindow={win}
      onNavigate={dsaMcpStatus.navigateLearning}
      onRecordStep={() => dsaMcpStatus.recordCheckpoint()}
      onUpdateStep={dsaMcpStatus.updateCheckpointStep}
      onFocusCodeBlock={(codeBlockId) => {
        const target =
          (codeBlockId &&
            notebookBlocks.find((b) => b.id === codeBlockId)) ||
          notebookBlocks.find((b) => b.kind === "code");
        if (attached && standaloneApi && target?.kind === "code") {
          const { width, height } = standaloneApi.getAppState();
          const area = linkedCodeArea(layout, blockBounds(target), width, height);
          if (!area || isOutlineOpen || isPaletteOpen || isVarPanelOpen) {
            return target.code;
          }
          handleFocusNotebookBlock(target, area);
        } else if (target) handleFocusNotebookBlock(target);
        else {
          setIsPaletteOpen(false);
          setIsOutlineOpen(false);
          setCodeRequest(n => n + 1);
          setIsVarPanelOpen(true);
        }
      }}
      onOpenExpandedView={() => {
        const existing = notebookBlocks.find(
          (b) => b.kind === "checkpoint",
        );
        if (existing) {
          handleFocusNotebookBlock(existing);
          return;
        }
        const rightEdge = notebookBlocks.reduce(
          (m, b) => Math.max(m, b.x + b.width),
          Math.max(120, layout.x + layout.width),
        );
        const topY = notebookBlocks.reduce(
          (m, b) => Math.min(m, b.y),
          100,
        );
        const created = createNotebookBlock("checkpoint", {
          x: rightEdge + 40,
          y: notebookBlocks.length > 0 ? topY : 120,
          preset: "vertical",
        });
        handleChangeNotebookBlocks([...notebookBlocks, created]);
        win?.requestAnimationFrame(() =>
          handleFocusNotebookBlock(created),
        );
      }}
      onDismiss={() => setIsLessonDismissed(true)}
    />
  );
};
