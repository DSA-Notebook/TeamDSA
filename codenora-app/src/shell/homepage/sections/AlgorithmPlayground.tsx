import React, { useEffect, useRef, useState } from "react";

import {
  binarySearch,
  examples,
  sorted,
  type Example,
} from "../data/algorithmExamples";

import { guides } from "../data/studyGuides";

import { CodePreview } from "./CodePreview";

import type { Starter } from "../data/notebookStarters";

export function Diagram({ example, step }: { example: Example; step: number }) {
  const frame = example.frames[step];
  const values = frame.values ?? example.values;
  if (example.edges) {
    const coords =
      example.id === "tree"
        ? [
            [200, 30],
            [105, 104],
            [295, 104],
            [52, 180],
            [153, 180],
            [247, 180],
            [348, 180],
          ]
        : [
            [200, 30],
            [90, 104],
            [310, 104],
            [44, 180],
            [154, 180],
            [310, 180],
          ];
    const visited = example.frames.slice(0, step).flatMap((f) => f.active);
    return (
      <svg
        className="landing-graph"
        viewBox="0 0 400 216"
        role="img"
        aria-label={frame.note}
      >
        {example.edges.map(([a, b]) => (
          <line
            key={`${a}-${b}`}
            x1={coords[a][0]}
            y1={coords[a][1]}
            x2={coords[b][0]}
            y2={coords[b][1]}
            stroke="#91a9d9"
            strokeWidth="2"
          />
        ))}
        {values.map((v, i) => (
          <g key={i} transform={`translate(${coords[i].join(" ")})`}>
            <circle
              r="22"
              fill={
                frame.active.includes(i)
                  ? "#2563eb"
                  : visited.includes(i)
                  ? "#d1fae5"
                  : "#fff"
              }
              stroke="#80a8ed"
            />
            <text
              textAnchor="middle"
              y="6"
              fill={frame.active.includes(i) ? "white" : "#163765"}
            >
              {v}
            </text>
          </g>
        ))}
      </svg>
    );
  }
  return (
    <div className="landing-array">
      {values.map((v, i) => {
        const labels = Object.entries(frame.pointers ?? {})
          .filter(([, index]) => index === i)
          .map(([name]) => name);
        return (
          <React.Fragment key={i}>
            {example.id === "list" && i > 0 && (
              <span>{frame.split === i ? "│" : "→"}</span>
            )}
            <div
              className="landing-cell"
              data-active={frame.active.includes(i)}
            >
              <small>{example.id !== "list" && i}</small>
              <strong>{v}</strong>
              {labels.length > 0 && (
                <em>
                  ↑<br />
                  {labels.join("\n")}
                </em>
              )}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}

export function MiniSearch({
  step,
  setStep,
  onExplore,
}: {
  step: number;
  setStep: (step: number) => void;
  onExplore: () => void;
}) {
  const example = binarySearch(38);

  return (
    <aside className="sz-home-glass-shell sz-hero__aside-note mini-search">
      <div>
        <strong>Binary search</strong>
        <span>Target 38</span>
      </div>
      <Diagram example={example} step={step} />
      <p aria-live="polite">{example.frames[step].note}</p>
      <button onClick={() => setStep((step + 1) % example.frames.length)}>
        {step === example.frames.length - 1 ? "Start over ↺" : "Next step →"}
      </button>
      <button className="see-code" onClick={onExplore}>
        See code →
      </button>
    </aside>
  );
}

export function AlgorithmPlayground({
  onStart,
  request,
  inView,
}: {
  onStart: (s: Starter) => void;
  request?: { step: number; showCode: boolean };
  inView: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [example, setExample] = useState(() => binarySearch(38));
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [view, setView] = useState("Visualization");
  const last = example.frames.length - 1;
  const frame = example.frames[step];
  const guide = guides[example.id];
  function seek(index: number) {
    setPlaying(false);
    setStep(index);
  }
  useEffect(() => {
    if (request) {
      setExample(binarySearch(38));
      seek(request.step);
      setView(request.showCode ? "Code" : "Visualization");
    }
  }, [request]);
  useEffect(() => {
    const win = root.current?.ownerDocument.defaultView;
    if (!win || !playing || !inView) {
      return;
    }
    if (step === last) {
      setPlaying(false);
      return;
    }
    const timer = win.setTimeout(() => setStep(step + 1), 2200);
    return () => win.clearTimeout(timer);
  }, [step, last, playing, inView]);
  return (
    <div ref={root} className="landing-play" data-testid="algorithm-playground">
      <select
        className="mobile-algorithm"
        aria-label="Algorithm"
        value={example.id}
        onChange={(event) => {
          const next = examples.find((item) => item.id === event.target.value);
          if (next) {
            seek(0);
            setExample(next);
          }
        }}
      >
        {examples.map((item) => (
          <option key={item.id} value={item.id}>
            {item.title}
          </option>
        ))}
      </select>
      <div className="landing-tabs mobile-views">
        {["Visualization", "Code", "Explanation"].map((name) => (
          <button
            key={name}
            aria-pressed={view === name}
            onClick={() => setView(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="landing-tabs desktop-algorithms">
        {examples.map((item) => (
          <button
            key={item.id}
            aria-pressed={item.id === example.id}
            onClick={() => {
              seek(0);
              setExample(item);
            }}
          >
            {item.title}
          </button>
        ))}
      </div>
      <div className="landing-board" data-view={view}>
        <div className="landing-trace">
          <h3>{example.task}</h3>
          <div className="algorithm-guide">
            {guide.summary}
            <small>
              {guide.level} · Time {guide.time} · Space {guide.space}
            </small>
          </div>
          {example.id === "binary" && (
            <label>
              Target{" "}
              <select
                aria-label="Search target"
                value={example.values[example.frames[last].active[0]]}
                onChange={(e) => {
                  seek(0);
                  setExample(binarySearch(Number(e.target.value)));
                }}
              >
                {sorted.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          )}
          <Diagram example={example} step={step} />
          <p aria-live="polite">{frame.note}</p>
          <div className="landing-controls">
            <button onClick={() => seek(0)} aria-label="Reset example">
              ↺
            </button>
            <button
              disabled={!step}
              onClick={() => seek(step - 1)}
              aria-label="Previous step"
            >
              ←
            </button>
            {last > 0 && (
              <button
                className="landing-blue"
                onClick={() => {
                  if (step === last) {
                    setStep(0);
                  }
                  setPlaying(!playing);
                }}
              >
                {playing ? "Pause" : step === last ? "Replay" : "Play"}
              </button>
            )}
            <button
              disabled={step === last}
              onClick={() => seek(step + 1)}
              aria-label="Next step"
            >
              →
            </button>
            <span>
              Step {step + 1} / {last + 1}
            </span>
          </div>
        </div>
        <div className="landing-source">
          <strong>solution.py</strong>
          <CodePreview code={example.code} line={example.frames[step].line} />
          <button
            className="sz-glass-button sz-glass-button--primary"
            onClick={() => onStart({ example, step })}
          >
            Open in my notebook →
          </button>
        </div>
      </div>
    </div>
  );
}
