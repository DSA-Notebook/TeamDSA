import type { DsaNotebookState } from "../../../../server/dsa/dsaStateModel";
import type {
  LearningSessionState,
  LearningStepDiffItem,
  LearningStepSource,
} from "../../../../server/dsa/learningSessionModel";
import type {
  DsaActionResult,
  LearningNavigationAction,
  RecordCheckpointInput,
} from "../useDsaMcpBridge";

export interface DsaVariablePointerPanelProps {
  codeRequest?: number;
  codeBlocks?: import("../../notebook/notebookTypes").CodeCanvasBlock[];
  onChangeCode?: (id: string, code: string) => void;
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  hideFloatingTrigger?: boolean;
  dsaState: DsaNotebookState | null;
  learningSession?: LearningSessionState | null;
  onExecuteAction: (
    toolName: string,
    args: Record<string, unknown>,
  ) => DsaActionResult;
  onRestoreSnapshot?: (snapshot: DsaNotebookState) => void;
  onRecordStep?: (input?: RecordCheckpointInput) => void;
  onNavigateLearning?: (
    action: LearningNavigationAction,
    stepIndex?: number,
  ) => void;
  onClearTimeline?: () => void;
  ownerDocument?: Document;
}

export interface TraceEntry {
  step: number;
  title?: string;
  explanation?: string;
  source?: LearningStepSource;
  modifiedByUser?: boolean;
  diffs?: LearningStepDiffItem[];
  codeLine?: number | null;
  code?: string;
  codePreset?: string;
  pointers: Array<{ name: string; display: string; color: string }>;
  variables: Array<{
    name: string;
    value: string;
    isError?: boolean;
    isAssertion?: boolean;
    passed?: boolean;
  }>;
  snapshot: DsaNotebookState;
}

export function summarizeSnapshotForTimeline(snapshot: DsaNotebookState): {
  pointers: TraceEntry["pointers"];
  variables: TraceEntry["variables"];
} {
  const pointers = Object.values(snapshot.pointers ?? {}).map((p) => ({
    name: p.name,
    color: p.color || "#7c3aed",
    display:
      p.targetKind === "null"
        ? "null"
        : p.detachedReason
        ? "detached"
        : p.targetIndex !== null
        ? `[${p.targetIndex}]=${String(p.resolvedValue ?? "")}`
        : String(p.resolvedValue ?? "null"),
  }));
  const variables = Object.values(snapshot.variables ?? {}).map((v) => ({
    name: v.name,
    value: v.evaluationError
      ? "ERR"
      : v.isGoal
      ? v.name === "done"
        ? v.value
          ? "Done"
          : "In progress"
        : v.value
        ? "Found"
        : "Searching"
      : String(v.value),
    isError: Boolean(v.evaluationError),
    isAssertion: Boolean(v.isAssertion),
    passed: Boolean(v.isAssertion && !v.evaluationError && Boolean(v.value)),
  }));
  return { pointers, variables };
}

export const NULL_TARGET_KEY = "__null__";

export const CODE_PRESETS: Record<string, { label: string; code: string }> = {
  two_sum: {
    label: "Two Sum II",
    code: [
      "left, right = 0, len(nums) - 1",
      "while left < right:",
      "  s = nums[left] + nums[right]",
      "  if s == target: return [left, right]",
      "  elif s < target: left += 1",
      "  else: right -= 1",
    ].join("\n"),
  },
  binary_search: {
    label: "Binary Search",
    code: [
      "low, high = 0, len(nums) - 1",
      "while low <= high:",
      "  mid = (low + high) // 2",
      "  if nums[mid] == target: return mid",
      "  elif nums[mid] < target: low = mid + 1",
      "  else: high = mid - 1",
    ].join("\n"),
  },
  reverse_list: {
    label: "Reverse List",
    code: [
      "prev, curr = None, head",
      "while curr is not None:",
      "  nxt = curr.next",
      "  curr.next = prev",
      "  prev = curr",
      "  curr = nxt",
      "return prev",
    ].join("\n"),
  },
  sliding_window: {
    label: "Sliding Window",
    code: [
      "l, best = 0, 0",
      "for r in range(len(nums)):",
      "  winSum += nums[r]",
      "  while winSum > k:",
      "    winSum -= nums[l]; l += 1",
      "  best = max(best, r - l + 1)",
    ].join("\n"),
  },
};
