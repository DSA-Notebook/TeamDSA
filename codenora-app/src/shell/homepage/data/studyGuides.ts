import type { ExampleId } from "./algorithmExamples";

export const guides: Record<
  ExampleId,
  { summary: string; level: string; time: string; space: string }
> = {
  binary: {
    summary: "Each comparison rules out half of the remaining sorted values.",
    level: "Beginner",
    time: "O(log n)",
    space: "O(1)",
  },
  pair: {
    summary:
      "Look up the missing partner before saving each value and its index.",
    level: "Beginner",
    time: "O(n) average",
    space: "O(n)",
  },
  list: {
    summary: "Save the next node before pointing the current link backwards.",
    level: "Beginner",
    time: "O(n)",
    space: "O(1)",
  },
  tree: {
    summary:
      "Visit the left subtree first. The recursion stack grows with tree height h.",
    level: "Intermediate",
    time: "O(n)",
    space: "O(h)",
  },
  bfs: {
    summary:
      "A queue visits the nearest vertices first. Mark each vertex when it joins the queue.",
    level: "Intermediate",
    time: "O(V + E)",
    space: "O(V)",
  },
  dfs: {
    summary:
      "Follow one branch as far as possible, then backtrack. Skip visited vertices.",
    level: "Intermediate",
    time: "O(V + E)",
    space: "O(V)",
  },
  dp: {
    summary:
      "Store each result so the next entry can reuse the last two values.",
    level: "Beginner",
    time: "O(n)",
    space: "O(n)",
  },
};
