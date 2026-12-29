import { z } from "zod";

import { DsaStateError } from "../../dsa/dsaStateModel";

export type RegisterDsaToolFn = (
  name: string,
  title: string,
  description: string,
  inputSchema: z.ZodRawShape,
) => void;

export interface DsaToolExecutor {
  executeTool(
    toolName: string,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;
}

export const primitiveValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
]);

export const highlightStyleSchema = z.enum([
  "current",
  "target",
  "found",
  "visited",
  "compare",
  "warning",
  "eliminated",
  "accent",
]);

export const targetSessionFields = {
  sessionId: z
    .string()
    .optional()
    .describe("Optional browser session ID from list_sessions. Defaults to the active whiteboard session."),
  notebookId: z
    .string()
    .optional()
    .describe("Optional notebook ID to target. Defaults to the active notebook."),
  pageId: z
    .string()
    .optional()
    .describe("Optional page ID within the notebook."),
};

export const comparisonOperandSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("array_element"),
    arrayId: z.string().describe("ID of the array containing the element."),
    index: z.number().int().min(0).describe("Zero-based index in the array."),
  }),
  z.object({
    kind: z.literal("structure_node"),
    structureId: z.string().describe("ID of any structure (array, linked_list, stack, queue, tree, graph)."),
    nodeId: z.string().optional().describe("Node/element ID (preferred for trees and graphs)."),
    index: z.number().int().min(0).optional().describe("Zero-based index for sequential structures."),
  }),
  z.object({
    kind: z.literal("variable"),
    variableName: z.string().describe("Name of an existing variable."),
  }),
]);


export const structureIdSchema = z.string().min(1);
export const indexSchema = z.number().int().nonnegative();
export const cellSchema = z.object({ row: indexSchema, col: indexSchema });

export function formatSuccess(result: Record<string, unknown>) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(result, null, 2),
      },
    ],
  };
}

export function formatError(err: unknown) {
  if (err instanceof DsaStateError) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(
            {
              error: err.code,
              message: err.message,
              details: err.details,
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(
          {
            error: "TOOL_EXECUTION_ERROR",
            message: err instanceof Error ? err.message : String(err),
          },
          null,
          2,
        ),
      },
    ],
  };
}

// Only serialize the schema here. Keep recursive JSON Schema types out of
