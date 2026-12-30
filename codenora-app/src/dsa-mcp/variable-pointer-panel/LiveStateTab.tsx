import React from "react";

import type {
  ArrayStructure,
  DsaNotebookState,
  DsaPointer,
  DsaVariable,
  DsaWindow,
} from "../../../../server/dsa/dsaStateModel";
import { Operations } from "../../notebook/ApproachViews";
import { NotebookIcon } from "../../notebook/NotebookIcon";
import type { DsaActionResult } from "../useDsaMcpBridge";
import type { VariableFormulaPreset } from "../variableFormulaPresets";

export interface LiveStateTabProps {
  dsaState: DsaNotebookState | null;
  pointers: DsaPointer[];
  variables: DsaVariable[];
  windows: DsaWindow[];
  formulaPresets: VariableFormulaPreset[];
  sharedArrayPointerPair: {
    array: ArrayStructure;
    first: DsaPointer;
    second: DsaPointer;
  } | null;
  availableTargets: Array<{
    key: string;
    label: string;
    args: Record<string, unknown>;
  }>;
  currentPointerTargetKey: (ptr: DsaPointer) => string;
  handleRetargetPointer: (pointerId: string, targetKey: string) => void;
  handleCreatePointer: () => void;
  handleCreateVariable: () => void;
  handleCommitInlineVarEdit: (name: string, hadExpression: boolean) => void;
  ptrName: string;
  setPtrName: (val: string) => void;
  ptrTarget: string;
  setPtrTarget: (val: string) => void;
  varName: string;
  setVarName: (val: string) => void;
  varInput: string;
  setVarInput: (val: string) => void;
  varIsAssertion: boolean;
  setVarIsAssertion: React.Dispatch<React.SetStateAction<boolean>>;
  editingVarName: string | null;
  setEditingVarName: (val: string | null) => void;
  editingVarDraft: string;
  setEditingVarDraft: (val: string) => void;
  notice: string | null;
  setNotice: (val: string | null) => void;
  onExecuteAction: (
    toolName: string,
    args: Record<string, unknown>,
  ) => DsaActionResult;
}

export const LiveStateTab: React.FC<LiveStateTabProps> = ({
  dsaState,
  pointers,
  variables,
  windows,
  formulaPresets,
  sharedArrayPointerPair,
  availableTargets,
  currentPointerTargetKey,
  handleRetargetPointer,
  handleCreatePointer,
  handleCreateVariable,
  handleCommitInlineVarEdit,
  ptrName,
  setPtrName,
  ptrTarget,
  setPtrTarget,
  varName,
  setVarName,
  varInput,
  setVarInput,
  varIsAssertion,
  setVarIsAssertion,
  editingVarName,
  setEditingVarName,
  editingVarDraft,
  setEditingVarDraft,
  notice,
  setNotice,
  onExecuteAction,
}) => (
    <div className="book-scroll book-live">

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
      <details className="trace-operations"><summary>Operation counts</summary>
      <Operations ops={dsaState?.ops} reset={()=>onExecuteAction("reset_operations",{})}/>
      </details>
      {notice && <div role="status">{notice}</div>}
    </div>
);
