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
} from "./DsaComponentPalette";
import type {
  DsaActionResult,
  LearningNavigationAction,
  RecordCheckpointInput,
} from "./useDsaMcpBridge";

export interface DsaVariablePointerPanelProps {
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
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

export const DsaVariablePointerPanel: React.FC<DsaVariablePointerPanelProps> = ({
  isOpen,
  onToggleOpen,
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
  const [codeByPage, setCodeByPage] = useState<Record<string, {
    preset: string; text: string; line: number | null;
  }>>({});
  const [isEditingCode, setIsEditingCode] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const traceScopeKey = `${dsaState?.notebookId ?? "default"}::${dsaState?.pageId ?? "page-1"}`;
  const { preset: codePreset, text: codeText, line: activeCodeLine } =
    codeByPage[traceScopeKey] ?? { preset: "", text: "", line: null };
  const bindCode = (preset: string, text: string, line: number | null = null) => {
    setCodeByPage(prev => ({ ...prev, [traceScopeKey]: { preset, text, line } }));
  };

  useEffect(() => {
    setIsPlayingTrace(false);
    setLocalActiveTraceIdx(0);
    setIsEditingCode(false);
    setEditingVarName(null);
    setNotice(null);
  }, [traceScopeKey]);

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
  const activeUnifiedStep = isUnifiedTimeline && learningSession
    ? learningSession.steps[learningSession.currentStepIndex]
    : undefined;
  const activeUnifiedStepKey = activeUnifiedStep
    ? `${learningSession?.id}:${activeUnifiedStep.id}:${activeUnifiedStep.codeLine ?? ""}:${activeUnifiedStep.code ?? ""}`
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
  }, [isPlayingTrace, activeTraceIdx, traceEntries, ownerDocument, onRestoreSnapshot]);

  const pointers = useMemo(
    () => Object.values(dsaState?.pointers ?? {}),
    [dsaState],
  );
  const variables = useMemo(
    () => Object.values(dsaState?.variables ?? {}),
    [dsaState],
  );
  const windows = useMemo(
    () => Object.values(dsaState?.windows ?? {}),
    [dsaState],
  );
  const totalCount = pointers.length + variables.length;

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

