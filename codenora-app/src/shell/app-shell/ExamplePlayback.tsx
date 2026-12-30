import React from "react";

import type { LearningSessionState } from "../../../../server/dsa/learningSessionModel";
import type { LearningNavigationAction } from "../../dsa-mcp/useDsaMcpBridge";

export function ExamplePlayback({
  session,
  navigate,
  hidden,
}: {
  session: LearningSessionState;
  navigate: (action: LearningNavigationAction, index?: number) => void;
  hidden: boolean;
}) {
  const root = React.useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = React.useState(false);
  const [compact, setCompact] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  const index = session.currentStepIndex;
  const step = session.steps[index];
  const last = session.steps.length - 1;
  const modified = step?.modifiedByUser;
  React.useEffect(() => {
    if (modified) {
      setPlaying(false);
    }
  }, [index, modified]);
  React.useEffect(() => {
    const win = root.current?.ownerDocument.defaultView;
    if (!playing) {
      return;
    }
    if (!win || hidden || index >= last) {
      setPlaying(false);
      return;
    }
    const timer = win.setTimeout(() => navigate("next"), 2200);
    return () => win.clearTimeout(timer);
  }, [playing, hidden, index, last, navigate]);
  if (!step || hidden) {
    return null;
  }
  function seek(i: number) {
    setPlaying(false);
    setConfirm(false);
    navigate("goto", i);
  }
  return (
    <div
      className="example-playback"
      data-testid="example-playback"
      ref={root}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {compact ? (
        <button onClick={() => setCompact(false)}>
          Show steps · {index + 1}/{last + 1}
        </button>
      ) : (
        <>
          <div className="example-transport">
            <button
              disabled={!index}
              aria-label="Previous example step"
              onClick={() => seek(index - 1)}
            >
              ←
            </button>
            <button
              className="example-play"
              onClick={() => {
                if (index === last) {
                  navigate("goto", 0);
                }
                setPlaying(!playing);
              }}
            >
              {playing ? "Pause" : index === last ? "Replay" : "Play"}
            </button>
            <button
              disabled={index === last}
              aria-label="Next example step"
              onClick={() => seek(index + 1)}
            >
              →
            </button>
            <strong>
              Step {index + 1} of {last + 1}
            </strong>
            <button
              onClick={() => {
                setCompact(true);
                setConfirm(false);
                setPlaying(false);
              }}
              title="Hide controls and edit the example"
            >
              Explore
            </button>
            <button
              title="Restore the original diagram steps"
              aria-label="Reset example"
              onClick={() => {
                setPlaying(false);
                setConfirm(!confirm);
              }}
            >
              ↺
            </button>
          </div>
          {confirm ? (
            <div>
              Reset diagram edits on all steps?{" "}
              <button
                onClick={() => {
                  navigate("reset_lesson");
                  setConfirm(false);
                }}
              >
                Reset
              </button>{" "}
              <button onClick={() => setConfirm(false)}>Cancel</button>
            </div>
          ) : (
            <div aria-live="polite">
              {modified ? "Edited · " : ""}
              {step.explanation}
            </div>
          )}
        </>
      )}
    </div>
  );
}
