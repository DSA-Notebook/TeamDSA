import React, { useRef, useState } from "react";

import { templates, type Starter } from "../data/notebookStarters";
import { useSectionChoreography } from "../motion/scrollMotionEngine";

import { binarySearch } from "../data/algorithmExamples";

import { Diagram } from "./AlgorithmPlayground";

import { CodePreview } from "./CodePreview";

const pages = [
  ["Binary search", 23, "The values must be sorted before searching."],
  ["Edge cases", 2, "Check that the first element stays in the search range."],
  ["Revision", 38, "Why does the next range exclude the midpoint?"],
] as const;
const features = [
  ["Draw", "Circle the part of the array you still need to search."],
  ["Build", "Insert an editable array, tree, graph, stack or queue."],
  ["Write", "Pin the reasoning behind your next move beside the diagram."],
  ["Code", "Keep the Python implementation beside your notes."],
  ["Trace", "Move the pointers and follow the highlighted line."],
  ["Organize", "Keep examples, mistakes and revision notes on separate pages."],
];
export function StudioPreview({
  scrollRootRef,
  onStart,
}: {
  scrollRootRef: React.RefObject<HTMLElement | null>;
  onStart: (s: Starter) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const { hasEntered } = useSectionChoreography(ref, scrollRootRef, {
    threshold: 0.12,
  });
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(0);
  const [page, setPage] = useState(0);
  const example = binarySearch(pages[page][1]);
  const frame = example.frames[step];
  const { low, high } = frame.pointers!;
  const advance = () => setStep((step + 1) % example.frames.length);
  function selectPage(next: number) {
    setPage(next);
    setStep(0);
  }
  return (
    <section ref={ref} id="features" className="study-section">
      <div className="sz-home-inner">
        <h2>One notebook, from sketch to solution.</h2>
        <div className="landing-tabs">
          {features.map(([name], i) => (
            <button
              key={name}
              aria-pressed={index === i}
              onClick={() => {
                setIndex(i);
                if (i === 4) {
                  advance();
                } else if (i === 5) {
                  selectPage((page + 1) % pages.length);
                }
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div
          className={`studio-sample ${hasEntered ? "arrived" : ""}`}
          data-feature={index}
        >
          <div>
            <strong>
              {pages[page][0]} · Target {pages[page][1]}
            </strong>
            <div className="sample-drawing" key={index}>
              <Diagram example={example} step={step} />
              <svg viewBox="0 0 400 90" aria-hidden="true">
                <ellipse
                  pathLength="1"
                  cx={((low + high + 1) * 200) / 7}
                  cy="45"
                  rx={((high - low + 1) * 195) / 7}
                  ry="38"
                  fill="none"
                  stroke="#3673ed"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <p aria-live="polite">
              {frame.note} {index === 2 && <em>{pages[page][2]}</em>}
            </p>
            <button onClick={advance}>
              {step === example.frames.length - 1
                ? "Reset trace"
                : "Trace next step"}{" "}
              →
            </button>
          </div>
          <CodePreview code={example.code} line={example.frames[step].line} />
          <div className="sample-pages">
            {pages.map(([title], i) => (
              <button
                key={title}
                aria-pressed={page === i}
                onClick={() => selectPage(i)}
              >
                {title}
              </button>
            ))}
          </div>
        </div>
        <div className="study-caption">
          <p aria-live="polite">{features[index][1]}</p>
          <button
            className="sz-glass-button"
            onClick={() => onStart({ example, step })}
          >
            Try this notebook →
          </button>
        </div>
      </div>
    </section>
  );
}

export function Templates({
  onStart,
  onShowWelcome,
}: {
  onShowWelcome?: () => void;
  onStart: (s: Starter) => void;
}) {
  return (
    <section id="templates" className="study-section">
      <div className="sz-home-inner">
        <h2>Start with a template.</h2>
        <p>
          Everything on the canvas is editable.{" "}
          {onShowWelcome && (
            <button className="welcome-link" onClick={onShowWelcome}>
              Help me choose →
            </button>
          )}
        </p>
        <div className="starter-list">
          {templates.map(([id, name, detail]) => (
            <button key={id} onClick={() => onStart({ template: id })}>
              <strong>{name}</strong>
              <span>{detail}</span>
              <b aria-hidden="true">↗</b>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
