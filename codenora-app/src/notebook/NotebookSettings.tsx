import React from "react";
import type { StudentPreferences } from "../../../server/dsa/studentPreferences";
import { CODE_LANGUAGE_LABELS } from "./notebookTypes";

export function NotebookSettings({
  preferences,
  onPreferences,
}: {
  preferences: StudentPreferences;
  onPreferences: (value: StudentPreferences) => void;
}) {
  return (
    <div
      className="nb-settings"
      role="dialog"
      aria-label="Notebook settings"
      onKeyDown={(e) => {
        if (e.key !== "Escape") e.stopPropagation();
      }}
    >
      <strong>Notebook settings</strong>
      <label>
        Code language
        <select
          value={preferences.preferredLanguage}
          onChange={(e) =>
            onPreferences({
              ...preferences,
              preferredLanguage: e.target
                .value as StudentPreferences["preferredLanguage"],
            })
          }
        >
          {Object.entries(CODE_LANGUAGE_LABELS).map(([key, label]) => (
            <option value={key} key={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Explanations
        <select
          value={preferences.explanationDepth}
          onChange={(e) =>
            onPreferences({
              ...preferences,
              explanationDepth: e.target
                .value as StudentPreferences["explanationDepth"],
            })
          }
        >
          <option value="concise">Concise</option>
          <option value="detailed">Detailed</option>
        </select>
      </label>
      <label>
        Hide solutions on revisit
        <input
          type="checkbox"
          checked={preferences.hideSolutionsOnRevisit}
          onChange={(e) =>
            onPreferences({
              ...preferences,
              hideSolutionsOnRevisit: e.target.checked,
            })
          }
        />
      </label>
      <label>
        Reduce motion
        <input
          type="checkbox"
          checked={preferences.reducedMotion}
          onChange={(e) =>
            onPreferences({ ...preferences, reducedMotion: e.target.checked })
          }
        />
      </label>
      <small>
        Saved with this notebook and shared with connected MCP assistants.
      </small>
    </div>
  );
}
