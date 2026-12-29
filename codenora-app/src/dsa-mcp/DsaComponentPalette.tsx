import { NotebookIcon } from "../notebook/NotebookIcon";
import React, { useEffect, useMemo, useRef, useState } from "react";

import type { ArrayStructure } from "../../../server/dsa/dsaStateModel";
import { NOTEBOOK_TEMPLATE_LABELS } from "../notebook/notebookTemplates";
import { buildPalettePayload } from "./component-palette/buildPayload";
import { CATALOG_ITEMS } from "./component-palette/catalog";
import { DSA_COMPONENT_DRAG_MIME, NOTE_KIND_MAP } from "./component-palette/types";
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

  const arrays = useMemo(
    () =>
      Object.values(dsaState?.structures ?? {}).filter(
        (s): s is ArrayStructure => s.kind === "array",
      ),
    [dsaState],
  );

  const allStructures = useMemo(
    () => Object.values(dsaState?.structures ?? {}),
    [dsaState],
  );

  const selectedArrayTarget = useMemo(() => {
    const hit = dsaState?.selection?.dsaTargets?.find(
      (t) => t.kind === "array_element",
    );
    if (hit?.structureId) {
      return { arrayId: hit.structureId, index: hit.index ?? 0 };
    }
    if (arrays.length > 0) {
      return { arrayId: arrays[0].id, index: 0 };
    }
    return null;
  }, [dsaState, arrays]);

  const selectedPointerTarget = useMemo(() => {
    const hit = dsaState?.selection?.dsaTargets?.find(
      (t) =>
        t.kind === "array_element" ||
        t.kind === "linked_list_node" ||
        t.kind === "stack_item" ||
        t.kind === "queue_item" ||
        t.kind === "tree_node" ||
        t.kind === "graph_node" ||
        t.kind === "canvas_node",
    );
    if (hit?.kind === "canvas_node" && hit.nodeId) {
      return { structureId: "__canvas__", nodeId: hit.nodeId };
    }
    if (hit?.structureId) {
      const struct = dsaState?.structures[hit.structureId];
      if (struct) {
        if (struct.kind === "tree" || struct.kind === "graph") {
          const fallbackNode =
            hit.elementId ??
            (struct.kind === "tree"
              ? struct.rootId
              : Object.keys(struct.nodes)[0]);
          if (fallbackNode) {
            return { structureId: struct.id, nodeId: fallbackNode };
          }
        } else {
          return { structureId: struct.id, index: hit.index ?? 0 };
        }
      }
    }
    if (arrays.length > 0) {
      return { structureId: arrays[0].id, index: 0 };
    }
    for (const s of allStructures) {
      if (s.kind === "linked_list" && s.nodes.length > 0) {
        return { structureId: s.id, index: 0 };
      }
      if ((s.kind === "stack" || s.kind === "queue") && s.items.length > 0) {
        return { structureId: s.id, index: 0 };
      }
      if (s.kind === "tree" && s.rootId) {
        return { structureId: s.id, nodeId: s.rootId };
      }
      if (s.kind === "graph" && Object.keys(s.nodes).length > 0) {
        return { structureId: s.id, nodeId: Object.keys(s.nodes)[0] };
      }
    }
    for (const node of Object.values(dsaState?.nodes ?? {})) {
      return { structureId: "__canvas__", nodeId: node.nodeId };
    }
    return null;
  }, [dsaState, arrays, allStructures]);

  const buildPayload = (
    kind: PaletteDragPayload["kind"],
  ): PaletteDragPayload | null =>
    buildPalettePayload({
      kind,
      dsaState,
      arrays,
      allStructures,
      selectedArrayTarget,
      selectedPointerTarget,
    });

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
      setNotice(null);
      if (!keepOpen) {
        onToggleOpen(false);
      }
    }
  };

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      const tools: CatalogItem[] = [
        {
          kind: "pointer",
          testId: "palette-add-pointer",
          label: "Pointer",
          category: "blocks",
          keywords: "pointer index",
          icon: <NotebookIcon name="pointer" />,
        },
        {
          kind: "variable",
          testId: "palette-add-variable",
          label: "Variable",
          category: "blocks",
          keywords: "variable value formula",
          icon: <NotebookIcon name="variable" />,
        },
      ];
      // Prefer the visible tool name over a substring of a keyword such as "leetcode".
      const rank = (item: CatalogItem) => {
        const label = item.label.toLowerCase();
        if (label === q) return 0;
        if (label.startsWith(q)) return 1;
        return label.includes(q) ? 2 : 3;
      };
      return [...CATALOG_ITEMS, ...tools]
        .filter(
          (item) =>
            item.label.toLowerCase().includes(q) || item.keywords.includes(q),
        )
        .sort((a, b) => rank(a) - rank(b));
    }
    return CATALOG_ITEMS.filter((item) => item.category === activeTab);
  }, [query, activeTab]);

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setNotice(null);
    }
  }, [isOpen]);

  return (
    <div ref={panelRef}>
      {!hideFloatingTrigger && (
        <button
          type="button"
          className="book-trigger book-insert"
          data-testid="dsa-palette-toggle"
          aria-label={isOpen ? "Close insert menu" : "Insert structure or block"}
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
              placeholder="Search all tools"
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
                  {tab[0].toUpperCase() + tab.slice(1)}
                </button>
              ),
            )}
          </nav>
          <div className="book-scroll" key={query.trim() || activeTab}>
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
                  data-testid={item.testId}
                  draggable
                  onDragStart={(e) => handleDragStart(e, item.kind)}
                  onClick={(e) => handleInsertClick(item.kind, e.shiftKey)}
                >
                  <span>{item.icon}</span>
                  {item.label}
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
            {!query.trim() &&
              (activeTab === "structures" || activeTab === "blocks") && (
                <section className="book-tools">
                  {(["pointer", "variable"] as const).map((kind) => (
                    <button
                      type="button"
                      key={kind}
                      data-testid={`palette-add-${kind}`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, kind)}
                      onClick={(e) => handleInsertClick(kind, e.shiftKey)}
                    >
                      <span>
                        <NotebookIcon name={kind} />
                      </span>
                      {kind === "pointer" ? "Pointer" : "Variable"}
                    </button>
                  ))}
                </section>
              )}
          </div>
          {notice && <p role="status">{notice}</p>}
        </aside>
      )}
    </div>
  );
};
