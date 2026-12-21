# Complete End-to-End Audit: `smart-zero-monorepo` (DSA Notebook)

> **Audit Date:** 2026-12-21  
> **Repository Root:** `smart-zero-monorepo` (`codenora-app`, `packages/*`, `server/*`)  
> **Latest Audited Commit:** `9034981` (`feat: build MCP-first learning workspace and studio UI redesign`)

---

## 1. Executive Summary & Evolution

This repository is a Yarn workspaces monorepo ([package.json](../package.json)) built on a forked **Excalidraw** core that has evolved through **three overlapping architectural layers**, all still present in the codebase:

1. **Excalidraw Core (`packages/*`)** — Infinite canvas engine, element model, math, fractional indexing, laser pointer, and utils (`~3,820` files across 7 packages).
2. **Smart Zero / Cognora Layer (`codenora-app/ai/`, `server/api/`, `server/db/`, `codenora-app/src/teacher/`, `codenora-app/src/student/`)** — An AI-native classroom/LMS platform with SQLite persistence, teacher/student portals, WebSocket classroom sync (`/ws`), LLM-backed visual teaching (`/api/ai/teach`), and voice synthesis.
3. **DSA Notebook — Active Default Product (`server/dsa/`, `server/mcp/`, `codenora-app/src/dsa-mcp/`)** — As of commit `9034981`, landing on `/` boots directly into an **MCP-first interactive DSA whiteboard** where external AI agents (Claude Desktop, Claude Code, Gemini CLI, Cursor) drive live, stateful canvas structures over the **Model Context Protocol (MCP)** with **zero LLM API keys required inside the app**.

---

## 2. System Architecture (How It All Connects)

```mermaid
flowchart TB
    subgraph External_MCP ["External AI Agents (Zero API Keys in App)"]
        Agent["Claude / Gemini CLI / Cursor"]
    end

    subgraph Transports ["MCP & Bridge Transports (server/mcp/)"]
        Stdio["stdioEntry.ts\n(dist/mcp-stdio.mjs)"]
        HttpMcp["httpTransport.ts\n(POST/GET/DELETE /mcp)"]
        McpSrv["dsaMcpServer.ts\n(@modelcontextprotocol/sdk\n25 tools, 3 resources)"]
    end

    subgraph Server ["Unified Backend (Vite Plugin OR server/index.ts)"]
        Hub["dsaBridgeHub.ts\n(/ws/mcp + /api/mcp-bridge/*)"]
        DsaModel["server/dsa/dsaStateModel.ts\n(Coordinate-Free State Engine)"]
        LearnModel["server/dsa/learningSessionModel.ts\n(Checkpoints & Diffs)"]
        PlatformApi["server/api/router.ts + routes/*\n(/api/auth, lessons, sessions, whiteboard, submissions)"]
        Sqlite["server/db/connection.ts\n(node:sqlite DatabaseSync)"]
        LegacyAi["codenora-app/ai/backend/*\n(/api/ai/teach, /api/ai/plan, /api/voice/*)"]
        ClassroomWs["server/ws/sessionHub.ts\n(/ws classroom sync)"]
    end

    subgraph Browser ["Browser Frontend (codenora-app)"]
        Entry["index.tsx -> Router -> PlatformAuthProvider -> AppShell.tsx"]
        Hook["useDsaMcpBridge.ts\n(WebSocket + Local Undo/Redo + Sync)"]
        Renderer["dsaCanvasRenderer.ts\n(reconcileDsaCanvas + manual edit detection)"]
        UI["DsaComponentPalette, LearningSessionCard,\nDsaContextualToolbar, McpStatusWidget,\nDsaDeveloperInspector"]
        Canvas["SharedWhiteboardCanvas.tsx\n(Excalidraw Core)"]
        LegacyUI["HomePage (/classroom), TeacherStudio (/teacher),\nStudentSpace (/student, /join/:code)"]
    end

    Agent -->|"STDIO JSON-RPC"| Stdio -->|"POST /api/mcp-bridge/execute"| Hub
    Agent -->|"Streamable HTTP/SSE"| HttpMcp --> McpSrv --> Hub
    Hub --> DsaModel
    Hub --> LearnModel
    Hub <-->|"WebSocket /ws/mcp"| Hook
    Hook --> Renderer --> Canvas
    Hook --> UI
    Entry --> Hook
    Entry --> LegacyUI
    LegacyUI --> PlatformApi --> Sqlite
    LegacyUI <-->|"WebSocket /ws"| ClassroomWs
    LegacyUI -.->|"Legacy AI lessons"| LegacyAi
```

---

## 3. End-to-End Runtime Flows

### Flow A: Primary Live Flow — MCP-First DSA Whiteboard (`/`)

