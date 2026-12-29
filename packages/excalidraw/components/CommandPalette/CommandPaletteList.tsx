import clsx from "clsx";
import { useRef } from "react";

import { t } from "../../i18n";
import {
  useLibraryCache,
  useLibraryItemSvg,
} from "../../hooks/useLibraryItemSvg";
import { Ellipsify } from "../Ellipsify";
import { InlineIcon } from "../InlineIcon";
import { historyCommandIcon, searchIcon } from "../icons";

import type { LibraryItem, UIAppState } from "../../types";
import type { CommandPaletteItem } from "./types";

export const CommandShortcutHint = ({
  shortcut,
  className,
  children,
}: {
  shortcut: string;
  className?: string;
  children?: React.ReactNode;
}) => {
  const shortcuts = shortcut.replace("++", "+$").split("+");

  return (
    <div className={clsx("shortcut", className)}>
      {shortcuts.map((item, idx) => {
        return (
          <div className="shortcut-wrapper" key={item}>
            <div className="shortcut-key">{item === "$" ? "+" : item}</div>
          </div>
        );
      })}
      <div className="shortcut-desc">{children}</div>
    </div>
  );
};

export const LibraryItemIcon = ({
  id,
  elements,
}: {
  id: LibraryItem["id"] | null;
  elements: LibraryItem["elements"] | undefined;
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const { svgCache } = useLibraryCache();

  useLibraryItemSvg(id, elements, svgCache, ref);

  return <div className="library-item-icon" ref={ref} />;
};

const CommandItem = ({
  command,
  isSelected,
  disabled,
  onMouseMove,
  onClick,
  showShortcut,
  appState,
  size = "small",
}: {
  command: CommandPaletteItem;
  isSelected: boolean;
  disabled?: boolean;
  onMouseMove: () => void;
  onClick: (event: React.MouseEvent) => void;
  showShortcut: boolean;
  appState: UIAppState;
  size?: "small" | "large";
}) => {
  const noop = () => {};

  return (
    <div
      className={clsx("command-item", {
        "item-selected": isSelected,
        "item-disabled": disabled,
        "command-item-large": size === "large",
      })}
      ref={(ref) => {
        if (isSelected && !disabled) {
          ref?.scrollIntoView?.({
            block: "nearest",
          });
        }
      }}
      onClick={disabled ? noop : onClick}
      onMouseMove={disabled ? noop : onMouseMove}
      title={disabled ? t("commandPalette.itemNotAvailable") : ""}
    >
      <div className="name">
        {command.icon && (
          <InlineIcon
            className="icon"
            size="var(--icon-size, 1rem)"
            icon={
              typeof command.icon === "function"
                ? command.icon(appState, [])
                : command.icon
            }
          />
        )}
        <Ellipsify>{command.label}</Ellipsify>
      </div>
      {showShortcut && command.shortcut && (
        <CommandShortcutHint shortcut={command.shortcut} />
      )}
    </div>
  );
};

export const CommandPaletteList = ({
  lastUsed,
  commandSearch,
  commandsByCategory,
  currentCommand,
  hasAllCommands,
  showShortcut,
  appState,
  isCommandAvailable,
  onSelectCommand,
  onExecuteCommand,
}: {
  lastUsed: CommandPaletteItem | null;
  commandSearch: string;
  commandsByCategory: Record<string, CommandPaletteItem[]>;
  currentCommand: CommandPaletteItem | null;
  hasAllCommands: boolean;
  showShortcut: boolean;
  appState: UIAppState;
  isCommandAvailable: (command: CommandPaletteItem) => boolean;
  onSelectCommand: (command: CommandPaletteItem) => void;
  onExecuteCommand: (
    command: CommandPaletteItem,
    event: React.MouseEvent,
  ) => void;
}) => {
  return (
    <div className="commands">
      {lastUsed && !commandSearch && (
        <div className="command-category">
          <div className="command-category-title">
            {t("commandPalette.recents")}
            <div
              className="icon"
              style={{
                marginLeft: "6px",
              }}
            >
              {historyCommandIcon}
            </div>
          </div>
          <CommandItem
            command={lastUsed}
            isSelected={lastUsed.label === currentCommand?.label}
            onClick={(event) => onExecuteCommand(lastUsed, event)}
            disabled={!isCommandAvailable(lastUsed)}
            onMouseMove={() => onSelectCommand(lastUsed)}
            showShortcut={showShortcut}
            appState={appState}
          />
        </div>
      )}

      {Object.keys(commandsByCategory).length > 0 ? (
        Object.keys(commandsByCategory).map((category) => {
          return (
            <div className="command-category" key={category}>
              <div className="command-category-title">{category}</div>
              {commandsByCategory[category].map((command) => (
                <CommandItem
                  key={command.label}
                  command={command}
                  isSelected={command.label === currentCommand?.label}
                  onClick={(event) => onExecuteCommand(command, event)}
                  onMouseMove={() => onSelectCommand(command)}
                  showShortcut={showShortcut}
                  appState={appState}
                  size={category === "Library" ? "large" : "small"}
                />
              ))}
            </div>
          );
        })
      ) : hasAllCommands ? (
        <div className="no-match">
          <div className="icon">{searchIcon}</div>{" "}
          {t("commandPalette.search.noMatch")}
        </div>
      ) : null}
    </div>
  );
};
