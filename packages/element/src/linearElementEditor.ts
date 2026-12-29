import {
  pointFrom,
  pointsEqual,
} from "@excalidraw/math";
import {
  mutateElement,
} from "./mutateElement";
import {
  isElbowArrow,
} from "./typeChecks";
import {
  getElement,
  arePointsEqual,
  getPointGlobalCoordinates,
  getPointsGlobalCoordinates,
  getPointAtIndexGlobalCoordinates,
  pointFromAbsoluteCoords,
  isPointHandle,
  getPointIndexUnderCursor,
  createPointAt,
  getNormalizeElementPointsAndCoords,
  _getShiftLockedDelta,
} from "./linear-editor/coordinates";
import {
  isSegmentTooShort,
  getSegmentMidPoint,
  getEditorMidPoints,
  getSegmentMidpointHitCoords,
  getSegmentMidPointIndex,
} from "./linear-editor/midpoints";
import {
  getPointAtPathParameter,
  getBoundTextElementCenter,
  computeBoundTextElementPosition,
  getBoundTextElementPosition,
  handleBoundTextDragging,
  getMinMaxXYWithBoundText,
  getLinearElementAbsoluteCoords,
} from "./linear-editor/boundText";
import {
  _updatePoints,
  deletePoints,
  addPoints,
  movePoints,
  duplicateSelectedPoints,
  shouldAddMidpoint,
  addMidpoint,
  moveFixedSegment,
  deleteFixedSegment,
} from "./linear-editor/points";
import {
  handlePointDragging,
} from "./linear-editor/pointDragging";
import {
  handleBoxSelection,
  handlePointerMove,
  handlePointerUp,
  handlePointerDown,
  handlePointerMoveInEditMode,
} from "./linear-editor/pointerHandlers";

import type {
  GlobalPoint,
  LocalPoint,
} from "@excalidraw/math";
import type {
  Store,
} from "@excalidraw/element";
import type {
  AppState,
  PointerCoords,
  AppClassProperties,
  NullableGridSize,
  Zoom,
} from "@excalidraw/excalidraw/types";
import type {
  Scene,
} from "./Scene";
import type {
  NonDeleted,
  ExcalidrawLinearElement,
  ExcalidrawElement,
  ElementsMap,
  NonDeletedSceneElementsMap,
  FixedPointBinding,
  ExcalidrawElbowArrowElement,
  PointsPositionUpdates,
} from "./types";

export class LinearElementEditor {
  public readonly elementId: ExcalidrawElement["id"] & {
    _brand: "excalidrawLinearElementId";
  };

  /** indices */
  public readonly selectedPointsIndices: readonly number[] | null;

  public readonly initialState: Readonly<{
    prevSelectedPointsIndices: readonly number[] | null;
    /** index */
    lastClickedPoint: number;
    origin: Readonly<GlobalPoint> | null;
    segmentMidpoint: {
      value: GlobalPoint | null;
      index: number | null;
      added: boolean;
    };
    arrowStartIsInside: boolean;
    altFocusPoint: Readonly<GlobalPoint> | null;
    arrowOtherEndpointInitialBinding: FixedPointBinding | null;
  }>;

  /** whether you're dragging a point */
  public readonly isDragging: boolean;

  public readonly lastUncommittedPoint: LocalPoint | null;

  public readonly lastCommittedPoint: LocalPoint | null;

  public readonly pointerOffset: Readonly<{ x: number; y: number }>;

  public readonly hoverPointIndex: number;

  public readonly segmentMidPointHoveredCoords: GlobalPoint | null;

  public readonly hoveredFocusPointBinding: "start" | "end" | null;

  public readonly draggedFocusPointBinding: "start" | "end" | null;

  public readonly elbowed: boolean;

  public readonly customLineAngle: number | null;

  public readonly isEditing: boolean;

  // @deprecated renamed to initialState because the data is used during linear
  // element click creation as well (with multiple pointer down events)
  // @ts-ignore
  public readonly pointerDownState: never;

  constructor(
    element: NonDeleted<ExcalidrawLinearElement>,
    elementsMap: ElementsMap,
    isEditing: boolean = false,
  ) {
    this.elementId = element.id as string & {
      _brand: "excalidrawLinearElementId";
    };
    if (!pointsEqual(element.points[0], pointFrom(0, 0))) {
      console.error("Linear element is not normalized", Error().stack);
      mutateElement(
        element,
        elementsMap,
        LinearElementEditor.getNormalizeElementPointsAndCoords(element),
      );
    }
    this.selectedPointsIndices = null;
    this.lastUncommittedPoint = null;
    this.lastCommittedPoint = null;
    this.isDragging = false;
    this.pointerOffset = { x: 0, y: 0 };
    this.initialState = {
      prevSelectedPointsIndices: null,
      lastClickedPoint: -1,
      origin: null,

      segmentMidpoint: {
        value: null,
        index: null,
        added: false,
      },
      arrowStartIsInside: false,
      arrowOtherEndpointInitialBinding: null,
      altFocusPoint: null,
    };
    this.hoverPointIndex = -1;
    this.segmentMidPointHoveredCoords = null;
    this.hoveredFocusPointBinding = null;
    this.draggedFocusPointBinding = null;
    this.elbowed = isElbowArrow(element) && element.elbowed;
    this.customLineAngle = null;
    this.isEditing = isEditing;
  }