1. **Boot & Routing:**
   - [index.tsx](../codenora-app/index.tsx) mounts `<Router>` → `<PlatformAuthProvider>` → `<AppShell>`.
   - In [AppShell.tsx](../codenora-app/src/shell/AppShell.tsx), `/` defaults to `mode = "whiteboard"` (unless a URL matches `/teacher`, `/student`, `/join/:code`, `/classroom`, or `/library`, or a logged-in user has a teacher/student role).
   - Multi-notebook state is stored locally in `localStorage` via `notebookStore.ts` (auto-creating Notebook 1 on first visit).

2. **Server Mounting (Two Modes, One Codebase):**
   - **Dev/Preview mode (`yarn start`):** [vite.config.mts](../codenora-app/vite.config.mts) mounts `aiTeachingBackendPlugin()` from [vite-plugin.ts](../codenora-app/ai/backend/vite-plugin.ts). This attaches `/mcp`, `/api/mcp-bridge/*`, `/api/ai/*`, `/api/voice/*`, `platformRouter` (`/api/*`), `/ws`, and `/ws/mcp` directly onto the Vite HTTP server (zero CORS, default port `3001` from `.env.development`).
   - **Standalone mode:** [server/index.ts](../server/index.ts) runs the same routes, SQLite migrations, static build serving (`codenora-app/build`), and both WebSocket hubs (`/ws` + `/ws/mcp`) on default port `3000`.

3. **Client Connecting to the Live Bridge:**
   - [useDsaMcpBridge.ts](../codenora-app/src/dsa-mcp/useDsaMcpBridge.ts) opens a WebSocket to `/ws/mcp?sessionId=...&notebookId=...&pageId=...` with auto-reconnect (2s).
   - On connect, [dsaBridgeHub.ts](../server/mcp/dsaBridgeHub.ts) sends `dsa_state_snapshot` containing the canonical `DsaNotebookState`, active `LearningSessionState`, and connected MCP client count.

4. **External Agent Executes a Tool:**
   - **Via Streamable HTTP (`/mcp`):** [httpTransport.ts](../server/mcp/httpTransport.ts) manages stateful `Mcp-Session-Id` sessions (30-min idle cleanup) and binds each to a `createDsaMcpServer(hub)` instance.
   - **Via STDIO (`dist/mcp-stdio.mjs`):** Built by [build-mcp.js](../scripts/build-mcp.js) using esbuild. [stdioEntry.ts](../server/mcp/stdioEntry.ts) auto-probes `http://localhost:3001` then `:3000` (or `DSA_NOTEBOOK_URL`) and forwards tool calls via `POST /api/mcp-bridge/execute`. Pass `--standalone` for headless in-memory mode.
   - [dsaMcpServer.ts](../server/mcp/dsaMcpServer.ts) exposes **25 Zod-validated tools** and **3 resources** (`dsa://canvas/state`, `dsa://sessions`, `dsa://learning/session`):
     - **Arrays (6):** `create_array`, `get_array`, `update_array_element`, `insert_element`, `remove_element`, `swap_elements`
     - **Pointers (3):** `create_pointer`, `move_pointer`, `remove_pointer` (supporting `bindingMode: "element" | "index"`)
     - **Variables (2):** `create_variable`, `set_variable`
     - **Comparisons & Highlights (3):** `compare_elements`, `highlight_elements`, `clear_highlights`
     - **Learning Sessions (8):** `create_learning_session`, `add_learning_step`, `get_learning_session`, `go_to_learning_step`, `next_learning_step`, `previous_learning_step`, `update_learning_explanation`, `get_learning_progress`
     - **Inspection & Sessions (3):** `get_canvas_state`, `list_structures`, `list_sessions`

5. **State Mutation → Deterministic Rendering:**
   - [dsaStateModel.ts](../server/dsa/dsaStateModel.ts) mutates coordinate-free state (arrays, pointers, variables, highlights, comparisons, annotations, selections).
   - [learningSessionModel.ts](../server/dsa/learningSessionModel.ts) stores step checkpoints, semantic diffs, and `teach` / `practice` / `collaborate` mode while tracking user modifications separately from the step's original checkpoint.
   - `dsaBridgeHub` broadcasts `dsa_state_update` over `/ws/mcp`.
   - [dsaCanvasRenderer.ts](../codenora-app/src/dsa-mcp/dsaCanvasRenderer.ts) runs `reconcileDsaCanvas()`, reusing `array-cell.ts`, `pointer.ts`, and `design-tokens.ts` from `codenora-app/ai/visual-primitives/`. It updates Excalidraw with `CaptureUpdateAction.NEVER` while leaving all freehand user drawings untouched.

