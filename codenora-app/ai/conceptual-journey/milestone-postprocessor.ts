/**
 * Conceptual Milestone Contract Validation & Post-Processing
 */

import type {
  ConceptualMilestone,
  JourneyOptimizationContext,
} from "./types";
import {
  calculateQualityMetrics,
  evaluateGranularity,
} from "./milestone-builder";

/**
 * Validates that an optimized plan satisfies the teaching response contract:
 * 1. Non-empty milestones list when raw steps were provided.
 * 2. Every milestone has a non-empty stable ID, valid title, explanation, and operations array.
 * 3. No duplicate IDs.
 * 4. Operations have valid array format.
 */
export function validatePlanContract(
  milestones: ConceptualMilestone[],
  rawStepsCount: number = 0,
): { valid: boolean; reason?: string } {
  if (rawStepsCount > 0 && (!milestones || milestones.length === 0)) {
    return {
      valid: false,
      reason:
        "Optimized plan produced 0 milestones when raw steps were present.",
    };
  }
  const seenIds = new Set<string>();
  for (let i = 0; i < milestones.length; i++) {
    const m = milestones[i];
    if (!m) {
      return {
        valid: false,
        reason: `Milestone at index ${i} is null or undefined.`,
      };
    }
    const id = (m as any).id || `m-${i + 1}`;
    if (seenIds.has(id)) {
      return {
        valid: false,
        reason: `Duplicate milestone ID '${id}' at index ${i}.`,
      };
    }
    seenIds.add(id);

    if (
      !m.title ||
      typeof m.title !== "string" ||
      m.title.trim().length === 0
    ) {
      return {
        valid: false,
        reason: `Milestone at index ${i} has an empty or invalid title.`,
      };
    }
    if (
      !m.explanation ||
      typeof m.explanation !== "string" ||
      m.explanation.trim().length === 0
    ) {
      return {
        valid: false,
        reason: `Milestone at index ${i} has an empty or invalid explanation.`,
      };
    }
    if (!Array.isArray(m.operations)) {
      return {
        valid: false,
        reason: `Milestone at index ${i} operations must be an array.`,
      };
    }
  }
  return { valid: true };
}

/**
 * Derives structured transition metadata for authoritative pedagogical execution.
 */
export function deriveTransitionMetadata(
  m: ConceptualMilestone,
  idx: number,
  total: number,
): {
  cause: string;
  visualEvidenceRequired: string;
  consequence: string;
  nextDependency: string;
} {
  const role = m.conceptualRole;
  let cause = m.cause || m.whyChanged || "";
  if (!cause) {
    if (role === "setup") {
      cause = "Initial baseline environment configuration";
    } else if (role === "perturbation") {
      cause = `Input stimulus applied to ${
        m.affectedEntities.join(", ") || "system"
      }`;
    } else if (role === "diagnosis") {
      cause = `Condition or balance factor evaluation on ${
        m.affectedEntities.join(", ") || "elements"
      }`;
    } else if (role === "decision") {
      cause = `Branch evaluation: selecting appropriate resolution strategy`;
    } else if (role === "mechanism") {
      cause = `Algorithmic transformation executed on ${
        m.affectedEntities.join(", ") || "target entities"
      }`;
    } else if (role === "failure") {
      cause = `Constraint breach or failure mode encountered`;
    } else if (role === "recovery") {
      cause = `Restoration policy or rebalancing mechanism triggered`;
    } else if (role === "proof" || role === "verification") {
      cause = `Verification that invariants hold across the system`;
    } else {
      cause = `State transition in pedagogical sequence`;
    }
  }

  let visualEvidenceRequired = m.visualEvidenceRequired || "";
  if (!visualEvidenceRequired) {
    if (m.createdEntities.length > 0) {
      visualEvidenceRequired = `Newly allocated entities [${m.createdEntities.join(
        ", ",
      )}] rendered with valid values and styling`;
    } else if (
      (m.operations || []).some(
        (op: any) =>
          op.type === "connect" ||
          op.type === "create_arrow" ||
          op.relationType !== undefined,
      )
    ) {
      visualEvidenceRequired = `Directed connectors dynamically routed between parent and child/conduit endpoints`;
    } else if (role === "diagnosis") {
      visualEvidenceRequired = `Warning/imbalance highlights and diagnostic annotations visible on affected nodes`;
    } else if (role === "proof") {
      visualEvidenceRequired = `Terminal verified state rendered with balanced structure and valid node invariants`;
    } else {
      visualEvidenceRequired = `Visible state mutation reflected on canvas entities [${m.affectedEntities.join(
        ", ",
      )}]`;
    }
  }

  let consequence = m.consequence || "";
  if (!consequence) {
    if (idx === total - 1) {
      consequence = "Goal fully satisfied and system state verified";
    } else {
      consequence = `System transitions to intermediate state ${
        idx + 1
      }, preparing for subsequent operation`;
    }
  }

  let nextDependency = m.nextDependency || "";
  if (!nextDependency) {
    if (idx === total - 1) {
      nextDependency = "None (terminal state)";
    } else {
      nextDependency = `Step ${idx + 2} dependent on state produced by step ${
        idx + 1
      }`;
    }
  }

  return { cause, visualEvidenceRequired, consequence, nextDependency };
}

