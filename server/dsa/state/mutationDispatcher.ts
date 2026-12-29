import type { PointerStepDirection } from "../pointerEngine";
import type { NodeSimulationOp } from "../simulationEngine";
import type { AssembleTemplateKind } from "../structureEngine";
import type { RangeKind } from "../structureGuides";
import type { DsaStateEngine } from "./engine";
import type {
  ComparisonOperandRef,
  ComparisonOperator,
  DsaHighlightStyle,
  DsaNodeKind,
  DsaPatternId,
  DsaPrimitiveValue,
  PointerBindingMode,
  PointerPlacement,
} from "./types";

// Shared Mutation Dispatcher (used by both DsaBridgeHub & useDsaMcpBridge)
// ============================================================================

export function executeDsaMutation(
  engine: DsaStateEngine,
  toolName: string,
  args: Record<string, unknown>,
): Record<string, unknown> | null {
  switch (toolName) {
    case "linked_list_relink":
    case "tree_view":
    case "graph_traversal":
    case "dp_explain":
    case "recursion_view":
      return engine.configureGuide(toolName,args);
    case "duplicate_bundle":
      return engine.duplicateBundle(args.copies as Parameters<DsaStateEngine["duplicateBundle"]>[0]);
    case "reset_operations": return engine.resetOperations();
    // Array
    case "create_array":
      return engine.createArray({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        values: (args.values as DsaPrimitiveValue[]) ?? [10, 20, 30],
        overwrite: args.overwrite as boolean | undefined,
      });
    case "update_array_element":
      return engine.updateArrayElement({
        arrayId: args.arrayId as string,
        index: args.index as number,
        value: args.value as DsaPrimitiveValue,
      });
    case "set_array_values":
      return engine.setArrayValues({
        arrayId: args.arrayId as string,
        values: args.values as DsaPrimitiveValue[],
      });
    case "insert_element":
      return engine.insertElement({
        arrayId: args.arrayId as string,
        index: args.index as number,
        value: args.value as DsaPrimitiveValue,
      });
    case "remove_element":
      return engine.removeElement({
        arrayId: args.arrayId as string,
        index: args.index as number,
      });
    case "swap_elements":
      return engine.swapElements({
        arrayId: args.arrayId as string,
        indexA: args.indexA as number,
        indexB: args.indexB as number,
      });
    case "rename_array":
      return engine.renameArray({
        arrayId: args.arrayId as string,
        label: args.label as string,
      });
    case "duplicate_array":
      return engine.duplicateArray({
        arrayId: args.arrayId as string,
        newId: args.newId as string | undefined,
        label: args.label as string | undefined,
      });
    case "remove_array":
      return engine.removeArray({
        arrayId: args.arrayId as string,
      });

    // Generic structure operations
    case "rename_structure":
      return engine.renameStructure({
        structureId: args.structureId as string,
        label: args.label as string,
      });
    case "duplicate_structure":
      return engine.duplicateStructure({
        structureId: args.structureId as string,
        newId: args.newId as string | undefined,
        label: args.label as string | undefined,
      });
    case "remove_structure":
      return engine.removeStructure({
        structureId: args.structureId as string,
      });

    // Linked List
    case "create_linked_list":
      return engine.createLinkedList({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        values: args.values as DsaPrimitiveValue[] | undefined,
        doubly: args.doubly as boolean | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "linked_list_insert":
      return engine.linkedListInsert({
        listId: args.listId as string,
        value: args.value as DsaPrimitiveValue,
        position: args.position as "head" | "tail" | "index" | undefined,
        index: args.index as number | undefined,
      });
    case "linked_list_remove":
      return engine.linkedListRemove({
        listId: args.listId as string,
        nodeId: args.nodeId as string | undefined,
        index: args.index as number | undefined,
        position: args.position as "head" | "tail" | "index" | undefined,
      });
    case "linked_list_update_node":
      return engine.linkedListUpdateNode({
        listId: args.listId as string,
        nodeId: args.nodeId as string | undefined,
        index: args.index as number | undefined,
        value: args.value as DsaPrimitiveValue,
      });
    case "linked_list_reverse":
      return engine.linkedListReverse({
        listId: args.listId as string,
      });

    // Stack
    case "create_stack":
      return engine.createStack({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        values: args.values as DsaPrimitiveValue[] | undefined,
        capacity: args.capacity as number | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "stack_push":
      return engine.stackPush({
        arrayIndex:args.arrayIndex as number|undefined,
        stackId: args.stackId as string,
        value: args.value as DsaPrimitiveValue,
      });
    case "stack_pop":
      return engine.stackPop({
        stackId: args.stackId as string,
      });
    case "stack_peek":
      return engine.stackPeek({
        stackId: args.stackId as string,
        highlightStyle: args.highlightStyle as DsaHighlightStyle | undefined,
      });

    // Queue
    case "create_queue":
      return engine.createQueue({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        values: args.values as DsaPrimitiveValue[] | undefined,
        capacity: args.capacity as number | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "queue_enqueue":
      return engine.queueEnqueue({
        arrayIndex:args.arrayIndex as number|undefined,
        queueId: args.queueId as string,
        value: args.value as DsaPrimitiveValue,
      });
    case "queue_dequeue":
      return engine.queueDequeue({
        queueId: args.queueId as string,
      });
    case "queue_peek":
      return engine.queuePeek({
        queueId: args.queueId as string,
        highlightStyle: args.highlightStyle as DsaHighlightStyle | undefined,
      });

    // Tree / BST
    case "create_tree":
      return engine.createTree({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        variant: args.variant as "binary" | "bst" | undefined,
        values: args.values as (DsaPrimitiveValue | null)[] | undefined,
        nodes: args.nodes as
          | Array<{
              nodeId: string;
              value: DsaPrimitiveValue;
              leftId?: string | null;
              rightId?: string | null;
            }>
          | undefined,
        rootId: args.rootId as string | null | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "tree_insert_node":
      return engine.treeInsertNode({
        treeId: args.treeId as string,
        value: args.value as DsaPrimitiveValue,
        parentId: args.parentId as string | undefined,
        side: args.side as "left" | "right" | undefined,
        nodeId: args.nodeId as string | undefined,
      });
    case "tree_remove_node":
      return engine.treeRemoveNode({
        treeId: args.treeId as string,
        nodeId: args.nodeId as string,
        mode: args.mode as "bst" | "subtree" | undefined,
      });
    case "tree_update_node":
      return engine.treeUpdateNode({
        treeId: args.treeId as string,
        nodeId: args.nodeId as string,
        value: args.value as DsaPrimitiveValue,
      });
    case "tree_search":
      return engine.treeSearch({
        treeId: args.treeId as string,
        value: args.value as DsaPrimitiveValue,
        highlightPath: args.highlightPath as boolean | undefined,
      });

    // Graph
    case "create_graph":
      return engine.createGraph({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        directed: args.directed as boolean | undefined,
        weighted: args.weighted as boolean | undefined,
        nodes: args.nodes as
          | Array<
              | string
              | { nodeId?: string; id?: string; label?: string; value?: DsaPrimitiveValue }
            >
          | undefined,
        edges: args.edges as
          | Array<{
              edgeId?: string;
              from: string;
              to: string;
              weight?: number;
              label?: string;
            }>
          | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "graph_add_node":
      return engine.graphAddNode({
        graphId: args.graphId as string,
        nodeId: args.nodeId as string | undefined,
        label: args.label as string,
        value: args.value as DsaPrimitiveValue | undefined,
      });
    case "graph_remove_node":
      return engine.graphRemoveNode({
        graphId: args.graphId as string,
        nodeId: args.nodeId as string,
      });
    case "graph_update_node":
      return engine.graphUpdateNode({
        graphId: args.graphId as string,
        nodeId: args.nodeId as string,
        label: args.label as string | undefined,
        value: args.value as DsaPrimitiveValue | undefined,
      });
    case "graph_add_edge":
      return engine.graphAddEdge({
        graphId: args.graphId as string,
        from: args.from as string,
        to: args.to as string,
        weight: args.weight as number | undefined,
        label: args.label as string | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "graph_remove_edge":
      return engine.graphRemoveEdge({
        graphId: args.graphId as string,
        edgeId: args.edgeId as string | undefined,
        from: args.from as string | undefined,
        to: args.to as string | undefined,
      });
    case "graph_highlight_edge":
      return engine.graphHighlightEdge({
        graphId: args.graphId as string,
        edgeId: args.edgeId as string | undefined,
        from: args.from as string | undefined,
        to: args.to as string | undefined,
        style: args.style as DsaHighlightStyle | null | undefined,
      });

    // Trie
    case "create_trie":
      return engine.createTrie({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        words: args.words as string[] | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "trie_insert":
      return engine.trieInsert({
        trieId: args.trieId as string,
        word: args.word as string,
      });
    case "trie_search":
      return engine.trieSearch({
        trieId: args.trieId as string,
        word: args.word as string,
        highlightPath: args.highlightPath as boolean | undefined,
      });

    // DP Table
    case "create_dp_table":
      return engine.createDpTable({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        rows: args.rows as number | undefined,
        cols: args.cols as number | undefined,
        initialValue: args.initialValue as DsaPrimitiveValue | undefined,
        values: args.values as DsaPrimitiveValue[][] | undefined,
        rowLabels: args.rowLabels as string[] | undefined,
        colLabels: args.colLabels as string[] | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "dp_set_cell":
      return engine.dpSetCell({
        dpId: args.dpId as string,
        row: args.row as number,
        col: args.col as number,
        value: args.value as DsaPrimitiveValue,
        highlightStyle: args.highlightStyle as DsaHighlightStyle | undefined,
      });
    case "dp_resize":
      return engine.dpResize({
        dpId: args.dpId as string,
        rows: args.rows as number,
        cols: args.cols as number,
        fillValue: args.fillValue as DsaPrimitiveValue | undefined,
      });

    // Free-form Nodes, Connections, Assembly & Simulation
    case "create_node":
      return engine.createNode({
        nodeId: args.nodeId as string | undefined,
        kind: args.kind as DsaNodeKind,
        value: args.value as DsaPrimitiveValue | undefined,
        label: args.label as string | undefined,
        x: args.x as number | undefined,
        y: args.y as number | undefined,
        meta: args.meta as Record<string, unknown> | undefined,
      });
    case "update_node":
      return engine.updateNode({
        nodeId: args.nodeId as string,
        value: args.value as DsaPrimitiveValue | undefined,
        label: args.label as string | undefined,
        meta: args.meta as Record<string, unknown> | undefined,
      });
    case "move_node":
      return engine.moveNode({
        nodeId: args.nodeId as string,
        x: args.x as number,
        y: args.y as number,
      });
    case "duplicate_node":
      return engine.duplicateNode({
        nodeId: args.nodeId as string,
        newNodeId: args.newNodeId as string | undefined,
      });
    case "remove_node":
      return engine.removeNode({
        nodeId: args.nodeId as string,
      });
    case "connect_nodes":
      return engine.connectNodes({
        fromNodeId: args.fromNodeId as string,
        toNodeId: (args.toNodeId as string | null | undefined) ?? null,
        field: args.field as string | undefined,
        directed: args.directed as boolean | undefined,
        weight: args.weight as number | undefined,
        label: args.label as string | undefined,
        highlight: args.highlight as DsaHighlightStyle | undefined,
      });
    case "disconnect_nodes":
      return engine.disconnectNodes({
        fromNodeId: args.fromNodeId as string | undefined,
        field: args.field as string | undefined,
        toNodeId: args.toNodeId as string | undefined,
        edgeId: args.edgeId as string | undefined,
      });
    case "assemble_structure":
      return engine.assembleStructure({
        template: args.template as AssembleTemplateKind,
        values: args.values as DsaPrimitiveValue[] | undefined,
        words: args.words as string[] | undefined,
        nodes: args.nodes as string[] | undefined,
        edges: args.edges as
          | Array<{ from: string; to: string; weight?: number; label?: string }>
          | undefined,
        directed: args.directed as boolean | undefined,
        originX: args.originX as number | undefined,
        originY: args.originY as number | undefined,
      });
    case "simulate_node_structure":
      return engine.simulateNodeStructure({
        startNodeId: args.startNodeId as string,
        operation: args.operation as NodeSimulationOp,
        value: args.value as DsaPrimitiveValue | undefined,
        index: args.index as number | undefined,
        traversalOrder: args.traversalOrder as
          | "inorder"
          | "preorder"
          | "postorder"
          | "levelOrder"
          | undefined,
      });

    // Pointers
    case "create_pointer":
      return engine.createPointer({
        id: args.id as string | undefined,
        name: args.name as string,
        arrayId: args.arrayId as string | undefined,
        structureId: args.structureId as string | undefined,
        index: args.index as number | undefined,
        nodeId: args.nodeId as string | null | undefined,
        isNull: args.isNull as boolean | undefined,
        bindingMode: args.bindingMode as PointerBindingMode | undefined,
        placement: args.placement as PointerPlacement | undefined,
        color: args.color as string | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "move_pointer":
      return engine.movePointer({
        pointerId: args.pointerId as string,
        index: args.index as number | undefined,
        nodeId: args.nodeId as string | null | undefined,
        isNull: args.isNull as boolean | undefined,
        arrayId: args.arrayId as string | undefined,
        structureId: args.structureId as string | undefined,
        placement: args.placement as PointerPlacement | undefined,
      });
    case "step_pointer":
      return engine.stepPointer({
        pointerId: args.pointerId as string,
        direction: args.direction as PointerStepDirection,
        allowNull: args.allowNull as boolean | undefined,
      });
    case "remove_pointer":
      return engine.removePointer({
        pointerId: args.pointerId as string,
      });
    case "update_pointer":
      return engine.updatePointer({
        pointerId: args.pointerId as string,
        name: args.name as string | undefined,
        arrayId: args.arrayId as string | undefined,
        structureId: args.structureId as string | undefined,
        index: args.index as number | undefined,
        nodeId: args.nodeId as string | null | undefined,
        isNull: args.isNull as boolean | undefined,
        bindingMode: args.bindingMode as PointerBindingMode | undefined,
        placement: args.placement as PointerPlacement | undefined,
        color: args.color as string | undefined,
      });

    // Variables
    case "create_variable":
      return engine.createVariable({
        name: args.name as string,
        value: args.value as DsaPrimitiveValue | undefined,
        expression: args.expression as string | undefined,
        isAssertion: args.isAssertion as boolean | undefined,
        label: args.label as string | undefined,
        highlight: args.highlight as DsaHighlightStyle | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "set_variable":
      return engine.setVariable({
        name: args.name as string,
        value: args.value as DsaPrimitiveValue | undefined,
        expression: args.expression as string | null | undefined,
        isAssertion: args.isAssertion as boolean | undefined,
        highlight: args.highlight as DsaHighlightStyle | undefined,
        createIfMissing: args.createIfMissing as boolean | undefined,
      });
    // HashMap / HashSet
    case "create_hashmap":
      return engine.createHashMap({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        variant: args.variant as "map" | "set" | undefined,
        entries: args.entries as
          | Array<{ key: string | number; value?: DsaPrimitiveValue }>
          | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "hashmap_put":
      return engine.hashMapPut({
        mapId: args.mapId as string,
        key: args.key as string | number,
        value: args.value as DsaPrimitiveValue | undefined,
        increment: args.increment as boolean | undefined,
      });
    case "hashmap_delete":
      return engine.hashMapDelete({
        mapId: args.mapId as string,
        key: args.key as string | number,
      });
    case "hashmap_lookup":
      return engine.hashMapLookup({
        mapId: args.mapId as string,
        key: args.key as string | number,
      });
    // Recursion Call Stack
    case "create_call_stack":
      return engine.createCallStack({
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        frames: args.frames as
          | Array<{
              fnName: string;
              argsSummary?: string;
              returnValue?: DsaPrimitiveValue;
              status?: "active" | "waiting" | "returned";
            }>
          | undefined,
        overwrite: args.overwrite as boolean | undefined,
      });
    case "call_stack_push":
      return engine.callStackPush({
        memoized:args.memoized as boolean|undefined,
        stackId: args.stackId as string,
        fnName: args.fnName as string,
        argsSummary: args.argsSummary as string | undefined,
      });
    case "call_stack_pop":
      return engine.callStackPop({
        stackId: args.stackId as string,
        returnValue: args.returnValue as DsaPrimitiveValue | undefined,
      });
    // Sliding Windows & Patterns
    case "create_window":
      return engine.createWindow({
        rangeKind:args.rangeKind as RangeKind|undefined,
        id: args.id as string | undefined,
        label: args.label as string | undefined,
        structureId: args.structureId as string | undefined,
        arrayId: args.arrayId as string | undefined,
        startPointerId: args.startPointerId as string | undefined,
        endPointerId: args.endPointerId as string | undefined,
        startIndex: args.startIndex as number | undefined,
        endIndex: args.endIndex as number | undefined,
        color: args.color as string | undefined,
      });
    case "remove_window":
      return engine.removeWindow({
        windowId: args.windowId as string,
      });
    case "load_pattern":
      return engine.loadPattern({
        pattern: args.pattern as DsaPatternId,
        clearExisting: args.clearExisting as boolean | undefined,
      });
    case "rename_variable":
      return engine.renameVariable({
        oldName: args.oldName as string,
        newName: args.newName as string,
      });
    case "remove_variable":
      return engine.removeVariable({
        name: args.name as string,
      });

    // Comparisons & Highlights
    case "compare_elements":
      return engine.compareElements({
        left: args.left as ComparisonOperandRef,
        right: args.right as ComparisonOperandRef,
        operator: args.operator as ComparisonOperator | undefined,
        label: args.label as string | undefined,
        highlightOperands: args.highlightOperands as boolean | undefined,
        append: args.append as boolean | undefined,
      });
    case "highlight_elements":
      return engine.highlightElements({
        arrayId: args.arrayId as string | undefined,
        structureId: args.structureId as string | undefined,
        indices: args.indices as number[] | undefined,
        nodeIds: args.nodeIds as string[] | undefined,
        style: args.style as DsaHighlightStyle | undefined,
        label: args.label as string | undefined,
        replace: args.replace as boolean | undefined,
      });
    case "clear_highlights":
      return engine.clearHighlights({
        arrayId: args.arrayId as string | undefined,
        structureId: args.structureId as string | undefined,
        elementIds: args.elementIds as string[] | undefined,
        clearComparisons: args.clearComparisons as boolean | undefined,
      });

    default:
      return null;
  }
}
