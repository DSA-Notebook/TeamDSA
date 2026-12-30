import throttle from "lodash.throttle";
import { nanoid } from "nanoid";
import React from "react";
import rough from "roughjs/bin/rough";

import {
  AppEventBus,
  debounce,
  deriveStylesPanelMode,
  Emitter,
  getDateTime,
  IMAGE_RENDER_TIMEOUT,
  SCROLL_TIMEOUT,
  THEME,
  updateActiveTool,
  viewportCoordsToSceneCoords,
} from "@excalidraw/common";
import { getInitializedImageElements, Scene, Store } from "@excalidraw/element";

import type { EditorInterface, StylesPanelMode } from "@excalidraw/common";

import type { Mutable } from "@excalidraw/common/utility-types";

import type {
  ApplyToOptions,
  ElementUpdate,
  LinearElementEditor,
  StoreDelta,
} from "@excalidraw/element";

import type {
  ExcalidrawArrowElement,
  ExcalidrawElement,
  ExcalidrawGenericElement,
  ExcalidrawIframeElement,
  ExcalidrawIframeLikeElement,
  ExcalidrawLinearElement,
  ExcalidrawMagicFrameElement,
  ExcalidrawTextContainer,
  ExcalidrawTextElement,
  InitializedExcalidrawImageElement,
  MagicGenerationData,
  NonDeleted,
  NonDeletedExcalidrawElement,
  SceneElementsMap,
} from "@excalidraw/element/types";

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

