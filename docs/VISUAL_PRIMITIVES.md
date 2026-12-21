# UDVE Visual Primitives & Component Ecosystem

UDVE implements **86 reusable visual component definitions** across **6 categories** inside [registry.ts](../server/udve/registry.ts), rendered deterministically to Excalidraw elements by [udveCanvasRenderer.ts](../codenora-app/src/dsa-mcp/udveCanvasRenderer.ts).

## Categories

| Category | Count | Components |
| :--- | ---: | :--- |
| **`primitive`** | 23 | `rectangle`, `rounded_rectangle`, `circle`, `ellipse`, `line`, `arrow`, `curved_arrow`, `connector`, `text_label`, `number_label`, `container`, `grid`, `cell`, `badge`, `boundary`, `bracket`, `divider`, `highlight`, `annotation`, `pointer`, `marker`, `group`, `region` |
| **`data`** | 12 | `array_cell`, `string_char`, `matrix_cell`, `memory_cell`, `variable`, `data_pointer`, `reference`, `index_label`, `range_boundary`, `key_value_pair`, `table_cell`, `address_label` |
| **`node`** | 11 | `basic_node`, `linked_list_node`, `doubly_linked_list_node`, `tree_node`, `graph_node`, `trie_node`, `expression_node`, `heap_node`, `decision_node`, `recursion_node`, `call_stack_frame` |
| **`connection`** | 10 | `directed_edge`, `undirected_edge`, `curved_edge`, `pointer_connection`, `parent_child_connection`, `next_connection`, `previous_connection`, `dependency_arrow`, `weighted_edge`, `bidirectional_edge` |
| **`container`** | 12 | `array_container`, `stack_container`, `queue_container`, `deque_container`, `grid_container`, `matrix_container`, `dp_table`, `memory_layout`, `priority_queue_container`, `hash_table_container`, `recursion_stack`, `call_stack` |
| **`indicator`** | 18 | `current_indicator`, `visited_indicator`, `unvisited_indicator`, `active_indicator`, `compared_indicator`, `swapped_indicator`, `selected_indicator`, `sorted_region`, `search_boundary`, `pivot_indicator`, `min_indicator`, `max_indicator`, `source_indicator`, `destination_indicator`, `shortest_path_indicator`, `recursion_level_indicator`, `dp_state_indicator`, `dependency_state_indicator` |

## Supported Visual States (25)

`default`, `current`, `visited`, `unvisited`, `active`, `compared`, `swapped`, `selected`, `sorted`, `boundary`, `pivot`, `min`, `max`, `source`, `destination`, `shortest_path`, `recursion_level`, `dp_state`, `dependency`, `target`, `found`, `warning`, `error`, `eliminated`, `pruned`.

Colors and strokes are derived centrally from `PALETTE` and `TOKENS` in [design-tokens.ts](../codenora-app/ai/visual-primitives/design-tokens.ts) via `mapUdveVisualStateToTokens()`.
