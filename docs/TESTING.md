# UDVE Testing & Verification Guide

## Test Suites

| Suite | Coverage |
| :--- | :--- |
| [udve-core.test.ts](../tests/udve/udve-core.test.ts) | Registry (6 categories, 80+ types), instance CRUD, version conflicts, groups, relationships & cascade delete, atomic batch rollback, all layout strategies, animation playback, visualization sessions, security auth/origin/rate-limit |
| [udve-renderer.test.ts](../tests/udve/udve-renderer.test.ts) | Excalidraw rendering across all categories, groups & relationships, stable ID reconciliation, preserving user drawings, manual drag/selection sync |
| [udve-mcp-workflows.test.ts](../tests/udve/udve-mcp-workflows.test.ts) | Real Streamable HTTP (`/mcp`) & STDIO (`dist/mcp-stdio.mjs`) E2E covering discovery tools/resources and **Workflows A–H** (Array, Linked List, Stack, Tree, Weighted Graph, DP Table, Recursion, Human+AI Sync) |
| `tests/mcp/*` | Legacy array, learning session, renderer, palette UI, and E2E MCP regression tests |

## Commands

```bash
yarn test:typecheck
yarn build:mcp
yarn vitest run tests/udve tests/mcp
yarn vitest run tests/shell tests/whiteboard
yarn build:app
```
