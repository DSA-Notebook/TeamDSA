/**
 * DSA Notebook — Shared Pure Notebook Block Model & MCP Operations
 *
 * Facade re-exporting types, metadata, placement, and MCP CRUD helpers from
 * `./notebook-blocks/*`.
 */

export * from "./notebook-blocks/types";
export * from "./notebook-blocks/metadata";
export {
  DEFAULT_DIAGRAM_ZONE,
  estimateNotebookBlockHeight,
  findOpenNotebookPosition,
  makeNotebookBlockId,
  type NotebookPlacementContext,
} from "./notebook-blocks/placement";
export {
  createMcpNotebookBlock,
  deleteMcpNotebookBlock,
  organizeBlocksIntoSection,
  updateMcpNotebookBlock,
  type CreateMcpNotebookBlockInput,
} from "./notebook-blocks/operations";
