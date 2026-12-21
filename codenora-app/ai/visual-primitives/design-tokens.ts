/**
 * Cognora Centralized Design Token System
 *
 * This is the SINGLE SOURCE OF TRUTH for the Cognora Visual Language.
 * It strictly separates Cognora AI visualizations from default Excalidraw styling.
 */

export const FONT_FAMILY = {
  SANS: 2, // Helvetica/Arial for clean UI
  MONO: 3, // Cascadia/Monospace for code/values
} as const;

export const PALETTE = {
  // Base scales aligned with Stitch "Minimal White Liquid Canvas" tokens
  white: "#FFFFFF",
  slate50: "#FAFAFC",
  slate100: "#F4F4F8",
  slate200: "#E8E8EE",
  slate300: "#D4D4DE",
  slate400: "#A1A1AD",
  slate500: "#73737C",
  slate600: "#5A5A63",
  slate700: "#3A3A44",
  slate800: "#17171C",
  slate900: "#111115",

  // Semantic States (Stitch Design System)
  blue50: "#EFF6FF",
  blue100: "#DBEAFE",
  blue400: "#60A5FA",
  blue500: "#2563EB",
  blue600: "#1E3A8A",

  indigo50: "#EFF6FF",
  indigo500: "#2563EB",
  indigo600: "#1E40AF",

  violet50: "#EFF6FF",
  violet500: "#3B82F6",
  violet600: "#2563EB",

  emerald50: "#F0FDF4",
  emerald500: "#16A34A",
  emerald600: "#14532D",

  cyan50: "#EFF6FF",
  cyan500: "#2563EB",
  cyan600: "#1E3A8A",

  green50: "#F0FDF4",
  green100: "#DCFCE7",
  green500: "#16A34A",
  green600: "#14532D",

  purple50: "#EFF6FF",
  purple100: "#DBEAFE",
  purple500: "#2563EB",
  purple600: "#1E3A8A",

  amber50: "#FFFBEB",
  amber100: "#FEF3C7",
  amber500: "#D97706",
  amber600: "#92400E",

  rose50: "#FEF2F2",
  rose100: "#FEE2E2",
  rose500: "#DC2626",
  rose600: "#7F1D1D",
} as const;

export const TOKENS = {
  // NODE STATES
  NODE: {
    DEFAULT: {
      fill: PALETTE.white,
      stroke: PALETTE.slate300,
      textPrimary: PALETTE.slate800,
      textSecondary: PALETTE.slate700,
      strokeWidth: 1.5,
    },
    VISITED: {
      fill: PALETTE.blue50,
      stroke: PALETTE.blue500,
      textPrimary: PALETTE.blue600,
      textSecondary: PALETTE.blue600,
      strokeWidth: 1.5,
    },
    CURRENT: {
      fill: PALETTE.green50,
      stroke: PALETTE.green500,
      textPrimary: PALETTE.green600,
      textSecondary: PALETTE.green600,
      strokeWidth: 2.5, // Thicker for active
    },
    TARGET: {
      fill: PALETTE.purple50,
      stroke: PALETTE.purple500,
      textPrimary: PALETTE.purple600,
      textSecondary: PALETTE.purple600,
      strokeWidth: 2.5,
    },
    SELECTED: {
      fill: PALETTE.amber50,
      stroke: PALETTE.amber500,
      textPrimary: PALETTE.amber600,
      textSecondary: PALETTE.amber600,
      strokeWidth: 2,
    },
    IN_PATH: {
      fill: PALETTE.white,
      stroke: PALETTE.amber500,
      textPrimary: PALETTE.amber600,
      textSecondary: PALETTE.amber600,
      strokeWidth: 2.5,
    },
  },

  // EDGE STATES
  EDGE: {
    DEFAULT: {
      stroke: PALETTE.slate300,
      strokeWidth: 1.5,
    },
    VISITED: {
      stroke: PALETTE.blue500,
      strokeWidth: 1.5,
    },
    IN_PATH: {
      stroke: PALETTE.amber500,
      strokeWidth: 2.5,
    },
    ACTIVE: {
      stroke: PALETTE.green500,
      strokeWidth: 2.5,
    },
  },

  // EDGE WEIGHT
  WEIGHT: {
    DEFAULT: {
      fill: PALETTE.white,
      stroke: PALETTE.slate200,
      text: PALETTE.slate700,
      strokeWidth: 1,
    },
    IN_PATH: {
      fill: PALETTE.amber50,
      stroke: PALETTE.amber500,
      text: PALETTE.amber600,
      strokeWidth: 1.5,
    },
  },

  // ANNOTATIONS & CALLOUTS
  ANNOTATION: {
    fill: PALETTE.slate800,
    stroke: "transparent",
    text: PALETTE.white,
    strokeWidth: 0,
  },

  // TYPOGRAPHY SCALES
  TYPOGRAPHY: {
    Title: { fontSize: 22, fontFamily: FONT_FAMILY.SANS },
    NodePrimary: { fontSize: 16, fontFamily: FONT_FAMILY.SANS },
    NodeSecondary: { fontSize: 12, fontFamily: FONT_FAMILY.MONO },
    EdgeWeight: { fontSize: 12, fontFamily: FONT_FAMILY.MONO },
    Annotation: { fontSize: 13, fontFamily: FONT_FAMILY.SANS },
    Callout: { fontSize: 15, fontFamily: FONT_FAMILY.SANS },
    IndexLabel: { fontSize: 11, fontFamily: FONT_FAMILY.MONO },
  },

  // GEOMETRY
  GEOMETRY: {
    cornerRadius: 10,
    nodeDiameter: 68,
    cellWidth: 64,
    cellHeight: 64,
  },

  // STROKE WEIGHTS
  STROKE: {
    thin: 1,
    default: 1.5,
    medium: 2,
    thick: 2.5,
  },

  // ANIMATION
  ANIMATION: {
    durationMs: 300,
    easing: "cubic-bezier(0.4, 0, 0.2, 1)",
  },
} as const;

