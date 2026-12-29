import type { StepCodeContext, SupportedLanguage } from "./types";

// =========================================================================
// 1. BINARY SEARCH CODE ARTIFACT GENERATOR
// =========================================================================
export function buildBinarySearchArtifact(
  arr: any[],
  target: any,
  lang: SupportedLanguage,
  stepTitles?: string[],
): { fullSource: string; stepContexts: StepCodeContext[] } {
  const arrStr = JSON.stringify(arr);
  let fullSource = "";
  let lineMap: Record<number, number[]> = {};

  if (lang === "python") {
    fullSource = `def binary_search(arr, target):
    low = 0
    high = len(arr) - 1

    while low <= high:
        mid = low + (high - low) // 2

        if arr[mid] == target:
            return mid  # Target found at mid
        elif arr[mid] < target:
            low = mid + 1  # Eliminate left half
        else:
            high = mid - 1  # Eliminate right half

    return -1  # Target not found

# Execute with lesson inputs
arr = ${arrStr}
target = ${target}
result_index = binary_search(arr, target)
print(f"Target {target} located at index: {result_index}")`;
    lineMap = {
      0: [2, 3], // Initialize low and high
      1: [5, 6], // Calculate mid
      2: [8, 9], // Compare arr[mid] == target
      3: [10, 11, 12, 13], // Narrow interval (halving)
      4: [8, 9, 15], // Target found / final result
      5: [18, 19, 20], // Verification
    };
  } else if (lang === "javascript") {
    fullSource = `function binarySearch(arr, target) {
  let low = 0;
  let high = arr.length - 1;

  while (low <= high) {
    const mid = Math.floor(low + (high - low) / 2);

    if (arr[mid] === target) {
      return mid; // Target found
    } else if (arr[mid] < target) {
      low = mid + 1; // Narrow to right half
    } else {
      high = mid - 1; // Narrow to left half
    }
  }

  return -1; // Not found
}

// Execute with lesson inputs
const arr = ${arrStr};
const target = ${target};
const resultIndex = binarySearch(arr, target);
console.log(\`Target \${target} found at index: \${resultIndex}\`);`;
    lineMap = {
      0: [2, 3],
      1: [5, 6],
      2: [8, 9],
      3: [10, 11, 12, 13],
      4: [8, 9, 16],
      5: [19, 20, 21],
    };
  } else if (lang === "java") {
    fullSource = `public class BinarySearch {
    public static int search(int[] arr, int target) {
        int low = 0;
        int high = arr.length - 1;

        while (low <= high) {
            int mid = low + (high - low) / 2;

            if (arr[mid] == target) {
                return mid; // Target found
            } else if (arr[mid] < target) {
                low = mid + 1; // Eliminate left half
            } else {
                high = mid - 1; // Eliminate right half
            }
        }

        return -1; // Target not found
    }

    public static void main(String[] args) {
        int[] arr = { ${arr.join(", ")} };
        int target = ${target};
        int resultIndex = search(arr, target);
        System.out.println("Target " + target + " at index: " + resultIndex);
    }
}`;
    lineMap = {
      0: [3, 4],
      1: [6, 7],
      2: [9, 10],
      3: [11, 12, 13, 14],
      4: [9, 10, 17],
      5: [20, 21, 22],
    };
  } else {
    // C++
    fullSource = `#include <iostream>
#include <vector>

int binarySearch(const std::vector<int>& arr, int target) {
    int low = 0;
    int high = static_cast<int>(arr.size()) - 1;

    while (low <= high) {
        int mid = low + (high - low) / 2;

        if (arr[mid] == target) {
            return mid; // Found target
        } else if (arr[mid] < target) {
            low = mid + 1; // Narrow search to upper half
        } else {
            high = mid - 1; // Narrow search to lower half
        }
    }

    return -1; // Target absent
}

int main() {
    std::vector<int> arr = { ${arr.join(", ")} };
    int target = ${target};
    int result = binarySearch(arr, target);
    std::cout << "Target " << target << " found at: " << result << std::endl;
    return 0;
}`;
    lineMap = {
      0: [5, 6],
      1: [8, 9],
      2: [11, 12],
      3: [13, 14, 15, 16],
      4: [11, 12, 19],
      5: [22, 23, 24],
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
// 2. LINKED LIST CODE ARTIFACT GENERATOR
// =========================================================================
export function buildLinkedListArtifact(
  listVals: any[],
  targetVal: any,
  lang: SupportedLanguage,
  stepTitles?: string[],
  isDeletion: boolean = false,
): { fullSource: string; stepContexts: StepCodeContext[] } {
  let fullSource = "";
  let lineMap: Record<number, number[]> = {};

  if (lang === "python") {
    if (isDeletion) {
      fullSource = `class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

def delete_node(head, val):
    # Step 1: Base check - empty list
    if not head:
        return None

    # Step 2: Value at head
    if head.val == val:
        return head.next

    # Step 3: Traversal to find target node
    curr = head
    while curr.next and curr.next.val != val:
        curr = curr.next

    # Step 4: Rewire next pointer around target
    if curr.next:
        curr.next = curr.next.next

    return head

# Baseline linked list: ${listVals.join(" -> ")}
head = ListNode(${listVals[0] || 10})
${listVals
  .slice(1)
  .map((v, idx) => {
    let chain = "head";
    for (let j = 0; j <= idx; j++) chain += ".next";
    return `${chain} = ListNode(${v})`;
  })
  .join("\n")}

# Delete target: ${targetVal}
head = delete_node(head, ${targetVal})`;
      lineMap = {
        0: [27, 28, 29],
        1: [7, 8, 9],
        2: [11, 12, 13],
        3: [15, 16, 17, 18],
        4: [20, 21, 22],
        5: [24, 30],
      };
    } else {
      fullSource = `class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

def insert_sorted(head, val):
    # Step 3: Allocate new node
    new_node = ListNode(val)

    if not head or val < head.val:
        new_node.next = head
        return new_node

    # Step 2: Locate insertion point (traversal)
    curr = head
    while curr.next and curr.next.val < val:
        curr = curr.next

    # Step 4: Link new node to successor
    new_node.next = curr.next

    # Step 5: Rewire predecessor to point to new node
    curr.next = new_node

    return head

# Baseline linked list: ${listVals.join(" -> ")}
head = ListNode(${listVals[0] || 10})
${listVals
  .slice(1)
  .map((v, idx) => {
    let chain = "head";
    for (let j = 0; j <= idx; j++) chain += ".next";
    return `${chain} = ListNode(${v})`;
  })
  .join("\n")}

# Insert target: ${targetVal}
head = insert_sorted(head, ${targetVal})`;
      lineMap = {
        0: [26, 27, 28], // Baseline setup
        1: [14, 15, 16], // Locate insertion point (predecessor/successor)
        2: [7, 8], // Allocate node 25
        3: [19], // Link 25 -> successor
        4: [22], // Rewire predecessor: curr.next = new_node
        5: [24, 30], // Verify final list
      };
    }
  } else if (lang === "javascript") {
    if (isDeletion) {
      fullSource = `class ListNode {
  constructor(val = 0, next = null) {
    this.val = val;
    this.next = next;
  }
}

function deleteNode(head, val) {
  if (!head) return null;
  if (head.val === val) return head.next;

  let curr = head;
  while (curr.next && curr.next.val !== val) {
    curr = curr.next;
  }

  if (curr.next) {
    curr.next = curr.next.next;
  }
  return head;
}

// Baseline list: ${listVals.join(" -> ")}
const head = new ListNode(${listVals[0] || 10});
${listVals
  .slice(1)
  .map((v, idx) => {
    let chain = "head";
    for (let j = 0; j <= idx; j++) chain += ".next";
    return `${chain} = new ListNode(${v});`;
  })
  .join("\n")}

// Delete node ${targetVal}
deleteNode(head, ${targetVal});`;
      lineMap = {
        0: [21, 22, 23],
        1: [8, 9],
        2: [11, 12, 13, 14],
        3: [16, 17, 18],
        4: [19, 25],
      };
    } else {
      fullSource = `class ListNode {
  constructor(val = 0, next = null) {
    this.val = val;
    this.next = next;
  }
}

function insertSorted(head, val) {
  // Step 3: Allocate new node
  const newNode = new ListNode(val);

  if (!head || val < head.val) {
    newNode.next = head;
    return newNode;
  }

  // Step 2: Locate insertion point (predecessor/successor)
  let curr = head;
  while (curr.next && curr.next.val < val) {
    curr = curr.next;
  }

  // Step 4: Link new node to successor
  newNode.next = curr.next;

  // Step 5: Rewire predecessor to point to new node
  curr.next = newNode;

  return head;
}

// Baseline list: ${listVals.join(" -> ")}
const head = new ListNode(${listVals[0] || 10});
${listVals
  .slice(1)
  .map((v, idx) => {
    let chain = "head";
    for (let j = 0; j <= idx; j++) chain += ".next";
    return `${chain} = new ListNode(${v});`;
  })
  .join("\n")}

// Insert node ${targetVal}
insertSorted(head, ${targetVal});`;
      lineMap = {
        0: [27, 28, 29],
        1: [15, 16, 17],
        2: [8, 9],
        3: [20],
        4: [23],
        5: [25, 31],
      };
    }
  } else if (lang === "java") {
    fullSource = `class ListNode {
    int val;
    ListNode next;
    ListNode(int val) { this.val = val; }
}

public class LinkedListInsertion {
    public static ListNode insertSorted(ListNode head, int val) {
        // Step 3: Allocate new node in memory
        ListNode newNode = new ListNode(val);

        if (head == null || val < head.val) {
            newNode.next = head;
            return newNode;
        }

        // Step 2: Traverse to locate predecessor and successor
        ListNode curr = head;
        while (curr.next != null && curr.next.val < val) {
            curr = curr.next;
        }

        // Step 4: Link new node to successor
        newNode.next = curr.next;

        // Step 5: Rewire predecessor to point to new node
        curr.next = newNode;

        return head;
    }

    public static void main(String[] args) {
        ListNode head = new ListNode(${listVals[0] || 10});
        ${listVals
          .slice(1)
          .map((v, idx) => {
            let chain = "head";
            for (let j = 0; j <= idx; j++) chain += ".next";
            return `${chain} = new ListNode(${v});`;
          })
          .join("\n        ")}
        head = insertSorted(head, ${targetVal});
    }
}`;
    lineMap = {
      0: [29, 30, 31],
      1: [16, 17, 18],
      2: [9, 10],
      3: [21],
      4: [24],
      5: [26, 32],
    };
  } else {
    // C++
    fullSource = `#include <iostream>

struct ListNode {
    int val;
    ListNode* next;
    ListNode(int x) : val(x), next(nullptr) {}
};

ListNode* insertSorted(ListNode* head, int val) {
    // Step 3: Allocate new node in memory
    ListNode* newNode = new ListNode(val);

    if (!head || val < head->val) {
        newNode->next = head;
        return newNode;
    }

    // Step 2: Traverse to locate predecessor and successor
    ListNode* curr = head;
    while (curr->next && curr->next->val < val) {
        curr = curr->next;
    }

    // Step 4: Link new node to successor
    newNode->next = curr->next;

    // Step 5: Rewire predecessor to point to new node
    curr->next = newNode;

    return head;
}

int main() {
    ListNode* head = new ListNode(${listVals[0] || 10});
    ${listVals
      .slice(1)
      .map((v, idx) => {
        let chain = "head";
        for (let j = 0; j <= idx; j++) chain += "->next";
        return `${chain} = new ListNode(${v});`;
      })
      .join("\n    ")}
    head = insertSorted(head, ${targetVal});
    return 0;
}`;
    lineMap = {
      0: [28, 29, 30],
      1: [17, 18, 19],
      2: [10, 11],
      3: [22],
      4: [25],
      5: [27, 31],
    };
  }

  const lines = fullSource.split("\n");
  const count = Math.max(6, stepTitles?.length || 6);
  const stepContexts: StepCodeContext[] = [];

  for (let i = 0; i < count; i++) {
    const mapped = lineMap[i] || lineMap[i % 6] || [1];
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
