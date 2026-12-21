# UDVE Component Registry

Implemented in [registry.ts](../server/udve/registry.ts) with instance lifecycle handled by [instanceManager.ts](../server/udve/instanceManager.ts).

## Separation of Definition vs. Instance

- **Definition (`VisualComponentDefinition`):** Immutable template defining `type`, `category`, `version`, `defaultProperties`, `supportedOperations`, `validate()`, `create()`, and `getMetadata()`.
- **Instance (`VisualComponentInstance`):** Mutable runtime object with unique `id`, `type`, `category`, `position`, `dimensions`, `properties`, `visualState`, `zOrder`, `groupId`, `version`, `metadata`, `createdAt`, `updatedAt`.

## Core Registry Methods

- `register(definition)` — Registers or overrides a component definition.
- `has(type)` / `get(type)` — Lookup with structured `COMPONENT_TYPE_NOT_FOUND` errors.
- `listCategories()` — Lists registered categories.
- `listDefinitions({ category?, tag? })` — Returns discovery metadata.
- `validateProperties(type, properties)` — Checks required keys and field types.
- `createInstance(input, resolvedId, zOrder)` — Instantiates validated runtime objects.
- `getCatalogSummary({ category?, type?, includeSchemas? })` — Powers MCP `discover_components` and `udve://components/*`.

## Instance Limits & Optimistic Locking

- Max `500` instances per canvas (`INSTANCE_LIMIT_EXCEEDED`).
- Optional `expectedVersion` in `update()` rejects stale edits with `VERSION_CONFLICT`.
