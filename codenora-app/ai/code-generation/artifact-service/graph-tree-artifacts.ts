import type { StepCodeContext, SupportedLanguage } from "./types";

// =========================================================================
// 3. DIJKSTRA CODE ARTIFACT GENERATOR
// =========================================================================
export function buildDijkstraArtifact(
  lang: SupportedLanguage,
  stepTitles?: string[],
): { fullSource: string; stepContexts: StepCodeContext[] } {
  let fullSource = "";
  let lineMap: Record<number, number[]> = {};

  if (lang === "python") {
    fullSource = `import heapq

def dijkstra(graph, start_vertex):
    # Initialize distances and priority queue
    distances = {vertex: float('infinity') for vertex in graph}
    distances[start_vertex] = 0
    pq = [(0, start_vertex)]
    predecessors = {vertex: None for vertex in graph}

    while pq:
        current_distance, current_vertex = heapq.heappop(pq)

        if current_distance > distances[current_vertex]:
            continue

        for neighbor, weight in graph[current_vertex].items():
            distance = current_distance + weight

            # Relaxation step: update shorter path found
            if distance < distances[neighbor]:
                distances[neighbor] = distance
                predecessors[neighbor] = current_vertex
                heapq.heappush(pq, (distance, neighbor))

    return distances, predecessors`;
    lineMap = {
      0: [4, 5, 6, 7], // Initialization
      1: [10, 11], // Extract min vertex
      2: [15, 16], // Inspect neighbors
      3: [18, 19, 20, 21], // Relaxation
      4: [23], // Algorithm complete
    };
  } else if (lang === "javascript") {
    fullSource = `function dijkstra(graph, startNode) {
  const distances = {};
  const predecessors = {};
  const visited = new Set();

  for (const node in graph) {
    distances[node] = Infinity;
    predecessors[node] = null;
  }
  distances[startNode] = 0;

  while (visited.size < Object.keys(graph).length) {
    // Extract unvisited node with smallest distance
    let minNode = null;
    let minDistance = Infinity;

    for (const node in distances) {
      if (!visited.has(node) && distances[node] < minDistance) {
        minDistance = distances[node];
        minNode = node;
      }
    }

    if (!minNode || minDistance === Infinity) break;
    visited.add(minNode);

    // Relax all outgoing edges
    for (const neighbor in graph[minNode]) {
      const weight = graph[minNode][neighbor];
      const newDist = distances[minNode] + weight;

      if (newDist < distances[neighbor]) {
        distances[neighbor] = newDist;
        predecessors[neighbor] = minNode;
      }
    }
  }

  return { distances, predecessors };
}`;
    lineMap = {
      0: [2, 3, 4, 5, 6, 7, 8, 9],
      1: [13, 14, 15, 16, 17, 18, 19],
      2: [24, 25, 26],
      3: [28, 29, 30, 31],
      4: [35],
    };
  } else if (lang === "java") {
    fullSource = `import java.util.*;

public class DijkstraAlgorithm {
    static class Edge {
        int target, weight;
        Edge(int t, int w) { target = t; weight = w; }
    }

    public static int[] dijkstra(List<List<Edge>> graph, int source, int n) {
        int[] dist = new int[n];
        Arrays.fill(dist, Integer.MAX_VALUE);
        dist[source] = 0;

        PriorityQueue<int[]> pq = new PriorityQueue<>(Comparator.comparingInt(a -> a[1]));
        pq.offer(new int[]{source, 0});

        while (!pq.isEmpty()) {
            int[] curr = pq.poll();
            int u = curr[0], d = curr[1];

            if (d > dist[u]) continue;

            for (Edge edge : graph.get(u)) {
                if (dist[u] + edge.weight < dist[edge.target]) {
                    dist[edge.target] = dist[u] + edge.weight;
                    pq.offer(new int[]{edge.target, dist[edge.target]});
                }
            }
        }
        return dist;
    }
}`;
    lineMap = {
      0: [9, 10, 11, 13, 14],
      1: [17, 18],
      2: [21, 22],
      3: [23, 24],
      4: [28],
    };
  } else {
    // C++
    fullSource = `#include <iostream>
#include <vector>
#include <queue>

using namespace std;

vector<int> dijkstra(int n, vector<vector<pair<int, int>>>& adj, int src) {
    vector<int> dist(n, 1e9);
    dist[src] = 0;

    priority_queue<pair<int, int>, vector<pair<int, int>>, greater<>> pq;
    pq.push({0, src});

    while (!pq.empty()) {
        auto [d, u] = pq.top();
        pq.pop();

        if (d > dist[u]) continue;

        for (auto& [v, weight] : adj[u]) {
            if (dist[u] + weight < dist[v]) {
                dist[v] = dist[u] + weight;
                pq.push({dist[v], v});
            }
        }
    }
    return dist;
}`;
    lineMap = {
      0: [8, 9, 11, 12],
      1: [15, 16],
      2: [20, 21],
      3: [22, 23],
      4: [27],
    };
  }

  const lines = fullSource.split("\n");
  const count = Math.max(5, stepTitles?.length || 5);
  const stepContexts: StepCodeContext[] = [];

  for (let i = 0; i < count; i++) {
    const mapped = lineMap[i] || lineMap[i % 5] || [1];
    const snippetLines = mapped
      .filter((l) => l >= 1 && l <= lines.length)
      .map((l) => lines[l - 1])
      .join("\n");

    stepContexts.push({
      stepIndex: i,
      title: stepTitles?.[i] || `Step ${i + 1}`,
      highlightLines: mapped,
      snippet: snippetLines || lines[0],
    });
  }

  return { fullSource, stepContexts };
}

