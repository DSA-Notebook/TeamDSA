import {Operations} from "../notebook/ApproachViews";
import { NotebookIcon } from "../notebook/NotebookIcon";
import React, { useEffect, useMemo, useState } from "react";

import type {
  ArrayStructure,
  DsaNotebookState,
} from "../../../server/dsa/dsaStateModel";
import type {
  LearningSessionState,
  LearningStepDiffItem,
  LearningStepSource,
} from "../../../server/dsa/learningSessionModel";
import {
  isLikelyFormulaExpression,
  parsePrimitiveInput,
  stripLeadingEquals,
} from "./DsaComponentPalette";
import { buildVariableFormulaPresets } from "./variableFormulaPresets";
import type {
  DsaActionResult,
  LearningNavigationAction,
  RecordCheckpointInput,
} from "./useDsaMcpBridge";

export interface DsaVariablePointerPanelProps {
  codeRequest?: number;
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

interface TraceEntry {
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

function summarizeSnapshotForTimeline(snapshot: DsaNotebookState): {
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

const NULL_TARGET_KEY = "__null__";

const CODE_PRESETS: Record<string, { label: string; code: string }> = {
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

export const DsaVariablePointerPanel: React.FC<
  DsaVariablePointerPanelProps
> = ({
  codeRequest,
  isOpen,
  onToggleOpen,
  hideFloatingTrigger = false,
  dsaState,
  learningSession,
  onExecuteAction,
  onRestoreSnapshot,
  onRecordStep,
  onNavigateLearning,
  onClearTimeline,
  ownerDocument,
}) => {
  const isUnifiedTimeline = Boolean(onRecordStep && onNavigateLearning);
  const [activeTab, setActiveTab] = useState<"live" | "trace" | "code">("live");
  useEffect(() => {
    if (codeRequest) {
      setActiveTab("code");
      setIsEditingCode(false);
    }
  }, [codeRequest]);
  const [varName, setVarName] = useState("");
  const [varInput, setVarInput] = useState("");
  const [varIsAssertion, setVarIsAssertion] = useState(false);
  const [editingVarName, setEditingVarName] = useState<string | null>(null);
  const [editingVarDraft, setEditingVarDraft] = useState("");
  const [ptrName, setPtrName] = useState("");
  const [ptrTarget, setPtrTarget] = useState("");
  const [traceByScope, setTraceByScope] = useState<
    Record<string, TraceEntry[]>
  >({});
  const [localActiveTraceIdx, setLocalActiveTraceIdx] = useState<number>(0);
  const [isPlayingTrace, setIsPlayingTrace] = useState(false);
  const [copiedTrace, setCopiedTrace] = useState(false);
  const [codeByPage, setCodeByPage] = useState<
    Record<
      string,
      {
        preset: string;
        text: string;
        line: number | null;
      }
    >
  >({});
  const [isEditingCode, setIsEditingCode] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const traceScopeKey = `${dsaState?.notebookId ?? "default"}::${
    dsaState?.pageId ?? "page-1"
  }`;
  const {
    preset: codePreset,
    text: codeText,
    line: activeCodeLine,
  } = codeByPage[traceScopeKey] ?? { preset: "", text: "", line: null };
  const bindCode = (
    preset: string,
    text: string,
    line: number | null = null,
  ) => {
    setCodeByPage((prev) => ({
      ...prev,
      [traceScopeKey]: { preset, text, line },
    }));
  };

  useEffect(() => {
    setIsPlayingTrace(false);
    setLocalActiveTraceIdx(0);
    setIsEditingCode(false);
    setEditingVarName(null);
    setPtrTarget("");
    setPtrName("");
    setVarInput("");
    setVarName("");
    setVarIsAssertion(false);
    setNotice(null);
  }, [traceScopeKey]);

  useEffect(() => {
    if (!isOpen || activeTab !== "trace") setIsPlayingTrace(false);
  }, [isOpen, activeTab]);

  const traceEntries: TraceEntry[] = useMemo(() => {
    if (!isUnifiedTimeline) {
      return traceByScope[traceScopeKey] ?? [];
    }
    return (learningSession?.steps ?? []).map((step, idx) => {
      const { pointers: ptrs, variables: vars } = summarizeSnapshotForTimeline(
        step.currentSnapshot,
      );
      return {
        step: idx + 1,
        title: step.title,
        explanation: step.explanation,
        source: step.source ?? "ai",
        modifiedByUser: step.modifiedByUser,
        diffs: step.diffs,
        codeLine: step.codeLine ?? null,
        code: step.code,
        codePreset: step.codePreset,
        pointers: ptrs,
        variables: vars,
        snapshot: step.currentSnapshot,
      };
    });
  }, [isUnifiedTimeline, learningSession, traceByScope, traceScopeKey]);

  const activeTraceIdx = isUnifiedTimeline
    ? Math.max(0, learningSession?.currentStepIndex ?? 0)
    : localActiveTraceIdx;

  // Keep Code tab highlight synchronized when active unified checkpoint changes
  // (via bottom bar, fx scrubber/play, or MCP go_to_learning_step).
  const activeUnifiedStep =
    isUnifiedTimeline && learningSession
      ? learningSession.steps[learningSession.currentStepIndex]
      : undefined;
  const activeUnifiedStepKey = activeUnifiedStep
    ? `${learningSession?.id}:${activeUnifiedStep.id}:${
        activeUnifiedStep.codeLine ?? ""
      }:${activeUnifiedStep.code ?? ""}`
    : "";
  useEffect(() => {
    if (!isUnifiedTimeline || !activeUnifiedStep) return;
    setCodeByPage((prev) => {
      const cur = prev[traceScopeKey] ?? { preset: "", text: "", line: null };
      if (activeUnifiedStep.code) {
        const nextPreset = activeUnifiedStep.codePreset || "custom";
        const nextLine = activeUnifiedStep.codeLine ?? null;
        if (
          cur.preset === nextPreset &&
          cur.text === activeUnifiedStep.code &&
          cur.line === nextLine
        ) {
          return prev;
        }
        return {
          ...prev,
          [traceScopeKey]: {
            preset: nextPreset,
            text: activeUnifiedStep.code,
            line: nextLine,
          },
        };
      }
      if (activeUnifiedStep.codeLine != null && cur.text) {
        if (cur.line === activeUnifiedStep.codeLine) return prev;
        return {
          ...prev,
          [traceScopeKey]: { ...cur, line: activeUnifiedStep.codeLine },
        };
      }
      if (cur.line !== null) {
        return {
          ...prev,
          [traceScopeKey]: { ...cur, line: null },
        };
      }
      return prev;
    });
  }, [isUnifiedTimeline, activeUnifiedStepKey, traceScopeKey]);

  useEffect(() => {
    if (!isOpen || !ownerDocument) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (editingVarName) {
          setEditingVarName(null);
        } else {
          onToggleOpen(false);
        }
      }
    };
    ownerDocument.addEventListener("keydown", onKeyDown);
    return () => ownerDocument.removeEventListener("keydown", onKeyDown);
  }, [isOpen, ownerDocument, onToggleOpen, editingVarName]);

  // Apply snapshots outside React state updaters so replay runs once per tick.
  useEffect(() => {
    if (!isPlayingTrace) return;
    const win = ownerDocument?.defaultView;
    const next = activeTraceIdx + 1;
    if (!win || !traceEntries[next]) {
      setIsPlayingTrace(false);
      return;
    }
    const timer = win.setTimeout(() => jumpToTraceIndex(next), 900);
    return () => win.clearTimeout(timer);
  }, [
    isPlayingTrace,
    activeTraceIdx,
    traceEntries,
    ownerDocument,
    onRestoreSnapshot,
  ]);

  const pointers = useMemo(
    () => Object.values(dsaState?.pointers ?? {}),
    [dsaState],
  );
  const variables = useMemo(
    () => Object.values(dsaState?.variables ?? {}),
    [dsaState],
  );
  const formulaPresets = useMemo(
    () => buildVariableFormulaPresets(dsaState),
    [dsaState],
  );
  const windows = useMemo(
    () => Object.values(dsaState?.windows ?? {}),
    [dsaState],
  );

  // Detect if 2+ pointers sit on the same array for 1-click Swap & Window actions
  const sharedArrayPointerPair = useMemo(() => {
    const byArray = new Map<string, typeof pointers>();
    for (const p of pointers) {
      if (p.targetKind === "structure" && p.targetIndex !== null) {
        const s = dsaState?.structures[p.targetStructureId];
        if (s?.kind === "array") {
          const list = byArray.get(s.id) ?? [];
          list.push(p);
          byArray.set(s.id, list);
        }
      }
    }
    for (const [arrayId, list] of byArray.entries()) {
      if (list.length >= 2) {
        const arr = dsaState?.structures[arrayId] as ArrayStructure;
        return { array: arr, first: list[0], second: list[1] };
      }
    }
    return null;
  }, [pointers, dsaState]);

  const availableTargets = useMemo(() => {
    const list: Array<{
      key: string;
      label: string;
      args: Record<string, unknown>;
    }> = [];
    for (const s of Object.values(dsaState?.structures ?? {})) {
      const name = s.label || s.id;
      if (s.kind === "array") {
        s.elements.forEach((el) => {
          list.push({
            key: `s:${s.id}:i:${el.index}`,
            label: `${name}[${el.index}] (${String(el.value)})`,
            args: { structureId: s.id, index: el.index },
          });
        });
      } else if (s.kind === "linked_list") {
        s.nodes.forEach((n, idx) => {
          list.push({
            key: `s:${s.id}:n:${n.nodeId}`,
            label: `${name}[${idx}] (${String(n.value)})`,
            args: { structureId: s.id, nodeId: n.nodeId },
          });
        });
      } else if (s.kind === "stack" || s.kind === "queue") {
        s.items.forEach((it) => {
          list.push({
            key: `s:${s.id}:i:${it.index}`,
            label: `${name}[${it.index}] (${String(it.value)})`,
            args: { structureId: s.id, index: it.index },
          });
        });
      } else if (s.kind === "tree") {
        Object.values(s.nodes).forEach((n) => {
          list.push({
            key: `s:${s.id}:n:${n.nodeId}`,
            label: `${name}(${String(n.value)})`,
            args: { structureId: s.id, nodeId: n.nodeId },
          });
        });
      } else if (s.kind === "graph") {
        Object.values(s.nodes).forEach((n) => {
          list.push({
            key: `s:${s.id}:n:${n.nodeId}`,
            label: `${name}.${n.label}`,
            args: { structureId: s.id, nodeId: n.nodeId },
          });
        });
      }
    }
    for (const node of Object.values(dsaState?.nodes ?? {})) {
      const displayVal =
        node.kind === "null_node" ? "NULL" : String(node.value ?? "");
      list.push({
        key: `n:${node.nodeId}`,
        label: node.label
          ? `${node.label} (${displayVal})`
          : `Node(${displayVal})`,
        args: { nodeId: node.nodeId },
      });
    }
    list.push({
      key: NULL_TARGET_KEY,
      label: "null",
      args: { isNull: true },
    });
    return list;
  }, [dsaState]);

  const currentPointerTargetKey = (ptr: typeof pointers[number]): string => {
    if (
      ptr.targetKind === "null" ||
      (!ptr.targetElementId && ptr.targetIndex === null)
    ) {
      return NULL_TARGET_KEY;
    }
    if (ptr.targetKind === "node" && ptr.targetElementId) {
      return `n:${ptr.targetElementId}`;
    }
    const struct = dsaState?.structures[ptr.targetStructureId];
    if (
      struct?.kind === "array" ||
      struct?.kind === "stack" ||
      struct?.kind === "queue"
    ) {
      return `s:${struct.id}:i:${ptr.targetIndex ?? 0}`;
    }
    if (struct && ptr.targetElementId) {
      return `s:${struct.id}:n:${ptr.targetElementId}`;
    }
    return NULL_TARGET_KEY;
  };

  const handleCreateVariable = () => {
    const name = varName.trim();
    const raw = varInput.trim();
    if (!name || !raw) {
      setNotice("Enter a variable name and value or formula.");
      return;
    }
    const isFormula = isLikelyFormulaExpression(raw);
    const res = isFormula
      ? onExecuteAction("create_variable", {
          name,
          expression: stripLeadingEquals(raw),
          ...(varIsAssertion ? { isAssertion: true } : {}),
          overwrite: true,
        })
      : onExecuteAction("create_variable", {
          name,
          value: parsePrimitiveInput(raw),
          ...(varIsAssertion ? { isAssertion: true } : {}),
          overwrite: true,
        });
    if (!res.ok) {
      setNotice(res.error || "Could not create variable.");
    } else {
      setNotice(null);
      setVarName("");
      setVarInput("");
      setVarIsAssertion(false);
    }
  };

  const handleCommitInlineVarEdit = (name: string, hadExpression: boolean) => {
    const raw = editingVarDraft.trim();
    if (!raw) {
      setEditingVarName(null);
      return;
    }
    const isFormula = isLikelyFormulaExpression(raw);
    const res = isFormula
      ? onExecuteAction("set_variable", {
          name,
          expression: stripLeadingEquals(raw),
        })
      : onExecuteAction("set_variable", {
          name,
          value: parsePrimitiveInput(raw),
          ...(hadExpression ? { expression: null } : {}),
        });
    if (!res.ok) {
      setNotice(res.error || "Could not update variable.");
    } else {
      setNotice(null);
      setEditingVarName(null);
    }
  };

  const handleCreatePointer = () => {
    const name = ptrName.trim();
    if (!name) {
      setNotice("Enter a pointer name (e.g. i, j, prev, curr).");
      return;
    }
    const chosen =
      availableTargets.find((t) => t.key === ptrTarget) ?? availableTargets[0];
    if (!chosen) {
      setNotice("Add a structure or node first to attach a pointer.");
      return;
    }
    const res = onExecuteAction("create_pointer", {
      name,
      ...chosen.args,
      overwrite: true,
    });
    if (!res.ok) {
      setNotice(res.error || "Could not create pointer.");
    } else {
      setNotice(null);
      setPtrName("");
    }
  };

  const handleRetargetPointer = (pointerId: string, targetKey: string) => {
    const chosen = availableTargets.find((t) => t.key === targetKey);
    if (!chosen) return;
    const res = onExecuteAction("move_pointer", {
      pointerId,
      ...chosen.args,
    });
    if (!res.ok) {
      setNotice(res.error || "Could not move pointer.");
    } else {
      setNotice(null);
    }
  };

  const handleRecordStep = () => {
    if (!dsaState) return;
    if (isUnifiedTimeline && onRecordStep) {
      onRecordStep({
        codeLine: activeCodeLine,
        ...(activeCodeLine ? { code: codeText, codePreset } : {}),
      });
      setNotice(null);
      return;
    }
    const snapshot = JSON.parse(JSON.stringify(dsaState)) as DsaNotebookState;
    const { pointers: ptrSummaries, variables: varSummaries } =
      summarizeSnapshotForTimeline(snapshot);
    setLocalActiveTraceIdx(traceEntries.length);
    setTraceByScope((prev) => {
      const existing = prev[traceScopeKey] ?? [];
      const nextList = [
        ...existing,
        {
          step: existing.length + 1,
          source: "user" as const,
          codeLine: activeCodeLine,
          ...(activeCodeLine ? { code: codeText, codePreset } : {}),
          pointers: ptrSummaries,
          variables: varSummaries,
          snapshot,
        },
      ];
      return {
        ...prev,
        [traceScopeKey]: nextList,
      };
    });
    setNotice(null);
  };

  const jumpToTraceIndex = (idx: number) => {
    const entry = traceEntries[idx];
    if (!entry) return;
    if (isUnifiedTimeline && onNavigateLearning) {
      onNavigateLearning("goto", idx);
    } else {
      setLocalActiveTraceIdx(idx);
      onRestoreSnapshot?.(entry.snapshot);
    }
    if (entry.code) {
      bindCode(
        entry.codePreset || "custom",
        entry.code,
        entry.codeLine ?? null,
      );
    } else {
      bindCode(codePreset, codeText, entry.codeLine ?? null);
    }
  };

  const handleCopyTraceMarkdown = async () => {
    if (traceEntries.length === 0) return;
    const lines = [
      "| Step | Source | Line | Pointers | Variables | Summary |",
      "| ---: | :---: | :---: | :--- | :--- | :--- |",
      ...traceEntries.map((e) => {
        const src = e.source === "ai" ? "AI" : "Manual";
        const ptrStr =
          e.pointers.map((p) => `\`${p.name}:${p.display}\``).join(", ") || "-";
        const varStr =
          e.variables
            .map((v) =>
              v.isAssertion
                ? `\`${v.name}:${v.passed ? "PASS" : "FAIL"}\``
                : `\`${v.name}=${v.value}\``,
            )
            .join(", ") || "-";
        const summary = (e.title || e.explanation || "-")
          .replace(/\|/g, "\\|")
          .replace(/\r?\n/g, " ");
        return `| ${e.step} | ${src} | ${
          e.codeLine ? `L${e.codeLine}` : "-"
        } | ${ptrStr} | ${varStr} | ${summary} |`;
      }),
    ];
    try {
      await ownerDocument?.defaultView?.navigator?.clipboard?.writeText(
        lines.join("\n"),
      );
      setCopiedTrace(true);
      const win = ownerDocument?.defaultView;
      if (win) {
        win.setTimeout(() => setCopiedTrace(false), 1800);
      }
    } catch {
      // Ignore clipboard failures in headless contexts
    }
  };

  const handleExportTraceJson = () => {
    if (traceEntries.length === 0 || !ownerDocument) return;
    const win = ownerDocument.defaultView;
    const codedEntries = traceEntries.filter((e) => e.code);
    const sharedCode =
      codedEntries.length > 0 &&
      codedEntries.every((e) => e.code === codedEntries[0].code)
        ? codedEntries[0].code
        : undefined;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            title: isUnifiedTimeline ? learningSession?.title : undefined,
            code: sharedCode,
            steps: traceEntries,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = win?.URL?.createObjectURL?.(blob);
    if (!url) return;
    const a = ownerDocument.createElement("a");
    a.href = url;
    a.download = "dsa-trace-walkthrough.json";
    a.click();
    win?.URL?.revokeObjectURL?.(url);
  };

  const codeLines = useMemo(
    () => (codeText ? codeText.split("\n") : []),
    [codeText],
  );

  return (
    <div>
      {!hideFloatingTrigger && (
        <button
          type="button"
          className="book-trigger book-fx"
          data-testid="dsa-var-ptr-toggle"
          aria-label={
            isOpen
              ? "Close variables and pointers"
              : "Open variables and pointers"
          }
          aria-expanded={isOpen}
          title="Variables, invariants, pointers, trace & code sync"
          onClick={() => onToggleOpen(!isOpen)}
        >
          <NotebookIcon name="variable" size={20} />
        </button>
      )}
      {isOpen && (
        <aside
          className="book-panel book-inspector"
          data-testid="dsa-var-ptr-panel"
          aria-label="Dynamic variables and pointers"
        >
          <header>
            <NotebookIcon name="variable" size={19} />
            <strong>Dry run</strong>
            <button
              type="button"
              className="book-primary"
              data-testid="panel-record-step-btn"
              title="Save the canvas, pointers, variables and selected code line"
              onClick={handleRecordStep}
              disabled={!dsaState}
            >
              <NotebookIcon name="plus" size={14} />
              Record step
            </button>
            <button
              type="button"
              data-testid="dsa-var-ptr-close"
              aria-label="Close variables and pointers"
              onClick={() => onToggleOpen(false)}
            >
              <NotebookIcon name="close" />
            </button>
          </header>
          <nav className="book-tabs" aria-label="Dry run tools">
            {(["live", "trace", "code"] as const).map((tab) => (
              <button
                type="button"
                key={tab}
                data-testid={`panel-tab-${tab}`}
                aria-pressed={activeTab === tab}
                onClick={() => setActiveTab(tab)}
              >
                {tab === "live"
                  ? "Live state"
                  : tab === "code"
                  ? "Code sync"
                  : traceEntries.length
                  ? `Timeline (${traceEntries.length})`
                  : "Timeline"}
              </button>
            ))}
          </nav>
          {activeTab === "live" && (
            <div className="book-scroll book-live">
              <Operations ops={dsaState?.ops} reset={()=>onExecuteAction("reset_operations",{})}/>
              {/* Pointers */}
              <section>
                <h3>Pointers</h3>
                {pointers.length > 0 && (
                  <div>
                    {pointers.map((ptr) => {
                      const isNull = ptr.targetKind === "null";
                      return (
                        <div
                          className="run-pointer"
                          key={ptr.id}
                          data-testid={`panel-pointer-${ptr.name}`}
                        >
                          <div>
                            <i style={{ background: ptr.color || "#7c3aed" }} />
                            <code>{ptr.name}</code>
                            <select
                              aria-label={`Target for pointer ${ptr.name}`}
                              data-testid={`panel-ptr-target-${ptr.name}`}
                              value={currentPointerTargetKey(ptr)}
                              onChange={(e) =>
                                handleRetargetPointer(ptr.id, e.target.value)
                              }
                            >
                              {availableTargets.map((t) => (
                                <option key={t.key} value={t.key}>
                                  {t.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <button
                              type="button"
                              aria-label={`Step ${ptr.name} previous`}
                              data-testid={`panel-ptr-prev-${ptr.name}`}
                              disabled={isNull}
                              onClick={() => {
                                const res = onExecuteAction("step_pointer", {
                                  pointerId: ptr.id,
                                  direction: "prev",
                                  ...(ptr.targetKind === "node"
                                    ? { allowNull: true }
                                    : {}),
                                });
                                if (!res.ok) setNotice(res.error || null);
                                else setNotice(null);
                              }}
                            >
                              <NotebookIcon name="prev" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Step ${ptr.name} next`}
                              data-testid={`panel-ptr-next-${ptr.name}`}
                              disabled={isNull}
                              onClick={() => {
                                const res = onExecuteAction("step_pointer", {
                                  pointerId: ptr.id,
                                  direction: "next",
                                  ...(ptr.targetKind === "node"
                                    ? { allowNull: true }
                                    : {}),
                                });
                                if (!res.ok) setNotice(res.error || null);
                                else setNotice(null);
                              }}
                            >
                              <NotebookIcon name="next" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove ${ptr.name}`}
                              onClick={() =>
                                onExecuteAction("remove_pointer", {
                                  pointerId: ptr.id,
                                })
                              }
                            >
                              <NotebookIcon name="close" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                {/* Quick Array Pointer Pair Actions: Swap & Sliding Window */}
                {sharedArrayPointerPair && (
                  <div className="run-actions">
                    <button
                      type="button"
                      data-testid="panel-quick-swap-btn"
                      onClick={() =>
                        onExecuteAction("swap_elements", {
                          arrayId: sharedArrayPointerPair.array.id,
                          indexA: sharedArrayPointerPair.first.targetIndex,
                          indexB: sharedArrayPointerPair.second.targetIndex,
                        })
                      }
                    >
                      Swap {sharedArrayPointerPair.first.name} and{" "}
                      {sharedArrayPointerPair.second.name}
                    </button>
                    {windows.some(
                      (w) => w.structureId === sharedArrayPointerPair.array.id,
                    ) ? (
                      <button
                        type="button"
                        data-testid="panel-remove-window-btn"
                        onClick={() => {
                          const existingWin = windows.find(
                            (w) =>
                              w.structureId === sharedArrayPointerPair.array.id,
                          );
                          if (existingWin) {
                            onExecuteAction("remove_window", {
                              windowId: existingWin.id,
                            });
                          }
                        }}
                      >
                        Remove window
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid="panel-quick-window-btn"
                        onClick={() =>
                          onExecuteAction("create_window", {
                            arrayId: sharedArrayPointerPair.array.id,
                            startPointerId: sharedArrayPointerPair.first.id,
                            endPointerId: sharedArrayPointerPair.second.id,
                            label: "window",
                          })
                        }
                      >
                        + Window [{sharedArrayPointerPair.first.name}..
                        {sharedArrayPointerPair.second.name}]
                      </button>
                    )}
                  </div>
                )}
                <div className="run-new-pointer">
                  <input
                    type="text"
                    aria-label="Pointer name"
                    placeholder="Name"
                    data-testid="panel-new-ptr-name"
                    value={ptrName}
                    onChange={(e) => setPtrName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCreatePointer();
                    }}
                  />
                  <select
                    aria-label="Pointer target"
                    data-testid="panel-new-ptr-target"
                    value={ptrTarget || availableTargets[0]?.key || ""}
                    onChange={(e) => setPtrTarget(e.target.value)}
                  >
                    {availableTargets.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label="Add pointer"
                    className="book-add"
                    data-testid="panel-add-ptr-btn"
                    onClick={handleCreatePointer}
                  >
                    Add
                  </button>
                </div>
              </section>
              {/* Variables and invariants */}
              <section>
                <h3>Variables &amp; invariants</h3>
                {variables.length > 0 && (
                  <div>
                    {variables.map((v) => {
                      const isEditing = editingVarName === v.name;
                      const isAssert = Boolean(v.isAssertion);
                      const assertPass =
                        isAssert && !v.evaluationError && Boolean(v.value);
                      return (
                        <div
                          className="run-variable"
                          key={v.id}
                          data-testid={`panel-var-${v.name}`}
                        >
                          {isEditing ? (
                            <div className="run-var-editor">
                              <div className="run-var-edit-row">
                                <code>{v.name} =</code>
                                <input
                                  type="text"
                                  autoFocus
                                  aria-label="Edit variable"
                                  data-testid={`panel-var-edit-input-${v.name}`}
                                  value={editingVarDraft}
                                  onChange={(e) =>
                                    setEditingVarDraft(e.target.value)
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      handleCommitInlineVarEdit(
                                        v.name,
                                        Boolean(v.expression),
                                      );
                                    } else if (e.key === "Escape") {
                                      setEditingVarName(null);
                                    }
                                  }}
                                />
                                <button
                                  type="button"
                                  aria-label="Save value"
                                  data-testid={`panel-var-edit-save-${v.name}`}
                                  onClick={() =>
                                    handleCommitInlineVarEdit(
                                      v.name,
                                      Boolean(v.expression),
                                    )
                                  }
                                >
                                  ✓
                                </button>
                              </div>
                              <div className="run-var-fn-chips">
                                {formulaPresets.slice(0, 8).map((preset) => (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    data-testid={`panel-var-fn-${v.name}-${preset.id}`}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                      setEditingVarDraft(preset.expression);
                                      if (!preset.isTemplate) {
                                        const res = onExecuteAction(
                                          "set_variable",
                                          {
                                            name: v.name,
                                            expression: preset.expression,
                                          },
                                        );
                                        if (!res.ok) {
                                          setNotice(
                                            res.error ||
                                              "Could not update variable.",
                                          );
                                        } else {
                                          setNotice(null);
                                          setEditingVarName(null);
                                        }
                                      }
                                    }}
                                  >
                                    {preset.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div>
                              <button
                                type="button"
                                className="run-expression"
                                data-testid={`panel-var-edit-${v.name}`}
                                aria-label={`Edit ${v.name}`}
                                title="Click to edit value or formula"
                                onClick={() => {
                                  setEditingVarName(v.name);
                                  setEditingVarDraft(
                                    v.expression ?? String(v.value ?? ""),
                                  );
                                }}
                              >
                                <code>{v.name}</code>
                                {v.expression && <span>= {v.expression}</span>}
                              </button>
                              <div>
                                <code
                                  className="run-value"
                                  role="button"
                                  tabIndex={0}
                                  title="Click to edit value or formula"
                                  style={{ cursor: "pointer" }}
                                  data-status={
                                    v.evaluationError ||
                                    (isAssert && !assertPass)
                                      ? "fail"
                                      : isAssert
                                      ? "pass"
                                      : undefined
                                  }
                                  data-testid={`panel-var-val-${v.name}`}
                                  onClick={() => {
                                    setEditingVarName(v.name);
                                    setEditingVarDraft(
                                      v.expression ?? String(v.value ?? ""),
                                    );
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      setEditingVarName(v.name);
                                      setEditingVarDraft(
                                        v.expression ?? String(v.value ?? ""),
                                      );
                                    }
                                  }}
                                >
                                  {v.evaluationError
                                    ? "ERR"
                                    : isAssert
                                    ? assertPass
                                      ? "✓ PASS"
                                      : "✗ FAIL"
                                    : v.isGoal
                                    ? v.name === "done"
                                      ? v.value
                                        ? "Done"
                                        : "In progress"
                                      : v.value
                                      ? "Found"
                                      : "Searching"
                                    : String(v.value)}
                                </code>
                                <button
                                  type="button"
                                  className="run-var-fx-btn"
                                  data-testid={`panel-var-fx-${v.name}`}
                                  title="Assign formula or value"
                                  aria-label={`Assign formula to ${v.name}`}
                                  onClick={() => {
                                    setEditingVarName(v.name);
                                    setEditingVarDraft(
                                      v.expression ?? String(v.value ?? ""),
                                    );
                                  }}
                                >
                                  fx
                                </button>
                                <button
                                  type="button"
                                  aria-pressed={isAssert}
                                  data-testid={`panel-var-assert-${v.name}`}
                                  title={
                                    isAssert
                                      ? "Unpin as invariant"
                                      : "Pin as live invariant watcher"
                                  }
                                  aria-label={`Toggle invariant for ${v.name}`}
                                  onClick={() =>
                                    onExecuteAction("set_variable", {
                                      name: v.name,
                                      isAssertion: !isAssert,
                                    })
                                  }
                                >
                                  <NotebookIcon name="check" size={15} />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Remove ${v.name}`}
                                  onClick={() =>
                                    onExecuteAction("remove_variable", {
                                      name: v.name,
                                    })
                                  }
                                >
                                  <NotebookIcon name="close" />
                                </button>
                              </div>
                            </div>
                          )}
                          {v.evaluationError && !isEditing && (
                            <div>{v.evaluationError}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="run-new-variable">
                  <input
                    type="text"
                    aria-label="Variable name"
                    placeholder="Name"
                    data-testid="panel-new-var-name"
                    value={varName}
                    onChange={(e) => setVarName(e.target.value)}
                  />
                  <input
                    type="text"
                    aria-label="Value or expression"
                    placeholder="Value or expression"
                    data-testid="panel-new-var-input"
                    value={varInput}
                    onChange={(e) => setVarInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCreateVariable();
                    }}
                  />
                  <button
                    type="button"
                    className="run-watch"
                    data-testid="panel-new-var-assert"
                    aria-pressed={varIsAssertion}
                    title="Create as live Pass/Fail invariant watcher"
                    onClick={() => setVarIsAssertion((a) => !a)}
                  >
                    <NotebookIcon name="check" size={14} />
                    Invariant
                  </button>
                  <button
                    type="button"
                    aria-label="Add variable"
                    className="book-add"
                    data-testid="panel-add-var-btn"
                    onClick={handleCreateVariable}
                  >
                    Add
                  </button>
                </div>
                <div className="run-var-fn-chips" data-testid="panel-new-var-fn-chips">
                  {formulaPresets.slice(0, 8).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`panel-new-var-fn-${preset.id}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setVarInput(preset.expression);
                        if (!varName.trim()) {
                          setVarName(preset.suggestedName);
                        }
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </section>
              {notice && <div role="status">{notice}</div>}
            </div>
          )}
          {activeTab === "trace" && (
            /* Playable Dry-Run Step Trace Filmstrip + Export */
            <div
              className="book-scroll run-timeline"
              data-testid="panel-trace-list"
            >
              {traceEntries.length === 0 ? (
                <div>
                  Move a pointer or update a variable, then choose{" "}
                  <strong>Record step</strong> to save your first checkpoint.
                </div>
              ) : (
                <>
                  {/* Playable Filmstrip Scrubber Bar */}
                  <div className="run-player" data-testid="panel-trace-player">
                    <div>
                      <div>
                        <button
                          type="button"
                          aria-label="First step"
                          disabled={activeTraceIdx <= 0}
                          title="First step"
                          onClick={() => {
                            setIsPlayingTrace(false);
                            jumpToTraceIndex(0);
                          }}
                        >
                          <NotebookIcon name="prev" />
                        </button>
                        <button
                          type="button"
                          data-testid="panel-trace-play-btn"
                          disabled={traceEntries.length < 2}
                          onClick={() => {
                            if (isPlayingTrace) {
                              setIsPlayingTrace(false);
                            } else {
                              if (activeTraceIdx >= traceEntries.length - 1) {
                                jumpToTraceIndex(0);
                              }
                              setIsPlayingTrace(true);
                            }
                          }}
                        >
                          {isPlayingTrace ? "Pause" : "Play"}
                        </button>
                        <button
                          type="button"
                          aria-label="Next step"
                          disabled={activeTraceIdx >= traceEntries.length - 1}
                          title="Next step"
                          onClick={() => {
                            setIsPlayingTrace(false);
                            jumpToTraceIndex(
                              Math.min(
                                traceEntries.length - 1,
                                activeTraceIdx + 1,
                              ),
                            );
                          }}
                        >
                          <NotebookIcon name="next" />
                        </button>
                      </div>
                      <span>
                        {Math.min(activeTraceIdx + 1, traceEntries.length)}/
                        {traceEntries.length}
                      </span>
                    </div>
                    {traceEntries.length > 1 && (
                      <input
                        type="range"
                        aria-label="Scrub trace step"
                        min={0}
                        max={traceEntries.length - 1}
                        value={Math.min(
                          activeTraceIdx,
                          traceEntries.length - 1,
                        )}
                        onChange={(e) => {
                          setIsPlayingTrace(false);
                          jumpToTraceIndex(Number(e.target.value));
                        }}
                      />
                    )}
                  </div>
                  {traceEntries.map((entry, idx) => {
                    const isActive = idx === activeTraceIdx;
                    const defaultTitle = `Step ${entry.step}`;
                    const hasCustomTitle =
                      Boolean(entry.title) &&
                      entry.title !== defaultTitle &&
                      !entry.title?.startsWith(`${defaultTitle}:`);
                    const trimmedStepTitle = entry.title?.startsWith(
                      `${defaultTitle}: `,
                    )
                      ? entry.title.slice(`${defaultTitle}: `.length)
                      : entry.title;
                    return (
                      <button
                        key={entry.step}
                        type="button"
                        className="run-step"
                        aria-current={isActive ? "step" : false}
                        data-testid={`panel-trace-step-${entry.step}`}
                        onClick={() => {
                          setIsPlayingTrace(false);
                          jumpToTraceIndex(idx);
                        }}
                        title="Click to restore this step onto the canvas"
                      >
                        <div>
                          <span>
                            <span>Step {entry.step}</span>
                            {entry.source && (
                              <span>
                                {entry.source === "ai" ? "AI" : "You"}
                              </span>
                            )}
                            {entry.codeLine ? (
                              <span>L{entry.codeLine}</span>
                            ) : null}
                            {entry.modifiedByUser && <span>Edited</span>}
                          </span>
                          <span>{isActive ? "Active" : "Restore"}</span>
                        </div>
                        {(hasCustomTitle ||
                          (trimmedStepTitle &&
                            trimmedStepTitle !== defaultTitle)) && (
                          <div>{trimmedStepTitle}</div>
                        )}
                        <div className="run-values">
                          {entry.pointers.map((p) => (
                            <span key={p.name} style={{ color: p.color }}>
                              {p.name}:{p.display}
                            </span>
                          ))}
                          {entry.variables.map((v) => (
                            <span key={v.name}>
                              {v.name}={v.value}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                  {/* Export & Clear Footer */}
                  <div className="run-export">
                    <div>
                      <button
                        type="button"
                        data-testid="panel-trace-copy-md-btn"
                        onClick={handleCopyTraceMarkdown}
                      >
                        {copiedTrace ? "Copied ✓" : "Copy Markdown"}
                      </button>
                      <button
                        type="button"
                        data-testid="panel-trace-export-json-btn"
                        onClick={handleExportTraceJson}
                      >
                        Export JSON
                      </button>
                    </div>
                    <button
                      type="button"
                      data-testid="panel-trace-clear-btn"
                      onClick={() => {
                        setIsPlayingTrace(false);
                        if (isUnifiedTimeline && onClearTimeline) {
                          onClearTimeline();
                        } else {
                          setTraceByScope((prev) => ({
                            ...prev,
                            [traceScopeKey]: [],
                          }));
                        }
                      }}
                    >
                      Clear
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
          {activeTab === "code" && (
            /* Interactive Code <-> Canvas Step Sync */
            <div className="book-scroll run-code" data-testid="panel-code-sync">
              <div>
                <select
                  aria-label="Algorithm code preset"
                  data-testid="panel-code-preset-select"
                  value={codePreset}
                  onChange={(e) => {
                    const key = e.target.value;
                    bindCode(
                      key,
                      CODE_PRESETS[key]?.code ?? (key ? codeText : ""),
                    );
                    setIsEditingCode(key === "custom");
                  }}
                >
                  <option value="">No code linked</option>
                  {Object.entries(CODE_PRESETS).map(([k, p]) => (
                    <option key={k} value={k}>
                      {p.label}
                    </option>
                  ))}
                  <option value="custom">Custom snippet</option>
                </select>
                <button
                  type="button"
                  data-testid="panel-code-edit-toggle"
                  onClick={() => setIsEditingCode((v) => !v)}
                >
                  {isEditingCode ? "Done" : "Edit"}
                </button>
              </div>
              {isEditingCode ? (
                <textarea
                  data-testid="panel-code-textarea"
                  aria-label="Algorithm code"
                  value={codeText}
                  onChange={(e) => {
                    bindCode("custom", e.target.value);
                  }}
                  rows={8}
                />
              ) : (
                <div>
                  {!codeText && (
                    <div>Choose a preset or edit a custom snippet.</div>
                  )}
                  {codeLines.map((line, idx) => {
                    const lineNum = idx + 1;
                    const active = activeCodeLine === lineNum;
                    return (
                      <button
                        key={lineNum}
                        type="button"
                        aria-pressed={active}
                        data-testid={`panel-code-line-${lineNum}`}
                        onClick={() =>
                          bindCode(
                            codePreset,
                            codeText,
                            active ? null : lineNum,
                          )
                        }
                      >
                        <span>{lineNum}</span>
                        <span>{line || " "}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              <div>
                Select a line, then choose <strong>Record step</strong> to link
                it to the current canvas.
              </div>
            </div>
          )}
        </aside>
      )}
    </div>
  );
};
