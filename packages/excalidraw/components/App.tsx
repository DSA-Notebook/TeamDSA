import throttle from "lodash.throttle";
import { nanoid } from "nanoid";
import React from "react";
import rough from "roughjs/bin/rough";

import { AppEventBus, debounce, deriveStylesPanelMode, Emitter, getDateTime, IMAGE_RENDER_TIMEOUT, SCROLL_TIMEOUT, THEME, updateActiveTool, viewportCoordsToSceneCoords } from "@excalidraw/common";
import { getInitializedImageElements, Scene, Store } from "@excalidraw/element";

import { createRedoAction, createUndoAction } from "../actions/actionHistory";
import { ActionManager } from "../actions/manager";
import { actions } from "../actions/register";
import { getDefaultAppState } from "../appState";
import Library from "../data/library";
import { EraserTrail } from "../eraser";
import { Fonts } from "../fonts";
import { History } from "../history";
import { t } from "../i18n";
import { LaserTrails } from "../laserTrails";
import { LassoTrail } from "../lasso";
import { withBatchedUpdates } from "../reactUtils";
import { Renderer } from "../scene/Renderer";
import type { textWysiwyg } from "../wysiwyg/textWysiwyg";

import { createTestHook, editorInterfaceContextInitialValue, editorLifecycleEventBehavior } from "./app-controllers/appContexts";
import { appSharedState, resetTapTwice } from "./app-controllers/appSharedState";
import { handleDelayedBindModeChangeImpl, handleSkipBindModeImpl, resetDelayedBindModeImpl } from "./app-controllers/bindingModeController";
import { disableEventImpl, emitUserFollowIntentImpl, focusContainerImpl, getEffectiveGridSizeImpl, getNameImpl, getTextCreationGridPointImpl, handleForcedToolChangeImpl, handleInteractionStateChangeImpl, handleNavigationModeKeyDownImpl, isActiveToolPointerCapturingImpl, isBrowserZoomEnabledImpl, isDefaultUIEnabledImpl, isEmbedsEnabledImpl, isInteractionEnabledImpl, isLinksEnabledImpl, isNavigationEnabledImpl, isSameForcedToolImpl, isToolLockedImpl, isToolSupportedImpl, isUIControlEnabledImpl, maybeHandlePageScrollKeyDownImpl, preventBrowserZoomKeyDownImpl, preventBrowserZoomWheelImpl, requestUnfollowImpl, revealIfHiddenImpl, setActiveToolImpl, setOpenDialogImpl, setToastImpl, terminateActiveInteractionImpl, toggleLockImpl, togglePenModeImpl, toggleSidebarImpl, updateCurrentCursorPositionImpl, updateEditorAtomImpl } from "./app-controllers/capabilitiesController";
import { addElementsFromMixedContentPasteImpl, addElementsFromPasteOrLibraryImpl, addTextFromPasteImpl, insertClipboardContentImpl, onCopyImpl, onCutImpl, pasteFromClipboardImpl } from "./app-controllers/clipboardController";
import { getCanvasOffsetsImpl, getFormFactorImpl, handleInteractiveCanvasRefImpl, onBlurImpl, onFullscreenChangeImpl, onResizeImpl, onScrollImpl, onUnloadImpl, onWindowMessageImpl, reconcileStylesPanelModeImpl, refreshEditorInterfaceImpl, refreshImpl, renderInteractiveSceneCallbackImpl, resetShouldCacheIgnoreZoomDebouncedImpl, setDesktopUIModeImpl, updateDOMRectImpl, updateLanguageImpl, watchStateImpl } from "./app-controllers/domAndInterfaceController";
import { createFrameElementOnPointerDownImpl, createGenericElementOnPointerDownImpl, getCurrentItemRoundnessImpl, getCurrentItemStrokeWidthImpl, handleFreeDrawElementOnPointerDownImpl, handleLinearElementOnPointerDownImpl, handleTextOnPointerDownImpl, insertEmbeddableElementImpl, insertIframeElementImpl, insertNewElementImpl, insertNewElementsImpl, newImagePlaceholderImpl } from "./app-controllers/elementCreationController";
import { cacheEmbeddableRefImpl, dismissLinearEditorImpl, getHTMLIFrameElementImpl, handleIframeLikeCenterClickImpl, handleIframeLikeElementHoverImpl, isIframeLikeElementCenterImpl, isIframeLikeInteractiveImpl, onIframeSrcCopyImpl, onMagicFrameGenerateImpl, onMagicframeToolSelectImpl, openEyeDropperImpl, setPluginsImpl, updateEmbeddablesImpl, updateEmbedValidationStatusImpl, updateMagicGenerationImpl } from "./app-controllers/embeddableAndMagicController";
import { addFilesImpl, addMissingFilesImpl, addNewImagesToImageCacheImpl, clearImageShapeCacheImpl, getImageNaturalDimensionsImpl, getLatestInitializedImageElementImpl, handleAppOnDropImpl, initializeImageImpl, insertImagesImpl, loadFileToCanvasImpl, onImageToolbarButtonClickImpl, restoreFileFromShareImpl, scheduleImageRefreshImpl, updateImageCacheImpl } from "./app-controllers/filesLibraryController";
import { onKeyDownImpl, onKeyUpImpl } from "./app-controllers/keyboardController";
import { addEventListenersImpl, componentDidMountImpl, componentDidUpdateImpl, componentWillUnmountImpl, createExcalidrawAPIImpl, removeEventListenersImpl } from "./app-controllers/lifecycleController";
import { handleCanvasPointerDownImpl, handleCanvasPointerUpImpl, handleDraggingScrollBarImpl, initialPointerDownStateImpl, maybeCacheReferenceSnapPointsImpl, maybeCacheVisibleGapsImpl, onKeyDownFromPointerDownHandlerImpl, onKeyUpFromPointerDownHandlerImpl, removePointerImpl, savePointerImpl, updateGestureOnPointerDownImpl } from "./app-controllers/pointerDownController";
import { applyElementLinkHoverAffordanceImpl, getContextMenuItemsImpl, getElementLinkAtPositionImpl, getTopLayerFrameAtSceneCoordsImpl, handleCanvasClickImpl, handleCanvasContextMenuImpl, handleCanvasDoubleClickImpl, handleElementLinkClickImpl, handleInteractiveContentPointerMoveImpl, handleInteractiveContentPointerUpImpl, handleTouchMoveImpl, isDoubleClickImpl, isTouchScreenMultiTouchGestureImpl, maybeCleanupAfterMissingPointerUpImpl, maybeHandleElementLinkClickImpl, maybeOpenContextMenuAfterPointerDownOnTouchDevicesImpl, maybeUpdateFrameToHighlightOnPointerMoveImpl, onTouchEndImpl, onTouchStartImpl, resetContextMenuTimerImpl, shouldHandleBrowserCanvasDoubleClickImpl, updateFrameToHighlightImpl } from "./app-controllers/pointerInteractionController";
import { handleCanvasPointerMoveImpl, handleEraserImpl, handleHoverSelectedLinearElementImpl, handlePointerMoveOverScrollbarsImpl } from "./app-controllers/pointerMoveController";
import { onPointerMoveFromPointerDownHandlerImpl } from "./app-controllers/pointerMoveFromDownController";
import { eraseElementsImpl, onPointerUpFromPointerDownHandlerImpl, restoreReadyToEraseElementsImpl } from "./app-controllers/pointerUpController";
import { renderApp } from "./app-controllers/renderHelpers";
import { getFrameNameDOMIdImpl, renderEmbeddablesImpl, renderFrameNamesImpl, resetEditingFrameImpl, toggleOverscrollBehaviorImpl } from "./app-controllers/renderOverlaysController";
import { applyDeltasImpl, getSceneElementsImpl, getSceneElementsIncludingDeletedImpl, getSceneElementsMapIncludingDeletedImpl, initializeSceneImpl, mutateElementImpl, onExportImageImpl, onInsertElementsImpl, redoCanvasHistoryImpl, resetHistoryImpl, resetSceneImpl, resetStoreImpl, scheduleCaptureImpl, setAppStateImpl, syncActionResultImpl, triggerRenderImpl, undoCanvasHistoryImpl, updateFrameRenderingImpl, updateSceneImpl } from "./app-controllers/sceneHistoryController";
import { clearSelectionIfNotUsingSelectionImpl, clearSelectionImpl, handleSelectionOnPointerDownImpl, isASelectedElementImpl, isHittingCommonBoundingBoxOfSelectedElementsImpl, maybeDragNewGenericElementImpl, maybeHandleCropImpl, maybeHandleResizeImpl } from "./app-controllers/selectionDragController";
import { deselectElementsImpl, finishImageCroppingImpl, getElementAtPositionImpl, getElementHitThresholdImpl, getElementsAtPositionImpl, getSelectedTextEditingContainerAtPositionImpl, getSelectedTextElementImpl, getTextBindableContainerAtPositionImpl, getTextElementAtPositionImpl, getTextWysiwygSnappedToCenterPositionImpl, handleTextAutoResizeHandlePointerDownImpl, handleTextWysiwygImpl, hitElementImpl, isEditingTextContentImpl, isHittingTextAutoResizeHandleImpl, startImageCroppingImpl, startTextEditingImpl } from "./app-controllers/textAndHitTestController";
import { handleCanvasPanUsingWheelOrSpaceDragImpl, handleWheelImpl, onGestureChangeImpl, onGestureEndImpl, onGestureStartImpl, updateMultiTouchGestureImpl } from "./app-controllers/viewportController";
import { AppArrowText } from "./App.arrowText";
import { AppBucketFill } from "./App.bucketFill";
import { AppCursor } from "./App.cursor";
import { AppDrawShape } from "./App.drawshape";
import { AppFlowchart } from "./App.flowchart";
import { AppViewport } from "./App.viewport";
import { AppStateObserver } from "./AppStateObserver";
import { CursorHints } from "./CursorHint";

