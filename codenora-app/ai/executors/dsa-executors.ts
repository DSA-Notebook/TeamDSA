/**
 * Cognora Deterministic DSA Executors
 *
 * Implements deterministic algorithmic state machines for:
 * 1. Array Operations
 * 2. Singly Linked List
 * 3. Doubly Linked List
 * 4. Stack
 * 5. Queue
 * 6. Linear Search
 * 7. Binary Search
 * 8. Bubble Sort
 * 9. Selection Sort
 * 10. Insertion Sort
 * 11. Merge Sort
 * 12. Quick Sort
 * 13. Binary Search Tree (BST)
 * 14. AVL Tree (Rotations & Balancing)
 * 15. Heap / Priority Queue
 * 16. Tree Traversals
 * 17. BFS
 * 18. DFS
 * 19. Dijkstra's Algorithm
 * 20. Bellman-Ford Algorithm
 * 21. Generic Conceptual Executor (Universal Fallback)
 */

import { AlgorithmExecutorRegistry } from "./algorithm-executor";
import {
  ArrayExecutor,
  LinkedListExecutor,
  DoublyLinkedListExecutor,
  StackExecutor,
  QueueExecutor,
} from "./dsa/linear-executors";
import {
  LinearSearchExecutor,
  BinarySearchExecutor,
  BubbleSortExecutor,
  SelectionSortExecutor,
  InsertionSortExecutor,
  MergeSortExecutor,
  QuickSortExecutor,
} from "./dsa/search-sort-executors";
import {
  BstExecutor,
  AvlTreeExecutor,
  HeapExecutor,
  TreeTraversalExecutor,
} from "./dsa/tree-executors";
import {
  BfsExecutor,
  DfsExecutor,
  DijkstraExecutor,
  BellmanFordExecutor,
  GenericConceptualExecutor,
} from "./dsa/graph-executors";

export {
  ArrayExecutor,
  LinkedListExecutor,
  DoublyLinkedListExecutor,
  StackExecutor,
  QueueExecutor,
  LinearSearchExecutor,
  BinarySearchExecutor,
  BubbleSortExecutor,
  SelectionSortExecutor,
  InsertionSortExecutor,
  MergeSortExecutor,
  QuickSortExecutor,
  BstExecutor,
  AvlTreeExecutor,
  HeapExecutor,
  TreeTraversalExecutor,
  BfsExecutor,
  DfsExecutor,
  DijkstraExecutor,
  BellmanFordExecutor,
  GenericConceptualExecutor,
};

// ============================================================================
// Register All 20 DSA Executors + Generic Fallback
// ============================================================================
export function registerAllDsaExecutors(): void {
  AlgorithmExecutorRegistry.clear();
  AlgorithmExecutorRegistry.register(new ArrayExecutor());
  AlgorithmExecutorRegistry.register(new LinkedListExecutor());
  AlgorithmExecutorRegistry.register(new DoublyLinkedListExecutor());
  AlgorithmExecutorRegistry.register(new StackExecutor());
  AlgorithmExecutorRegistry.register(new QueueExecutor());
  AlgorithmExecutorRegistry.register(new LinearSearchExecutor());
  AlgorithmExecutorRegistry.register(new BinarySearchExecutor());
  AlgorithmExecutorRegistry.register(new BubbleSortExecutor());
  AlgorithmExecutorRegistry.register(new SelectionSortExecutor());
  AlgorithmExecutorRegistry.register(new InsertionSortExecutor());
  AlgorithmExecutorRegistry.register(new MergeSortExecutor());
  AlgorithmExecutorRegistry.register(new QuickSortExecutor());
  AlgorithmExecutorRegistry.register(new BstExecutor());
  AlgorithmExecutorRegistry.register(new AvlTreeExecutor());
  AlgorithmExecutorRegistry.register(new HeapExecutor());
  AlgorithmExecutorRegistry.register(new TreeTraversalExecutor());
  AlgorithmExecutorRegistry.register(new BfsExecutor());
  AlgorithmExecutorRegistry.register(new DfsExecutor());
  AlgorithmExecutorRegistry.register(new DijkstraExecutor());
  AlgorithmExecutorRegistry.register(new BellmanFordExecutor());
  AlgorithmExecutorRegistry.register(new GenericConceptualExecutor());
}

// Automatically register on module import
registerAllDsaExecutors();
