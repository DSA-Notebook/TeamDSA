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

import type { DsaStateEngineCtx } from "./engineCtx";
import { getNotebookIdImpl, getPageIdImpl, isEmptyImpl, getSnapshotImpl, loadSnapshotImpl, countImpl, configureGuideImpl, resetOperationsImpl, bumpVersionImpl, getIdSequencesImpl, nextElementIdImpl, nextNodeIdImpl, nextEdgeIdImpl, resolveStructureIdImpl, requireStructureImpl, getIndexedLengthImpl, resolveTargetNodeInStructureImpl, collectTreeLevelOrderImpl, relinkLinkedListImpl, resyncSequenceDependentsImpl, detachPointersForRemovedNodesImpl, requireArrayImpl, validateIndexImpl, findPointerImpl, resyncIndicesAndHighlightsImpl } from "./engineHelpers";
import { createArrayImpl, getArrayImpl, updateArrayElementImpl, setArrayValuesImpl, renameArrayImpl, duplicateArrayImpl, removeArrayImpl, insertElementImpl, removeElementImpl, swapElementsImpl } from "./arrayOps";
import { renameStructureImpl, removeStructureImpl, duplicateBundleImpl, duplicateStructureImpl, createHashMapImpl, hashMapPutImpl, hashMapDeleteImpl, hashMapLookupImpl, createCallStackImpl, callStackPushImpl, callStackPopImpl, createWindowImpl, removeWindowImpl } from "./genericOps";
import { loadPatternImpl } from "./patternOps";
import { createLinkedListImpl, getLinkedListImpl, linkedListInsertImpl, linkedListRemoveImpl, linkedListUpdateNodeImpl, linkedListReverseImpl } from "./linkedListOps";
import { createStackImpl, getStackImpl, stackPushImpl, stackPopImpl, stackPeekImpl, createQueueImpl, getQueueImpl, queueEnqueueImpl, queueDequeueImpl, queuePeekImpl } from "./stackQueueOps";
import { insertNodeIntoTreeInternalImpl, createTreeImpl, getTreeImpl, treeInsertNodeImpl, treeRemoveNodeImpl, treeUpdateNodeImpl, treeSearchImpl } from "./treeOps";
import { createGraphImpl, getGraphImpl, graphAddNodeImpl, graphRemoveNodeImpl, graphUpdateNodeImpl, findGraphEdgeImpl, graphAddEdgeImpl, graphRemoveEdgeImpl, graphHighlightEdgeImpl } from "./graphOps";
import { insertWordIntoTrieImpl, createTrieImpl, getTrieImpl, trieInsertImpl, trieSearchImpl, createDpTableImpl, getDpTableImpl, dpSetCellImpl, dpResizeImpl } from "./trieDpOps";
import { createNodeImpl, updateNodeImpl, moveNodeImpl, duplicateNodeImpl, removeNodeImpl, connectNodesImpl, disconnectNodesImpl, assembleStructureImpl, simulateNodeStructureImpl, evaluateExpressionImpl } from "./freeformOps";
import { createPointerImpl, movePointerImpl, stepPointerImpl, removePointerImpl, updatePointerImpl } from "./pointerOps";
import { createVariableImpl, setVariableImpl, renameVariableImpl, removeVariableImpl } from "./variableOps";
import { resolveComparisonOperandImpl, compareElementsImpl, highlightElementsImpl, clearHighlightsImpl } from "./compareHighlightOps";
import { listStructuresImpl, getCanvasStateImpl } from "./inspectionOps";
import { removeStructureDependentsImpl, applyUserCanvasSyncImpl } from "./canvasSyncOps";
import { projectToSemanticStateImpl } from "./semanticProjection";

export class DsaStateEngine {
  private state: DsaNotebookState;
  private elementSeq = 0;
  private arraySeq = 0;
  private nodeSeq = 0;
  private edgeSeq = 0;
  private structureSeq = 0;
  private comparisonSeq = 0;

