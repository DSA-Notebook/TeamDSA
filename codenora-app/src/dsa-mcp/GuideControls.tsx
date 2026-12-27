import React, { useState } from "react";
import type {
  ArrayStructure,
  LinkedListStructure,
  DpTableStructure,
} from "../../../server/dsa/dsaStateModel";
import "./GuideControls.scss";

type Apply = (tool: string, args: Record<string, unknown>) => void;
export function RangeControls({
  array,
  index,
  apply,
}: {
  array: ArrayStructure;
  index: number;
  apply: Apply;
}) {
  const [kind, setKind] = useState("sorted");
  const [start, setStart] = useState("0");
  const [end, setEnd] = useState(String(index));
  const max = array.elements.length - 1;
  const valid =
    start !== "" &&
    end !== "" &&
    Number(start) <= Number(end) &&
    Number(end) <= max &&
    Number(start) >= 0;
  return (
    <form
      className="dsa-guide"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid)
          apply("create_window", {
            arrayId: array.id,
            rangeKind: kind,
            startIndex: Number(start),
            endIndex: Number(end),
          });
      }}
    >
      <label>
        Range
        <select
          aria-label="Range type"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          {["sorted", "unsorted", "partition", "window"].map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <div>
        <input
          type="number"
          aria-label="First index"
          min={0}
          max={max}
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
        to
        <input
          type="number"
          aria-label="Last index"
          min={0}
          max={max}
          value={end}
          onChange={(e) => setEnd(e.target.value)}
        />
        <button disabled={!valid}>Add band</button>
      </div>
    </form>
  );
}
export function LinkControls({
  list,
  index,
  apply,
}: {
  list: LinkedListStructure;
  index: number;
  apply: Apply;
}) {
  const current = list.nodes.findIndex(
    (n) => n.nodeId === list.nodes[index]?.nextId,
  );
  const [next, setNext] = useState(current);
  return (
    <div className="dsa-guide">
      <label>
        [{index}].next
        <select
          aria-label="Next node"
          value={next}
          onChange={(e) => setNext(Number(e.target.value))}
        >
          <option value={-1}>null</option>
          {list.nodes.map((n, i) => (
            <option key={n.nodeId} value={i}>
              [{i}] {String(n.value)}
            </option>
          ))}
        </select>
      </label>
      {current !== next && (
        <div>
          <span>
            {current < 0 ? "null" : current} → {next < 0 ? "null" : next}
          </span>
          <button
            type="button"
            onClick={() =>
              apply("linked_list_relink", {
                structureId: list.id,
                fromIndex: index,
                toIndex: next < 0 ? null : next,
              })
            }
          >
            Relink
          </button>
        </div>
      )}
    </div>
  );
}
export function DpControls({
  dp,
  row,
  col,
  apply,
}: {
  dp: DpTableStructure;
  row: number;
  col: number;
  apply: Apply;
}) {
  const cell = { row, col };
  const same = (c: typeof cell) => c.row === row && c.col === col;
  const active = dp.guide?.active;
  const bases = dp.guide?.baseCases ?? [];
  const deps = dp.guide?.dependencies ?? [];
  const toggle = (cells: typeof bases) =>
    cells.some(same) ? cells.filter((c) => !same(c)) : [...cells, cell];
  const set = (args: Record<string, unknown>) =>
    apply("dp_explain", { structureId: dp.id, ...args });
  return (
    <div className="dsa-guide">
      <button type="button" onClick={() => set({ baseCases: toggle(bases) })}>
        {bases.some(same) ? "Unmark" : "Mark"} base case
      </button>
      <button
        type="button"
        onClick={() => set({ active: active && same(active) ? null : cell })}
      >
        {active && same(active) ? "Clear active cell" : "Set active cell"}
      </button>
      {active && !same(active) && (
        <button
          type="button"
          onClick={() => set({ dependencies: toggle(deps) })}
        >
          {deps.some(same) ? "Unlink from" : "Feeds"} [{active.row},{active.col}
          ]
        </button>
      )}
    </div>
  );
}
