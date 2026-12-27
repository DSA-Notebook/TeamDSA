import { z } from "zod";

export const preferencesSchema = z.object({
  preferredLanguage: z.enum([
    "python",
    "javascript",
    "typescript",
    "cpp",
    "java",
    "pseudocode",
  ]),
  explanationDepth: z.enum(["concise", "detailed"]),
  hideSolutionsOnRevisit: z.boolean(),
  reducedMotion: z.boolean(),
});
export type StudentPreferences = z.infer<typeof preferencesSchema>;
export const defaultPreferences: StudentPreferences = {
  preferredLanguage: "python",
  explanationDepth: "detailed",
  hideSolutionsOnRevisit: false,
  reducedMotion: false,
};
