import React from "react";
import { SZ_LAYERS } from "../../platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../../platform/constants/liquidGlass";
import {
  IconStudent,
  IconBook,
  IconWhiteboard,
  IconGrading,
  IconKey,
  IconStar,
} from "../../components/icons/PlatformIcons";
import type { StudentNavTab } from "./types";

export interface StudentSubNavProps {
  activeTab: StudentNavTab;
  onSelectTab: (tab: StudentNavTab) => void;
  onJoinClick: () => void;
}

export const StudentSubNav: React.FC<StudentSubNavProps> = ({
  activeTab,
  onSelectTab: setActiveTab,
  onJoinClick,
}) => (
      <nav
        data-testid="student-space-subnav"
        className="sz-glass-primary"
        style={{
          ...glassSurfaceStyle("primary"),
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 20px",
          height: "46px",
          margin: "8px 20px 0 20px",
          borderRadius: SZ_GLASS.radiusPill,
          flexShrink: 0,
          zIndex: SZ_LAYERS.SUB_NAVIGATION,
        }}
      >
        {/* Left: Section Indicator */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span
            style={{
              fontSize: "11px",
              fontWeight: 700,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              color: "#64748b",
            }}
          >
            Student Space
          </span>
        </div>

        {/* Center: Tab Navigation Pills */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "4px",
            background: "rgba(15, 23, 42, 0.04)",
            padding: "3px 4px",
            borderRadius: "9999px",
            border: "1px solid rgba(226, 232, 240, 0.7)",
          }}
        >
          <button
            type="button"
            data-testid="student-tab-overview"
            onClick={() => setActiveTab("overview")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 14px",
              borderRadius: "9999px",
              border: "none",
              background: activeTab === "overview" ? "#ffffff" : "transparent",
              color: activeTab === "overview" ? "#2563eb" : "#64748b",
              boxShadow:
                activeTab === "overview"
                  ? "0 2px 4px rgba(0, 0, 0, 0.06)"
                  : "none",
              fontWeight: 600,
              fontSize: "12px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <IconStudent
              size={14}
              color={activeTab === "overview" ? "#2563eb" : "#64748b"}
            />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            data-testid="student-tab-courses"
            onClick={() => setActiveTab("courses")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 14px",
              borderRadius: "9999px",
              border: "none",
              background: activeTab === "courses" ? "#ffffff" : "transparent",
              color: activeTab === "courses" ? "#2563eb" : "#64748b",
              boxShadow:
                activeTab === "courses"
                  ? "0 2px 4px rgba(0, 0, 0, 0.06)"
                  : "none",
              fontWeight: 600,
              fontSize: "12px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <IconBook
              size={14}
              color={activeTab === "courses" ? "#2563eb" : "#64748b"}
            />
            <span>My Courses & Lessons</span>
          </button>

          <button
            type="button"
            data-testid="student-tab-whiteboard"
            onClick={() => setActiveTab("whiteboard")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 14px",
              borderRadius: "9999px",
              border: "none",
              background: activeTab === "whiteboard" ? "#ffffff" : "transparent",
              color: activeTab === "whiteboard" ? "#2563eb" : "#64748b",
              boxShadow:
                activeTab === "whiteboard"
                  ? "0 2px 4px rgba(0, 0, 0, 0.06)"
                  : "none",
              fontWeight: 600,
              fontSize: "12px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <IconWhiteboard
              size={14}
              color={activeTab === "whiteboard" ? "#2563eb" : "#64748b"}
            />
            <span>Whiteboard Notebook</span>
          </button>

          <button
            type="button"
            data-testid="student-tab-assignments"
            onClick={() => setActiveTab("assignments")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 14px",
              borderRadius: "9999px",
              border: "none",
              background: activeTab === "assignments" ? "#ffffff" : "transparent",
              color: activeTab === "assignments" ? "#2563eb" : "#64748b",
              boxShadow:
                activeTab === "assignments"
                  ? "0 2px 4px rgba(0, 0, 0, 0.06)"
                  : "none",
              fontWeight: 600,
              fontSize: "12px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <IconGrading
              size={14}
              color={activeTab === "assignments" ? "#2563eb" : "#64748b"}
            />
            <span>Assignments & Quizzes</span>
          </button>

          <button
            type="button"
            data-testid="student-tab-progress"
            onClick={() => setActiveTab("progress")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 14px",
              borderRadius: "9999px",
              border: "none",
              background: activeTab === "progress" ? "#ffffff" : "transparent",
              color: activeTab === "progress" ? "#2563eb" : "#64748b",
              boxShadow:
                activeTab === "progress"
                  ? "0 2px 4px rgba(0, 0, 0, 0.06)"
                  : "none",
              fontWeight: 600,
              fontSize: "12px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <IconStar
              size={14}
              color={activeTab === "progress" ? "#2563eb" : "#64748b"}
            />
            <span>Progress & Bookmarks</span>
          </button>
        </div>

        {/* Right: Join Live Class Action */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <button
            type="button"
            data-testid="student-subnav-join-btn"
            onClick={onJoinClick}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "6px 14px",
              borderRadius: "20px",
              border: "1px solid #bfdbfe",
              background: "#eff6ff",
              color: "#2563eb",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <IconKey size={13} color="#2563eb" />
            <span>Join Live Class</span>
          </button>
        </div>
      </nav>
);
