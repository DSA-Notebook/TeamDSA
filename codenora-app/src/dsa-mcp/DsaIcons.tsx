/**
 * DSA Notebook — Crisp Inline SVG Icon Set
 *
 * Mirrors the Material Symbols Outlined icons specified in the Stitch design
 * ("DSA Notebook Canvas Redesign") so every icon renders instantly offline
 * and in headless/jsdom tests without waiting on external icon fonts.
 */

import React from "react";

interface IconProps {
  size?: number;
  color?: string;
  className?: string;
  style?: React.CSSProperties;
}

const baseProps = (size: number, color: string) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: color,
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true as const,
  style: { display: "block", flexShrink: 0 },
});

/** Official Stitch DSA Notebook logo mark */
export const DsaNotebookLogoMark: React.FC<{ size?: number }> = ({
  size = 22,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    style={{ display: "block", flexShrink: 0 }}
  >
    <rect
      x="2"
      y="2"
      width="20"
      height="20"
      rx="4"
      stroke="#17171C"
      strokeWidth="1.6"
    />
    <circle cx="8" cy="9" r="2.2" fill="#2563EB" />
    <circle cx="16" cy="9" r="2.2" stroke="#17171C" strokeWidth="1.5" />
    <circle cx="12" cy="16" r="2.2" stroke="#17171C" strokeWidth="1.5" />
    <path
      d="M9.8 10.5L11 14.2M14.2 10.5L13 14.2"
      stroke="#73737C"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </svg>
);

export const IconChevronDown: React.FC<IconProps> = ({
  size = 16,
  color = "currentColor",
  style,
}) => (
  <svg {...baseProps(size, color)} style={{ display: "block", flexShrink: 0, ...style }}>
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

export const IconChevronLeft: React.FC<IconProps> = ({
  size = 16,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <polyline points="15 18 9 12 15 6" />
  </svg>
);

export const IconCloudDone: React.FC<IconProps> = ({
  size = 16,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <path d="M17.5 19H7a4 4 0 0 1-.88-7.9A5.5 5.5 0 0 1 16.9 9.5a3.5 3.5 0 0 1 .6 9.5Z" />
    <polyline points="9.5 13.5 11.3 15.3 15 11.6" />
  </svg>
);

export const IconCloudSync: React.FC<IconProps> = ({
  size = 16,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <path d="M17.5 19H7a4 4 0 0 1-.88-7.9A5.5 5.5 0 0 1 16.9 9.5a3.5 3.5 0 0 1 .6 9.5Z" />
    <path d="M12 16v-4" />
    <polyline points="10 14 12 12 14 14" />
  </svg>
);

export const IconLockOpen: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 7.6-1.7" />
  </svg>
);

export const IconLock: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

export const IconHand: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <path d="M18 11V6a2 2 0 0 0-4 0v4" />
    <path d="M14 10V4a2 2 0 0 0-4 0v6" />
    <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
    <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
  </svg>
);

export const IconSelect: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <path d="M5 3l14 8.5-6.2 1.3L10.2 19 5 3z" />
  </svg>
);

export const IconRectangle: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <rect x="4" y="5" width="16" height="14" rx="1" />
  </svg>
);

export const IconRoundedRect: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <rect x="4" y="5" width="16" height="14" rx="5" />
  </svg>
);

export const IconDiamond: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <polygon points="12 3 21 12 12 21 3 12 12 3" />
  </svg>
);

export const IconCircle: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <circle cx="12" cy="12" r="8.5" />
  </svg>
);

export const IconTriangle: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <polygon points="12 4 21 19 3 19 12 4" />
  </svg>
);

export const IconHexagon: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <polygon points="12 2.5 20.5 7.25 20.5 16.75 12 21.5 3.5 16.75 3.5 7.25 12 2.5" />
  </svg>
);

export const IconArrowRightTool: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <line x1="4" y1="12" x2="19" y2="12" />
    <polyline points="14 7 19 12 14 17" />
  </svg>
);

export const IconBiArrow: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <line x1="4" y1="12" x2="20" y2="12" />
    <polyline points="8 8 4 12 8 16" />
    <polyline points="16 8 20 12 16 16" />
  </svg>
);

export const IconConnector: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <circle cx="5" cy="18" r="2" />
    <circle cx="19" cy="6" r="2" />
    <path d="M7 18h5v-12h5" />
  </svg>
);

export const IconLine: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <line x1="4" y1="19" x2="20" y2="5" />
  </svg>
);

export const IconPencil: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

export const IconText: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <polyline points="5 6 5 4 19 4 19 6" />
    <line x1="12" y1="4" x2="12" y2="20" />
    <line x1="9" y1="20" x2="15" y2="20" />
  </svg>
);

export const IconImage: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="8.5" cy="9.5" r="1.5" />
    <path d="M21 15l-5-5L5 20" />
  </svg>
);

export const IconEraser: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <path d="m7 21-4.3-4.3a2 2 0 0 1 0-2.8L13.6 3a2 2 0 0 1 2.8 0l4.3 4.3a2 2 0 0 1 0 2.8L11.8 19" />
    <path d="M22 21H7" />
    <path d="m5 11 9 9" />
  </svg>
);