export function mapSemanticStateToNodeTokens(highlight?: string) {
  switch (highlight) {
    case "target":
      return TOKENS.NODE.TARGET;
    case "found":
    case "current":
      return TOKENS.NODE.CURRENT;
    case "visited":
      return TOKENS.NODE.VISITED;
    case "path":
      return TOKENS.NODE.IN_PATH;
    case "eliminated":
      return {
        ...TOKENS.NODE.DEFAULT,
        fill: PALETTE.slate100,
        textPrimary: PALETTE.slate300,
      };
    case "failure":
    case "failed":
    case "error":
      return {
        fill: PALETTE.rose50,
        stroke: PALETTE.rose500,
        textPrimary: PALETTE.rose600,
        textSecondary: PALETTE.rose600,
        strokeWidth: 2,
      };
    case "recovery":
    case "recovered":
    case "rollback":
    case "rolled_back":
      return {
        fill: PALETTE.amber50,
        stroke: PALETTE.amber500,
        textPrimary: PALETTE.amber600,
        textSecondary: PALETTE.amber600,
        strokeWidth: 2,
      };
    case "decision":
    case "branch":
      return {
        fill: PALETTE.purple50,
        stroke: PALETTE.purple500,
        textPrimary: PALETTE.purple600,
        textSecondary: PALETTE.purple600,
        strokeWidth: 2,
      };
    case "success":
    case "committed":
      return {
        fill: PALETTE.green50,
        stroke: PALETTE.green500,
        textPrimary: PALETTE.green600,
        textSecondary: PALETTE.green600,
        strokeWidth: 2,
      };
    default:
      return TOKENS.NODE.DEFAULT;
  }
}

export function mapSemanticStateToEdgeTokens(highlight?: string) {
  switch (highlight) {
    case "path":
      return TOKENS.EDGE.IN_PATH;
    case "visited":
      return TOKENS.EDGE.VISITED;
    case "active":
      return TOKENS.EDGE.ACTIVE;
    case "failure":
    case "failed":
    case "error":
      return { stroke: PALETTE.rose500, strokeWidth: 2 };
    case "recovery":
    case "recovered":
    case "rollback":
      return { stroke: PALETTE.amber500, strokeWidth: 2 };
    case "decision":
    case "branch":
      return { stroke: PALETTE.purple500, strokeWidth: 2 };
    case "success":
    case "committed":
      return { stroke: PALETTE.green500, strokeWidth: 2 };
    default:
      return TOKENS.EDGE.DEFAULT;
  }
}
