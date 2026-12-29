import type { Story } from "../content";

// Each story's pastel backdrop, shared by the list's inline pictures and the sticky picture.
export const STORY_TINT: Record<Story["tint"], string> = {
  blue: "bg-pastel-blue",
  lavender: "bg-pastel-lavender",
  mint: "bg-pastel-mint",
};
