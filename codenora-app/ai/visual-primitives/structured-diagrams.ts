/**
 * Structured Diagrams Library — SMART ZERO Phase III
 *
 * Implements:
 * - Mind Map System (radial & hierarchical layouts, expand/collapse, branch CRUD)
 * - Hierarchy & Tree Diagrams (top-down, bottom-up, left-right, collapse, path highlight)
 * - Relationship Diagrams (network, hierarchical, grid, directed/undirected, highlights)
 * - Comparison & Decision Diagrams (side-by-side blocks, conditional branches, outcomes)
 * - Cycle & Circular Diagrams (circular positioning, feedback loops, transition highlights)
 */

export type { StructuredDiagramResult } from "./structured-diagrams/shared";

export {
  addMindMapBranch,
  removeMindMapBranch,
  toggleMindMapNodeCollapse,
  updateMindMapNodeLabel,
  createMindMapPrimitive,
} from "./structured-diagrams/mind-map";
export type {
  MindMapNode,
  MindMapProps,
} from "./structured-diagrams/mind-map";

export {
  addHierarchyChild,
  highlightHierarchyPath,
  createHierarchyPrimitive,
} from "./structured-diagrams/hierarchy";
export type {
  HierarchyOrientation,
  HierarchyNode,
  HierarchyProps,
} from "./structured-diagrams/hierarchy";

export {
  highlightConnectedNodes,
  createRelationshipDiagramPrimitive,
} from "./structured-diagrams/relationship";
export type {
  RelationshipNodeSpec,
  RelationshipEdgeSpec,
  RelationshipDiagramProps,
} from "./structured-diagrams/relationship";

export {
  createComparisonDiagramPrimitive,
  createDecisionDiagramPrimitive,
} from "./structured-diagrams/comparison-and-decision";
export type {
  ComparisonDiagramProps,
  DecisionDiagramProps,
} from "./structured-diagrams/comparison-and-decision";

export {
  addCycleNode,
  removeCycleNode,
  reorderCycleNodes,
  createCycleDiagramPrimitive,
  updateStructuredDiagram,
} from "./structured-diagrams/cycle-and-update";
export type {
  CycleNodeSpec,
  CycleDiagramProps,
} from "./structured-diagrams/cycle-and-update";
