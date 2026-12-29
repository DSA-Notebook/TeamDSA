import type { ActionManager } from "../../actions/manager";
import type { ActionResult } from "../../actions/types";
import type { ClipboardData, ParsedDataTransferFile, PastedMixedContent } from "../../clipboard";
import type { ExportedElements } from "../../data";
import type { WritableAtom } from "../../editor-jotai";
import type { EraserTrail } from "../../eraser";
import type { Fonts } from "../../fonts";
import type { History } from "../../history";
import type { LaserTrails } from "../../laserTrails";
import type { LassoTrail } from "../../lasso";
import type { Renderer } from "../../scene/Renderer";
import type { RenderInteractiveSceneCallback } from "../../scene/types";
import type { AppClassProperties, AppProps, AppState, BinaryFileData, BinaryFiles, ElementsPendingErasure, EmbedsValidationStatus, ExcalidrawImperativeAPI, ExcalidrawImperativeAPIEventMap, FrameNameBoundsCache, GenerateDiagramToCode, GestureEvent, KeyboardModifiersObject, LibraryItems, OnUserFollowedPayload, PointerDownState, SceneData, SidebarName, SidebarTabName, ToolType, UIConfig } from "../../types";
import type { SetViewportOptions } from "../../viewport";
import type { textWysiwyg } from "../../wysiwyg/textWysiwyg";
import type App from "../App";
import type { AppArrowText } from "../App.arrowText";
import type { AppBucketFill } from "../App.bucketFill";
import type { AppCursor } from "../App.cursor";
import type { AppDrawShape } from "../App.drawshape";
import type { AppFlowchart } from "../App.flowchart";
import type { AppViewport } from "../App.viewport";
import type { AppStateObserver, OnStateChange } from "../AppStateObserver";
import type { ContextMenuItems } from "../ContextMenu";
import type { CursorHints } from "../CursorHint";
import type { editorLifecycleEventBehavior } from "./appContexts";
import type { AppEventBus, EditorInterface, Emitter, EXPORT_IMAGE_TYPES, StylesPanelMode } from "@excalidraw/common";
import type { Mutable } from "@excalidraw/common/utility-types";
import type { ApplyToOptions, ArrowEndpoint, ElementUpdate, LinearElementEditor, Scene, Store, StoreDelta } from "@excalidraw/element";
import type { ExcalidrawArrowElement, ExcalidrawElement, ExcalidrawEmbeddableElement, ExcalidrawFrameLikeElement, ExcalidrawFreeDrawElement, ExcalidrawGenericElement, ExcalidrawIframeElement, ExcalidrawIframeLikeElement, ExcalidrawImageElement, ExcalidrawLinearElement, ExcalidrawMagicFrameElement, ExcalidrawTextContainer, ExcalidrawTextElement, FileId, InitializedExcalidrawImageElement, MagicGenerationData, NonDeleted, NonDeletedExcalidrawElement, SceneElementsMap } from "@excalidraw/element/types";
import type React from "react";
import type { RoughCanvas } from "roughjs/bin/canvas";

