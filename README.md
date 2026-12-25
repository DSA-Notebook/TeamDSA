<div align="center">

# DSA Notebook

**MCP-First Interactive DSA Whiteboard**

An Excalidraw-style infinite whiteboard exposing live, stateful Data Structures and Algorithms components over the **Model Context Protocol (MCP)**.

[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.0.0-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MCP](https://img.shields.io/badge/Protocol-MCP%20(STDIO%20%2B%20HTTP)-10b981?style=flat-square)](https://modelcontextprotocol.io/)
[![Powered by Excalidraw](https://img.shields.io/badge/Canvas-Excalidraw-6965DB?style=flat-square)](https://excalidraw.com/)

[Quick Start](#-quick-start) · [MCP Setup Guide](./docs/MCP_SETUP.md) · [Available Tools](#-mcp-tools-first-vertical-slice) · [Architecture](#-architecture)

</div>

---

## Overview

**DSA Notebook** turns an infinite Excalidraw whiteboard into a live, stateful DSA workspace shared between people and external AI agents:

- **MCP-First, Zero API Keys Required:** Connect Claude Desktop, Claude Code, Gemini CLI, or Cursor via **STDIO** or **Streamable HTTP** (`/mcp`). Your connected agent acts as an interactive visual teacher using DSA Notebook's shared components.
- **Step-by-Step AI Teaching Sessions:** Structured lessons pair explanations with canonical DSA checkpoints (`create_learning_session`, `add_learning_step`), semantic diffs (*"What changed"*), and student controls for **Previous**, **Next**, **Replay**, **Pause/Resume**, and explicit step/lesson reset.
- **Digital DSA Rough Book (Component Library & Patterns):** Open the searchable **`+`** Insert popover to drag-and-drop or insert **Structures** (Arrays, Linked Lists, Stacks, Queues, Trees/BSTs, Tries, Graphs, DP Tables, HashMaps/HashSets, Recursion Call Stacks), atomic **Blocks** (with drag-to-connect node ports), and 1-click **Patterns** (Two Pointers, Binary Search, Sliding Window, Reverse List, Fast & Slow, BFS + Visited)—all built on the exact same `DsaStateEngine` that AI agents control over MCP.
- **Reactive Formulas, Live Invariants, Code Sync & Playable Trace (`fx`):** Track dynamic pointers (including `null` targets and drag-to-rebind), write live formulas (`sum(nums, l, r)`, `floor((low + high) / 2)`, `curr.val`, `has(seen, x)`), pin Pass/Fail invariants, sync active code lines, and play back or export recorded dry-run steps.
- **Unified Modeless Workspace:** Solo practice, live human + AI collaboration, and step-by-step AI lessons all work seamlessly on one shared canvas via progressive disclosure—no `Teach | Practice | Collaborate` mode switching required. AI lessons appear automatically when created and can be collapsed or dismissed anytime, and the `AI ready` popover includes a **Pause AI canvas edits** toggle and non-spoiling **Socratic Hints**.

---

## Quick Start

### 1. Install & Build MCP STDIO Bridge
```bash
yarn install
yarn build:mcp
```

### 2. Run DSA Notebook
```bash
yarn start
```
Open **`http://localhost:3001`** (default `VITE_APP_PORT=3001` in `.env.development`). You land directly on the **DSA Notebook** whiteboard with an **MCP Ready** button in the top-right header where you can copy connection configs for your AI client.

### 3. Connect an External AI Agent
See **[docs/MCP_SETUP.md](./docs/MCP_SETUP.md)** for copy-paste configs for **Claude Desktop**, **Claude Code**, **Gemini CLI**, **Cursor**, and **Streamable HTTP** (`http://localhost:3001/mcp`).

---

## Notebook workflow

Use **Notebooks** to reopen saved work. On small screens use **⋯ → Manage notebooks**. Classroom remains available under **⋯ → Classroom**. A pattern inserted on a populated page opens a fresh page. Use **Pages → Duplicate Page** to experiment on a separate copy.

The **fx** panel starts with no code linked. Choose a snippet and select a line before recording to attach code to a step. Focus the lesson card to step with plain left and right arrows. The AI edit pause applies to the current page. It leaves manual edits and state inspection available.

## MCP Tools & Resources

- **Arrays & Windows:** `create_array`, `get_array`, `update_array_element`, `set_array_values`, `insert_element`, `remove_element`, `swap_elements`, `create_window`, `remove_window`
- **Structures & Free-Form Construction:** Linked Lists, Stacks, Queues, Trees/BSTs, Tries, Graphs, DP Tables, `create_hashmap` / `hashmap_put` / `hashmap_delete` / `hashmap_lookup`, `create_call_stack` / `call_stack_push` / `call_stack_pop`, `create_node` / `connect_nodes` / `assemble_structure` / `simulate_node_structure`, `load_pattern`
- **Semantic Pointers, Reactive Variables & Invariants:** `create_pointer`, `move_pointer`, `step_pointer`, `remove_pointer`, `create_variable`, `set_variable`, `evaluate_expression`
- **Comparisons, Highlights & Socratic Hints:** `compare_elements`, `highlight_elements`, `clear_highlights`, `get_socratic_hint`
- **Learning Sessions & Guided Teaching:** `create_learning_session`, `add_learning_step`, `get_learning_session`, `go_to_learning_step`, `next_learning_step`, `previous_learning_step`, `update_learning_explanation`, `get_learning_progress`
- **State & Session Inspection:** `get_canvas_state`, `list_structures`, `list_sessions`
- **MCP Resources:** `dsa://canvas/state`, `dsa://sessions`, `dsa://learning/session`

---

## Architecture

1. **Canonical DSA & Learning Session Models (`server/dsa/`):**
   - `dsaStateModel.ts` — Coordinate-free state engine projecting into `codenora-app/ai/semantic-world.ts`.
   - `learningSessionModel.ts` — Step checkpoints, semantic diffs, and student edit preservation (`initialSnapshot` vs `currentSnapshot`).
2. **Live Bridge & MCP Transports (`server/mcp/`):**
   - `dsaMcpServer.ts` — Official `@modelcontextprotocol/sdk` server exposing 88 tools and 3 resources with Zod validation. The optional HTTP profile at `/mcp?profile=core` exposes 30 common tools plus two for discovering and running specialized operations.
   - `httpTransport.ts` — Streamable HTTP endpoint at `/mcp`.
   - `stdioEntry.ts` — Bundled to `dist/mcp-stdio.mjs`, forwarding calls over `/api/mcp-bridge/execute`.
   - `dsaBridgeHub.ts` — Multi-session WebSocket hub (`/ws/mcp`) keeping browser tabs and MCP clients synchronized.
3. **Whiteboard UI, Component Palette & Lesson Card (`codenora-app/src/dsa-mcp/`):** Reuses `array-cell.ts`, `pointer.ts`, and `design-tokens.ts` alongside `DsaComponentPalette.tsx` and `LearningSessionCard.tsx`.

---

## Development & Testing

```bash
yarn build:mcp                                  # Build dist/mcp-stdio.mjs
yarn test:typecheck                             # TypeScript typecheck across monorepo
yarn vitest run tests/mcp tests/shell tests/whiteboard  # Run MCP, shell & whiteboard tests
yarn build                                      # Build app + MCP STDIO bundle
```

> Legacy classroom/library routes remain isolated under `/classroom`, `/teacher`, and `/student` while the primary `/` experience focuses on the MCP-first DSA Notebook whiteboard.
