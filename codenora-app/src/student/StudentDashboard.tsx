/**
 * SMART ZERO Platform — Student Space Hub & Dashboard
 *
 * Implements the complete student learning portal matching the master SMART ZERO
 * visual design language:
 * - Student Overview & Learning Stats
 * - Courses & Lessons Catalog
 * - Personal Whiteboard & Notebook
 * - Assignments & Quizzes
 * - Progress & Bookmarks
 * - Direct Live Class Join
 */

import React, { useState, useEffect } from "react";
import type { LessonRecord } from "../platform/api/lessonApi";
import { lessonApi } from "../platform/api/lessonApi";
import type { SubmissionData } from "../platform/api/submissionApi";
import { SZ_GLASS } from "../platform/constants/liquidGlass";
import { StudentSubNav } from "./dashboard/StudentSubNav";
import { StudentOverviewTab } from "./dashboard/StudentOverviewTab";
import { StudentCoursesTab } from "./dashboard/StudentCoursesTab";
import {
  StudentWhiteboardTab,
  StudentAssignmentsTab,
  StudentProgressTab,
} from "./dashboard/StudentTabs";
import type { StudentNavTab, StudentDashboardProps } from "./dashboard/types";

export type { StudentNavTab, StudentDashboardProps };

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  onJoinClick,
  onOpenWhiteboard,
  onSelectLesson,
  apiBaseUrl = "",
  studentToken,
  studentName = "Student",
}) => {
  const [activeTab, setActiveTab] = useState<StudentNavTab>("overview");
  const [lessons, setLessons] = useState<LessonRecord[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionData[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>("");
  const [selectedSubject, setSelectedSubject] = useState<string>("all");

  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    Promise.all([
      lessonApi.listLessons(studentToken, apiBaseUrl).catch(() => []),
      // Attempt loading session submissions if available or fallback cleanly
      fetch(`${apiBaseUrl}/api/submissions`, {
        headers: studentToken ? { Authorization: `Bearer ${studentToken}` } : {},
      })
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .then((j) => (Array.isArray(j?.data) ? j.data : Array.isArray(j) ? j : []))
        .catch(() => []),
    ])
      .then(([lessonData, submissionData]) => {
        if (isMounted) {
          setLessons(lessonData || []);
          setSubmissions(submissionData || []);
          setLoading(false);
        }
      })
      .catch(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [studentToken, apiBaseUrl]);

  const filteredLessons = lessons.filter((l) => {
    const matchesSearch =
      l.title.toLowerCase().includes(search.toLowerCase()) ||
      l.subject.toLowerCase().includes(search.toLowerCase());
    const matchesSubject =
      selectedSubject === "all" ||
      l.subject.toLowerCase() === selectedSubject.toLowerCase();
    return matchesSearch && matchesSubject;
  });

  const subjects = Array.from(
    new Set(lessons.map((l) => l.subject).filter(Boolean)),
  );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        width: "100%",
        overflow: "hidden",
        background: SZ_GLASS.stageBg,
        fontFamily: SZ_GLASS.fontSans,
      }}
    >
      {/* Student Sub-Navigation Bar */}
      <StudentSubNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onJoinClick={onJoinClick}
      />

      {/* Main Content Area */}
      <main
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "24px",
          display: "flex",
          flexDirection: "column",
          gap: "24px",
        }}
      >
        {/* OVERVIEW / DASHBOARD TAB */}
        {activeTab === "overview" && (
          <StudentOverviewTab
            studentName={studentName}
            lessons={lessons}
            submissions={submissions}
            loading={loading}
            onOpenWhiteboard={onOpenWhiteboard}
            onJoinClick={onJoinClick}
            onSelectTab={setActiveTab}
            onSelectLesson={onSelectLesson}
          />
        )}

        {/* COURSES & LESSONS CATALOG TAB */}
        {activeTab === "courses" && (
          <StudentCoursesTab
            search={search}
            onSearchChange={setSearch}
            selectedSubject={selectedSubject}
            onSelectedSubjectChange={setSelectedSubject}
            subjects={subjects}
            filteredLessons={filteredLessons}
            onSelectLesson={onSelectLesson}
          />
        )}

        {/* WHITEBOARD NOTEBOOK TAB */}
        {activeTab === "whiteboard" && (
          <StudentWhiteboardTab onOpenWhiteboard={onOpenWhiteboard} />
        )}

        {/* ASSIGNMENTS & QUIZZES TAB */}
        {activeTab === "assignments" && (
          <StudentAssignmentsTab submissions={submissions} />
        )}

        {/* PROGRESS & BOOKMARKS TAB */}
        {activeTab === "progress" && (
          <StudentProgressTab subjects={subjects} lessons={lessons} />
        )}
      </main>
    </div>
  );
};