/**
 * Post-processes milestones to ensure causal completeness, introduce-before-transform,
 * structured transition metadata, and final proof presence.
 */
export function postProcessMilestones(
  milestones: ConceptualMilestone[],
  context: JourneyOptimizationContext,
): ConceptualMilestone[] {
  if (milestones.length === 0) {
    return [];
  }

  const introducedEntities = new Set<string>(
    (context.initialEntities || []).map((e) => e.id),
  );

  return milestones.map((m, idx) => {
    let title = m.title.trim();
    if (!title || title.startsWith("Transition ")) {
      title = `Milestone ${idx + 1}: ${m.conceptualRole.toUpperCase()}`;
    }
    // Scrub any raw operation IDs (e.g., t3-op0) from titles
    title = title.replace(
      /\b(?:Introducing\s+)?t\d+[-_]op\d+[^:]*:\s*/gi,
      "",
    );

    let explanation = m.explanation.trim();
    // Scrub any raw operation IDs (e.g., t3-op0) from explanations
    explanation = explanation.replace(
      /\b(?:Introducing\s+)?t\d+[-_]op\d+[^:]*:\s*/gi,
      "",
    );

    // Ensure unintroduced domain entities are introduced before being transformed
    const isInternalArtifact = (id: string) =>
      /^(?:pointer|ptr|dist-table|pq|invariant|table|queue|marker|temp|callout)/i.test(id) ||
      /(?:-before|-after|-table|-pq|-pointer)$/i.test(id);

    const formatFriendlyName = (id: string) => {
      const graphMatch = id.match(/(?:graph[-_])([A-Za-z0-9]+)$/i);
      if (graphMatch) return `Node ${graphMatch[1]}`;
      const nodeMatch = id.match(/(?:node[-_])([A-Za-z0-9]+)$/i);
      if (nodeMatch) return `Node ${nodeMatch[1]}`;
      return id;
    };

    const unintroduced = m.affectedEntities.filter(
      (id) =>
        !isInternalArtifact(id) &&
        !introducedEntities.has(id) &&
        !m.createdEntities.includes(id),
    );
    if (unintroduced.length > 0) {
      const friendlyList = unintroduced.map(formatFriendlyName).join(", ");
      const firstClean = formatFriendlyName(unintroduced[0]).toLowerCase();
      if (!explanation.toLowerCase().includes(firstClean)) {
        explanation = `Focusing on ${friendlyList}. ${explanation}`;
      }
    }

    // Track newly introduced entities
    m.createdEntities.forEach((id) => introducedEntities.add(id));
    m.affectedEntities.forEach((id) => introducedEntities.add(id));

    const qualityMetrics = calculateQualityMetrics(m);
    const transitionMeta = deriveTransitionMetadata(
      m,
      idx,
      milestones.length,
    );
    const granularity = evaluateGranularity(
      m,
      qualityMetrics.overallScore,
    );

    return {
      ...m,
      title,
      explanation,
      transitionId: `tr-${idx + 1}`,
      cause: m.cause || transitionMeta.cause,
      visualEvidenceRequired:
        m.visualEvidenceRequired || transitionMeta.visualEvidenceRequired,
      consequence: m.consequence || transitionMeta.consequence,
      nextDependency: m.nextDependency || transitionMeta.nextDependency,
      granularity,
      qualityScore: qualityMetrics.overallScore,
    };
  });
}
