import React from "react";

import { CODE_PRESETS } from "./types";

export interface CodeSyncTabProps {
  codePreset: string;
  codeText: string;
  codeLines: string[];
  activeCodeLine: number | null;
  isEditingCode: boolean;
  setIsEditingCode: React.Dispatch<React.SetStateAction<boolean>>;
  bindCode: (preset: string, text: string, line?: number | null) => void;
}

export const CodeSyncTab: React.FC<CodeSyncTabProps> = ({
  codePreset,
  codeText,
  codeLines,
  activeCodeLine,
  isEditingCode,
  setIsEditingCode,
  bindCode,
}) => (
    /* Interactive Code <-> Canvas Step Sync */
    <div className="book-scroll run-code" data-testid="panel-code-sync">
      <div>
        <select
          aria-label="Algorithm code preset"
          data-testid="panel-code-preset-select"
          value={codePreset}
          onChange={(e) => {
            const key = e.target.value;
            bindCode(
              key,
              CODE_PRESETS[key]?.code ?? (key ? codeText : ""),
            );
            setIsEditingCode(key === "custom");
          }}
        >
          <option value="">No code linked</option>
          {Object.entries(CODE_PRESETS).map(([k, p]) => (
            <option key={k} value={k}>
              {p.label}
            </option>
          ))}
          <option value="custom">Custom snippet</option>
        </select>
        <button
          type="button"
          data-testid="panel-code-edit-toggle"
          onClick={() => setIsEditingCode((v) => !v)}
        >
          {isEditingCode ? "Done" : "Edit"}
        </button>
      </div>
      {isEditingCode ? (
        <textarea
          data-testid="panel-code-textarea"
          aria-label="Algorithm code"
          value={codeText}
          onChange={(e) => {
            bindCode("custom", e.target.value);
          }}
          rows={8}
        />
      ) : (
        <div>
          {!codeText && (
            <div>Choose a preset or edit a custom snippet.</div>
          )}
          {codeLines.map((line, idx) => {
            const lineNum = idx + 1;
            const active = activeCodeLine === lineNum;
            return (
              <button
                key={lineNum}
                type="button"
                aria-pressed={active}
                data-testid={`panel-code-line-${lineNum}`}
                onClick={() =>
                  bindCode(
                    codePreset,
                    codeText,
                    active ? null : lineNum,
                  )
                }
              >
                <span>{lineNum}</span>
                <span>{line || " "}</span>
              </button>
            );
          })}
        </div>
      )}
      <div>
        Select a line, then choose <strong>Record step</strong> to link
        it to the current canvas.
      </div>
    </div>
);
