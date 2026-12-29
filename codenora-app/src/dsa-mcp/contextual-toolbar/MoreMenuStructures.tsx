import React from "react";

import type {
  ArrayStructure,
  CallStackStructure,
  CanvasSelectionTarget,
  DpTableStructure,
  DsaNotebookState,
  GraphStructure,
  HashMapStructure,
  LinkedListStructure,
  QueueStructure,
  StackStructure,
  TreeStructure,
} from "../../../../server/dsa/dsaStateModel";
import { parsePrimitiveInput } from "../DsaComponentPalette";
import { DpControls, LinkControls, RangeControls } from "../GuideControls";
import { MenuDivider, MenuItem } from "./styles";
import type { ActivePopover, RunAndCloseFn } from "./types";

export interface MoreMenuStructuresProps {
  dsaState: DsaNotebookState;
  primaryTarget: CanvasSelectionTarget | null;
  selectedArray: ArrayStructure | null;
  selectedLinkedList: LinkedListStructure | null;
  selectedStack: StackStructure | null;
  selectedQueue: QueueStructure | null;
  selectedTree: TreeStructure | null;
  selectedGraph: GraphStructure | null;
  selectedDpTable: DpTableStructure | null;
  selectedHashMap: HashMapStructure | null;
  selectedCallStack: CallStackStructure | null;
  selectedIndex: number;
  setActivePopover: React.Dispatch<React.SetStateAction<ActivePopover>>;
  valueInputDraft: string;
  hmKeyDraft: string;
  runAndClose: RunAndCloseFn;
}

