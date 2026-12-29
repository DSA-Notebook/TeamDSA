import React, { useState } from "react";
import type { NotebookPageRecord as Page } from "../platform/storage/notebookStore";
import {
  zeroOps,
  type OperationCounts,
} from "../../../server/dsa/dsaStateModel";
import type { ComparisonBlock, SectionBlock } from "./notebookTypes";
import type { useNotebookInteractions } from "./useNotebookInteractions";
import { CheckpointMiniPreview } from "./CheckpointMiniPreview";
import { NotebookIcon } from "./NotebookIcon";
import "./ApproachViews.scss";

const labels: Record<keyof OperationCounts, string> = {
  comparisons: "Comparisons",
  swaps: "Swaps",
  pointerMoves: "Pointer moves",
  writes: "Writes",
  lookups: "Lookups",
  extraVariables: "Extra variables",
};
export function Operations({
  ops = zeroOps,
  reset,
}: {
  ops?: OperationCounts;
  reset?: () => void;
}) {
  return (
    <div className="nb-ops">
      {reset && (
        <div>
          <strong>Ops</strong>
          <button
            type="button"
            onClick={reset}
            aria-label="Reset operation counts"
          >
            Reset
          </button>
        </div>
      )}
      <small title="Counts successful DSA actions, including manual edits. A swap counts once. Initial structures and highlights do not count.">
        Measured operations on this example
      </small>
      <dl>
        {(Object.keys(labels) as (keyof OperationCounts)[]).map((k) => (
          <div key={k}>
            <dt>{labels[k]}</dt>
            <dd>{ops[k] ?? 0}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
export function ApproachBar({
  pages,
  current,
  go,
  save,
  compare,
}: {
  pages: Page[];
  current: Page;
  go: (id: string) => void;
  save: (label: string, rename: boolean) => void;
  compare: () => void;
}) {
  const active = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    active.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [current.id]);
  const [editing, setEditing] = useState<"new" | "rename" | null>(null);
  const [label, setLabel] = useState("");
  return (
    <nav
      aria-label="Problem approaches"
      className="nb-approaches"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") setEditing(null);
      }}
    >
      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!label.trim()) return;
            save(label.trim(), editing === "rename");
            setEditing(null);
          }}
        >
          <input
            autoFocus
            aria-label="Approach name"
            maxLength={48}
            value={label}
            placeholder="e.g. Hash map"
            onChange={(e) => setLabel(e.target.value)}
          />
          <button type="submit" disabled={!label.trim()}>
            {editing === "new" ? "Create" : "Save"}
          </button>
          <button
            type="button"
            aria-label="Cancel"
            onClick={() => setEditing(null)}
          >
            ×
          </button>
        </form>
      ) : (
        <>
          <div>
            {pages.map((p, i) => (
              <button
                type="button"
                key={p.id}
                ref={p.id === current.id ? active : undefined}
                aria-pressed={p.id === current.id}
                title={p.approachLabel ?? p.name}
                onClick={() => go(p.id)}
              >
                {p.approachLabel || "Approach " + (i + 1)}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Rename approach"
            title="Rename approach"
            onClick={() => {
              setLabel(current.approachLabel ?? "Approach 1");
              setEditing("rename");
            }}
          >
            <NotebookIcon name="write" size={14} />
          </button>
          <button
            type="button"
            onClick={() => {
              setLabel("");
              setEditing("new");
            }}
          >
            <NotebookIcon name="plus" size={14} />
            Approach
          </button>
          {pages.length > 1 && (
            <button type="button" onClick={compare}>
              <NotebookIcon name="comparison" size={14} />
              Compare
            </button>
          )}
        </>
      )}
    </nav>
  );
}
export function ComparisonView({
  block,
  actions,
  pages,
  go,
}: {
  block: ComparisonBlock;
  actions: ReturnType<typeof useNotebookInteractions>;
  pages: readonly Page[];
  go?: (id: string) => void;
}) {
  const [index, setIndex] = useState<number | null>(null);
  const columns = React.useRef<HTMLDivElement>(null);
  const [column, setColumn] = useState(0);
  function move(direction: number) {
    const el = columns.current;
    if (el) el.scrollLeft += direction * el.clientWidth;
  }
  const linked = block.pageIds.flatMap(
    (id) => pages.find((p) => p.id === id) ?? [],
  );
  const max = Math.max(
    0,
    ...linked.map((p) => (p.learningSession?.steps.length ?? 0) - 1),
  );
  const position = Math.min(max, index ?? max);
  return (
    <div
      className={`nb-block nb-compare ${
        actions.selectedId === block.id ? "nb-block--selected" : ""
      } ${
        actions.multiSelectedIds.has(block.id) &&
        actions.multiSelectedIds.size > 1
          ? "nb-block--multi-selected"
          : ""
      }`}
      data-notebook-block={block.id}
      data-testid="approach-comparison"
      style={{
        left: block.x,
        top: block.y,
        width: block.width,
        height: block.height,
      }}
      onWheel={(e) => {
        if ((e.target as HTMLElement).closest(".nb-compare-columns"))
          e.stopPropagation();
        else actions.handleWheelPassThrough(e);
      }}
      onClick={(e) => {
        e.stopPropagation();
        actions.selectBlock(block.id, e.shiftKey);
      }}
    >
      <header onPointerDown={(e) => actions.startDrag(e, block)}>
        <NotebookIcon name="comparison" />
        <strong>{block.title}</strong>
        {linked.length > 1 && (
          <span
            className="nb-compare-nav"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Previous approach"
              disabled={!column}
              onClick={() => move(-1)}
            >
              ‹
            </button>
            {column + 1}/{linked.length}
            <button
              type="button"
              aria-label="Next approach"
              disabled={column >= linked.length - 1}
              onClick={() => move(1)}
            >
              ›
            </button>
          </span>
        )}
        <button
          type="button"
          aria-label="Delete comparison"
          onClick={() => actions.deleteBlock(block.id)}
        >
          ×
        </button>
      </header>
      <div
        className="nb-compare-columns"
        ref={columns}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.clientWidth)
            setColumn(Math.round(el.scrollLeft / el.clientWidth));
        }}
      >
        {linked.map((p) => {
          const items = p.notebookBlocks ?? [];
          const section =
            items.find(
              (b): b is SectionBlock =>
                b.kind === "section" && b.groupRole === "approach",
            ) ?? items.find((b): b is SectionBlock => b.kind === "section");
          const insight = items.find(
            (b) => b.kind === "sticky" && b.category === "insight",
          );
          const steps = p.learningSession?.steps ?? [];
          const step = steps[Math.min(position, steps.length - 1)];
          const snapshot = step?.currentSnapshot ?? p.dsaState;
          const hidden = items.some(
            (b) => b.kind === "section" && b.solutionHidden,
          );
          return (
            <article key={p.id}>
              <button type="button" onClick={() => go?.(p.id)}>
                {p.approachLabel || p.name} ↗
              </button>
              {hidden ? (
                <p>Solution hidden</p>
              ) : (
                <>
                  <small>Theoretical Big-O</small>
                  <strong>
                    Time {section?.timeComplexity || "—"} · Space{" "}
                    {section?.spaceComplexity || "—"}
                  </strong>
                  <input
                    className="nb-key-idea"
                    aria-label={"Key idea for " + (p.approachLabel || p.name)}
                    placeholder={
                      insight?.kind === "sticky"
                        ? insight.content
                        : step?.explanation || "Add key idea…"
                    }
                    value={block.ideas?.[p.id] ?? ""}
                    onChange={(e) =>
                      actions.updateBlock(block.id, {
                        ideas: { ...block.ideas, [p.id]: e.target.value },
                      })
                    }
                    onKeyDown={(e) => e.stopPropagation()}
                  />
                  <Operations ops={snapshot?.ops} />
                  <small>
                    {step
                      ? "Step " +
                        (Math.min(position, steps.length - 1) + 1) +
                        " / " +
                        steps.length +
                        " · " +
                        step.title
                      : "Live state"}
                  </small>
                  {snapshot && <CheckpointMiniPreview state={snapshot} />}
                </>
              )}
            </article>
          );
        })}
        {linked.length < 2 && <p>Add another approach and select Compare.</p>}
      </div>
      <label>
        Step {position + 1} / {max + 1}
        <input
          type="range"
          aria-label="Compare checkpoint step"
          min={0}
          max={max}
          disabled={!max}
          value={position}
          onChange={(e) => setIndex(Number(e.target.value))}
        />
      </label>
    </div>
  );
}
