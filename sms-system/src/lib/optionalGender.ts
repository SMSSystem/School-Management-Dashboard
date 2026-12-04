import { z } from "@/lib/zod";

// The optional gender on the teacher and parent edit forms (docs/miscellaneous-specs/PEOPLE_LIST_FILTERS_SPEC.md,
// section 8). Male or Female, or left blank, which is stored as null and shows as "Not recorded". A student's
// gender stays required (StudentForm.tsx, createUserSchema.ts). Staff and parent genders are never counted:
// class head-counts and the dashboard chart read students only.

export const optionalGenderField = z
  .enum(["Male", "Female"] as const, { message: "Please select a gender." })
  .or(z.literal(""))
  .optional();

/** The form's value for a stored gender: anything but Male or Female is blank. */
export function genderFormValue(stored: unknown): "Male" | "Female" | "" {
  return stored === "Male" || stored === "Female" ? stored : "";
}

/** The value to save: blank becomes null. */
export function genderToStore(
  value: string | undefined,
): "Male" | "Female" | null {
  return value === "Male" || value === "Female" ? value : null;
}