export interface AppControllerCtx extends React.Component<AppProps, AppState> {
  canvas: AppClassProperties["canvas"];
  interactiveCanvas: AppClassProperties["interactiveCanvas"];
  sessionExportThemeOverride: AppState["theme"] | undefined;
  rc: RoughCanvas;
  unmounted: boolean;
  actionManager: ActionManager;
  editorInterface: EditorInterface;
  stylesPanelMode: StylesPanelMode;
  excalidrawContainerRef: React.RefObject<HTMLDivElement | null>;
  readonly ownerDocument: Document;
  readonly ownerWindow: Window & typeof globalThis;
  scene: Scene;
  fonts: Fonts;
  renderer: Renderer;
  visibleElements: readonly NonDeletedExcalidrawElement[];
  hasRenderableElements: boolean;
  resizeObserver: ResizeObserver | undefined;
  library: AppClassProperties["library"];
  libraryItemsFromStorage: LibraryItems | undefined;
  id: string;
  store: Store;
  history: History;
  excalidrawContainerValue: {
    container: HTMLDivElement | null;
    id: string;
  };
  files: BinaryFiles;
  imageCache: AppClassProperties["imageCache"];
  iFrameRefs: Map<ExcalidrawElement["id"], HTMLIFrameElement>;
  embedsValidationStatus: EmbedsValidationStatus;
  initializedEmbeds: any;
  elementsPendingErasure: ElementsPendingErasure;
  _initialized: boolean;
  readonly editorLifecycleEvents: AppEventBus<ExcalidrawImperativeAPIEventMap, typeof editorLifecycleEventBehavior>;
  onEvent: any;
  appStateObserver: AppStateObserver;
  onStateChange: OnStateChange;
  bucketFill: AppBucketFill;
  flowchart: AppFlowchart;
  cursor: AppCursor;
  arrowText: AppArrowText;
  viewport: AppViewport;
  bindModeHandler: ReturnType<typeof setTimeout> | null;
  textWysiwygSubmitHandler: ReturnType<typeof textWysiwyg> | null;
  hitLinkElement?: NonDeletedExcalidrawElement;
  lastPointerDownEvent: React.PointerEvent<HTMLElement> | null;
  lastPointerUpEvent: React.PointerEvent<HTMLElement> | PointerEvent | null;
  lastPointerUpIsDoubleClick: boolean;
  lastPointerMoveEvent: PointerEvent | null;
  lastPointerMoveCoords: { x: number; y: number } | null;
  lastCompletedCanvasClicks: { x: number; y: number }[];
  previousPointerMoveCoords: { x: number; y: number } | null;
  drawShape: AppDrawShape;
  laserTrails: LaserTrails;
  eraserTrail: EraserTrail;
  lassoTrail: LassoTrail;
  cursorHints: CursorHints;
  onChangeEmitter: Emitter<[elements: readonly ExcalidrawElement[], appState: AppState, files: BinaryFiles]>;
  onPointerDownEmitter: Emitter<[activeTool: AppState["activeTool"], pointerDownState: PointerDownState, event: React.PointerEvent<HTMLElement>]>;
  onPointerUpEmitter: Emitter<[activeTool: AppState["activeTool"], pointerDownState: PointerDownState, event: PointerEvent]>;
  onUserFollowEmitter: Emitter<[payload: OnUserFollowedPayload]>;
  onScrollChangeEmitter: Emitter<[scrollX: number, scrollY: number, zoom: AppState["zoom"]]>;
  missingPointerEventCleanupEmitter: Emitter<[event: PointerEvent | null]>;
  onRemoveEventListenersEmitter: Emitter<[]>;
  api: ExcalidrawImperativeAPI;
  createExcalidrawAPI(): ExcalidrawImperativeAPI;
  isInteractionEnabled(props?: Pick<AppProps, "interaction">): boolean;
  isLinksEnabled(props?: Pick<AppProps, "interaction">): boolean;
  isNavigationEnabled(props?: Pick<AppProps, "interaction">): boolean;
  isEmbedsEnabled(props?: Pick<AppProps, "interaction">): boolean;
  isBrowserZoomEnabled(props?: Pick<AppProps, "interaction">): boolean;
  isToolSupported: <T extends ToolType | "custom">(tool: T, props?: Pick<AppProps, "interaction" | "UIOptions">) => boolean;
  isToolLocked(): boolean;
  isActiveToolPointerCapturing(): boolean;
  isDefaultUIEnabled(props?: Pick<AppProps, "ui">): boolean;
  isUIControlEnabled(control: keyof UIConfig["enabled"], props?: Pick<AppProps, "ui">): boolean;
  updateEditorAtom: <Value, Args extends unknown[], Result>(atom: WritableAtom<Value, Args, Result>, ...args: Args) => Result;
  onWindowMessage: (event: MessageEvent) => any;
  handleSkipBindMode(): any;
  resetDelayedBindMode(): any;
  previousHoveredBindableElement: NonDeletedExcalidrawElement | null;
  handleDelayedBindModeChange(arrow: ExcalidrawArrowElement, hoveredElement: NonDeletedExcalidrawElement | null): any;
  cacheEmbeddableRef(element: ExcalidrawIframeLikeElement, ref: HTMLIFrameElement | null): any;
  getEffectiveGridSize: () => any;
  getTextCreationGridPoint: (x: number, y: number) => any;
  getHTMLIFrameElement(element: ExcalidrawIframeLikeElement): HTMLIFrameElement | undefined;
  isIframeLikeInteractive(element: ExcalidrawElement): boolean;
  handleIframeLikeElementHover: ({
    hitElement,
    scenePointer,
    moveEvent,
  }: {
    hitElement: NonDeleted<ExcalidrawElement> | null;
    scenePointer: { x: number; y: number };
    moveEvent: React.PointerEvent<HTMLCanvasElement>;
  }) => boolean;
  handleIframeLikeCenterClick(): boolean;
  isDoubleClick: (lastPointerEvent: | PointerEvent
      | React.PointerEvent<HTMLElement>
      | undefined
      | null, currentPointerEvent: PointerEvent | React.PointerEvent<HTMLElement>) => any;
  isIframeLikeElementCenter(el: ExcalidrawIframeLikeElement | null, event: React.PointerEvent<HTMLElement> | PointerEvent, sceneX: number, sceneY: number): any;
  updateEmbedValidationStatus: (element: ExcalidrawEmbeddableElement, status: boolean) => any;
  updateEmbeddables: () => any;
  renderEmbeddables(): any;
  getFrameNameDOMId: (frameElement: ExcalidrawElement) => any;
  frameNameBoundsCache: FrameNameBoundsCache;
  resetEditingFrame: (frame: ExcalidrawFrameLikeElement | null) => any;
  renderFrameNames: () => any;
  toggleOverscrollBehavior: (event: React.PointerEvent) => any;
  render(): any;
  focusContainer: AppClassProperties["focusContainer"];
  getSceneElementsIncludingDeleted: () => any;
  getSceneElementsMapIncludingDeleted: () => any;
  getSceneElements: () => any;
  onInsertElements: (elements: readonly ExcalidrawElement[]) => any;
  onExportImage: (type: keyof typeof EXPORT_IMAGE_TYPES, elements: ExportedElements, opts: { exportingFrame: NonDeleted<ExcalidrawFrameLikeElement> | null }) => any;
  magicGenerations: any;
  updateMagicGeneration: ({
    frameElement,
    data,
  }: {
    frameElement: ExcalidrawIframeElement;
    data: MagicGenerationData;
  }) => any;
  plugins: {
    diagramToCode?: {
      generate: GenerateDiagramToCode;
    };
  };
  setPlugins(plugins: Partial<App["plugins"]>): any;
  onMagicFrameGenerate(magicFrame: Readonly<NonDeleted<ExcalidrawMagicFrameElement>>, source: "button" | "upstream"): any;
  onIframeSrcCopy(element: ExcalidrawIframeElement): any;
  onMagicframeToolSelect: () => any;
  openEyeDropper: ({ type }: { type: "stroke" | "background" }) => any;
  dismissLinearEditor: () => any;
  syncActionResult: (actionResult: ActionResult) => any;
  scheduleCapture: () => any;
  onBlur: () => any;
  onUnload: () => any;
  disableEvent: EventListener;
  preventBrowserZoomWheel: (event: WheelEvent) => any;
  handleNavigationModeKeyDown: (event: KeyboardEvent) => any;
  maybeHandlePageScrollKeyDown: (event: KeyboardEvent | React.KeyboardEvent) => boolean;
  preventBrowserZoomKeyDown: (event: KeyboardEvent) => any;
  terminateActiveInteraction: () => any;
  handleInteractionStateChange: (prevProps: AppProps, prevState: AppState) => any;
  isSameForcedTool: (a: { type: string; customType?: string | null } | null | undefined, b: { type: string; customType?: string | null } | null | undefined) => any;
  handleForcedToolChange: (prevProps: AppProps, prevState: AppState) => any;
  resetHistory: () => any;
  undoCanvasHistory: () => boolean;
  redoCanvasHistory: () => boolean;
  resetStore: () => any;
  resetScene: (opts?: { resetLoadingState: boolean }) => any;
  initializeScene: () => any;
  getFormFactor: (editorWidth: number, editorHeight: number) => any;
  refreshEditorInterface: () => any;
  reconcileStylesPanelMode: (nextEditorInterface: EditorInterface) => any;
  setDesktopUIMode: (mode: EditorInterface["desktopUIMode"]) => any;
  clearImageShapeCache(filesMap?: BinaryFiles): any;
  componentDidMount(): any;
  componentWillUnmount(): any;
  onResize: () => any;
  onFullscreenChange: () => any;
  removeEventListeners(): any;
  addEventListeners(): any;
  componentDidUpdate(prevProps: AppProps, prevState: AppState): any;
  renderInteractiveSceneCallback: ({
    scrollBars,
  }: RenderInteractiveSceneCallback) => any;
  onScroll: () => any;
  onCut: (event: ClipboardEvent) => any;
  onCopy: (event: ClipboardEvent) => any;
  onTouchStart: (event: TouchEvent) => any;
  onTouchEnd: (event: TouchEvent) => any;
  insertClipboardContent(data: ClipboardData, dataTransferFiles: ParsedDataTransferFile[], isPlainPaste: boolean): any;
  pasteFromClipboard: (event: ClipboardEvent) => any;
  addElementsFromPasteOrLibrary: (opts: {
    elements: readonly ExcalidrawElement[];
    files: BinaryFiles | null;
    position: { clientX: number; clientY: number } | "cursor" | "center";
    retainSeed?: boolean;
    fit?: SetViewportOptions["fit"];
    preserveFrameChildrenOrder?: boolean;
  }) => any;
  addElementsFromMixedContentPaste(mixedContent: PastedMixedContent, {
      isPlainPaste,
      sceneX,
      sceneY,
    }: { isPlainPaste: boolean; sceneX: number; sceneY: number }): any;
  addTextFromPaste(text: string, isPlainPaste?: boolean): any;
  setAppState: React.Component<any, AppState>["setState"];
  removePointer: (event: React.PointerEvent<HTMLElement> | PointerEvent) => any;
  toggleLock: (source?: "keyboard" | "ui") => any;
  updateFrameRendering: (opts: | Partial<AppState["frameRendering"]>
      | ((
          prevState: AppState["frameRendering"],
        ) => Partial<AppState["frameRendering"]>)) => any;
  togglePenMode: (force: boolean | null) => any;
  revealIfHidden: (elements: NonDeletedExcalidrawElement[]) => any;
  emitUserFollowIntent: (payload: OnUserFollowedPayload) => any;
  requestUnfollow: () => any;
  setToast: (toast: AppState["toast"]) => any;
  restoreFileFromShare: () => any;
  addFiles: ExcalidrawImperativeAPI["addFiles"];
  addMissingFiles: (files: BinaryFiles | BinaryFileData[], replace?: boolean) => any;
  updateScene: <K extends keyof AppState>(sceneData: {
      elements?: SceneData["elements"];
      appState?: Pick<AppState, K> | null;
      collaborators?: SceneData["collaborators"];
      /**
       *  Controls which updates should be captured by the `Store`. Captured updates are emmitted and listened to by other components, such as `History` for undo / redo purposes.
       *
       *  - `CaptureUpdateAction.IMMEDIATELY`: Updates are immediately undoable. Use for most local updates.
       *  - `CaptureUpdateAction.NEVER`: Updates never make it to undo/redo stack. Use for remote updates or scene initialization.
       *  - `CaptureUpdateAction.EVENTUALLY`: Updates will be eventually be captured as part of a future increment.
       *
       * Check [API docs](https://docs.excalidraw.com/docs/@excalidraw/excalidraw/api/props/excalidraw-api#captureUpdate) for more details.
       *
       * @default CaptureUpdateAction.EVENTUALLY
       */
      captureUpdate?: SceneData["captureUpdate"];
    }) => any;
  applyDeltas: (deltas: StoreDelta[], options?: ApplyToOptions) => [SceneElementsMap, AppState, boolean];
  mutateElement: <TElement extends Mutable<ExcalidrawElement>>(element: TElement, updates: ElementUpdate<TElement>, informMutation?: boolean) => any;
  triggerRender: (force?: boolean) => any;
  toggleSidebar: ({
    name,
    tab,
    force,
  }: {
    name: SidebarName | null;
    tab?: SidebarTabName;
    force?: boolean;
  }) => boolean;
  updateCurrentCursorPosition: (event: MouseEvent) => any;
  onKeyDown: (event: React.KeyboardEvent | KeyboardEvent) => any;
  onKeyUp: (event: KeyboardEvent) => any;
  setActiveTool: (tool: ({ type: ToolType } | { type: "custom"; customType: string }) & {
      locked?: boolean;
      fromSelection?: boolean;
    }, opts?: {
      keepSelection?: boolean;
      /**
       * When `true`, re-activating an already-active toggle tool (see
       * `TOGGLE_TOOLS`) switches back to the previously active tool.
       * Activation is idempotent by default; toggle tools always record the
       * previously active tool regardless (so ESC and the next `toggle`
       * activation can switch back to it).
       */
      toggle?: boolean;
    }) => any;
  setOpenDialog: (dialogType: AppState["openDialog"]) => any;
  isTouchScreenMultiTouchGesture: () => any;
  getName: () => any;
  onGestureStart: (event: GestureEvent) => any;
  onGestureChange: (event: GestureEvent) => any;
  onGestureEnd: (event: GestureEvent) => any;
  handleTextWysiwyg(element: NonDeleted<ExcalidrawTextElement>, opts: {
      isExistingElement?: boolean;
      /**
       * supply null if no caret positioning is desired, and instead
       * text should be auto-selected
       */
      initialCaretSceneCoords?: { x: number; y: number } | null;
    }): any;
  deselectElements(): any;
  getSelectedTextElement(container?: ExcalidrawTextContainer | null): NonDeleted<ExcalidrawTextElement> | null;
  getSelectedTextEditingContainerAtPosition(hitElement: NonDeletedExcalidrawElement | null, sceneCoords: { x: number; y: number }): ExcalidrawTextContainer | null | undefined;
  getTextElementAtPosition(x: number, y: number): NonDeleted<ExcalidrawTextElement> | null;
  isHittingTextAutoResizeHandle: (selectedElements: NonDeleted<ExcalidrawElement>[], point: Readonly<{ x: number; y: number }>) => boolean;
  handleTextAutoResizeHandlePointerDown: (selectedElements: NonDeleted<ExcalidrawElement>[], point: Readonly<{ x: number; y: number }>) => any;
  getElementAtPosition(x: number, y: number, opts?: (
      | {
          includeBoundTextElement?: boolean;
          includeLockedElements?: boolean;
        }
      | {
          allHitElements: NonDeleted<ExcalidrawElement>[];
        }
    ) & {
      preferSelected?: boolean;
    }): NonDeleted<ExcalidrawElement> | null;
  getElementsAtPosition(x: number, y: number, opts?: {
      includeBoundTextElement?: boolean;
      includeLockedElements?: boolean;
    }): NonDeleted<ExcalidrawElement>[];
  getElementHitThreshold(element: ExcalidrawElement): any;
  hitElement(x: number, y: number, element: NonDeletedExcalidrawElement, considerBoundingBox?: boolean): any;
  getTextBindableContainerAtPosition(x: number, y: number): ExcalidrawTextContainer | null;
  isEditingTextContent(): any;
  startTextEditing: (opts: {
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
  }) => any;
  startImageCropping: (image: ExcalidrawImageElement) => any;
  finishImageCropping: () => any;
  shouldHandleBrowserCanvasDoubleClick: (type: string) => any;
  handleCanvasDoubleClick: (event: Pick<
      React.MouseEvent<HTMLCanvasElement>,
      | "type"
      | "clientX"
      | "clientY"
      | "altKey"
      | "ctrlKey"
      | "metaKey"
      | "shiftKey"
    >) => any;
  handleCanvasClick: (event: React.MouseEvent<HTMLCanvasElement>) => any;
  getElementLinkAtPosition: (scenePointer: Readonly<{ x: number; y: number }>, hitElementMightBeLocked: NonDeletedExcalidrawElement | null) => NonDeletedExcalidrawElement | undefined;
  handleElementLinkClick: (event: React.PointerEvent<HTMLCanvasElement>) => any;
  applyElementLinkHoverAffordance: () => boolean;
  maybeHandleElementLinkClick: (event: React.PointerEvent<HTMLCanvasElement>, scenePointer: { x: number; y: number }) => boolean;
  handleInteractiveContentPointerMove: (event: React.PointerEvent<HTMLCanvasElement>) => any;
  handleInteractiveContentPointerUp: (event: React.PointerEvent<HTMLCanvasElement>) => any;
  getTopLayerFrameAtSceneCoords: (sceneCoords: {
      x: number;
      y: number;
    }, opts?: {
      /** to exclude selected elements when dragging, etc. */
      excludeElementIds?: AppState["selectedElementIds"];
      currentFrameId?: ExcalidrawElement["frameId"];
    }) => any;
  updateFrameToHighlight: (frameToHighlight: AppState["frameToHighlight"]) => any;
  maybeUpdateFrameToHighlightOnPointerMove: (sceneCoords: { x: number; y: number }, isOverScrollBar: boolean) => any;
  insertNewElements: (elements: readonly ExcalidrawElement[]) => any;
  insertNewElement: (element: ExcalidrawElement) => any;
  handleCanvasPointerMove: (event: React.PointerEvent<HTMLCanvasElement>) => any;
  handleEraser: (event: PointerEvent, scenePointer: { x: number; y: number }) => any;
  handleTouchMove: (event: React.TouchEvent<HTMLCanvasElement>) => any;
  handleHoverSelectedLinearElement(linearElementEditor: LinearElementEditor, scenePointerX: number, scenePointerY: number): any;
  handleCanvasPointerDown: (event: React.PointerEvent<HTMLElement>) => any;
  handleCanvasPointerUp: (event: React.PointerEvent<HTMLCanvasElement>) => any;
  maybeOpenContextMenuAfterPointerDownOnTouchDevices: (event: React.PointerEvent<HTMLElement>) => void;
  resetContextMenuTimer: () => any;
  maybeCleanupAfterMissingPointerUp: (event: PointerEvent | null) => any;
  handleCanvasPanUsingWheelOrSpaceDrag: (event: React.PointerEvent<HTMLElement> | MouseEvent) => boolean;
  updateGestureOnPointerDown(event: React.PointerEvent<HTMLElement>): void;
  updateMultiTouchGesture: (event: React.PointerEvent<HTMLCanvasElement>) => any;
  initialPointerDownState(event: React.PointerEvent<HTMLElement>): PointerDownState;
  handleDraggingScrollBar(event: React.PointerEvent<HTMLElement>, pointerDownState: PointerDownState): boolean;
  clearSelectionIfNotUsingSelection: () => void;
  handleSelectionOnPointerDown: (event: React.PointerEvent<HTMLElement>, pointerDownState: PointerDownState) => boolean;
  isASelectedElement(hitElement: ExcalidrawElement | null): boolean;
  isHittingCommonBoundingBoxOfSelectedElements(point: Readonly<{ x: number; y: number }>, selectedElements: readonly ExcalidrawElement[]): boolean;
  handleTextOnPointerDown: (event: React.PointerEvent<HTMLElement>, pointerDownState: PointerDownState) => void;
  handleFreeDrawElementOnPointerDown: (event: React.PointerEvent<HTMLElement>, elementType: ExcalidrawFreeDrawElement["type"], pointerDownState: PointerDownState) => any;
  insertIframeElement: ({
    sceneX,
    sceneY,
    width,
    height,
  }: {
    sceneX: number;
    sceneY: number;
    width: number;
    height: number;
  }) => any;
  insertEmbeddableElement: ({
    sceneX,
    sceneY,
    link,
  }: {
    sceneX: number;
    sceneY: number;
    link: string;
  }) => any;
  newImagePlaceholder: (opts: {
    sceneX: number;
    sceneY: number;
    addToFrameUnderCursor?: boolean;
  }) => any;
  handleLinearElementOnPointerDown: (event: React.PointerEvent<HTMLElement>, elementType: ExcalidrawLinearElement["type"], pointerDownState: PointerDownState) => void;
  getCurrentItemRoundness(elementType: | "selection"
      | "rectangle"
      | "diamond"
      | "ellipse"
      | "iframe"
      | "embeddable"): any;
  getCurrentItemStrokeWidth(elementType: ExcalidrawElement["type"]): any;
  createGenericElementOnPointerDown: (elementType: ExcalidrawGenericElement["type"] | "embeddable", pointerDownState: PointerDownState) => void;
  createFrameElementOnPointerDown: (pointerDownState: PointerDownState, type: Extract<ToolType, "frame" | "magicframe">) => void;
  maybeCacheReferenceSnapPoints(event: KeyboardModifiersObject, selectedElements: readonly NonDeletedExcalidrawElement[], recomputeAnyways?: boolean): any;
  maybeCacheVisibleGaps(event: KeyboardModifiersObject, selectedElements: readonly NonDeletedExcalidrawElement[], recomputeAnyways?: boolean): any;
  onKeyDownFromPointerDownHandler(pointerDownState: PointerDownState): (event: KeyboardEvent) => void;
  onKeyUpFromPointerDownHandler(pointerDownState: PointerDownState): (event: KeyboardEvent) => void;
  onPointerMoveFromPointerDownHandler(pointerDownState: PointerDownState): any;
  handlePointerMoveOverScrollbars(event: PointerEvent, pointerDownState: PointerDownState): boolean;
  onPointerUpFromPointerDownHandler(pointerDownState: PointerDownState): (event: PointerEvent) => void;
  restoreReadyToEraseElements: () => any;
  eraseElements: () => any;
  initializeImage: (placeholderImageElement: ExcalidrawImageElement, imageFile: File) => any;
  getLatestInitializedImageElement: (imagePlaceholder: ExcalidrawImageElement, fileId: FileId) => any;
  onImageToolbarButtonClick: () => any;
  getImageNaturalDimensions: (imageElement: ExcalidrawImageElement, imageHTML: HTMLImageElement) => any;
  updateImageCache: (elements: readonly InitializedExcalidrawImageElement[], files?: any) => any;
  addNewImagesToImageCache: (imageElements?: InitializedExcalidrawImageElement[], files?: BinaryFiles) => any;
  scheduleImageRefresh: () => any;
  clearSelection(hitElement: ExcalidrawElement | null): void;
  handleInteractiveCanvasRef: (canvas: HTMLCanvasElement | null) => any;
  insertImages: (imageFiles: File[], sceneX: number, sceneY: number) => any;
  handleAppOnDrop: (event: React.DragEvent<HTMLDivElement>) => any;
  loadFileToCanvas: (file: File, fileHandle: FileSystemFileHandle | null) => any;
  handleCanvasContextMenu: (event: React.MouseEvent<HTMLElement | HTMLCanvasElement>) => any;
  maybeDragNewGenericElement: (pointerDownState: PointerDownState, event: MouseEvent | KeyboardEvent, informMutation?: boolean) => void;
  maybeHandleCrop: (pointerDownState: PointerDownState, event: MouseEvent | KeyboardEvent) => boolean;
  maybeHandleResize: (pointerDownState: PointerDownState, event: MouseEvent | KeyboardEvent) => boolean;
  getContextMenuItems: (type: "canvas" | "element") => ContextMenuItems;
  handleWheel: (event: WheelEvent | React.WheelEvent<HTMLDivElement | HTMLCanvasElement>) => any;
  getTextWysiwygSnappedToCenterPosition(x: number, y: number, appState: AppState, container?: ExcalidrawTextContainer | null): any;
  savePointer: (x: number, y: number, button: "up" | "down") => any;
  resetShouldCacheIgnoreZoomDebounced: () => any;
  updateDOMRect: (cb?: () => void) => any;
  refresh: () => any;
  getCanvasOffsets(): Pick<AppState, "offsetTop" | "offsetLeft">;
  watchState: () => any;
  updateLanguage(): any;
}
