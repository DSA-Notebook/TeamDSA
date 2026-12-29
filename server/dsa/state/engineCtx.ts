import type { SemanticState } from "../../../codenora-app/ai/semantic-world";
import type { PointerStepDirection } from "../pointerEngine";
import type { NodeSimulationOp } from "../simulationEngine";
import type { AssembleTemplateKind } from "../structureEngine";
import type { RangeKind } from "../structureGuides";
import type {
  ArrayElementNode,
  ArrayStructure,
  CallStackFrame,
  CallStackStructure,
  CanvasSelectionSummary,
  CanvasSelectionTarget,
  CanvasUserAnnotation,
  ComparisonOperandRef,
  ComparisonOperandResolved,
  ComparisonOperator,
  DpCellData,
  DpTableStructure,
  DsaComparison,
  DsaEdge,
  DsaHighlight,
  DsaHighlightStyle,
  DsaNode,
  DsaNodeKind,
  DsaNotebookState,
  DsaPatternId,
  DsaPointer,
  DsaPrimitiveValue,
  DsaStructure,
  DsaVariable,
  DsaWindow,
  GraphEdgeData,
  GraphNodeData,
  GraphStructure,
  HashMapEntry,
  HashMapStructure,
  LinkedListNode,
  LinkedListStructure,
  OperationCounts,
  PointerBindingMode,
  PointerPlacement,
  QueueItemNode,
  QueueStructure,
  StackItemNode,
  StackStructure,
  TreeNodeData,
  TreeStructure,
  TrieStructure,
  UserCanvasSyncPayload,
} from "./types";

