import { SemanticCommandRunner } from "../semantic-command-runner";

import type { CommandDefinition } from "../command-types";

export function createSessionAndSystemCommands(
  findCommand: (nameOrAlias: string) => CommandDefinition | undefined,
  getHelpText: (cmdName?: string) => string,
): CommandDefinition[] {
  return [
    // --------------------------------------------------------------------------
    // 7. SESSION COMMANDS
    // --------------------------------------------------------------------------
    {
      name: "undo",
      aliases: [],
      category: "SESSION",
      executionClass: "LOCAL",
      description: "Undoes the last semantic operation or canvas stroke",
      syntax: "/undo",
      examples: ["/undo"],
      example: "/undo",
      execute: (_args, ctx) => {
        if (ctx.undo) {
          ctx.undo();
        }
        return {
          status: "success",
          success: true,
          message: "Undid previous operation.",
          executionClass: "LOCAL",
          commandName: "undo",
          actions: [],
        };
      },
    },
    {
      name: "redo",
      aliases: [],
      category: "SESSION",
      executionClass: "LOCAL",
      description: "Redoes the previously undone operation",
      syntax: "/redo",
      examples: ["/redo"],
      example: "/redo",
      execute: (_args, ctx) => {
        if (ctx.redo) {
          ctx.redo();
        }
        return {
          status: "success",
          success: true,
          message: "Redid operation.",
          executionClass: "LOCAL",
          commandName: "redo",
          actions: [],
        };
      },
    },
    {
      name: "reset",
      aliases: ["clear"],
      category: "SESSION",
      executionClass: "LOCAL",
      riskLevel: "DESTRUCTIVE",
      confirmationPolicy: "ALWAYS",
      semanticEffect:
        "Clears all canvas elements and resets active lesson session",
      description: "Resets the canvas and teaching workspace",
      syntax: "/reset or /clear",
      examples: ["/reset", "/clear"],
      example: "/reset",
      execute: (_args, ctx) => {
        if (ctx.clear) {
          ctx.clear();
        }
        return {
          status: "success",
          success: true,
          riskLevel: "DESTRUCTIVE",
          message: "Workspace cleared.",
          executionClass: "LOCAL",
          commandName: "clear",
          actions: [],
        };
      },
    },
    {
      name: "code",
      aliases: [],
      category: "OUTPUT",
      executionClass: "LOCAL",
      description: "Opens code implementation view in the Inspector",
      syntax: "/code [show|hide|java|python|typescript]",
      examples: ["/code", "/code python", "/code java"],
      example: "/code",
      execute: (args, ctx) => {
        if (ctx.openInspectorTab) {
          ctx.openInspectorTab("code");
        }
        const lang = args.stringArgs[0] || "typescript";
        return {
          status: "success",
          success: true,
          message: `Opened code context in Inspector (${lang}).`,
          executionClass: "LOCAL",
          commandName: "code",
          uiAction: { type: "SHOW_CODE", payload: lang },
          actions: [],
        };
      },
    },

    // --------------------------------------------------------------------------
    // 8. POWER & DEVELOPER COMMANDS
    // --------------------------------------------------------------------------
    {
      name: "make",
      aliases: [],
      category: "POWER",
      executionClass: "SEMANTIC",
      description: "Generic friendly creation routing alias",
      syntax: "/make <structure> <args>",
      examples: ["/make array 10", "/make heap max [10, 20, 30]"],
      example: "/make array 10",
      execute: (args, ctx) => {
        const sub = args.subcommand || "array";
        const targetCmd = findCommand(sub);
        if (targetCmd) {
          return targetCmd.execute(args, ctx);
        }
        throw new Error(`Unknown structure to make: '${sub}'.`);
      },
    },
    {
      name: "seed",
      aliases: [],
      category: "POWER",
      executionClass: "SEMANTIC",
      description:
        "Generates deterministic pseudo-random initial structure for testing",
      syntax: "/seed <structure> <count>",
      examples: ["/seed array 20", "/seed heap 15"],
      example: "/seed array 20",
      execute: (args, ctx) => {
        const struct = args.stringArgs[0] || "array";
        const count = args.numericArgs[0] || 10;
        // Generate reproducible pseudo-random values
        const vals = Array.from(
          { length: count },
          (_, i) => ((i * 37 + 13) % 97) + 1,
        );
        const targetCmd = findCommand(struct);
        if (targetCmd) {
          return targetCmd.execute(
            {
              ...args,
              numericArgs: vals,
              arrayValues: vals,
              isSizeOnly: false,
            },
            ctx,
          );
        }
        throw new Error(`Unknown structure to seed: '${struct}'.`);
      },
    },
    {
      name: "verify",
      aliases: ["audit"],
      category: "POWER",
      executionClass: "DEVELOPER",
      description:
        "Audits semantic invariants, entity conservation, and scene health",
      syntax: "/verify",
      examples: ["/verify"],
      example: "/verify",
      isDeveloperOnly: true,
      execute: (_args, ctx) => SemanticCommandRunner.executeVerify(ctx),
    },
    {
      name: "stress",
      aliases: [],
      category: "POWER",
      executionClass: "DEVELOPER",
      description:
        "Generates large deterministic benchmark structures for stress-testing",
      syntax: "/stress <structure> <count>",
      examples: ["/stress array 100", "/stress heap 50"],
      example: "/stress array 100",
      isDeveloperOnly: true,
      execute: (args, ctx) => {
        const struct = args.stringArgs[0] || "array";
        const count = Math.min(Math.max(args.numericArgs[0] || 50, 10), 100);
        const vals = Array.from({ length: count }, (_, i) => i + 1);
        const targetCmd = findCommand(struct);
        if (targetCmd) {
          return targetCmd.execute(
            {
              ...args,
              numericArgs: vals,
              arrayValues: vals,
              isSizeOnly: false,
            },
            ctx,
          );
        }
        throw new Error(`Cannot stress test unknown structure: '${struct}'.`);
      },
    },

    // --------------------------------------------------------------------------
    // 9. SYSTEM COMMANDS
    // --------------------------------------------------------------------------
    {
      name: "help",
      aliases: ["?"],
      category: "SYSTEM",
      executionClass: "LOCAL",
      description: "Shows documentation and syntax for commands",
      syntax: "/help [commandName]",
      examples: ["/help", "/help heap", "/help teach", "/help focus"],
      example: "/help",
      execute: (args) => {
        const targetName = args.stringArgs[0];
        const text = getHelpText(targetName);
        return {
          status: "info",
          success: true,
          message: text,
          executionClass: "LOCAL",
          commandName: "help",
          uiAction: { type: "SHOW_HELP", payload: text },
          actions: [],
        };
      },
    },
    {
      name: "commands",
      aliases: ["palette"],
      category: "SYSTEM",
      executionClass: "LOCAL",
      description: "Opens the Smart Zero command palette",
      syntax: "/commands",
      examples: ["/commands"],
      example: "/commands",
      execute: (_args, ctx) => {
        if (ctx.togglePalette) {
          ctx.togglePalette(true);
        }
        return {
          status: "success",
          success: true,
          message: "Opened command palette.",
          executionClass: "LOCAL",
          commandName: "commands",
          uiAction: { type: "OPEN_PALETTE" },
          actions: [],
        };
      },
    },
  ];
}