  constructor(notebookId = "default", pageId = "page-1") {
    const now = Date.now();
    this.state = {
      notebookId,
      pageId,
      version: 1,
      updatedAt: now,
      structures: {},
      nodes: {},
      edges: {},
      pointers: {},
      variables: {},
      windows: {},
      highlights: {},
      comparisons: [],
      userAnnotations: [],
      selection: { elementIds: [], dsaTargets: [] },
    };
  }

  public getNotebookId() : string { return getNotebookIdImpl.call(this as unknown as DsaStateEngineCtx); }
  public getPageId() : string { return getPageIdImpl.call(this as unknown as DsaStateEngineCtx); }
  public isEmpty() : boolean { return isEmptyImpl.call(this as unknown as DsaStateEngineCtx); }
  public getSnapshot() : DsaNotebookState { return getSnapshotImpl.call(this as unknown as DsaStateEngineCtx); }
  public loadSnapshot(snapshot: DsaNotebookState) : void { return loadSnapshotImpl.call(this as unknown as DsaStateEngineCtx, snapshot); }
  private count(operation:keyof OperationCounts, amount=1) { return countImpl.call(this as unknown as DsaStateEngineCtx, operation, amount); }
  public configureGuide(tool: string, args: Record<string, unknown>) { return configureGuideImpl.call(this as unknown as DsaStateEngineCtx, tool, args); }
  public resetOperations() { return resetOperationsImpl.call(this as unknown as DsaStateEngineCtx); }
  private bumpVersion(operation?:keyof OperationCounts) : void { return bumpVersionImpl.call(this as unknown as DsaStateEngineCtx, operation); }
  private getIdSequences() { return getIdSequencesImpl.call(this as unknown as DsaStateEngineCtx); }
  private nextElementId(arrayId: string) : string { return nextElementIdImpl.call(this as unknown as DsaStateEngineCtx, arrayId); }
  private nextNodeId(structureId: string) : string { return nextNodeIdImpl.call(this as unknown as DsaStateEngineCtx, structureId); }
  private nextEdgeId(graphId: string) : string { return nextEdgeIdImpl.call(this as unknown as DsaStateEngineCtx, graphId); }
  private resolveStructureId( prefix: string, id?: string, label?: string, overwrite?: boolean, ) : string { return resolveStructureIdImpl.call(this as unknown as DsaStateEngineCtx, prefix, id, label, overwrite); }
  private requireStructure<K extends DsaStructure["kind"]>( structureId: string, expectedKind?: K, ) : Extract<DsaStructure, { kind: K }> { return requireStructureImpl.call(this as unknown as DsaStateEngineCtx, structureId, expectedKind) as Extract<DsaStructure, { kind: K }>; }
  private getIndexedLength(structure: DsaStructure) : number | null { return getIndexedLengthImpl.call(this as unknown as DsaStateEngineCtx, structure); }
  private resolveTargetNodeInStructure( structure: DsaStructure, target: { index?: number; nodeId?: string }, ) : { elementId: string; index: number | null; value: DsaPrimitiveValue; displayLabel: string } { return resolveTargetNodeInStructureImpl.call(this as unknown as DsaStateEngineCtx, structure, target); }
  private collectTreeLevelOrder(tree: TreeStructure) : TreeNodeData[] { return collectTreeLevelOrderImpl.call(this as unknown as DsaStateEngineCtx, tree); }
  private relinkLinkedList(list: LinkedListStructure) : void { return relinkLinkedListImpl.call(this as unknown as DsaStateEngineCtx, list); }
  private resyncSequenceDependents( structureId: string, orderedIds: string[], removedId?: string, removedDesc?: string, ) : DsaPointer[] { return resyncSequenceDependentsImpl.call(this as unknown as DsaStateEngineCtx, structureId, orderedIds, removedId, removedDesc); }
  private detachPointersForRemovedNodes( structureId: string, removedIds: Set<string>, reason: string, ) : DsaPointer[] { return detachPointersForRemovedNodesImpl.call(this as unknown as DsaStateEngineCtx, structureId, removedIds, reason); }
  private requireArray(arrayId: string) : ArrayStructure { return requireArrayImpl.call(this as unknown as DsaStateEngineCtx, arrayId); }
  private validateIndex( array: ArrayStructure, index: number, allowEnd = false, ) : void { return validateIndexImpl.call(this as unknown as DsaStateEngineCtx, array, index, allowEnd); }
  private findPointer(pointerIdOrName: string) : DsaPointer { return findPointerImpl.call(this as unknown as DsaStateEngineCtx, pointerIdOrName); }
  private resyncIndicesAndHighlights(array: ArrayStructure) : void { return resyncIndicesAndHighlightsImpl.call(this as unknown as DsaStateEngineCtx, array); }
  public createArray(input: { id?: string; label?: string; values: DsaPrimitiveValue[]; overwrite?: boolean; }) : { array: ArrayStructure; } { return createArrayImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public getArray(arrayId: string) : { array: ArrayStructure; pointers: DsaPointer[]; highlights: DsaHighlight[]; } { return getArrayImpl.call(this as unknown as DsaStateEngineCtx, arrayId); }
  public updateArrayElement(input: { arrayId: string; index: number; value: DsaPrimitiveValue; }) : { array: ArrayStructure; updatedElement: ArrayElementNode; } { return updateArrayElementImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public setArrayValues(input: { arrayId: string; values: DsaPrimitiveValue[]; }) : { array: ArrayStructure; } { return setArrayValuesImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public renameArray(input: { arrayId: string; label: string }) : { array: ArrayStructure; } { return renameArrayImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public duplicateArray(input: { arrayId: string; newId?: string; label?: string; }) : { array: ArrayStructure; } { return duplicateArrayImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public removeArray(input: { arrayId: string }) : { removedArrayId: string; } { return removeArrayImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public insertElement(input: { arrayId: string; index: number; value: DsaPrimitiveValue; }) : { array: ArrayStructure; insertedElement: ArrayElementNode; updatedPointers: DsaPointer[]; } { return insertElementImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public removeElement(input: { arrayId: string; index: number; }) : { array: ArrayStructure; removedElement: ArrayElementNode; updatedPointers: DsaPointer[]; } { return removeElementImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public swapElements(input: { arrayId: string; indexA: number; indexB: number; }) : { array: ArrayStructure; swappedIndices: [number, number]; } { return swapElementsImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public renameStructure(input: { structureId: string; label: string }) : { structure: DsaStructure; } { return renameStructureImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public removeStructure(input: { structureId: string }) : { removedStructureId: string; kind: DsaStructure["kind"]; } { return removeStructureImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public duplicateBundle(copies: Array<{ structureId: string; newId: string; originX: number; originY: number; }>) { return duplicateBundleImpl.call(this as unknown as DsaStateEngineCtx, copies); }
  public duplicateStructure(input: { structureId: string; newId?: string; label?: string; }) : { structure: DsaStructure; } { return duplicateStructureImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public createHashMap(input: { id?: string; label?: string; variant?: "map" | "set"; entries?: Array<{ key: string | number; value?: DsaPrimitiveValue }>; overwrite?: boolean; }) : { hashmap: HashMapStructure } { return createHashMapImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public hashMapPut(input: { mapId: string; key: string | number; value?: DsaPrimitiveValue; increment?: boolean; }) : { hashmap: HashMapStructure; entry: HashMapEntry } { return hashMapPutImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public hashMapDelete(input: { mapId: string; key: string | number; }) : { hashmap: HashMapStructure; removed: boolean } { return hashMapDeleteImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public hashMapLookup(input: { mapId: string; key: string | number; }) : { found: boolean; value: DsaPrimitiveValue; entry?: HashMapEntry } { return hashMapLookupImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public createCallStack(input: { id?: string; label?: string; frames?: Array<{ fnName: string; argsSummary?: string; returnValue?: DsaPrimitiveValue; status?: "active" | "waiting" | "returned"; }>; overwrite?: boolean; }) : { callStack: CallStackStructure } { return createCallStackImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public callStackPush(input: { memoized?: boolean; stackId: string; fnName: string; argsSummary?: string; }) : { callStack: CallStackStructure; frame: CallStackFrame } { return callStackPushImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public callStackPop(input: { stackId: string; returnValue?: DsaPrimitiveValue; }) : { callStack: CallStackStructure; popped: CallStackFrame | null } { return callStackPopImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public createWindow(input: { rangeKind?: RangeKind; id?: string; label?: string; structureId?: string; arrayId?: string; startPointerId?: string; endPointerId?: string; startIndex?: number; endIndex?: number; color?: string; }) : { window: DsaWindow } { return createWindowImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public removeWindow(input: { windowId: string }) : { removed: boolean } { return removeWindowImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public loadPattern(input: { pattern: DsaPatternId; clearExisting?: boolean; }) : { pattern: DsaPatternId; summary: string } { return loadPatternImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public createLinkedList(input: { id?: string; label?: string; values?: DsaPrimitiveValue[]; doubly?: boolean; overwrite?: boolean; }) : { linkedList: LinkedListStructure; } { return createLinkedListImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public getLinkedList(listId: string) : { unreachable:string[]; linkedList: LinkedListStructure; pointers: DsaPointer[]; highlights: DsaHighlight[]; } { return getLinkedListImpl.call(this as unknown as DsaStateEngineCtx, listId); }
  public linkedListInsert(input: { listId: string; value: DsaPrimitiveValue; position?: "head" | "tail" | "index"; index?: number; }) : { linkedList: LinkedListStructure; insertedNode: LinkedListNode; updatedPointers: DsaPointer[]; } { return linkedListInsertImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public linkedListRemove(input: { listId: string; nodeId?: string; index?: number; position?: "head" | "tail" | "index"; }) : { linkedList: LinkedListStructure; removedNode: LinkedListNode; updatedPointers: DsaPointer[]; } { return linkedListRemoveImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public linkedListUpdateNode(input: { listId: string; nodeId?: string; index?: number; value: DsaPrimitiveValue; }) : { linkedList: LinkedListStructure; updatedNode: LinkedListNode; } { return linkedListUpdateNodeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public linkedListReverse(input: { listId: string }) : { linkedList: LinkedListStructure; } { return linkedListReverseImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public createStack(input: { id?: string; label?: string; values?: DsaPrimitiveValue[]; capacity?: number; overwrite?: boolean; }) : { stack: StackStructure; } { return createStackImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public getStack(stackId: string) : { stack: StackStructure; top: StackItemNode | null; size: number; pointers: DsaPointer[]; highlights: DsaHighlight[]; } { return getStackImpl.call(this as unknown as DsaStateEngineCtx, stackId); }
  public stackPush(input: { arrayIndex?:number; stackId: string; value: DsaPrimitiveValue }) : { stack: StackStructure; pushedItem: StackItemNode; } { return stackPushImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public stackPop(input: { stackId: string }) : { stack: StackStructure; poppedItem: StackItemNode; updatedPointers: DsaPointer[]; } { return stackPopImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public stackPeek(input: { stackId: string; highlightStyle?: DsaHighlightStyle; }) : { stack: StackStructure; top: StackItemNode; } { return stackPeekImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public createQueue(input: { id?: string; label?: string; values?: DsaPrimitiveValue[]; capacity?: number; overwrite?: boolean; }) : { queue: QueueStructure; } { return createQueueImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public getQueue(queueId: string) : { queue: QueueStructure; front: QueueItemNode | null; rear: QueueItemNode | null; size: number; pointers: DsaPointer[]; highlights: DsaHighlight[]; } { return getQueueImpl.call(this as unknown as DsaStateEngineCtx, queueId); }
  public queueEnqueue(input: { arrayIndex?:number; queueId: string; value: DsaPrimitiveValue }) : { queue: QueueStructure; enqueuedItem: QueueItemNode; } { return queueEnqueueImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public queueDequeue(input: { queueId: string }) : { queue: QueueStructure; dequeuedItem: QueueItemNode; updatedPointers: DsaPointer[]; } { return queueDequeueImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public queuePeek(input: { queueId: string; highlightStyle?: DsaHighlightStyle; }) : { queue: QueueStructure; front: QueueItemNode; rear: QueueItemNode; } { return queuePeekImpl.call(this as unknown as DsaStateEngineCtx, input); }
  private insertNodeIntoTreeInternal( tree: TreeStructure, value: DsaPrimitiveValue, opts?: { parentId?: string; side?: "left" | "right"; nodeId?: string }, ) : TreeNodeData { return insertNodeIntoTreeInternalImpl.call(this as unknown as DsaStateEngineCtx, tree, value, opts); }
  public createTree(input: { id?: string; label?: string; variant?: "binary" | "bst"; values?: (DsaPrimitiveValue | null)[]; nodes?: Array<{ nodeId: string; value: DsaPrimitiveValue; leftId?: string | null; rightId?: string | null; }>; rootId?: string | null; overwrite?: boolean; }) : { tree: TreeStructure; } { return createTreeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public getTree(treeId: string) : { invalidNodes:string[]; tree: TreeStructure; traversals: { inorder: DsaPrimitiveValue[]; preorder: DsaPrimitiveValue[]; postorder: DsaPrimitiveValue[]; levelOrder: DsaPrimitiveValue[]; }; pointers: DsaPointer[]; highlights: DsaHighlight[]; } { return getTreeImpl.call(this as unknown as DsaStateEngineCtx, treeId); }
  public treeInsertNode(input: { treeId: string; value: DsaPrimitiveValue; parentId?: string; side?: "left" | "right"; nodeId?: string; }) : { tree: TreeStructure; insertedNode: TreeNodeData; } { return treeInsertNodeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public treeRemoveNode(input: { treeId: string; nodeId: string; mode?: "bst" | "subtree"; }) : { tree: TreeStructure; removedNodeIds: string[]; updatedPointers: DsaPointer[]; } { return treeRemoveNodeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public treeUpdateNode(input: { treeId: string; nodeId: string; value: DsaPrimitiveValue; }) : { tree: TreeStructure; updatedNode: TreeNodeData; } { return treeUpdateNodeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public treeSearch(input: { treeId: string; value: DsaPrimitiveValue; highlightPath?: boolean; }) : { tree: TreeStructure; found: boolean; nodeId: string | null; pathNodeIds: string[]; } { return treeSearchImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public createGraph(input: { id?: string; label?: string; directed?: boolean; weighted?: boolean; nodes?: Array< | string | { nodeId?: string; id?: string; label?: string; value?: DsaPrimitiveValue } >; edges?: Array<{ edgeId?: string; from: string; to: string; weight?: number; label?: string; }>; overwrite?: boolean; }) : { graph: GraphStructure; } { return createGraphImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public getGraph(graphId: string) : { graph: GraphStructure; adjacencyList: Record<string, Array<{ to: string; edgeId: string; weight?: number }>>; pointers: DsaPointer[]; highlights: DsaHighlight[]; } { return getGraphImpl.call(this as unknown as DsaStateEngineCtx, graphId); }
  public graphAddNode(input: { graphId: string; nodeId?: string; label: string; value?: DsaPrimitiveValue; }) : { graph: GraphStructure; addedNode: GraphNodeData; } { return graphAddNodeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public graphRemoveNode(input: { graphId: string; nodeId: string }) : { graph: GraphStructure; removedNodeId: string; removedEdgeIds: string[]; updatedPointers: DsaPointer[]; } { return graphRemoveNodeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public graphUpdateNode(input: { graphId: string; nodeId: string; label?: string; value?: DsaPrimitiveValue; }) : { graph: GraphStructure; updatedNode: GraphNodeData; } { return graphUpdateNodeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  private findGraphEdge( graph: GraphStructure, selector: { edgeId?: string; from?: string; to?: string }, ) : number { return findGraphEdgeImpl.call(this as unknown as DsaStateEngineCtx, graph, selector); }
  public graphAddEdge(input: { graphId: string; from: string; to: string; weight?: number; label?: string; overwrite?: boolean; }) : { graph: GraphStructure; edge: GraphEdgeData; } { return graphAddEdgeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public graphRemoveEdge(input: { graphId: string; edgeId?: string; from?: string; to?: string; }) : { graph: GraphStructure; removedEdge: GraphEdgeData; } { return graphRemoveEdgeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public graphHighlightEdge(input: { graphId: string; edgeId?: string; from?: string; to?: string; style?: DsaHighlightStyle | null; }) : { graph: GraphStructure; edge: GraphEdgeData; } { return graphHighlightEdgeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  private insertWordIntoTrie(trie: TrieStructure, rawWord: string) : string[] { return insertWordIntoTrieImpl.call(this as unknown as DsaStateEngineCtx, trie, rawWord); }
  public createTrie(input: { id?: string; label?: string; words?: string[]; overwrite?: boolean; }) : { trie: TrieStructure } { return createTrieImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public getTrie(trieId: string) : { trie: TrieStructure; words: string[] } { return getTrieImpl.call(this as unknown as DsaStateEngineCtx, trieId); }
  public trieInsert(input: { trieId: string; word: string }) : { trie: TrieStructure; pathNodeIds: string[]; } { return trieInsertImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public trieSearch(input: { trieId: string; word: string; highlightPath?: boolean; }) : { trie: TrieStructure; found: boolean; isPrefix: boolean; pathNodeIds: string[]; } { return trieSearchImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public createDpTable(input: { id?: string; label?: string; rows?: number; cols?: number; initialValue?: DsaPrimitiveValue; values?: DsaPrimitiveValue[][]; rowLabels?: string[]; colLabels?: string[]; overwrite?: boolean; }) : { dpTable: DpTableStructure } { return createDpTableImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public getDpTable(dpId: string) : { dpTable: DpTableStructure } { return getDpTableImpl.call(this as unknown as DsaStateEngineCtx, dpId); }
  public dpSetCell(input: { dpId: string; row: number; col: number; value: DsaPrimitiveValue; highlightStyle?: DsaHighlightStyle; }) : { dpTable: DpTableStructure; cell: DpCellData } { return dpSetCellImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public dpResize(input: { dpId: string; rows: number; cols: number; fillValue?: DsaPrimitiveValue; }) : { dpTable: DpTableStructure } { return dpResizeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public createNode(input: { nodeId?: string; kind: DsaNodeKind; value?: DsaPrimitiveValue; label?: string; x?: number; y?: number; meta?: Record<string, unknown>; }) : { node: DsaNode } { return createNodeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public updateNode(input: { nodeId: string; value?: DsaPrimitiveValue; label?: string; meta?: Record<string, unknown>; }) : { node: DsaNode } { return updateNodeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public moveNode(input: { nodeId: string; x: number; y: number }) : { node: DsaNode } { return moveNodeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public duplicateNode(input: { nodeId: string; newNodeId?: string }) : { node: DsaNode } { return duplicateNodeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public removeNode(input: { nodeId: string }) : { removedNodeId: string; removedEdgeIds: string[]; } { return removeNodeImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public connectNodes(input: { fromNodeId: string; toNodeId: string | null; field?: string; directed?: boolean; weight?: number; label?: string; highlight?: DsaHighlightStyle; }) : { mode: "field" | "edge"; fromNode: DsaNode; field?: string; edge?: DsaEdge; } { return connectNodesImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public disconnectNodes(input: { fromNodeId?: string; field?: string; toNodeId?: string; edgeId?: string; }) : { removedEdgeIds: string[]; clearedFields: Array<{ nodeId: string; field: string }>; } { return disconnectNodesImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public assembleStructure(input: { template: AssembleTemplateKind; values?: DsaPrimitiveValue[]; words?: string[]; nodes?: string[]; edges?: Array<{ from: string; to: string; weight?: number; label?: string }>; directed?: boolean; originX?: number; originY?: number; }) : { template: AssembleTemplateKind; nodeIds: string[]; edgeIds: string[]; pointerIds: string[]; } { return assembleStructureImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public simulateNodeStructure(input: { startNodeId: string; operation: NodeSimulationOp; value?: DsaPrimitiveValue; index?: number; traversalOrder?: "inorder" | "preorder" | "postorder" | "levelOrder"; }) : Record<string, unknown> { return simulateNodeStructureImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public evaluateExpression(expression: string) : { expression: string; value: DsaPrimitiveValue; dependencies: string[]; error?: string; } { return evaluateExpressionImpl.call(this as unknown as DsaStateEngineCtx, expression); }
  public createPointer(input: { id?: string; name: string; arrayId?: string; structureId?: string; index?: number; nodeId?: string | null; isNull?: boolean; bindingMode?: PointerBindingMode; placement?: PointerPlacement; color?: string; overwrite?: boolean; }) : { pointer: DsaPointer; } { return createPointerImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public movePointer(input: { pointerId: string; index?: number; nodeId?: string | null; isNull?: boolean; arrayId?: string; structureId?: string; placement?: PointerPlacement; }) : { pointer: DsaPointer; } { return movePointerImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public stepPointer(input: { pointerId: string; direction: PointerStepDirection; allowNull?: boolean; }) : { pointer: DsaPointer } { return stepPointerImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public removePointer(input: { pointerId: string }) : { removedPointer: DsaPointer; } { return removePointerImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public updatePointer(input: { pointerId: string; name?: string; arrayId?: string; structureId?: string; index?: number; nodeId?: string | null; isNull?: boolean; bindingMode?: PointerBindingMode; placement?: PointerPlacement; color?: string; }) : { pointer: DsaPointer; } { return updatePointerImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public createVariable(input: { name: string; value?: DsaPrimitiveValue; expression?: string; isAssertion?: boolean; isGoal?: boolean; label?: string; highlight?: DsaHighlightStyle; overwrite?: boolean; }) : { variable: DsaVariable; } { return createVariableImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public setVariable(input: { name: string; value?: DsaPrimitiveValue; expression?: string | null; isAssertion?: boolean; highlight?: DsaHighlightStyle; createIfMissing?: boolean; }) : { variable: DsaVariable; created: boolean; } { return setVariableImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public renameVariable(input: { oldName: string; newName: string }) : { variable: DsaVariable; } { return renameVariableImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public removeVariable(input: { name: string }) : { removedVariableName: string; } { return removeVariableImpl.call(this as unknown as DsaStateEngineCtx, input); }
  private resolveComparisonOperand( ref: ComparisonOperandRef, ) : ComparisonOperandResolved { return resolveComparisonOperandImpl.call(this as unknown as DsaStateEngineCtx, ref); }
  public compareElements(input: { left: ComparisonOperandRef; right: ComparisonOperandRef; operator?: ComparisonOperator; label?: string; highlightOperands?: boolean; append?: boolean; }) : { comparison: DsaComparison; } { return compareElementsImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public highlightElements(input: { arrayId?: string; structureId?: string; indices?: number[]; nodeIds?: string[]; style?: DsaHighlightStyle; label?: string; replace?: boolean; }) : { highlights: DsaHighlight[]; } { return highlightElementsImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public clearHighlights(input?: { arrayId?: string; structureId?: string; elementIds?: string[]; clearComparisons?: boolean; }) : { clearedHighlights: number; clearedComparisons: number; } { return clearHighlightsImpl.call(this as unknown as DsaStateEngineCtx, input); }
  public listStructures() : { notebookId: string; pageId: string; version: number; structures: Array<{ id: string; kind: DsaStructure["kind"]; label?: string; length: number; values: DsaPrimitiveValue[]; doubly?: boolean; variant?: "binary" | "bst"; directed?: boolean; weighted?: boolean; edgeCount?: number; }>; pointers: Array<{ id: string; name: string; targetStructureId: string; targetElementId: string | null; targetIndex: number | null; bindingMode: PointerBindingMode; detachedReason?: string; }>; variables: Array<{ name: string; value: DsaPrimitiveValue; }>; } { return listStructuresImpl.call(this as unknown as DsaStateEngineCtx); }
  public getCanvasState() : DsaNotebookState { return getCanvasStateImpl.call(this as unknown as DsaStateEngineCtx); }
  private removeStructureDependents(structureId: string) : void { return removeStructureDependentsImpl.call(this as unknown as DsaStateEngineCtx, structureId); }
  public applyUserCanvasSync(payload: UserCanvasSyncPayload) : { semanticChanged: boolean; state: DsaNotebookState; } { return applyUserCanvasSyncImpl.call(this as unknown as DsaStateEngineCtx, payload); }
  public projectToSemanticState() : SemanticState { return projectToSemanticStateImpl.call(this as unknown as DsaStateEngineCtx); }
}
