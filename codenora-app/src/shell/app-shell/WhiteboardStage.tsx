import React from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import { SharedWhiteboardCanvas } from "../../components/whiteboard/SharedWhiteboardCanvas";
import {
  WhiteboardPagesBar,
  type WhiteboardPageActions,
  type AddPageOptions,
} from "../../components/whiteboard/WhiteboardPagesBar";
import { UnifiedBottomDock } from "../../studio/UnifiedBottomDock";
import { UnifiedCornerControls } from "../../studio/UnifiedCornerControls";
import { UnifiedShapeStyleBar } from "../../studio/UnifiedShapeStyleBar";
import { UnifiedContextMenu } from "../../studio/UnifiedContextMenu";
import { UnifiedCommandPalette } from "../../studio/UnifiedCommandPalette";
import { UnifiedShortcutsModal } from "../../studio/UnifiedShortcutsModal";
import { DsaInlineValueEditOverlay } from "../../dsa-mcp/DsaInlineValueEditOverlay";
import {
  type NotebookPageRecord,
  type NotebookRecord,
  syncNotebookPages,
} from "../../platform/storage/notebookStore";
import type { DsaNotebookState } from "../../../../server/dsa/dsaStateModel";
import type { useDsaMcpBridge } from "../../dsa-mcp/useDsaMcpBridge";
import {
  DsaComponentPalette,
  DSA_COMPONENT_DRAG_MIME,
  type PaletteDragPayload,
} from "../../dsa-mcp/DsaComponentPalette";
import type { LessonLayout } from "../../notebook/lessonLayout";
import { DsaContextualToolbar } from "../../dsa-mcp/DsaContextualToolbar";
import { DsaDeveloperInspector } from "../../dsa-mcp/DsaDeveloperInspector";
import { DsaVariablePointerPanel } from "../../dsa-mcp/DsaVariablePointerPanel";
import { DsaNodePortOverlay } from "../../dsa-mcp/DsaNodePortOverlay";
import { DsaInlineTitleRenameOverlay } from "../../dsa-mcp/DsaInlineTitleRenameOverlay";
import { blockBounds, revealNotebookArea } from "../../notebook/notebookLayout";
import { NotebookCanvasLayer } from "../../notebook/NotebookCanvasLayer";
import { NotebookOutlineSidebar } from "../../notebook/NotebookOutlineSidebar";
import type {
  NotebookBlock,
  NotebookBlockKind,
  ProblemBlock,
} from "../../notebook/notebookTypes";
import { createNotebookBlock } from "../../notebook/notebookUtils";
import type { NotebookTemplateId } from "../../notebook/notebookTemplates";
import type { StudentPreferences } from "../../../../server/dsa/studentPreferences";
import { syncProblem } from "../../notebook/approaches";
import type { useWorkspaceTools } from "../../notebook/useWorkspaceTools";
import type { AppUserProfile } from "../types";
import type { StudioContextMenuState } from "./useAppShellStudioState";
import { buildContextMenuItems } from "./buildContextMenuItems";
import { buildCommandPaletteItems } from "./buildCommandPaletteItems";
import {
  WhiteboardTopPrompts,
  WhiteboardBottomPrompts,
} from "./WhiteboardFloatingPrompts";

