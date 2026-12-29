/**
 * Universal Question Understanding Layer — Core Engine
 *
 * Analyzes educational questions for intent, scope, concept, inputs,
 * constraints, depth, ambiguities, and ordered operations.
 */

import {
  CONFIDENCE_ASSUMED,
  CONFIDENCE_INFERRED,
} from "../confidence-model";
import { extractOrderedOperations } from "./operations";

import type {
  Ambiguity,
  ExplanationDepth,
  IntentClass,
  QuestionScope,
  QuestionUnderstandingResult,
} from "./types";

/**
 * Universal question understanding engine.
 * Reasons from semantic keywords, syntax, grammar, and intent structure.
 */
export function understandQuestion(
  prompt: string,
  context?: {
    theme?: string;
    existingElementCount?: number;
    selectedEntities?: string[];
  },
): QuestionUnderstandingResult {
  const p = prompt.trim();
  const lower = p.toLowerCase();

  // 1. Detect Multi-Dimensional Intent Classes
  const recognizedIntents: IntentClass[] = [];

  if (/\b(what is|define|definition of|meaning of)\b/i.test(lower)) {
    recognizedIntents.push("WHAT");
    recognizedIntents.push("DEFINITION");
  }
  if (/\b(debug|fix|error|bug|issue|why is.*failing|failed)\b/i.test(lower)) {
    recognizedIntents.push("DEBUG");
  }
  if (/\b(why does|why is|how come|why do|why are|why)\b/i.test(lower)) {
    recognizedIntents.push("WHY");
  }
  if (
    /\b(how does.*work|how to|mechanism of|internal mechanism|under the hood|how do)\b/i.test(
      lower,
    )
  ) {
    recognizedIntents.push("HOW");
    recognizedIntents.push("MECHANISM");
  }
  if (
    /\b(architecture of|system design|components of|topology|design a|structure of)\b/i.test(
      lower,
    )
  ) {
    recognizedIntents.push("DESIGN");
    recognizedIntents.push("ARCHITECTURE");
  }
  if (
    /\b(what if|suppose that|what happens (if|when)|fails?|disrupted|broken|removed)\b/i.test(
      lower,
    )
  ) {
    recognizedIntents.push("COUNTERFACTUAL");
  }
  if (
    /\b(cause of|effect of|impact of|consequence of|causes|leads to)\b/i.test(
      lower,
    )
  ) {
    recognizedIntents.push("CAUSE_EFFECT");
  }
  if (
    /\b(compare|contrast|vs|versus|difference between|pros and cons)\b/i.test(
      lower,
    )
  ) {
    recognizedIntents.push("COMPARE");
  }
  if (/\b(solve|find|calculate|compute|evaluate|determine)\b/i.test(lower)) {
    recognizedIntents.push("SOLVE");
  }
  if (/\b(proof|prove|induction|correctness proof|verify)\b/i.test(lower)) {
    recognizedIntents.push("PROVE");
  }
  if (/\b(derive|derivation|formula for|equation)\b/i.test(lower)) {
    recognizedIntents.push("DERIVE");
  }
  if (/\b(simulate|run|execute|step through|lifecycle|flow)\b/i.test(lower)) {
    recognizedIntents.push("SIMULATE");
  }
  if (
    /\b(trace|walkthrough|step by step|steps of|progression)\b/i.test(lower)
  ) {
    recognizedIntents.push("TRACE");
  }
  if (/\b(predict|what happens next|subsequent)\b/i.test(lower)) {
    recognizedIntents.push("PREDICT");
  }
  if (/\b(practice|quiz|test me|challenge|exercise)\b/i.test(lower)) {
    recognizedIntents.push("PRACTICE");
  }
  if (/\b(visualize|draw|show me|illustrate|diagram)\b/i.test(lower)) {
    recognizedIntents.push("VISUALIZE");
  }
  if (
    /\b(optimize|optimizing|optimization|improve performance|speed up|refactor)\b/i.test(
      lower,
    )
  ) {
    recognizedIntents.push("OPTIMIZE");
  }
  if (
    /\b(code|implementation|implement|write code|code snippet|pseudocode)\b/i.test(
      lower,
    )
  ) {
    recognizedIntents.push("CODE_EXPLANATION");
    recognizedIntents.push("IMPLEMENTATION");
  }
  if (
    /\b(exam|revision|review for exam|quick review|summary for test|cheat sheet)\b/i.test(
      lower,
    )
  ) {
    recognizedIntents.push("EXAM_PREPARATION");
    recognizedIntents.push("CONCEPTUAL_REVISION");
  }

  // Fallback / default
  if (recognizedIntents.length === 0) {
    recognizedIntents.push("EXPLAIN");
  } else if (
    !recognizedIntents.includes("EXPLAIN") &&
    !recognizedIntents.includes("DEFINITION")
  ) {
    recognizedIntents.push("EXPLAIN");
  }

  const userIntent = recognizedIntents[0];
  const secondaryIntents = recognizedIntents.slice(1);
  const intents = [...recognizedIntents];

  // 2. Extract Subject and Concept
  // Clean punctuation and common prefixes
  const cleanSubject = p
    .replace(
      /^(explain|how does|what is|how do|show me|visualize|teach me|simulate|trace|compare)\s+/i,
      "",
    )
    .replace(/\s+(work|function|operate|behave)\??$/i, "")
    .replace(/[?.!]+$/, "")
    .trim();

  const subject = cleanSubject || p;
  let concept =
    cleanSubject.split(/\s+with|\s+for|\s+using|\s+in/i)[0]?.trim() || subject;

  const targetMatch = p.match(
    /\b(?:into|in|on)\s+(?:an?\s+)?([A-Za-z0-9_\s-]+?)(?:\s+step|\s+in order|\s+then|[:;.,]|$)/i,
  );
  if (targetMatch && targetMatch[1]) {
    let candidateTarget = targetMatch[1].trim();
    // Strip trailing sequencing words ("first", "initially", "then", "next")
    candidateTarget = candidateTarget
      .replace(/\b(first|initially|second|next|then|finally|at first)\b/gi, "")
      .trim();
    if (
      candidateTarget.length > 1 &&
      !/^(?:this|that|the|an?|order|detail|depth)\b/i.test(candidateTarget)
    ) {
      concept = candidateTarget;
    }
  }

  // Normalize DSA canonical names
  if (
    /\b(doubly|double)\s*(linked\s*list|list)\b/i.test(concept) ||
    /\b(doubly|double)\s*(linked\s*list|list)\b/i.test(p)
  ) {
    concept = "Doubly Linked List";
  } else if (
    /\b(singly|single)\s*(linked\s*list|list)\b/i.test(concept) ||
    /\blinked\s*list\b/i.test(concept) ||
    /\b(singly|single)\s*(linked\s*list|list)\b/i.test(p) ||
    /\blinked\s*list\b/i.test(p)
  ) {
    concept = "Linked List";
  } else if (
    /\bbinary\s*search\b/i.test(concept) ||
    /\bbinary\s*search\b/i.test(p)
  ) {
    concept = "Binary Search";
  } else if (
    /\bdijkstra\b/i.test(concept) ||
    /\bdijkstra\b/i.test(p)
  ) {
    concept = "Dijkstra's Algorithm";
  }

  // 3. Determine Scope
  let scope: QuestionScope = "unit";
  if (/\b(architecture|topology|components|system design)\b/i.test(lower)) {
    scope = "architecture";
  } else if (
    /\b(between|handshake|interaction|connection|protocol|client|server|peer|exchange|dialogue|ack|syn|request.*response|send.*receive)\b/i.test(
      lower,
    )
  ) {
    scope = "interaction";
  } else if (
    /\b(loop|feedback|control|network|distribution|cycle|system|converter|storage|alarm)\b/i.test(
      lower,
    )
  ) {
    scope = "system";
  } else if (
    /\b(end-to-end|full flow|lifecycle|pipeline|complete process|across)\b/i.test(
      lower,
    )
  ) {
    scope = "end-to-end";
  }

  // 4. Extract Requested Operation & Numerical / Literal Inputs
  let requestedOperation: string | undefined;
  const opMatch = lower.match(
    /\b(insert|delete|remove|search|lookup|rotate|sort|traverse|send|receive|route|dispatch|expand|condense|parse|lex|compile|optimize)\b/i,
  );
  if (opMatch) {
    requestedOperation = opMatch[1];
  }

  // Extract explicit inputs (e.g. array [1, 2, 3], chain 10 -> 20 -> 30, key 42, numbers)
  const inputs: unknown[] = [];
  const arrayMatch = p.match(/\[([\d\s,.-]+)\]/);
  if (arrayMatch) {
    const parsed = arrayMatch[1]
      .split(",")
      .map((n) => Number(n.trim()))
      .filter((n) => !isNaN(n));
    if (parsed.length > 0) {
      inputs.push(parsed);
    }
  }
  const chainInputMatch = p.match(
    /([A-Za-z0-9_-]+(?:\s*(?:->|→)\s*[A-Za-z0-9_-]+)+)/,
  );
  if (chainInputMatch && inputs.length === 0) {
    const chainElements = chainInputMatch[1]
      .split(/\s*(?:->|→)\s*/)
      .map((s) => s.trim())
      .map((s) => (!isNaN(Number(s)) ? Number(s) : s));
    if (chainElements.length > 0) {
      inputs.push(chainElements);
    }
  }
  const numMatches = p.match(/\b\d+\b/g);
  if (numMatches && inputs.length === 0) {
    numMatches.forEach((n) => inputs.push(Number(n)));
  }

  // Extract chronologically ordered operations
  const parsedOperations = extractOrderedOperations(prompt);

  // 5. Inferred Constraints & Requirements
  const constraints: string[] = [];
  const explicitRequirements: string[] = [];
  const implicitRequirements: string[] = [
    "Ensure state transitions are causally justified",
    "Preserve foundational system invariants",
    "Distinguish intermediate states from verified final states",
  ];

  if (/\b(fail|fails|failure|broken|timeout|abort|rollback)\b/i.test(lower)) {
    explicitRequirements.push(
      "Explicitly demonstrate failure scenario and consequences/recovery",
    );
  }
  if (/\b(compare|contrast|difference)\b/i.test(lower)) {
    explicitRequirements.push(
      "Provide comparative visual contrast between alternatives",
    );
  }
  if (inputs.length > 0) {
    explicitRequirements.push(
      `Incorporate explicit input parameters: ${JSON.stringify(inputs[0])}`,
    );
  }

  if (/\b(sorted|ascending|descending)\b/i.test(lower)) {
    constraints.push("Elements must maintain sorted ordering");
  }
  if (/\b(balanced|avl|red-black)\b/i.test(lower)) {
    constraints.push("Balance invariants must be preserved across mutations");
  }
  if (/\b(closed cycle|conservation|conserve)\b/i.test(lower)) {
    constraints.push("Conservation of mass and energy must be preserved");
  }
  if (/\b(acyclic|dag|tree)\b/i.test(lower)) {
    constraints.push("Graph must remain strictly acyclic");
  }
  if (/\b(non-negative|positive weights?)\b/i.test(lower)) {
    constraints.push("Edge weights must be non-negative");
  }

  // 6. Desired Explanation Depth
  let desiredExplanationDepth: ExplanationDepth = "standard";
  if (/\b(rigorous|mathematical proof|formal|axiom|theorem)\b/i.test(lower)) {
    desiredExplanationDepth = "rigorous";
  } else if (
    /\b(deep dive|in-depth|detailed|thorough|internals|under the hood)\b/i.test(
      lower,
    )
  ) {
    desiredExplanationDepth = "deep_dive";
  } else if (
    /\b(simple|overview|eli5|beginner|briefly|summary)\b/i.test(lower)
  ) {
    desiredExplanationDepth = "overview";
  }

  // 7. Extract Important Concepts
  const stopWords = new Set([
    "explain",
    "how",
    "does",
    "what",
    "is",
    "a",
    "the",
    "an",
    "and",
    "or",
    "in",
    "of",
    "to",
    "for",
    "with",
    "work",
    "show",
    "me",
    "teach",
    "if",
    "when",
    "by",
  ]);
  const words = prompt
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stopWords.has(w));
  const importantConcepts = Array.from(new Set([concept, ...words])).slice(
    0,
    8,
  );

  // 8. Assumed Prerequisite Knowledge
  const assumedKnowledge: string[] = [
    `Foundational familiarity with ${concept} terminology`,
  ];
  if (scope === "system" || scope === "architecture") {
    assumedKnowledge.push(
      "Basic understanding of component modularity and interconnected dataflow",
    );
  }
  if (intents.includes("COUNTERFACTUAL")) {
    assumedKnowledge.push(
      "Baseline nominal behavior of the system before failure injection",
    );
  }

  // 9. Formalized Goal & Requested Output
  const goal = `Demonstrate and verify ${concept} through causal mechanisms, state transitions, and invariant preservation.`;
  const requestedOutput = intents.includes("COUNTERFACTUAL")
    ? "Causal progression demonstrating both nominal and alternative/failure paths"
    : intents.includes("COMPARE")
    ? "Comparative structural evaluation"
    : "Sequential conceptual milestone walkthrough";

  // 10. Ambiguity Handling
  const ambiguity: Ambiguity[] = [];
  const assumptions: string[] = [];

  if (userIntent === "TRANSFORM" && inputs.length === 0) {
    ambiguity.push({
      issue: "No initial input state or target value specified",
      alternatives: [
        "Select canonical pedagogical example",
        "Request user input",
      ],
      impact: "medium",
      resolution:
        "Selected representative pedagogical sample state to illustrate invariant behavior clearly",
    });
    assumptions.push(
      "Using canonical pedagogical values for initial demonstration",
    );
  }

  if (
    /\b(tree|graph)\b/i.test(lower) &&
    !/\b(binary|avl|directed|undirected|weighted)\b/i.test(lower)
  ) {
    ambiguity.push({
      issue: "Graph or tree variant unspecified",
      alternatives: [
        "Directed acyclic graph",
        "Binary search tree",
        "General undirected graph",
      ],
      impact: "low",
      resolution:
        "Standard directed hierarchy assumed for optimal visual clarity",
    });
    assumptions.push("Assumed standard directed hierarchy");
  }

  const requiresSimulation =
    ["SIMULATE", "TRACE", "TRANSFORM", "SOLVE", "OPTIMIZE", "PREDICT"].includes(
      userIntent,
    ) || /\b(step|step-by-step|lifecycle|process|algorithm)\b/i.test(lower);

  const requiresStepByStep = requiresSimulation || userIntent === "EXPLAIN";

  return {
    userIntent,
    secondaryIntents:
      secondaryIntents.length > 0 ? secondaryIntents : undefined,
    intents,
    scope,
    goal,
    requestedOutput,
    subject,
    concept,
    importantConcepts,
    explicitRequirements,
    implicitRequirements,
    assumedKnowledge,
    requestedOperation,
    parsedOperations,
    inputs,
    constraints,
    desiredExplanationDepth,
    ambiguity,
    potentialAmbiguities: ambiguity,
    assumptions,
    relevantContext: context?.selectedEntities?.length
      ? `Selected entities: ${context.selectedEntities.join(", ")}`
      : undefined,
    requiresSimulation,
    requiresStepByStep,
    rawQuestion: prompt,
    baselineElements:
      inputs.length > 0 && Array.isArray(inputs[0])
        ? (inputs[0] as unknown[])
        : (parsedOperations[0]?.metadata?.baselineElements as
            | unknown[]
            | undefined),
    metadata: {
      baselineElements:
        inputs.length > 0 && Array.isArray(inputs[0])
          ? (inputs[0] as unknown[])
          : (parsedOperations[0]?.metadata?.baselineElements as
              | unknown[]
              | undefined),
    },
    confidence: ambiguity.length > 0 ? CONFIDENCE_ASSUMED : CONFIDENCE_INFERRED,
  };
}