import type { ActionResult } from "../actions/types";
import type { ClipboardData, ParsedDataTransferFile, PastedMixedContent } from "../clipboard";
import type { ExportedElements } from "../data";
import type { WritableAtom } from "../editor-jotai";
import type { RenderInteractiveSceneCallback } from "../scene/types";
import type { AppClassProperties, AppProps, AppState, BinaryFileData, BinaryFiles, ElementsPendingErasure, EmbedsValidationStatus, ExcalidrawImperativeAPI, ExcalidrawImperativeAPIEventMap, FrameNameBoundsCache, GenerateDiagramToCode, GestureEvent, KeyboardModifiersObject, LibraryItems, OnUserFollowedPayload, PointerDownState, SceneData, SidebarName, SidebarTabName, ToolType, UIConfig } from "../types";
import type { SetViewportOptions } from "../viewport";
import type { AppControllerCtx } from "./app-controllers/appControllerCtx";
import type { OnStateChange } from "./AppStateObserver";
import type { ContextMenuItems } from "./ContextMenu";
import type { EditorInterface, EXPORT_IMAGE_TYPES, StylesPanelMode } from "@excalidraw/common";
import type { Mutable } from "@excalidraw/common/utility-types";
import type { ApplyToOptions, ArrowEndpoint, ElementUpdate, LinearElementEditor, StoreDelta } from "@excalidraw/element";
import type { ExcalidrawArrowElement, ExcalidrawElement, ExcalidrawEmbeddableElement, ExcalidrawFrameLikeElement, ExcalidrawFreeDrawElement, ExcalidrawGenericElement, ExcalidrawIframeElement, ExcalidrawIframeLikeElement, ExcalidrawImageElement, ExcalidrawLinearElement, ExcalidrawMagicFrameElement, ExcalidrawTextContainer, ExcalidrawTextElement, FileId, InitializedExcalidrawImageElement, MagicGenerationData, NonDeleted, NonDeletedExcalidrawElement, SceneElementsMap } from "@excalidraw/element/types";
import type { RoughCanvas } from "roughjs/bin/canvas";

export {
  ExcalidrawContainerContext,
  ExcalidrawAPIContext,
  ExcalidrawAPISetContext,
  useApp,
  useAppProps,
  useEditorInterface,
  useStylesPanelMode,
  useExcalidrawContainer,
  useExcalidrawElements,
  useExcalidrawAppState,
  useExcalidrawSetAppState,
  useExcalidrawActionManager,
  useExcalidrawAPI,
  createTestHook,
} from "./app-controllers/appContexts";

