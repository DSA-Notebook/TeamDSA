import fuzzy from "fuzzy";

import { KEYS } from "@excalidraw/common";

import type { MarkRequired } from "@excalidraw/common/utility-types";

import { deburr } from "../../deburr";

import type { CommandPaletteItem } from "./types";

export type IndexedCommandPaletteItem = MarkRequired<
  CommandPaletteItem,
  "haystack" | "order"
>;

export const DEFAULT_CATEGORIES = {
  app: "App",
  export: "Export",
  tools: "Tools",
  editor: "Editor",
  elements: "Elements",
  links: "Links",
  library: "Library",
};

export const getCategoryOrder = (category: string) => {
  switch (category) {
    case DEFAULT_CATEGORIES.app:
      return 1;
    case DEFAULT_CATEGORIES.export:
      return 2;
    case DEFAULT_CATEGORIES.editor:
      return 3;
    case DEFAULT_CATEGORIES.tools:
      return 4;
    case DEFAULT_CATEGORIES.elements:
      return 5;
    case DEFAULT_CATEGORIES.links:
      return 6;
    default:
      return 10;
  }
};

export const isCommandPaletteToggleShortcut = (event: KeyboardEvent) => {
  return (
    !event.altKey &&
    event[KEYS.CTRL_OR_CMD] &&
    ((event.shiftKey && event.key.toLowerCase() === KEYS.P) ||
      event.key === KEYS.SLASH)
  );
};

export const getCommandsByCategory = (commands: CommandPaletteItem[]) => {
  const nextCommandsByCategory: Record<string, CommandPaletteItem[]> = {};
  for (const command of commands) {
    if (nextCommandsByCategory[command.category]) {
      nextCommandsByCategory[command.category].push(command);
    } else {
      nextCommandsByCategory[command.category] = [command];
    }
  }

  return nextCommandsByCategory;
};

export const filterPaletteCommands = ({
  allCommands,
  libraryCommands,
  commandSearch,
  isCommandAvailable,
  lastUsed,
}: {
  allCommands: IndexedCommandPaletteItem[];
  libraryCommands: CommandPaletteItem[];
  commandSearch: string;
  isCommandAvailable: (command: CommandPaletteItem) => boolean;
  lastUsed: CommandPaletteItem | null;
}): {
  commandsByCategory: Record<string, CommandPaletteItem[]>;
  currentCommand: CommandPaletteItem | null;
} => {
  let matchingCommands =
    commandSearch?.length > 1
      ? [
          ...allCommands
            .filter(isCommandAvailable)
            .sort((a, b) => a.order - b.order),
          ...libraryCommands,
        ]
      : allCommands
          .filter(isCommandAvailable)
          .sort((a, b) => a.order - b.order);

  const showLastUsed =
    !commandSearch && lastUsed && isCommandAvailable(lastUsed);

  if (!commandSearch) {
    return {
      commandsByCategory: getCommandsByCategory(
        showLastUsed
          ? matchingCommands.filter(
              (command) => command.label !== lastUsed?.label,
            )
          : matchingCommands,
      ),
      currentCommand: showLastUsed ? lastUsed : matchingCommands[0] || null,
    };
  }

  const _query = deburr(
    commandSearch.toLocaleLowerCase().replace(/[<>_| -]/g, ""),
  );
  matchingCommands = fuzzy
    .filter(_query, matchingCommands, {
      extract: (command) => command.haystack ?? "",
    })
    .sort((a, b) => b.score - a.score)
    .map((item) => item.original);

  return {
    commandsByCategory: getCommandsByCategory(matchingCommands),
    currentCommand: matchingCommands[0] ?? null,
  };
};
