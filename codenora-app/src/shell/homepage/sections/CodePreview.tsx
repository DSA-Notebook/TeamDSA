import React from "react";

import { tokenizeCodeLine } from "../../../notebook/notebookUtils";

export function CodePreview({ code, line }: { code: string; line: number }) {
  return (
    <pre className="landing-code" tabIndex={0} aria-label="Python example">
      {code.split("\n").map((source, i) => (
        <code key={i} data-active={line === i + 1}>
          {tokenizeCodeLine(source, "python").map((token, index) => (
            <span key={index} className={`nb-tok-${token.type}`}>
              {token.text}
            </span>
          ))}
          {"\n"}
        </code>
      ))}
    </pre>
  );
}