export interface DsaStateEngineCtx {
  state: DsaNotebookState;
  elementSeq: number;
  arraySeq: number;
  nodeSeq: number;
  edgeSeq: number;
  structureSeq: number;
  comparisonSeq: number;
  getNotebookId(): string;
  getPageId(): string;
  isEmpty(): boolean;
  getSnapshot(): DsaNotebookState;
  loadSnapshot(snapshot: DsaNotebookState): void;
  count(operation: keyof OperationCounts, amount?: number): any;
  configureGuide(tool: string, args: Record<string, unknown>): any;
  resetOperations(): any;
  bumpVersion(operation?:keyof OperationCounts): void;
  getIdSequences(): any;
  nextElementId(arrayId: string): string;
  nextNodeId(structureId: string): string;
  nextEdgeId(graphId: string): string;
  resolveStructureId( prefix: string, id?: string, label?: string, overwrite?: boolean, ): string;
  requireStructure<K extends DsaStructure["kind"]>( structureId: string, expectedKind?: K, ): Extract<DsaStructure, { kind: K }>;
  getIndexedLength(structure: DsaStructure): number | null;
  resolveTargetNodeInStructure( structure: DsaStructure, target: { index?: number; nodeId?: string }, ): { elementId: string; index: number | null; value: DsaPrimitiveValue; displayLabel: string };
  collectTreeLevelOrder(tree: TreeStructure): TreeNodeData[];
  relinkLinkedList(list: LinkedListStructure): void;
  resyncSequenceDependents( structureId: string, orderedIds: string[], removedId?: string, removedDesc?: string, ): DsaPointer[];
  detachPointersForRemovedNodes( structureId: string, removedIds: Set<string>, reason: string, ): DsaPointer[];
  requireArray(arrayId: string): ArrayStructure;
  validateIndex( array: ArrayStructure, index: number, allowEnd?: boolean, ): void;
  findPointer(pointerIdOrName: string): DsaPointer;
  resyncIndicesAndHighlights(array: ArrayStructure): void;
  createArray(input: { id?: string; label?: string; values: DsaPrimitiveValue[]; overwrite?: boolean; }): { array: ArrayStructure; };
  getArray(arrayId: string): { array: ArrayStructure; pointers: DsaPointer[]; highlights: DsaHighlight[]; };
  updateArrayElement(input: { arrayId: string; index: number; value: DsaPrimitiveValue; }): { array: ArrayStructure; updatedElement: ArrayElementNode; };
  setArrayValues(input: { arrayId: string; values: DsaPrimitiveValue[]; }): { array: ArrayStructure; };
  renameArray(input: { arrayId: string; label: string }): { array: ArrayStructure; };
  duplicateArray(input: { arrayId: string; newId?: string; label?: string; }): { array: ArrayStructure; };
  removeArray(input: { arrayId: string }): { removedArrayId: string; };
  insertElement(input: { arrayId: string; index: number; value: DsaPrimitiveValue; }): { array: ArrayStructure; insertedElement: ArrayElementNode; updatedPointers: DsaPointer[]; };
  removeElement(input: { arrayId: string; index: number; }): { array: ArrayStructure; removedElement: ArrayElementNode; updatedPointers: DsaPointer[]; };
  swapElements(input: { arrayId: string; indexA: number; indexB: number; }): { array: ArrayStructure; swappedIndices: [number, number]; };
  renameStructure(input: { structureId: string; label: string }): { structure: DsaStructure; };
  removeStructure(input: { structureId: string }): { removedStructureId: string; kind: DsaStructure["kind"]; };
  duplicateBundle(copies: Array<{ structureId: string; newId: string; originX: number; originY: number; }>): any;
  duplicateStructure(input: { structureId: string; newId?: string; label?: string; }): { structure: DsaStructure; };
  createHashMap(input: { id?: string; label?: string; variant?: "map" | "set"; entries?: Array<{ key: string | number; value?: DsaPrimitiveValue }>; overwrite?: boolean; }): { hashmap: HashMapStructure };
  hashMapPut(input: { mapId: string; key: string | number; value?: DsaPrimitiveValue; increment?: boolean; }): { hashmap: HashMapStructure; entry: HashMapEntry };
  hashMapDelete(input: { mapId: string; key: string | number; }): { hashmap: HashMapStructure; removed: boolean };
  hashMapLookup(input: { mapId: string; key: string | number; }): { found: boolean; value: DsaPrimitiveValue; entry?: HashMapEntry };
  createCallStack(input: { id?: string; label?: string; frames?: Array<{ fnName: string; argsSummary?: string; returnValue?: DsaPrimitiveValue; status?: "active" | "waiting" | "returned"; }>; overwrite?: boolean; }): { callStack: CallStackStructure };
  callStackPush(input: { memoized?: boolean; stackId: string; fnName: string; argsSummary?: string; }): { callStack: CallStackStructure; frame: CallStackFrame };
  callStackPop(input: { stackId: string; returnValue?: DsaPrimitiveValue; }): { callStack: CallStackStructure; popped: CallStackFrame | null };
  createWindow(input: { rangeKind?: RangeKind; id?: string; label?: string; structureId?: string; arrayId?: string; startPointerId?: string; endPointerId?: string; startIndex?: number; endIndex?: number; color?: string; }): { window: DsaWindow };
  removeWindow(input: { windowId: string }): { removed: boolean };
  loadPattern(input: { pattern: DsaPatternId; clearExisting?: boolean; }): { pattern: DsaPatternId; summary: string };
  createLinkedList(input: { id?: string; label?: string; values?: DsaPrimitiveValue[]; doubly?: boolean; overwrite?: boolean; }): { linkedList: LinkedListStructure; };
  getLinkedList(listId: string): { unreachable:string[]; linkedList: LinkedListStructure; pointers: DsaPointer[]; highlights: DsaHighlight[]; };
  linkedListInsert(input: { listId: string; value: DsaPrimitiveValue; position?: "head" | "tail" | "index"; index?: number; }): { linkedList: LinkedListStructure; insertedNode: LinkedListNode; updatedPointers: DsaPointer[]; };
  linkedListRemove(input: { listId: string; nodeId?: string; index?: number; position?: "head" | "tail" | "index"; }): { linkedList: LinkedListStructure; removedNode: LinkedListNode; updatedPointers: DsaPointer[]; };
  linkedListUpdateNode(input: { listId: string; nodeId?: string; index?: number; value: DsaPrimitiveValue; }): { linkedList: LinkedListStructure; updatedNode: LinkedListNode; };
  linkedListReverse(input: { listId: string }): { linkedList: LinkedListStructure; };
  createStack(input: { id?: string; label?: string; values?: DsaPrimitiveValue[]; capacity?: number; overwrite?: boolean; }): { stack: StackStructure; };
  getStack(stackId: string): { stack: StackStructure; top: StackItemNode | null; size: number; pointers: DsaPointer[]; highlights: DsaHighlight[]; };
  stackPush(input: { arrayIndex?:number; stackId: string; value: DsaPrimitiveValue }): { stack: StackStructure; pushedItem: StackItemNode; };
  stackPop(input: { stackId: string }): { stack: StackStructure; poppedItem: StackItemNode; updatedPointers: DsaPointer[]; };
  stackPeek(input: { stackId: string; highlightStyle?: DsaHighlightStyle; }): { stack: StackStructure; top: StackItemNode; };
  createQueue(input: { id?: string; label?: string; values?: DsaPrimitiveValue[]; capacity?: number; overwrite?: boolean; }): { queue: QueueStructure; };
  getQueue(queueId: string): { queue: QueueStructure; front: QueueItemNode | null; rear: QueueItemNode | null; size: number; pointers: DsaPointer[]; highlights: DsaHighlight[]; };
  queueEnqueue(input: { arrayIndex?:number; queueId: string; value: DsaPrimitiveValue }): { queue: QueueStructure; enqueuedItem: QueueItemNode; };
  queueDequeue(input: { queueId: string }): { queue: QueueStructure; dequeuedItem: QueueItemNode; updatedPointers: DsaPointer[]; };
  queuePeek(input: { queueId: string; highlightStyle?: DsaHighlightStyle; }): { queue: QueueStructure; front: QueueItemNode; rear: QueueItemNode; };
  insertNodeIntoTreeInternal( tree: TreeStructure, value: DsaPrimitiveValue, opts?: { parentId?: string; side?: "left" | "right"; nodeId?: string }, ): TreeNodeData;
  createTree(input: { id?: string; label?: string; variant?: "binary" | "bst"; values?: (DsaPrimitiveValue | null)[]; nodes?: Array<{ nodeId: string; value: DsaPrimitiveValue; leftId?: string | null; rightId?: string | null; }>; rootId?: string | null; overwrite?: boolean; }): { tree: TreeStructure; };
  getTree(treeId: string): { invalidNodes:string[]; tree: TreeStructure; traversals: { inorder: DsaPrimitiveValue[]; preorder: DsaPrimitiveValue[]; postorder: DsaPrimitiveValue[]; levelOrder: DsaPrimitiveValue[]; }; pointers: DsaPointer[]; highlights: DsaHighlight[]; };
  treeInsertNode(input: { treeId: string; value: DsaPrimitiveValue; parentId?: string; side?: "left" | "right"; nodeId?: string; }): { tree: TreeStructure; insertedNode: TreeNodeData; };
  treeRemoveNode(input: { treeId: string; nodeId: string; mode?: "bst" | "subtree"; }): { tree: TreeStructure; removedNodeIds: string[]; updatedPointers: DsaPointer[]; };
  treeUpdateNode(input: { treeId: string; nodeId: string; value: DsaPrimitiveValue; }): { tree: TreeStructure; updatedNode: TreeNodeData; };
  treeSearch(input: { treeId: string; value: DsaPrimitiveValue; highlightPath?: boolean; }): { tree: TreeStructure; found: boolean; nodeId: string | null; pathNodeIds: string[]; };
  createGraph(input: { id?: string; label?: string; directed?: boolean; weighted?: boolean; nodes?: Array< | string | { nodeId?: string; id?: string; label?: string; value?: DsaPrimitiveValue } >; edges?: Array<{ edgeId?: string; from: string; to: string; weight?: number; label?: string; }>; overwrite?: boolean; }): { graph: GraphStructure; };
  getGraph(graphId: string): { graph: GraphStructure; adjacencyList: Record<string, Array<{ to: string; edgeId: string; weight?: number }>>; pointers: DsaPointer[]; highlights: DsaHighlight[]; };
  graphAddNode(input: { graphId: string; nodeId?: string; label: string; value?: DsaPrimitiveValue; }): { graph: GraphStructure; addedNode: GraphNodeData; };
  graphRemoveNode(input: { graphId: string; nodeId: string }): { graph: GraphStructure; removedNodeId: string; removedEdgeIds: string[]; updatedPointers: DsaPointer[]; };
  graphUpdateNode(input: { graphId: string; nodeId: string; label?: string; value?: DsaPrimitiveValue; }): { graph: GraphStructure; updatedNode: GraphNodeData; };
  findGraphEdge( graph: GraphStructure, selector: { edgeId?: string; from?: string; to?: string }, ): number;
  graphAddEdge(input: { graphId: string; from: string; to: string; weight?: number; label?: string; overwrite?: boolean; }): { graph: GraphStructure; edge: GraphEdgeData; };
  graphRemoveEdge(input: { graphId: string; edgeId?: string; from?: string; to?: string; }): { graph: GraphStructure; removedEdge: GraphEdgeData; };
  graphHighlightEdge(input: { graphId: string; edgeId?: string; from?: string; to?: string; style?: DsaHighlightStyle | null; }): { graph: GraphStructure; edge: GraphEdgeData; };
  insertWordIntoTrie(trie: TrieStructure, rawWord: string): string[];
  createTrie(input: { id?: string; label?: string; words?: string[]; overwrite?: boolean; }): { trie: TrieStructure };
  getTrie(trieId: string): { trie: TrieStructure; words: string[] };
  trieInsert(input: { trieId: string; word: string }): { trie: TrieStructure; pathNodeIds: string[]; };
  trieSearch(input: { trieId: string; word: string; highlightPath?: boolean; }): { trie: TrieStructure; found: boolean; isPrefix: boolean; pathNodeIds: string[]; };
  createDpTable(input: { id?: string; label?: string; rows?: number; cols?: number; initialValue?: DsaPrimitiveValue; values?: DsaPrimitiveValue[][]; rowLabels?: string[]; colLabels?: string[]; overwrite?: boolean; }): { dpTable: DpTableStructure };
  getDpTable(dpId: string): { dpTable: DpTableStructure };
  dpSetCell(input: { dpId: string; row: number; col: number; value: DsaPrimitiveValue; highlightStyle?: DsaHighlightStyle; }): { dpTable: DpTableStructure; cell: DpCellData };
  dpResize(input: { dpId: string; rows: number; cols: number; fillValue?: DsaPrimitiveValue; }): { dpTable: DpTableStructure };
  createNode(input: { nodeId?: string; kind: DsaNodeKind; value?: DsaPrimitiveValue; label?: string; x?: number; y?: number; meta?: Record<string, unknown>; }): { node: DsaNode };
  updateNode(input: { nodeId: string; value?: DsaPrimitiveValue; label?: string; meta?: Record<string, unknown>; }): { node: DsaNode };
  moveNode(input: { nodeId: string; x: number; y: number }): { node: DsaNode };
  duplicateNode(input: { nodeId: string; newNodeId?: string }): { node: DsaNode };
  removeNode(input: { nodeId: string }): { removedNodeId: string; removedEdgeIds: string[]; };
  connectNodes(input: { fromNodeId: string; toNodeId: string | null; field?: string; directed?: boolean; weight?: number; label?: string; highlight?: DsaHighlightStyle; }): { mode: "field" | "edge"; fromNode: DsaNode; field?: string; edge?: DsaEdge; };
  disconnectNodes(input: { fromNodeId?: string; field?: string; toNodeId?: string; edgeId?: string; }): { removedEdgeIds: string[]; clearedFields: Array<{ nodeId: string; field: string }>; };
  assembleStructure(input: { template: AssembleTemplateKind; values?: DsaPrimitiveValue[]; words?: string[]; nodes?: string[]; edges?: Array<{ from: string; to: string; weight?: number; label?: string }>; directed?: boolean; originX?: number; originY?: number; }): { template: AssembleTemplateKind; nodeIds: string[]; edgeIds: string[]; pointerIds: string[]; };
  simulateNodeStructure(input: { startNodeId: string; operation: NodeSimulationOp; value?: DsaPrimitiveValue; index?: number; traversalOrder?: "inorder" | "preorder" | "postorder" | "levelOrder"; }): Record<string, unknown>;
  evaluateExpression(expression: string): { expression: string; value: DsaPrimitiveValue; dependencies: string[]; error?: string; };
  createPointer(input: { id?: string; name: string; arrayId?: string; structureId?: string; index?: number; nodeId?: string | null; isNull?: boolean; bindingMode?: PointerBindingMode; placement?: PointerPlacement; color?: string; overwrite?: boolean; }): { pointer: DsaPointer; };
  movePointer(input: { pointerId: string; index?: number; nodeId?: string | null; isNull?: boolean; arrayId?: string; structureId?: string; placement?: PointerPlacement; }): { pointer: DsaPointer; };
  stepPointer(input: { pointerId: string; direction: PointerStepDirection; allowNull?: boolean; }): { pointer: DsaPointer };
  removePointer(input: { pointerId: string }): { removedPointer: DsaPointer; };
  updatePointer(input: { pointerId: string; name?: string; arrayId?: string; structureId?: string; index?: number; nodeId?: string | null; isNull?: boolean; bindingMode?: PointerBindingMode; placement?: PointerPlacement; color?: string; }): { pointer: DsaPointer; };
  createVariable(input: { name: string; value?: DsaPrimitiveValue; expression?: string; isAssertion?: boolean; isGoal?: boolean; label?: string; highlight?: DsaHighlightStyle; overwrite?: boolean; }): { variable: DsaVariable; };
  setVariable(input: { name: string; value?: DsaPrimitiveValue; expression?: string | null; isAssertion?: boolean; highlight?: DsaHighlightStyle; createIfMissing?: boolean; }): { variable: DsaVariable; created: boolean; };
  renameVariable(input: { oldName: string; newName: string }): { variable: DsaVariable; };
  removeVariable(input: { name: string }): { removedVariableName: string; };
  resolveComparisonOperand( ref: ComparisonOperandRef, ): ComparisonOperandResolved;
  compareElements(input: { left: ComparisonOperandRef; right: ComparisonOperandRef; operator?: ComparisonOperator; label?: string; highlightOperands?: boolean; append?: boolean; }): { comparison: DsaComparison; };
  highlightElements(input: { arrayId?: string; structureId?: string; indices?: number[]; nodeIds?: string[]; style?: DsaHighlightStyle; label?: string; replace?: boolean; }): { highlights: DsaHighlight[]; };
  clearHighlights(input?: { arrayId?: string; structureId?: string; elementIds?: string[]; clearComparisons?: boolean; }): { clearedHighlights: number; clearedComparisons: number; };
  listStructures(): { notebookId: string; pageId: string; version: number; structures: Array<{ id: string; kind: DsaStructure["kind"]; label?: string; length: number; values: DsaPrimitiveValue[]; doubly?: boolean; variant?: "binary" | "bst"; directed?: boolean; weighted?: boolean; edgeCount?: number; }>; pointers: Array<{ id: string; name: string; targetStructureId: string; targetElementId: string | null; targetIndex: number | null; bindingMode: PointerBindingMode; detachedReason?: string; }>; variables: Array<{ name: string; value: DsaPrimitiveValue; }>; };
  getCanvasState(): DsaNotebookState;
  removeStructureDependents(structureId: string): void;
  applyUserCanvasSync(payload: UserCanvasSyncPayload): { semanticChanged: boolean; state: DsaNotebookState; };
  projectToSemanticState(): SemanticState;
}