export const MoreMenuStructures: React.FC<MoreMenuStructuresProps> = ({
  dsaState,
  primaryTarget,
  selectedArray,
  selectedLinkedList,
  selectedStack,
  selectedQueue,
  selectedTree,
  selectedGraph,
  selectedDpTable,
  selectedHashMap,
  selectedCallStack,
  selectedIndex,
  setActivePopover,
  valueInputDraft,
  hmKeyDraft,
  runAndClose,
}) => (
  <>
    {selectedArray && (
      <>
        <RangeControls key={selectedArray.id+selectedIndex} array={selectedArray} index={selectedIndex} apply={runAndClose}/>
        {Object.values(dsaState?.windows??{}).filter(w=>w.structureId===selectedArray.id).map(w=>
          <MenuItem key={w.id} label={"Remove "+w.label+" band"} onClick={()=>runAndClose("remove_window",{windowId:w.id})}/>)}
        <MenuItem
          label="Rename"
          testId="ctx-rename-btn"
          onClick={() => setActivePopover("rename")}
        />
        <MenuItem
          label="Remove cell"
          testId="ctx-remove-element-btn"
          disabled={selectedArray.elements.length <= 1}
          onClick={() =>
            runAndClose("remove_element", {
              arrayId: selectedArray.id,
              index: selectedIndex,
            })
          }
        />
        <MenuItem
          label="Duplicate"
          testId="ctx-duplicate-btn"
          onClick={() =>
            runAndClose("duplicate_array", {
              arrayId: selectedArray.id,
            })
          }
        />
        <MenuDivider />
        <MenuItem
          label="Delete"
          testId="ctx-delete-btn"
          danger
          onClick={() =>
            runAndClose("remove_array", { arrayId: selectedArray.id })
          }
        />
      </>
    )}

    {selectedLinkedList && (
      <>
        {!selectedLinkedList.doubly&&primaryTarget?.index!=null&&<LinkControls key={selectedLinkedList.id+primaryTarget.index} list={selectedLinkedList} index={primaryTarget.index} apply={runAndClose}/>}
        {primaryTarget?.index!=null&&<MenuItem label="Save temp here" onClick={()=>runAndClose("create_pointer",{name:"temp",structureId:selectedLinkedList.id,index:primaryTarget.index,overwrite:true})}/>}
        <MenuItem
          label="Reverse"
          testId="ctx-ll-reverse-btn"
          onClick={() =>
            runAndClose("linked_list_reverse", {
              listId: selectedLinkedList.id,
            })
          }
        />
        {primaryTarget?.elementId && (
          <MenuItem
            label="Update node"
            testId="ctx-ll-update-btn"
            onClick={() =>
              runAndClose("linked_list_update_node", {
                listId: selectedLinkedList.id,
                nodeId: primaryTarget.elementId,
                value: parsePrimitiveInput(valueInputDraft),
              })
            }
          />
        )}
        <MenuItem
          label="Remove node"
          testId="ctx-ll-remove-btn"
          disabled={selectedLinkedList.nodes.length === 0}
          onClick={() =>
            runAndClose("linked_list_remove", {
              listId: selectedLinkedList.id,
              ...(primaryTarget?.elementId
                ? { nodeId: primaryTarget.elementId }
                : { position: "tail" }),
            })
          }
        />
        <MenuDivider />
        <MenuItem
          label="Rename"
          testId="ctx-rename-btn"
          onClick={() => setActivePopover("rename")}
        />
        <MenuItem
          label="Duplicate"
          testId="ctx-duplicate-btn"
          onClick={() =>
            runAndClose("duplicate_structure", {
              structureId: selectedLinkedList.id,
            })
          }
        />
        <MenuDivider />
        <MenuItem
          label="Delete"
          testId="ctx-delete-btn"
          danger
          onClick={() =>
            runAndClose("remove_structure", {
              structureId: selectedLinkedList.id,
            })
          }
        />
      </>
    )}

    {selectedStack && (
      <>
        <MenuItem
          label="Peek top"
          testId="ctx-stack-peek-btn"
          disabled={selectedStack.items.length === 0}
          onClick={() =>
            runAndClose("stack_peek", { stackId: selectedStack.id })
          }
        />
        <MenuDivider />
        <MenuItem
          label="Rename"
          testId="ctx-rename-btn"
          onClick={() => setActivePopover("rename")}
        />
        <MenuItem
          label="Duplicate"
          testId="ctx-duplicate-btn"
          onClick={() =>
            runAndClose("duplicate_structure", {
              structureId: selectedStack.id,
            })
          }
        />
        <MenuDivider />
        <MenuItem
          label="Delete"
          testId="ctx-delete-btn"
          danger
          onClick={() =>
            runAndClose("remove_structure", {
              structureId: selectedStack.id,
            })
          }
        />
      </>
    )}

    {selectedQueue && (
      <>
        <MenuItem
          label="Peek front"
          testId="ctx-queue-peek-btn"
          disabled={selectedQueue.items.length === 0}
          onClick={() =>
            runAndClose("queue_peek", { queueId: selectedQueue.id })
          }
        />
        <MenuDivider />
        <MenuItem
          label="Rename"
          testId="ctx-rename-btn"
          onClick={() => setActivePopover("rename")}
        />
        <MenuItem
          label="Duplicate"
          testId="ctx-duplicate-btn"
          onClick={() =>
            runAndClose("duplicate_structure", {
              structureId: selectedQueue.id,
            })
          }
        />
        <MenuDivider />
        <MenuItem
          label="Delete"
          testId="ctx-delete-btn"
          danger
          onClick={() =>
            runAndClose("remove_structure", {
              structureId: selectedQueue.id,
            })
          }
        />
      </>
    )}

    {selectedTree && (
      <>
        <MenuItem label={selectedTree.showMetrics?"Hide depth & height":"Show depth & height"}
          onClick={()=>runAndClose("tree_view",{structureId:selectedTree.id,showMetrics:!selectedTree.showMetrics})}/>
        {primaryTarget?.elementId && <MenuItem label={selectedTree.subtreeRoot===primaryTarget.elementId?"Clear subtree":"Highlight subtree"}
          onClick={()=>runAndClose("tree_view",{structureId:selectedTree.id,subtreeRoot:selectedTree.subtreeRoot===primaryTarget.elementId?null:primaryTarget.elementId})}/>}
        {primaryTarget?.elementId && (
          <>
            <MenuItem
              label="Remove node"
              testId="ctx-tree-remove-node-btn"
              onClick={() =>
                runAndClose("tree_remove_node", {
                  treeId: selectedTree.id,
                  nodeId: primaryTarget.elementId,
                })
              }
            />
            <MenuDivider />
          </>
        )}
        <MenuItem
          label="Rename"
          testId="ctx-rename-btn"
          onClick={() => setActivePopover("rename")}
        />
        <MenuItem
          label="Duplicate"
          testId="ctx-duplicate-btn"
          onClick={() =>
            runAndClose("duplicate_structure", {
              structureId: selectedTree.id,
            })
          }
        />
        <MenuDivider />
        <MenuItem
          label="Delete"
          testId="ctx-delete-btn"
          danger
          onClick={() =>
            runAndClose("remove_structure", {
              structureId: selectedTree.id,
            })
          }
        />
      </>
    )}

    {selectedGraph && (
      <>
        <MenuItem label={selectedGraph.guide?.showTable?"Hide distances":"Show distances"}
          onClick={()=>runAndClose("graph_traversal",{structureId:selectedGraph.id,showTable:!selectedGraph.guide?.showTable})}/>
        {primaryTarget?.kind==="graph_node"&&primaryTarget.elementId&&(["discovered","processed","unvisited"] as const).map(state=>
          <MenuItem key={state} label={"Mark "+state} onClick={()=>runAndClose("graph_traversal",{structureId:selectedGraph.id,vertices:[{nodeId:primaryTarget.elementId,state}]})}/>)}
        {primaryTarget?.kind === "graph_node" &&
          primaryTarget.elementId && (
            <>
              <MenuItem
                label="Remove node"
                testId="ctx-graph-remove-node-btn"
                onClick={() =>
                  runAndClose("graph_remove_node", {
                    graphId: selectedGraph.id,
                    nodeId: primaryTarget.elementId,
                  })
                }
              />
              <MenuDivider />
            </>
          )}
        {primaryTarget?.kind === "graph_edge" &&
          primaryTarget.edgeId && (
            <>
              <MenuItem
                label="Highlight edge"
                testId="ctx-graph-highlight-edge-btn"
                onClick={() =>
                  runAndClose("graph_highlight_edge", {
                    graphId: selectedGraph.id,
                    edgeId: primaryTarget.edgeId,
                    style: "found",
                  })
                }
              />
              <MenuItem
                label="Remove edge"
                testId="ctx-graph-remove-edge-btn"
                onClick={() =>
                  runAndClose("graph_remove_edge", {
                    graphId: selectedGraph.id,
                    edgeId: primaryTarget.edgeId,
                  })
                }
              />
              <MenuDivider />
            </>
          )}
        <MenuItem
          label="Rename"
          testId="ctx-rename-btn"
          onClick={() => setActivePopover("rename")}
        />
        <MenuItem
          label="Duplicate"
          testId="ctx-duplicate-btn"
          onClick={() =>
            runAndClose("duplicate_structure", {
              structureId: selectedGraph.id,
            })
          }
        />
        <MenuDivider />
        <MenuItem
          label="Delete"
          testId="ctx-delete-btn"
          danger
          onClick={() =>
            runAndClose("remove_structure", {
              structureId: selectedGraph.id,
            })
          }
        />
      </>
    )}

    {selectedDpTable && (
      <>
        {primaryTarget?.row!=null&&primaryTarget.col!=null&&<DpControls dp={selectedDpTable} row={primaryTarget.row} col={primaryTarget.col} apply={runAndClose}/>}
        <MenuItem
          label="Add row"
          testId="ctx-dp-add-row-btn"
          onClick={() =>
            runAndClose("dp_resize", {
              dpId: selectedDpTable.id,
              rows: selectedDpTable.rows + 1,
              cols: selectedDpTable.cols,
            })
          }
        />
        <MenuItem
          label="Add column"
          testId="ctx-dp-add-col-btn"
          onClick={() =>
            runAndClose("dp_resize", {
              dpId: selectedDpTable.id,
              rows: selectedDpTable.rows,
              cols: selectedDpTable.cols + 1,
            })
          }
        />
        <MenuItem
          label="Rename"
          testId="ctx-rename-btn"
          onClick={() => setActivePopover("rename")}
        />
        <MenuDivider />
        <MenuItem
          label="Delete"
          testId="ctx-delete-btn"
          danger
          onClick={() =>
            runAndClose("remove_structure", {
              structureId: selectedDpTable.id,
            })
          }
        />
      </>
    )}

    {selectedHashMap && (
      <>
        {selectedHashMap.variant === "map" && (
          <MenuItem
            label={`Increment '${hmKeyDraft}'`}
            testId="ctx-hm-inc-btn"
            onClick={() =>
              runAndClose("hashmap_put", {
                mapId: selectedHashMap.id,
                key: hmKeyDraft,
                increment: true,
              })
            }
          />
        )}
        <MenuItem
          label={`Remove '${hmKeyDraft}'`}
          testId="ctx-hm-del-key-btn"
          onClick={() =>
            runAndClose("hashmap_delete", {
              mapId: selectedHashMap.id,
              key: hmKeyDraft,
            })
          }
        />
        <MenuDivider />
        <MenuItem
          label="Rename"
          testId="ctx-rename-btn"
          onClick={() => setActivePopover("rename")}
        />
        <MenuItem
          label="Duplicate"
          testId="ctx-duplicate-btn"
          onClick={() =>
            runAndClose("duplicate_structure", {
              structureId: selectedHashMap.id,
            })
          }
        />
        <MenuDivider />
        <MenuItem
          label="Delete"
          testId="ctx-delete-btn"
          danger
          onClick={() =>
            runAndClose("remove_structure", {
              structureId: selectedHashMap.id,
            })
          }
        />
      </>
    )}

    {selectedCallStack && (
      <>
        <MenuItem label={selectedCallStack.showTree===false?"Show recursion tree":"Hide recursion tree"}
          onClick={()=>runAndClose("recursion_view",{structureId:selectedCallStack.id,showTree:selectedCallStack.showTree===false})}/>
        <MenuItem
          label="Rename"
          testId="ctx-rename-btn"
          onClick={() => setActivePopover("rename")}
        />
        <MenuItem
          label="Duplicate"
          testId="ctx-duplicate-btn"
          onClick={() =>
            runAndClose("duplicate_structure", {
              structureId: selectedCallStack.id,
            })
          }
        />
        <MenuDivider />
        <MenuItem
          label="Delete"
          testId="ctx-delete-btn"
          danger
          onClick={() =>
            runAndClose("remove_structure", {
              structureId: selectedCallStack.id,
            })
          }
        />
      </>
    )}

  </>
);
