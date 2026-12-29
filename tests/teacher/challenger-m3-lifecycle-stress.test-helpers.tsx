import React from "react";
import { useSessionControlHUD } from "../../codenora-app/src/teacher/SessionControlHUD/useSessionControlHUD";

import type { SessionInfo } from "../../codenora-app/src/teacher/SessionControlHUD/types";
import type { LessonActivityRecord } from "../../codenora-app/src/platform/api/lessonApi";

// Helper hook test component for testing useSessionControlHUD in React context
export function HookTestComponent({
  options,
  onHookReady,
}: {
  options: any;
  onHookReady: (api: ReturnType<typeof useSessionControlHUD>) => void;
}) {
  const hookApi = useSessionControlHUD(options);
  onHookReady(hookApi);
  return (
    <div data-testid="hook-consumer">
      <span data-testid="hook-mode">{hookApi.classroomMode}</span>
      <span data-testid="hook-paused">{hookApi.isPaused ? "PAUSED" : "RUNNING"}</span>
      <span data-testid="hook-activity">{hookApi.currentActivityId || "none"}</span>
      <span data-testid="hook-connected">{hookApi.connectedCount}</span>
      <span data-testid="hook-hands">{hookApi.handRaisedCount}</span>
      <button data-testid="hook-toggle-pause" onClick={() => hookApi.togglePause()}>
        Toggle
      </button>
      <button data-testid="hook-set-lecture" onClick={() => hookApi.changeMode("lecture")}>
        Lecture
      </button>
      <button data-testid="hook-set-collab" onClick={() => hookApi.changeMode("collaborative")}>
        Collab
      </button>
      <button data-testid="hook-set-indep" onClick={() => hookApi.changeMode("independent")}>
        Indep
      </button>
      <button data-testid="hook-set-review" onClick={() => hookApi.changeMode("review")}>
        Review
      </button>
    </div>
  );
}

export const dummySession: SessionInfo = {
  id: "sess_stress_m3",
  code: "9XZ-4PQ",
  teacherId: "teacher_stress_1",
  title: "High-Concurrency Algorithms Masterclass",
  status: "active",
  mode: "lecture",
  isPaused: false,
  allowStudentDraw: true,
  allowStudentChat: true,
  settings: {},
  startedAt: Date.now(),
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

export const sampleActivities: LessonActivityRecord[] = [
  {
    id: "act_1",
    lesson_id: "les_stress",
    title: "Binary Search Tree Setup",
    activity_type: "whiteboard_prompt",
    order_index: 0,
    instructions: "Draw the balanced root node",
    template_elements: JSON.stringify([
      { id: "node_1", type: "ellipse", x: 100, y: 100, width: 40, height: 40 },
    ]),
    rubric: null,
    created_at: "2026-11-10",
    updated_at: "2026-11-10",
  },
  {
    id: "act_2",
    lesson_id: "les_stress",
    title: "Tree Inversion Algorithm",
    activity_type: "coding_challenge",
    order_index: 1,
    instructions: "Swap left and right subtrees",
    template_elements: JSON.stringify([
      { id: "node_2", type: "rectangle", x: 200, y: 100, width: 80, height: 40 },
    ]),
    rubric: null,
    created_at: "2026-11-10",
    updated_at: "2026-11-10",
  },
  {
    id: "act_3",
    lesson_id: "les_stress",
    title: "Complexity Review Quiz",
    activity_type: "quiz",
    order_index: 2,
    instructions: "State the worst-case space complexity",
    template_elements: null,
    rubric: null,
    created_at: "2026-11-10",
    updated_at: "2026-11-10",
  },
];
