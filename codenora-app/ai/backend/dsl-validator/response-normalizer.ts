/**
 * Visual Teaching DSL Validator — Response Normalizer
 */

import { normalizeVisualAction } from "./action-normalizer";

/**
 * Normalizes an entire TeachingResponse payload before validation.
 */
export function normalizeTeachingResponse(input: unknown): unknown {
  if (!input || typeof input !== "object") {
    return input;
  }
  if (Array.isArray(input)) {
    const actions = input.map((act) => normalizeVisualAction(act));
    return {
      topic: "Visual Demonstration",
      message: "Here is the visual demonstration.",
      visual_actions: actions,
      visualLesson: {
        id: `vl-${Date.now()}`,
        title: "Visual Demonstration",
        initialScene: actions,
        transformations: [],
        capabilities: ["explain", "code", "analyze", "practice"],
      },
    };
  }
  const res = { ...(input as Record<string, unknown>) };

  if ((input as any).intent && typeof (input as any).intent === "object") {
    res.intent = (input as any).intent;
    if (!res.topic && (input as any).intent.concept) {
      res.topic = String((input as any).intent.concept);
    }
  }

  // If model returned a single VisualAction directly (e.g. { type: "create_tree", ... })
  if (
    typeof res.type === "string" &&
    (res.type.startsWith("create_") ||
      res.type === "highlight" ||
      res.type === "move" ||
      res.type === "delete" ||
      res.type === "annotate_pointer")
  ) {
    const singleAction = normalizeVisualAction(res);
    const conceptTitle =
      typeof res.id === "string" && res.id.length > 0
        ? res.id.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
        : "Visual Demonstration";
    return {
      topic: conceptTitle,
      message: `Here is the visual demonstration of ${conceptTitle}.`,
      visual_actions: [singleAction],
      visualLesson: {
        id: typeof res.id === "string" ? res.id : `vl-${Date.now()}`,
        title: conceptTitle,
        initialScene: [singleAction],
        transformations: [],
        capabilities: ["explain", "code", "analyze", "practice"],
      },
    };
  }

  if (
    res.lesson &&
    typeof res.lesson === "object" &&
    !Array.isArray(res.lesson)
  ) {
    const lessonObj = { ...(res.lesson as Record<string, unknown>) };
    if (Array.isArray(lessonObj.steps) && !Array.isArray(res.steps)) {
      res.steps = lessonObj.steps;
    }
    if (typeof lessonObj.title === "string" && typeof res.topic !== "string") {
      res.topic = lessonObj.title;
    }
    res.lesson = lessonObj;
  }

  // Map alternative fields for topic and message if present
  if (typeof res.topic !== "string" || !res.topic.trim()) {
    if (typeof (res.lesson as any)?.title === "string") {
      res.topic = (res.lesson as any).title;
    }
  }

  if (typeof res.message !== "string" || !res.message.trim()) {
    if (typeof res.explanation === "string" && res.explanation.trim()) {
      res.message = res.explanation;
    } else if (typeof res.description === "string" && res.description.trim()) {
      res.message = res.description;
    } else if (
      Array.isArray(res.explanation_steps) &&
      res.explanation_steps.length > 0
    ) {
      res.message = (res.explanation_steps as unknown[]).map(String).join(" ");
    }
  }

  if (Array.isArray(res.visual_actions)) {
    res.visual_actions = res.visual_actions.map((act) =>
      normalizeVisualAction(act),
    );
  }

  if (Array.isArray(res.steps)) {
    const stepsList = res.steps.map((step) => {
      if (!step || typeof step !== "object" || Array.isArray(step)) {
        return step;
      }
      const s = { ...(step as Record<string, unknown>) };
      if (Array.isArray(s.visual_actions)) {
        s.visual_actions = s.visual_actions.map((act) =>
          normalizeVisualAction(act),
        );
      }
      return s;
    });
    res.steps = stepsList;

    if (
      (!res.visual_actions ||
        !Array.isArray(res.visual_actions) ||
        res.visual_actions.length === 0) &&
      stepsList.length > 0
    ) {
      const firstStep = stepsList[0] as Record<string, unknown>;
      if (Array.isArray(firstStep?.visual_actions)) {
        res.visual_actions = [...firstStep.visual_actions];
      }
    }

    if (!res.lesson) {
      res.lesson = {
        title: typeof res.topic === "string" ? res.topic : "Guided Lesson",
        steps: stepsList,
      };
    }
  }

  // Handle flattened visual lesson where initialScene or transformations are at top-level
  if (
    !res.visualLesson &&
    !res.visual_lesson &&
    (Array.isArray(res.initialScene) ||
      Array.isArray(res.initial_scene) ||
      Array.isArray(res.transformations))
  ) {
    res.visualLesson = {
      id: typeof res.id === "string" ? res.id : `vl-${Date.now()}`,
      title:
        typeof res.title === "string"
          ? res.title
          : typeof res.topic === "string"
          ? res.topic
          : "Visual Lesson",
      initialScene: (res.initialScene || res.initial_scene || []) as unknown[],
      transformations: (res.transformations || []) as unknown[],
      capabilities: Array.isArray(res.capabilities)
        ? res.capabilities
        : ["explain", "code", "analyze", "practice"],
    };
  } else if (
    !res.visualLesson &&
    !res.visual_lesson &&
    res.lesson &&
    typeof res.lesson === "object" &&
    !Array.isArray(res.lesson) &&
    (Array.isArray((res.lesson as Record<string, unknown>).initialScene) ||
      Array.isArray((res.lesson as Record<string, unknown>).initial_scene) ||
      Array.isArray((res.lesson as Record<string, unknown>).transformations))
  ) {
    const l = res.lesson as Record<string, unknown>;
    res.visualLesson = {
      id: typeof l.id === "string" ? l.id : `vl-${Date.now()}`,
      title:
        typeof l.title === "string"
          ? l.title
          : typeof res.topic === "string"
          ? res.topic
          : "Visual Lesson",
      initialScene: (l.initialScene || l.initial_scene || []) as unknown[],
      transformations: (l.transformations || []) as unknown[],
      capabilities: Array.isArray(l.capabilities)
        ? l.capabilities
        : ["explain", "code", "analyze", "practice"],
    };
  }

  const rawLesson = (res.visualLesson || res.visual_lesson) as
    | Record<string, unknown>
    | undefined;
  if (rawLesson && typeof rawLesson === "object") {
    res.visualLesson = rawLesson;

    if (typeof res.topic !== "string" || !res.topic.trim()) {
      if (typeof rawLesson.title === "string" && rawLesson.title.trim()) {
        res.topic = rawLesson.title;
      } else if (
        typeof rawLesson.concept === "string" &&
        rawLesson.concept.trim()
      ) {
        res.topic = rawLesson.concept;
      }
    }

    if (typeof res.message !== "string" || !res.message.trim()) {
      if (
        typeof rawLesson.explanation === "string" &&
        rawLesson.explanation.trim()
      ) {
        res.message = rawLesson.explanation;
      } else if (
        typeof rawLesson.title === "string" &&
        rawLesson.title.trim()
      ) {
        res.message = `Visual explanation of ${rawLesson.title}`;
      } else if (typeof res.topic === "string" && res.topic.trim()) {
        res.message = `Visual explanation of ${res.topic}`;
      } else {
        res.message = "Visual lesson generated successfully.";
      }
    }

    if (
      !res.visual_actions ||
      !Array.isArray(res.visual_actions) ||
      res.visual_actions.length === 0
    ) {
      const initialScene = (rawLesson.initialScene ||
        rawLesson.initial_scene) as unknown[];
      if (Array.isArray(initialScene)) {
        res.visual_actions = initialScene.map((act) =>
          normalizeVisualAction(act),
        );
      } else {
        res.visual_actions = [];
      }
    }

    const rawTransformations = rawLesson.transformations as unknown[];
    if (Array.isArray(rawTransformations)) {
      const normalizedTransList = rawTransformations
        .map((trans, tIdx) => {
          if (!trans || typeof trans !== "object") {
            return null;
          }
          const t = { ...(trans as Record<string, unknown>) };
          const rawOps = (t.operations ||
            t.actions ||
            t.visual_actions) as unknown[];
          const opArray = Array.isArray(rawOps) ? rawOps : [];

          t.id =
            typeof t.id === "string" && t.id.trim().length > 0
              ? t.id
              : `t-${t.step ?? tIdx + 1}`;

          if (typeof t.explanation !== "string" || !t.explanation.trim()) {
            t.explanation =
              typeof t.description === "string" && t.description.trim()
                ? t.description
                : `Transformation ${tIdx + 1}`;
          }

          if (typeof t.title !== "string" || !t.title.trim()) {
            t.title =
              typeof t.description === "string" && t.description.trim()
                ? t.description.split(/[:.]/)[0].slice(0, 50)
                : `Step ${tIdx + 1}`;
          }

          const normalizedOps = opArray
            .map((op, opIdx) => {
              if (!op || typeof op !== "object") {
                return null;
              }
              const o = normalizeVisualAction(op) as Record<string, unknown>;
              if (typeof o.id !== "string" || o.id.trim().length === 0) {
                o.id = `t${tIdx}-op${opIdx}`;
              }
              return o;
            })
            .filter((o): o is Record<string, unknown> => o !== null);

          t.operations = normalizedOps;
          t.visual_actions = normalizedOps;
          return t;
        })
        .filter((t): t is Record<string, unknown> => t !== null);

      // If the last transformation was cut off due to token limits, prune incomplete trailing step
      if (
        normalizedTransList.length > 1 &&
        normalizedTransList[normalizedTransList.length - 1]
      ) {
        const lastT = normalizedTransList[normalizedTransList.length - 1];
        const lastOps = lastT.operations as unknown[];
        // Check if last step has 0 operations or truncated explanation ending in incomplete punctuation
        const isTruncated =
          !Array.isArray(lastOps) ||
          lastOps.length === 0 ||
          (typeof lastT.explanation === "string" &&
            (lastT.explanation.endsWith(",") ||
              lastT.explanation.endsWith(":") ||
              lastT.explanation.endsWith("→")));
        if (isTruncated) {
          normalizedTransList.pop();
        }
      }

      rawLesson.transformations = normalizedTransList;
    }
  }

  // Safety net: ensure message is present when visualLesson exists
  if (
    res.visualLesson &&
    typeof res.visualLesson === "object" &&
    (typeof res.message !== "string" || !res.message.trim())
  ) {
    if (typeof res.topic === "string" && res.topic.trim()) {
      res.message = `Visual explanation of ${res.topic}`;
    } else {
      res.message = "Visual lesson generated successfully.";
    }
  }

  // Safety net: ensure visual_actions is at least an empty array if visualLesson exists
  if (
    res.visualLesson &&
    (!res.visual_actions || !Array.isArray(res.visual_actions))
  ) {
    const vl = res.visualLesson as Record<string, unknown>;
    const initScene = (vl.initialScene || vl.initial_scene) as unknown[];
    res.visual_actions = Array.isArray(initScene)
      ? initScene.map((act) => normalizeVisualAction(act))
      : [];
  }

  // Safety net: ensure visualLesson exists whenever visual_actions are present
  if (
    !res.visualLesson &&
    !res.visual_lesson &&
    Array.isArray(res.visual_actions) &&
    res.visual_actions.length > 0
  ) {
    const actList = res.visual_actions.map((act) => normalizeVisualAction(act));
    res.visualLesson = {
      id: `lesson-${Date.now()}`,
      title:
        typeof res.topic === "string" && res.topic.trim()
          ? res.topic
          : "Visual Lesson",
      initialScene: actList,
      transformations: [],
      capabilities: ["explain", "code", "analyze", "practice"],
    };
  }

  return res;
}
