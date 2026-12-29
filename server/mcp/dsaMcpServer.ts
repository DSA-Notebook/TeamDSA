/**
 * DSA Notebook — Official MCP Server Definition
 *
 * Registers stateful DSA tools, resources, and prompts on an
 * @modelcontextprotocol/sdk McpServer. Delegates execution to any
 * DsaToolExecutor (in-process DsaBridgeHub or STDIO HTTP bridge).
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { zodToJsonSchema } from "zod-to-json-schema";
import { z } from "zod";

import { lessonSchema } from "../dsa/problemLesson";
import { DsaStateError } from "../dsa/dsaStateModel";
import { coreTools, DSA_MCP_INSTRUCTIONS } from "./tools/instructions";
import { registerFreeformAndPointerTools } from "./tools/freeformAndPointerTools";
import { registerResourcesAndPrompts } from "./tools/resourcesAndPrompts";
import { registerSessionAndNotebookTools } from "./tools/sessionAndNotebookTools";
import {
  formatError,
  formatSuccess,
  type DsaToolExecutor,
} from "./tools/shared";
import { registerStructureTools } from "./tools/structureTools";

export type { DsaToolExecutor };
export { DSA_MCP_INSTRUCTIONS };

// Only serialize the schema here. Keep recursive JSON Schema types out of
// the SDK's generic tool result inference.
const describeSchema = zodToJsonSchema as unknown as (schema: z.ZodTypeAny) => unknown;

export function createDsaMcpServer(
  executor: DsaToolExecutor,
  profile: "full" | "core" = "full",
): McpServer {
  const specialized = new Map<string, { description: string; shape: z.ZodRawShape }>();
  const server = new McpServer(
    {
      name: "dsa-notebook",
      version: "1.0.0",
    },
    {
      instructions: DSA_MCP_INSTRUCTIONS,
    },
  );

  const shapes = new Map<string,z.ZodRawShape>();
  const registerDsaTool = (
    name: string,
    title: string,
    description: string,
    inputSchema: z.ZodRawShape,
  ) => {
    shapes.set(name,inputSchema);
    if (profile === "core" && !coreTools.has(name)) {
      specialized.set(name, { description, shape: inputSchema });
      return;
    }
    server.registerTool(
      name,
      {
        title,
        description,
        inputSchema,
      },
      (async (args: Record<string, unknown>) => {
        try {
          if (name === "create_problem_lesson") {
            // Apply the same argument validation as standalone operations in both profiles.
            const plan = lessonSchema.parse(args);
            for (const op of [
              ...plan.initialStructures,
              ...plan.checkpoints.flatMap((step) => step.operations),
            ]) {
              const shape = shapes.get(op.tool);
              if (!shape || op.tool === "create_problem_lesson")
                throw new DsaStateError(
                  "INVALID_OPERATION",
                  "Unknown lesson operation: " + op.tool,
                );
              op.args = z.object(shape).strict().parse(op.args);
            }
            args = { ...args, ...plan };
          }
          const result = await executor.executeTool(name, args);
          return formatSuccess(result);
        } catch (err) {
          return formatError(err);
        }
      }) as any,
    );
  };


  registerStructureTools(registerDsaTool);
  registerFreeformAndPointerTools(registerDsaTool);
  registerSessionAndNotebookTools(registerDsaTool);

  if (profile === "core") {
    const names = [...specialized.keys()] as [string, ...string[]];
    server.registerTool("describe_operation", {
      description: "Look up the arguments for a specialized notebook operation before calling run_operation.",
      inputSchema: { operation: z.enum(names) },
    }, async ({ operation }) => {
      const { description, shape } = specialized.get(operation)!;
      return formatSuccess({ description, inputSchema: describeSchema(z.object(shape)) });
    });
    server.registerTool("run_operation", {
      description: "Run a specialized notebook operation such as stack_push, graph_add_edge or call_stack_pop. Check describe_operation before running. For linked_list_reverse use args {listId}.",
      inputSchema: { operation: z.enum(names), args: z.record(z.unknown()) },
    }, async ({ operation, args }) => {
      try {
        const parsed = z.object(specialized.get(operation)!.shape).strict().parse(args);
        return formatSuccess(await executor.executeTool(operation, parsed));
      } catch (error) {
        return formatError(error);
      }
    });
  }

  registerResourcesAndPrompts(server, executor);

  return server;
}
