import React from "react";

import { NotebookIcon } from "../../notebook/NotebookIcon";
import type { TraceEntry } from "./types";

export interface TraceTimelineTabProps {
  traceEntries: TraceEntry[];
  activeTraceIdx: number;
  isPlayingTrace: boolean;
  setIsPlayingTrace: (val: boolean) => void;
  copiedTrace: boolean;
  jumpToTraceIndex: (idx: number) => void;
  handleCopyTraceMarkdown: () => void;
  handleExportTraceJson: () => void;
  onClear: () => void;
}

export const TraceTimelineTab: React.FC<TraceTimelineTabProps> = ({
  traceEntries,
  activeTraceIdx,
  isPlayingTrace,
  setIsPlayingTrace,
  copiedTrace,
  jumpToTraceIndex,
  handleCopyTraceMarkdown,
  handleExportTraceJson,
  onClear,
}) => (
    /* Playable Dry-Run Step Trace Filmstrip + Export */
    <div
      className="book-scroll run-timeline"
      data-testid="panel-trace-list"
    >
      {traceEntries.length === 0 ? (
        <div>
          Move a pointer or update a variable, then choose{" "}
          <strong>Record step</strong> to save your first checkpoint.
        </div>
      ) : (
        <>
          {/* Playable Filmstrip Scrubber Bar */}
          <div className="run-player" data-testid="panel-trace-player">
            <div>
              <div>
                <button
                  type="button"
                  aria-label="First step"
                  disabled={activeTraceIdx <= 0}
                  title="First step"
                  onClick={() => {
                    setIsPlayingTrace(false);
                    jumpToTraceIndex(0);
                  }}
                >
                  <NotebookIcon name="prev" />
                </button>
                <button
                  type="button"
                  data-testid="panel-trace-play-btn"
                  disabled={traceEntries.length < 2}
                  onClick={() => {
                    if (isPlayingTrace) {
                      setIsPlayingTrace(false);
                    } else {
                      if (activeTraceIdx >= traceEntries.length - 1) {
                        jumpToTraceIndex(0);
                      }
                      setIsPlayingTrace(true);
                    }
                  }}
                >
                  {isPlayingTrace ? "Pause" : "Play"}
                </button>
                <button
                  type="button"
                  aria-label="Next step"
                  disabled={activeTraceIdx >= traceEntries.length - 1}
                  title="Next step"
                  onClick={() => {
                    setIsPlayingTrace(false);
                    jumpToTraceIndex(
                      Math.min(
                        traceEntries.length - 1,
                        activeTraceIdx + 1,
                      ),
                    );
                  }}
                >
                  <NotebookIcon name="next" />
                </button>
              </div>
              <span>
                {Math.min(activeTraceIdx + 1, traceEntries.length)}/
                {traceEntries.length}
              </span>
            </div>
            {traceEntries.length > 1 && (
              <input
                type="range"
                aria-label="Scrub trace step"
                min={0}
                max={traceEntries.length - 1}
                value={Math.min(
                  activeTraceIdx,
                  traceEntries.length - 1,
                )}
                onChange={(e) => {
                  setIsPlayingTrace(false);
                  jumpToTraceIndex(Number(e.target.value));
                }}
              />
            )}
          </div>
          {traceEntries.map((entry, idx) => {
            const isActive = idx === activeTraceIdx;
            const defaultTitle = `Step ${entry.step}`;
            const hasCustomTitle =
              Boolean(entry.title) &&
              entry.title !== defaultTitle &&
              !entry.title?.startsWith(`${defaultTitle}:`);
            const trimmedStepTitle = entry.title?.startsWith(
              `${defaultTitle}: `,
            )
              ? entry.title.slice(`${defaultTitle}: `.length)
              : entry.title;
            return (
              <button
                key={entry.step}
                type="button"
                className="run-step"
                aria-current={isActive ? "step" : false}
                data-testid={`panel-trace-step-${entry.step}`}
                onClick={() => {
                  setIsPlayingTrace(false);
                  jumpToTraceIndex(idx);
                }}
                title="Click to restore this step onto the canvas"
              >
                <div>
                  <span>
                    <span>Step {entry.step}</span>
                    {entry.source && (
                      <span>
                        {entry.source === "ai" ? "AI" : "You"}
                      </span>
                    )}
                    {entry.codeLine ? (
                      <span>L{entry.codeLine}</span>
                    ) : null}
                    {entry.modifiedByUser && <span>Edited</span>}
                  </span>
                  <span>{isActive ? "Active" : "Restore"}</span>
                </div>
                {(hasCustomTitle ||
                  (trimmedStepTitle &&
                    trimmedStepTitle !== defaultTitle)) && (
                  <div>{trimmedStepTitle}</div>
                )}
                <div className="run-values">
                  {entry.pointers.map((p) => (
                    <span key={p.name} style={{ color: p.color }}>
                      {p.name}:{p.display}
                    </span>
                  ))}
                  {entry.variables.map((v) => (
                    <span key={v.name}>
                      {v.name}={v.value}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
          {/* Export & Clear Footer */}
          <div className="run-export">
            <div>
              <button
                type="button"
                data-testid="panel-trace-copy-md-btn"
                onClick={handleCopyTraceMarkdown}
              >
                {copiedTrace ? "Copied ✓" : "Copy Markdown"}
              </button>
              <button
                type="button"
                data-testid="panel-trace-export-json-btn"
                onClick={handleExportTraceJson}
              >
                Export JSON
              </button>
            </div>
            <button
              type="button"
              data-testid="panel-trace-clear-btn"
              onClick={() => {
                setIsPlayingTrace(false);
                onClear();
              }}
            >
              Clear
            </button>
          </div>
        </>
      )}
    </div>
);