  // ---------------------------------------------------------------------------
  // static methods
  // ---------------------------------------------------------------------------

  static POINT_HANDLE_SIZE = 10;

  /**
   * @param id the `elementId` from the instance of this class (so that we can
   *  statically guarantee this method returns an ExcalidrawLinearElement)
   */
    static getElement<T extends ExcalidrawLinearElement>(id: InstanceType<typeof LinearElementEditor>["elementId"], elementsMap: ElementsMap): NonDeleted<T> | null {
    return getElement(id, elementsMap);
  }

    static handleBoxSelection(event: PointerEvent, appState: AppState, setState: React.Component<any, AppState>["setState"], elementsMap: NonDeletedSceneElementsMap) {
    return handleBoxSelection(event, appState, setState, elementsMap);
  }

    static handlePointerMove(event: PointerEvent, app: AppClassProperties, scenePointerX: number, scenePointerY: number, linearElementEditor: LinearElementEditor): Pick<AppState, "suggestedBinding" | "selectedLinearElement"> | null {
    return handlePointerMove(event, app, scenePointerX, scenePointerY, linearElementEditor);
  }

    static handlePointDragging(event: PointerEvent, app: AppClassProperties, scenePointerX: number, scenePointerY: number, linearElementEditor: LinearElementEditor): Pick<AppState, "suggestedBinding" | "selectedLinearElement"> | null {
    return handlePointDragging(event, app, scenePointerX, scenePointerY, linearElementEditor);
  }

    static handlePointerUp(event: PointerEvent, editingLinearElement: LinearElementEditor, appState: AppState, scene: Scene): LinearElementEditor {
    return handlePointerUp(event, editingLinearElement, appState, scene);
  }

    static getEditorMidPoints = getEditorMidPoints;

    static getSegmentMidpointHitCoords = getSegmentMidpointHitCoords;

    static isSegmentTooShort<P extends GlobalPoint | LocalPoint>(element: ExcalidrawLinearElement, startPoint: P, endPoint: P, index: number, zoom: Zoom, elementsMap: ElementsMap) {
    return isSegmentTooShort(element, startPoint, endPoint, index, zoom, elementsMap);
  }

    static getSegmentMidPoint(element: ExcalidrawLinearElement, index: number, elementsMap: ElementsMap): GlobalPoint {
    return getSegmentMidPoint(element, index, elementsMap);
  }

    static getSegmentMidPointIndex(linearElementEditor: LinearElementEditor, appState: AppState, midPoint: GlobalPoint, elementsMap: ElementsMap) {
    return getSegmentMidPointIndex(linearElementEditor, appState, midPoint, elementsMap);
  }

    static handlePointerDown(event: React.PointerEvent<HTMLElement>, app: AppClassProperties, store: Store, scenePointer: { x: number; y: number }, linearElementEditor: LinearElementEditor, scene: Scene): {
    didAddPoint: boolean;
    hitElement: NonDeleted<ExcalidrawElement> | null;
    /** the pointer went down on the arrow's label, grabbing it for a drag */
    hitBoundText: boolean;
    linearElementEditor: LinearElementEditor | null;
  } {
    return handlePointerDown(event, app, store, scenePointer, linearElementEditor, scene);
  }

    static arePointsEqual<Point extends LocalPoint | GlobalPoint>(point1: Point | null, point2: Point | null) {
    return arePointsEqual(point1, point2);
  }

    static handlePointerMoveInEditMode(event: React.PointerEvent<HTMLCanvasElement>, scenePointerX: number, scenePointerY: number, app: AppClassProperties): LinearElementEditor | null {
    return handlePointerMoveInEditMode(event, scenePointerX, scenePointerY, app);
  }

  /** scene coords */
    static getPointGlobalCoordinates(element: ExcalidrawLinearElement, p: LocalPoint, elementsMap: ElementsMap): GlobalPoint {
    return getPointGlobalCoordinates(element, p, elementsMap);
  }

  /** scene coords */
    static getPointsGlobalCoordinates(element: ExcalidrawLinearElement, elementsMap: ElementsMap): GlobalPoint[] {
    return getPointsGlobalCoordinates(element, elementsMap);
  }

    static getPointAtIndexGlobalCoordinates(element: ExcalidrawLinearElement, indexMaybeFromEnd: number, elementsMap: ElementsMap): GlobalPoint {
    return getPointAtIndexGlobalCoordinates(element, indexMaybeFromEnd, elementsMap);
  }

    static pointFromAbsoluteCoords(element: ExcalidrawLinearElement, absoluteCoords: GlobalPoint, elementsMap: ElementsMap): LocalPoint {
    return pointFromAbsoluteCoords(element, absoluteCoords, elementsMap);
  }

  /**
   * Whether the point at `index` is an interactive handle. Elbow arrows only
   * expose their endpoints; their intermediate route points are not draggable.
   */
    static isPointHandle(element: ExcalidrawLinearElement, index: number) {
    return isPointHandle(element, index);
  }