// =========================================================================
// 4. AVL TREE CODE ARTIFACT GENERATOR
// =========================================================================
export function buildAvlTreeArtifact(
  values: any[],
  lang: SupportedLanguage,
  stepTitles?: string[],
): { fullSource: string; stepContexts: StepCodeContext[] } {
  let fullSource = "";
  if (lang === "python") {
    fullSource = `class AVLNode:
    def __init__(self, key):
        self.key = key
        self.left = None
        self.right = None
        self.height = 1

def get_height(node):
    return node.height if node else 0

def get_balance(node):
    return get_height(node.left) - get_height(node.right) if node else 0

def right_rotate(y):
    x = y.left
    T2 = x.right
    # Perform rotation
    x.right = y
    y.left = T2
    # Update heights
    y.height = 1 + max(get_height(y.left), get_height(y.right))
    x.height = 1 + max(get_height(x.left), get_height(x.right))
    return x

def insert(node, key):
    if not node:
        return AVLNode(key)
    if key < node.key:
        node.left = insert(node.left, key)
    else:
        node.right = insert(node.right, key)

    node.height = 1 + max(get_height(node.left), get_height(node.right))
    balance = get_balance(node)

    # Left-Left Case -> Right Rotation
    if balance > 1 and key < node.left.key:
        return right_rotate(node)

    return node`;
  } else {
    fullSource = `function insertAVL(node, key) {
  if (!node) return new Node(key);
  if (key < node.key) node.left = insertAVL(node.left, key);
  else node.right = insertAVL(node.right, key);

  node.height = 1 + Math.max(getHeight(node.left), getHeight(node.right));
  const balance = getBalance(node);

  if (balance > 1 && key < node.left.key) {
    return rightRotate(node);
  }
  return node;
}`;
  }

  const lines = fullSource.split("\n");
  const count = Math.max(4, stepTitles?.length || 4);
  const stepContexts: StepCodeContext[] = [];

  for (let i = 0; i < count; i++) {
    const mapped =
      i === 0
        ? [2, 3]
        : i === 1
        ? [10, 11]
        : i === 2
        ? [13, 14, 15, 16]
        : [23, 24];
    const snippetLines = mapped
      .filter((l) => l >= 1 && l <= lines.length)
      .map((l) => lines[l - 1])
      .join("\n");
    stepContexts.push({
      stepIndex: i,
      title: stepTitles?.[i] || `Step ${i + 1}`,
      highlightLines: mapped,
      snippet: snippetLines || lines[0],
    });
  }

  return { fullSource, stepContexts };
}

// =========================================================================
// 5. BST CODE ARTIFACT GENERATOR
// =========================================================================
export function buildBstArtifact(
  values: any[],
  lang: SupportedLanguage,
  stepTitles?: string[],
): { fullSource: string; stepContexts: StepCodeContext[] } {
  let fullSource = "";
  if (lang === "python") {
    fullSource = `class TreeNode:
    def __init__(self, val=0):
        self.val = val
        self.left = None
        self.right = None

def bst_insert(root, val):
    if not root:
        return TreeNode(val)
    if val < root.val:
        root.left = bst_insert(root.left, val)
    else:
        root.right = bst_insert(root.right, val)
    return root`;
  } else {
    fullSource = `function bstInsert(root, val) {
  if (!root) return new TreeNode(val);
  if (val < root.val) root.left = bstInsert(root.left, val);
  else root.right = bstInsert(root.right, val);
  return root;
}`;
  }

  const lines = fullSource.split("\n");
  const count = Math.max(3, stepTitles?.length || 3);
  const stepContexts: StepCodeContext[] = [];

  for (let i = 0; i < count; i++) {
    const mapped = i === 0 ? [2, 3] : i === 1 ? [7, 8] : [9, 10];
    const snippetLines = mapped
      .filter((l) => l >= 1 && l <= lines.length)
      .map((l) => lines[l - 1])
      .join("\n");
    stepContexts.push({
      stepIndex: i,
      title: stepTitles?.[i] || `Step ${i + 1}`,
      highlightLines: mapped,
      snippet: snippetLines || lines[0],
    });
  }

  return { fullSource, stepContexts };
}

