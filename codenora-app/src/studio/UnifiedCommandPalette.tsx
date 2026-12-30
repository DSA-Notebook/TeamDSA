/**
 * Unified Command Palette (Ctrl/⌘ + K)
 * One search box covering DSA inserts, patterns, notebook blocks, pages,
 * outline headings, structures, theme, grid, export, and workspace actions.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";

export interface StudioCommandItem {
  id: string;
  label: string;
  group: "Insert DSA" | "Notes & templates" | "Navigate" | "Canvas & app";
  keywords?: string;
  shortcut?: string;
  meta?: string;
  disabled?: boolean;
  searchOnly?: boolean;
  onExecute: () => void;
}

export interface UnifiedCommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  commands: StudioCommandItem[];
  ownerDocument?: Document | null;
}

const GROUP_ORDER: StudioCommandItem["group"][] = [
  "Insert DSA",
  "Notes & templates",
  "Navigate",
  "Canvas & app",
];

export const UnifiedCommandPalette: React.FC<UnifiedCommandPaletteProps> = ({
  isOpen,
  onClose,
  commands,
  ownerDocument,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setActiveIndex(0);
      const doc = ownerDocument ?? inputRef.current?.ownerDocument;
      const win = doc?.defaultView;
      if (win) {
        const frame = win.requestAnimationFrame(() =>
          inputRef.current?.focus(),
        );
        return () => win.cancelAnimationFrame(frame);
      }
      inputRef.current?.focus();
    }
  }, [isOpen, ownerDocument]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands.filter((item) => !item.searchOnly);
    const score = (c: StudioCommandItem) => {
      const l = c.label.toLowerCase();
      if (l === q) return 0;
      if (l.startsWith(q)) return 1;
      if (l.includes(q)) return 2;
      if ((c.keywords ?? "").toLowerCase().includes(q)) return 3;
      if (c.group.toLowerCase().includes(q)) return 4;
      return -1;
    };
    return commands
      .map((c) => ({ c, s: score(c) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => a.s - b.s)
      .map((x) => x.c);
  }, [commands, query]);

  const grouped = useMemo(() => {
    const byGroup = new Map<StudioCommandItem["group"], StudioCommandItem[]>();
    if (!query.trim()) for (const g of GROUP_ORDER) byGroup.set(g, []);
    for (const item of filtered) {
      if (!byGroup.has(item.group)) byGroup.set(item.group, []);
      byGroup.get(item.group)?.push(item);
    }
    return Array.from(byGroup.keys())
      .map((g) => ({
        group: g,
        items: byGroup.get(g) ?? [],
      }))
      .filter((entry) => entry.items.length > 0);
  }, [filtered, query]);

  const flatItems = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  useEffect(() => {
    if (activeIndex >= flatItems.length) {
      setActiveIndex(0);
    }
  }, [flatItems.length, activeIndex]);

  useEffect(() => {
    selectedRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex, query, isOpen]);

  if (!isOpen) return null;

  const runItem = (item?: StudioCommandItem) => {
    if (!item || item.disabled) return;
    onClose();
    item.onExecute();
  };

  let runningIndex = -1;

  return (
    <div
      className="studio-cmd-backdrop"
      data-testid="studio-command-palette-backdrop"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        data-testid="studio-command-palette"
        className="studio-cmd-dialog"
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiveIndex((i) =>
              flatItems.length ? (i + 1) % flatItems.length : 0,
            );
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiveIndex((i) =>
              flatItems.length
                ? (i - 1 + flatItems.length) % flatItems.length
                : 0,
            );
          } else if (e.key === "Enter") {
            e.preventDefault();
            runItem(flatItems[activeIndex]);
          }
        }}
      >
        <div className="studio-cmd-input-row">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <line x1="20" y1="20" x2="16.2" y2="16.2" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            data-testid="studio-cmd-input"
            aria-label="Search commands, structures, pages, notes and code"
            role="combobox"
            aria-expanded="true"
            aria-controls="studio-command-results"
            aria-activedescendant={
              flatItems.length ? `studio-option-${activeIndex}` : undefined
            }
            placeholder="Search tools, pages, notes and code…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
          />
          <kbd>Esc</kbd>
        </div>

        <div
          id="studio-command-results"
          className="studio-cmd-list"
          role="listbox"
          aria-label="Search results"
        >
          {grouped.length === 0 ? (
            <div className="studio-cmd-empty">
              No matches for “{query.trim()}”. Try another keyword.
            </div>
          ) : (
            grouped.map(({ group, items }) => (
              <div key={group}>
                <div className="studio-cmd-group-label">{group}</div>
                {items.map((item) => {
                  runningIndex += 1;
                  const idx = runningIndex;
                  return (
                    <button
                      key={item.id}
                      ref={idx === activeIndex ? selectedRef : undefined}
                      id={`studio-option-${idx}`}
                      disabled={item.disabled}
                      tabIndex={-1}
                      type="button"
                      role="option"
                      aria-selected={idx === activeIndex}
                      data-testid={`studio-cmd-item-${item.id}`}
                      className="studio-cmd-item"
                      onMouseMove={() => setActiveIndex(idx)}
                      onClick={() => runItem(item)}
                    >
                      <span>{item.label}</span>
                      <span className="studio-cmd-meta">
                        {item.meta && <span>{item.meta}</span>}
                        {item.shortcut && <kbd>{item.shortcut}</kbd>}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
