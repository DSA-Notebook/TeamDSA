# UDVE Generic Visual Operations

Implemented in [operations.ts](../server/udve/operations.ts) via `VisualOperationService`.

## Operation Catalog

- **Creation:** `create_component`, `create_components`, `create_container`, `create_group`, `create_relationship`
- **Modification:** `update_component`, `update_component_properties`, `move_component`, `resize_component`, `update_visual_state`, `duplicate_component`, `delete_component`
- **Relationships:** `connect_components`, `disconnect_components`, `update_relationship`
- **Indicators:** `highlight_component`, `highlight_group`, `clear_highlights`, `set_active_component`, `set_comparison_state`, `set_visited_state`
- **Organization:** `arrange_components`, `arrange_tree`, `arrange_graph`, `arrange_grid`, `align_components`, `distribute_components`, `fit_to_view`

## Atomic Batch Execution

`executeBatch(state, operations, { atomic = true, recordAnimationStep? })`:
- Clones `UdveCanvasState` prior to execution when `atomic: true`.
- If any operation throws, rolls back the entire state atomically so partial/corrupt graphs are never committed.
- Optionally appends an `AnimationStep` capturing the diff and snapshot.
- Enforces `MAX_BATCH_OPERATIONS = 100` and `MAX_COMPONENTS_PER_BATCH = 100`.