6. **Bidirectional User → Agent Sync:**
   - Users can drag components from `DsaComponentPalette.tsx`, edit cells/pointers/variables inline, use `DsaContextualToolbar.tsx`, or undo/redo locally (`Ctrl/Cmd+Z` / `Ctrl/Cmd+Y`, 50-entry snapshot stack).
   - `useDsaMcpBridge` listens to `excalidrawAPI.onChange`, defers while actively dragging/resizing/editing text, runs `detectManualCanvasEdits()`, immediately re-anchors pointers locally on array drag (`layoutOverridesRef`), and debounces (`160ms`) a `user_canvas_sync` message back to `/ws/mcp` so the MCP agent always sees manual edits, notes, and selections in `get_canvas_state`.

---

### Flow B: Classroom / LMS Platform (Isolated Legacy Routes)

- **Routes:** `/classroom` (`HomePage`), `/teacher` (`TeacherStudio` — role-guarded), `/student` (`StudentSpace`), `/join/:code`.
- **Backend:** [server/api/router.ts](../server/api/router.ts) handles `/api/auth`, `/api/lessons`, `/api/sessions`, `/api/whiteboard`, and `/api/submissions`.
- **Database:** [connection.ts](../server/db/connection.ts) uses Node's built-in `node:sqlite` (`DatabaseSync`, WAL mode, foreign keys on, savepoint transactions) storing to `server/data/smart_zero.db` (or `DATABASE_PATH`).
- **Schema** ([001_initial_schema.sql](../server/db/migrations/001_initial_schema.sql) + `002_personal_role.sql`): 10 tables (`_schema_migrations`, `users`, `auth_sessions`, `lessons`, `lesson_activities`, `sessions`, `session_participants`, `whiteboard_snapshots`, `whiteboard_assets`, `submissions`) + 22 indexes.
- **Real-time classroom sync:** `server/ws/sessionHub.ts` on `/ws`.

---

### Flow C: Built-in AI Teaching Pipeline (Legacy Cognora / Smart Zero Engine)

- Still wired into both Vite middleware and `server/index.ts` under `/api/ai/teach`, `/api/ai/plan`, `/api/ai/capabilities`, `/api/ai/provider-info`, and `/api/voice/*`.
- Architecture under `codenora-app/ai/` (`55` top-level TS files + `17` subdirectories) includes `provider-router.ts` (NVIDIA Nemotron primary, Featherless, Ollama, Mock), DSL validation, `correctness-engine.ts`, `ordered-operation-engine.ts`, `visual-reasoning/`, `lesson-playback-controller.ts`, `SmartZeroOrb` (WebGL via `ogl`), and browser/Chatterbox TTS (`smart-zero-voice/`).
- This subsystem is **not** on the default `/` MCP-first whiteboard path.

---

## 4. Build, Tooling & Verification Inventory

| Area | Details |
| :--- | :--- |
| **Package Manager** | Yarn 1.22.22 (`node >= 18.0.0`, uses `node:sqlite` so Node 22.5+ is required for SQLite backend) |
| **Build Outputs** | `dist/mcp-stdio.mjs` (+ `.map`) already exists and is built via `yarn build:mcp`. App builds via `yarn build:app` (`codenora-app/build`). |
| **Key Scripts** | `yarn start` (Vite dev on `:3001`), `yarn build:mcp`, `yarn mcp:stdio`, `yarn build`, `yarn test:typecheck`, `yarn test:app` (Vitest) |
| **Test Suites** | `tests/` covers `mcp/` (5 files), `shell/` (6), `whiteboard/` (7), `teacher/` (10), `student/` (6), `server/` (4), `backend/` (3), `integration/` (5), `e2e/` (5 tiers), `stress/` (1), `platform/` (1) |
| **Env Config** | `.env.development` sets `VITE_APP_PORT=3001`, `VITE_APP_ENABLE_ESLINT=false`, `VITE_APP_ENABLE_PWA=false`, and retains upstream Excalidraw URLs (`json-dev.excalidraw.com`, `libraries.excalidraw.com`). |

---

## 5. Repository Structure Breakdown

| Package / Directory | Purpose | Size / Scale |
| :--- | :--- | :--- |
| `packages/common` | Shared constants, utilities | 453 files |
| `packages/element` | Excalidraw element model & factories | 506 files |
| `packages/excalidraw` | Core Excalidraw UI & canvas component | 2,277 files |
| `packages/fractional-indexing` | Element z-index ordering | 48 files |
| `packages/laser-pointer` | Laser pointer stroke engine | 16 files |
| `packages/math` | Geometry & vector math | 450 files |
| `packages/utils` | Export & scene utilities | 70 files |
| `server/dsa/` | Canonical coordinate-free DSA & learning session models | 2 files |
| `server/mcp/` | MCP server, HTTP transport, STDIO bridge, WS hub | 4 files |
| `server/api/` + `db/` + `services/` + `ws/` | Legacy classroom/LMS REST API, SQLite, WS hub | Active on `/api/*` and `/ws` |
| `codenora-app/src/dsa-mcp/` | Live bridge hook, renderer, palette, toolbar, lesson card | 7 files (~146 KB) |
| `codenora-app/src/shell/` | `AppShell.tsx` master router & `HomePage.tsx` | Active entry shell |
| `codenora-app/ai/` | Legacy Cognora AI teaching & visual reasoning engine | 55 top files + 17 subdirs |