    static getPointIndexUnderCursor(element: ExcalidrawLinearElement, elementsMap: ElementsMap, zoom: AppState["zoom"], x: number, y: number) {
    return getPointIndexUnderCursor(element, elementsMap, zoom, x, y);
  }

    static createPointAt(element: ExcalidrawLinearElement, elementsMap: ElementsMap, scenePointerX: number, scenePointerY: number, gridSize: NullableGridSize): LocalPoint {
    return createPointAt(element, elementsMap, scenePointerX, scenePointerY, gridSize);
  }

  /**
   * Normalizes line points so that the start point is at [0,0]. This is
   * expected in various parts of the codebase.
   *
   * Also returns normalized x and y coords to account for the normalization
   * of the points.
   */
    static getNormalizeElementPointsAndCoords(element: ExcalidrawLinearElement) {
    return getNormalizeElementPointsAndCoords(element);
  }

  // element-mutating methods
  // ---------------------------------------------------------------------------
    static duplicateSelectedPoints(appState: AppState, scene: Scene): AppState {
    return duplicateSelectedPoints(appState, scene);
  }

    static deletePoints(element: NonDeleted<ExcalidrawLinearElement>, app: AppClassProperties, pointIndices: readonly number[]) {
    return deletePoints(element, app, pointIndices);
  }

    static addPoints(element: NonDeleted<ExcalidrawLinearElement>, scene: Scene, addedPoints: LocalPoint[]) {
    return addPoints(element, scene, addedPoints);
  }

    static movePoints(element: NonDeleted<ExcalidrawLinearElement>, scene: Scene, pointUpdates: PointsPositionUpdates, otherUpdates?: {
      startBinding?: FixedPointBinding | null;
      endBinding?: FixedPointBinding | null;
      moveMidPointsWithElement?: boolean | null;
    }, options?: {
      isBindingEnabled?: boolean;
      isMidpointSnappingEnabled?: boolean;
    }) {
    return movePoints(element, scene, pointUpdates, otherUpdates, options);
  }

    static shouldAddMidpoint(linearElementEditor: LinearElementEditor, pointerCoords: PointerCoords, appState: AppState, elementsMap: ElementsMap) {
    return shouldAddMidpoint(linearElementEditor, pointerCoords, appState, elementsMap);
  }

    static addMidpoint(linearElementEditor: LinearElementEditor, pointerCoords: PointerCoords, app: AppClassProperties, snapToGrid: boolean, scene: Scene) {
    return addMidpoint(linearElementEditor, pointerCoords, app, snapToGrid, scene);
  }

    private static _updatePoints(element: NonDeleted<ExcalidrawLinearElement>, scene: Scene, nextPoints: readonly LocalPoint[], offsetX: number, offsetY: number, otherUpdates?: {
      startBinding?: FixedPointBinding | null;
      endBinding?: FixedPointBinding | null;
    }, options?: {
      isDragging?: boolean;
      zoom?: AppState["zoom"];
      sceneElementsMap?: NonDeletedSceneElementsMap;
      isBindingEnabled?: boolean;
      isMidpointSnappingEnabled?: boolean;
    }) {
    return _updatePoints(element, scene, nextPoints, offsetX, offsetY, otherUpdates, options);
  }

    private static _getShiftLockedDelta(element: ExcalidrawLinearElement, elementsMap: ElementsMap, referencePoint: LocalPoint, scenePointer: GlobalPoint, gridSize: NullableGridSize, customLineAngle?: number) {
    return _getShiftLockedDelta(element, elementsMap, referencePoint, scenePointer, gridSize, customLineAngle);
  }

  /**
   * The point a bound text label is centered on — the middle of the linear
   * element, whether that's an actual point or the midpoint of the middle
   * segment.
   */
    static getBoundTextElementCenter = getBoundTextElementCenter;

    static handleBoundTextDragging(linearElementEditor: LinearElementEditor, scene: Scene, pointerX: number, pointerY: number): LinearElementEditor | null {
    return handleBoundTextDragging(linearElementEditor, scene, pointerX, pointerY);
  }

    static getPointAtPathParameter(container: ExcalidrawLinearElement, pathParameter: number, elementsMap: ElementsMap): GlobalPoint | null {
    return getPointAtPathParameter(container, pathParameter, elementsMap);
  }

    static getBoundTextElementPosition = getBoundTextElementPosition;

    private static computeBoundTextElementPosition = computeBoundTextElementPosition;

    static getMinMaxXYWithBoundText = getMinMaxXYWithBoundText;

    static getElementAbsoluteCoords = getLinearElementAbsoluteCoords;

    static moveFixedSegment(linearElement: LinearElementEditor, index: number, x: number, y: number, scene: Scene): Pick<
    LinearElementEditor,
    "segmentMidPointHoveredCoords" | "initialState"
  > {
    return moveFixedSegment(linearElement, index, x, y, scene);
  }

    static deleteFixedSegment(element: ExcalidrawElbowArrowElement, scene: Scene, index: number): void {
    return deleteFixedSegment(element, scene, index);
  }
}
