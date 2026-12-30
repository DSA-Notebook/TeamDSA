import React from "react";

import { SmartZeroModal } from "../../../platform/ui/SmartZeroModal";

import type { Starter } from "../data/notebookStarters";

export function Welcome({
  doc,
  win,
  onClose,
  onChoose,
}: {
  doc?: Document;
  win?: Window;
  onClose: () => void;
  onChoose: (starter?: Starter | "playground") => void;
}) {
  return (
    <SmartZeroModal
      isOpen
      ownerDocument={doc}
      ownerWindow={win}
      onClose={onClose}
      title="What would you like to do?"
      subtitle="Choose a starting point. You can try the others later."
    >
      <div className="landing-welcome">
        <button autoFocus onClick={() => onChoose({ template: "problem" })}>
          Solve a coding problem<small>Work through Two Sum</small>
        </button>
        <button onClick={() => onChoose("playground")}>
          Visualize an algorithm
          <small>Explore the interactive playground</small>
        </button>
        <button onClick={() => onChoose({ template: "structure" })}>
          Create study notes<small>Start with a data structure template</small>
        </button>
        <button onClick={() => onChoose()}>
          Blank canvas<small>Start drawing from scratch</small>
        </button>
        <button onClick={() => onChoose()}>
          Skip and open a blank notebook
        </button>
      </div>
    </SmartZeroModal>
  );
}
