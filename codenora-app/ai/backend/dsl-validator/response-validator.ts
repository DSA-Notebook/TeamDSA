/**
 * Visual Teaching DSL Validator — Request & Response Validators
 */

import {
  MAX_VISUAL_ACTIONS,
  MAX_EXPLANATION_STEPS,
} from "./constants";
import { normalizeTeachingResponse } from "./response-normalizer";
import { validateVisualAction } from "./action-validator";
import { validateSingleActionReferences } from "./references";
import { verifyTeachingPlanIntegrity } from "../teaching-intent-gate";

import type { TeachingRequest, TeachingResponse } from "../../teaching-contract";
import type {
  ValidationResult,
  TeachingResponseValidationOptions,
} from "./constants";

/**
 * Validates an incoming TeachingRequest
 */
export function validateTeachingRequest(
  input: unknown,
): ValidationResult<TeachingRequest> {
  const errors: string[] = [];

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { valid: false, errors: ["Request body must be a JSON object."] };
  }

  const req = input as Record<string, unknown>;

  const maxPromptChars =
    req.requestType === "blueprint" ||
    req.requestType === "unit" ||
    req.requestType === "replan"
      ? 16000
      : 4000;
  if (typeof req.prompt !== "string" || req.prompt.trim().length === 0) {
    errors.push("Field 'prompt' must be a non-empty string.");
  } else if (req.prompt.length > maxPromptChars) {
    errors.push(
      `Field 'prompt' exceeds maximum length of ${maxPromptChars} characters.`,
    );
  }

  if (req.context !== undefined) {
    if (
      typeof req.context !== "object" ||
      req.context === null ||
      Array.isArray(req.context)
    ) {
      errors.push("Field 'context', if provided, must be an object.");
    } else {
      const ctx = req.context as Record<string, unknown>;
      if (ctx.conversationHistory !== undefined) {
        if (!Array.isArray(ctx.conversationHistory)) {
          errors.push("Field 'context.conversationHistory' must be an array.");
        } else {
          for (let i = 0; i < ctx.conversationHistory.length; i++) {
            const m = ctx.conversationHistory[i];
            if (
              !m ||
              typeof m !== "object" ||
              !("role" in m) ||
              !("content" in m)
            ) {
              errors.push(
                `context.conversationHistory[${i}] must have role and content.`,
              );
              break;
            }
          }
        }
      }
      if (ctx.existingAIElements !== undefined) {
        if (
          !Array.isArray(ctx.existingAIElements) ||
          !ctx.existingAIElements.every((id) => typeof id === "string")
        ) {
          errors.push(
            "Field 'context.existingAIElements' must be an array of string IDs.",
          );
        }
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    data: {
      prompt: (req.prompt as string).trim(),
      context: req.context as TeachingRequest["context"],
      ...(typeof req.requestType === "string"
        ? { requestType: req.requestType as TeachingRequest["requestType"] }
        : {}),
      ...(typeof req.unitId === "string" ? { unitId: req.unitId } : {}),
      ...(typeof req.timeoutMs === "number" ? { timeoutMs: req.timeoutMs } : {}),
    },
  };
}

/**
 * Validates a complete TeachingResponse
 */
export function validateTeachingResponse(
  input: unknown,
  options?: TeachingResponseValidationOptions,
): ValidationResult<TeachingResponse> {
  const errors: string[] = [];

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { valid: false, errors: ["Teaching response must be an object."] };
  }

  const res = normalizeTeachingResponse(input) as Record<string, unknown>;

  if (typeof res.message !== "string" || res.message.trim().length === 0) {
    if (res.visualLesson && typeof res.visualLesson === "object") {
      res.message = `Visual explanation of ${
        (res.visualLesson as Record<string, unknown>).title ||
        res.topic ||
        "concept"
      }`;
    } else {
      errors.push(
        "Field 'message' must be a non-empty string explaining the concept.",
      );
    }
  }

  if (res.visual_actions === undefined) {
    if (res.visualLesson && typeof res.visualLesson === "object") {
      const vl = res.visualLesson as Record<string, unknown>;
      res.visual_actions = Array.isArray(vl.initialScene)
        ? vl.initialScene
        : [];
    } else if (res.steps === undefined) {
      errors.push(
        "Field 'visual_actions' must be an array of VisualAction items.",
      );
    }
  } else if (!Array.isArray(res.visual_actions)) {
    if (res.visualLesson && typeof res.visualLesson === "object") {
      const vl = res.visualLesson as Record<string, unknown>;
      res.visual_actions = Array.isArray(vl.initialScene)
        ? vl.initialScene
        : [];
    } else {
      errors.push(
        "Field 'visual_actions' must be an array of VisualAction items.",
      );
    }
  } else {
    if (res.visual_actions.length > MAX_VISUAL_ACTIONS) {
      errors.push(
        `Field 'visual_actions' exceeds safety limit of ${MAX_VISUAL_ACTIONS} actions (received ${res.visual_actions.length}).`,
      );
    }
    const seenIds = new Set<string>();
    const createdInBatch = new Set<string>();

    // Pass 1: Collect created IDs
    res.visual_actions.forEach((act) => {
      if (act && typeof act === "object" && typeof act.id === "string") {
        const id = act.id;
        createdInBatch.add(id);
        const a = act as Record<string, unknown>;
        if (a.type === "create_array" && Array.isArray(a.elements)) {
          for (let i = 0; i < (a.elements as unknown[]).length; i++) {
            createdInBatch.add(`${id}-${i}`);
          }
        } else if (
          a.type === "create_linked_list" &&
          Array.isArray(a.elements)
        ) {
          for (let i = 0; i < (a.elements as unknown[]).length; i++) {
            const el = (a.elements as any)[i];
            createdInBatch.add(`${id}-${i}`);
            if (el && typeof el === "object" && el.id) {
              createdInBatch.add(`${id}-${el.id}`);
            }
          }
          createdInBatch.add(`${id}-null`);
        } else if (a.type === "create_stack" && Array.isArray(a.elements)) {
          for (let i = 0; i < (a.elements as unknown[]).length; i++) {
            createdInBatch.add(`${id}-${i}`);
          }
        } else if (a.type === "create_queue" && Array.isArray(a.elements)) {
          for (let i = 0; i < (a.elements as unknown[]).length; i++) {
            createdInBatch.add(`${id}-${i}`);
          }
        } else if (a.type === "create_tree" && Array.isArray(a.nodes)) {
          for (const node of a.nodes as Record<string, unknown>[]) {
            if (typeof node.id === "string") {
              createdInBatch.add(`${id}-${node.id}`);
            }
          }
        } else if (a.type === "create_graph" && Array.isArray(a.nodes)) {
          for (const node of a.nodes as Record<string, unknown>[]) {
            if (typeof node.id === "string") {
              createdInBatch.add(`${id}-${node.id}`);
            }
          }
          if (Array.isArray(a.edges)) {
            for (const edge of a.edges as Record<string, unknown>[]) {
              if (
                typeof edge.from === "string" &&
                typeof edge.to === "string"
              ) {
                createdInBatch.add(`${id}-edge-${edge.from}-${edge.to}`);
              }
            }
          }
        } else if (a.type === "create_matrix" && Array.isArray(a.rows)) {
          const rows = a.rows as unknown[][];
          for (let r = 0; r < rows.length; r++) {
            if (Array.isArray(rows[r])) {
              for (let c = 0; c < rows[r].length; c++) {
                createdInBatch.add(`${id}-${r}-${c}`);
              }
            }
          }
        }
      }
    });

    // Pass 2: Schema validation on each action
    res.visual_actions.forEach((act, idx) => {
      const actErrors = validateVisualAction(act, idx, seenIds);
      errors.push(...actErrors);
    });

    // Pass 3: Reference validation if requested or existingIds supplied
    if (options?.validateReferences || options?.existingIds !== undefined) {
      const knownIds = new Set<string>([
        ...(options?.existingIds ?? []),
        ...Array.from(createdInBatch),
      ]);

      res.visual_actions.forEach((act, idx) => {
        if (act && typeof act === "object") {
          const refErrors = validateSingleActionReferences(
            act as Record<string, unknown>,
            idx,
            knownIds,
          );
          errors.push(...refErrors);
        }
      });
    }
  }

  if (res.topic !== undefined && typeof res.topic !== "string") {
    errors.push("Field 'topic', if provided, must be a string.");
  }

  if (res.explanation_steps !== undefined) {
    if (
      !Array.isArray(res.explanation_steps) ||
      !res.explanation_steps.every((s) => typeof s === "string")
    ) {
      errors.push(
        "Field 'explanation_steps', if provided, must be an array of strings.",
      );
    } else if (res.explanation_steps.length > MAX_EXPLANATION_STEPS) {
      errors.push(
        `Field 'explanation_steps' exceeds safety limit of ${MAX_EXPLANATION_STEPS} steps (received ${res.explanation_steps.length}).`,
      );
    }
  }

  if (res.steps !== undefined) {
    if (!Array.isArray(res.steps)) {
      errors.push(
        "Field 'steps', if provided, must be an array of TeachingStep objects.",
      );
    } else {
      res.steps.forEach((step, sIdx) => {
        const stepPrefix = `steps[${sIdx}]`;
        if (!step || typeof step !== "object") {
          errors.push(`${stepPrefix} must be an object.`);
          return;
        }
        const s = step as Record<string, unknown>;
        if (typeof s.id !== "string" || s.id.trim().length === 0) {
          errors.push(`${stepPrefix}.id must be a non-empty string.`);
        }
        if (typeof s.title !== "string" || s.title.trim().length === 0) {
          errors.push(`${stepPrefix}.title must be a non-empty string.`);
        }
        if (
          typeof s.explanation !== "string" ||
          s.explanation.trim().length === 0
        ) {
          errors.push(`${stepPrefix}.explanation must be a non-empty string.`);
        }
        if (s.step_number !== undefined && typeof s.step_number !== "number") {
          errors.push(
            `${stepPrefix}.step_number, if provided, must be a number.`,
          );
        }
        if (
          s.calculations !== undefined &&
          typeof s.calculations !== "string"
        ) {
          errors.push(
            `${stepPrefix}.calculations, if provided, must be a string.`,
          );
        }
        if (s.insight !== undefined && typeof s.insight !== "string") {
          errors.push(`${stepPrefix}.insight, if provided, must be a string.`);
        }
        if (!Array.isArray(s.visual_actions)) {
          errors.push(
            `${stepPrefix}.visual_actions must be an array of VisualAction items.`,
          );
        } else {
          const stepSeenIds = new Set<string>();
          s.visual_actions.forEach((act, actIdx) => {
            const actErrors = validateVisualAction(act, actIdx, stepSeenIds);
            errors.push(...actErrors.map((e) => `${stepPrefix}.${e}`));
          });
        }
      });
    }
  }

  if (res.lesson !== undefined) {
    if (
      !res.lesson ||
      typeof res.lesson !== "object" ||
      Array.isArray(res.lesson)
    ) {
      errors.push("Field 'lesson', if provided, must be an object.");
    } else {
      const l = res.lesson as Record<string, unknown>;
      if (typeof l.title !== "string" || l.title.trim().length === 0) {
        errors.push("Field 'lesson.title' must be a non-empty string.");
      }
      if (l.objective !== undefined && typeof l.objective !== "string") {
        errors.push("Field 'lesson.objective', if provided, must be a string.");
      }
      if (!Array.isArray(l.steps)) {
        errors.push(
          "Field 'lesson.steps' must be an array of TeachingStep objects.",
        );
      }
    }
  }

  if (res.visualLesson !== undefined) {
    if (
      !res.visualLesson ||
      typeof res.visualLesson !== "object" ||
      Array.isArray(res.visualLesson)
    ) {
      errors.push("Field 'visualLesson', if provided, must be an object.");
    } else {
      const vl = res.visualLesson as Record<string, unknown>;
      if (vl.title !== undefined && (typeof vl.title !== "string" || vl.title.trim().length === 0)) {
        errors.push("Field 'visualLesson.title', if provided, must be a non-empty string.");
      }
      if (vl.initialScene !== undefined && !Array.isArray(vl.initialScene)) {
        errors.push("Field 'visualLesson.initialScene' must be an array of VisualAction items.");
      }
      if (vl.transformations !== undefined) {
        if (!Array.isArray(vl.transformations)) {
          errors.push("Field 'visualLesson.transformations' must be an array.");
        } else {
          vl.transformations.forEach((tr, tIdx) => {
            const trPrefix = `visualLesson.transformations[${tIdx}]`;
            if (!tr || typeof tr !== "object" || Array.isArray(tr)) {
              errors.push(`${trPrefix} must be an object.`);
              return;
            }
            const t = tr as Record<string, unknown>;
            if (typeof t.title !== "string" || t.title.trim().length === 0) {
              errors.push(`${trPrefix}.title must be a non-empty string.`);
            }
            const ops = Array.isArray(t.operations)
              ? t.operations
              : Array.isArray(t.visual_actions)
              ? t.visual_actions
              : null;
            if (t.operations !== undefined && !Array.isArray(t.operations)) {
              errors.push(`${trPrefix}.operations, if provided, must be an array.`);
            }
            if (t.visual_actions !== undefined && !Array.isArray(t.visual_actions)) {
              errors.push(`${trPrefix}.visual_actions, if provided, must be an array.`);
            }
            if (ops) {
              const stepSeenIds = new Set<string>();
              ops.forEach((act, actIdx) => {
                const actErrors = validateVisualAction(act, actIdx, stepSeenIds);
                errors.push(...actErrors.map((e) => `${trPrefix}.${e}`));
              });
            }
          });
        }
      }
    }
  }

  if (res.intent !== undefined) {
    if (!res.intent || typeof res.intent !== "object" || Array.isArray(res.intent)) {
      errors.push("Field 'intent', if provided, must be an object.");
    } else {
      const intentObj = res.intent as Record<string, unknown>;
      if (typeof intentObj.concept !== "string" || !intentObj.concept.trim()) {
        errors.push("Field 'intent.concept' must be a non-empty string.");
      }
    }
  }

  if (options?.expectedIntent) {
    const integrity = verifyTeachingPlanIntegrity(options.expectedIntent, res as any);
    if (!integrity.valid) {
      errors.push(
        `Teaching plan failed intent integrity check: ${integrity.mismatchReason || "User intent mismatch"}`,
      );
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    data: res as unknown as TeachingResponse,
  };
}