class App extends React.Component<AppProps, AppState> {
canvas: AppClassProperties["canvas"];
interactiveCanvas: AppClassProperties["interactiveCanvas"] = null;
public sessionExportThemeOverride: AppState["theme"] | undefined;
rc: RoughCanvas;
unmounted: boolean = false;
actionManager: ActionManager;
editorInterface: EditorInterface = editorInterfaceContextInitialValue;
private stylesPanelMode: StylesPanelMode = deriveStylesPanelMode(
    editorInterfaceContextInitialValue,
  );
private excalidrawContainerRef = React.createRef<HTMLDivElement>();
public get ownerDocument(): Document {
    return (
      this.props.ownerDocument ??
      this.excalidrawContainerRef.current?.ownerDocument ??
      document
    );
  }
public get ownerWindow(): Window & typeof globalThis {
    return (this.ownerDocument.defaultView ?? window) as Window &
      typeof globalThis;
  }
public scene: Scene;
public fonts: Fonts;
public renderer: Renderer;
public visibleElements: readonly NonDeletedExcalidrawElement[];
private hasRenderableElements: boolean = false;
private resizeObserver: ResizeObserver | undefined;
public library: AppClassProperties["library"];
public libraryItemsFromStorage: LibraryItems | undefined;
public id: string;
private store: Store;
private history: History;
public excalidrawContainerValue: {
    container: HTMLDivElement | null;
    id: string;
  };
public files: BinaryFiles = {};
public imageCache: AppClassProperties["imageCache"] = new Map();
private iFrameRefs = new Map<ExcalidrawElement["id"], HTMLIFrameElement>();
private embedsValidationStatus: EmbedsValidationStatus = new Map();
private initializedEmbeds = new Set<ExcalidrawIframeLikeElement["id"]>();
private elementsPendingErasure: ElementsPendingErasure = new Set();
private _initialized = false;
private readonly editorLifecycleEvents = new AppEventBus<
    ExcalidrawImperativeAPIEventMap,
    typeof editorLifecycleEventBehavior
  >(editorLifecycleEventBehavior);
public onEvent = this.editorLifecycleEvents.on.bind(
    this.editorLifecycleEvents,
  ) as AppEventBus<
    ExcalidrawImperativeAPIEventMap,
    typeof editorLifecycleEventBehavior
  >["on"];
private appStateObserver = new AppStateObserver(() => this.state);
public onStateChange: OnStateChange = this.appStateObserver.onStateChange;
public bucketFill: AppBucketFill = new AppBucketFill(this);
public flowchart: AppFlowchart = new AppFlowchart(this);
public cursor: AppCursor = new AppCursor(this);
public arrowText: AppArrowText = new AppArrowText(this);
public viewport: AppViewport = new AppViewport(this, {
    getContainer: () => this.excalidrawContainerRef.current,
    getStylesPanelMode: () => this.stylesPanelMode,
    isGestureActive: () => appSharedState.gesture.pointers.size >= 2 || appSharedState.isPanning,
  });
bindModeHandler: ReturnType<typeof setTimeout> | null = null;
private textWysiwygSubmitHandler: ReturnType<typeof textWysiwyg> | null =
    null;
hitLinkElement?: NonDeletedExcalidrawElement;
lastPointerDownEvent: React.PointerEvent<HTMLElement> | null = null;
lastPointerUpEvent: React.PointerEvent<HTMLElement> | PointerEvent | null =
    null;
lastPointerUpIsDoubleClick: boolean = false;
lastPointerMoveEvent: PointerEvent | null = null;
lastPointerMoveCoords: { x: number; y: number } | null = null;
private lastCompletedCanvasClicks: { x: number; y: number }[] = [];
previousPointerMoveCoords: { x: number; y: number } | null = null;
drawShape = new AppDrawShape(this);
laserTrails = new LaserTrails(this);
eraserTrail = new EraserTrail(this);
lassoTrail = new LassoTrail(this);
cursorHints = new CursorHints(this);
onChangeEmitter = new Emitter<
    [
      elements: readonly ExcalidrawElement[],
      appState: AppState,
      files: BinaryFiles,
    ]
  >();
onPointerDownEmitter = new Emitter<
    [
      activeTool: AppState["activeTool"],
      pointerDownState: PointerDownState,
      event: React.PointerEvent<HTMLElement>,
    ]
  >();
onPointerUpEmitter = new Emitter<
    [
      activeTool: AppState["activeTool"],
      pointerDownState: PointerDownState,
      event: PointerEvent,
    ]
  >();
onUserFollowEmitter = new Emitter<[payload: OnUserFollowedPayload]>();
onScrollChangeEmitter = new Emitter<
    [scrollX: number, scrollY: number, zoom: AppState["zoom"]]
  >();
missingPointerEventCleanupEmitter = new Emitter<
    [event: PointerEvent | null]
  >();
onRemoveEventListenersEmitter = new Emitter<[]>();
api: ExcalidrawImperativeAPI;
  private createExcalidrawAPI(): ExcalidrawImperativeAPI { return createExcalidrawAPIImpl.call(this as unknown as AppControllerCtx); }
constructor(props: AppProps) {
    super(props);
    const defaultAppState = getDefaultAppState();
    const {
      viewModeEnabled = false,
      zenModeEnabled = false,
      gridModeEnabled = false,
      objectsSnapModeEnabled = false,
      theme = defaultAppState.theme,
      name = `${t("labels.untitled")}-${getDateTime()}`,
    } = props;

    // seed the host-forced tool so the first render already has it
    // (`handleForcedToolChange` keeps it in sync from then on)
    let forcedActiveTool: AppState["activeTool"] | null = null;
    if (props.activeTool) {
      if ((props.activeTool.type as string) === "image") {
        console.warn(`"image" tool cannot be forced via "props.activeTool"`);
      } else if (!this.isToolSupported(props.activeTool.type, props)) {
        console.warn(
          `"${props.activeTool.type}" tool ("props.activeTool") cannot be activated — disabled via "UIOptions.tools", or not enabled while non-interactive (see "interaction.enabled.tools")`,
        );
      } else {
        forcedActiveTool = updateActiveTool(defaultAppState, props.activeTool);
      }
    }

    this.state = {
      ...defaultAppState,
      theme,
      exportWithDarkMode: theme === THEME.DARK,
      isLoading: true,
      ...this.getCanvasOffsets(),
      // non-interactive editor implies view mode so that all edit-mode
      // gates apply
      viewModeEnabled: this.isInteractionEnabled(props)
        ? viewModeEnabled
        : true,
      activeTool: forcedActiveTool ?? defaultAppState.activeTool,
      zenModeEnabled,
      objectsSnapModeEnabled,
      gridModeEnabled: gridModeEnabled ?? defaultAppState.gridModeEnabled,
      name,
      width: this.ownerWindow.innerWidth,
      height: this.ownerWindow.innerHeight,
    };

    this.refreshEditorInterface();
    this.stylesPanelMode = deriveStylesPanelMode(this.editorInterface);

    this.id = nanoid();
    this.library = new Library(this);
    this.actionManager = new ActionManager(
      this.syncActionResult,
      () => this.state,
      () => this.scene.getElementsIncludingDeleted(),
      this,
    );
    this.scene = new Scene();

    this.canvas = this.ownerDocument.createElement("canvas");
    this.rc = rough.canvas(this.canvas);
    this.renderer = new Renderer(this.scene);
    this.visibleElements = [];

    this.store = new Store(this);
    this.history = new History(this.store);

    this.excalidrawContainerValue = {
      container: this.excalidrawContainerRef.current,
      id: this.id,
    };

    this.fonts = new Fonts(this.scene, this.ownerDocument);
    this.history = new History(this.store);

    this.actionManager.registerAll(actions);
    this.actionManager.registerAction(createUndoAction(this.history));
    this.actionManager.registerAction(createRedoAction(this.history));

    // in case internal editor APIs call this early, otherwise we need
    // to construct this in componentDidMount because componentWillUnmount
    // will invalidate it (so in StrictMode, doing this in constructor alone
    // would be a problem)
    this.api = this.createExcalidrawAPI();
  }
  public isInteractionEnabled(props: Pick<AppProps, "interaction"> = this.props): boolean { return isInteractionEnabledImpl.call(this as unknown as AppControllerCtx, props); }
  public isLinksEnabled(props: Pick<AppProps, "interaction"> = this.props): boolean { return isLinksEnabledImpl.call(this as unknown as AppControllerCtx, props); }
  public isNavigationEnabled(props: Pick<AppProps, "interaction"> = this.props): boolean { return isNavigationEnabledImpl.call(this as unknown as AppControllerCtx, props); }
  public isEmbedsEnabled(props: Pick<AppProps, "interaction"> = this.props): boolean { return isEmbedsEnabledImpl.call(this as unknown as AppControllerCtx, props); }
  public isBrowserZoomEnabled(props: Pick<AppProps, "interaction"> = this.props): boolean { return isBrowserZoomEnabledImpl.call(this as unknown as AppControllerCtx, props); }
  public isToolSupported = <T extends ToolType | "custom">(tool: T, props: Pick<AppProps, "interaction" | "UIOptions"> = this.props): boolean => isToolSupportedImpl.call(this as unknown as AppControllerCtx, tool, props);
  public isToolLocked(): boolean { return isToolLockedImpl.call(this as unknown as AppControllerCtx); }
  public isActiveToolPointerCapturing(): boolean { return isActiveToolPointerCapturingImpl.call(this as unknown as AppControllerCtx); }
  public isDefaultUIEnabled(props: Pick<AppProps, "ui"> = this.props): boolean { return isDefaultUIEnabledImpl.call(this as unknown as AppControllerCtx, props); }
  public isUIControlEnabled(control: keyof UIConfig["enabled"], props: Pick<AppProps, "ui"> = this.props): boolean { return isUIControlEnabledImpl.call(this as unknown as AppControllerCtx, control, props); }
  updateEditorAtom = <Value, Args extends unknown[], Result>(atom: WritableAtom<Value, Args, Result>, ...args: Args): Result => updateEditorAtomImpl.call(this as unknown as AppControllerCtx, atom as any, ...args) as Result;
  private onWindowMessage = (event: MessageEvent) => onWindowMessageImpl.call(this as unknown as AppControllerCtx, event);
  private handleSkipBindMode() { return handleSkipBindModeImpl.call(this as unknown as AppControllerCtx); }
  private resetDelayedBindMode() { return resetDelayedBindModeImpl.call(this as unknown as AppControllerCtx); }
private previousHoveredBindableElement: NonDeletedExcalidrawElement | null =
    null;
  private handleDelayedBindModeChange(arrow: ExcalidrawArrowElement, hoveredElement: NonDeletedExcalidrawElement | null) { return handleDelayedBindModeChangeImpl.call(this as unknown as AppControllerCtx, arrow, hoveredElement); }
  private cacheEmbeddableRef(element: ExcalidrawIframeLikeElement, ref: HTMLIFrameElement | null) { return cacheEmbeddableRefImpl.call(this as unknown as AppControllerCtx, element, ref); }
  public getEffectiveGridSize = () => getEffectiveGridSizeImpl.call(this as unknown as AppControllerCtx);
  private getTextCreationGridPoint = (x: number, y: number) => getTextCreationGridPointImpl.call(this as unknown as AppControllerCtx, x, y);
  private getHTMLIFrameElement(element: ExcalidrawIframeLikeElement): HTMLIFrameElement | undefined { return getHTMLIFrameElementImpl.call(this as unknown as AppControllerCtx, element); }
  private isIframeLikeInteractive(element: ExcalidrawElement): boolean { return isIframeLikeInteractiveImpl.call(this as unknown as AppControllerCtx, element); }
  private handleIframeLikeElementHover = (arg0: {
    hitElement: NonDeleted<ExcalidrawElement> | null;
    scenePointer: { x: number; y: number };
    moveEvent: React.PointerEvent<HTMLCanvasElement>;
  }): boolean => handleIframeLikeElementHoverImpl.call(this as unknown as AppControllerCtx, arg0);
  private handleIframeLikeCenterClick(): boolean { return handleIframeLikeCenterClickImpl.call(this as unknown as AppControllerCtx); }
  private isDoubleClick = (lastPointerEvent:
      | PointerEvent
      | React.PointerEvent<HTMLElement>
      | undefined
      | null, currentPointerEvent: PointerEvent | React.PointerEvent<HTMLElement>) => isDoubleClickImpl.call(this as unknown as AppControllerCtx, lastPointerEvent, currentPointerEvent);
  private isIframeLikeElementCenter(el: ExcalidrawIframeLikeElement | null, event: React.PointerEvent<HTMLElement> | PointerEvent, sceneX: number, sceneY: number) { return isIframeLikeElementCenterImpl.call(this as unknown as AppControllerCtx, el, event, sceneX, sceneY); }
  private updateEmbedValidationStatus = (element: ExcalidrawEmbeddableElement, status: boolean) => updateEmbedValidationStatusImpl.call(this as unknown as AppControllerCtx, element, status);
  private updateEmbeddables = () => updateEmbeddablesImpl.call(this as unknown as AppControllerCtx);
  private renderEmbeddables() { return renderEmbeddablesImpl.call(this as unknown as AppControllerCtx); }
  private getFrameNameDOMId = (frameElement: ExcalidrawElement) => getFrameNameDOMIdImpl.call(this as unknown as AppControllerCtx, frameElement);
frameNameBoundsCache: FrameNameBoundsCache = {
    get: (frameElement) => {
      let bounds = this.frameNameBoundsCache._cache.get(frameElement.id);
      if (
        !bounds ||
        bounds.zoom !== this.state.zoom.value ||
        bounds.versionNonce !== frameElement.versionNonce
      ) {
        const frameNameDiv = this.ownerDocument.getElementById(
          this.getFrameNameDOMId(frameElement),
        );

        if (frameNameDiv) {
          const box = frameNameDiv.getBoundingClientRect();
          const boxSceneTopLeft = viewportCoordsToSceneCoords(
            { clientX: box.x, clientY: box.y },
            this.state,
          );
          const boxSceneBottomRight = viewportCoordsToSceneCoords(
            { clientX: box.right, clientY: box.bottom },
            this.state,
          );

          bounds = {
            x: boxSceneTopLeft.x,
            y: boxSceneTopLeft.y,
            width: boxSceneBottomRight.x - boxSceneTopLeft.x,
            height: boxSceneBottomRight.y - boxSceneTopLeft.y,
            zoom: this.state.zoom.value,
            versionNonce: frameElement.versionNonce,
          };

          this.frameNameBoundsCache._cache.set(frameElement.id, bounds);

          return bounds;
        }
        return null;
      }

      return bounds;
    },
    /**
     * @private
     */
    _cache: new Map(),
  };
  private resetEditingFrame = (frame: ExcalidrawFrameLikeElement | null) => resetEditingFrameImpl.call(this as unknown as AppControllerCtx, frame);
  private renderFrameNames = () => renderFrameNamesImpl.call(this as unknown as AppControllerCtx);
  private toggleOverscrollBehavior = (event: React.PointerEvent) => toggleOverscrollBehaviorImpl.call(this as unknown as AppControllerCtx, event);
  public render() { return renderApp.call(this as unknown as AppControllerCtx); }
  public focusContainer: AppClassProperties["focusContainer"] = () => focusContainerImpl.call(this as unknown as AppControllerCtx);
  public getSceneElementsIncludingDeleted = () => getSceneElementsIncludingDeletedImpl.call(this as unknown as AppControllerCtx);
  public getSceneElementsMapIncludingDeleted = () => getSceneElementsMapIncludingDeletedImpl.call(this as unknown as AppControllerCtx);
  public getSceneElements = () => getSceneElementsImpl.call(this as unknown as AppControllerCtx);
  public onInsertElements = (elements: readonly ExcalidrawElement[]) => onInsertElementsImpl.call(this as unknown as AppControllerCtx, elements);
  public onExportImage = (type: keyof typeof EXPORT_IMAGE_TYPES, elements: ExportedElements, opts: { exportingFrame: NonDeleted<ExcalidrawFrameLikeElement> | null }) => onExportImageImpl.call(this as unknown as AppControllerCtx, type, elements, opts);
private magicGenerations = new Map<
    ExcalidrawIframeElement["id"],
    MagicGenerationData
  >();
  private updateMagicGeneration = (arg0: {
    frameElement: ExcalidrawIframeElement;
    data: MagicGenerationData;
  }) => updateMagicGenerationImpl.call(this as unknown as AppControllerCtx, arg0);
public plugins: {
    diagramToCode?: {
      generate: GenerateDiagramToCode;
    };
  } = {};
  public setPlugins(plugins: Partial<App["plugins"]>) { return setPluginsImpl.call(this as unknown as AppControllerCtx, plugins); }
  private async onMagicFrameGenerate(magicFrame: Readonly<NonDeleted<ExcalidrawMagicFrameElement>>, source: "button" | "upstream") { return onMagicFrameGenerateImpl.call(this as unknown as AppControllerCtx, magicFrame, source); }
  private onIframeSrcCopy(element: ExcalidrawIframeElement) { return onIframeSrcCopyImpl.call(this as unknown as AppControllerCtx, element); }
  public onMagicframeToolSelect = () => onMagicframeToolSelectImpl.call(this as unknown as AppControllerCtx);
  private openEyeDropper = (arg0: { type: "stroke" | "background" }) => openEyeDropperImpl.call(this as unknown as AppControllerCtx, arg0);
  public dismissLinearEditor = () => dismissLinearEditorImpl.call(this as unknown as AppControllerCtx);
  public syncActionResult = withBatchedUpdates((actionResult: ActionResult) => syncActionResultImpl.call(this as unknown as AppControllerCtx, actionResult));
  public scheduleCapture = () => scheduleCaptureImpl.call(this as unknown as AppControllerCtx);
  private onBlur = withBatchedUpdates(() => onBlurImpl.call(this as unknown as AppControllerCtx));
  private onUnload = () => onUnloadImpl.call(this as unknown as AppControllerCtx);
  private disableEvent: EventListener = (event) => disableEventImpl.call(this as unknown as AppControllerCtx, event);
  private preventBrowserZoomWheel = (event: WheelEvent) => preventBrowserZoomWheelImpl.call(this as unknown as AppControllerCtx, event);
  private handleNavigationModeKeyDown = (event: KeyboardEvent) => handleNavigationModeKeyDownImpl.call(this as unknown as AppControllerCtx, event);
  private maybeHandlePageScrollKeyDown = (event: KeyboardEvent | React.KeyboardEvent): boolean => maybeHandlePageScrollKeyDownImpl.call(this as unknown as AppControllerCtx, event);
  private preventBrowserZoomKeyDown = (event: KeyboardEvent) => preventBrowserZoomKeyDownImpl.call(this as unknown as AppControllerCtx, event);
  private terminateActiveInteraction = () => terminateActiveInteractionImpl.call(this as unknown as AppControllerCtx);
  private handleInteractionStateChange = (prevProps: AppProps, prevState: AppState) => handleInteractionStateChangeImpl.call(this as unknown as AppControllerCtx, prevProps, prevState);
  private isSameForcedTool = (a: { type: string; customType?: string | null } | null | undefined, b: { type: string; customType?: string | null } | null | undefined) => isSameForcedToolImpl.call(this as unknown as AppControllerCtx, a, b);
  private handleForcedToolChange = (prevProps: AppProps, prevState: AppState) => handleForcedToolChangeImpl.call(this as unknown as AppControllerCtx, prevProps, prevState);
  private resetHistory = () => resetHistoryImpl.call(this as unknown as AppControllerCtx);
  private undoCanvasHistory = (): boolean => undoCanvasHistoryImpl.call(this as unknown as AppControllerCtx);
  private redoCanvasHistory = (): boolean => redoCanvasHistoryImpl.call(this as unknown as AppControllerCtx);
  private resetStore = () => resetStoreImpl.call(this as unknown as AppControllerCtx);
  private resetScene = withBatchedUpdates((opts?: { resetLoadingState: boolean }) => resetSceneImpl.call(this as unknown as AppControllerCtx, opts));
  private initializeScene = () => initializeSceneImpl.call(this as unknown as AppControllerCtx);
  private getFormFactor = (editorWidth: number, editorHeight: number) => getFormFactorImpl.call(this as unknown as AppControllerCtx, editorWidth, editorHeight);
  public refreshEditorInterface = () => refreshEditorInterfaceImpl.call(this as unknown as AppControllerCtx);
  private reconcileStylesPanelMode = (nextEditorInterface: EditorInterface) => reconcileStylesPanelModeImpl.call(this as unknown as AppControllerCtx, nextEditorInterface);
  private setDesktopUIMode = (mode: EditorInterface["desktopUIMode"]) => setDesktopUIModeImpl.call(this as unknown as AppControllerCtx, mode);
  private clearImageShapeCache(filesMap?: BinaryFiles) { return clearImageShapeCacheImpl.call(this as unknown as AppControllerCtx, filesMap); }
  public async componentDidMount() { return componentDidMountImpl.call(this as unknown as AppControllerCtx); }
  public componentWillUnmount() { return componentWillUnmountImpl.call(this as unknown as AppControllerCtx); }
  private onResize = withBatchedUpdates(() => onResizeImpl.call(this as unknown as AppControllerCtx));
  private onFullscreenChange = () => onFullscreenChangeImpl.call(this as unknown as AppControllerCtx);
  private removeEventListeners() { return removeEventListenersImpl.call(this as unknown as AppControllerCtx); }
  private addEventListeners() { return addEventListenersImpl.call(this as unknown as AppControllerCtx); }
  componentDidUpdate(prevProps: AppProps, prevState: AppState) { return componentDidUpdateImpl.call(this as unknown as AppControllerCtx, prevProps, prevState); }
  private renderInteractiveSceneCallback = (arg0: RenderInteractiveSceneCallback) => renderInteractiveSceneCallbackImpl.call(this as unknown as AppControllerCtx, arg0);
  private onScroll = debounce(() => onScrollImpl.call(this as unknown as AppControllerCtx), SCROLL_TIMEOUT);
  private onCut = withBatchedUpdates((event: ClipboardEvent) => onCutImpl.call(this as unknown as AppControllerCtx, event));
  private onCopy = withBatchedUpdates((event: ClipboardEvent) => onCopyImpl.call(this as unknown as AppControllerCtx, event));
  private static resetTapTwice() { resetTapTwice(); }
  private onTouchStart = (event: TouchEvent) => onTouchStartImpl.call(this as unknown as AppControllerCtx, event);
  private onTouchEnd = (event: TouchEvent) => onTouchEndImpl.call(this as unknown as AppControllerCtx, event);
  private async insertClipboardContent(data: ClipboardData, dataTransferFiles: ParsedDataTransferFile[], isPlainPaste: boolean) { return insertClipboardContentImpl.call(this as unknown as AppControllerCtx, data, dataTransferFiles, isPlainPaste); }
  public pasteFromClipboard = withBatchedUpdates((event: ClipboardEvent) => pasteFromClipboardImpl.call(this as unknown as AppControllerCtx, event));
  addElementsFromPasteOrLibrary = (opts: {
    elements: readonly ExcalidrawElement[];
    files: BinaryFiles | null;
    position: { clientX: number; clientY: number } | "cursor" | "center";
    retainSeed?: boolean;
    fit?: SetViewportOptions["fit"];
    preserveFrameChildrenOrder?: boolean;
  }) => addElementsFromPasteOrLibraryImpl.call(this as unknown as AppControllerCtx, opts);
  private async addElementsFromMixedContentPaste(mixedContent: PastedMixedContent, arg1: { isPlainPaste: boolean; sceneX: number; sceneY: number }) { return addElementsFromMixedContentPasteImpl.call(this as unknown as AppControllerCtx, mixedContent, arg1); }
  private addTextFromPaste(text: string, isPlainPaste = false) { return addTextFromPasteImpl.call(this as unknown as AppControllerCtx, text, isPlainPaste); }
  setAppState: React.Component<any, AppState>["setState"] = (state, callback) => setAppStateImpl.call(this as unknown as AppControllerCtx, state as any, callback);
  removePointer = (event: React.PointerEvent<HTMLElement> | PointerEvent) => removePointerImpl.call(this as unknown as AppControllerCtx, event);
  toggleLock = (source: "keyboard" | "ui" = "ui") => toggleLockImpl.call(this as unknown as AppControllerCtx, source);
  updateFrameRendering = (opts:
      | Partial<AppState["frameRendering"]>
      | ((
          prevState: AppState["frameRendering"],
        ) => Partial<AppState["frameRendering"]>)) => updateFrameRenderingImpl.call(this as unknown as AppControllerCtx, opts);
  togglePenMode = (force: boolean | null) => togglePenModeImpl.call(this as unknown as AppControllerCtx, force);
  revealIfHidden = (elements: NonDeletedExcalidrawElement[]) => revealIfHiddenImpl.call(this as unknown as AppControllerCtx, elements);
  public emitUserFollowIntent = (payload: OnUserFollowedPayload) => emitUserFollowIntentImpl.call(this as unknown as AppControllerCtx, payload);
  public requestUnfollow = () => requestUnfollowImpl.call(this as unknown as AppControllerCtx);
  setToast = (toast: AppState["toast"]) => setToastImpl.call(this as unknown as AppControllerCtx, toast);
  restoreFileFromShare = () => restoreFileFromShareImpl.call(this as unknown as AppControllerCtx);
  public addFiles: ExcalidrawImperativeAPI["addFiles"] = withBatchedUpdates((files) => addFilesImpl.call(this as unknown as AppControllerCtx, files));
  private addMissingFiles = (files: BinaryFiles | BinaryFileData[], replace = false) => addMissingFilesImpl.call(this as unknown as AppControllerCtx, files, replace);
  public updateScene = withBatchedUpdates(
    <K extends keyof AppState>(sceneData: {
      elements?: SceneData["elements"];
      appState?: Pick<AppState, K> | null;
      collaborators?: SceneData["collaborators"];
      captureUpdate?: SceneData["captureUpdate"];
    }) =>
      updateSceneImpl.call(this as unknown as AppControllerCtx, sceneData as any),
  );
  public applyDeltas = (deltas: StoreDelta[], options?: ApplyToOptions): [SceneElementsMap, AppState, boolean] => applyDeltasImpl.call(this as unknown as AppControllerCtx, deltas, options);
  public mutateElement = <TElement extends Mutable<ExcalidrawElement>>(element: TElement, updates: ElementUpdate<TElement>, informMutation = true) => mutateElementImpl.call(this as unknown as AppControllerCtx, element, updates, informMutation);
  public triggerRender = (force?: boolean) => triggerRenderImpl.call(this as unknown as AppControllerCtx, force);
  public toggleSidebar = (arg0: {
    name: SidebarName | null;
    tab?: SidebarTabName;
    force?: boolean;
  }): boolean => toggleSidebarImpl.call(this as unknown as AppControllerCtx, arg0);
  private updateCurrentCursorPosition = withBatchedUpdates((event: MouseEvent) => updateCurrentCursorPositionImpl.call(this as unknown as AppControllerCtx, event));
  private onKeyDown = withBatchedUpdates((event: React.KeyboardEvent | KeyboardEvent) => onKeyDownImpl.call(this as unknown as AppControllerCtx, event));
  private onKeyUp = withBatchedUpdates((event: KeyboardEvent) => onKeyUpImpl.call(this as unknown as AppControllerCtx, event));
  setActiveTool = (tool: ({ type: ToolType } | { type: "custom"; customType: string }) & {
      locked?: boolean;
      fromSelection?: boolean;
    }, opts: {
      keepSelection?: boolean;
      /**
       * When `true`, re-activating an already-active toggle tool (see
       * `TOGGLE_TOOLS`) switches back to the previously active tool.
       * Activation is idempotent by default; toggle tools always record the
       * previously active tool regardless (so ESC and the next `toggle`
       * activation can switch back to it).
       */
      toggle?: boolean;
    } = {}) => setActiveToolImpl.call(this as unknown as AppControllerCtx, tool, opts);
  setOpenDialog = (dialogType: AppState["openDialog"]) => setOpenDialogImpl.call(this as unknown as AppControllerCtx, dialogType);
  private isTouchScreenMultiTouchGesture = () => isTouchScreenMultiTouchGestureImpl.call(this as unknown as AppControllerCtx);
  public getName = () => getNameImpl.call(this as unknown as AppControllerCtx);
  private onGestureStart = withBatchedUpdates((event: GestureEvent) => onGestureStartImpl.call(this as unknown as AppControllerCtx, event));
  private onGestureChange = withBatchedUpdates((event: GestureEvent) => onGestureChangeImpl.call(this as unknown as AppControllerCtx, event));
  private onGestureEnd = withBatchedUpdates((event: GestureEvent) => onGestureEndImpl.call(this as unknown as AppControllerCtx, event));
  private handleTextWysiwyg(element: NonDeleted<ExcalidrawTextElement>, arg1: {
      isExistingElement?: boolean;
      /**
       * supply null if no caret positioning is desired, and instead
       * text should be auto-selected
       */
      initialCaretSceneCoords?: { x: number; y: number } | null;
    }) { return handleTextWysiwygImpl.call(this as unknown as AppControllerCtx, element, arg1); }
  private deselectElements() { return deselectElementsImpl.call(this as unknown as AppControllerCtx); }
  private getSelectedTextElement(container?: ExcalidrawTextContainer | null): NonDeleted<ExcalidrawTextElement> | null { return getSelectedTextElementImpl.call(this as unknown as AppControllerCtx, container); }
  private getSelectedTextEditingContainerAtPosition(hitElement: NonDeletedExcalidrawElement | null, sceneCoords: { x: number; y: number }): ExcalidrawTextContainer | null | undefined { return getSelectedTextEditingContainerAtPositionImpl.call(this as unknown as AppControllerCtx, hitElement, sceneCoords); }
  getTextElementAtPosition(x: number, y: number): NonDeleted<ExcalidrawTextElement> | null { return getTextElementAtPositionImpl.call(this as unknown as AppControllerCtx, x, y); }
  private isHittingTextAutoResizeHandle = (selectedElements: NonDeleted<ExcalidrawElement>[], point: Readonly<{ x: number; y: number }>): boolean => isHittingTextAutoResizeHandleImpl.call(this as unknown as AppControllerCtx, selectedElements, point);
  private handleTextAutoResizeHandlePointerDown = (selectedElements: NonDeleted<ExcalidrawElement>[], point: Readonly<{ x: number; y: number }>) => handleTextAutoResizeHandlePointerDownImpl.call(this as unknown as AppControllerCtx, selectedElements, point);
  public getElementAtPosition(x: number, y: number, opts?: (
      | {
          includeBoundTextElement?: boolean;
          includeLockedElements?: boolean;
        }
      | {
          allHitElements: NonDeleted<ExcalidrawElement>[];
        }
    ) & {
      preferSelected?: boolean;
    }): NonDeleted<ExcalidrawElement> | null { return getElementAtPositionImpl.call(this as unknown as AppControllerCtx, x, y, opts); }
  getElementsAtPosition(x: number, y: number, opts?: {
      includeBoundTextElement?: boolean;
      includeLockedElements?: boolean;
    }): NonDeleted<ExcalidrawElement>[] { return getElementsAtPositionImpl.call(this as unknown as AppControllerCtx, x, y, opts); }
  getElementHitThreshold(element: ExcalidrawElement) { return getElementHitThresholdImpl.call(this as unknown as AppControllerCtx, element); }
  hitElement(x: number, y: number, element: NonDeletedExcalidrawElement, considerBoundingBox = true) { return hitElementImpl.call(this as unknown as AppControllerCtx, x, y, element, considerBoundingBox); }
  getTextBindableContainerAtPosition(x: number, y: number) { return getTextBindableContainerAtPositionImpl.call(this as unknown as AppControllerCtx, x, y); }
  private isEditingTextContent() { return isEditingTextContentImpl.call(this as unknown as AppControllerCtx); }
  private startTextEditing = (arg0: {
    /** X position to insert text at */
    sceneX: number;
    /** Y position to insert text at */
    sceneY: number;
    /** whether to attempt to insert at element center if applicable */
    insertAtParentCenter?: boolean;
    container?: ExcalidrawTextContainer | null;
    autoEdit?: boolean;
    initialCaretSceneCoords?: { x: number; y: number };
    /**
     * creates the text as a label for this arrow endpoint: the binding then
     * dictates the text's position and alignment, overriding (sceneX, sceneY)
     */
    arrowEndpoint?: ArrowEndpoint | null;
  }) => startTextEditingImpl.call(this as unknown as AppControllerCtx, arg0);
  private startImageCropping = (image: ExcalidrawImageElement) => startImageCroppingImpl.call(this as unknown as AppControllerCtx, image);
  private finishImageCropping = () => finishImageCroppingImpl.call(this as unknown as AppControllerCtx);
  private shouldHandleBrowserCanvasDoubleClick = (type: string) => shouldHandleBrowserCanvasDoubleClickImpl.call(this as unknown as AppControllerCtx, type);
  private handleCanvasDoubleClick = (event: Pick<
      React.MouseEvent<HTMLCanvasElement>,
      | "type"
      | "clientX"
      | "clientY"
      | "altKey"
      | "ctrlKey"
      | "metaKey"
      | "shiftKey"
    >) => handleCanvasDoubleClickImpl.call(this as unknown as AppControllerCtx, event);
  private handleCanvasClick = (event: React.MouseEvent<HTMLCanvasElement>) => handleCanvasClickImpl.call(this as unknown as AppControllerCtx, event);
  private getElementLinkAtPosition = (scenePointer: Readonly<{ x: number; y: number }>, hitElementMightBeLocked: NonDeletedExcalidrawElement | null): NonDeletedExcalidrawElement | undefined => getElementLinkAtPositionImpl.call(this as unknown as AppControllerCtx, scenePointer, hitElementMightBeLocked);
  private handleElementLinkClick = (event: React.PointerEvent<HTMLCanvasElement>) => handleElementLinkClickImpl.call(this as unknown as AppControllerCtx, event);
  private applyElementLinkHoverAffordance = (): boolean => applyElementLinkHoverAffordanceImpl.call(this as unknown as AppControllerCtx);
  private maybeHandleElementLinkClick = (event: React.PointerEvent<HTMLCanvasElement>, scenePointer: { x: number; y: number }): boolean => maybeHandleElementLinkClickImpl.call(this as unknown as AppControllerCtx, event, scenePointer);
  private handleInteractiveContentPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => handleInteractiveContentPointerMoveImpl.call(this as unknown as AppControllerCtx, event);
  private handleInteractiveContentPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => handleInteractiveContentPointerUpImpl.call(this as unknown as AppControllerCtx, event);
  public getTopLayerFrameAtSceneCoords = (sceneCoords: {
      x: number;
      y: number;
    }, opts?: {
      /** to exclude selected elements when dragging, etc. */
      excludeElementIds?: AppState["selectedElementIds"];
      currentFrameId?: ExcalidrawElement["frameId"];
    }) => getTopLayerFrameAtSceneCoordsImpl.call(this as unknown as AppControllerCtx, sceneCoords, opts);
  private updateFrameToHighlight = (frameToHighlight: AppState["frameToHighlight"]) => updateFrameToHighlightImpl.call(this as unknown as AppControllerCtx, frameToHighlight);
  private maybeUpdateFrameToHighlightOnPointerMove = (sceneCoords: { x: number; y: number }, isOverScrollBar: boolean) => maybeUpdateFrameToHighlightOnPointerMoveImpl.call(this as unknown as AppControllerCtx, sceneCoords, isOverScrollBar);
  public insertNewElements = (elements: readonly ExcalidrawElement[]) => insertNewElementsImpl.call(this as unknown as AppControllerCtx, elements);
  public insertNewElement = (element: ExcalidrawElement) => insertNewElementImpl.call(this as unknown as AppControllerCtx, element);
  private handleCanvasPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => handleCanvasPointerMoveImpl.call(this as unknown as AppControllerCtx, event);
  private handleEraser = (event: PointerEvent, scenePointer: { x: number; y: number }) => handleEraserImpl.call(this as unknown as AppControllerCtx, event, scenePointer);
  private handleTouchMove = (event: React.TouchEvent<HTMLCanvasElement>) => handleTouchMoveImpl.call(this as unknown as AppControllerCtx, event);
  handleHoverSelectedLinearElement(linearElementEditor: LinearElementEditor, scenePointerX: number, scenePointerY: number) { return handleHoverSelectedLinearElementImpl.call(this as unknown as AppControllerCtx, linearElementEditor, scenePointerX, scenePointerY); }
  private handleCanvasPointerDown = (event: React.PointerEvent<HTMLElement>) => handleCanvasPointerDownImpl.call(this as unknown as AppControllerCtx, event);
  private handleCanvasPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => handleCanvasPointerUpImpl.call(this as unknown as AppControllerCtx, event);
  private maybeOpenContextMenuAfterPointerDownOnTouchDevices = (event: React.PointerEvent<HTMLElement>): void => maybeOpenContextMenuAfterPointerDownOnTouchDevicesImpl.call(this as unknown as AppControllerCtx, event);
  private resetContextMenuTimer = () => resetContextMenuTimerImpl.call(this as unknown as AppControllerCtx);
  private maybeCleanupAfterMissingPointerUp = (event: PointerEvent | null) => maybeCleanupAfterMissingPointerUpImpl.call(this as unknown as AppControllerCtx, event);
  public handleCanvasPanUsingWheelOrSpaceDrag = (event: React.PointerEvent<HTMLElement> | MouseEvent): boolean => handleCanvasPanUsingWheelOrSpaceDragImpl.call(this as unknown as AppControllerCtx, event);
  private updateGestureOnPointerDown(event: React.PointerEvent<HTMLElement>): void { return updateGestureOnPointerDownImpl.call(this as unknown as AppControllerCtx, event); }
  private updateMultiTouchGesture = (event: React.PointerEvent<HTMLCanvasElement>) => updateMultiTouchGestureImpl.call(this as unknown as AppControllerCtx, event);
  private initialPointerDownState(event: React.PointerEvent<HTMLElement>): PointerDownState { return initialPointerDownStateImpl.call(this as unknown as AppControllerCtx, event); }
  private handleDraggingScrollBar(event: React.PointerEvent<HTMLElement>, pointerDownState: PointerDownState): boolean { return handleDraggingScrollBarImpl.call(this as unknown as AppControllerCtx, event, pointerDownState); }
  private clearSelectionIfNotUsingSelection = (): void => clearSelectionIfNotUsingSelectionImpl.call(this as unknown as AppControllerCtx);
  private handleSelectionOnPointerDown = (event: React.PointerEvent<HTMLElement>, pointerDownState: PointerDownState): boolean => handleSelectionOnPointerDownImpl.call(this as unknown as AppControllerCtx, event, pointerDownState);
  private isASelectedElement(hitElement: ExcalidrawElement | null): boolean { return isASelectedElementImpl.call(this as unknown as AppControllerCtx, hitElement); }
  private isHittingCommonBoundingBoxOfSelectedElements(point: Readonly<{ x: number; y: number }>, selectedElements: readonly ExcalidrawElement[]): boolean { return isHittingCommonBoundingBoxOfSelectedElementsImpl.call(this as unknown as AppControllerCtx, point, selectedElements); }
  private handleTextOnPointerDown = (event: React.PointerEvent<HTMLElement>, pointerDownState: PointerDownState): void => handleTextOnPointerDownImpl.call(this as unknown as AppControllerCtx, event, pointerDownState);
  private handleFreeDrawElementOnPointerDown = (event: React.PointerEvent<HTMLElement>, elementType: ExcalidrawFreeDrawElement["type"], pointerDownState: PointerDownState) => handleFreeDrawElementOnPointerDownImpl.call(this as unknown as AppControllerCtx, event, elementType, pointerDownState);
  public insertIframeElement = (arg0: {
    sceneX: number;
    sceneY: number;
    width: number;
    height: number;
  }) => insertIframeElementImpl.call(this as unknown as AppControllerCtx, arg0);
  public insertEmbeddableElement = (arg0: {
    sceneX: number;
    sceneY: number;
    link: string;
  }) => insertEmbeddableElementImpl.call(this as unknown as AppControllerCtx, arg0);
  private newImagePlaceholder = (arg0: {
    sceneX: number;
    sceneY: number;
    addToFrameUnderCursor?: boolean;
  }) => newImagePlaceholderImpl.call(this as unknown as AppControllerCtx, arg0);
  private handleLinearElementOnPointerDown = (event: React.PointerEvent<HTMLElement>, elementType: ExcalidrawLinearElement["type"], pointerDownState: PointerDownState): void => handleLinearElementOnPointerDownImpl.call(this as unknown as AppControllerCtx, event, elementType, pointerDownState);
  private getCurrentItemRoundness(elementType:
      | "selection"
      | "rectangle"
      | "diamond"
      | "ellipse"
      | "iframe"
      | "embeddable") { return getCurrentItemRoundnessImpl.call(this as unknown as AppControllerCtx, elementType); }
  private getCurrentItemStrokeWidth(elementType: ExcalidrawElement["type"]) { return getCurrentItemStrokeWidthImpl.call(this as unknown as AppControllerCtx, elementType); }
  private createGenericElementOnPointerDown = (elementType: ExcalidrawGenericElement["type"] | "embeddable", pointerDownState: PointerDownState): void => createGenericElementOnPointerDownImpl.call(this as unknown as AppControllerCtx, elementType, pointerDownState);
  private createFrameElementOnPointerDown = (pointerDownState: PointerDownState, type: Extract<ToolType, "frame" | "magicframe">): void => createFrameElementOnPointerDownImpl.call(this as unknown as AppControllerCtx, pointerDownState, type);
  private maybeCacheReferenceSnapPoints(event: KeyboardModifiersObject, selectedElements: readonly NonDeletedExcalidrawElement[], recomputeAnyways: boolean = false) { return maybeCacheReferenceSnapPointsImpl.call(this as unknown as AppControllerCtx, event, selectedElements, recomputeAnyways); }
  private maybeCacheVisibleGaps(event: KeyboardModifiersObject, selectedElements: readonly NonDeletedExcalidrawElement[], recomputeAnyways: boolean = false) { return maybeCacheVisibleGapsImpl.call(this as unknown as AppControllerCtx, event, selectedElements, recomputeAnyways); }
  private onKeyDownFromPointerDownHandler(pointerDownState: PointerDownState): (event: KeyboardEvent) => void { return onKeyDownFromPointerDownHandlerImpl.call(this as unknown as AppControllerCtx, pointerDownState); }
  private onKeyUpFromPointerDownHandler(pointerDownState: PointerDownState): (event: KeyboardEvent) => void { return onKeyUpFromPointerDownHandlerImpl.call(this as unknown as AppControllerCtx, pointerDownState); }
  private onPointerMoveFromPointerDownHandler(pointerDownState: PointerDownState) { return onPointerMoveFromPointerDownHandlerImpl.call(this as unknown as AppControllerCtx, pointerDownState); }
  private handlePointerMoveOverScrollbars(event: PointerEvent, pointerDownState: PointerDownState): boolean { return handlePointerMoveOverScrollbarsImpl.call(this as unknown as AppControllerCtx, event, pointerDownState); }
  private onPointerUpFromPointerDownHandler(pointerDownState: PointerDownState): (event: PointerEvent) => void { return onPointerUpFromPointerDownHandlerImpl.call(this as unknown as AppControllerCtx, pointerDownState); }
  private restoreReadyToEraseElements = () => restoreReadyToEraseElementsImpl.call(this as unknown as AppControllerCtx);
  private eraseElements = () => eraseElementsImpl.call(this as unknown as AppControllerCtx);
  private initializeImage = (placeholderImageElement: ExcalidrawImageElement, imageFile: File) => initializeImageImpl.call(this as unknown as AppControllerCtx, placeholderImageElement, imageFile);
  private getLatestInitializedImageElement = (imagePlaceholder: ExcalidrawImageElement, fileId: FileId) => getLatestInitializedImageElementImpl.call(this as unknown as AppControllerCtx, imagePlaceholder, fileId);
  private onImageToolbarButtonClick = () => onImageToolbarButtonClickImpl.call(this as unknown as AppControllerCtx);
  private getImageNaturalDimensions = (imageElement: ExcalidrawImageElement, imageHTML: HTMLImageElement) => getImageNaturalDimensionsImpl.call(this as unknown as AppControllerCtx, imageElement, imageHTML);
  private updateImageCache = (elements: readonly InitializedExcalidrawImageElement[], files = this.files) => updateImageCacheImpl.call(this as unknown as AppControllerCtx, elements, files);
  private addNewImagesToImageCache = (imageElements: InitializedExcalidrawImageElement[] = getInitializedImageElements(
      this.scene.getNonDeletedElements(),
    ), files: BinaryFiles = this.files) => addNewImagesToImageCacheImpl.call(this as unknown as AppControllerCtx, imageElements, files);
  private scheduleImageRefresh = throttle(() => scheduleImageRefreshImpl.call(this as unknown as AppControllerCtx), IMAGE_RENDER_TIMEOUT);
  private clearSelection(hitElement: ExcalidrawElement | null): void { return clearSelectionImpl.call(this as unknown as AppControllerCtx, hitElement); }
  private handleInteractiveCanvasRef = (canvas: HTMLCanvasElement | null) => handleInteractiveCanvasRefImpl.call(this as unknown as AppControllerCtx, canvas);
  private insertImages = (imageFiles: File[], sceneX: number, sceneY: number) => insertImagesImpl.call(this as unknown as AppControllerCtx, imageFiles, sceneX, sceneY);
  private handleAppOnDrop = (event: React.DragEvent<HTMLDivElement>) => handleAppOnDropImpl.call(this as unknown as AppControllerCtx, event);
  loadFileToCanvas = (file: File, fileHandle: FileSystemFileHandle | null) => loadFileToCanvasImpl.call(this as unknown as AppControllerCtx, file, fileHandle);
  private handleCanvasContextMenu = (event: React.MouseEvent<HTMLElement | HTMLCanvasElement>) => handleCanvasContextMenuImpl.call(this as unknown as AppControllerCtx, event);
  private maybeDragNewGenericElement = (pointerDownState: PointerDownState, event: MouseEvent | KeyboardEvent, informMutation = true): void => maybeDragNewGenericElementImpl.call(this as unknown as AppControllerCtx, pointerDownState, event, informMutation);
  private maybeHandleCrop = (pointerDownState: PointerDownState, event: MouseEvent | KeyboardEvent): boolean => maybeHandleCropImpl.call(this as unknown as AppControllerCtx, pointerDownState, event);
  private maybeHandleResize = (pointerDownState: PointerDownState, event: MouseEvent | KeyboardEvent): boolean => maybeHandleResizeImpl.call(this as unknown as AppControllerCtx, pointerDownState, event);
  private getContextMenuItems = (type: "canvas" | "element"): ContextMenuItems => getContextMenuItemsImpl.call(this as unknown as AppControllerCtx, type);
  private handleWheel = withBatchedUpdates((event: WheelEvent | React.WheelEvent<HTMLDivElement | HTMLCanvasElement>) => handleWheelImpl.call(this as unknown as AppControllerCtx, event));
  getTextWysiwygSnappedToCenterPosition(x: number, y: number, appState: AppState, container?: ExcalidrawTextContainer | null) { return getTextWysiwygSnappedToCenterPositionImpl.call(this as unknown as AppControllerCtx, x, y, appState, container); }
  private savePointer = (x: number, y: number, button: "up" | "down") => savePointerImpl.call(this as unknown as AppControllerCtx, x, y, button);
  private resetShouldCacheIgnoreZoomDebounced = debounce(() => resetShouldCacheIgnoreZoomDebouncedImpl.call(this as unknown as AppControllerCtx), 300);
  private updateDOMRect = (cb?: () => void) => updateDOMRectImpl.call(this as unknown as AppControllerCtx, cb);
  public refresh = () => refreshImpl.call(this as unknown as AppControllerCtx);
  private getCanvasOffsets(): Pick<AppState, "offsetTop" | "offsetLeft"> { return getCanvasOffsetsImpl.call(this as unknown as AppControllerCtx); }
  watchState = () => watchStateImpl.call(this as unknown as AppControllerCtx);
  private async updateLanguage() { return updateLanguageImpl.call(this as unknown as AppControllerCtx); }
}

declare global {
  interface Window {
    h: {
      scene: Scene;
      elements: readonly ExcalidrawElement[];
      state: AppState;
      setState: React.Component<any, AppState>["setState"];
      watchState: (prev: any, next: any) => void | undefined;
      app: InstanceType<typeof App>;
      history: History;
      store: Store;
    };
  }
}

createTestHook();
export default App;
