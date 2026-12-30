import React, { useEffect, useMemo, useState } from "react";

import { NotebookIcon } from "../notebook/NotebookIcon";

import {
  isLikelyFormulaExpression,
  parsePrimitiveInput,
  stripLeadingEquals,
} from "./DsaComponentPalette";
import { CodeSyncTab } from "./variable-pointer-panel/CodeSyncTab";
import { LiveStateTab } from "./variable-pointer-panel/LiveStateTab";
import { TraceTimelineTab } from "./variable-pointer-panel/TraceTimelineTab";
import {
  NULL_TARGET_KEY,
  summarizeSnapshotForTimeline,
} from "./variable-pointer-panel/types";

import { buildVariableFormulaPresets } from "./variableFormulaPresets";

import type {
  DsaVariablePointerPanelProps,
  TraceEntry,
} from "./variable-pointer-panel/types";
import type {
  ArrayStructure,
  DsaNotebookState,
} from "../../../server/dsa/dsaStateModel";

export type { DsaVariablePointerPanelProps };

export const DsaVariablePointerPanel: React.FC<
  DsaVariablePointerPanelProps
> = ({
  codeRequest,
  codeBlocks = [],
  onChangeCode,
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
  const [expanded, setExpanded] = useState(false);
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
  const binding = codeByPage[traceScopeKey];
  const linkedBlock = codeBlocks.find(
    (block) => binding?.preset === `block:${block.id}`,
  );
  const codePreset = linkedBlock
    ? binding!.preset
    : binding?.preset.startsWith("block:")
    ? ""
    : binding?.preset ?? "";
  const codeText = linkedBlock?.code ?? (codePreset ? binding?.text ?? "" : "");
  const activeCodeLine = codePreset ? binding?.line ?? null : null;
  const bindCode = (
    preset: string,
    text: string,
    line: number | null = null,
  ) => {
    if (
      linkedBlock &&
      preset === codePreset &&
      text !== linkedBlock.code &&
      !linkedBlock.locked
    ) {
      onChangeCode?.(linkedBlock.id, text);
    }
    setCodeByPage((prev) => ({
      ...prev,
      [traceScopeKey]: {
        preset,
        text: preset.startsWith("block:") ? "" : text,
        line,
      },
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
    if (!isOpen || activeTab !== "trace") {
      setIsPlayingTrace(false);
    }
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
      }:${activeUnifiedStep.codeBlockId ?? ""}:${activeUnifiedStep.code ?? ""}`
    : "";
  useEffect(() => {
    if (!isUnifiedTimeline || !activeUnifiedStep) {
      return;
    }
    if (activeUnifiedStep.codeBlockId) {
      const preset = `block:${activeUnifiedStep.codeBlockId}`;
      setCodeByPage((prev) => ({
        ...prev,
        [traceScopeKey]: {
          preset,
          text: "",
          line: activeUnifiedStep.codeLine ?? null,
        },
      }));
      return;
    }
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
        if (cur.line === activeUnifiedStep.codeLine) {
          return prev;
        }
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
    if (!isOpen || !ownerDocument) {
      return;
    }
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
    if (!isPlayingTrace) {
      return;
    }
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
    if (!chosen) {
      return;
    }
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
    if (!dsaState) {
      return;
    }
    if (isUnifiedTimeline && onRecordStep) {
      onRecordStep({
        codeLine: activeCodeLine,
        ...(linkedBlock
          ? { codeBlockId: linkedBlock.id }
          : activeCodeLine
          ? { code: codeText, codePreset }
          : {}),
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
    if (!entry) {
      return;
    }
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
    if (traceEntries.length === 0) {
      return;
    }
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
    if (traceEntries.length === 0 || !ownerDocument) {
      return;
    }
    const win = ownerDocument.defaultView;
    const steps = traceEntries.map((entry, index) => {
      const id =
        isUnifiedTimeline && learningSession?.steps[index]?.codeBlockId;
      const linked = id && codeBlocks.find((block) => block.id === id);
      return linked ? { ...entry, code: linked.code } : entry;
    });
    const codedEntries = steps.filter((e) => e.code);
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
            steps,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = win?.URL?.createObjectURL?.(blob);
    if (!url) {
      return;
    }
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
          data-expanded={expanded}
          data-testid="dsa-var-ptr-panel"
          aria-label="Dynamic variables and pointers"
        >
          <header>
            <NotebookIcon name="variable" size={19} />
            <strong>Algorithm trace</strong>
            <button
              type="button"
              className="trace-size"
              aria-expanded={expanded}
              aria-label={
                expanded ? "Reduce trace panel" : "Expand trace panel"
              }
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "⌄" : "⌃"}
            </button>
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
          <nav className="book-tabs" aria-label="Algorithm trace tools">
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
                  ? "Linked code"
                  : traceEntries.length
                  ? `Timeline (${traceEntries.length})`
                  : "Timeline"}
              </button>
            ))}
          </nav>
          {activeTab === "live" && (
            <LiveStateTab
              dsaState={dsaState}
              pointers={pointers}
              variables={variables}
              windows={windows}
              formulaPresets={formulaPresets}
              sharedArrayPointerPair={sharedArrayPointerPair}
              availableTargets={availableTargets}
              currentPointerTargetKey={currentPointerTargetKey}
              handleRetargetPointer={handleRetargetPointer}
              handleCreatePointer={handleCreatePointer}
              handleCreateVariable={handleCreateVariable}
              handleCommitInlineVarEdit={handleCommitInlineVarEdit}
              ptrName={ptrName}
              setPtrName={setPtrName}
              ptrTarget={ptrTarget}
              setPtrTarget={setPtrTarget}
              varName={varName}
              setVarName={setVarName}
              varInput={varInput}
              setVarInput={setVarInput}
              varIsAssertion={varIsAssertion}
              setVarIsAssertion={setVarIsAssertion}
              editingVarName={editingVarName}
              setEditingVarName={setEditingVarName}
              editingVarDraft={editingVarDraft}
              setEditingVarDraft={setEditingVarDraft}
              notice={notice}
              setNotice={setNotice}
              onExecuteAction={onExecuteAction}
            />
          )}
          {activeTab === "trace" && (
            <TraceTimelineTab
              traceEntries={traceEntries}
              activeTraceIdx={activeTraceIdx}
              isPlayingTrace={isPlayingTrace}
              setIsPlayingTrace={setIsPlayingTrace}
              copiedTrace={copiedTrace}
              jumpToTraceIndex={jumpToTraceIndex}
              handleCopyTraceMarkdown={handleCopyTraceMarkdown}
              handleExportTraceJson={handleExportTraceJson}
              onClear={() => {
                if (isUnifiedTimeline && onClearTimeline) {
                  onClearTimeline();
                } else {
                  setTraceByScope((prev) => ({
                    ...prev,
                    [traceScopeKey]: [],
                  }));
                }
              }}
            />
          )}
          {activeTab === "code" && (
            <CodeSyncTab
              codeBlocks={codeBlocks}
              locked={linkedBlock?.locked}
              codePreset={codePreset}
              codeText={codeText}
              codeLines={codeLines}
              activeCodeLine={activeCodeLine}
              isEditingCode={isEditingCode}
              setIsEditingCode={setIsEditingCode}
              bindCode={bindCode}
            />
          )}
        </aside>
      )}
    </div>
  );
};