export const IconMoreHoriz: React.FC<IconProps> = ({
  size = 17,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <circle cx="5" cy="12" r="1.3" fill={color} stroke="none" />
    <circle cx="12" cy="12" r="1.3" fill={color} stroke="none" />
    <circle cx="19" cy="12" r="1.3" fill={color} stroke="none" />
  </svg>
);

export const IconWidgets: React.FC<IconProps> = ({
  size = 19,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <polygon points="17.5 13 21.5 17 17.5 21 13.5 17 17.5 13" />
  </svg>
);

export const IconHelp: React.FC<IconProps> = ({
  size = 16,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 0 1 4.9.7c0 1.7-2.4 2.3-2.4 3.8" />
    <circle cx="12" cy="17" r="0.6" fill={color} stroke="none" />
  </svg>
);

export const IconSparkle: React.FC<IconProps> = ({
  size = 16,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
    <path d="M19 3v3M17.5 4.5h3" />
  </svg>
);

export const IconDragIndicator: React.FC<IconProps> = ({
  size = 14,
  color = "currentColor",
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-hidden="true" style={{ display: "block", flexShrink: 0 }}>
    <circle cx="9" cy="6" r="1.6" />
    <circle cx="15" cy="6" r="1.6" />
    <circle cx="9" cy="12" r="1.6" />
    <circle cx="15" cy="12" r="1.6" />
    <circle cx="9" cy="18" r="1.6" />
    <circle cx="15" cy="18" r="1.6" />
  </svg>
);

export const IconPlay: React.FC<IconProps> = ({
  size = 20,
  color = "currentColor",
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-hidden="true" style={{ display: "block", flexShrink: 0 }}>
    <polygon points="7 5 19 12 7 19 7 5" />
  </svg>
);

export const IconPause: React.FC<IconProps> = ({
  size = 20,
  color = "currentColor",
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-hidden="true" style={{ display: "block", flexShrink: 0 }}>
    <rect x="6" y="5" width="4" height="14" rx="0.5" />
    <rect x="14" y="5" width="4" height="14" rx="0.5" />
  </svg>
);

export const IconNextStep: React.FC<IconProps> = ({
  size = 20,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <line x1="5" y1="12" x2="19" y2="12" />
    <polyline points="13 6 19 12 13 18" />
  </svg>
);

export const IconMinus: React.FC<IconProps> = ({
  size = 16,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

export const IconPlus: React.FC<IconProps> = ({
  size = 16,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

export const IconClose: React.FC<IconProps> = ({
  size = 15,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

export const IconUnfoldLess: React.FC<IconProps> = ({
  size = 15,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <polyline points="8 5 12 9 16 5" />
    <polyline points="8 19 12 15 16 19" />
  </svg>
);

export const IconUnfoldMore: React.FC<IconProps> = ({
  size = 15,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <polyline points="8 9 12 5 16 9" />
    <polyline points="8 15 12 19 16 15" />
  </svg>
);

export const IconTrash: React.FC<IconProps> = ({
  size = 14,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14H6L5 6" />
    <path d="M10 11v6M14 11v6M9 6V4h6v2" />
  </svg>
);

export const IconNorthEast: React.FC<IconProps> = ({
  size = 15,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <line x1="7" y1="17" x2="17" y2="7" />
    <polyline points="9 7 17 7 17 15" />
  </svg>
);

export const IconMultiSelect: React.FC<IconProps> = ({
  size = 16,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <rect x="4" y="4" width="16" height="16" rx="1" strokeDasharray="3 3" />
    <rect x="8.5" y="8.5" width="7" height="7" rx="0.5" />
  </svg>
);

export const IconGrid: React.FC<IconProps> = ({
  size = 16,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <rect x="3" y="3" width="18" height="18" rx="1" />
    <line x1="3" y1="9" x2="21" y2="9" />
    <line x1="3" y1="15" x2="21" y2="15" />
    <line x1="9" y1="3" x2="9" y2="21" />
    <line x1="15" y1="3" x2="15" y2="21" />
  </svg>
);

export const IconFrame: React.FC<IconProps> = ({
  size = 16,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <line x1="6" y1="3" x2="6" y2="21" />
    <line x1="18" y1="3" x2="18" y2="21" />
    <line x1="3" y1="6" x2="21" y2="6" />
    <line x1="3" y1="18" x2="21" y2="18" />
  </svg>
);

export const IconLink: React.FC<IconProps> = ({
  size = 16,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </svg>
);

export const IconCode: React.FC<IconProps> = ({
  size = 16,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <polyline points="8 7 3 12 8 17" />
    <polyline points="16 7 21 12 16 17" />
  </svg>
);

export const IconNote: React.FC<IconProps> = ({
  size = 16,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <path d="M4 4h16v11l-5 5H4V4z" />
    <polyline points="15 20 15 15 20 15" />
  </svg>
);

export const IconOpenInFull: React.FC<IconProps> = ({
  size = 14,
  color = "currentColor",
}) => (
  <svg {...baseProps(size, color)}>
    <polyline points="15 3 21 3 21 9" />
    <polyline points="9 21 3 21 3 15" />
    <line x1="21" y1="3" x2="14" y2="10" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </svg>
);
