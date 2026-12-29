import type { LessonRecord } from "../../platform/api/lessonApi";

export type StudentNavTab =
  | "overview"
  | "courses"
  | "whiteboard"
  | "assignments"
  | "progress"
  | "join";

export interface StudentDashboardProps {
  onJoinClick: () => void;
  onOpenWhiteboard: () => void;
  onSelectLesson?: (lesson: LessonRecord) => void;
  apiBaseUrl?: string;
  studentToken?: string;
  studentName?: string;
}