---

## 6. Key Audit Findings, Gaps & Technical Debt

### Strengths
- **Clean separation of concerns in the new MCP path:** Coordinate-free canonical state (`DsaStateEngine`) is strictly separated from Excalidraw geometry (`dsaCanvasRenderer.ts`), and both browser-local actions and remote MCP calls share the exact same data model.
- **Thoughtful bidirectional editing:** Pointer binding modes (`element` vs `index`), microtask-guarded remote updates (`isApplyingRemoteRef`), and non-destructive reconciliation keep freehand annotations safe.
- **Dual MCP transports out of the box:** Both Streamable HTTP (`/mcp`) and STDIO (`dist/mcp-stdio.mjs`) work against the same `DsaBridgeHub` without requiring internal API keys.

### Real Risks & Gaps Found
1. **Stale & fragmented documentation / branding:** Three names coexist across code and docs — **Excalidraw**, **Cognora / Smart Zero** ([SMART_ZERO_SYSTEM_ARCHITECTURE.md](./SMART_ZERO_SYSTEM_ARCHITECTURE.md) is from Sept 2026 and describes the pre-MCP architecture), and **DSA Notebook** ([README.md](../README.md), [MCP_SETUP.md](./MCP_SETUP.md)). Even [vite.config.mts](../codenora-app/vite.config.mts) still outputs sitemap hostname `https://codenora.com` and PWA name `"Smart Zero"`.
2. **Large monolithic files in the active path:**
   - [AppShell.tsx](../codenora-app/src/shell/AppShell.tsx) (`1,532` lines) handles routing, auth, notebook CRUD, modals, shortcuts, MCP bridge wiring, and UI chrome.
   - [dsaCanvasRenderer.ts](../codenora-app/src/dsa-mcp/dsaCanvasRenderer.ts) (`1,327` lines, `~40 KB`) handles layout, rendering, and reverse edit detection in one module.
   - [dsaBridgeHub.ts](../server/mcp/dsaBridgeHub.ts) (`1,120` lines) mixes WebSocket framing, HTTP bridge endpoints, and tool dispatch.
   - [useDsaMcpBridge.ts](../codenora-app/src/dsa-mcp/useDsaMcpBridge.ts) (`834` lines) duplicates tool dispatch (`runLocalDsaTool`) on the client alongside `dsaBridgeHub.ts` on the server.
3. **Engine / Node version mismatch risk:** `package.json` declares `"node": ">=18.0.0"`, but [connection.ts](../server/db/connection.ts) imports `node:sqlite`, which is only available in Node 22.5+. Running on Node 18/20 will fail platform initialization (caught silently inside `ensurePlatformInitialized()`).
4. **Silent server boot dependency:** [vite-plugin.ts](../codenora-app/ai/backend/vite-plugin.ts) registers global `unhandledRejection` / `uncaughtException` handlers that log and swallow errors, and `platformBackendPlugin` / `aiTeachingBackendPlugin` duplicate middleware setup code.
5. **Narrow DSA data-structure scope in MCP (so far):** `DsaStructure` is currently typed exclusively as `ArrayStructure` (plus pointers, variables, highlights, comparisons). Strings, linked lists, stacks, queues, trees/BSTs, heaps, graphs, and on-canvas code blocks are **not yet wired** into `server/dsa/` or MCP tools (though legacy renderers exist under `codenora-app/ai/visual-grammar/` and `executors/`).
6. **Hard-coded model override in Vite config:** [vite.config.mts](../codenora-app/vite.config.mts) overrides `NVIDIA_MODEL` if it contains `super-120b` or `glm-5`, forcing `nvidia/nemotron-3-ultra-550b-a55b`.
7. **Unverified HTTP CORS & auth boundaries on `/mcp` and `/api/mcp-bridge/*`:** Both endpoints reflect any `Origin` header (`origin || "*"`) with no auth token check — fine for local dev, but risky if bound to `0.0.0.0` (`server.host: true` is set in [vite.config.mts](../codenora-app/vite.config.mts)).
8. **No `server/data/` directory yet on disk** (created lazily when SQLite initializes), and `notebookStore` persists the primary whiteboard exclusively in browser `localStorage` rather than syncing with the SQLite backend.