export interface WhiteboardStageProps {
  activeNotebook: NotebookRecord;
  activeNotebookRef: React.MutableRefObject<NotebookRecord | null>;
  setActiveNotebook: React.Dispatch<React.SetStateAction<NotebookRecord | null>>;
  currentPage: NotebookPageRecord | undefined;
  activePageId: string;
  initialNotebookElements: readonly ExcalidrawElement[];
  preferences: StudentPreferences;
  effectiveUser: AppUserProfile | null;
  standaloneApi: ExcalidrawImperativeAPI | null;
  setStandaloneApi: React.Dispatch<React.SetStateAction<ExcalidrawImperativeAPI | null>>;
  appTheme: "light" | "dark";
  setAppTheme: React.Dispatch<React.SetStateAction<"light" | "dark">>;
  gridModeEnabled: boolean;
  setGridModeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  objectsSnapModeEnabled: boolean;
  setObjectsSnapModeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  activeCanvasTool: string;
  zoomPercent: number;
  selectedRawElements: readonly ExcalidrawElement[];
  contextMenuState: StudioContextMenuState;
  setContextMenuState: React.Dispatch<React.SetStateAction<StudioContextMenuState>>;
  isCommandPaletteOpen: boolean;
  setIsCommandPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isShortcutsOpen: boolean;
  setIsShortcutsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isPaletteOpen: boolean;
  setIsPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isVarPanelOpen: boolean;
  setIsVarPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isOutlineOpen: boolean;
  setIsOutlineOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isDevInspectorOpen: boolean;
  setIsDevInspectorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isPinnedProblemExpanded: boolean;
  setIsPinnedProblemExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  isLessonDismissed: boolean;
  setIsLessonDismissed: React.Dispatch<React.SetStateAction<boolean>>;
  lessonOffscreen: boolean;
  setIsMcpModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  codeRequest: number;
  hasCanvasContent: boolean;
  notebookBlocks: NotebookBlock[];
  pinnedProblem: ProblemBlock | null;
  writingId: string | undefined;
  setWritingId: React.Dispatch<React.SetStateAction<string | undefined>>;
  attached: boolean;
  layout: LessonLayout | undefined;
  lessonCard: React.ReactNode;
  hidingSolution: boolean;
  notice: ReturnType<typeof useDsaMcpBridge>["batchNotice"];
  insertComponent: ReturnType<typeof useDsaMcpBridge>["executeDsaAction"];
  dsaMcpStatus: ReturnType<typeof useDsaMcpBridge>;
  unifiedHistory: {
    canUndo: boolean;
    canRedo: boolean;
    undo: () => boolean;
    redo: () => boolean;
  };
  workspace: ReturnType<typeof useWorkspaceTools>;
  handleWhiteboardSceneChange: (elements: readonly any[]) => void;
  handleChangeNotebookBlocks: (nextBlocks: NotebookBlock[]) => void;
  handleInsertNotebookBlock: (
    kind: NotebookBlockKind,
    opts?: { preset?: string; dropClientPoint?: { clientX: number; clientY: number } },
  ) => void;
  handleInsertNotebookTemplate: (templateId: NotebookTemplateId) => void;
  handleFocusNotebookBlock: (block: NotebookBlock, area?: { x: number; y: number; width: number; height: number }) => void;
  handleNavigatePageLink: (pageName: string) => void;
  handleNavigateToBlock: (pageId: string, blockId: string) => void;
  handleShiftSectionRegion: (bounds: { x: number; y: number; width: number; height: number }, dx: number, dy: number) => void;
  handleReorderSection: (sectionId: string, direction: -1 | 1) => void;
  handleNotebookPagesChange: (pages: NotebookRecord["pages"], activePageId: string) => void;
  startWriting: () => void;
  pageActionsRef: React.RefObject<WhiteboardPageActions | null>;
  addPageRef: React.RefObject<((input?: DsaNotebookState | AddPageOptions) => void) | null>;
  switchPageRef: React.RefObject<((pageId: string) => void) | null>;
  doc: Document | undefined;
  win: Window | undefined;
}

