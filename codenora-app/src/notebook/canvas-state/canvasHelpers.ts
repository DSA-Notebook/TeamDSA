import type React from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { DsaNotebookState } from "../../../../server/dsa/dsaStateModel";
import type { LearningSessionState } from "../../../../server/dsa/learningSessionModel";
import type { NotebookPageRecord } from "../../platform/storage/notebookStore";
import type {
  DsaActionResult,
  LearningNavigationAction,
  RecordCheckpointInput,
  UpdateCheckpointStepInput,
} from "../../dsa-mcp/useDsaMcpBridge";
import type {
  CodeLanguage,
  NotebookBlock,
} from "../notebookTypes";
import {
  getEstimatedBlockHeight,
  isBlockInsideSection,
} from "../notebookUtils";

export interface NotebookCanvasLayerProps {
  history?: Pick<ReturnType<typeof import("../useUnifiedHistory").useUnifiedHistory>, "recordCompound" | "undo" | "subscribe">;
  onMixedSelectionChange?: (active: boolean) => void;
  workspace?: ReturnType<typeof import("../useWorkspaceTools").useWorkspaceTools>;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  blocks: readonly NotebookBlock[];
  dsaState?: DsaNotebookState | null;
  preferredLanguage?: CodeLanguage;
  learningSession?: LearningSessionState | null;
  pages?: readonly NotebookPageRecord[];
  writingId?: string;
  lessonCard?: React.ReactNode;
  onChangeBlocks: (next: NotebookBlock[]) => void;
  onExecuteDsaAction?: (
    toolName: string,
    args: Record<string, unknown>,
    dropClientPoint?: { clientX: number; clientY: number },
  ) => DsaActionResult;
  onNavigatePageLink?: (pageName: string) => void;
  onNavigateLearning?: (
    action: LearningNavigationAction,
    stepIndex?: number,
  ) => void;
  onRecordCheckpoint?: (input?: RecordCheckpointInput) => void;
  onUpdateCheckpointStep?: (input: UpdateCheckpointStepInput) => void;
  onShiftRegion?: (
    bounds: { x: number; y: number; width: number; height: number },
    dx: number,
    dy: number,
  ) => void;
  onFocusBlock?: (block: NotebookBlock) => void;
  onDoubleClickEmptyCanvas?: (scenePoint: { x: number; y: number }) => void;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export interface MarqueeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Pure helper returning IDs of visible non-section notebook blocks intersecting
 * a marquee selection rect (handles negative width/height drags).
 */
export function findBlocksInMarquee(
  blocks: readonly NotebookBlock[],
  rect: MarqueeRect,
  hiddenIds: ReadonlySet<string>,
  measureHeight?: (block: NotebookBlock) => number,
): string[] {
  const mx1 = Math.min(rect.x, rect.x + rect.width);
  const my1 = Math.min(rect.y, rect.y + rect.height);
  const mx2 = Math.max(rect.x, rect.x + rect.width);
  const my2 = Math.max(rect.y, rect.y + rect.height);
  if (mx2 - mx1 <= 4 && my2 - my1 <= 4) return [];

  const matched: string[] = [];
  for (const b of blocks) {
    if (b.kind === "section" || hiddenIds.has(b.id)) continue;
    const h = measureHeight ? measureHeight(b) : getEstimatedBlockHeight(b);
    const bx1 = b.x;
    const by1 = b.y;
    const bx2 = b.x + b.width;
    const by2 = b.y + h;
    if (bx1 < mx2 && bx2 > mx1 && by1 < my2 && by2 > my1) {
      matched.push(b.id);
    }
  }
  return matched;
}

function computeHiddenByCollapsedSection(
  blocks: readonly NotebookBlock[],
): Set<string> {
  const hidden = new Set<string>();
  for (const sec of blocks) {
    if (sec.kind !== "section" || !(sec.collapsed || sec.solutionHidden)) {
      continue;
    }
    for (const b of blocks) {
      if (
        !(sec.solutionHidden && b.kind === "problem") &&
        isBlockInsideSection(b, sec)
      ) {
        hidden.add(b.id);
      }
    }
  }
  return hidden;
}

export { computeHiddenByCollapsedSection };
