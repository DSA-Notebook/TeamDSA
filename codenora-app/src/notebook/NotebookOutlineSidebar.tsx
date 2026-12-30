/**
 * DSA Notebook — Collapsible Notebook Outline Sidebar (Phase 1 & Phase 2)
 *
 * Shows notebook pages (+ New Page), cross-page search & filter pills
 * (All | Mistakes | Insights | Questions | Code), and an automatically generated
 * outline from Problems, Sections, Headings, Sticky Notes, and Code blocks.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";

import { NotebookIcon } from "./NotebookIcon";
import type { DsaNotebookState } from "../../../server/dsa/dsaStateModel";
import type { NotebookPageRecord } from "../platform/storage/notebookStore";
import { type NotebookBlock } from "./notebookTypes";
import {
  buildPageOutline,
  notebookBlockLabel,
  searchNotebookAcrossPages,
  stripInlineMarkdown,
  type OutlineFilter,
} from "./notebookUtils";

export interface NotebookOutlineSidebarProps {
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  hideFloatingTrigger?: boolean;
  notebookTitle: string;
  pages: readonly NotebookPageRecord[];
  activePageId: string;
  blocks: readonly NotebookBlock[];
  dsaState?: DsaNotebookState | null;
  onSelectPage: (pageId: string) => void;
  onRenamePage?: (pageId: string, name: string) => void;
  onDuplicatePage?: (pageId: string) => void;
  onDeletePage?: (pageId: string) => void;
  onFocusStructure?: (structureId: string) => void;
  onProblemStatus?: (
    pageId: string,
    id: string,
    status: import("./notebookTypes").ProblemBlock["status"],
  ) => void;
  onOrganize?: (preset: "grid" | "teaching") => void;
  onAddPage: () => void;
  onFocusBlock: (block: NotebookBlock) => void;
  onNavigateToBlock?: (pageId: string, blockId: string) => void;
  onReorderSection?: (sectionId: string, direction: -1 | 1) => void;
  ownerDocument?: Document;
}

const FILTER_OPTIONS: Array<{ id: OutlineFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "problems", label: "Problems" },
  { id: "bookmarks", label: "Bookmarks" },
  { id: "mistakes", label: "Mistakes" },
  { id: "insights", label: "Insights" },
  { id: "questions", label: "Questions" },
  { id: "code", label: "Code" },
];

export const NotebookOutlineSidebar: React.FC<NotebookOutlineSidebarProps> = ({
  isOpen,
  onToggleOpen,
  hideFloatingTrigger = false,
  notebookTitle,
  pages,
  activePageId,
  blocks,
  dsaState,
  onSelectPage,
  onRenamePage,
  onDuplicatePage,
  onDeletePage,
  onFocusStructure,
  onProblemStatus,
  onOrganize,
  onAddPage,
  onFocusBlock,
  onNavigateToBlock,
  onReorderSection,
  ownerDocument,
}) => {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<OutlineFilter>("all");
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [pageDraft, setPageDraft] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const activeStructures = useMemo(
    () => Object.values(dsaState?.structures ?? {}),
    [dsaState],
  );

  useEffect(() => {
    if (!isOpen || !ownerDocument) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onToggleOpen(false);
    };
    ownerDocument.addEventListener("keydown", onKeyDown);
    return () => ownerDocument.removeEventListener("keydown", onKeyDown);
  }, [isOpen, ownerDocument, onToggleOpen]);

  const outline = useMemo(() => buildPageOutline(blocks), [blocks]);
  const q = query.trim();
  const isSearchOrFilterActive = q.length > 0 || filter !== "all";

  const crossPageHits = useMemo(() => {
    if (!isSearchOrFilterActive) return [];
    const hydratedPages = pages.map((p) =>
      p.id === activePageId ? { ...p, notebookBlocks: [...blocks] } : p,
    );
    return searchNotebookAcrossPages(hydratedPages, q, filter);
  }, [pages, activePageId, blocks, q, filter, isSearchOrFilterActive]);

  const [folded, setFolded] = useState<string[]>([]);
  const [selected, setSelected] = useState("");
  function row(b: NotebookBlock) {
    const label = stripInlineMarkdown(notebookBlockLabel(b));
    return (
      <button
        key={b.id}
        type="button"
        className="book-row"
        title={label}
        data-testid={`outline-item-${b.id}`}
        aria-current={selected === b.id}
        data-kind={b.kind === "sticky" ? b.category : b.kind}
        onClick={() => {
          setSelected(b.id);
          onFocusBlock(b);
        }}
      >
        <NotebookIcon name={b.kind} />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <div ref={containerRef}>
      {!hideFloatingTrigger && (
        <button
          type="button"
          className="book-trigger book-contents"
          data-testid="notebook-outline-toggle"
          aria-expanded={isOpen}
          aria-label="Notebook contents"
          title="Notebook contents"
          onClick={() => onToggleOpen(!isOpen)}
        >
          <NotebookIcon name="contents" size={19} />
        </button>
      )}
      {isOpen && (
        <aside
          className="book-panel book-outline"
          data-testid="notebook-outline-sidebar"
          aria-label="Notebook contents"
        >
          <header>
            <NotebookIcon name="contents" size={19} />
            <strong title={notebookTitle}>{notebookTitle}</strong>
            <button
              type="button"
              data-testid="notebook-outline-close"
              aria-label="Close contents"
              onClick={() => onToggleOpen(false)}
            >
              <NotebookIcon name="close" />
            </button>
          </header>
          {onOrganize && blocks.length > 0 && (
            <div className="nb-organize">
              <label>
                Organize
                <select
                  aria-label="Organize workspace"
                  value=""
                  onChange={(e) =>
                    onOrganize(e.target.value as "grid" | "teaching")
                  }
                >
                  <option value="" disabled>
                    Choose layout
                  </option>
                  <option value="grid">Tidy grid</option>
                  <option value="teaching">Teaching layout</option>
                </select>
              </label>
            </div>
          )}
          <label className="book-search">
            <NotebookIcon name="search" />
            <input
              type="search"
              data-testid="notebook-outline-search"
              aria-label="Search all pages"
              placeholder="Search pages, notes and code"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="book-filters">
            {FILTER_OPTIONS.map((opt) => (
              <button
                type="button"
                key={opt.id}
                data-testid={`outline-filter-${opt.id}`}
                aria-pressed={filter === opt.id}
                onClick={() => setFilter(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="book-scroll">
            {isSearchOrFilterActive ? (
              <section data-testid="outline-search-results">
                <h3>
                  {crossPageHits.length}{" "}
                  {crossPageHits.length === 1 ? "result" : "results"}
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setFilter("all");
                    }}
                  >
                    Show pages
                  </button>
                </h3>
                {!crossPageHits.length && (
                  <p>No results. Try another phrase or filter.</p>
                )}
                {crossPageHits.map((hit) => {
                  const items =
                    hit.pageId === activePageId
                      ? blocks
                      : pages.find((p) => p.id === hit.pageId)
                          ?.notebookBlocks ?? [];
                  const problem =
                    filter === "problems" &&
                    items.find((b) => b.id === hit.blockId);
                  const mistakes = items.filter(
                    (b) => b.kind === "sticky" && b.category === "mistake",
                  ).length;
                  return (
                    <div
                      key={hit.key}
                      className={problem ? "book-problem" : undefined}
                    >
                      <button
                        type="button"
                        key={hit.key}
                        className="book-row book-result"
                        data-testid={
                          hit.blockId
                            ? `outline-item-${hit.blockId}`
                            : `outline-page-${hit.pageId}`
                        }
                        onClick={() => {
                          if (hit.blockId && onNavigateToBlock)
                            onNavigateToBlock(hit.pageId, hit.blockId);
                          else if (hit.blockId && hit.pageId === activePageId) {
                            const found = blocks.find(
                              (b) => b.id === hit.blockId,
                            );
                            if (found) onFocusBlock(found);
                          } else onSelectPage(hit.pageId);
                          setSelected(hit.blockId || "");
                        }}
                      >
                        <span>{stripInlineMarkdown(hit.label)}</span>
                        <small>
                          {hit.pageName}
                          {hit.badge && ` · ${hit.badge}`}
                        </small>
                        {problem &&
                          problem.kind === "problem" &&
                          problem.tags.length > 0 && (
                            <small>{problem.tags.join(" · ")}</small>
                          )}
                      </button>
                      {problem && problem.kind === "problem" && (
                        <div>
                          <select
                            className="nb-progress"
                            aria-label={"Status for " + problem.title}
                            value={problem.status ?? "learning"}
                            onChange={(e) =>
                              onProblemStatus?.(
                                hit.pageId,
                                problem.id,
                                e.target.value as typeof problem.status,
                              )
                            }
                          >
                            <option value="learning">Learning</option>
                            <option value="needs_revision">
                              Needs revision
                            </option>
                            <option value="mastered">Mastered</option>
                          </select>
                          <small>
                            {mistakes} mistake{mistakes === 1 ? "" : "s"} on
                            page
                          </small>
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            ) : (
              <>
                <section>
                  <h3>
                    Pages ({pages.length})
                    <button
                      type="button"
                      data-testid="outline-add-page-btn"
                      onClick={onAddPage}
                    >
                      <NotebookIcon name="plus" size={14} />
                      New page
                    </button>
                  </h3>
                  <div className="book-pages">
                    {pages.map((page) => (
                      <div
                        key={page.id}
                        className="book-page-row"
                        data-active={page.id === activePageId}
                      >
                        {editingPageId === page.id ? (
                          <input
                            type="text"
                            autoFocus
                            aria-label="Rename page"
                            className="book-page-rename-input"
                            value={pageDraft}
                            onChange={(e) => setPageDraft(e.target.value)}
                            onBlur={() => {
                              if (pageDraft.trim() && onRenamePage) {
                                onRenamePage(page.id, pageDraft.trim());
                              }
                              setEditingPageId(null);
                            }}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === "Enter") {
                                if (pageDraft.trim() && onRenamePage) {
                                  onRenamePage(page.id, pageDraft.trim());
                                }
                                setEditingPageId(null);
                              } else if (e.key === "Escape") {
                                setEditingPageId(null);
                              }
                            }}
                          />
                        ) : (
                          <>
                            <button
                              type="button"
                              className="book-row"
                              aria-current={
                                page.id === activePageId ? "page" : false
                              }
                              data-testid={`outline-page-${page.id}`}
                              onClick={() => onSelectPage(page.id)}
                              onDoubleClick={() => {
                                if (!onRenamePage) return;
                                setEditingPageId(page.id);
                                setPageDraft(page.name);
                              }}
                              title={
                                onRenamePage
                                  ? `${page.name} (double-click to rename)`
                                  : page.name
                              }
                            >
                              <NotebookIcon name="page" />
                              <span>{page.name}</span>
                            </button>
                            {(onRenamePage ||
                              onDuplicatePage ||
                              (onDeletePage && pages.length > 1)) && (
                              <span className="book-page-actions">
                                {onRenamePage && (
                                  <button
                                    type="button"
                                    aria-label={`Rename ${page.name}`}
                                    title="Rename"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingPageId(page.id);
                                      setPageDraft(page.name);
                                    }}
                                  >
                                    ✎
                                  </button>
                                )}
                                {onDuplicatePage && (
                                  <button
                                    type="button"
                                    aria-label={`Duplicate ${page.name}`}
                                    title="Duplicate"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDuplicatePage(page.id);
                                    }}
                                  >
                                    ⧉
                                  </button>
                                )}
                                {onDeletePage && pages.length > 1 && (
                                  <button
                                    type="button"
                                    aria-label={`Delete ${page.name}`}
                                    title="Delete"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDeletePage(page.id);
                                    }}
                                  >
                                    ×
                                  </button>
                                )}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
                {activeStructures.length > 0 && (
                  <section data-testid="outline-structures-section">
                    <h3>Structures ({activeStructures.length})</h3>
                    {activeStructures.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className="book-row"
                        data-testid={`outline-structure-${s.id}`}
                        onClick={() => onFocusStructure?.(s.id)}
                      >
                        <NotebookIcon name="pointer" />
                        <span>{s.label || s.id}</span>
                      </button>
                    ))}
                  </section>
                )}
                <section>
                  <h3>On this page</h3>
                  {!outline.loose.length && !outline.sections.length && (
                    <p data-testid="outline-empty-state">
                      Add a heading or write a note to start your outline.
                    </p>
                  )}
                  {outline.loose
                    .filter((b) => b.kind === "problem" || b.kind === "heading")
                    .map(row)}
                  {outline.sections.map(({ section, children }, idx) => {
                    const closed = folded.includes(section.id);
                    return (
                      <div key={section.id}>
                        <div className="book-branch">
                          <button
                            type="button"
                            disabled={!children.length}
                            aria-expanded={!closed}
                            aria-label={`${closed ? "Show" : "Hide"} notes in ${
                              section.title
                            }`}
                            onClick={() =>
                              setFolded(
                                closed
                                  ? folded.filter((id) => id !== section.id)
                                  : [...folded, section.id],
                              )
                            }
                          >
                            <NotebookIcon
                              name={closed ? "next" : "down"}
                              size={14}
                            />
                          </button>
                          {row(section)}
                          {onReorderSection && outline.sections.length > 1 && (
                            <div className="book-reorder">
                              {([-1, 1] as const).map((dir) => (
                                <button
                                  key={dir}
                                  type="button"
                                  disabled={!outline.sections[idx + dir]}
                                  aria-label={`Move ${section.title} ${
                                    dir < 0 ? "up" : "down"
                                  }`}
                                  onClick={() =>
                                    onReorderSection(section.id, dir)
                                  }
                                >
                                  <NotebookIcon
                                    name={dir < 0 ? "up" : "down"}
                                    size={14}
                                  />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        {!closed && !!children.length && (
                          <div className="book-children">
                            {children.map(row)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {outline.loose
                    .filter((b) => b.kind !== "problem" && b.kind !== "heading")
                    .map(row)}
                </section>
              </>
            )}
          </div>
        </aside>
      )}
    </div>
  );
};
