import React from "react";
import { createPortal } from "react-dom";

import { CODE_LANGUAGE_LABELS, type CodeCanvasBlock } from "./notebookTypes";

export function CodeFocus({
  block,
  line,
  update,
}: {
  block: CodeCanvasBlock;
  line?: number;
  update: (code: string) => void;
}) {
  const [host, setHost] = React.useState<HTMLElement | null>(null);
  const dialog = React.useRef<HTMLDialogElement>(null);
  const editor = React.useRef<HTMLTextAreaElement>(null);
  const initialLine = React.useRef<number | undefined>(undefined);
  React.useLayoutEffect(() => {
    if (!host) {
      return;
    }
    const modal = dialog.current!;
    modal.showModal();
    const area = editor.current!;
    area.focus();
    const selected = initialLine.current;
    if (selected) {
      const lines = area.value.split("\n");
      const start = lines
        .slice(0, selected - 1)
        .reduce((n, l) => n + l.length + 1, 0);
      area.setSelectionRange(start, start + (lines[selected - 1]?.length ?? 0));
      area.scrollTop = Math.max(0, (selected - 4) * 24);
    }
    return () => modal.close();
  }, [host]);
  return (
    <>
      <button
        type="button"
        title="Expand code editor"
        aria-label="Expand code editor"
        className="nb-icon-btn"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          initialLine.current = line;
          setHost(
            e.currentTarget.closest<HTMLElement>("[data-theme]") ??
              e.currentTarget.ownerDocument.body,
          );
        }}
      >
        ⤢
      </button>
      {host &&
        createPortal(
          <dialog
            className="nb-code-focus"
            aria-label="Expanded code editor"
            ref={dialog}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            onClose={() => setHost(null)}
          >
            <header>
              <strong>
                {block.title || CODE_LANGUAGE_LABELS[block.language]}
              </strong>
              <span>
                {CODE_LANGUAGE_LABELS[block.language]}
                {line ? ` · Trace line ${line}` : ""}
              </span>
              <button type="button" onClick={() => dialog.current?.close()}>
                Done
              </button>
            </header>
            <textarea
              aria-label="Edit expanded code"
              ref={editor}
              spellCheck={false}
              wrap="off"
              readOnly={!!block.locked}
              value={block.code}
              onChange={(e) => update(e.target.value)}
            />
          </dialog>,
          host,
        )}
    </>
  );
}
