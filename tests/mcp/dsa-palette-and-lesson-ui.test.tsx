import React from "react";
import {
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import { DsaComponentPalette } from "../../codenora-app/src/dsa-mcp/DsaComponentPalette";
import { DsaContextualToolbar } from "../../codenora-app/src/dsa-mcp/DsaContextualToolbar";
import { DsaVariablePointerPanel } from "../../codenora-app/src/dsa-mcp/DsaVariablePointerPanel";

describe("Redesigned Component Library, Contextual Toolbar & Lesson Card", () => {
  it("renders tabbed searchable Insert popover without permanent forms and inserts on click", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", label: "nums", values: [10, 25, 7] });

    const onExecuteAction = vi.fn().mockReturnValue({ ok: true });
    const onToggleOpen = vi.fn();

    render(
      <DsaComponentPalette
        isOpen={true}
        onToggleOpen={onToggleOpen}
        dsaState={engine.getSnapshot()}
        onExecuteAction={onExecuteAction}
        ownerDocument={document}
      />,
    );

    expect(screen.queryByTestId("palette-live-editor")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("palette-upcoming-structures"),
    ).not.toBeInTheDocument();

    // Structures tab (default)
    fireEvent.click(screen.getByTestId("palette-add-array"));
    expect(onExecuteAction).toHaveBeenCalledWith(
      "create_array",
      expect.objectContaining({
        label: "nums_2",
        values: [10, 25, 7, 42, 18],
      }),
    );

    fireEvent.click(screen.getByTestId("palette-add-linked-list"));
    expect(onExecuteAction).toHaveBeenCalledWith("assemble_structure", {
      template: "singly_linked_list",
      values: [10, 20, 30, 40],
    });

    fireEvent.click(screen.getByTestId("palette-add-stack"));
    expect(onExecuteAction).toHaveBeenCalledWith(
      "create_stack",
      expect.objectContaining({
        label: "stack",
        values: [10, 20, 30],
      }),
    );

    fireEvent.click(screen.getByTestId("palette-add-queue"));
    expect(onExecuteAction).toHaveBeenCalledWith(
      "create_queue",
      expect.objectContaining({
        label: "queue",
        values: [10, 20, 30],
      }),
    );

    fireEvent.click(screen.getByTestId("palette-add-tree"));
    expect(onExecuteAction).toHaveBeenCalledWith("assemble_structure", {
      template: "bst",
      values: [50, 30, 70, 20, 40, 60, 80],
    });

    fireEvent.click(screen.getByTestId("palette-add-graph"));
    expect(onExecuteAction).toHaveBeenCalledWith(
      "assemble_structure",
      expect.objectContaining({
        template: "graph",
        directed: false,
        nodes: ["A", "B", "C", "D"],
      }),
    );

    // Pinned footer: Pointer & Variable
    fireEvent.click(screen.getByTestId("palette-add-pointer"));
    expect(onExecuteAction).toHaveBeenCalledWith(
      "create_pointer",
      expect.objectContaining({
        name: "i",
        arrayId: "nums",
        index: 0,
      }),
    );

    fireEvent.click(screen.getByTestId("palette-add-variable"));
    expect(onExecuteAction).toHaveBeenCalledWith(
      "create_variable",
      expect.objectContaining({
        name: "largest",
        value: 10,
      }),
    );

    // Switch to Blocks tab for individual building blocks
    fireEvent.click(screen.getByTestId("palette-tab-blocks"));
    expect(screen.getByTestId("palette-building-blocks")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("palette-add-element"));
    expect(onExecuteAction).toHaveBeenCalledWith(
      "insert_element",
      expect.objectContaining({
        arrayId: "nums",
        index: 3,
        value: 30,
      }),
    );

    fireEvent.click(screen.getByTestId("palette-add-node-list"));
    expect(onExecuteAction).toHaveBeenCalledWith("create_node", {
      kind: "list_node",
      value: 10,
    });

    // Quick search across both tabs + Enter inserts top match
    const searchInput = screen.getByTestId("palette-search-input");
    fireEvent.change(searchInput, { target: { value: "dp table" } });
    fireEvent.keyDown(searchInput, { key: "Enter" });
    expect(onExecuteAction).toHaveBeenCalledWith(
      "create_dp_table",
      expect.objectContaining({
        label: "dp",
        rows: 4,
        cols: 5,
      }),
    );

    // Clear search and test 1-click Patterns tab
    fireEvent.change(searchInput, { target: { value: "" } });
    fireEvent.click(screen.getByTestId("palette-tab-patterns"));
    expect(screen.getByTestId("palette-patterns")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("palette-pattern-two-pointers"));
    expect(onExecuteAction).toHaveBeenCalledWith("load_pattern", {
      pattern: "two_pointers",
    });
  });

  it("manages reactive variables and pointers in DsaVariablePointerPanel with auto-detected formulas", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", values: [10, 20, 30, 40] });
    engine.createPointer({ name: "i", structureId: "nums", index: 0 });
    engine.createPointer({ name: "j", structureId: "nums", index: 3 });
    engine.createVariable({ name: "length", expression: "j - i" });

    const onExecuteAction = vi.fn().mockReturnValue({ ok: true });
    const onRestoreSnapshot = vi.fn();
    render(
      <DsaVariablePointerPanel
        isOpen={true}
        onToggleOpen={vi.fn()}
        dsaState={engine.getSnapshot()}
        onExecuteAction={onExecuteAction}
        onRestoreSnapshot={onRestoreSnapshot}
        ownerDocument={document}
      />,
    );

    expect(screen.getByTestId("panel-var-val-length")).toHaveTextContent("3");
    fireEvent.click(screen.getByTestId("panel-ptr-next-i"));
    expect(onExecuteAction).toHaveBeenCalledWith("step_pointer", {
      pointerId: "i",
      direction: "next",
    });

    // Inline variable editing directly in drawer
    fireEvent.click(screen.getByTestId("panel-var-edit-length"));
    const inlineInput = screen.getByTestId("panel-var-edit-input-length");
    fireEvent.change(inlineInput, { target: { value: "j - i + 1" } });
    fireEvent.keyDown(inlineInput, { key: "Enter" });
    expect(onExecuteAction).toHaveBeenCalledWith("set_variable", {
      name: "length",
      expression: "j - i + 1",
    });

    // Create direct null pointer (e.g. prev -> null)
    fireEvent.change(screen.getByTestId("panel-new-ptr-name"), {
      target: { value: "prev" },
    });
    fireEvent.change(screen.getByTestId("panel-new-ptr-target"), {
      target: { value: "__null__" },
    });
    fireEvent.click(screen.getByTestId("panel-add-ptr-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("create_pointer", {
      name: "prev",
      isNull: true,
      overwrite: true,
    });

    // Dry-run step trace snapshot, filmstrip player, code sync & restore
    fireEvent.click(screen.getByTestId("panel-tab-code"));
    const preset = screen.getByTestId("panel-code-preset-select");
    expect(preset).toHaveValue("");
    expect(screen.queryByTestId("panel-code-line-3")).toBeNull();
    fireEvent.change(preset, { target: { value: "two_sum" } });
    fireEvent.click(screen.getByTestId("panel-code-line-3"));
    fireEvent.click(screen.getByTestId("panel-record-step-btn"));
    fireEvent.click(screen.getByTestId("panel-tab-trace"));
    expect(screen.getByTestId("panel-trace-player")).toBeInTheDocument();
    expect(screen.getByTestId("panel-trace-step-1")).toHaveTextContent("L3");
    fireEvent.click(screen.getByTestId("panel-trace-step-1"));
    expect(onRestoreSnapshot).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("panel-tab-live"));

    // Quick pointer-pair Swap & Window buttons
    fireEvent.click(screen.getByTestId("panel-quick-swap-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("swap_elements", {
      arrayId: "nums",
      indexA: 0,
      indexB: 3,
    });
    fireEvent.click(screen.getByTestId("panel-quick-window-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("create_window", {
      arrayId: "nums",
      startPointerId: "i",
      endPointerId: "j",
      label: "window",
    });

    // Formula auto-detected (no mode toggle needed)
    fireEvent.change(screen.getByTestId("panel-new-var-name"), {
      target: { value: "mid" },
    });
    fireEvent.change(screen.getByTestId("panel-new-var-input"), {
      target: { value: "floor((i + j) / 2)" },
    });
    fireEvent.click(screen.getByTestId("panel-add-var-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("create_variable", {
      name: "mid",
      expression: "floor((i + j) / 2)",
      overwrite: true,
    });

    // Literal auto-detected
    fireEvent.change(screen.getByTestId("panel-new-var-name"), {
      target: { value: "target" },
    });
    fireEvent.change(screen.getByTestId("panel-new-var-input"), {
      target: { value: "42" },
    });
    fireEvent.click(screen.getByTestId("panel-add-var-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("create_variable", {
      name: "target",
      value: 42,
      overwrite: true,
    });
  });

  it("shows slim contextual toolbar + overflow menu for Linked List, Stack, Queue, Tree/BST, Graph, and Free-Form Node", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    const { linkedList } = engine.createLinkedList({
      id: "ll",
      label: "list",
      values: [10, 20],
    });
    engine.createStack({ id: "st", label: "stack", values: [1, 2] });
    engine.createQueue({ id: "q", label: "queue", values: [5, 6] });
    const { tree } = engine.createTree({
      id: "bst",
      label: "bst",
      variant: "bst",
      values: [50, 30, 70],
    });
    const { graph } = engine.createGraph({
      id: "g",
      label: "graph",
      nodes: ["A", "B"],
      edges: [{ from: "A", to: "B", weight: 4 }],
    });
    const { node: freeNode } = engine.createNode({
      kind: "list_node",
      value: 15,
    });

    const onExecuteAction = vi.fn().mockReturnValue({ ok: true });
    const onUndo = vi.fn().mockReturnValue(true);
    const onRedo = vi.fn().mockReturnValue(true);

    // Linked list selected
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["ll-0"],
        dsaTargets: [
          {
            kind: "linked_list_node",
            structureId: "ll",
            elementId: linkedList.nodes[0].nodeId,
            index: 0,
          },
        ],
      },
    });
    const { rerender } = render(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={false}
        canRedo={false}
        onExecuteAction={onExecuteAction}
        onUndo={onUndo}
        onRedo={onRedo}
        ownerDocument={document}
      />,
    );
    expect(screen.getByTestId("ctx-selected-label")).toHaveTextContent("list");
    fireEvent.click(screen.getByTestId("ctx-ll-insert-head-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("linked_list_insert", {
      listId: "ll",
      position: "head",
      value: 10,
    });
    // Secondary action lives in ⋯ overflow menu
    fireEvent.click(screen.getByTestId("ctx-more-btn"));
    fireEvent.click(screen.getByTestId("ctx-ll-reverse-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("linked_list_reverse", {
      listId: "ll",
    });

    // Stack selected
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["st-0"],
        dsaTargets: [{ kind: "stack_item", structureId: "st" }],
      },
    });
    rerender(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={false}
        canRedo={false}
        onExecuteAction={onExecuteAction}
        onUndo={onUndo}
        onRedo={onRedo}
        ownerDocument={document}
      />,
    );
    fireEvent.click(screen.getByTestId("ctx-stack-push-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("stack_push", {
      stackId: "st",
      value: 42,
    });
    fireEvent.click(screen.getByTestId("ctx-stack-pop-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("stack_pop", {
      stackId: "st",
    });
    fireEvent.click(screen.getByTestId("ctx-more-btn"));
    fireEvent.click(screen.getByTestId("ctx-stack-peek-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("stack_peek", {
      stackId: "st",
    });

    // Queue selected
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["q-0"],
        dsaTargets: [{ kind: "queue_item", structureId: "q" }],
      },
    });
    rerender(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={false}
        canRedo={false}
        onExecuteAction={onExecuteAction}
        onUndo={onUndo}
        onRedo={onRedo}
        ownerDocument={document}
      />,
    );
    fireEvent.click(screen.getByTestId("ctx-queue-enqueue-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("queue_enqueue", {
      queueId: "q",
      value: 42,
    });
    fireEvent.click(screen.getByTestId("ctx-queue-dequeue-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("queue_dequeue", {
      queueId: "q",
    });
    fireEvent.click(screen.getByTestId("ctx-more-btn"));
    fireEvent.click(screen.getByTestId("ctx-queue-peek-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("queue_peek", {
      queueId: "q",
    });

    // Tree selected
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["t-0"],
        dsaTargets: [
          { kind: "tree_node", structureId: "bst", elementId: tree.rootId! },
        ],
      },
    });
    rerender(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={false}
        canRedo={false}
        onExecuteAction={onExecuteAction}
        onUndo={onUndo}
        onRedo={onRedo}
        ownerDocument={document}
      />,
    );
    fireEvent.click(screen.getByTestId("ctx-tree-insert-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("tree_insert_node", {
      treeId: "bst",
      value: 42,
    });
    fireEvent.click(screen.getByTestId("ctx-tree-search-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("tree_search", {
      treeId: "bst",
      value: 42,
      highlightPath: true,
    });
    fireEvent.click(screen.getByTestId("ctx-more-btn"));
    fireEvent.click(screen.getByTestId("ctx-tree-remove-node-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("tree_remove_node", {
      treeId: "bst",
      nodeId: tree.rootId!,
    });

    // Graph edge selected
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["ge-0"],
        dsaTargets: [
          { kind: "graph_edge", structureId: "g", edgeId: graph.edges[0].edgeId },
        ],
      },
    });
    rerender(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={false}
        canRedo={false}
        onExecuteAction={onExecuteAction}
        onUndo={onUndo}
        onRedo={onRedo}
        ownerDocument={document}
      />,
    );
    fireEvent.click(screen.getByTestId("ctx-more-btn"));
    fireEvent.click(screen.getByTestId("ctx-graph-highlight-edge-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("graph_highlight_edge", {
      graphId: "g",
      edgeId: graph.edges[0].edgeId,
      style: "found",
    });
    fireEvent.click(screen.getByTestId("ctx-more-btn"));
    fireEvent.click(screen.getByTestId("ctx-graph-remove-edge-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("graph_remove_edge", {
      graphId: "g",
      edgeId: graph.edges[0].edgeId,
    });

    // Free-form canvas node selected -> Run ▾ menu
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["fn-0"],
        dsaTargets: [{ kind: "canvas_node", nodeId: freeNode.nodeId }],
      },
    });
    rerender(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={false}
        canRedo={false}
        onExecuteAction={onExecuteAction}
        onUndo={onUndo}
        onRedo={onRedo}
        ownerDocument={document}
      />,
    );
    fireEvent.click(screen.getByTestId("ctx-cnode-sim-btn"));
    fireEvent.click(screen.getByTestId("ctx-cnode-sim-reverse"));
    expect(onExecuteAction).toHaveBeenCalledWith("simulate_node_structure", {
      startNodeId: freeNode.nodeId,
      operation: "reverse",
    });
  });

  it("shows contextual toolbar only for selected array, pointer, or variable and dispatches canonical actions", () => {
    const engine = new DsaStateEngine("nb-1", "page-1");
    engine.createArray({ id: "nums", label: "nums", values: [10, 25, 7] });
    engine.createPointer({ id: "ptr-i", name: "i", arrayId: "nums", index: 0 });
    engine.createVariable({ name: "largest", value: 10 });

    const onExecuteAction = vi.fn().mockReturnValue({ ok: true });
    const onUndo = vi.fn().mockReturnValue(true);
    const onRedo = vi.fn().mockReturnValue(true);

    // 1. Nothing selected -> toolbar hidden
    const { rerender } = render(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={false}
        canRedo={false}
        onExecuteAction={onExecuteAction}
        onUndo={onUndo}
        onRedo={onRedo}
        ownerDocument={document}
      />,
    );
    expect(screen.queryByTestId("dsa-contextual-toolbar")).not.toBeInTheDocument();

    // 2. Array cell selected
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["el-1"],
        dsaTargets: [{ kind: "array_element", structureId: "nums", index: 1 }],
      },
    });
    rerender(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={true}
        canRedo={false}
        onExecuteAction={onExecuteAction}
        onUndo={onUndo}
        onRedo={onRedo}
        ownerDocument={document}
      />,
    );

    expect(screen.getByTestId("ctx-selected-label")).toHaveTextContent("nums[1]");

    // Edit values popover (bulk CSV + persistent cell input)
    fireEvent.click(screen.getByTestId("ctx-edit-values-btn"));
    const bulkInput = screen.getByTestId("ctx-array-bulk-input");
    fireEvent.change(bulkInput, { target: { value: "2, 5, 7, 11, 15" } });
    fireEvent.click(screen.getByTestId("ctx-array-bulk-apply-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("set_array_values", {
      arrayId: "nums",
      values: [2, 5, 7, 11, 15],
    });
    // Popover stays open after edits
    expect(screen.getByTestId("ctx-edit-values-popover")).toBeInTheDocument();

    const cellInput = screen.getByTestId("ctx-cell-input-1");
    fireEvent.change(cellInput, { target: { value: "50" } });
    fireEvent.keyDown(cellInput, { key: "Enter" });
    expect(onExecuteAction).toHaveBeenCalledWith("update_array_element", {
      arrayId: "nums",
      index: 1,
      value: 50,
    });

    // 1-click semantic highlight swatch on selected array cell
    fireEvent.click(screen.getByTestId("ctx-highlight-btn"));
    fireEvent.click(screen.getByTestId("ctx-highlight-found"));
    expect(onExecuteAction).toHaveBeenCalledWith("highlight_elements", {
      arrayId: "nums",
      indices: [1],
      style: "found",
    });

    // Rename array (via ⋯ overflow menu)
    fireEvent.click(screen.getByTestId("ctx-more-btn"));
    fireEvent.click(screen.getByTestId("ctx-rename-btn"));
    const renameInput = screen.getByTestId("ctx-rename-input");
    fireEvent.change(renameInput, { target: { value: "scores" } });
    fireEvent.click(screen.getByTestId("ctx-rename-save-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("rename_array", {
      arrayId: "nums",
      label: "scores",
    });

    fireEvent.click(screen.getByTestId("ctx-add-pointer-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith(
      "create_pointer",
      expect.objectContaining({ arrayId: "nums", index: 1, name: "j" }),
    );

    fireEvent.click(screen.getByTestId("ctx-more-btn"));
    fireEvent.click(screen.getByTestId("ctx-duplicate-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("duplicate_array", {
      arrayId: "nums",
    });

    fireEvent.click(screen.getByTestId("ctx-undo-btn"));
    expect(onUndo).toHaveBeenCalled();

    // 3. Pointer selected
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["ptr-el"],
        dsaTargets: [{ kind: "pointer", pointerId: "ptr-i", structureId: "nums" }],
      },
    });
    rerender(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={true}
        canRedo={true}
        onExecuteAction={onExecuteAction}
        onUndo={onUndo}
        onRedo={onRedo}
        ownerDocument={document}
      />,
    );
    expect(screen.getByTestId("ctx-selected-label")).toHaveTextContent("Pointer i");
    fireEvent.click(screen.getByTestId("ctx-pointer-next-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("move_pointer", {
      pointerId: "ptr-i",
      index: 1,
    });
    fireEvent.click(screen.getByTestId("ctx-more-btn"));
    fireEvent.click(screen.getByTestId("ctx-pointer-binding-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("update_pointer", {
      pointerId: "ptr-i",
      bindingMode: "index",
    });

    // 4. Variable selected (smart single input for literal or formula)
    engine.applyUserCanvasSync({
      selection: {
        elementIds: ["var-el"],
        dsaTargets: [{ kind: "variable", variableName: "largest" }],
      },
    });
    rerender(
      <DsaContextualToolbar
        dsaState={engine.getSnapshot()}
        canUndo={true}
        canRedo={true}
        onExecuteAction={onExecuteAction}
        onUndo={onUndo}
        onRedo={onRedo}
        ownerDocument={document}
      />,
    );
    const varValInput = screen.getByTestId("ctx-variable-value-input");
    fireEvent.change(varValInput, { target: { value: "99" } });
    fireEvent.click(screen.getByTestId("ctx-variable-apply-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("set_variable", {
      name: "largest",
      value: 99,
    });

    // Formula auto-detection in the same input
    fireEvent.change(varValInput, { target: { value: "j - i" } });
    expect(screen.getByTestId("ctx-variable-fx-badge")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("ctx-variable-apply-btn"));
    expect(onExecuteAction).toHaveBeenCalledWith("set_variable", {
      name: "largest",
      expression: "j - i",
    });
  });
});
