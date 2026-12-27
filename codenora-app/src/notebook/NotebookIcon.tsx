import React from "react";

const paths = {
  replay: "M3 4v6h6M3 10a9 9 0 1 1 1 7",
  pause: "M8 5v14M16 5v14",
  play: "M6 4l13 8-13 8z",
  more: "M5 12h.5m6.25 0h.5m6.25 0h.5",
  write: "M14 5l5 5M3 21l5-1L21 7a2 2 0 000-3l-1-1a2 2 0 00-3 0L4 16z",
  contents: "M4 4h16v16H4zM9 4v16M12 9h5m-5 4h4",
  close: "M6 6l12 12M18 6L6 18",
  plus: "M5 12h14M12 5v14",
  search: "M17 10a7 7 0 11-14 0 7 7 0 0114 0zm-2 5l6 6",
  page: "M5 3h9l5 5v13H5zM14 3v6h5",
  problem: "M5 4h14v16H5zM9 9a3 3 0 115 2l-2 2m0 3v.1",
  heading: "M5 5v14M19 5v14M5 12h14",
  section: "M3 6h7l2 3h9v11H3z",
  sticky: "M4 4h16v11l-5 5H4zM14 20v-6h6",
  richtext: "M4 6h16M4 11h16M4 16h10",
  checklist: "M3 6l2 2 3-4m3 2h10M3 15l2 2 3-4m3 2h10",
  comparison: "M3 4h18v16H3zM12 4v16M3 10h18",
  checkpoint: "M5 21V4h14l-3 5 3 5H5",
  code: "M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16",
  up: "M6 15l6-6 6 6",
  down: "M6 9l6 6 6-6",
  next: "M9 6l6 6-6 6",
  prev: "M15 6l-6 6 6 6",
  check: "M4 12l5 5L20 6",
  pointer: "M5 4l15 7-8 2-3 7z",
  variable: "M3 9h9M4 20h1q2 0 3-8t4-8h1m0 9l7 7m0-7l-7 7",
  divider: "M3 12h18",
  math: "M18 5H6l7 7-7 7h12",
  insert: "M4 4h6v6H4zM4 14h6v6H4zM14 14h6v6h-6zM17 4v6m-3-3h6",
};
export function NotebookIcon({
  name,
  size = 16,
}: {
  name: keyof typeof paths;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
