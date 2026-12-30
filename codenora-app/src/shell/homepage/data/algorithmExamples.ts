export type ExampleId =
  | "binary"
  | "pair"
  | "list"
  | "tree"
  | "bfs"
  | "dfs"
  | "dp";
export interface Frame {
  note: string;
  active: number[];
  line: number;
  pointers?: Record<string, number>;
  values?: (number | string)[];
  split?: number;
}
export interface Example {
  id: ExampleId;
  title: string;
  task: string;
  values: (string | number)[];
  frames: Frame[];
  code: string;
  edges?: number[][];
}

export const sorted = [2, 5, 8, 12, 16, 23, 38];
export function binarySearch(target = 23): Example {
  const frames: Frame[] = [];
  let low = 0;
  let high = sorted.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const value = sorted[mid];
    const found = value === target;
    const smaller = value < target;
    frames.push({
      note: found
        ? `Found ${target} at index ${mid}.`
        : smaller
        ? `${value} < ${target}. Move low to index ${mid + 1}.`
        : `${value} > ${target}. Move high to index ${mid - 1}.`,
      pointers: { low, mid, high },
      active: [mid],
      line: found ? 6 : smaller ? 8 : 10,
    });
    if (found) {
      break;
    }
    if (smaller) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return {
    id: "binary",
    title: "Binary Search",
    task: `Find ${target} in a sorted array`,
    values: sorted,
    frames,
    code: `def search(nums, target):
    low, high = 0, len(nums) - 1
    while low <= high:
        mid = (low + high) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1`,
  };
}

const graph = (breadth: boolean): Example => {
  const values = ["A", "B", "C", "D", "E", "F"];
  const order = breadth ? [0, 1, 2, 3, 4, 5] : [0, 1, 3, 4, 2, 5];
  return {
    id: breadth ? "bfs" : "dfs",
    title: breadth ? "BFS" : "DFS",
    task: breadth
      ? "Visit neighbors level by level"
      : "Explore each branch before backtracking",
    values,
    edges: [
      [0, 1],
      [0, 2],
      [1, 3],
      [1, 4],
      [2, 5],
      [4, 5],
    ],
    frames: order.map((node, i) => ({
      active: [node],
      line: breadth ? 6 : 5,
      note: `Visit ${values[node]}. ${
        breadth ? "Breadth" : "Depth"
      }-first order so far · ${order
        .slice(0, i + 1)
        .map((n) => values[n])
        .join(" → ")}`,
    })),
    code: breadth
      ? `from collections import deque
def bfs(graph, start):
    queue, seen = deque([start]), {start}
    while queue:
        node = queue.popleft()
        yield node
        for child in graph[node]:
            if child not in seen:
                seen.add(child)
                queue.append(child)`
      : `def dfs(graph, node, seen):
    if node in seen:
        return
    seen.add(node)
    yield node
    for child in graph[node]:
        yield from dfs(graph, child, seen)`,
  };
};

export const examples: Example[] = [
  binarySearch(),
  {
    id: "pair",
    title: "Two Sum",
    values: [2, 5, 7, 11],
    task: "Find two values that add up to 9",
    frames: [
      {
        active: [0],
        pointers: { i: 0 },
        note: "2 needs 7. Store 2 at index 0.",
        line: 6,
      },
      {
        active: [1],
        pointers: { i: 1 },
        note: "5 needs 4. Store 5 at index 1.",
        line: 6,
      },
      {
        active: [0, 2],
        pointers: { match: 0, i: 2 },
        note: "7 needs 2, already stored at index 0. Return [0, 2].",
        line: 5,
      },
    ],
    code: `def two_sum(nums, target):
    seen = {}
    for i, x in enumerate(nums):
        if target - x in seen:
            return seen[target - x], i
        seen[x] = i`,
  },
  {
    id: "list",
    title: "Linked List Reversal",
    task: "Reverse the links in place",
    values: [1, 2, 3, 4],
    frames: [0, 1, 2, 3, 4].map((split) => ({
      split,
      values: [1, 2, 3, 4]
        .slice(0, split)
        .reverse()
        .concat([1, 2, 3, 4].slice(split)),
      active: [split === 4 ? 0 : split],
      line: split === 4 ? 7 : split ? 5 : 2,
      note:
        split === 4
          ? "Return 4 as the new head."
          : split
          ? `The reversed prefix starts at ${split}. Process node ${
              split + 1
            } next.`
          : "Save the next node before reversing each link.",
    })),
    code: `def reverse(head):
    prev, curr = None, head
    while curr:
        nxt = curr.next
        curr.next = prev
        prev, curr = curr, nxt
    return prev`,
  },
  {
    id: "tree",
    title: "Binary Tree Traversal",
    task: "Visit left, root, then right",
    values: [4, 2, 6, 1, 3, 5, 7],
    edges: [
      [0, 1],
      [0, 2],
      [1, 3],
      [1, 4],
      [2, 5],
      [2, 6],
    ],
    frames: [3, 1, 4, 0, 5, 2, 6].map((node, i) => ({
      active: [node],
      line: 5,
      note: `Visit ${i + 1}. Inorder so far · ${Array.from(
        { length: i + 1 },
        (_, j) => j + 1,
      ).join(" → ")}`,
    })),
    code: `def inorder(node):
    if not node:
        return
    yield from inorder(node.left)
    yield node.value
    yield from inorder(node.right)`,
  },
  graph(true),
  graph(false),
  {
    id: "dp",
    title: "Dynamic Programming",
    task: "Build the Fibonacci table",
    values: [0, 1, 1, 2, 3, 5, 8],
    frames: [0, 1, 1, 2, 3, 5, 8].map((value, i, all) => ({
      active: [i],
      line: i < 2 ? 2 : 4,
      values: all.map((v, j) => (j <= Math.max(i, 1) ? v : "·")),
      note:
        i < 2
          ? `Base case · F(${i}) = ${value}.`
          : `F(${i}) = ${all[i - 2]} + ${
              all[i - 1]
            } = ${value}. Reuse the two previous cells.`,
    })),
    code: `def fib(n):
    dp = [0, 1]
    for i in range(2, n + 1):
        dp.append(dp[i-2] + dp[i-1])
    return dp[n]`,
  },
];
