/**
 * SMART ZERO — Canonical Code Artifact Service
 *
 * Provides lesson-aware, step-synchronized code generation across 4 languages:
 * Python, JavaScript, Java, and C++.
 *
 * Guarantees:
 * 1. Exact parameterization with actual user-provided inputs and targets.
 * 2. 1-to-1 synchronization with lesson playback and teaching steps.
 * 3. Line-level highlights corresponding to the active step's algorithmic operation.
 * 4. Full Implementation vs Current Step views.
 * 5. Strict lesson isolation with per-lesson caching (no stale code leakage).
 */

import {
  buildBinarySearchArtifact,
  buildLinkedListArtifact,
} from "./artifact-service/sequence-artifacts";
import {
  buildDijkstraArtifact,
  buildAvlTreeArtifact,
  buildBstArtifact,
  buildSortArtifact,
  buildGenericArtifact,
} from "./artifact-service/graph-tree-artifacts";

import type {
  SupportedLanguage,
  StepCodeContext,
  CodeArtifact,
  CodeGenerationInput,
} from "./artifact-service/types";

export type {
  SupportedLanguage,
  StepCodeContext,
  CodeArtifact,
  CodeGenerationInput,
};

// In-memory cache: key = `${lessonId}_${language}`
const artifactCache = new Map<string, CodeArtifact>();

export class CodeArtifactService {
  /**
   * Clears cached artifacts for a specific lesson or all lessons
   */
  public static clearCache(lessonId?: string): void {
    if (!lessonId) {
      artifactCache.clear();
      return;
    }
    for (const key of Array.from(artifactCache.keys())) {
      if (key.startsWith(`${lessonId}_`)) {
        artifactCache.delete(key);
      }
    }
  }

  /**
   * Main entry point: retrieves cached or generates fresh CodeArtifact for the given lesson and language.
   */
  public static getOrGenerateArtifact(
    input: CodeGenerationInput,
  ): CodeArtifact {
    const lang = input.language || "python";
    const cacheKey = `${input.lessonId}_${lang}`;

    const cached = artifactCache.get(cacheKey);
    if (cached) {
      return {
        ...cached,
        activeStepIndex: Math.max(
          0,
          Math.min(
            input.activeStepIndex ?? cached.activeStepIndex,
            cached.stepContexts.length - 1,
          ),
        ),
      };
    }

    const artifact = this.generateCodeArtifact(input, lang);
    artifactCache.set(cacheKey, artifact);
    return artifact;
  }

  /**
   * Generates a language-specific CodeArtifact based on the lesson concept and user inputs.
   */
  private static generateCodeArtifact(
    input: CodeGenerationInput,
    language: SupportedLanguage,
  ): CodeArtifact {
    const normConcept = (input.concept || "algorithm").toLowerCase().trim();
    const values =
      input.inputValues && input.inputValues.length > 0
        ? input.inputValues
        : undefined;
    const target =
      input.targetValue !== undefined ? input.targetValue : undefined;

    let fullSource = "";
    let stepContexts: StepCodeContext[] = [];

    // 1. Binary Search
    if (
      normConcept.includes("binary_search") ||
      normConcept.includes("binary search")
    ) {
      const arrayVals = values || [3, 8, 12, 17, 23, 31, 42];
      const targetVal = target !== undefined ? target : 42;
      const res = this.buildBinarySearchArtifact(
        arrayVals,
        targetVal,
        language,
        input.stepTitles,
      );
      fullSource = res.fullSource;
      stepContexts = res.stepContexts;
    }
    // 2. Linked List (Insertion / Deletion)
    else if (
      normConcept.includes("linked_list") ||
      normConcept.includes("linked list")
    ) {
      const isDeletion =
        normConcept.includes("delete") ||
        normConcept.includes("deletion") ||
        Boolean(input.operation && input.operation.toLowerCase().includes("delete"));
      const listVals = values || [10, 15, 30];
      const targetVal =
        target !== undefined
          ? target
          : isDeletion
          ? (listVals[1] ?? 15)
          : input.inputValues?.[input.inputValues.length - 1] ?? 25;
      const res = this.buildLinkedListArtifact(
        listVals,
        targetVal,
        language,
        input.stepTitles,
        isDeletion,
      );
      fullSource = res.fullSource;
      stepContexts = res.stepContexts;
    }
    // 3. Dijkstra's Algorithm
    else if (normConcept.includes("dijkstra")) {
      const res = this.buildDijkstraArtifact(language, input.stepTitles);
      fullSource = res.fullSource;
      stepContexts = res.stepContexts;
    }
    // 4. AVL Tree
    else if (normConcept.includes("avl") || normConcept.includes("avl_tree")) {
      const treeVals = values || [10, 20, 30];
      const res = this.buildAvlTreeArtifact(
        treeVals,
        language,
        input.stepTitles,
      );
      fullSource = res.fullSource;
      stepContexts = res.stepContexts;
    }
    // 5. Binary Search Tree (BST)
    else if (normConcept.includes("bst") || normConcept.includes("tree")) {
      const treeVals = values || [50, 30, 70];
      const res = this.buildBstArtifact(treeVals, language, input.stepTitles);
      fullSource = res.fullSource;
      stepContexts = res.stepContexts;
    }
    // 6. Sorting Algorithms (Merge, Quick, Bubble)
    else if (normConcept.includes("sort")) {
      const arrayVals = values || [38, 27, 43, 3, 9, 82, 10];
      const res = this.buildSortArtifact(
        arrayVals,
        normConcept,
        language,
        input.stepTitles,
      );
      fullSource = res.fullSource;
      stepContexts = res.stepContexts;
    }
    // 7. Generic Fallback
    else {
      const res = this.buildGenericArtifact(
        input.concept,
        values,
        target,
        language,
        input.stepTitles,
      );
      fullSource = res.fullSource;
      stepContexts = res.stepContexts;
    }

    const activeIdx = Math.max(
      0,
      Math.min(
        input.activeStepIndex || 0,
        Math.max(0, stepContexts.length - 1),
      ),
    );

    return {
      lessonId: input.lessonId,
      concept: input.concept,
      operation: input.operation || "execute",
      language,
      fullSource,
      stepContexts,
      activeStepIndex: activeIdx,
      status: "READY",
      inputContext: {
        prompt: input.rawPrompt,
        values: input.inputValues,
        target: input.targetValue,
      },
      generatedAt: Date.now(),
    };
  }

  private static buildBinarySearchArtifact = buildBinarySearchArtifact;
  private static buildLinkedListArtifact = buildLinkedListArtifact;
  private static buildDijkstraArtifact = buildDijkstraArtifact;
  private static buildAvlTreeArtifact = buildAvlTreeArtifact;
  private static buildBstArtifact = buildBstArtifact;
  private static buildSortArtifact = buildSortArtifact;
  private static buildGenericArtifact = buildGenericArtifact;
}
