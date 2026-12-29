import React from "react";
import type { LessonRecord } from "../../platform/api/lessonApi";
import { IconBook, IconPlay } from "../../components/icons/PlatformIcons";

export interface StudentCoursesTabProps {
  search: string;
  onSearchChange: (value: string) => void;
  selectedSubject: string;
  onSelectedSubjectChange: (value: string) => void;
  subjects: string[];
  filteredLessons: LessonRecord[];
  onSelectLesson?: (lesson: LessonRecord) => void;
}

export const StudentCoursesTab: React.FC<StudentCoursesTabProps> = ({
  search,
  onSearchChange: setSearch,
  selectedSubject,
  onSelectedSubjectChange: setSelectedSubject,
  subjects,
  filteredLessons,
  onSelectLesson,
}) => (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "20px",
              maxWidth: "1200px",
              width: "100%",
              margin: "0 auto",
            }}
          >
            {/* Search and Filters */}
            <div
              style={{
                display: "flex",
                gap: "12px",
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  position: "relative",
                  flex: "1 1 300px",
                  display: "flex",
                  alignItems: "center",
                }}
              >
                <input
                  type="text"
                  placeholder="Search lessons by title or keyword..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    borderRadius: "12px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    fontSize: "13.5px",
                    outline: "none",
                  }}
                />
              </div>

              <select
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                style={{
                  padding: "10px 14px",
                  borderRadius: "12px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  fontSize: "13px",
                  color: "#334155",
                  outline: "none",
                  cursor: "pointer",
                }}
              >
                <option value="all">All Subjects</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {/* Lessons Grid */}
            {filteredLessons.length === 0 ? (
              <div
                style={{
                  background: "#ffffff",
                  borderRadius: "16px",
                  border: "1px solid #e2e8f0",
                  padding: "60px 20px",
                  textAlign: "center",
                }}
              >
                <IconBook size={36} color="#94a3b8" />
                <h4
                  style={{
                    margin: "12px 0 4px",
                    fontSize: "16px",
                    fontWeight: 700,
                    color: "#0f172a",
                  }}
                >
                  No matching lessons found
                </h4>
                <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
                  Try adjusting your search query or subject filter.
                </p>
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
                  gap: "16px",
                }}
              >
                {filteredLessons.map((lesson) => (
                  <div
                    key={lesson.id}
                    style={{
                      background: "#ffffff",
                      borderRadius: "16px",
                      border: "1px solid rgba(226, 232, 240, 0.8)",
                      padding: "22px",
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
                        alignItems: "center",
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
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 600,
                          color: "#16a34a",
                          background: "#f0fdf4",
                          padding: "2px 6px",
                          borderRadius: "6px",
                        }}
                      >
                        {lesson.status}
                      </span>
                    </div>

                    <h4
                      style={{
                        margin: 0,
                        fontSize: "16px",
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
                        "Interactive whiteboard unit with multimedia activities."}
                    </p>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        borderTop: "1px solid #f1f5f9",
                        paddingTop: "14px",
                      }}
                    >
                      <span style={{ fontSize: "12px", color: "#94a3b8" }}>
                        Updated {new Date(lesson.updated_at).toLocaleDateString()}
                      </span>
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
                        <span>Open Lesson</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
);
