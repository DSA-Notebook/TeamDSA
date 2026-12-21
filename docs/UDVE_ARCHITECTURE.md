# Universal DSA Visualization Engine (UDVE) — Architecture

> **Philosophy:** **We build the visual capabilities. Antigravity provides the intelligence. MCP connects them. Excalidraw provides the canvas.**

## 1. Architectural Overview

UDVE extends `smart-zero-monorepo` as a **modular monolith** without introducing microservices or any competing LLM backend. Antigravity acts as the sole reasoning/planning layer, invoking generic, schema-validated MCP tools backed by a single canonical visualization state integrated into `DsaStateEngine`.

```mermaid
flowchart TB
    User["User (Natural Language & Direct Manipulation)"]
    Brain["Antigravity (The Brain: Reasoning, Planning, Explanations)"]

    subgraph MCP ["MCP Communication Layer (server/mcp/)"]
        Stdio["STDIO Transport (dist/mcp-stdio.mjs)"]
        Http["Streamable HTTP (/mcp)"]
        McpSrv["dsaMcpServer.ts (25 legacy + 14 UDVE tools, 8 resources)"]
        AuthSec["security.ts (Auth, Rate Limits, Payload Caps, Origin Check)"]
    end

    subgraph Hub ["Bridge & Application Services"]
        Bridge["dsaBridgeHub.ts (/ws/mcp + /api/mcp-bridge/*)"]
        Ops["VisualOperationService (server/udve/operations.ts)"]
    end

    subgraph UDVE ["UDVE Core Engine (server/udve/)"]
        Registry["VisualComponentRegistry (registry.ts)"]
        Instances["ComponentInstanceManager (instanceManager.ts)"]
        Rels["RelationshipEngine (relationshipEngine.ts)"]
        Layout["UniversalLayoutEngine (layoutEngine.ts)"]
        Anim["AnimationEngine (animationEngine.ts)"]
    end

    subgraph State ["Single Canonical State"]
        DsaState["DsaStateEngine (server/dsa/dsaStateModel.ts)\nLegacy Arrays/Pointers/Variables + udve Slice"]
        Learn["LearningSessionEngine (server/dsa/learningSessionModel.ts)\nCheckpoints & Diffs"]
    end

    subgraph Client ["Browser Frontend (codenora-app/src/dsa-mcp/)"]
        Hook["useDsaMcpBridge.ts"]
        UdveRender["udveCanvasRenderer.ts"]
        DsaRender["dsaCanvasRenderer.ts"]
        UI["DsaComponentPalette, DsaContextualToolbar,\nLearningSessionCard, McpStatusWidget"]
        Canvas["Excalidraw (SharedWhiteboardCanvas.tsx)"]
    end

    User --> Brain --> MCP
    Stdio --> Bridge
    Http --> McpSrv --> Bridge
    AuthSec -.-> Http
    AuthSec -.-> Bridge
    Bridge --> Ops --> UDVE
    UDVE --> DsaState
    Bridge --> Learn
    Bridge <-->|"WebSocket /ws/mcp"| Hook
    Hook --> DsaRender --> UdveRender --> Canvas
    Hook --> UI
```

## 2. Responsibility Boundaries

| Layer | Responsibility | Must NOT Do |
| :--- | :--- | :--- |
| **Antigravity (Brain)** | Problem understanding, algorithm execution, choosing components/layouts, generating explanations, orchestrating MCP calls | No pixel-level coordinate math required (layout engine computes it); no raw JS execution on server |
| **MCP Server (`server/mcp/`)** | Tool/resource schemas, discovery metadata, STDIO & Streamable HTTP transports, forwarding to `DsaBridgeHub` | No duplicate business logic; no algorithm-specific hardcoded flows |
| **UDVE Core (`server/udve/`)** | Component definitions vs. instances, relationship validation & cascade delete, layout algorithms, animation step management, atomic batch operations | No Excalidraw DOM/canvas imports; no LLM calls |
| **Canonical State (`server/dsa/`)** | Single source of truth (`DsaNotebookState` + optional `udve` slice), versioning, backward-compatible projection | No competing parallel state store |
| **Excalidraw Renderer (`codenora-app/src/dsa-mcp/`)** | Deterministic rendering adapters driven by component definitions/instances, non-destructive reconciliation preserving user drawings, bidirectional manual edit detection | No DSA algorithm business logic |

