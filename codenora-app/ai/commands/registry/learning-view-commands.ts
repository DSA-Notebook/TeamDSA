import { SemanticCommandRunner } from "../semantic-command-runner";

import type { CommandDefinition } from "../command-types";

export function createLearningAndViewCommands(
  findCommand: (nameOrAlias: string) => CommandDefinition | undefined,
): CommandDefinition[] {
  return [
    // --------------------------------------------------------------------------
    // 4. LEARN & TEACHING COMMANDS
    // --------------------------------------------------------------------------
    {
      name: "teach",
      aliases: [],
      category: "LEARN",
      executionClass: "TEACHING",
      description:
        "Invokes NVIDIA teaching intelligence to explain current state",
      syntax: "/teach or /teach /<command>",
      examples: ["/teach", "/teach /heap [10, 20, 30]", "/teach /insert 40"],
      example: "/teach",
      execute: async (args, ctx) => {
        // If combined with subcommand e.g. /teach /insert 40, execute command first
        if (args.subcommand && args.subcommand !== "teach") {
          const subParsed = findCommand(args.subcommand.replace(/^\//, ""));
          if (subParsed) {
            await subParsed.execute(args, ctx);
          }
        }

        if (ctx.invokeTeaching) {
          const currentConcept =
            ctx.timeline?.topic ||
            ctx.activeModel?.problem.objective ||
            "current concept";
          await ctx.invokeTeaching(
            `Explain the ${currentConcept} state in detail.`,
          );
        }

        return {
          status: "success",
          success: true,
          message: "Teaching request dispatched to NVIDIA Nemotron Ultra.",
          executionClass: "TEACHING",
          commandName: "teach",
          actions: [],
        };
      },
    },
    {
      name: "explain",
      aliases: ["why"],
      category: "LEARN",
      executionClass: "TEACHING",
      description: "Opens detailed explanation of current step in Inspector",
      syntax: "/explain or /why",
      examples: ["/explain", "/why"],
      example: "/why",
      execute: (_args, ctx) => {
        if (ctx.openInspectorTab) {
          ctx.openInspectorTab("explain");
        }
        return {
          status: "success",
          success: true,
          message: "Focused Inspector on causal step explanation.",
          executionClass: "LOCAL",
          commandName: "explain",
          uiAction: { type: "OPEN_INSPECTOR", payload: "explain" },
          actions: [],
        };
      },
    },
    {
      name: "trace",
      aliases: [],
      category: "LEARN",
      executionClass: "LOCAL",
      description: "Shows step-by-step transformation trace in Inspector",
      syntax: "/trace",
      examples: ["/trace"],
      example: "/trace",
      execute: (_args, ctx) => {
        if (ctx.openInspectorTab) {
          ctx.openInspectorTab("analyze");
        }
        return {
          status: "success",
          success: true,
          message: "Opened transformation reasoning trace.",
          executionClass: "LOCAL",
          commandName: "trace",
          uiAction: { type: "OPEN_INSPECTOR", payload: "analyze" },
          actions: [],
        };
      },
    },
    {
      name: "see",
      aliases: [],
      category: "LEARN",
      executionClass: "LOCAL",
      description:
        "Highlights what matters visually right now with a compact glimpse",
      syntax: "/see",
      examples: ["/see"],
      example: "/see",
      execute: (_args, ctx) => {
        const curMeta = ctx.timeline?.meta[ctx.currentTransformationIndex];
        const focalId =
          ctx.focusedEntityId ||
          (ctx.timeline?.states[ctx.currentTransformationIndex]?.graph.metadata
            ?.focalEntityId as string | undefined);
        return {
          status: "success",
          success: true,
          message:
            curMeta?.explanation || "Focus placed on active transition entity.",
          executionClass: "LOCAL",
          commandName: "see",
          focus: focalId ? { entityId: String(focalId) } : undefined,
          actions: [],
        };
      },
    },
    {
      name: "diff",
      aliases: ["compare"],
      category: "LEARN",
      executionClass: "LOCAL",
      description:
        "Displays semantic differences between previous and current state",
      syntax: "/diff or /compare",
      examples: ["/diff", "/compare"],
      example: "/diff",
      execute: (_args, ctx) => SemanticCommandRunner.executeDiff(ctx),
    },
    {
      name: "inspect",
      aliases: [],
      category: "LEARN",
      executionClass: "LOCAL",
      description: "Inspects semantic properties of an entity or active state",
      syntax: "/inspect [entityId]",
      examples: ["/inspect", "/inspect node-25"],
      example: "/inspect",
      execute: (args, ctx) => {
        if (ctx.openInspectorTab) {
          ctx.openInspectorTab("analyze");
        }
        return {
          status: "success",
          success: true,
          message: `Inspecting ${args.args[0] || "active concept state"}.`,
          executionClass: "LOCAL",
          commandName: "inspect",
          uiAction: { type: "OPEN_INSPECTOR", payload: "analyze" },
          actions: [],
        };
      },
    },

    // --------------------------------------------------------------------------
    // 5. VIEW COMMANDS
    // --------------------------------------------------------------------------
    {
      name: "focus",
      aliases: ["follow", "watch", "spotlight"],
      category: "VIEW",
      executionClass: "LOCAL",
      description: "Focuses the visual callout or camera on an entity or role",
      syntax: "/focus <entity|root|pivot|current>",
      examples: ["/focus 25", "/focus root", "/focus pivot"],
      example: "/focus 25",
      execute: (args, ctx) => {
        const target = args.args[0] || "current";
        if (ctx.setFocus) {
          ctx.setFocus(target);
        }
        return {
          status: "success",
          success: true,
          message: `Focused view on ${target}.`,
          executionClass: "LOCAL",
          commandName: "focus",
          focus: { entityId: String(target) },
          actions: [],
        };
      },
    },
    {
      name: "fit",
      aliases: ["center"],
      category: "VIEW",
      executionClass: "LOCAL",
      description: "Fits and centers the entire visual scene into the viewport",
      syntax: "/fit or /center",
      examples: ["/fit", "/center"],
      example: "/fit",
      execute: (_args, ctx) => {
        if (ctx.excalidrawAPI) {
          ctx.excalidrawAPI.scrollToContent(
            ctx.excalidrawAPI.getSceneElements(),
            {
              fitToViewport: true,
              animate: true,
            },
          );
        }
        return {
          status: "success",
          success: true,
          message: "Viewport centered to scene bounds.",
          executionClass: "LOCAL",
          commandName: "fit",
          uiAction: { type: "FIT_VIEWPORT" },
          actions: [],
        };
      },
    },
    {
      name: "align",
      aliases: ["arrange"],
      category: "VIEW",
      executionClass: "LOCAL",
      description:
        "Automatically re-computes optimal visual layout and alignments",
      syntax: "/align or /arrange [auto|horizontal|vertical|compact]",
      examples: ["/align", "/arrange compact"],
      example: "/align",
      execute: (_args, ctx) => {
        if (ctx.playbackController) {
          ctx.playbackController.reconcileSceneToState();
        }
        return {
          status: "success",
          success: true,
          message: "Re-aligned visual scene layout deterministically.",
          executionClass: "LOCAL",
          commandName: "align",
          actions: [],
        };
      },
    },
    {
      name: "clean",
      aliases: [],
      category: "VIEW",
      executionClass: "LOCAL",
      description:
        "Cleans secondary visual annotations while preserving manual sketches",
      syntax: "/clean",
      examples: ["/clean"],
      example: "/clean",
      execute: (_args, ctx) => {
        if (ctx.playbackController) {
          ctx.playbackController.reconcileSceneToState();
        }
        return {
          status: "success",
          success: true,
          message: "Cleaned secondary visual clutter.",
          executionClass: "LOCAL",
          commandName: "clean",
          actions: [],
        };
      },
    },

    // --------------------------------------------------------------------------
    // 6. PLAYBACK COMMANDS
    // --------------------------------------------------------------------------
    {
      name: "next",
      aliases: ["step"],
      category: "PLAYBACK",
      executionClass: "LOCAL",
      description: "Advances playback to the next step or specified index",
      syntax: "/next or /step [index]",
      examples: ["/next", "/step 5"],
      example: "/next",
      execute: (args, ctx) => {
        const stepIdx = args.numericArgs[0];
        if (ctx.navigatePlayback) {
          if (stepIdx !== undefined) {
            ctx.navigatePlayback("step", stepIdx - 1);
          } else {
            ctx.navigatePlayback("next");
          }
        }
        return {
          status: "success",
          success: true,
          message:
            stepIdx !== undefined
              ? `Stepped to transition ${stepIdx}.`
              : "Advanced to next step.",
          executionClass: "LOCAL",
          commandName: "next",
          uiAction: { type: "PLAYBACK_CONTROL", payload: "next" },
          actions: [],
        };
      },
    },
    {
      name: "previous",
      aliases: ["back", "prev"],
      category: "PLAYBACK",
      executionClass: "LOCAL",
      description: "Steps back to the previous transformation state",
      syntax: "/previous or /back",
      examples: ["/previous", "/back"],
      example: "/previous",
      execute: (_args, ctx) => {
        if (ctx.navigatePlayback) {
          ctx.navigatePlayback("previous");
        }
        return {
          status: "success",
          success: true,
          message: "Stepped back to previous state.",
          executionClass: "LOCAL",
          commandName: "previous",
          uiAction: { type: "PLAYBACK_CONTROL", payload: "previous" },
          actions: [],
        };
      },
    },
    {
      name: "play",
      aliases: [],
      category: "PLAYBACK",
      executionClass: "LOCAL",
      description: "Plays the lesson animation sequence automatically",
      syntax: "/play",
      examples: ["/play"],
      example: "/play",
      execute: (_args, ctx) => {
        if (ctx.navigatePlayback) {
          ctx.navigatePlayback("play");
        }
        return {
          status: "success",
          success: true,
          message: "Playback started.",
          executionClass: "LOCAL",
          commandName: "play",
          uiAction: { type: "PLAYBACK_CONTROL", payload: "play" },
          actions: [],
        };
      },
    },
    {
      name: "pause",
      aliases: [],
      category: "PLAYBACK",
      executionClass: "LOCAL",
      description: "Pauses active lesson playback animation",
      syntax: "/pause",
      examples: ["/pause"],
      example: "/pause",
      execute: (_args, ctx) => {
        if (ctx.navigatePlayback) {
          ctx.navigatePlayback("pause");
        }
        return {
          status: "success",
          success: true,
          message: "Playback paused.",
          executionClass: "LOCAL",
          commandName: "pause",
          uiAction: { type: "PLAYBACK_CONTROL", payload: "pause" },
          actions: [],
        };
      },
    },
    {
      name: "replay",
      aliases: [],
      category: "PLAYBACK",
      executionClass: "LOCAL",
      description: "Replays lesson animation from State 0",
      syntax: "/replay",
      examples: ["/replay"],
      example: "/replay",
      execute: (_args, ctx) => {
        if (ctx.navigatePlayback) {
          ctx.navigatePlayback("replay");
        }
        return {
          status: "success",
          success: true,
          message: "Replaying lesson from beginning.",
          executionClass: "LOCAL",
          commandName: "replay",
          uiAction: { type: "PLAYBACK_CONTROL", payload: "replay" },
          actions: [],
        };
      },
    },
  ];
}
