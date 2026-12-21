# UDVE MCP Visualization API

Defined in [dsaMcpServer.ts](../server/mcp/dsaMcpServer.ts) and executed via [dsaBridgeHub.ts](../server/mcp/dsaBridgeHub.ts) over both **STDIO** (`dist/mcp-stdio.mjs`) and **Streamable HTTP** (`/mcp`).

## Total Surface: 39 Tools & 8 Resources

- **Legacy DSA & Learning Tools (25 preserved unchanged):** `create_array`, `get_array`, `update_array_element`, `insert_element`, `remove_element`, `swap_elements`, `create_pointer`, `move_pointer`, `remove_pointer`, `create_variable`, `set_variable`, `compare_elements`, `highlight_elements`, `clear_highlights`, `get_canvas_state`, `list_structures`, `list_sessions`, `create_learning_session`, `add_learning_step`, `get_learning_session`, `go_to_learning_step`, `next_learning_step`, `previous_learning_step`, `update_learning_explanation`, `get_learning_progress`.
- **New UDVE Tools (14):**
  1. `discover_components` — Catalog, categories, schemas, layout/relationship/animation capabilities.
  2. `create_components` — Batch instantiation with optional inline `relationships` and auto `layout`.
  3. `update_components` — Batch property, position, dimension, group, and visual state patches.
  4. `delete_components` — Delete with safe cascade cleanup of dependent relationships.
  5. `manage_relationships` — `create`, `update`, `delete`, `disconnect`, `list`.
  6. `apply_visual_state` — Apply semantic visual states to components/relationships/groups or clear.
  7. `arrange_layout` — Run any of the 12 layout algorithms, `align`, `distribute`, or `fitToViewOnly`.
  8. `execute_visual_batch` — Atomic batch execution with optional `recordAnimationStep`.
  9. `animate_step` — Record/execute a simulation step with explanation and diff.
  10. `control_animation` — `play`, `pause`, `resume`, `next`, `previous`, `reset`, `goto`, `set_speed`, `clear`.
  11. `manage_groups` — `create`, `update`, `delete`, `list`.
  12. `get_visualization_state` — Inspect canonical UDVE state, history, annotations, and selection.
  13. `inspect_component` — Single component details + relationships + schema, or filtered list.
  14. `manage_visualization_session` — `create`, `init`, `save`, `restore`, `reset`, `list`, `close`.

## MCP Resources (8)

- Legacy (3): `dsa://canvas/state`, `dsa://sessions`, `dsa://learning/session`
- UDVE (5): `udve://components/catalog`, `udve://components/schemas`, `udve://visualization/state`, `udve://visualization/history`, `udve://sessions/visualizations`

## Security Headers (Optional)

Set `UDVE_MCP_TOKEN` (or `MCP_AUTH_TOKEN`) to require `Authorization: Bearer <token>` or `X-MCP-Token` on `/mcp`, `/api/mcp-bridge/*`, and `/ws/mcp`. Set `UDVE_ALLOWED_ORIGINS` (comma-separated) to override the default localhost allowlist.