## 3. Component Definition vs. Instance Separation

- **`VisualComponentDefinition`** (immutable template registered in `VisualComponentRegistry`): `type`, `category`, `version`, `displayName`, `description`, `defaultWidth`, `defaultHeight`, `defaultProperties`, `requiredProperties`, `propertySchema`, `supportedOperations`, `supportedVisualStates`, `relationshipCapabilities`.
- **`VisualComponentInstance`** (mutable runtime entity stored in `UdveCanvasState.instances`): `id`, `type`, `category`, `position`, `dimensions`, `properties`, `visualState`, `zOrder`, `groupId`, `version`, `metadata`, `createdAt`, `updatedAt`.

One definition (e.g., `graph_node`) supports hundreds of independent instances sharing validation and rendering rules while maintaining isolated properties, positions, states, and relationships.

## 4. Component Categories (6 Categories, 60+ Registered Types)

1. **`primitive`** — `rectangle`, `rounded_rectangle`, `circle`, `ellipse`, `line`, `arrow`, `curved_arrow`, `connector`, `text_label`, `number_label`, `container`, `grid`, `cell`, `badge`, `boundary`, `bracket`, `divider`, `highlight`, `annotation`, `pointer`, `marker`, `group`, `region`
2. **`data`** — `array_cell`, `string_char`, `matrix_cell`, `memory_cell`, `variable`, `data_pointer`, `reference`, `index_label`, `range_boundary`, `key_value_pair`, `table_cell`, `address_label`
3. **`node`** — `basic_node`, `linked_list_node`, `doubly_linked_list_node`, `tree_node`, `graph_node`, `trie_node`, `expression_node`, `heap_node`, `decision_node`, `recursion_node`, `call_stack_frame`
4. **`connection`** — `directed_edge`, `undirected_edge`, `curved_edge`, `pointer_connection`, `parent_child_connection`, `next_connection`, `previous_connection`, `dependency_arrow`, `weighted_edge`, `bidirectional_edge`
5. **`container`** — `array_container`, `stack_container`, `queue_container`, `deque_container`, `grid_container`, `matrix_container`, `dp_table`, `memory_layout`, `priority_queue_container`, `hash_table_container`, `recursion_stack`, `call_stack`
6. **`indicator`** — `current_indicator`, `visited_indicator`, `unvisited_indicator`, `active_indicator`, `compared_indicator`, `swapped_indicator`, `selected_indicator`, `sorted_region`, `search_boundary`, `pivot_indicator`, `min_indicator`, `max_indicator`, `source_indicator`, `destination_indicator`, `shortest_path_indicator`, `recursion_level_indicator`, `dp_state_indicator`, `dependency_state_indicator`

## 5. Canonical State Integration & Backward Compatibility

`DsaNotebookState` in `server/dsa/dsaStateModel.ts` gains an optional `udve?: UdveCanvasState` slice containing:
- `instances: Record<string, VisualComponentInstance>`
- `relationships: Record<string, VisualRelationship>`
- `groups: Record<string, VisualGroup>`
- `layout: { lastStrategy?: LayoutStrategy; updatedAt: number; overrides: Record<string, { x: number; y: number }> }`
- `animation: UdveAnimationState`
- `history: UdveOperationHistoryEntry[]`
- `sessions: Record<string, VisualizationSessionSnapshot>`
- `activeSessionId: string | null`

All existing array/pointer/variable/highlight/comparison/annotation/selection fields remain untouched so all legacy notebooks, learning sessions, and all 25 existing MCP tools work identically.

## 6. Security Model

- Optional bearer/header token authentication (`UDVE_MCP_TOKEN` / `MCP_AUTH_TOKEN`) on `/mcp`, `/api/mcp-bridge/*`, and `/ws/mcp`. When unset, local loopback dev works with zero friction.
- Origin allowlist validation (`UDVE_ALLOWED_ORIGINS`) with safe localhost defaults.
- Sliding-window rate limiting on HTTP MCP & bridge execution endpoints.
- Body size limits, max batch operation limits, max component instance limits, and strict Zod validation.
- **Zero arbitrary code execution** inside the server process.
