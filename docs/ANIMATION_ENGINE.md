# UDVE Animation Engine

Implemented in [animationEngine.ts](../server/udve/animationEngine.ts).

## Design Principle

The canonical `UdveCanvasState` (`instances`, `relationships`, `groups`) is always authoritative. Animations record deterministic step checkpoints, diffs, and action descriptors (`move`, `swap`, `insert`, `delete`, `connect`, `disconnect`, `highlight`, `state_transition`, `property_update`, `parallel`).

## Step Structure (`AnimationStep`)

- `id`, `sequenceNumber`, `title?`, `explanation`, `durationMs` (clamped `100..10000ms`)
- `operations`: `UdveOperation[]`
- `actions`: `AnimationAction[]`
- `highlightedIds`: `string[]`
- `diff`: added/removed/updated component & relationship IDs
- `snapshot`: cloned `{ instances, relationships, groups }`

## Playback Controls

Via `control_animation` MCP tool or `useDsaMcpBridge().controlUdveAnimation()`:
- `play` / `resume` / `pause`
- `next` / `previous` / `goto` (`stepIndex`)
- `reset` (returns to step 0)
- `set_speed` (`0.1` to `8.0`)
- `clear`
