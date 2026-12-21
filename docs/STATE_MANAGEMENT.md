# UDVE State Management & Persistence

UDVE extends the existing single canonical engine [dsaStateModel.ts](../server/dsa/dsaStateModel.ts) rather than introducing a competing store.

## Canonical Shape

```typescript
interface DsaNotebookState {
  notebookId: string;
  pageId: string;
  version: number;
  updatedAt: number;
  structures: Record<string, DsaStructure>;   // Legacy arrays (preserved)
  pointers: Record<string, DsaPointer>;
  variables: Record<string, DsaVariable>;
  highlights: Record<string, DsaHighlight>;
  comparisons: DsaComparison[];
  userAnnotations: CanvasUserAnnotation[];
  selection: CanvasSelectionSummary;
  udve?: UdveCanvasState;                     // New universal slice
}
```

## Bidirectional Human ↔ AI Sync

1. Human drags, resizes, edits text, or deletes a UDVE component on Excalidraw.
2. [udveCanvasRenderer.ts](../codenora-app/src/dsa-mcp/udveCanvasRenderer.ts) (`detectUdveManualEdits`) emits a `UdveUserCanvasSyncPayload`.
3. [useDsaMcpBridge.ts](../codenora-app/src/dsa-mcp/useDsaMcpBridge.ts) applies it locally immediately and debounces (`160ms`) `user_canvas_sync` over `/ws/mcp`.
4. `DsaStateEngine.applyUserCanvasSync()` updates canonical state, increments `version`, stores layout overrides, and re-anchors connected relationships.
5. Antigravity inspects updated coordinates/values via `get_visualization_state` or `inspect_component`.

## Visualization Sessions & Undo/Redo

- Named visualization sessions (`manage_visualization_session`) support multiple saved states per notebook page (`create`, `init`, `save`, `restore`, `reset`, `list`, `close`).
- Local Undo/Redo (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Y`) snapshots the unified `DsaNotebookState` (up to 50 steps) and syncs restores over `/ws/mcp`.
- Browser notebook persistence (`notebookStore.ts`) and legacy SQLite classroom tables remain untouched and backward compatible.
