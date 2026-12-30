import React from "react";
import { CodeFocus } from "./CodeFocus";
import { formatCodeLineLabel } from "./slashCommands";
import {
  CODE_LANGUAGE_LABELS,
  CODE_FILENAMES,
  type CodeCanvasBlock,
  type CodeLanguage,
} from "./notebookTypes";
import { tokenizeCodeLine } from "./notebookUtils";
import type { useNotebookInteractions } from "./useNotebookInteractions";
export function CodeBlockView({
  block,
  actions,
}: {
  block: CodeCanvasBlock;
  actions: ReturnType<typeof useNotebookInteractions>;
}) {
  const {
    blocks,
    learningSession,
    onNavigateLearning,
    onRecordCheckpoint,
    onUpdateCheckpointStep,
    selectedId,
    editingId,
    setEditingId,
    copiedCodeId,
    multiSelectedIds,
    selectedCodeLines,
    setSelectedCodeLines,
    linkTargetStep,
    setLinkTargetStep,
    selectBlock,
    getDocWin,
    updateBlock,
    deleteBlock,
    handleWheelPassThrough,
    startDrag,
    startResize,
    handleCopyCode,
    renderAiBadge,
  } = actions;

  const isSelected = selectedId === block.id;
  const isEditing = editingId === block.id;
  const highlighted = new Set(block.highlightedLines ?? []);
  const lines = block.code.split("\n");
  const firstCodeBlockId = blocks.find((b) => b.kind === "code")?.id;
  const isDefaultCodeTarget = block.id === firstCodeBlockId;
  const stepsByLine = new Map<number, number[]>();
  let activeStepLine: number | null = null;
  const activeStepIdx = learningSession?.currentStepIndex ?? -1;

  if (learningSession) {
    learningSession.steps.forEach((step, idx) => {
      const linkedForStep = step.codeLines?.length
        ? step.codeLines
        : step.codeLine != null
        ? [step.codeLine]
        : [];
      if (linkedForStep.length === 0) return;
      const belongsHere =
        step.codeBlockId === block.id ||
        (!step.codeBlockId && isDefaultCodeTarget);
      if (!belongsHere) return;
      linkedForStep.forEach((ln) => {
        const list = stepsByLine.get(ln) ?? [];
        if (!list.includes(idx)) list.push(idx);
        stepsByLine.set(ln, list);
      });
      if (idx === activeStepIdx) {
        activeStepLine = linkedForStep[0];
      }
    });
  }

  const activeStepLinesSet = new Set<number>(
    activeStepIdx >= 0 && learningSession?.steps[activeStepIdx]
      ? (() => {
          const st = learningSession.steps[activeStepIdx];
          const belongsHere =
            st.codeBlockId === block.id ||
            (!st.codeBlockId && isDefaultCodeTarget);
          if (!belongsHere) return [];
          return st.codeLines?.length
            ? st.codeLines
            : st.codeLine != null
            ? [st.codeLine]
            : [];
        })()
      : [],
  );

  const selLinesSet = new Set<number>(
    selectedCodeLines?.blockId === block.id ? selectedCodeLines.lines : [],
  );

  const toggleSelectCodeLine = (ln: number, shiftKey: boolean) => {
    setSelectedCodeLines((prev) => {
      if (prev && prev.blockId === block.id && shiftKey) {
        const low = Math.min(prev.anchorLine, ln);
        const high = Math.max(prev.anchorLine, ln);
        const range: number[] = [];
        for (let k = low; k <= high; k++) range.push(k);
        return { blockId: block.id, lines: range, anchorLine: prev.anchorLine };
      }
      if (prev && prev.blockId === block.id) {
        const next = prev.lines.includes(ln)
          ? prev.lines.filter((x) => x !== ln)
          : [...prev.lines, ln].sort((a, b) => a - b);
        return next.length > 0
          ? { blockId: block.id, lines: next, anchorLine: ln }
          : null;
      }
      return { blockId: block.id, lines: [ln], anchorLine: ln };
    });
  };

  const linkSelectedLinesToCheckpoint = () => {
    if (!selectedCodeLines || selectedCodeLines.blockId !== block.id) return;
    const sorted = [...selectedCodeLines.lines].sort((a, b) => a - b);
    if (sorted.length === 0) return;
    const primary = sorted[0];
    const label = formatCodeLineLabel(primary, sorted) ?? `L${primary}`;
    if (
      linkTargetStep === "new" ||
      !learningSession ||
      learningSession.steps.length === 0
    ) {
      onRecordCheckpoint?.({
        title: `${block.title || "Code"} · ${label}`,
        codeBlockId: block.id,
        codeLine: primary,
        codeLines: sorted,
      });
    } else {
      const targetIdx =
        linkTargetStep === "active"
          ? Math.max(0, activeStepIdx)
          : Math.min(
              learningSession.steps.length - 1,
              Math.max(0, Number(linkTargetStep) || 0),
            );
      onUpdateCheckpointStep?.({
        stepIndex: targetIdx,
        codeBlockId: block.id,
        codeLine: primary,
        codeLines: sorted,
      });
    }
    setSelectedCodeLines(null);
  };

  const handleLinkLineToStep = (ln: number) => {
    if (learningSession && activeStepIdx >= 0 && onUpdateCheckpointStep) {
      const cur = learningSession.steps[activeStepIdx];
      const alreadyLinkedHere =
        cur.codeLine === ln &&
        (!cur.codeLines || cur.codeLines.length <= 1) &&
        (cur.codeBlockId === block.id ||
          (!cur.codeBlockId && isDefaultCodeTarget));
      onUpdateCheckpointStep({
        stepIndex: activeStepIdx,
        codeBlockId: alreadyLinkedHere ? null : block.id,
        codeLine: alreadyLinkedHere ? null : ln,
        codeLines: alreadyLinkedHere ? null : [ln],
      });
    } else if (onRecordCheckpoint) {
      onRecordCheckpoint({
        title: `${block.title || "Code"} · L${ln}`,
        codeBlockId: block.id,
        codeLine: ln,
        codeLines: [ln],
      });
    }
  };

  const toggleLine = (lineNum: number) => {
    const nextSet = new Set(block.highlightedLines ?? []);
    if (nextSet.has(lineNum)) nextSet.delete(lineNum);
    else nextSet.add(lineNum);
    updateBlock(block.id, {
      highlightedLines: Array.from(nextSet).sort((a, b) => a - b),
    });
  };

  return (
    <div
      key={block.id}
      data-notebook-block={block.id}
      data-testid={`nb-block-code-${block.id}`}
      className={`nb-block nb-block--code ${
        isSelected ? "nb-block--selected" : ""
      } ${
        multiSelectedIds.has(block.id) && multiSelectedIds.size > 1
          ? "nb-block--multi-selected"
          : ""
      } ${block.collapsed ? "nb-block--collapsed" : ""}`}
      style={{
        left: block.x,
        top: block.y,
        width: block.width,
        height: block.collapsed ? "auto" : block.height ?? undefined,
      }}
      onClick={(e) => {
        e.stopPropagation();
        selectBlock(block.id, e.shiftKey);
      }}
      onWheel={handleWheelPassThrough}
    >
      <div
        className="nb-code-header"
        onPointerDown={(e) => startDrag(e, block)}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            minWidth: 0,
            flex: 1,
          }}
        >
          <span
            className="nb-drag-handle"
            onPointerDown={(e) => startDrag(e, block)}
          >
            ⋮⋮
          </span>
          <select
            aria-label="Code language"
            data-testid={`nb-code-lang-${block.id}`}
            className="nb-code-lang"
            value={block.language}
            onChange={(e) =>
              updateBlock(block.id, {
                language: e.target.value as CodeLanguage,
                title:
                  block.title === CODE_FILENAMES[block.language]
                    ? CODE_FILENAMES[e.target.value as CodeLanguage]
                    : block.title,
              })
            }
          >
            {(Object.keys(CODE_LANGUAGE_LABELS) as CodeLanguage[]).map(
              (lang) => (
                <option key={lang} value={lang}>
                  {CODE_LANGUAGE_LABELS[lang]}
                </option>
              ),
            )}
          </select>
          <span className="nb-code-title">{block.title || ""}</span>
          {renderAiBadge(block)}
        </div>

        <div
          className="nb-card-actions"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 2,
            flexShrink: 0,
          }}
        >
          <CodeFocus block={block} line={activeStepLine ?? undefined}
            update={(code)=>updateBlock(block.id,{code})} />
          <button
            type="button"
            className={`nb-icon-btn ${isEditing ? "nb-icon-btn--active" : ""}`}
            data-testid={`nb-code-edit-${block.id}`}
            onClick={(e) => {
              e.stopPropagation();
              setEditingId(isEditing ? null : block.id);
            }}
          >
            {isEditing ? "Done" : "Edit"}
          </button>
          <button
            type="button"
            className="nb-icon-btn"
            title="Copy code"
            onClick={(e) => {
              e.stopPropagation();
              void handleCopyCode(block);
            }}
          >
            {copiedCodeId === block.id ? "✓" : "Copy"}
          </button>
          <button
            type="button"
            className="nb-icon-btn"
            title={block.collapsed ? "Expand code" : "Collapse code"}
            onClick={(e) => {
              e.stopPropagation();
              updateBlock(block.id, { collapsed: !block.collapsed });
            }}
          >
            {block.collapsed ? "▸" : "▾"}
          </button>
          <button
            type="button"
            className="nb-icon-btn nb-icon-btn--danger"
            title="Delete code block"
            onClick={(e) => {
              e.stopPropagation();
              deleteBlock(block.id);
            }}
          >
            ×
          </button>
        </div>
      </div>

      {!block.collapsed &&
        (isEditing ? (
          <textarea
            autoFocus
            data-testid={`nb-code-textarea-${block.id}`}
            className="nb-textarea nb-textarea--code"
            style={{ flex: 1, minHeight: 120 }}
            value={block.code}
            onChange={(e) => updateBlock(block.id, { code: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Tab") {
                e.preventDefault();
                const el = e.currentTarget;
                const s = el.selectionStart;
                const end = el.selectionEnd;
                const next = `${block.code.slice(0, s)}  ${block.code.slice(
                  end,
                )}`;
                updateBlock(block.id, { code: next });
                const { win } = getDocWin();
                win?.requestAnimationFrame(() =>
                  el.setSelectionRange(s + 2, s + 2),
                );
              } else if (e.key === "Escape") {
                setEditingId(null);
              }
            }}
          />
        ) : (
          <>
            {selectedCodeLines?.blockId === block.id &&
              selectedCodeLines.lines.length > 0 && (
                <div
                  className="nb-code-selection-bar"
                  data-testid="nb-code-selection-bar"
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <span className="nb-code-sel-label">
                    {formatCodeLineLabel(
                      selectedCodeLines.lines[0],
                      selectedCodeLines.lines,
                    )}{" "}
                    selected
                  </span>
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 4 }}
                  >
                    <select
                      aria-label="Target checkpoint step"
                      className="nb-code-sel-select"
                      value={linkTargetStep}
                      onChange={(e) => setLinkTargetStep(e.target.value)}
                    >
                      {learningSession && learningSession.steps.length > 0 && (
                        <>
                          <option value="active">
                            Active (Step {Math.max(1, activeStepIdx + 1)})
                          </option>
                          {learningSession.steps.map((s, sIdx) => (
                            <option key={s.id} value={String(sIdx)}>
                              Step {sIdx + 1}: {s.title.slice(0, 18)}
                            </option>
                          ))}
                        </>
                      )}
                      <option value="new">+ New checkpoint</option>
                    </select>
                    <button
                      type="button"
                      data-testid="nb-code-selection-link-btn"
                      className="nb-code-sel-link-btn"
                      onClick={linkSelectedLinesToCheckpoint}
                    >
                      Link
                    </button>
                    <button
                      type="button"
                      className="nb-icon-btn"
                      onClick={() => setSelectedCodeLines(null)}
                    >
                      ×
                    </button>
                  </div>
                </div>
              )}
            <div className="nb-code-view">
              {lines.map((line, idx) => {
                const ln = idx + 1;
                const isHl = highlighted.has(ln) && !(
                  learningSession?.id.startsWith("playground-") && activeStepLinesSet.size
                );
                const isActiveStepLine =
                  activeStepLinesSet.has(ln) || activeStepLine === ln;
                const isSelectedLine = selLinesSet.has(ln);
                const linkedSteps = stepsByLine.get(ln) ?? [];
                const tokens = tokenizeCodeLine(line, block.language);
                return (
                  <div
                    key={ln}
                    data-testid={`nb-code-line-${block.id}-${ln}`}
                    className={`nb-code-line ${
                      isHl ? "nb-code-line--highlighted" : ""
                    } ${isActiveStepLine ? "nb-code-line--active-step" : ""} ${
                      isSelectedLine ? "nb-code-line--selected" : ""
                    }`}
                    title="Click line to highlight · Click number or Shift+click to select range for checkpoint"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (e.shiftKey) {
                        toggleSelectCodeLine(ln, true);
                      } else {
                        toggleLine(ln);
                      }
                    }}
                  >
                    <span
                      className="nb-code-ln"
                      data-testid={`nb-code-ln-${block.id}-${ln}`}
                      title="Click to select line(s) for checkpoint linking"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelectCodeLine(ln, e.shiftKey);
                      }}
                    >
                      {isActiveStepLine ? "▶" : ln}
                    </span>
                    <span className="nb-code-text">
                      {tokens.map((tok, ti) => (
                        <span key={ti} className={`nb-tok-${tok.type}`}>
                          {tok.text}
                        </span>
                      ))}
                      {line === "" ? " " : null}
                    </span>
                    <span
                      className="nb-code-line-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {linkedSteps.length > 1 ? (
                        <select
                          className={`nb-code-step-select ${
                            isActiveStepLine ? "nb-code-step-pill--active" : ""
                          }`}
                          title={`Jump to one of ${linkedSteps.length} linked steps`}
                          aria-label={`Steps linked to line ${ln}`}
                          value={
                            linkedSteps.includes(activeStepIdx)
                              ? activeStepIdx
                              : ""
                          }
                          onChange={(event) =>
                            onNavigateLearning?.(
                              "goto",
                              Number(event.target.value),
                            )
                          }
                        >
                          <option value="" disabled>
                            ×{linkedSteps.length}
                          </option>
                          {linkedSteps.map((sIdx) => (
                            <option key={sIdx} value={sIdx}>
                              {sIdx === activeStepIdx
                                ? `S${sIdx + 1}`
                                : `${sIdx + 1} · ${
                                    learningSession?.steps[sIdx]?.title
                                  }`}
                            </option>
                          ))}
                        </select>
                      ) : (
                        linkedSteps.map((sIdx) => (
                          <button
                            key={sIdx}
                            type="button"
                            data-testid={`nb-code-step-pill-${block.id}-${ln}-${sIdx}`}
                            className={`nb-code-step-pill ${
                              sIdx === activeStepIdx
                                ? "nb-code-step-pill--active"
                                : ""
                            }`}
                            title={`Jump to Step ${sIdx + 1}`}
                            onClick={() => onNavigateLearning?.("goto", sIdx)}
                          >
                            S{sIdx + 1}
                          </button>
                        ))
                      )}
                      {(onUpdateCheckpointStep || onRecordCheckpoint) && (
                        <button
                          type="button"
                          data-testid={`nb-code-link-step-${block.id}-${ln}`}
                          className={`nb-code-link-btn ${
                            linkedSteps.includes(activeStepIdx)
                              ? "nb-code-link-btn--linked"
                              : ""
                          }`}
                          title={
                            learningSession && activeStepIdx >= 0
                              ? linkedSteps.includes(activeStepIdx)
                                ? `Unlink Step ${
                                    activeStepIdx + 1
                                  } from line ${ln}`
                                : `Link Step ${activeStepIdx + 1} to line ${ln}`
                              : `Record Step 1 linked to line ${ln}`
                          }
                          onClick={() => handleLinkLineToStep(ln)}
                        >
                          ◉
                        </button>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        ))}

      {!block.collapsed && (
        <div
          className="nb-resize-br"
          title="Resize code block"
          onPointerDown={(e) => startResize(e, block, "both")}
        />
      )}
    </div>
  );
}
