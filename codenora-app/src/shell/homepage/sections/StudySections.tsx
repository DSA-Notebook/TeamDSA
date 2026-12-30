import React, { useRef, useState } from "react";

import { templates, type Starter } from "../data/notebookStarters";
import { useSectionChoreography } from "../motion/scrollMotionEngine";

import { examples } from "../data/algorithmExamples";

import { Diagram } from "./AlgorithmPlayground";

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
  const example = examples[0];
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
                  setStep(1);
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
            <strong>Search patterns　 /　 Binary search</strong>
            <div className="sample-drawing">
              <Diagram example={example} step={step} />
              <svg viewBox="0 0 400 90" aria-hidden="true">
                <path
                  d={
                    step
                      ? "M232 13 Q409 -10 394 51 Q391 82 274 76 Q213 72 232 13"
                      : "M21 10 Q390 -9 395 35 Q412 89 80 78 Q-22 72 13 14 Q20 5 58 9"
                  }
                  fill="none"
                  stroke="#3673ed"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <p>{example.frames[step].note}</p>
            <button onClick={() => setStep(1 - step)}>
              {step ? "Reset trace" : "Trace next step"} →
            </button>
          </div>
          <pre>
            {example.code.split("\n").map((line, i) => (
              <code data-active={example.frames[step].line === i + 1} key={i}>
                {line}
                {"\n"}
              </code>
            ))}
          </pre>
          <div className="sample-pages">
            01　Binary search　　　 02　Edge cases　　　 03　Revision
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

export function Templates({ onStart }: { onStart: (s: Starter) => void }) {
  return (
    <section id="templates" className="study-section">
      <div className="sz-home-inner">
        <h2>Start with a template.</h2>
        <p>Choose a starting point. Everything on the canvas is editable.</p>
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
