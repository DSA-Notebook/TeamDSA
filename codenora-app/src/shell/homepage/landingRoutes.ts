import type { AppExperienceMode, AppUserProfile } from "../types";

export const landingLinks = [
  ["/features", "Features"],
  ["/playground", "Playground"],
  ["/templates", "Templates"],
  ["/classroom", "Classroom"],
  ["/library", "Library"],
] as const;

export function entryMode(
  path: string,
  search: string,
  role: AppUserProfile["role"] | undefined,
  hasNotebook: boolean,
): AppExperienceMode {
  if (path.startsWith("/join/") || path.startsWith("/student")) {
    return "student";
  }
  if (path.startsWith("/teacher")) {
    return "teacher";
  }
  if (path === "/notebook" || path === "/whiteboard") {
    return "whiteboard";
  }
  if (path === "/gallery") {
    return "home";
  }
  if (landingLinks.some(([url]) => path === url)) {
    return "home";
  }
  const query = new URLSearchParams(search);
  if (query.get("room") || query.get("code")) {
    return "student";
  }
  if (query.get("notebook")) {
    return "whiteboard";
  }
  const mode = query.get("mode");
  if (
    mode === "whiteboard" ||
    mode === "home" ||
    mode === "student" ||
    mode === "teacher"
  ) {
    return mode;
  }
  if (role === "teacher" || role === "admin") {
    return "teacher";
  }
  if (role === "student" || role === "personal") {
    return "whiteboard";
  }
  return hasNotebook ? "whiteboard" : "home";
}