// =========================================================================
// 6. SORTING CODE ARTIFACT GENERATOR
// =========================================================================
export function buildSortArtifact(
  arr: any[],
  concept: string,
  lang: SupportedLanguage,
  stepTitles?: string[],
): { fullSource: string; stepContexts: StepCodeContext[] } {
  const isMerge = concept.includes("merge");
  let fullSource = "";

  if (isMerge) {
    if (lang === "python") {
      fullSource = `def merge_sort(arr):
    if len(arr) <= 1:
        return arr

    mid = len(arr) // 2
    left = merge_sort(arr[:mid])
    right = merge_sort(arr[mid:])

    return merge(left, right)

def merge(left, right):
    result = []
    i = j = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            result.append(left[i])
            i += 1
        else:
            result.append(right[j])
            j += 1
    result.extend(left[i:])
    result.extend(right[j:])
    return result

arr = ${JSON.stringify(arr)}
sorted_arr = merge_sort(arr)`;
    } else {
      fullSource = `function mergeSort(arr) {
  if (arr.length <= 1) return arr;
  const mid = Math.floor(arr.length / 2);
  const left = mergeSort(arr.slice(0, mid));
  const right = mergeSort(arr.slice(mid));
  return merge(left, right);
}`;
    }
  } else {
    // Bubble / generic sort
    fullSource = `def bubble_sort(arr):
    n = len(arr)
    for i in range(n):
        for j in range(0, n - i - 1):
            if arr[j] > arr[j + 1]:
                arr[j], arr[j + 1] = arr[j + 1], arr[j]
    return arr`;
  }

  const lines = fullSource.split("\n");
  const count = Math.max(4, stepTitles?.length || 4);
  const stepContexts: StepCodeContext[] = [];

  for (let i = 0; i < count; i++) {
    const mapped = i === 0 ? [1, 2] : i === 1 ? [4, 5] : [6, 7];
    const snippetLines = mapped
      .filter((l) => l >= 1 && l <= lines.length)
      .map((l) => lines[l - 1])
      .join("\n");
    stepContexts.push({
      stepIndex: i,
      title: stepTitles?.[i] || `Step ${i + 1}`,
      highlightLines: mapped,
      snippet: snippetLines || lines[0],
    });
  }

  return { fullSource, stepContexts };
}

// =========================================================================
// 7. GENERIC FALLBACK GENERATOR
// =========================================================================
export function buildGenericArtifact(
  concept: string,
  values?: any[],
  target?: any,
  lang: SupportedLanguage = "python",
  stepTitles?: string[],
): { fullSource: string; stepContexts: StepCodeContext[] } {
  const cleanName = concept.replace(/[^a-zA-Z0-9_]+/g, "_").toLowerCase();
  let fullSource = "";

  if (lang === "python") {
    fullSource = `# Implementation of ${concept}
def ${cleanName}_procedure():
    # 1. State initialization
    state = "INITIAL"
    data = ${values ? JSON.stringify(values) : "[]"}

    # 2. Transformation mechanism
    state = "ACTIVE"

    # 3. Verification & completion
    state = "COMPLETED"
    return state

# Run procedure
result = ${cleanName}_procedure()
print(f"Algorithm ${concept} execution result: {result}")`;
  } else if (lang === "javascript") {
    fullSource = `// Implementation of ${concept}
function ${cleanName}Procedure() {
  // 1. State initialization
  let state = "INITIAL";
  const data = ${values ? JSON.stringify(values) : "[]"};

  // 2. Transformation mechanism
  state = "ACTIVE";

  // 3. Verification & completion
  state = "COMPLETED";
  return state;
}

const result = ${cleanName}Procedure();
console.log(\`Execution result: \${result}\`);`;
  } else if (lang === "java") {
    fullSource = `public class ${
      cleanName.charAt(0).toUpperCase() + cleanName.slice(1)
    }Execution {
    public static String run() {
        // 1. State initialization
        String state = "INITIAL";

        // 2. Transformation mechanism
        state = "ACTIVE";

        // 3. Verification & completion
        state = "COMPLETED";
        return state;
    }

    public static void main(String[] args) {
        String res = run();
        System.out.println("Result: " + res);
    }
}`;
  } else {
    fullSource = `#include <iostream>
#include <string>

std::string run${cleanName.charAt(0).toUpperCase() + cleanName.slice(1)}() {
    // 1. State initialization
    std::string state = "INITIAL";

    // 2. Transformation mechanism
    state = "ACTIVE";

    // 3. Verification & completion
    state = "COMPLETED";
    return state;
}

int main() {
    std::cout << "Result: " << run${
      cleanName.charAt(0).toUpperCase() + cleanName.slice(1)
    }() << std::endl;
    return 0;
}`;
  }

  const lines = fullSource.split("\n");
  const count = Math.max(3, stepTitles?.length || 3);
  const stepContexts: StepCodeContext[] = [];

  for (let i = 0; i < count; i++) {
    const mapped = i === 0 ? [3, 4] : i === 1 ? [6, 7] : [9, 10];
    const snippetLines = mapped
      .filter((l) => l >= 1 && l <= lines.length)
      .map((l) => lines[l - 1])
      .join("\n");
    stepContexts.push({
      stepIndex: i,
      title: stepTitles?.[i] || `Step ${i + 1}`,
      highlightLines: mapped,
      snippet: snippetLines || lines[0],
    });
  }

  return { fullSource, stepContexts };
}
