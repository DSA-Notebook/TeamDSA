/**
 * Cognora Universal Command System - Authoritative Registry
 *
 * Single source of truth for all Cognora commands, syntax, metadata,
 * execution classes, categories, autocomplete, and contextual suggestions.
 */

import { SemanticCommandRunner } from "./semantic-command-runner";
import { STRUCTURE_COMMANDS } from "./registry/structure-commands";
import { createLearningAndViewCommands } from "./registry/learning-view-commands";
import { createSessionAndSystemCommands } from "./registry/session-system-commands";

import type {
  CommandDefinition,
  AutocompleteSuggestion,
  CommandContext,
  CommandCategory,
  CommandRiskLevel,
  CommandConfirmationPolicy,
} from "./command-types";

// ============================================================================
// BUILT-IN COMMAND DEFINITIONS (Universal across all DSA & System concepts)
// ============================================================================

export const BUILTIN_COMMANDS: CommandDefinition[] = [
  ...STRUCTURE_COMMANDS,
  ...createLearningAndViewCommands(findCommand),
  ...createSessionAndSystemCommands(findCommand, getHelpText),
];

// ============================================================================
// REGISTRY ACCESSORS & DISCOVERY
// ============================================================================

/**
 * Finds a command definition matching name or alias.
 */
export function findCommand(
  nameOrAlias: string,
): CommandDefinition | undefined {
  if (!nameOrAlias) {
    return undefined;
  }
  const norm = nameOrAlias
    .toLowerCase()
    .replace(/^\//, "")
    .trim()
    .split(/\s+/)[0];
  return BUILTIN_COMMANDS.find(
    (cmd) => cmd.name === norm || cmd.aliases.includes(norm),
  );
}

/**
 * Returns all registered command definitions.
 */
export function getAllCommands(): readonly CommandDefinition[] {
  return BUILTIN_COMMANDS;
}

/**
 * Returns commands belonging to a specific category.
 */
export function getCommandsByCategory(
  category: CommandCategory,
): CommandDefinition[] {
  return BUILTIN_COMMANDS.filter((cmd) => cmd.category === category);
}

/**
 * Derives context-aware command recommendations based on active canvas structure.
 */
export function getContextualSuggestions(
  context: CommandContext,
): AutocompleteSuggestion[] {
  const structure = SemanticCommandRunner.resolveTargetStructure(
    {
      rawInput: "",
      commandName: "",
      args: [],
      numericArgs: [],
      stringArgs: [],
      flags: new Set(),
      options: {},
    },
    context,
  );

  const suggestions: AutocompleteSuggestion[] = [];

  if (!structure) {
    // Empty canvas: suggest core structure creation
    const emptyDefaults = ["array", "linked-list", "heap", "tree", "graph"];
    for (const name of emptyDefaults) {
      const def = findCommand(name);
      if (def) {
        suggestions.push({
          name: def.name,
          aliases: def.aliases,
          syntax: def.syntax,
          description: def.description,
          example: def.example || def.examples[0],
          category: def.category,
          executionClass: def.executionClass,
          isContextual: true,
        });
      }
    }
    return suggestions;
  }

  const type = structure.type.toLowerCase();

  let contextNames: string[] = [];
  if (type.includes("heap")) {
    contextNames = [
      "insert",
      "delete",
      "peek",
      "pop",
      "teach",
      "why",
      "focus",
      "inspect",
    ];
  } else if (type.includes("list")) {
    contextNames = [
      "insert",
      "delete",
      "reverse",
      "connect",
      "disconnect",
      "teach",
      "trace",
    ];
  } else if (
    type.includes("tree") ||
    type.includes("bst") ||
    type.includes("avl")
  ) {
    contextNames = [
      "insert",
      "delete",
      "rotate",
      "balance",
      "teach",
      "why",
      "focus",
    ];
  } else if (type.includes("graph")) {
    contextNames = [
      "connect",
      "disconnect",
      "edge",
      "traverse",
      "run",
      "teach",
    ];
  } else if (type.includes("stack")) {
    contextNames = ["push", "pop", "peek", "teach", "why"];
  } else if (type.includes("queue")) {
    contextNames = ["enqueue", "dequeue", "peek", "teach", "why"];
  } else {
    contextNames = [
      "sort",
      "search",
      "insert",
      "delete",
      "reverse",
      "teach",
      "why",
    ];
  }

  for (const name of contextNames) {
    const def = findCommand(name);
    if (def) {
      suggestions.push({
        name: def.name,
        aliases: def.aliases,
        syntax: def.syntax,
        description: def.description,
        example: def.example || def.examples[0],
        category: def.category,
        executionClass: def.executionClass,
        isContextual: true,
      });
    }
  }

  return suggestions;
}

/**
 * Returns autocomplete suggestions matching a partial slash input.
 */
export function getAutocompleteSuggestions(
  partial: string,
  context?: CommandContext,
): AutocompleteSuggestion[] {
  const clean = partial.startsWith("/")
    ? partial.slice(1).toLowerCase().trim()
    : partial.toLowerCase().trim();

  // If user just typed "/", prioritize contextual recommendations
  if (!clean && context) {
    const contextual = getContextualSuggestions(context);
    if (contextual.length > 0) {
      return contextual;
    }
  }

  const matches = BUILTIN_COMMANDS.filter((cmd) => {
    // Hide developer commands unless developer mode is explicitly enabled
    if (cmd.isDeveloperOnly && !context?.isDeveloperMode) {
      return false;
    }
    if (!clean) {
      return true;
    }
    if (cmd.name.startsWith(clean)) {
      return true;
    }
    if (cmd.aliases.some((a) => a.startsWith(clean))) {
      return true;
    }
    // Fuzzy matching for 3+ letters
    if (clean.length >= 3 && cmd.name.includes(clean)) {
      return true;
    }
    return false;
  });

  return matches.map((cmd) => ({
    name: cmd.name,
    aliases: cmd.aliases,
    syntax: cmd.syntax,
    description: cmd.description,
    example: cmd.example || cmd.examples[0],
    category: cmd.category,
    executionClass: cmd.executionClass,
  }));
}

/**
 * Dynamically formats documentation and syntax help directly from the registry.
 */
export function getHelpText(cmdName?: string): string {
  if (cmdName) {
    const def = findCommand(cmdName);
    if (!def) {
      return `Unknown command '/${cmdName}'. Type /commands to explore all available commands.`;
    }
    return `${
      `/${def.name} — ${def.description}\n` +
      `Category: ${def.category} (${def.executionClass})\n` +
      `Syntax: ${def.syntax}\n`
    }${
      def.aliases.length > 0
        ? `Aliases: ${def.aliases.map((a) => `/${a}`).join(", ")}\n`
        : ""
    }Examples:\n${def.examples.map((ex) => `  ${ex}`).join("\n")}`;
  }

  const lines: string[] = [
    "Smart Zero Universal Command System",
    "Type '/' to open the command palette or run any command directly.",
    "",
    "Primary Categories:",
    "  CREATE:    /array, /linked-list, /stack, /queue, /tree, /bst, /avl, /heap, /graph, /table",
    "  TRANSFORM: /insert, /delete, /push, /pop, /enqueue, /dequeue, /connect, /disconnect, /edge, /rotate",
    "  RUN:       /sort [quick|merge], /search [binary|linear], /traverse [bfs|dfs], /run",
    "  LEARN:     /teach, /why, /trace, /explain, /see, /diff",
    "  VIEW:      /focus, /follow, /fit, /align, /clean",
    "  PLAYBACK:  /next, /previous, /step, /play, /pause, /replay",
    "  SESSION:   /undo, /redo, /reset, /clear, /code",
    "",
    "Type '/help <command>' for specific syntax and examples.",
  ];

  return lines.join("\n");
}

/**
 * Resolves the risk level for a command name or alias.
 */
export function getCommandRiskLevel(commandName: string): CommandRiskLevel {
  const name = commandName
    .toLowerCase()
    .replace(/^\//, "")
    .trim()
    .split(/\s+/)[0];
  const def = findCommand(name);
  if (def?.riskLevel) {
    return def.riskLevel;
  }
  if (name === "clear" || name === "reset") {
    return "DESTRUCTIVE";
  }
  if (
    [
      "insert",
      "add",
      "delete",
      "remove",
      "swap",
      "connect",
      "disconnect",
      "update",
      "reverse",
      "rotate",
      "push",
      "pop",
      "enqueue",
      "dequeue",
      "array",
      "linked-list",
      "stack",
      "queue",
      "tree",
      "heap",
      "graph",
      "matrix",
    ].includes(name)
  ) {
    return "MODIFY";
  }
  return "SAFE";
}

/**
 * Resolves the confirmation policy for a command name or alias.
 */
export function getCommandConfirmationPolicy(
  commandName: string,
): CommandConfirmationPolicy {
  const name = commandName
    .toLowerCase()
    .replace(/^\//, "")
    .trim()
    .split(/\s+/)[0];
  const def = findCommand(name);
  if (def?.confirmationPolicy) {
    return def.confirmationPolicy;
  }
  const risk = getCommandRiskLevel(name);
  if (risk === "DESTRUCTIVE") {
    return "ALWAYS";
  }
  if (risk === "MODIFY") {
    return "IF_AMBIGUOUS";
  }
  return "NEVER";
}
