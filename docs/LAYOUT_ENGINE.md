# UDVE Layout Engine

Implemented in [layoutEngine.ts](../server/udve/layoutEngine.ts) (`UniversalLayoutEngine`).

## Implemented Strategies (12)

| Strategy | Behavior |
| :--- | :--- |
| `horizontal` | Linear row with vertical centering and configurable `spacingX` |
| `vertical` | Linear column with horizontal centering and configurable `spacingY` |
| `memory` | Vertically stacked address slots with tight spacing |
| `timeline` | Horizontal event sequence layout |
| `grid` | Configurable `columns` (or explicit `row`/`col` properties when present) |
| `dp_table` | Compact grid honoring explicit `row`/`col` coordinates |
| `tree` | Recursive subtree-width hierarchical tree layout (handles forests) |
| `recursion_tree` | Spaced hierarchical recursion tree layout |
| `graph` | BFS tier assignment + barycentric crossing reduction + centered tiers |
| `hierarchical` | Layered DAG/hierarchical placement |
| `circular` | Deterministic radial ring layout |
| `force_directed` | Deterministic Fruchterman-Reingold spring/repulsion relaxation (clamped 10–120 iters) |

## Alignment, Distribution & Viewport Helpers

- `align(state, componentIds, mode)` — `left`, `center`, `right`, `top`, `middle`, `bottom`.
- `distribute(state, componentIds, mode)` — `horizontal`, `vertical`.
- `fitToView(state, viewport)` — Computes bounding box, `recommendedZoom`, `recommendedScrollX`, `recommendedScrollY`.
- Automatically calls `relationshipEngine.reanchorForComponent()` after every layout update.
- Supports `overrides` and `respectOverrides` so human drags are preserved when requested.
