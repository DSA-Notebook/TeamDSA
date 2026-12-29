import type { VisualLesson } from "../../ai/visual-dsl";

export function extractVisualLessonFromResponse(
  response: any,
): VisualLesson | undefined {
  const rawLesson =
    (response as any).visualLesson || (response as any).visual_lesson;
  let visualLesson: VisualLesson | undefined = rawLesson
    ? {
        id: rawLesson.id || `lesson-${Date.now()}`,
        title: rawLesson.title || response.topic || "",
        concept: rawLesson.concept || response.topic || "",
        initialScene:
          rawLesson.initialScene || rawLesson.initial_scene || [],
        transformations: (rawLesson.transformations || []).map(
          (t: any) => ({
            id: t.id || `t-${Math.random().toString(36).slice(2, 7)}`,
            title: t.title || "",
            operations: t.operations || t.visual_actions || [],
            visual_actions: t.visual_actions || t.operations || [],
            explanation: t.explanation || "",
            codeContext: t.codeContext || t.code_context,
            highlights: t.highlights || [],
            calculations: t.calculations,
            insight: t.insight,
          }),
        ),
        codeContexts: rawLesson.codeContexts || rawLesson.code_contexts,
        domain: rawLesson.domain,
      }
    : undefined;

  // Fallback: construct visualLesson from steps if top-level visualLesson was omitted
  if (!visualLesson && response.steps && response.steps.length > 0) {
    const firstStep = response.steps[0];
    const initialActions =
      firstStep.visual_actions || response.visual_actions || [];
    const restSteps =
      response.steps.length > 1 ? response.steps.slice(1) : [];
    visualLesson = {
      id: `lesson-${Date.now()}`,
      title: response.topic || "",
      concept: response.topic || "",
      initialScene: initialActions,
      transformations: restSteps.map((s: any, idx: number) => ({
        id: `t-${idx + 1}`,
        title: s.title || `Step ${idx + 1}`,
        operations: s.operations || s.visual_actions || [],
        visual_actions: s.visual_actions || s.operations || [],
        explanation: s.explanation || "",
        calculations: s.calculations,
        insight: s.insight,
      })),
    };
  } else if (
    !visualLesson &&
    response.visual_actions &&
    response.visual_actions.length > 0
  ) {
    visualLesson = {
      id: `lesson-${Date.now()}`,
      title: response.topic || "",
      concept: response.topic || "",
      initialScene: response.visual_actions,
      transformations: [],
    };
  }
  return visualLesson;
}
