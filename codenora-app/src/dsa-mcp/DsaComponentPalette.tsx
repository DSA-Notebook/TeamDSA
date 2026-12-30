import { NotebookIcon } from "../notebook/NotebookIcon";
import React, { useEffect, useMemo, useRef, useState } from "react";

import { NOTEBOOK_TEMPLATE_LABELS } from "../notebook/notebookTemplates";
import { createPaletteBuilder } from "./component-palette/buildPayload";
import { CATALOG_ITEMS } from "./component-palette/catalog";
import {
  DSA_COMPONENT_DRAG_MIME,
  NOTE_KIND_MAP,
} from "./component-palette/types";
import type {
  CatalogItem,
  DsaComponentPaletteProps,
  PaletteDragPayload,
} from "./component-palette/types";

export { DSA_COMPONENT_DRAG_MIME };
export type { DsaComponentPaletteProps, PaletteDragPayload };
export {
  isLikelyFormulaExpression,
  parsePrimitiveInput,
  stripLeadingEquals,
} from "./component-palette/helpers";

export const DsaComponentPalette: React.FC<DsaComponentPaletteProps> = ({
  isOpen,
  onToggleOpen,
  hideFloatingTrigger = false,
  dsaState,
  onExecuteAction,
  onInsertNotebookBlock,
  onInsertNotebookTemplate,
  ownerDocument,
}) => {
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    "structures" | "blocks" | "notes" | "patterns"
  >("structures");
  const [query, setQuery] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !ownerDocument) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onToggleOpen(false);
    };
    ownerDocument.addEventListener("keydown", onKeyDown);
    return () => ownerDocument.removeEventListener("keydown", onKeyDown);
  }, [isOpen, ownerDocument, onToggleOpen]);

  const buildPayload = useMemo(
    () => createPaletteBuilder(dsaState),
    [dsaState],
  );
  const [recent, setRecent] = useState<CatalogItem[]>([]);
  const remember = (kind: CatalogItem["kind"]) => {
    const item = CATALOG_ITEMS.find((entry) => entry.kind === kind);
    if (item)
      setRecent((items) =>
        [item, ...items.filter((entry) => entry !== item)].slice(0, 3),
      );
  };

  const handleDragStart = (
    e: React.DragEvent<HTMLElement>,
    kind: PaletteDragPayload["kind"],
  ) => {
    const payload = buildPayload(kind);
    if (!payload) {
      e.preventDefault();
      setNotice("Add a structure or node first to attach a pointer");
      return;
    }
    setNotice(null);
    e.dataTransfer.setData(DSA_COMPONENT_DRAG_MIME, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "copy";
  };

  const handleInsertClick = (
    kind: PaletteDragPayload["kind"],
    keepOpen = false,
  ) => {
    const noteSpec = NOTE_KIND_MAP[kind];
    if (noteSpec) {
      if (onInsertNotebookBlock) {
        onInsertNotebookBlock(noteSpec.notebookKind, {
          preset: noteSpec.notebookPreset,
        });
        remember(kind);
        setNotice(null);
        if (!keepOpen) onToggleOpen(false);
      } else {
        setNotice("Notebook blocks are unavailable here");
      }
      return;
    }
    const payload = buildPayload(kind);
    if (!payload) {
      setNotice("Add a structure or node first to attach a pointer");
      return;
    }
    const res = onExecuteAction(payload.toolName, payload.args);
    if (!res.ok) {
      setNotice(res.error || "Could not add component");
    } else {
      remember(kind);
      setNotice(null);
      if (!keepOpen) {
        onToggleOpen(false);
      }
    }
  };

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      // Prefer the visible tool name over a substring of a keyword such as "leetcode".
      const rank = (item: CatalogItem) => {
        const label = item.label.toLowerCase();
        if (label === q) return 0;
        if (label.startsWith(q)) return 1;
        return label.includes(q) ? 2 : 3;
      };
      return CATALOG_ITEMS.filter(
        (item) =>
          item.label.toLowerCase().includes(q) || item.keywords.includes(q),
      ).sort((a, b) => rank(a) - rank(b));
    }
    return CATALOG_ITEMS.filter(
      (item) =>
        item.category === activeTab ||
        (activeTab === "structures" &&
          (item.kind === "variable" || item.kind === "pointer")),
    );
  }, [query, activeTab]);

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setNotice(null);
    }
  }, [isOpen]);

  const guidance = {
    structures:
      "Start with an array. Select a cell and choose Edit values or + Pointer.",
    blocks:
      "Drag individual nodes onto the canvas. Select a node to connect it to another.",
    notes: "Add a section to group notes and code in your page outline.",
    patterns: "Choose a pattern to set up a worked example on the canvas.",
  };

  return (
    <div ref={panelRef}>
      {!hideFloatingTrigger && (
        <button
          type="button"
          className="book-trigger book-insert"
          data-testid="dsa-palette-toggle"
          aria-label={
            isOpen ? "Close insert menu" : "Insert structure or block"
          }
          aria-expanded={isOpen}
          title="Insert structures, blocks, notes or patterns"
          onClick={() => onToggleOpen(!isOpen)}
        >
          <NotebookIcon name="plus" size={21} />
        </button>
      )}
      {isOpen && (
        <aside
          data-testid="dsa-component-palette"
          aria-label="Insert DSA component"
          className="book-panel book-palette"
        >
          <header>
            <NotebookIcon name="insert" size={19} />
            <strong>Insert</strong>
            <button
              type="button"
              data-testid="dsa-palette-collapse"
              aria-label="Close insert menu"
              onClick={() => onToggleOpen(false)}
            >
              <NotebookIcon name="close" />
            </button>
          </header>
          <label className="book-search">
            <NotebookIcon name="search" />
            <input
              type="search"
              autoFocus
              data-testid="palette-search-input"
              aria-label="Search structures and blocks"
              placeholder="Search all tools, notes and code"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.nativeEvent.isComposing &&
                  visibleItems.length
                )
                  handleInsertClick(visibleItems[0].kind, e.shiftKey);
              }}
            />
          </label>
          <nav className="book-tabs" aria-label="Insert categories">
            {(["structures", "blocks", "notes", "patterns"] as const).map(
              (tab) => (
                <button
                  type="button"
                  key={tab}
                  data-testid={`palette-tab-${tab}`}
                  aria-pressed={!query.trim() && activeTab === tab}
                  onClick={() => {
                    setActiveTab(tab);
                    setQuery("");
                    setNotice(null);
                  }}
                >
                  {
                    {
                      structures: "Structures",
                      blocks: "Components",
                      notes: "Notes & Code",
                      patterns: "Patterns",
                    }[tab]
                  }
                </button>
              ),
            )}
          </nav>
          <div className="book-scroll" key={query.trim() || activeTab}>
            {!query.trim() && recent.length > 0 && (
              <div
                className="book-recent"
                role="group"
                aria-label="Recent tools"
              >
                <strong>Recent</strong>
                {recent.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    title={item.hint}
                    onClick={(e) => handleInsertClick(item.kind, e.shiftKey)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
            {!query.trim() && (
              <p className="book-guidance">{guidance[activeTab]}</p>
            )}
            <div
              className="book-tools"
              data-testid={
                activeTab === "blocks"
                  ? "palette-building-blocks"
                  : `palette-${activeTab}`
              }
            >
              {visibleItems.map((item) => (
                <button
                  type="button"
                  key={item.kind}
                  data-kind={item.kind}
                  title={item.hint}
                  data-testid={item.testId}
                  draggable
                  onDragStart={(e) => handleDragStart(e, item.kind)}
                  onClick={(e) => handleInsertClick(item.kind, e.shiftKey)}
                >
                  <span>{item.icon}</span>
                  <div>
                    {item.label}
                    <small>{item.hint}</small>
                  </div>
                </button>
              ))}
            </div>
            {!visibleItems.length && (
              <p>No matching tools. Try a different name.</p>
            )}
            {!query.trim() &&
              activeTab === "notes" &&
              onInsertNotebookTemplate && (
                <section data-testid="palette-starter-templates">
                  <h3>Starter templates</h3>
                  <div className="book-templates">
                    {(
                      ["problem_sheet", "concept_note", "rough_work"] as const
                    ).map((id) => (
                      <button
                        type="button"
                        key={id}
                        data-testid={`palette-template-${id}`}
                        onClick={() => {
                          onInsertNotebookTemplate(id);
                          onToggleOpen(false);
                        }}
                      >
                        {NOTEBOOK_TEMPLATE_LABELS[id]}
                      </button>
                    ))}
                  </div>
                </section>
              )}
          </div>
          {notice && <p role="status">{notice}</p>}
        </aside>
      )}
    </div>
  );
};
