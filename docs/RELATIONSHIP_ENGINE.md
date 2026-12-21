# UDVE Relationship Engine

Implemented in [relationshipEngine.ts](../server/udve/relationshipEngine.ts).

## Supported Relationship Kinds (12)

`parent_child`, `next`, `previous`, `pointer`, `directed_edge`, `undirected_edge`, `curved_edge`, `weighted_edge`, `bidirectional_edge`, `dependency`, `ownership`, `containment`.

## Guarantees

1. **Strict Endpoint Validation:** Both `sourceId` and `targetId` must reference existing `VisualComponentInstance` IDs; otherwise throws `INVALID_RELATIONSHIP_SOURCE` / `INVALID_RELATIONSHIP_TARGET`.
2. **Dynamic Perimeter Anchoring:** `computePerimeterAnchor()` calculates exact elliptical perimeter intersections for circular nodes (`tree_node`, `graph_node`, `trie_node`, `heap_node`, `expression_node`, `circle`, `ellipse`) and ray-box intersections for rectangular components.
3. **Automatic Re-Anchoring:** Moving, resizing, arranging, or syncing a dragged component calls `reanchorForComponent()`, updating attached `anchors` immediately.
4. **Safe Cascade Deletion:** Deleting a component automatically removes every dependent relationship referencing it as source or target.
5. **Self-Loops & Curved Edges:** Self-loops automatically enable `curved: true` and anchor on the component's top perimeter.
6. **Limit Guardrail:** Max `1,500` relationships per canvas.