import {
  createTestHook,
  editorInterfaceContextInitialValue,
  editorLifecycleEventBehavior,
} from "./app-controllers/appContexts";
import {
  appSharedState,
  resetTapTwice,
} from "./app-controllers/appSharedState";
import {
  handleDelayedBindModeChangeImpl,
  handleSkipBindModeImpl,
  resetDelayedBindModeImpl,
} from "./app-controllers/bindingModeController";
import {
  disableEventImpl,
  emitUserFollowIntentImpl,
  focusContainerImpl,
  getEffectiveGridSizeImpl,
  getNameImpl,
  getTextCreationGridPointImpl,
  handleForcedToolChangeImpl,
  handleInteractionStateChangeImpl,
  handleNavigationModeKeyDownImpl,
  isActiveToolPointerCapturingImpl,
  isBrowserZoomEnabledImpl,
  isDefaultUIEnabledImpl,
  isEmbedsEnabledImpl,
  isInteractionEnabledImpl,
  isLinksEnabledImpl,
  isNavigationEnabledImpl,
  isSameForcedToolImpl,
  isToolLockedImpl,
  isToolSupportedImpl,
  isUIControlEnabledImpl,
  maybeHandlePageScrollKeyDownImpl,
  preventBrowserZoomKeyDownImpl,
  preventBrowserZoomWheelImpl,
  requestUnfollowImpl,
  revealIfHiddenImpl,
  setActiveToolImpl,
  setOpenDialogImpl,
  setToastImpl,
  terminateActiveInteractionImpl,
  toggleLockImpl,
  togglePenModeImpl,
  toggleSidebarImpl,
  updateCurrentCursorPositionImpl,
  updateEditorAtomImpl,
} from "./app-controllers/capabilitiesController";
import {
  addElementsFromMixedContentPasteImpl,
  addElementsFromPasteOrLibraryImpl,
  addTextFromPasteImpl,
  insertClipboardContentImpl,
  onCopyImpl,
  onCutImpl,
  pasteFromClipboardImpl,
} from "./app-controllers/clipboardController";
import {
  getCanvasOffsetsImpl,
  getFormFactorImpl,
  handleInteractiveCanvasRefImpl,
  onBlurImpl,
  onFullscreenChangeImpl,
  onResizeImpl,
  onScrollImpl,
  onUnloadImpl,
  onWindowMessageImpl,
  reconcileStylesPanelModeImpl,
  refreshEditorInterfaceImpl,
  refreshImpl,
  renderInteractiveSceneCallbackImpl,
  resetShouldCacheIgnoreZoomDebouncedImpl,
  setDesktopUIModeImpl,
  updateDOMRectImpl,
  updateLanguageImpl,
  watchStateImpl,
} from "./app-controllers/domAndInterfaceController";
import {
  createFrameElementOnPointerDownImpl,
  createGenericElementOnPointerDownImpl,
  getCurrentItemRoundnessImpl,
  getCurrentItemStrokeWidthImpl,
  handleFreeDrawElementOnPointerDownImpl,
  handleLinearElementOnPointerDownImpl,
  handleTextOnPointerDownImpl,
  insertEmbeddableElementImpl,
  insertIframeElementImpl,
  insertNewElementImpl,
  insertNewElementsImpl,
  newImagePlaceholderImpl,
} from "./app-controllers/elementCreationController";
import {
  cacheEmbeddableRefImpl,
  dismissLinearEditorImpl,
  getHTMLIFrameElementImpl,
  handleIframeLikeCenterClickImpl,
  handleIframeLikeElementHoverImpl,
  isIframeLikeElementCenterImpl,
  isIframeLikeInteractiveImpl,
  onIframeSrcCopyImpl,
  onMagicFrameGenerateImpl,
  onMagicframeToolSelectImpl,
  openEyeDropperImpl,
  setPluginsImpl,
  updateEmbeddablesImpl,
  updateEmbedValidationStatusImpl,
  updateMagicGenerationImpl,
} from "./app-controllers/embeddableAndMagicController";
import {
  addFilesImpl,
  addMissingFilesImpl,
  addNewImagesToImageCacheImpl,
  clearImageShapeCacheImpl,
  getImageNaturalDimensionsImpl,
  getLatestInitializedImageElementImpl,
  handleAppOnDropImpl,
  initializeImageImpl,
  insertImagesImpl,
  loadFileToCanvasImpl,
  onImageToolbarButtonClickImpl,
  restoreFileFromShareImpl,
  scheduleImageRefreshImpl,
  updateImageCacheImpl,
} from "./app-controllers/filesLibraryController";
import {
  onKeyDownImpl,
  onKeyUpImpl,
} from "./app-controllers/keyboardController";
import {
  addEventListenersImpl,
  componentDidMountImpl,
  componentDidUpdateImpl,
  componentWillUnmountImpl,
  createExcalidrawAPIImpl,
  removeEventListenersImpl,
} from "./app-controllers/lifecycleController";
import {
  handleCanvasPointerDownImpl,
  handleCanvasPointerUpImpl,
  handleDraggingScrollBarImpl,
  initialPointerDownStateImpl,
  maybeCacheReferenceSnapPointsImpl,
  maybeCacheVisibleGapsImpl,
  onKeyDownFromPointerDownHandlerImpl,
  onKeyUpFromPointerDownHandlerImpl,
  removePointerImpl,
  savePointerImpl,
  updateGestureOnPointerDownImpl,
} from "./app-controllers/pointerDownController";
import {
  applyElementLinkHoverAffordanceImpl,
  getContextMenuItemsImpl,
  getElementLinkAtPositionImpl,
  getTopLayerFrameAtSceneCoordsImpl,
  handleCanvasClickImpl,
  handleCanvasContextMenuImpl,
  handleCanvasDoubleClickImpl,
  handleElementLinkClickImpl,
  handleInteractiveContentPointerMoveImpl,
  handleInteractiveContentPointerUpImpl,
  handleTouchMoveImpl,
  isDoubleClickImpl,
  isTouchScreenMultiTouchGestureImpl,
  maybeCleanupAfterMissingPointerUpImpl,
  maybeHandleElementLinkClickImpl,
  maybeOpenContextMenuAfterPointerDownOnTouchDevicesImpl,
  maybeUpdateFrameToHighlightOnPointerMoveImpl,
  onTouchEndImpl,
  onTouchStartImpl,
  resetContextMenuTimerImpl,
  shouldHandleBrowserCanvasDoubleClickImpl,
  updateFrameToHighlightImpl,
} from "./app-controllers/pointerInteractionController";
import {
  handleCanvasPointerMoveImpl,
  handleEraserImpl,
  handleHoverSelectedLinearElementImpl,
  handlePointerMoveOverScrollbarsImpl,
} from "./app-controllers/pointerMoveController";
import { onPointerMoveFromPointerDownHandlerImpl } from "./app-controllers/pointerMoveFromDownController";
import {
  eraseElementsImpl,
  onPointerUpFromPointerDownHandlerImpl,
  restoreReadyToEraseElementsImpl,
} from "./app-controllers/pointerUpController";
import { renderApp } from "./app-controllers/renderHelpers";
import {
  getFrameNameDOMIdImpl,
  renderEmbeddablesImpl,
  renderFrameNamesImpl,
  resetEditingFrameImpl,
  toggleOverscrollBehaviorImpl,
} from "./app-controllers/renderOverlaysController";
import {
  applyDeltasImpl,
  getSceneElementsImpl,
  getSceneElementsIncludingDeletedImpl,
  getSceneElementsMapIncludingDeletedImpl,
  initializeSceneImpl,
  mutateElementImpl,
  onExportImageImpl,
  onInsertElementsImpl,
  redoCanvasHistoryImpl,
  resetHistoryImpl,
  resetSceneImpl,
  resetStoreImpl,
  scheduleCaptureImpl,
  setAppStateImpl,
  syncActionResultImpl,
  triggerRenderImpl,
  undoCanvasHistoryImpl,
  updateFrameRenderingImpl,
  updateSceneImpl,
} from "./app-controllers/sceneHistoryController";
import {
  clearSelectionIfNotUsingSelectionImpl,
  clearSelectionImpl,
  handleSelectionOnPointerDownImpl,
  isASelectedElementImpl,
  isHittingCommonBoundingBoxOfSelectedElementsImpl,
  maybeDragNewGenericElementImpl,
  maybeHandleCropImpl,
  maybeHandleResizeImpl,
} from "./app-controllers/selectionDragController";
import {
  deselectElementsImpl,
  finishImageCroppingImpl,
  getElementAtPositionImpl,
  getElementHitThresholdImpl,
  getElementsAtPositionImpl,
  getSelectedTextEditingContainerAtPositionImpl,
  getSelectedTextElementImpl,
  getTextBindableContainerAtPositionImpl,
  getTextElementAtPositionImpl,
  getTextWysiwygSnappedToCenterPositionImpl,
  handleTextAutoResizeHandlePointerDownImpl,
  handleTextWysiwygImpl,
  hitElementImpl,
  isEditingTextContentImpl,
  isHittingTextAutoResizeHandleImpl,
  startImageCroppingImpl,
  startTextEditingImpl,
} from "./app-controllers/textAndHitTestController";
import {
  handleCanvasPanUsingWheelOrSpaceDragImpl,
  handleWheelImpl,
  onGestureChangeImpl,
  onGestureEndImpl,
  onGestureStartImpl,
  updateMultiTouchGestureImpl,
} from "./app-controllers/viewportController";
import { AppArrowText } from "./App.arrowText";
import { AppBucketFill } from "./App.bucketFill";
import { AppCursor } from "./App.cursor";
import { AppDrawShape } from "./App.drawshape";
import { AppFlowchart } from "./App.flowchart";
import { AppViewport } from "./App.viewport";
import { AppStateObserver } from "./AppStateObserver";
import { CursorHints } from "./CursorHint";

import type { textWysiwyg } from "../wysiwyg/textWysiwyg";

import type {
  ClipboardData,
  ParsedDataTransferFile,
  PastedMixedContent,
} from "../clipboard";

