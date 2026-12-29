import type { PhotosynthesisNode } from "../../data/photosynthesisDemo";

export type DemoTool = "select" | "pan" | "trace" | "inspect";

export function nodeToneColors(
  category: PhotosynthesisNode["category"],
  isSelected: boolean,
  isActiveInStep: boolean,
) {
  if (category === "input") {
    return {
      stroke: isSelected ? "#1D4ED8" : isActiveInStep ? "#3B82F6" : "#CBD5E1",
      fill: isSelected
        ? "rgba(219, 234, 254, 0.94)"
        : isActiveInStep
        ? "rgba(239, 246, 255, 0.9)"
        : "rgba(255, 255, 255, 0.72)",
      badgeBg: "#DBEAFE",
      badgeInk: "#1D4ED8",
    };
  }
  if (category === "process") {
    return {
      stroke: isSelected ? "#6D28D9" : isActiveInStep ? "#7C3AED" : "#CBD5E1",
      fill: isSelected
        ? "rgba(237, 233, 254, 0.94)"
        : isActiveInStep
        ? "rgba(245, 243, 255, 0.9)"
        : "rgba(255, 255, 255, 0.74)",
      badgeBg: "#EDE9FE",
      badgeInk: "#6D28D9",
    };
  }
  return {
    stroke: isSelected ? "#047857" : isActiveInStep ? "#10B981" : "#CBD5E1",
    fill: isSelected
      ? "rgba(209, 250, 229, 0.94)"
      : isActiveInStep
      ? "rgba(236, 253, 245, 0.9)"
      : "rgba(255, 255, 255, 0.72)",
    badgeBg: "#D1FAE5",
    badgeInk: "#047857",
  };
}

export function edgeStrokeColor(tone: "blue" | "cyan" | "violet" | "emerald") {
  switch (tone) {
    case "cyan":
      return "#0EA5E9";
    case "violet":
      return "#7C3AED";
    case "emerald":
      return "#10B981";
    default:
      return "#2563EB";
  }
}
