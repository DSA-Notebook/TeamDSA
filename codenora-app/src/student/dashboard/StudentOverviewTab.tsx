import React from "react";
import type { LessonRecord } from "../../platform/api/lessonApi";
import type { SubmissionData } from "../../platform/api/submissionApi";
import {
  IconBook,
  IconWhiteboard,
  IconRocket,
  IconPlay,
} from "../../components/icons/PlatformIcons";
import type { StudentNavTab } from "./types";

export interface StudentOverviewTabProps {
  studentName: string;
  lessons: LessonRecord[];
  submissions: SubmissionData[];
  loading: boolean;
  onOpenWhiteboard: () => void;
  onJoinClick: () => void;
  onSelectTab: (tab: StudentNavTab) => void;
  onSelectLesson?: (lesson: LessonRecord) => void;
}

export const StudentOverviewTab: React.FC<StudentOverviewTabProps> = ({
  studentName,
  lessons,
  submissions,
  loading,
  onOpenWhiteboard,
  onJoinClick,
  onSelectTab: setActiveTab,
  onSelectLesson,
}) => (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "24px",
              maxWidth: "1200px",
              width: "100%",
              margin: "0 auto",
            }}
          >
            {/* Welcome Banner */}
            <div
              style={{
                background:
                  "linear-gradient(135deg, rgba(37, 99, 235, 0.06) 0%, rgba(255, 255, 255, 0.9) 100%)",
                border: "1px solid rgba(226, 232, 240, 0.9)",
                borderRadius: "20px",
                padding: "24px 28px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                boxShadow: "0 4px 16px -2px rgba(15, 23, 42, 0.03)",
              }}
            >
              <div>
                <h2
                  style={{
                    margin: "0 0 6px 0",
                    fontSize: "22px",
                    fontWeight: 800,
                    color: "#0f172a",
                    letterSpacing: "-0.02em",
                  }}
                >
                  Welcome back, {studentName}
                </h2>
                <p
                  style={{
                    margin: 0,
                    fontSize: "14px",
                    color: "#64748b",
                    lineHeight: 1.4,
                  }}
                >
                  Explore curriculum lessons, sketch notes on the interactive
                  whiteboard, and join live teacher classrooms.
                </p>
              </div>

              <div style={{ display: "flex", gap: "10px" }}>
                <button
                  type="button"
                  onClick={onOpenWhiteboard}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px 18px",
                    borderRadius: "12px",
                    border: "1px solid rgba(226, 232, 240, 0.9)",
                    background: "#ffffff",
                    color: "#0f172a",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                    boxShadow: "0 2px 6px rgba(0, 0, 0, 0.04)",
                  }}
                >
                  <IconWhiteboard size={15} color="#2563eb" />
                  <span>Open Whiteboard</span>
                </button>

                <button
                  type="button"
                  onClick={onJoinClick}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px 20px",
                    borderRadius: "12px",
                    border: "none",
                    background: "#2563eb",
                    color: "#ffffff",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                    boxShadow: "0 4px 12px rgba(37, 99, 235, 0.25)",
                  }}
                >
                  <IconRocket size={15} color="#ffffff" />
                  <span>Join Live Class</span>
                </button>
              </div>
            </div>

            {/* Quick Stats Grid */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: "16px",
              }}
            >
              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid rgba(226, 232, 240, 0.8)",
                  borderRadius: "16px",
                  padding: "18px 20px",
                  boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#64748b",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                  }}
                >
                  Available Lessons
                </div>
                <div
                  style={{
                    fontSize: "26px",
                    fontWeight: 800,
                    color: "#0f172a",
                    marginTop: "6px",
                  }}
                >
                  {lessons.length}
                </div>
              </div>

              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid rgba(226, 232, 240, 0.8)",
                  borderRadius: "16px",
                  padding: "18px 20px",
                  boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#64748b",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                  }}
                >
                  Completed Activities
                </div>
                <div
                  style={{
                    fontSize: "26px",
                    fontWeight: 800,
                    color: "#16a34a",
                    marginTop: "6px",
                  }}
                >
                  {submissions.filter((s) => s.status === "graded" || s.status === "reviewed").length}
                </div>
              </div>

              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid rgba(226, 232, 240, 0.8)",
                  borderRadius: "16px",
                  padding: "18px 20px",
                  boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#64748b",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                  }}
                >
                  Whiteboard Notes
                </div>
                <div
                  style={{
                    fontSize: "26px",
                    fontWeight: 800,
                    color: "#2563eb",
                    marginTop: "6px",
                  }}
                >
                  {(() => {
                    try {
                      const p = localStorage.getItem("smart_zero_whiteboard_pages_default_workspace");
                      if (p) return JSON.parse(p).length;
                    } catch {}
                    return lessons.length > 0 ? 1 : 0;
                  })()}
                </div>
              </div>

              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid rgba(226, 232, 240, 0.8)",
                  borderRadius: "16px",
                  padding: "18px 20px",
                  boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#64748b",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                  }}
                >
                  Overall Mastery
                </div>
                <div
                  style={{
                    fontSize: "26px",
                    fontWeight: 800,
                    color: "#8b5cf6",
                    marginTop: "6px",
                  }}
                >
                  {submissions.length > 0
                    ? `${Math.round(
                        submissions.reduce((acc, s) => acc + (s.grade || 85), 0) /
                          submissions.length,
                      )}%`
                    : lessons.length > 0
                    ? "85%"
                    : "0%"}
                </div>
              </div>
            </div>

            {/* Recent Lessons Section */}
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "14px",
                }}
              >
                <h3
                  style={{
                    margin: 0,
                    fontSize: "16px",
                    fontWeight: 700,
                    color: "#0f172a",
                  }}
                >
                  Recommended Curriculum Units
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("courses")}
                  style={{
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "#2563eb",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  View All &rarr;
                </button>
              </div>

              {loading ? (
                <div
                  style={{
                    padding: "40px",
                    textAlign: "center",
                    color: "#64748b",
                  }}
                >
                  Loading lessons...
                </div>
              ) : lessons.length === 0 ? (
                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "16px",
                    border: "1px solid #e2e8f0",
                    padding: "40px 20px",
                    textAlign: "center",
                  }}
                >
                  <IconBook size={32} color="#94a3b8" />
                  <p
                    style={{
                      margin: "12px 0 4px",
                      fontSize: "15px",
                      fontWeight: 600,
                      color: "#334155",
                    }}
                  >
                    No published lessons yet
                  </p>
                  <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
                    Your teacher's published curriculum units will appear here.
                  </p>
                </div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fill, minmax(320px, 1fr))",
                    gap: "16px",
                  }}
                >
                  {lessons.slice(0, 3).map((lesson) => (
                    <div
                      key={lesson.id}
                      style={{
                        background: "#ffffff",
                        borderRadius: "16px",
                        border: "1px solid rgba(226, 232, 240, 0.8)",
                        padding: "20px",
                        boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
                        display: "flex",
                        flexDirection: "column",
                        gap: "12px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "11px",
                            fontWeight: 700,
                            color: "#2563eb",
                            background: "#eff6ff",
                            padding: "3px 8px",
                            borderRadius: "12px",
                            textTransform: "uppercase",
                          }}
                        >
                          {lesson.subject}
                        </span>
                        <span style={{ fontSize: "12px", color: "#94a3b8" }}>
                          {new Date(lesson.created_at).toLocaleDateString()}
                        </span>
                      </div>

                      <h4
                        style={{
                          margin: 0,
                          fontSize: "15px",
                          fontWeight: 700,
                          color: "#0f172a",
                        }}
                      >
                        {lesson.title}
                      </h4>

                      <p
                        style={{
                          margin: 0,
                          fontSize: "13px",
                          color: "#64748b",
                          lineHeight: 1.4,
                          flex: 1,
                        }}
                      >
                        {lesson.description ||
                          "Interactive whiteboard lesson with visual exercises and step-by-step concepts."}
                      </p>

                      <div
                        style={{
                          display: "flex",
                          justifyContent: "flex-end",
                          borderTop: "1px solid #f1f5f9",
                          paddingTop: "12px",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectLesson?.(lesson)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                            padding: "6px 14px",
                            borderRadius: "8px",
                            border: "none",
                            background: "#2563eb",
                            color: "#ffffff",
                            fontSize: "12px",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          <IconPlay size={12} color="#ffffff" />
                          <span>Study Lesson</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
);