import type { WritableAtom } from "../editor-jotai";

import type {
  AppClassProperties,
  AppProps,
  AppState,
  BinaryFileData,
  BinaryFiles,
  ElementsPendingErasure,
  EmbedsValidationStatus,
  ExcalidrawImperativeAPI,
  ExcalidrawImperativeAPIEventMap,
  FrameNameBoundsCache,
  GenerateDiagramToCode,
  KeyboardModifiersObject,
  LibraryItems,
  OnUserFollowedPayload,
  PointerDownState,
  SceneData,
  SidebarName,
  SidebarTabName,
  ToolType,
  UIConfig,
} from "../types";

import type { AppControllerCtx } from "./app-controllers/appControllerCtx";
import type { OnStateChange } from "./AppStateObserver";
import type { ContextMenuItems } from "./ContextMenu";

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
  // The controllers share internal members that are private to this editor.
  private get controllerContext(): AppControllerCtx {
    return this as unknown as AppControllerCtx;
  }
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
    isGestureActive: () =>
      appSharedState.gesture.pointers.size >= 2 || appSharedState.isPanning,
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
  private createExcalidrawAPI(): ExcalidrawImperativeAPI {
    return createExcalidrawAPIImpl.call(this.controllerContext);
  }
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
  public isInteractionEnabled(
    props: Pick<AppProps, "interaction"> = this.props,
  ): boolean {
    return isInteractionEnabledImpl.call(this.controllerContext, props);
  }
  public isLinksEnabled(
    props: Pick<AppProps, "interaction"> = this.props,
  ): boolean {
    return isLinksEnabledImpl.call(this.controllerContext, props);
  }
  public isNavigationEnabled(
    props: Pick<AppProps, "interaction"> = this.props,
  ): boolean {
    return isNavigationEnabledImpl.call(this.controllerContext, props);
  }
  public isEmbedsEnabled(
    props: Pick<AppProps, "interaction"> = this.props,
  ): boolean {
    return isEmbedsEnabledImpl.call(this.controllerContext, props);
  }
  public isBrowserZoomEnabled(
    props: Pick<AppProps, "interaction"> = this.props,
  ): boolean {
    return isBrowserZoomEnabledImpl.call(this.controllerContext, props);
  }
  public isToolSupported = <T extends ToolType | "custom">(
    tool: T,
    props: Pick<AppProps, "interaction" | "UIOptions"> = this.props,
  ): boolean => isToolSupportedImpl.call(this.controllerContext, tool, props);
  public isToolLocked(): boolean {
    return isToolLockedImpl.call(this.controllerContext);
  }
  public isActiveToolPointerCapturing(): boolean {
    return isActiveToolPointerCapturingImpl.call(this.controllerContext);
  }
  public isDefaultUIEnabled(props: Pick<AppProps, "ui"> = this.props): boolean {
    return isDefaultUIEnabledImpl.call(this.controllerContext, props);
  }
  public isUIControlEnabled(
    control: keyof UIConfig["enabled"],
    props: Pick<AppProps, "ui"> = this.props,
  ): boolean {
    return isUIControlEnabledImpl.call(this.controllerContext, control, props);
  }
  updateEditorAtom = <Value, Args extends unknown[], Result>(
    atom: WritableAtom<Value, Args, Result>,
    ...args: Args
  ): Result =>
    updateEditorAtomImpl.call(
      this.controllerContext,
      atom as any,
      ...args,
    ) as Result;
  private onWindowMessage = onWindowMessageImpl.bind(this.controllerContext);
  private handleSkipBindMode() {
    return handleSkipBindModeImpl.call(this.controllerContext);
  }
  private resetDelayedBindMode() {
    return resetDelayedBindModeImpl.call(this.controllerContext);
  }
  private previousHoveredBindableElement: NonDeletedExcalidrawElement | null =
    null;
  private handleDelayedBindModeChange(
    arrow: ExcalidrawArrowElement,
    hoveredElement: NonDeletedExcalidrawElement | null,
  ) {
    return handleDelayedBindModeChangeImpl.call(
      this.controllerContext,
      arrow,
      hoveredElement,
    );
  }
  private cacheEmbeddableRef(
    element: ExcalidrawIframeLikeElement,
    ref: HTMLIFrameElement | null,
  ) {
    return cacheEmbeddableRefImpl.call(this.controllerContext, element, ref);
  }
  public getEffectiveGridSize = getEffectiveGridSizeImpl.bind(
    this.controllerContext,
  );
  private getTextCreationGridPoint = getTextCreationGridPointImpl.bind(
    this.controllerContext,
  );
  private getHTMLIFrameElement(
    element: ExcalidrawIframeLikeElement,
  ): HTMLIFrameElement | undefined {
    return getHTMLIFrameElementImpl.call(this.controllerContext, element);
  }
  private isIframeLikeInteractive(element: ExcalidrawElement): boolean {
    return isIframeLikeInteractiveImpl.call(this.controllerContext, element);
  }
  private handleIframeLikeElementHover = (arg0: {
    hitElement: NonDeleted<ExcalidrawElement> | null;
    scenePointer: { x: number; y: number };
    moveEvent: React.PointerEvent<HTMLCanvasElement>;
  }): boolean =>
    handleIframeLikeElementHoverImpl.call(this.controllerContext, arg0);
  private handleIframeLikeCenterClick(): boolean {
    return handleIframeLikeCenterClickImpl.call(this.controllerContext);
  }
  private isDoubleClick = isDoubleClickImpl.bind(this.controllerContext);
  private isIframeLikeElementCenter(
    el: ExcalidrawIframeLikeElement | null,
    event: React.PointerEvent<HTMLElement> | PointerEvent,
    sceneX: number,
    sceneY: number,
  ) {
    return isIframeLikeElementCenterImpl.call(
      this.controllerContext,
      el,
      event,
      sceneX,
      sceneY,
    );
  }
  private updateEmbedValidationStatus = updateEmbedValidationStatusImpl.bind(
    this.controllerContext,
  );
  private updateEmbeddables = updateEmbeddablesImpl.bind(
    this.controllerContext,
  );
  private renderEmbeddables() {
    return renderEmbeddablesImpl.call(this.controllerContext);
  }
  private getFrameNameDOMId = getFrameNameDOMIdImpl.bind(
    this.controllerContext,
  );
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
  private resetEditingFrame = resetEditingFrameImpl.bind(
    this.controllerContext,
  );
  private renderFrameNames = renderFrameNamesImpl.bind(this.controllerContext);
  private toggleOverscrollBehavior = toggleOverscrollBehaviorImpl.bind(
    this.controllerContext,
  );
  public render() {
    return renderApp.call(this.controllerContext);
  }
  public focusContainer: AppClassProperties["focusContainer"] =
    focusContainerImpl.bind(this.controllerContext);
  public getSceneElementsIncludingDeleted =
    getSceneElementsIncludingDeletedImpl.bind(this.controllerContext);
  public getSceneElementsMapIncludingDeleted =
    getSceneElementsMapIncludingDeletedImpl.bind(this.controllerContext);
  public getSceneElements = getSceneElementsImpl.bind(this.controllerContext);
  public onInsertElements = onInsertElementsImpl.bind(this.controllerContext);
  public onExportImage = onExportImageImpl.bind(this.controllerContext);
  private magicGenerations = new Map<
    ExcalidrawIframeElement["id"],
    MagicGenerationData
  >();
  private updateMagicGeneration = updateMagicGenerationImpl.bind(
    this.controllerContext,
  );
  public plugins: {
    diagramToCode?: {
      generate: GenerateDiagramToCode;
    };
  } = {};
  public setPlugins(plugins: Partial<App["plugins"]>) {
    return setPluginsImpl.call(this.controllerContext, plugins);
  }
  private async onMagicFrameGenerate(
    magicFrame: Readonly<NonDeleted<ExcalidrawMagicFrameElement>>,
    source: "button" | "upstream",
  ) {
    return onMagicFrameGenerateImpl.call(
      this.controllerContext,
      magicFrame,
      source,
    );
  }
  private onIframeSrcCopy(element: ExcalidrawIframeElement) {
    return onIframeSrcCopyImpl.call(this.controllerContext, element);
  }
  public onMagicframeToolSelect = onMagicframeToolSelectImpl.bind(
    this.controllerContext,
  );
  private openEyeDropper = openEyeDropperImpl.bind(this.controllerContext);
  public dismissLinearEditor = dismissLinearEditorImpl.bind(
    this.controllerContext,
  );
  public syncActionResult = withBatchedUpdates(
    syncActionResultImpl.bind(this.controllerContext),
  );
  public scheduleCapture = scheduleCaptureImpl.bind(this.controllerContext);
  private onBlur = withBatchedUpdates(onBlurImpl.bind(this.controllerContext));
  private onUnload = onUnloadImpl.bind(this.controllerContext);
  private disableEvent: EventListener = disableEventImpl.bind(
    this.controllerContext,
  );
  private preventBrowserZoomWheel = preventBrowserZoomWheelImpl.bind(
    this.controllerContext,
  );
  private handleNavigationModeKeyDown = handleNavigationModeKeyDownImpl.bind(
    this.controllerContext,
  );
  private maybeHandlePageScrollKeyDown = (
    event: KeyboardEvent | React.KeyboardEvent,
  ): boolean =>
    maybeHandlePageScrollKeyDownImpl.call(this.controllerContext, event);
  private preventBrowserZoomKeyDown = preventBrowserZoomKeyDownImpl.bind(
    this.controllerContext,
  );
  private terminateActiveInteraction = terminateActiveInteractionImpl.bind(
    this.controllerContext,
  );
  private handleInteractionStateChange = handleInteractionStateChangeImpl.bind(
    this.controllerContext,
  );
  private isSameForcedTool = isSameForcedToolImpl.bind(this.controllerContext);
  private handleForcedToolChange = handleForcedToolChangeImpl.bind(
    this.controllerContext,
  );
  private resetHistory = resetHistoryImpl.bind(this.controllerContext);
  private undoCanvasHistory = (): boolean =>
    undoCanvasHistoryImpl.call(this.controllerContext);
  private redoCanvasHistory = (): boolean =>
    redoCanvasHistoryImpl.call(this.controllerContext);
  private resetStore = resetStoreImpl.bind(this.controllerContext);
  private resetScene = withBatchedUpdates(
    resetSceneImpl.bind(this.controllerContext),
  );
  private initializeScene = initializeSceneImpl.bind(this.controllerContext);
  private getFormFactor = getFormFactorImpl.bind(this.controllerContext);
  public refreshEditorInterface = refreshEditorInterfaceImpl.bind(
    this.controllerContext,
  );
  private reconcileStylesPanelMode = reconcileStylesPanelModeImpl.bind(
    this.controllerContext,
  );
  private setDesktopUIMode = setDesktopUIModeImpl.bind(this.controllerContext);
  private clearImageShapeCache(filesMap?: BinaryFiles) {
    return clearImageShapeCacheImpl.call(this.controllerContext, filesMap);
  }
  public async componentDidMount() {
    return componentDidMountImpl.call(this.controllerContext);
  }
  public componentWillUnmount() {
    return componentWillUnmountImpl.call(this.controllerContext);
  }
  private onResize = withBatchedUpdates(
    onResizeImpl.bind(this.controllerContext),
  );
  private onFullscreenChange = onFullscreenChangeImpl.bind(
    this.controllerContext,
  );
  private removeEventListeners() {
    return removeEventListenersImpl.call(this.controllerContext);
  }
  private addEventListeners() {
    return addEventListenersImpl.call(this.controllerContext);
  }
  componentDidUpdate(prevProps: AppProps, prevState: AppState) {
    return componentDidUpdateImpl.call(
      this.controllerContext,
      prevProps,
      prevState,
    );
  }
  private renderInteractiveSceneCallback =
    renderInteractiveSceneCallbackImpl.bind(this.controllerContext);
  private onScroll = debounce(
    onScrollImpl.bind(this.controllerContext),
    SCROLL_TIMEOUT,
  );
  private onCut = withBatchedUpdates(onCutImpl.bind(this.controllerContext));
  private onCopy = withBatchedUpdates(onCopyImpl.bind(this.controllerContext));
  private static resetTapTwice() {
    resetTapTwice();
  }
  private onTouchStart = onTouchStartImpl.bind(this.controllerContext);
  private onTouchEnd = onTouchEndImpl.bind(this.controllerContext);
  private async insertClipboardContent(
    data: ClipboardData,
    dataTransferFiles: ParsedDataTransferFile[],
    isPlainPaste: boolean,
  ) {
    return insertClipboardContentImpl.call(
      this.controllerContext,
      data,
      dataTransferFiles,
      isPlainPaste,
    );
  }
  public pasteFromClipboard = withBatchedUpdates(
    pasteFromClipboardImpl.bind(this.controllerContext),
  );
  addElementsFromPasteOrLibrary = addElementsFromPasteOrLibraryImpl.bind(
    this.controllerContext,
  );
  private async addElementsFromMixedContentPaste(
    mixedContent: PastedMixedContent,
    arg1: { isPlainPaste: boolean; sceneX: number; sceneY: number },
  ) {
    return addElementsFromMixedContentPasteImpl.call(
      this.controllerContext,
      mixedContent,
      arg1,
    );
  }
  private addTextFromPaste(text: string, isPlainPaste = false) {
    return addTextFromPasteImpl.call(
      this.controllerContext,
      text,
      isPlainPaste,
    );
  }
  setAppState: React.Component<any, AppState>["setState"] = (state, callback) =>
    setAppStateImpl.call(this.controllerContext, state as any, callback);
  removePointer = removePointerImpl.bind(this.controllerContext);
  toggleLock = (source: "keyboard" | "ui" = "ui") =>
    toggleLockImpl.call(this.controllerContext, source);
  updateFrameRendering = updateFrameRenderingImpl.bind(this.controllerContext);
  togglePenMode = togglePenModeImpl.bind(this.controllerContext);
  revealIfHidden = revealIfHiddenImpl.bind(this.controllerContext);
  public emitUserFollowIntent = emitUserFollowIntentImpl.bind(
    this.controllerContext,
  );
  public requestUnfollow = requestUnfollowImpl.bind(this.controllerContext);
  setToast = setToastImpl.bind(this.controllerContext);
  restoreFileFromShare = restoreFileFromShareImpl.bind(this.controllerContext);
  public addFiles: ExcalidrawImperativeAPI["addFiles"] = withBatchedUpdates(
    addFilesImpl.bind(this.controllerContext),
  );
  private addMissingFiles = (
    files: BinaryFiles | BinaryFileData[],
    replace = false,
  ) => addMissingFilesImpl.call(this.controllerContext, files, replace);
  public updateScene = withBatchedUpdates(
    <K extends keyof AppState>(sceneData: {
      elements?: SceneData["elements"];
      appState?: Pick<AppState, K> | null;
      collaborators?: SceneData["collaborators"];
      captureUpdate?: SceneData["captureUpdate"];
    }) => updateSceneImpl.call(this.controllerContext, sceneData as any),
  );
  public applyDeltas = (
    deltas: StoreDelta[],
    options?: ApplyToOptions,
  ): [SceneElementsMap, AppState, boolean] =>
    applyDeltasImpl.call(this.controllerContext, deltas, options);
  public mutateElement = <TElement extends Mutable<ExcalidrawElement>>(
    element: TElement,
    updates: ElementUpdate<TElement>,
    informMutation = true,
  ) =>
    mutateElementImpl.call(
      this.controllerContext,
      element,
      updates,
      informMutation,
    );
  public triggerRender = triggerRenderImpl.bind(this.controllerContext);
  public toggleSidebar = (arg0: {
    name: SidebarName | null;
    tab?: SidebarTabName;
    force?: boolean;
  }): boolean => toggleSidebarImpl.call(this.controllerContext, arg0);
  private updateCurrentCursorPosition = withBatchedUpdates(
    updateCurrentCursorPositionImpl.bind(this.controllerContext),
  );
  private onKeyDown = withBatchedUpdates(
    onKeyDownImpl.bind(this.controllerContext),
  );
  private onKeyUp = withBatchedUpdates(
    onKeyUpImpl.bind(this.controllerContext),
  );
  setActiveTool = (
    tool: ({ type: ToolType } | { type: "custom"; customType: string }) & {
      locked?: boolean;
      fromSelection?: boolean;
    },
    opts: {
      keepSelection?: boolean;
      /**
       * When `true`, re-activating an already-active toggle tool (see
       * `TOGGLE_TOOLS`) switches back to the previously active tool.
       * Activation is idempotent by default; toggle tools always record the
       * previously active tool regardless (so ESC and the next `toggle`
       * activation can switch back to it).
       */
      toggle?: boolean;
    } = {},
  ) => setActiveToolImpl.call(this.controllerContext, tool, opts);
  setOpenDialog = setOpenDialogImpl.bind(this.controllerContext);
  private isTouchScreenMultiTouchGesture =
    isTouchScreenMultiTouchGestureImpl.bind(this.controllerContext);
  public getName = getNameImpl.bind(this.controllerContext);
  private onGestureStart = withBatchedUpdates(
    onGestureStartImpl.bind(this.controllerContext),
  );
  private onGestureChange = withBatchedUpdates(
    onGestureChangeImpl.bind(this.controllerContext),
  );
  private onGestureEnd = withBatchedUpdates(
    onGestureEndImpl.bind(this.controllerContext),
  );
  private handleTextWysiwyg(
    element: NonDeleted<ExcalidrawTextElement>,
    arg1: {
      isExistingElement?: boolean;
      /**
       * supply null if no caret positioning is desired, and instead
       * text should be auto-selected
       */
      initialCaretSceneCoords?: { x: number; y: number } | null;
    },
  ) {
    return handleTextWysiwygImpl.call(this.controllerContext, element, arg1);
  }
  private deselectElements() {
    return deselectElementsImpl.call(this.controllerContext);
  }
  private getSelectedTextElement(
    container?: ExcalidrawTextContainer | null,
  ): NonDeleted<ExcalidrawTextElement> | null {
    return getSelectedTextElementImpl.call(this.controllerContext, container);
  }
  private getSelectedTextEditingContainerAtPosition(
    hitElement: NonDeletedExcalidrawElement | null,
    sceneCoords: { x: number; y: number },
  ): ExcalidrawTextContainer | null | undefined {
    return getSelectedTextEditingContainerAtPositionImpl.call(
      this.controllerContext,
      hitElement,
      sceneCoords,
    );
  }
  getTextElementAtPosition(
    x: number,
    y: number,
  ): NonDeleted<ExcalidrawTextElement> | null {
    return getTextElementAtPositionImpl.call(this.controllerContext, x, y);
  }
  private isHittingTextAutoResizeHandle = (
    selectedElements: NonDeleted<ExcalidrawElement>[],
    point: Readonly<{ x: number; y: number }>,
  ): boolean =>
    isHittingTextAutoResizeHandleImpl.call(
      this.controllerContext,
      selectedElements,
      point,
    );
  private handleTextAutoResizeHandlePointerDown =
    handleTextAutoResizeHandlePointerDownImpl.bind(this.controllerContext);
  public getElementAtPosition(
    x: number,
    y: number,
    opts?: (
      | {
          includeBoundTextElement?: boolean;
          includeLockedElements?: boolean;
        }
      | {
          allHitElements: NonDeleted<ExcalidrawElement>[];
        }
    ) & {
      preferSelected?: boolean;
    },
  ): NonDeleted<ExcalidrawElement> | null {
    return getElementAtPositionImpl.call(this.controllerContext, x, y, opts);
  }
  getElementsAtPosition(
    x: number,
    y: number,
    opts?: {
      includeBoundTextElement?: boolean;
      includeLockedElements?: boolean;
    },
  ): NonDeleted<ExcalidrawElement>[] {
    return getElementsAtPositionImpl.call(this.controllerContext, x, y, opts);
  }
  getElementHitThreshold(element: ExcalidrawElement) {
    return getElementHitThresholdImpl.call(this.controllerContext, element);
  }
  hitElement(
    x: number,
    y: number,
    element: NonDeletedExcalidrawElement,
    considerBoundingBox = true,
  ) {
    return hitElementImpl.call(
      this.controllerContext,
      x,
      y,
      element,
      considerBoundingBox,
    );
  }
  getTextBindableContainerAtPosition(x: number, y: number) {
    return getTextBindableContainerAtPositionImpl.call(
      this.controllerContext,
      x,
      y,
    );
  }
  private isEditingTextContent() {
    return isEditingTextContentImpl.call(this.controllerContext);
  }
  private startTextEditing = startTextEditingImpl.bind(this.controllerContext);
  private startImageCropping = startImageCroppingImpl.bind(
    this.controllerContext,
  );
  private finishImageCropping = finishImageCroppingImpl.bind(
    this.controllerContext,
  );
  private shouldHandleBrowserCanvasDoubleClick =
    shouldHandleBrowserCanvasDoubleClickImpl.bind(this.controllerContext);
  private handleCanvasDoubleClick = handleCanvasDoubleClickImpl.bind(
    this.controllerContext,
  );
  private handleCanvasClick = handleCanvasClickImpl.bind(
    this.controllerContext,
  );
  private getElementLinkAtPosition = (
    scenePointer: Readonly<{ x: number; y: number }>,
    hitElementMightBeLocked: NonDeletedExcalidrawElement | null,
  ): NonDeletedExcalidrawElement | undefined =>
    getElementLinkAtPositionImpl.call(
      this.controllerContext,
      scenePointer,
      hitElementMightBeLocked,
    );
  private handleElementLinkClick = handleElementLinkClickImpl.bind(
    this.controllerContext,
  );
  private applyElementLinkHoverAffordance = (): boolean =>
    applyElementLinkHoverAffordanceImpl.call(this.controllerContext);
  private maybeHandleElementLinkClick = (
    event: React.PointerEvent<HTMLCanvasElement>,
    scenePointer: { x: number; y: number },
  ): boolean =>
    maybeHandleElementLinkClickImpl.call(
      this.controllerContext,
      event,
      scenePointer,
    );
  private handleInteractiveContentPointerMove =
    handleInteractiveContentPointerMoveImpl.bind(this.controllerContext);
  private handleInteractiveContentPointerUp =
    handleInteractiveContentPointerUpImpl.bind(this.controllerContext);
  public getTopLayerFrameAtSceneCoords = getTopLayerFrameAtSceneCoordsImpl.bind(
    this.controllerContext,
  );
  private updateFrameToHighlight = updateFrameToHighlightImpl.bind(
    this.controllerContext,
  );
  private maybeUpdateFrameToHighlightOnPointerMove =
    maybeUpdateFrameToHighlightOnPointerMoveImpl.bind(this.controllerContext);
  public insertNewElements = insertNewElementsImpl.bind(this.controllerContext);
  public insertNewElement = insertNewElementImpl.bind(this.controllerContext);
  private handleCanvasPointerMove = handleCanvasPointerMoveImpl.bind(
    this.controllerContext,
  );
  private handleEraser = handleEraserImpl.bind(this.controllerContext);
  private handleTouchMove = handleTouchMoveImpl.bind(this.controllerContext);
  handleHoverSelectedLinearElement(
    linearElementEditor: LinearElementEditor,
    scenePointerX: number,
    scenePointerY: number,
  ) {
    return handleHoverSelectedLinearElementImpl.call(
      this.controllerContext,
      linearElementEditor,
      scenePointerX,
      scenePointerY,
    );
  }
  private handleCanvasPointerDown = handleCanvasPointerDownImpl.bind(
    this.controllerContext,
  );
  private handleCanvasPointerUp = handleCanvasPointerUpImpl.bind(
    this.controllerContext,
  );
  private maybeOpenContextMenuAfterPointerDownOnTouchDevices = (
    event: React.PointerEvent<HTMLElement>,
  ): void =>
    maybeOpenContextMenuAfterPointerDownOnTouchDevicesImpl.call(
      this.controllerContext,
      event,
    );
  private resetContextMenuTimer = resetContextMenuTimerImpl.bind(
    this.controllerContext,
  );
  private maybeCleanupAfterMissingPointerUp =
    maybeCleanupAfterMissingPointerUpImpl.bind(this.controllerContext);
  public handleCanvasPanUsingWheelOrSpaceDrag = (
    event: React.PointerEvent<HTMLElement> | MouseEvent,
  ): boolean =>
    handleCanvasPanUsingWheelOrSpaceDragImpl.call(
      this.controllerContext,
      event,
    );
  private updateGestureOnPointerDown(
    event: React.PointerEvent<HTMLElement>,
  ): void {
    return updateGestureOnPointerDownImpl.call(this.controllerContext, event);
  }
  private updateMultiTouchGesture = updateMultiTouchGestureImpl.bind(
    this.controllerContext,
  );
  private initialPointerDownState(
    event: React.PointerEvent<HTMLElement>,
  ): PointerDownState {
    return initialPointerDownStateImpl.call(this.controllerContext, event);
  }
  private handleDraggingScrollBar(
    event: React.PointerEvent<HTMLElement>,
    pointerDownState: PointerDownState,
  ): boolean {
    return handleDraggingScrollBarImpl.call(
      this.controllerContext,
      event,
      pointerDownState,
    );
  }
  private clearSelectionIfNotUsingSelection = (): void =>
    clearSelectionIfNotUsingSelectionImpl.call(this.controllerContext);
  private handleSelectionOnPointerDown = (
    event: React.PointerEvent<HTMLElement>,
    pointerDownState: PointerDownState,
  ): boolean =>
    handleSelectionOnPointerDownImpl.call(
      this.controllerContext,
      event,
      pointerDownState,
    );
  private isASelectedElement(hitElement: ExcalidrawElement | null): boolean {
    return isASelectedElementImpl.call(this.controllerContext, hitElement);
  }
  private isHittingCommonBoundingBoxOfSelectedElements(
    point: Readonly<{ x: number; y: number }>,
    selectedElements: readonly ExcalidrawElement[],
  ): boolean {
    return isHittingCommonBoundingBoxOfSelectedElementsImpl.call(
      this.controllerContext,
      point,
      selectedElements,
    );
  }
  private handleTextOnPointerDown = (
    event: React.PointerEvent<HTMLElement>,
    pointerDownState: PointerDownState,
  ): void =>
    handleTextOnPointerDownImpl.call(
      this.controllerContext,
      event,
      pointerDownState,
    );
  private handleFreeDrawElementOnPointerDown =
    handleFreeDrawElementOnPointerDownImpl.bind(this.controllerContext);
  public insertIframeElement = insertIframeElementImpl.bind(
    this.controllerContext,
  );
  public insertEmbeddableElement = insertEmbeddableElementImpl.bind(
    this.controllerContext,
  );
  private newImagePlaceholder = newImagePlaceholderImpl.bind(
    this.controllerContext,
  );
  private handleLinearElementOnPointerDown = (
    event: React.PointerEvent<HTMLElement>,
    elementType: ExcalidrawLinearElement["type"],
    pointerDownState: PointerDownState,
  ): void =>
    handleLinearElementOnPointerDownImpl.call(
      this.controllerContext,
      event,
      elementType,
      pointerDownState,
    );
  private getCurrentItemRoundness(
    elementType:
      | "selection"
      | "rectangle"
      | "diamond"
      | "ellipse"
      | "iframe"
      | "embeddable",
  ) {
    return getCurrentItemRoundnessImpl.call(
      this.controllerContext,
      elementType,
    );
  }
  private getCurrentItemStrokeWidth(elementType: ExcalidrawElement["type"]) {
    return getCurrentItemStrokeWidthImpl.call(
      this.controllerContext,
      elementType,
    );
  }
  private createGenericElementOnPointerDown = (
    elementType: ExcalidrawGenericElement["type"] | "embeddable",
    pointerDownState: PointerDownState,
  ): void =>
    createGenericElementOnPointerDownImpl.call(
      this.controllerContext,
      elementType,
      pointerDownState,
    );
  private createFrameElementOnPointerDown = (
    pointerDownState: PointerDownState,
    type: Extract<ToolType, "frame" | "magicframe">,
  ): void =>
    createFrameElementOnPointerDownImpl.call(
      this.controllerContext,
      pointerDownState,
      type,
    );
  private maybeCacheReferenceSnapPoints(
    event: KeyboardModifiersObject,
    selectedElements: readonly NonDeletedExcalidrawElement[],
    recomputeAnyways: boolean = false,
  ) {
    return maybeCacheReferenceSnapPointsImpl.call(
      this.controllerContext,
      event,
      selectedElements,
      recomputeAnyways,
    );
  }
  private maybeCacheVisibleGaps(
    event: KeyboardModifiersObject,
    selectedElements: readonly NonDeletedExcalidrawElement[],
    recomputeAnyways: boolean = false,
  ) {
    return maybeCacheVisibleGapsImpl.call(
      this.controllerContext,
      event,
      selectedElements,
      recomputeAnyways,
    );
  }
  private onKeyDownFromPointerDownHandler(
    pointerDownState: PointerDownState,
  ): (event: KeyboardEvent) => void {
    return onKeyDownFromPointerDownHandlerImpl.call(
      this.controllerContext,
      pointerDownState,
    );
  }
  private onKeyUpFromPointerDownHandler(
    pointerDownState: PointerDownState,
  ): (event: KeyboardEvent) => void {
    return onKeyUpFromPointerDownHandlerImpl.call(
      this.controllerContext,
      pointerDownState,
    );
  }
  private onPointerMoveFromPointerDownHandler(
    pointerDownState: PointerDownState,
  ) {
    return onPointerMoveFromPointerDownHandlerImpl.call(
      this.controllerContext,
      pointerDownState,
    );
  }
  private handlePointerMoveOverScrollbars(
    event: PointerEvent,
    pointerDownState: PointerDownState,
  ): boolean {
    return handlePointerMoveOverScrollbarsImpl.call(
      this.controllerContext,
      event,
      pointerDownState,
    );
  }
  private onPointerUpFromPointerDownHandler(
    pointerDownState: PointerDownState,
  ): (event: PointerEvent) => void {
    return onPointerUpFromPointerDownHandlerImpl.call(
      this.controllerContext,
      pointerDownState,
    );
  }
  private restoreReadyToEraseElements = restoreReadyToEraseElementsImpl.bind(
    this.controllerContext,
  );
  private eraseElements = eraseElementsImpl.bind(this.controllerContext);
  private initializeImage = initializeImageImpl.bind(this.controllerContext);
  private getLatestInitializedImageElement =
    getLatestInitializedImageElementImpl.bind(this.controllerContext);
  private onImageToolbarButtonClick = onImageToolbarButtonClickImpl.bind(
    this.controllerContext,
  );
  private getImageNaturalDimensions = getImageNaturalDimensionsImpl.bind(
    this.controllerContext,
  );
  private updateImageCache = (
    elements: readonly InitializedExcalidrawImageElement[],
    files = this.files,
  ) => updateImageCacheImpl.call(this.controllerContext, elements, files);
  private addNewImagesToImageCache = (
    imageElements: InitializedExcalidrawImageElement[] = getInitializedImageElements(
      this.scene.getNonDeletedElements(),
    ),
    files: BinaryFiles = this.files,
  ) =>
    addNewImagesToImageCacheImpl.call(
      this.controllerContext,
      imageElements,
      files,
    );
  private scheduleImageRefresh = throttle(
    scheduleImageRefreshImpl.bind(this.controllerContext),
    IMAGE_RENDER_TIMEOUT,
  );
  private clearSelection(hitElement: ExcalidrawElement | null): void {
    return clearSelectionImpl.call(this.controllerContext, hitElement);
  }
  private handleInteractiveCanvasRef = handleInteractiveCanvasRefImpl.bind(
    this.controllerContext,
  );
  private insertImages = insertImagesImpl.bind(this.controllerContext);
  private handleAppOnDrop = handleAppOnDropImpl.bind(this.controllerContext);
  loadFileToCanvas = loadFileToCanvasImpl.bind(this.controllerContext);
  private handleCanvasContextMenu = handleCanvasContextMenuImpl.bind(
    this.controllerContext,
  );
  private maybeDragNewGenericElement = (
    pointerDownState: PointerDownState,
    event: MouseEvent | KeyboardEvent,
    informMutation = true,
  ): void =>
    maybeDragNewGenericElementImpl.call(
      this.controllerContext,
      pointerDownState,
      event,
      informMutation,
    );
  private maybeHandleCrop = (
    pointerDownState: PointerDownState,
    event: MouseEvent | KeyboardEvent,
  ): boolean =>
    maybeHandleCropImpl.call(this.controllerContext, pointerDownState, event);
  private maybeHandleResize = (
    pointerDownState: PointerDownState,
    event: MouseEvent | KeyboardEvent,
  ): boolean =>
    maybeHandleResizeImpl.call(this.controllerContext, pointerDownState, event);
  private getContextMenuItems = (
    type: "canvas" | "element",
  ): ContextMenuItems =>
    getContextMenuItemsImpl.call(this.controllerContext, type);
  private handleWheel = withBatchedUpdates(
    handleWheelImpl.bind(this.controllerContext),
  );
  getTextWysiwygSnappedToCenterPosition(
    x: number,
    y: number,
    appState: AppState,
    container?: ExcalidrawTextContainer | null,
  ) {
    return getTextWysiwygSnappedToCenterPositionImpl.call(
      this.controllerContext,
      x,
      y,
      appState,
      container,
    );
  }
  private savePointer = savePointerImpl.bind(this.controllerContext);
  private resetShouldCacheIgnoreZoomDebounced = debounce(
    resetShouldCacheIgnoreZoomDebouncedImpl.bind(this.controllerContext),
    300,
  );
  private updateDOMRect = updateDOMRectImpl.bind(this.controllerContext);
  public refresh = refreshImpl.bind(this.controllerContext);
  private getCanvasOffsets(): Pick<AppState, "offsetTop" | "offsetLeft"> {
    return getCanvasOffsetsImpl.call(this.controllerContext);
  }
  watchState = watchStateImpl.bind(this.controllerContext);
  private async updateLanguage() {
    return updateLanguageImpl.call(this.controllerContext);
  }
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
