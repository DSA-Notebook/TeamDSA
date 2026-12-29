/**
 * Layout dimension, spacing, and cache limit constants.
 */

export const ENTITY_BOUNDS_CACHE_MAX = 512;

export const SCENE_LAYOUT_CACHE_MAX = 64;

export const TREE_LAYOUT = {
  NODE_RADIUS: 35,
  NODE_DIAMETER: 70,
  LEVEL_GAP: 100, // vertical gap between levels
  SIBLING_GAP: 25, // minimum horizontal gap between siblings
  SUBTREE_GAP: 50, // minimum horizontal gap between subtrees
} as const;

export const GRAPH_LAYOUT = {
  NODE_RADIUS: 30,
  NODE_DIAMETER: 60,
  CIRCLE_RADIUS: 200, // minimum radius for circular arrangement (was 120 — caused Dijkstra collapse)
  GRID_GAP: 140, // gap for grid fallback (was 100)
  MAX_CIRCLE_NODES: 12,
  NODE_SEPARATION_FACTOR: 2.5, // multiplier to ensure minimum arc spacing (was 1.5)
} as const;

export const GRID_LAYOUT = {
  CELL_WIDTH: 60,
  CELL_HEIGHT: 40,
  CELL_GAP: 2,
  HEADER_OFFSET: 30, // space for row/col headers
} as const;


export const STEP_LAYOUT = {
  START_X: 100,
  START_Y: 80,
  STEP_GAP: 120, // vertical gap between steps
  HEADER_HEIGHT: 40,
  DIAGRAM_GAP: 20,
  EXPLANATION_GAP: 32,
  DIVIDER_OFFSET: 55,
  MIN_STEP_WIDTH: 720,
} as const;
