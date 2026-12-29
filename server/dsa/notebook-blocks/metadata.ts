import type {
  ApproachStatus,
  CodeLanguage,
  ProblemDifficulty,
  SectionTint,
  StickyCategory,
} from "./types";

export interface StickyCategoryMeta {
  label: string;
  badge: string;
  bg: string;
  border: string;
  accent: string;
  headerBg: string;
}

export const STICKY_CATEGORY_META: Record<StickyCategory, StickyCategoryMeta> = {
  general: {
    label: "General",
    badge: "Note",
    bg: "#fefce8",
    border: "#fde047",
    accent: "#854d0e",
    headerBg: "#fef9c3",
  },
  observation: {
    label: "Observation",
    badge: "Obs",
    bg: "#eff6ff",
    border: "#93c5fd",
    accent: "#1d4ed8",
    headerBg: "#dbeafe",
  },
  important: {
    label: "Important",
    badge: "!",
    bg: "#fffbeb",
    border: "#fcd34d",
    accent: "#b45309",
    headerBg: "#fef3c7",
  },
  mistake: {
    label: "Mistake",
    badge: "×",
    bg: "#fef2f2",
    border: "#fca5a5",
    accent: "#b91c1c",
    headerBg: "#fee2e2",
  },
  insight: {
    label: "Key insight",
    badge: "★",
    bg: "#ecfdf5",
    border: "#6ee7b7",
    accent: "#047857",
    headerBg: "#d1fae5",
  },
  question: {
    label: "Question",
    badge: "?",
    bg: "#f5f3ff",
    border: "#c4b5fd",
    accent: "#6d28d9",
    headerBg: "#ede9fe",
  },
  blank: {
    label: "Blank",
    badge: "",
    bg: "#ffffff",
    border: "#e4e4e7",
    accent: "#52525b",
    headerBg: "#fafafa",
  },
};

export const STICKY_CATEGORIES: StickyCategory[] = [
  "general",
  "observation",
  "important",
  "mistake",
  "insight",
  "question",
  "blank",
];

export interface SectionTintMeta {
  label: string;
  fill: string;
  border: string;
  headerBg: string;
  dot: string;
  titleColor: string;
}

export const SECTION_TINT_META: Record<SectionTint, SectionTintMeta> = {
  neutral: {
    label: "Slate",
    fill: "rgba(244, 244, 245, 0.24)",
    border: "#d4d4d8",
    headerBg: "rgba(244, 244, 245, 0.92)",
    dot: "#71717a",
    titleColor: "#18181b",
  },
  blue: {
    label: "Blue",
    fill: "rgba(219, 234, 254, 0.24)",
    border: "#93c5fd",
    headerBg: "rgba(239, 246, 255, 0.94)",
    dot: "#2563eb",
    titleColor: "#1e3a8a",
  },
  green: {
    label: "Green",
    fill: "rgba(209, 250, 229, 0.24)",
    border: "#6ee7b7",
    headerBg: "rgba(236, 253, 245, 0.94)",
    dot: "#059669",
    titleColor: "#065f46",
  },
  amber: {
    label: "Amber",
    fill: "rgba(254, 243, 199, 0.24)",
    border: "#fcd34d",
    headerBg: "rgba(255, 251, 235, 0.94)",
    dot: "#d97706",
    titleColor: "#92400e",
  },
  purple: {
    label: "Purple",
    fill: "rgba(237, 233, 254, 0.24)",
    border: "#c4b5fd",
    headerBg: "rgba(245, 243, 255, 0.94)",
    dot: "#7c3aed",
    titleColor: "#5b21b6",
  },
  rose: {
    label: "Rose",
    fill: "rgba(255, 228, 230, 0.24)",
    border: "#fda4af",
    headerBg: "rgba(255, 241, 242, 0.94)",
    dot: "#e11d48",
    titleColor: "#9f1239",
  },
};

export const SECTION_TINTS: SectionTint[] = [
  "neutral",
  "blue",
  "green",
  "amber",
  "purple",
  "rose",
];

export const CODE_FILENAMES: Record<CodeLanguage,string> = {
  python:"solution.py",javascript:"solution.js",typescript:"solution.ts",
  cpp:"solution.cpp",java:"Solution.java",pseudocode:"pseudocode",
};

export const CODE_LANGUAGE_LABELS: Record<CodeLanguage, string> = {
  python: "Python",
  javascript: "JavaScript",
  typescript: "TypeScript",
  cpp: "C++",
  java: "Java",
  pseudocode: "Pseudocode",
};

export interface ApproachStatusMeta {
  label: string;
  bg: string;
  border: string;
  color: string;
  dashed?: boolean;
}

export const APPROACH_STATUS_META: Record<ApproachStatus, ApproachStatusMeta> = {
  none: {
    label: "Plain",
    bg: "transparent",
    border: "#e4e4e7",
    color: "#52525b",
  },
  rough: {
    label: "Rough Work",
    bg: "#fffbeb",
    border: "#fcd34d",
    color: "#b45309",
    dashed: true,
  },
  failed: {
    label: "Did not work",
    bg: "#fef2f2",
    border: "#fca5a5",
    color: "#b91c1c",
  },
  working: {
    label: "Working",
    bg: "#eff6ff",
    border: "#93c5fd",
    color: "#1d4ed8",
  },
  optimal: {
    label: "Optimal",
    bg: "#ecfdf5",
    border: "#6ee7b7",
    color: "#047857",
  },
};

export const APPROACH_STATUSES: ApproachStatus[] = [
  "none",
  "rough",
  "failed",
  "working",
  "optimal",
];

export interface ProblemDifficultyMeta {
  label: string;
  bg: string;
  border: string;
  color: string;
}

export const PROBLEM_DIFFICULTY_META: Record<
  ProblemDifficulty,
  ProblemDifficultyMeta
> = {
  easy: {
    label: "Easy",
    bg: "#ecfdf5",
    border: "#a7f3d0",
    color: "#047857",
  },
  medium: {
    label: "Medium",
    bg: "#fffbeb",
    border: "#fde68a",
    color: "#b45309",
  },
  hard: {
    label: "Hard",
    bg: "#fef2f2",
    border: "#fecaca",
    color: "#b91c1c",
  },
};

