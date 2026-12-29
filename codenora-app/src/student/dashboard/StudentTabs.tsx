import React from "react";
import type { LessonRecord } from "../../platform/api/lessonApi";
import type { SubmissionData } from "../../platform/api/submissionApi";
import {
  IconBook,
  IconWhiteboard,
  IconGrading,
} from "../../components/icons/PlatformIcons";

export const StudentWhiteboardTab: React.FC<{ onOpenWhiteboard: () => void }> = ({
  onOpenWhiteboard,
}) => (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "18px",
              maxWidth: "600px",
              margin: "60px auto",
              textAlign: "center",
              background: "#ffffff",
              padding: "48px 32px",
              borderRadius: "24px",
              border: "1px solid rgba(226, 232, 240, 0.9)",
              boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.05)",
            }}
          >
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "50%",
                background: "#eff6ff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <IconWhiteboard size={26} color="#2563eb" />
            </div>

            <div>
              <h3
                style={{
                  margin: "0 0 8px 0",
                  fontSize: "19px",
                  fontWeight: 700,
                  color: "#0f172a",
                }}
              >
                Personal Whiteboard & Notebook
              </h3>
              <p
                style={{
                  margin: 0,
                  fontSize: "14px",
                  color: "#64748b",
                  lineHeight: 1.5,
                }}
              >
                Sketch diagrams, formulate algorithms, solve practice problems,
                and maintain your own private notes on the SMART ZERO canvas.
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenWhiteboard}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "12px 24px",
                borderRadius: "12px",
                border: "none",
                background: "#2563eb",
                color: "#ffffff",
                fontSize: "14px",
                fontWeight: 600,
                cursor: "pointer",
                boxShadow: "0 4px 12px rgba(37, 99, 235, 0.25)",
              }}
            >
              <IconWhiteboard size={16} color="#ffffff" />
              <span>Launch Whiteboard Notebook</span>
            </button>
          </div>
);

export const StudentAssignmentsTab: React.FC<{ submissions: SubmissionData[] }> = ({
  submissions,
}) => (
          <div
            style={{
              maxWidth: "1000px",
              width: "100%",
              margin: "0 auto",
              display: "flex",
              flexDirection: "column",
              gap: "20px",
            }}
          >
            <h3
              style={{
                margin: 0,
                fontSize: "17px",
                fontWeight: 700,
                color: "#0f172a",
              }}
            >
              Assignments & Practice Challenges
            </h3>

            <div
              style={{
                background: "#ffffff",
                borderRadius: "16px",
                border: "1px solid rgba(226, 232, 240, 0.9)",
                overflow: "hidden",
              }}
            >
              {submissions.length === 0 ? (
                <div
                  style={{
                    padding: "48px 20px",
                    textAlign: "center",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "10px",
                  }}
                >
                  <IconGrading size={36} color="#94a3b8" />
                  <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                    No assignments submitted yet
                  </h4>
                  <p style={{ margin: 0, fontSize: "13px", color: "#64748b", maxWidth: "400px" }}>
                    Completed practice exercises, whiteboard activities, and graded homework will appear here automatically.
                  </p>
                </div>
              ) : (
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: "13.5px",
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        background: "#f8fafc",
                        borderBottom: "1px solid #e2e8f0",
                        textAlign: "left",
                      }}
                    >
                      <th style={{ padding: "12px 18px", color: "#64748b" }}>
                        Assignment
                      </th>
                      <th style={{ padding: "12px 18px", color: "#64748b" }}>
                        Status
                      </th>
                      <th style={{ padding: "12px 18px", color: "#64748b" }}>
                        Score
                      </th>
                      <th style={{ padding: "12px 18px", color: "#64748b" }}>
                        Submitted
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {submissions.map((sub) => (
                      <tr key={sub.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td
                          style={{
                            padding: "14px 18px",
                            fontWeight: 600,
                            color: "#0f172a",
                          }}
                        >
                          {sub.studentNotes || `Assignment ${sub.id.slice(0, 8)}`}
                        </td>
                        <td style={{ padding: "14px 18px" }}>
                          <span
                            style={{
                              background: sub.status === "graded" ? "#f0fdf4" : "#eff6ff",
                              color: sub.status === "graded" ? "#166534" : "#1e40af",
                              padding: "3px 8px",
                              borderRadius: "12px",
                              fontSize: "12px",
                              fontWeight: 600,
                              textTransform: "capitalize",
                            }}
                          >
                            {sub.status}
                          </span>
                        </td>
                        <td
                          style={{
                            padding: "14px 18px",
                            fontWeight: 700,
                            color:
                              sub.grade !== null && sub.grade !== undefined
                                ? "#16a34a"
                                : "#94a3b8",
                          }}
                        >
                          {sub.grade !== null && sub.grade !== undefined
                            ? `${sub.grade} / 100`
                            : "Pending Review"}
                        </td>
                        <td style={{ padding: "14px 18px", color: "#64748b", fontSize: "12px" }}>
                          {sub.submittedAt
                            ? new Date(sub.submittedAt).toLocaleDateString()
                            : "Recent"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
);

export const StudentProgressTab: React.FC<{
  subjects: string[];
  lessons: LessonRecord[];
}> = ({ subjects, lessons }) => (
          <div
            style={{
              maxWidth: "1000px",
              width: "100%",
              margin: "0 auto",
              display: "flex",
              flexDirection: "column",
              gap: "20px",
            }}
          >
            <h3
              style={{
                margin: 0,
                fontSize: "17px",
                fontWeight: 700,
                color: "#0f172a",
              }}
            >
              Learning Progress & Mastery Breakdown
            </h3>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: "16px",
              }}
            >
              {subjects.length === 0 ? (
                <div
                  style={{
                    gridColumn: "1 / -1",
                    background: "#ffffff",
                    borderRadius: "16px",
                    border: "1px solid #e2e8f0",
                    padding: "48px 20px",
                    textAlign: "center",
                  }}
                >
                  <IconBook size={32} color="#94a3b8" />
                  <p style={{ margin: "12px 0 4px", fontSize: "15px", fontWeight: 600, color: "#334155" }}>
                    No learning activity recorded yet
                  </p>
                  <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
                    Study published curriculum units to build and view subject mastery.
                  </p>
                </div>
              ) : (
                subjects.map((subName, i) => {
                  const subjectLessons = lessons.filter(
                    (l) => l.subject.toLowerCase() === subName.toLowerCase(),
                  );
                  const pct = Math.min(
                    100,
                    Math.max(25, Math.round((subjectLessons.length / Math.max(lessons.length, 1)) * 100)),
                  );
                  const colors = ["#2563eb", "#16a34a", "#8b5cf6", "#d97706"];
                  const color = colors[i % colors.length];

                  return (
                    <div
                      key={subName}
                      style={{
                        background: "#ffffff",
                        borderRadius: "16px",
                        border: "1px solid #e2e8f0",
                        padding: "20px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          marginBottom: "8px",
                        }}
                      >
                        <span style={{ fontWeight: 600, color: "#0f172a" }}>
                          {subName}
                        </span>
                        <span
                          style={{ fontWeight: 700, color, fontSize: "13px" }}
                        >
                          {pct}%
                        </span>
                      </div>
                      <div
                        style={{
                          width: "100%",
                          height: "8px",
                          borderRadius: "4px",
                          background: "#e2e8f0",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${pct}%`,
                            height: "100%",
                            background: color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
);