  const currentPointerTargetKey = (
    ptr: (typeof pointers)[number],
  ): string => {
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
          expression: raw,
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
          expression: raw,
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
      bindCode(entry.codePreset || "custom", entry.code, entry.codeLine ?? null);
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
        return `| ${e.step} | ${src} | ${e.codeLine ? `L${e.codeLine}` : "-"} | ${ptrStr} | ${varStr} | ${summary} |`;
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

  const codeLines = useMemo(() => codeText ? codeText.split("\n") : [], [codeText]);

  return (
    <div>
      {/* Right Dock Rail Trigger (fx) */}
      <div
        className="pointer-events-auto"
        style={{
          position: "absolute",
          top: "110px",
          right: "14px",
          zIndex: 27,
        }}
      >
        <button
          type="button"
          data-testid="dsa-var-ptr-toggle"
          aria-label={
            isOpen
              ? "Close variables and pointers"
              : "Open variables and pointers"
          }
          aria-expanded={isOpen}
          title="Variables, invariants, pointers, trace & code sync"
          onClick={() => onToggleOpen(!isOpen)}
          style={{
            position: "relative",
            width: "36px",
            height: "36px",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "10px",
            border: isOpen ? "1px solid #bfdbfe" : "1px solid #e4e4e7",
            background: isOpen ? "#eff6ff" : "#ffffff",
            color: isOpen ? "#2563eb" : "#18181b",
            fontFamily: '"JetBrains Mono", ui-monospace, monospace',
            fontSize: "12.5px",
            fontWeight: 700,
            boxShadow: "0 1px 3px rgba(9, 9, 11, 0.06)",
            cursor: "pointer",
            transition: "background 0.12s ease, border-color 0.12s ease",
          }}
        >
          <span>fx</span>
          {totalCount > 0 && (
            <span
              style={{
                position: "absolute",
                top: "-4px",
                right: "-4px",
                minWidth: "15px",
                height: "15px",
                padding: "0 3px",
                borderRadius: "9999px",
                background: "#2563eb",
                color: "#ffffff",
                fontSize: "9.5px",
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                lineHeight: 1,
              }}
            >
              {totalCount}
            </span>
          )}
        </button>
      </div>

      {/* Right-Adjacent Flyout (Live | Trace | Code) */}
      {isOpen && (
        <aside
          data-testid="dsa-var-ptr-panel"
          aria-label="Dynamic variables and pointers"
          className="pointer-events-auto"
          style={{
            position: "absolute",
            top: "108px",
            right: "60px",
            width: "304px",
            maxHeight: "calc(100% - 176px)",
            zIndex: 29,
            display: "flex",
            flexDirection: "column",
            borderRadius: "12px",
            border: "1px solid #e4e4e7",
            background: "#ffffff",
            boxShadow: "0 4px 20px rgba(9, 9, 11, 0.09)",
            overflow: "hidden",
          }}
        >
          {/* Header: Live | Trace | Code + Record Step */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "4px",
              padding: "8px 8px 6px",
              borderBottom: "1px solid #f4f4f5",
            }}
          >
            <div
              style={{
                display: "inline-flex",
                gap: "2px",
                padding: "2px",
                borderRadius: "7px",
                background: "#f4f4f5",
              }}
            >
              {(
                [
                  { id: "live" as const, label: "Live" },
                  {
                    id: "trace" as const,
                    label:
                      traceEntries.length > 0
                        ? `Timeline (${traceEntries.length})`
                        : "Timeline",
                  },
                  { id: "code" as const, label: "Code" },
                ]
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`panel-tab-${tab.id}`}
                    aria-pressed={active}
                    onClick={() => setActiveTab(tab.id)}
                    style={{
                      height: "22px",
                      padding: "0 8px",
                      fontSize: "11px",
                      fontWeight: active ? 600 : 500,
                      borderRadius: "5px",
                      border: "none",
                      background: active ? "#ffffff" : "transparent",
                      color: active ? "#18181b" : "#71717a",
                      boxShadow: active
                        ? "0 1px 2px rgba(9,9,11,0.06)"
                        : "none",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "3px" }}>
              <button
                type="button"
                data-testid="panel-record-step-btn"
                title="Snapshot current pointers, variables & active code line into the shared Timeline"
                onClick={handleRecordStep}
                style={{
                  height: "24px",
                  padding: "0 7px",
                  borderRadius: "6px",
                  border: "1px solid #e4e4e7",
                  background: "#fafafa",
                  color: "#27272a",
                  fontSize: "11px",
                  fontWeight: 500,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                + Step
              </button>
              <button
                type="button"
                data-testid="dsa-var-ptr-close"
                aria-label="Close variables and pointers"
                onClick={() => onToggleOpen(false)}
                style={{
                  flexShrink: 0,
                  width: "22px",
                  height: "22px",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: "none",
                  background: "transparent",
                  color: "#71717a",
                  fontSize: "14px",
                  cursor: "pointer",
                  borderRadius: "6px",
                }}
              >
                ×
              </button>
            </div>
          </div>

          {activeTab === "live" && (
            <div
              style={{
                overflowY: "auto",
                padding: "10px 12px",
                display: "flex",
                flexDirection: "column",
                gap: "14px",
                fontSize: "12px",
              }}
            >
              {/* Pointers */}
              <section>
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: 500,
                    color: "#71717a",
                    marginBottom: "6px",
                  }}
                >
                  Pointers
                </div>
                {pointers.length > 0 && (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "4px",
                      marginBottom: "8px",
                    }}
                  >
                    {pointers.map((ptr) => {
                      const isNull = ptr.targetKind === "null";
                      return (
                        <div
                          key={ptr.id}
                          data-testid={`panel-pointer-${ptr.name}`}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "4px",
                            padding: "4px 6px",
                            borderRadius: "7px",
                            background: "#fafafa",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "5px",
                              minWidth: 0,
                              flex: 1,
                            }}
                          >
                            <span
                              style={{
                                width: "7px",
                                height: "7px",
                                borderRadius: "50%",
                                background: ptr.color || "#7c3aed",
                                flexShrink: 0,
                              }}
                            />
                            <code
                              style={{
                                fontWeight: 600,
                                color: "#18181b",
                                flexShrink: 0,
                              }}
                            >
                              {ptr.name}
                            </code>
                            <select
                              aria-label={`Target for pointer ${ptr.name}`}
                              data-testid={`panel-ptr-target-${ptr.name}`}
                              value={currentPointerTargetKey(ptr)}
                              onChange={(e) =>
                                handleRetargetPointer(ptr.id, e.target.value)
                              }
                              style={{
                                flex: 1,
                                minWidth: 0,
                                height: "22px",
                                padding: "0 3px",
                                fontSize: "10.5px",
                                fontFamily:
                                  '"JetBrains Mono", ui-monospace, monospace',
                                border: "1px solid transparent",
                                borderRadius: "5px",
                                background: "transparent",
                                color: isNull ? "#7c3aed" : "#52525b",
                                cursor: "pointer",
                              }}
                            >
                              {availableTargets.map((t) => (
                                <option key={t.key} value={t.key}>
                                  {t.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "1px",
                              flexShrink: 0,
                            }}
                          >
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
                              style={{
                                border: "none",
                                background: "transparent",
                                cursor: isNull ? "not-allowed" : "pointer",
                                padding: "2px 4px",
                                fontSize: "10.5px",
                                color: isNull ? "#d4d4d8" : "#52525b",
                              }}
                            >
                              ◀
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
                              style={{
                                border: "none",
                                background: "transparent",
                                cursor: isNull ? "not-allowed" : "pointer",
                                padding: "2px 4px",
                                fontSize: "10.5px",
                                color: isNull ? "#d4d4d8" : "#52525b",
                              }}
                            >
                              ▶
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove ${ptr.name}`}
                              onClick={() =>
                                onExecuteAction("remove_pointer", {
                                  pointerId: ptr.id,
                                })
                              }
                              style={{
                                border: "none",
                                background: "transparent",
                                cursor: "pointer",
                                padding: "2px 4px",
                                fontSize: "11px",
                                color: "#a1a1aa",
                              }}
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Quick Array Pointer Pair Actions: Swap & Sliding Window */}
                {sharedArrayPointerPair && (
                  <div
                    style={{
                      display: "flex",
                      gap: "4px",
                      marginBottom: "8px",
                    }}
                  >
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
                      style={{
                        flex: 1,
                        height: "24px",
                        fontSize: "11px",
                        fontWeight: 500,
                        borderRadius: "6px",
                        border: "1px solid #e4e4e7",
                        background: "#ffffff",
                        color: "#27272a",
                        cursor: "pointer",
                      }}
                    >
                      Swap({sharedArrayPointerPair.first.name},{" "}
                      {sharedArrayPointerPair.second.name})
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
                        style={{
                          flex: 1,
                          height: "24px",
                          fontSize: "11px",
                          fontWeight: 500,
                          borderRadius: "6px",
                          border: "1px solid #bfdbfe",
                          background: "#eff6ff",
                          color: "#2563eb",
                          cursor: "pointer",
                        }}
                      >
                        − Window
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
                        style={{
                          flex: 1,
                          height: "24px",
                          fontSize: "11px",
                          fontWeight: 500,
                          borderRadius: "6px",
                          border: "1px solid #e4e4e7",
                          background: "#ffffff",
                          color: "#2563eb",
                          cursor: "pointer",
                        }}
                      >
                        + Window [{sharedArrayPointerPair.first.name}..
                        {sharedArrayPointerPair.second.name}]
                      </button>
                    )}
                  </div>
                )}

                <div style={{ display: "flex", gap: "4px" }}>
                  <input
                    type="text"
                    placeholder="i / prev"
                    data-testid="panel-new-ptr-name"
                    value={ptrName}
                    onChange={(e) => setPtrName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCreatePointer();
                    }}
                    style={{
                      width: "58px",
                      height: "26px",
                      padding: "0 6px",
                      fontSize: "11.5px",
                      fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                      borderRadius: "6px",
                      border: "1px solid #e4e4e7",
                    }}
                  />
                  <select
                    data-testid="panel-new-ptr-target"
                    value={ptrTarget || availableTargets[0]?.key || ""}
                    onChange={(e) => setPtrTarget(e.target.value)}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      height: "26px",
                      padding: "0 4px",
                      fontSize: "11px",
                      borderRadius: "6px",
                      border: "1px solid #e4e4e7",
                      background: "#ffffff",
                    }}
                  >
                    {availableTargets.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    data-testid="panel-add-ptr-btn"
                    onClick={handleCreatePointer}
                    style={{
                      height: "26px",
                      padding: "0 8px",
                      fontSize: "12px",
                      fontWeight: 600,
                      borderRadius: "6px",
                      border: "none",
                      background: "#f4f4f5",
                      color: "#18181b",
                      cursor: "pointer",
                    }}
                  >
                    +
                  </button>
                </div>
              </section>

              {/* Variables, Reactive Formulas & Live Invariants */}
              <section>
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: 500,
                    color: "#71717a",
                    marginBottom: "6px",
                  }}
                >
                  Variables &amp; invariants
                </div>
                {variables.length > 0 && (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "3px",
                      marginBottom: "8px",
                    }}
                  >
                    {variables.map((v) => {
                      const isEditing = editingVarName === v.name;
                      const isAssert = Boolean(v.isAssertion);
                      const assertPass =
                        isAssert && !v.evaluationError && Boolean(v.value);
                      return (
                        <div
                          key={v.id}
                          data-testid={`panel-var-${v.name}`}
                          style={{
                            padding: "5px 7px",
                            borderRadius: "7px",
                            background: v.evaluationError
                              ? "#fef2f2"
                              : isEditing
                                ? "#eff6ff"
                                : isAssert
                                  ? assertPass
                                    ? "#ecfdf5"
                                    : "#fff1f2"
                                  : "#fafafa",
                          }}
                        >
                          {isEditing ? (
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "4px",
                              }}
                            >
                              <code
                                style={{
                                  fontWeight: 600,
                                  color: "#18181b",
                                  flexShrink: 0,
                                }}
                              >
                                {v.name} =
                              </code>
                              <input
                                type="text"
                                autoFocus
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
                                style={{
                                  flex: 1,
                                  minWidth: 0,
                                  height: "22px",
                                  padding: "0 5px",
                                  fontSize: "11.5px",
                                  fontFamily:
                                    '"JetBrains Mono", ui-monospace, monospace',
                                  borderRadius: "5px",
                                  border: "1px solid #2563eb",
                                  background: "#ffffff",
                                  outline: "none",
                                }}
                              />
                              <button
                                type="button"
                                data-testid={`panel-var-edit-save-${v.name}`}
                                onClick={() =>
                                  handleCommitInlineVarEdit(
                                    v.name,
                                    Boolean(v.expression),
                                  )
                                }
                                style={{
                                  height: "22px",
                                  padding: "0 6px",
                                  borderRadius: "5px",
                                  border: "none",
                                  background: "#2563eb",
                                  color: "#ffffff",
                                  fontSize: "10.5px",
                                  fontWeight: 600,
                                  cursor: "pointer",
                                }}
                              >
                                ✓
                              </button>
                            </div>
                          ) : (
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "5px",
                              }}
                            >
                              <button
                                type="button"
                                data-testid={`panel-var-edit-${v.name}`}
                                title="Click to edit value or formula"
                                onClick={() => {
                                  setEditingVarName(v.name);
                                  setEditingVarDraft(
                                    v.expression ?? String(v.value ?? ""),
                                  );
                                }}
                                style={{
                                  flex: 1,
                                  minWidth: 0,
                                  border: "none",
                                  background: "transparent",
                                  padding: 0,
                                  textAlign: "left",
                                  cursor: "pointer",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                  fontSize: "12px",
                                }}
                              >
                                <code
                                  style={{ fontWeight: 600, color: "#18181b" }}
                                >
                                  {v.name}
                                </code>
                                {v.expression && (
                                  <span
                                    style={{
                                      fontSize: "11px",
                                      color: "#71717a",
                                      marginLeft: "4px",
                                    }}
                                  >
                                    = {v.expression}
                                  </span>
                                )}
                              </button>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "4px",
                                  flexShrink: 0,
                                }}
                              >
                                <code
                                  data-testid={`panel-var-val-${v.name}`}
                                  style={{
                                    fontWeight: 700,
                                    fontSize: isAssert ? "10.5px" : "12px",
                                    color: v.evaluationError
                                      ? "#dc2626"
                                      : isAssert
                                        ? assertPass
                                          ? "#059669"
                                          : "#e11d48"
                                        : "#2563eb",
                                  }}
                                >
                                  {v.evaluationError
                                    ? "ERR"
                                    : isAssert
                                      ? assertPass
                                        ? "✓ PASS"
                                        : "✗ FAIL"
                                      : v.isGoal
                                        ? v.name === "done" ? (v.value ? "Done" : "In progress") : (v.value ? "Found" : "Searching")
                                        : String(v.value)}
                                </code>
                                <button
                                  type="button"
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
                                  style={{
                                    border: "none",
                                    background: "transparent",
                                    cursor: "pointer",
                                    padding: "0 2px",
                                    fontSize: "10.5px",
                                    color: isAssert ? "#059669" : "#a1a1aa",
                                  }}
                                >
                                  ✓
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Remove ${v.name}`}
                                  onClick={() =>
                                    onExecuteAction("remove_variable", {
                                      name: v.name,
                                    })
                                  }
                                  style={{
                                    border: "none",
                                    background: "transparent",
                                    cursor: "pointer",
                                    padding: "0 2px",
                                    fontSize: "11px",
                                    color: "#a1a1aa",
                                  }}
                                >
                                  ×
                                </button>
                              </div>
                            </div>
                          )}
                          {v.evaluationError && !isEditing && (
                            <div
                              style={{
                                fontSize: "10.5px",
                                color: "#dc2626",
                                marginTop: "2px",
                              }}
                            >
                              {v.evaluationError}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div style={{ display: "flex", gap: "4px" }}>
                  <input
                    type="text"
                    placeholder="sum"
                    data-testid="panel-new-var-name"
                    value={varName}
                    onChange={(e) => setVarName(e.target.value)}
                    style={{
                      width: "58px",
                      height: "26px",
                      padding: "0 6px",
                      fontSize: "11.5px",
                      fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                      borderRadius: "6px",
                      border: "1px solid #e4e4e7",
                    }}
                  />
                  <input
                    type="text"
                    placeholder="sum(nums, l, r)"
                    data-testid="panel-new-var-input"
                    value={varInput}
                    onChange={(e) => setVarInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCreateVariable();
                    }}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      height: "26px",
                      padding: "0 6px",
                      fontSize: "11.5px",
                      fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                      borderRadius: "6px",
                      border: "1px solid #e4e4e7",
                    }}
                  />
                  <button
                    type="button"
                    data-testid="panel-new-var-assert"
                    aria-pressed={varIsAssertion}
                    title="Create as live Pass/Fail invariant watcher"
                    onClick={() => setVarIsAssertion((a) => !a)}
                    style={{
                      width: "26px",
                      height: "26px",
                      borderRadius: "6px",
                      border: varIsAssertion
                        ? "1px solid #6ee7b7"
                        : "1px solid #e4e4e7",
                      background: varIsAssertion ? "#ecfdf5" : "#fafafa",
                      color: varIsAssertion ? "#059669" : "#71717a",
                      fontSize: "11.5px",
                      fontWeight: 700,
                      cursor: "pointer",
                      flexShrink: 0,
                    }}
                  >
                    ✓
                  </button>
                  <button
                    type="button"
                    data-testid="panel-add-var-btn"
                    onClick={handleCreateVariable}
                    style={{
                      height: "26px",
                      padding: "0 8px",
                      fontSize: "11.5px",
                      fontWeight: 600,
                      borderRadius: "6px",
                      border: "none",
                      background: "#eff6ff",
                      color: "#2563eb",
                      cursor: "pointer",
                    }}
                  >
                    Add
                  </button>
                </div>
              </section>

              {notice && (
                <div role="status" style={{ fontSize: "11px", color: "#dc2626" }}>
                  {notice}
                </div>
              )}
            </div>
          )}

          {activeTab === "trace" && (
            /* Playable Dry-Run Step Trace Filmstrip + Export */
            <div
              data-testid="panel-trace-list"
              style={{
                overflowY: "auto",
                padding: "10px 12px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                fontSize: "12px",
              }}
            >
              {traceEntries.length === 0 ? (
                <div
                  style={{
                    padding: "18px 8px",
                    textAlign: "center",
                    color: "#71717a",
                    fontSize: "11.5px",
                    lineHeight: 1.5,
                  }}
                >
                  Click <strong>+ Step</strong> as you step pointers to record a
                  checkpoint — or ask your AI tutor to add steps on the same
                  shared timeline.
                </div>
              ) : (
                <>
                  {/* Playable Filmstrip Scrubber Bar */}
                  <div
                    data-testid="panel-trace-player"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                      padding: "7px 8px",
                      borderRadius: "8px",
                      background: "#f8fafc",
                      border: "1px solid #e4e4e7",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "6px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                        <button
                          type="button"
                          aria-label="First step"
                          onClick={() => {
                            setIsPlayingTrace(false);
                            jumpToTraceIndex(0);
                          }}
                          style={{
                            height: "24px",
                            padding: "0 6px",
                            borderRadius: "6px",
                            border: "1px solid #e4e4e7",
                            background: "#ffffff",
                            fontSize: "11px",
                            cursor: "pointer",
                          }}
                        >
                          ⏮
                        </button>
                        <button
                          type="button"
                          data-testid="panel-trace-play-btn"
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
                          style={{
                            height: "24px",
                            padding: "0 9px",
                            borderRadius: "6px",
                            border: "none",
                            background: "#2563eb",
                            color: "#ffffff",
                            fontSize: "11px",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          {isPlayingTrace ? "⏸ Pause" : "▶ Play"}
                        </button>
                        <button
                          type="button"
                          aria-label="Next step"
                          onClick={() => {
                            setIsPlayingTrace(false);
                            jumpToTraceIndex(
                              Math.min(traceEntries.length - 1, activeTraceIdx + 1),
                            );
                          }}
                          style={{
                            height: "24px",
                            padding: "0 6px",
                            borderRadius: "6px",
                            border: "1px solid #e4e4e7",
                            background: "#ffffff",
                            fontSize: "11px",
                            cursor: "pointer",
                          }}
                        >
                          ⏭
                        </button>
                      </div>
                      <span
                        style={{
                          fontSize: "11px",
                          fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                          color: "#52525b",
                        }}
                      >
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
                        value={Math.min(activeTraceIdx, traceEntries.length - 1)}
                        onChange={(e) => {
                          setIsPlayingTrace(false);
                          jumpToTraceIndex(Number(e.target.value));
                        }}
                        style={{ width: "100%", accentColor: "#2563eb" }}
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
                    const trimmedStepTitle = entry.title?.startsWith(`${defaultTitle}: `)
                      ? entry.title.slice(`${defaultTitle}: `.length)
                      : entry.title;
                    return (
                      <button
                        key={entry.step}
                        type="button"
                        data-testid={`panel-trace-step-${entry.step}`}
                        onClick={() => {
                          setIsPlayingTrace(false);
                          jumpToTraceIndex(idx);
                        }}
                        title="Click to restore this step onto the canvas"
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "4px",
                          width: "100%",
                          padding: "7px 8px",
                          borderRadius: "8px",
                          border: isActive
                            ? "1px solid #93c5fd"
                            : "1px solid #f4f4f5",
                          background: isActive ? "#eff6ff" : "#fafafa",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "4px",
                          }}
                        >
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "5px",
                              fontSize: "11px",
                              fontWeight: 600,
                              color: "#18181b",
                              minWidth: 0,
                            }}
                          >
                            <span>Step {entry.step}</span>
                            {entry.source && (
                              <span
                                style={{
                                  fontSize: "9.5px",
                                  fontWeight: 600,
                                  padding: "1px 5px",
                                  borderRadius: "999px",
                                  background:
                                    entry.source === "ai" ? "#eff6ff" : "#f4f4f5",
                                  color:
                                    entry.source === "ai" ? "#2563eb" : "#52525b",
                                  border:
                                    entry.source === "ai"
                                      ? "1px solid #bfdbfe"
                                      : "1px solid #e4e4e7",
                                }}
                              >
                                {entry.source === "ai" ? "AI" : "You"}
                              </span>
                            )}
                            {entry.codeLine ? (
                              <span
                                style={{
                                  color: "#2563eb",
                                  fontFamily:
                                    '"JetBrains Mono", ui-monospace, monospace',
                                }}
                              >
                                L{entry.codeLine}
                              </span>
                            ) : null}
                            {entry.modifiedByUser && (
                              <span
                                style={{
                                  fontSize: "9.5px",
                                  fontWeight: 600,
                                  color: "#b45309",
                                  background: "#fffbeb",
                                  border: "1px solid #fde68a",
                                  padding: "0 4px",
                                  borderRadius: "999px",
                                }}
                              >
                                Edited
                              </span>
                            )}
                          </span>
                          <span style={{ fontSize: "10px", color: "#2563eb", flexShrink: 0 }}>
                            {isActive ? "Active" : "Restore ↺"}
                          </span>
                        </div>
                        {(hasCustomTitle || (trimmedStepTitle && trimmedStepTitle !== defaultTitle)) && (
                          <div
                            style={{
                              fontSize: "11px",
                              fontWeight: 500,
                              color: "#3f3f46",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {trimmedStepTitle}
                          </div>
                        )}
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: "4px 8px",
                            fontFamily:
                              '"JetBrains Mono", ui-monospace, monospace',
                            fontSize: "11px",
                          }}
                        >
                          {entry.pointers.map((p) => (
                            <span key={p.name} style={{ color: p.color }}>
                              {p.name}:{p.display}
                            </span>
                          ))}
                          {entry.variables.map((v) => (
                            <span
                              key={v.name}
                              style={{
                                color: v.isError
                                  ? "#dc2626"
                                  : v.isAssertion
                                    ? v.passed
                                      ? "#059669"
                                      : "#e11d48"
                                    : "#27272a",
                              }}
                            >
                              {v.name}={v.value}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}

                  {/* Export & Clear Footer */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "6px",
                      paddingTop: "4px",
                      borderTop: "1px solid #f4f4f5",
                    }}
                  >
                    <div style={{ display: "flex", gap: "4px" }}>
                      <button
                        type="button"
                        data-testid="panel-trace-copy-md-btn"
                        onClick={handleCopyTraceMarkdown}
                        style={{
                          height: "24px",
                          padding: "0 7px",
                          borderRadius: "6px",
                          border: "1px solid #e4e4e7",
                          background: "#ffffff",
                          color: "#27272a",
                          fontSize: "10.5px",
                          fontWeight: 500,
                          cursor: "pointer",
                        }}
                      >
                        {copiedTrace ? "Copied ✓" : "Copy MD"}
                      </button>
                      <button
                        type="button"
                        data-testid="panel-trace-export-json-btn"
                        onClick={handleExportTraceJson}
                        style={{
                          height: "24px",
                          padding: "0 7px",
                          borderRadius: "6px",
                          border: "1px solid #e4e4e7",
                          background: "#ffffff",
                          color: "#27272a",
                          fontSize: "10.5px",
                          fontWeight: 500,
                          cursor: "pointer",
                        }}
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
                      style={{
                        border: "none",
                        background: "transparent",
                        color: "#71717a",
                        fontSize: "11px",
                        cursor: "pointer",
                        padding: "2px 4px",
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
            <div
              data-testid="panel-code-sync"
              style={{
                overflowY: "auto",
                padding: "10px 12px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                fontSize: "12px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "6px",
                }}
              >
                <select
                  aria-label="Algorithm code preset"
                  data-testid="panel-code-preset-select"
                  value={codePreset}
                  onChange={(e) => {
                    const key = e.target.value;
                    bindCode(key, CODE_PRESETS[key]?.code ?? (key ? codeText : ""));
                    setIsEditingCode(key === "custom");
                  }}
                  style={{
                    flex: 1,
                    height: "26px",
                    padding: "0 6px",
                    fontSize: "11.5px",
                    borderRadius: "6px",
                    border: "1px solid #e4e4e7",
                    background: "#fafafa",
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
                  style={{
                    height: "26px",
                    padding: "0 8px",
                    fontSize: "11px",
                    fontWeight: 500,
                    borderRadius: "6px",
                    border: "1px solid #e4e4e7",
                    background: isEditingCode ? "#eff6ff" : "#ffffff",
                    color: isEditingCode ? "#2563eb" : "#27272a",
                    cursor: "pointer",
                  }}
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
                  style={{
                    width: "100%",
                    padding: "8px",
                    borderRadius: "8px",
                    border: "1px solid #d4d4d8",
                    fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                    fontSize: "11.5px",
                    lineHeight: 1.5,
                    resize: "vertical",
                    outline: "none",
                  }}
                />
              ) : (
                <div
                  style={{
                    borderRadius: "8px",
                    border: "1px solid #e4e4e7",
                    background: "#fafafa",
                    padding: "4px 0",
                    fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                    fontSize: "11px",
                    overflowX: "auto",
                  }}
                >
                  {!codeText && <div style={{ padding: 8 }}>Choose a preset or edit a custom snippet.</div>}
                  {codeLines.map((line, idx) => {
                    const lineNum = idx + 1;
                    const active = activeCodeLine === lineNum;
                    return (
                      <button
                        key={lineNum}
                        type="button"
                        data-testid={`panel-code-line-${lineNum}`}
                        onClick={() => bindCode(codePreset, codeText, active ? null : lineNum)}
                        style={{
                          display: "flex",
                          alignItems: "flex-start",
                          gap: "8px",
                          width: "100%",
                          minWidth: "max-content",
                          padding: "3px 8px",
                          border: "none",
                          borderLeft: active
                            ? "3px solid #2563eb"
                            : "3px solid transparent",
                          background: active ? "#eff6ff" : "transparent",
                          color: active ? "#1d4ed8" : "#27272a",
                          fontFamily: "inherit",
                          fontSize: "inherit",
                          textAlign: "left",
                          cursor: "pointer",
                          whiteSpace: "pre",
                        }}
                      >
                        <span
                          style={{
                            width: "16px",
                            textAlign: "right",
                            color: active ? "#2563eb" : "#a1a1aa",
                            flexShrink: 0,
                          }}
                        >
                          {lineNum}
                        </span>
                        <span>{line || " "}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div style={{ fontSize: "11px", color: "#71717a", lineHeight: 1.4 }}>
                Click any line to set the active step, then click{" "}
                <strong>+ Step</strong> to sync that line with your canvas
                snapshot in <strong>Timeline</strong>.
              </div>
            </div>
          )}
        </aside>
      )}
    </div>
  );
};