export const WhiteboardStage: React.FC<WhiteboardStageProps> = ({
  activeNotebook,
  activeNotebookRef,
  setActiveNotebook,
  currentPage,
  activePageId,
  initialNotebookElements,
  preferences,
  effectiveUser,
  standaloneApi,
  setStandaloneApi,
  appTheme,
  setAppTheme,
  gridModeEnabled,
  setGridModeEnabled,
  objectsSnapModeEnabled,
  setObjectsSnapModeEnabled,
  activeCanvasTool,
  zoomPercent,
  selectedRawElements,
  contextMenuState,
  setContextMenuState,
  isCommandPaletteOpen,
  setIsCommandPaletteOpen,
  isShortcutsOpen,
  setIsShortcutsOpen,
  isPaletteOpen,
  setIsPaletteOpen,
  isVarPanelOpen,
  setIsVarPanelOpen,
  isOutlineOpen,
  setIsOutlineOpen,
  isDevInspectorOpen,
  setIsDevInspectorOpen,
  isPinnedProblemExpanded,
  setIsPinnedProblemExpanded,
  isLessonDismissed,
  setIsLessonDismissed,
  lessonOffscreen,
  setIsMcpModalOpen,
  codeRequest,
  hasCanvasContent,
  notebookBlocks,
  pinnedProblem,
  writingId,
  setWritingId,
  attached,
  layout,
  lessonCard,
  hidingSolution,
  notice,
  insertComponent,
  dsaMcpStatus,
  unifiedHistory,
  workspace,
  handleWhiteboardSceneChange,
  handleChangeNotebookBlocks,
  handleInsertNotebookBlock,
  handleInsertNotebookTemplate,
  handleFocusNotebookBlock,
  handleNavigatePageLink,
  handleNavigateToBlock,
  handleShiftSectionRegion,
  handleReorderSection,
  handleNotebookPagesChange,
  startWriting,
  pageActionsRef,
  addPageRef,
  switchPageRef,
  doc,
  win,
}) => (
                <div
                  data-testid="dsa-canvas-dropzone"
                  data-occupied={hasCanvasContent}
                  data-tools-open={isPaletteOpen || isVarPanelOpen}
                  data-contents-open={isOutlineOpen}
                  style={{ width: "100%", height: "100%", position: "relative" }}
                  onDragOver={(e) => {
                    if (
                      e.dataTransfer?.types &&
                      Array.from(e.dataTransfer.types).includes(
                        DSA_COMPONENT_DRAG_MIME,
                      )
                    ) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "copy";
                    }
                  }}
                  onDrop={(e) => {
                    const raw = e.dataTransfer?.getData(DSA_COMPONENT_DRAG_MIME);
                    if (!raw) return;
                    e.preventDefault();
                    try {
                      const payload = JSON.parse(raw) as PaletteDragPayload;
                      if (payload.notebookKind) {
                        handleInsertNotebookBlock(payload.notebookKind, {
                          preset: payload.notebookPreset,
                          dropClientPoint: { clientX: e.clientX, clientY: e.clientY },
                        });
                        return;
                      }
                      insertComponent(
                        payload.toolName,
                        payload.args,
                        { clientX: e.clientX, clientY: e.clientY },
                      );
                    } catch {
                      // Ignore invalid drag payload
                    }
                  }}
                >
                  <SharedWhiteboardCanvas
                    key={activeNotebook.id}
                    role="teacher"
                    mode="lecture"
                    headlessChrome={true}
                    theme={appTheme}
                    gridModeEnabled={gridModeEnabled}
                    objectsSnapModeEnabled={objectsSnapModeEnabled}
                    initialElements={initialNotebookElements}
                    onSceneChange={handleWhiteboardSceneChange}
                    onExcalidrawAPI={(api) => setStandaloneApi(api)}
                    onCanvasContextMenu={({ clientX, clientY, sceneX, sceneY, hitElement }) => {
                      setContextMenuState({
                        open: true,
                        clientX,
                        clientY,
                        sceneX,
                        sceneY,
                        hitElement: hitElement ?? null,
                      });
                      return true;
                    }}
                    canvasOverlay={
                      <NotebookCanvasLayer
                        preferredLanguage={preferences.preferredLanguage}
                        key={activePageId}
                        lessonCard={attached ? lessonCard : null}
                        writingId={writingId}
                        excalidrawAPI={standaloneApi}
                        blocks={notebookBlocks}
                        dsaState={dsaMcpStatus.dsaState}
                        learningSession={dsaMcpStatus.learningSession}
                        workspace={workspace}
                        pages={activeNotebook.pages.map(p=>p.id===activePageId?{...p,dsaState:dsaMcpStatus.dsaState??p.dsaState,learningSession:dsaMcpStatus.learningSession}:p)}
                        onChangeBlocks={handleChangeNotebookBlocks}
                        onExecuteDsaAction={dsaMcpStatus.executeDsaAction}
                        onNavigatePageLink={handleNavigatePageLink}
                        onNavigateLearning={dsaMcpStatus.navigateLearning}
                        onRecordCheckpoint={dsaMcpStatus.recordCheckpoint}
                        onUpdateCheckpointStep={dsaMcpStatus.updateCheckpointStep}
                        onShiftRegion={handleShiftSectionRegion}
                        onFocusBlock={handleFocusNotebookBlock}
                        onDoubleClickEmptyCanvas={(scenePt) => {
                          const current = activeNotebookRef.current;
                          const page =
                            current?.pages.find((p) => p.id === current.activePageId) ??
                            current?.pages[0];
                          const existingBlocks = page?.notebookBlocks ?? [];
                          const created = createNotebookBlock("richtext", {
                            x: Math.round(scenePt.x),
                            y: Math.round(scenePt.y - 12),
                            preset: "write",
                          });
                          if (created.kind === "richtext") created.content = "";
                          if (standaloneApi) revealNotebookArea(standaloneApi, {
                            ...blockBounds(created), y: created.y - 50, height: 164,
                          }, {outline: isOutlineOpen, panel: isPaletteOpen || isVarPanelOpen});
                          setWritingId(created.id);
                          handleChangeNotebookBlocks([...existingBlocks, created]);
                        }}
                        ownerDocument={doc}
                        ownerWindow={win}
                      />
                    }
                  />

                  {workspace.controls}

                  <WhiteboardTopPrompts
                    notice={notice}
                    workspaceRelated={Boolean(workspace.related)}
                    dsaMcpStatus={dsaMcpStatus}
                    pinnedProblem={pinnedProblem}
                    isPinnedProblemExpanded={isPinnedProblemExpanded}
                    setIsPinnedProblemExpanded={setIsPinnedProblemExpanded}
                    notebookBlocks={notebookBlocks}
                    handleChangeNotebookBlocks={handleChangeNotebookBlocks}
                    handleNavigatePageLink={handleNavigatePageLink}
                    activeNotebook={activeNotebook}
                  />

                  <NotebookOutlineSidebar
                    hideFloatingTrigger={true}
                    onOrganize={!workspace.related?workspace.organize:undefined}
                    isOpen={isOutlineOpen}
                    onToggleOpen={(open) => {
                      setIsOutlineOpen(open);
                      if (open && (win?.innerWidth ?? 1280) <= 980) {
                        setIsPaletteOpen(false);
                        setIsVarPanelOpen(false);
                      }
                    }}
                    notebookTitle={activeNotebook.title}
                    pages={activeNotebook.pages}
                    activePageId={activePageId}
                    blocks={notebookBlocks}
                    dsaState={dsaMcpStatus.dsaState}
                    onSelectPage={(pageId) => {
                      if ((win?.innerWidth ?? 1280) <= 980) setIsOutlineOpen(false);
                      switchPageRef.current?.(pageId);
                    }}
                    onRenamePage={(pageId, name) => pageActionsRef.current?.renamePage(pageId, name)}
                    onDuplicatePage={(pageId) => pageActionsRef.current?.duplicatePage(pageId)}
                    onDeletePage={(pageId) => pageActionsRef.current?.deletePage(pageId)}
                    onFocusStructure={(structureId) => {
                      if (!standaloneApi || standaloneApi.isDestroyed) return;
                      const els = standaloneApi
                        .getSceneElements()
                        .filter((el) => !el.isDeleted && el.customData?.dsaStructureId === structureId);
                      if (!els.length) return;
                      const minX = Math.min(...els.map((e) => e.x));
                      const minY = Math.min(...els.map((e) => e.y));
                      const maxX = Math.max(...els.map((e) => e.x + e.width));
                      const maxY = Math.max(...els.map((e) => e.y + e.height));
                      const sel: Record<string, true> = {};
                      els.forEach((e) => {
                        sel[e.id] = true;
                      });
                      standaloneApi.updateScene({ appState: { selectedElementIds: sel } });
                      revealNotebookArea(
                        standaloneApi,
                        { x: minX, y: minY, width: Math.max(40, maxX - minX), height: Math.max(40, maxY - minY) },
                        { force: true, outline: isOutlineOpen, panel: isPaletteOpen || isVarPanelOpen },
                      );
                      if ((win?.innerWidth ?? 1280) <= 980) setIsOutlineOpen(false);
                    }}
                    onAddPage={() => {
                      if ((win?.innerWidth ?? 1280) <= 980) setIsOutlineOpen(false);
                      addPageRef.current?.();
                    }}
                    onFocusBlock={handleFocusNotebookBlock}
                    onNavigateToBlock={handleNavigateToBlock}
                    onProblemStatus={(pageId,id,status)=>{
                      const current=activeNotebookRef.current;
                      if(!current) return;
                      const items=current.pages.find(p=>p.id===pageId)?.notebookBlocks;
                      if(!items) return;
                      const changed=items.map(b=>b.kind==="problem" && b.id===id ? {...b,status,updatedAt:Date.now()} : b);
                      if(pageId===current.activePageId) return handleChangeNotebookBlocks(changed);
                      const pages=syncProblem(current.pages.map(p=>p.id===pageId ? {...p,notebookBlocks:changed,updatedAt:Date.now()} : p),pageId);
                      activeNotebookRef.current={...current,pages};
                      setActiveNotebook(activeNotebookRef.current);
                      syncNotebookPages(current.id,pages,current.activePageId,win);
                    }}
                    onReorderSection={handleReorderSection}
                    ownerDocument={doc}
                  />

                  <DsaNodePortOverlay
                    excalidrawAPI={standaloneApi}
                    dsaState={dsaMcpStatus.dsaState}
                    onExecuteAction={dsaMcpStatus.executeDsaAction}
                    ownerWindow={win}
                  />

                  <DsaInlineTitleRenameOverlay
                    excalidrawAPI={standaloneApi}
                    dsaState={dsaMcpStatus.dsaState}
                    onExecuteAction={dsaMcpStatus.executeDsaAction}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />

                  <DsaInlineValueEditOverlay
                    excalidrawAPI={standaloneApi}
                    dsaState={dsaMcpStatus.dsaState}
                    onExecuteAction={dsaMcpStatus.executeDsaAction}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />

                  <DsaComponentPalette
                    hideFloatingTrigger={true}
                    isOpen={isPaletteOpen}
                    onToggleOpen={(open) => {
                      setIsPaletteOpen(open);
                      if (open) {
                        setIsVarPanelOpen(false);
                        setIsDevInspectorOpen(false);
                        if ((win?.innerWidth ?? 1280) <= 980) {
                          setIsOutlineOpen(false);
                        }
                      }
                    }}
                    dsaState={dsaMcpStatus.dsaState}
                    onExecuteAction={insertComponent}
                    onInsertNotebookBlock={handleInsertNotebookBlock}
                    onInsertNotebookTemplate={handleInsertNotebookTemplate}
                    ownerDocument={doc}
                  />

                  <DsaVariablePointerPanel
                    hideFloatingTrigger={true}
                    codeRequest={codeRequest}
                    isOpen={isVarPanelOpen}
                    onToggleOpen={(open) => {
                      setIsVarPanelOpen(open);
                      if (open) {
                        setIsPaletteOpen(false);
                        setIsDevInspectorOpen(false);
                        if ((win?.innerWidth ?? 1280) <= 980) {
                          setIsOutlineOpen(false);
                        }
                      }
                    }}
                    dsaState={dsaMcpStatus.dsaState}
                    learningSession={dsaMcpStatus.learningSession}
                    onExecuteAction={dsaMcpStatus.executeDsaAction}
                    onRestoreSnapshot={dsaMcpStatus.restoreDsaSnapshot}
                    onRecordStep={dsaMcpStatus.recordCheckpoint}
                    onNavigateLearning={dsaMcpStatus.navigateLearning}
                    onClearTimeline={dsaMcpStatus.clearTimeline}
                    ownerDocument={doc}
                  />

                  <DsaContextualToolbar
                    hideHistoryButtons={true}
                    topOffset={12}
                    dsaState={dsaMcpStatus.dsaState}
                    canUndo={unifiedHistory.canUndo}
                    canRedo={unifiedHistory.canRedo}
                    onExecuteAction={dsaMcpStatus.executeDsaAction}
                    onUndo={unifiedHistory.undo}
                    onRedo={unifiedHistory.redo}
                    rightPanelOpen={isVarPanelOpen || isPaletteOpen}
                    ownerDocument={doc}
                  />

                  <UnifiedShapeStyleBar
                    excalidrawAPI={standaloneApi}
                    selectedElements={selectedRawElements}
                    rightPanelOpen={isVarPanelOpen || isPaletteOpen}
                  />

                  <UnifiedBottomDock
                    excalidrawAPI={standaloneApi}
                    activeToolType={activeCanvasTool}
                    isPaletteOpen={isPaletteOpen}
                    isVarPanelOpen={isVarPanelOpen}
                    onTogglePalette={(open) => {
                      setIsPaletteOpen(open);
                      if (open) {
                        setIsVarPanelOpen(false);
                        setIsDevInspectorOpen(false);
                        if ((win?.innerWidth ?? 1280) <= 980) setIsOutlineOpen(false);
                      }
                    }}
                    onToggleVarPanel={(open) => {
                      setIsVarPanelOpen(open);
                      if (open) {
                        setIsPaletteOpen(false);
                        setIsDevInspectorOpen(false);
                        if ((win?.innerWidth ?? 1280) <= 980) setIsOutlineOpen(false);
                      }
                    }}
                    onStartWriting={startWriting}
                    onInsertSection={() => handleInsertNotebookBlock("section")}
                    onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />

                  <UnifiedCornerControls
                    canUndo={unifiedHistory.canUndo}
                    canRedo={unifiedHistory.canRedo}
                    onUndo={unifiedHistory.undo}
                    onRedo={unifiedHistory.redo}
                    pageIndex={Math.max(
                      0,
                      activeNotebook.pages.findIndex((p) => p.id === activePageId),
                    )}
                    pageCount={activeNotebook.pages.length}
                    activePageName={currentPage?.name || "Page 1"}
                    isOutlineOpen={isOutlineOpen}
                    onToggleOutline={() => {
                      setIsOutlineOpen((open) => {
                        const next = !open;
                        if (next && (win?.innerWidth ?? 1280) <= 980) {
                          setIsPaletteOpen(false);
                          setIsVarPanelOpen(false);
                        }
                        return next;
                      });
                    }}
                    zoomPercent={zoomPercent}
                    onZoomIn={() => {
                      if (!standaloneApi || standaloneApi.isDestroyed) return;
                      const z = Math.min(4, (standaloneApi.getAppState().zoom.value || 1) * 1.2);
                      standaloneApi.updateScene({ appState: { zoom: { value: z as any } } });
                    }}
                    onZoomOut={() => {
                      if (!standaloneApi || standaloneApi.isDestroyed) return;
                      const z = Math.max(0.2, (standaloneApi.getAppState().zoom.value || 1) / 1.2);
                      standaloneApi.updateScene({ appState: { zoom: { value: z as any } } });
                    }}
                    onResetZoom={() => {
                      if (!standaloneApi || standaloneApi.isDestroyed) return;
                      standaloneApi.updateScene({ appState: { zoom: { value: 1 as any } } });
                    }}
                    onFitToContent={() => {
                      if (!standaloneApi || standaloneApi.isDestroyed) return;
                      const boxes: Array<{ x: number; y: number; width: number; height: number }> = [];
                      for (const el of standaloneApi.getSceneElements()) {
                        if (!el.isDeleted) {
                          boxes.push({ x: el.x, y: el.y, width: el.width, height: el.height });
                        }
                      }
                      for (const b of notebookBlocks) {
                        boxes.push(blockBounds(b));
                      }
                      if (!boxes.length) {
                        standaloneApi.updateScene({
                          appState: { scrollX: 0, scrollY: 0, zoom: { value: 1 as any } },
                        });
                        return;
                      }
                      const minX = Math.min(...boxes.map((b) => b.x));
                      const minY = Math.min(...boxes.map((b) => b.y));
                      const maxX = Math.max(...boxes.map((b) => b.x + b.width));
                      const maxY = Math.max(...boxes.map((b) => b.y + b.height));
                      revealNotebookArea(
                        standaloneApi,
                        {
                          x: minX,
                          y: minY,
                          width: Math.max(80, maxX - minX),
                          height: Math.max(80, maxY - minY),
                        },
                        { force: true, outline: isOutlineOpen, panel: isPaletteOpen || isVarPanelOpen },
                      );
                    }}
                    onOpenShortcuts={() => setIsShortcutsOpen(true)}
                  />


                  <UnifiedContextMenu
                    open={contextMenuState.open}
                    clientX={contextMenuState.clientX}
                    clientY={contextMenuState.clientY}
                    onClose={() => setContextMenuState((s) => ({ ...s, open: false }))}
                    ownerDocument={doc}
                    ownerWindow={win}
                    items={buildContextMenuItems({
                      contextMenuState,
                      dsaMcpStatus,
                      standaloneApi,
                      handleInsertNotebookBlock,
                      insertComponent,
                      gridModeEnabled,
                      setGridModeEnabled,
                      appTheme,
                      setAppTheme,
                    })}
                  />

                  <UnifiedCommandPalette
                    isOpen={isCommandPaletteOpen}
                    onClose={() => setIsCommandPaletteOpen(false)}
                    ownerDocument={doc}
                    commands={buildCommandPaletteItems({
                      activeNotebook,
                      activePageId,
                      dsaMcpStatus,
                      standaloneApi,
                      insertComponent,
                      startWriting,
                      handleInsertNotebookBlock,
                      handleInsertNotebookTemplate,
                      switchPageRef,
                      isOutlineOpen,
                      isPaletteOpen,
                      isVarPanelOpen,
                      appTheme,
                      setAppTheme,
                      gridModeEnabled,
                      setGridModeEnabled,
                      objectsSnapModeEnabled,
                      setObjectsSnapModeEnabled,
                      setIsVarPanelOpen,
                      setIsOutlineOpen,
                      setIsPaletteOpen,
                      setIsShortcutsOpen,
                    })}
                  />

                  <UnifiedShortcutsModal
                    isOpen={isShortcutsOpen}
                    onClose={() => setIsShortcutsOpen(false)}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />

                  <DsaDeveloperInspector
                    isOpen={isDevInspectorOpen}
                    onClose={() => setIsDevInspectorOpen(false)}
                    status={dsaMcpStatus}
                  />

                  {/* Headless Whiteboard Pages State Manager (rendered inside Left Navigator) */}
                  <WhiteboardPagesBar
                    key={`pages-${activeNotebook.id}`}
                    headless={true}
                    pageActionsRef={pageActionsRef}
                    initialPageId={activePageId}
                    initialPages={activeNotebook.pages}
                    currentState={dsaMcpStatus.dsaState}
                    currentLearningSession={dsaMcpStatus.learningSession}
                    currentNotebookBlocks={notebookBlocks}
                    addPageRef={addPageRef}
                    switchPageRef={switchPageRef}
                    excalidrawAPI={standaloneApi}
                    lessonId={activeNotebook.id}
                    role={effectiveUser?.role === "student" ? "student" : "teacher"}
                    canEditPages={true}
                    onPagesChange={handleNotebookPagesChange}
                    ownerDocument={doc}
                    ownerWindow={win}
                  />

                  {!attached && lessonCard}


                  <WhiteboardBottomPrompts
                    workspaceRelated={Boolean(workspace.related)}
                    hidingSolution={hidingSolution}
                    dsaMcpStatus={dsaMcpStatus}
                    isLessonDismissed={isLessonDismissed}
                    setIsLessonDismissed={setIsLessonDismissed}
                    attached={attached}
                    lessonOffscreen={lessonOffscreen}
                    standaloneApi={standaloneApi}
                    layout={layout}
                    hasCanvasContent={hasCanvasContent}
                    isPaletteOpen={isPaletteOpen}
                    setIsPaletteOpen={setIsPaletteOpen}
                    isVarPanelOpen={isVarPanelOpen}
                    setIsVarPanelOpen={setIsVarPanelOpen}
                    setIsMcpModalOpen={setIsMcpModalOpen}
                  />
                </div>
);
