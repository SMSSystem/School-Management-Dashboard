import type { ChangeEvent } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { formatPhone } from "@/lib/phone";
import { capitalizeWords } from "@/lib/registrationFormLogic";

// What the registration form's field groups share: the field styling and the two wrappers that transform what is
// typed.

// The colours are the signed-out pages' tokens (src/public-theme.css), so the form follows the light or dark theme
// with the rest of the sign-in pages. No dark: classes: the tokens change value under .dark.
export const inputClass =
  "rounded-md border border-field-line bg-field-raised px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-focus";
export const labelClass = "flex flex-col gap-1.5 text-sm font-medium text-ink-soft";

// Wraps a react-hook-form registration so the field's value is auto-
// capitalized live as the visitor types — the same live-transform pattern
// AdminCreateUserForm.tsx already uses for its phone field (formatPhone).
export function withAutoCapitalize(reg: UseFormRegisterReturn) {
  const { onChange, ...rest } = reg;
  return {
    ...rest,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      event.target.value = capitalizeWords(event.target.value);
      return onChange(event);
    },
  };
}

// Same live-transform pattern for phone fields: the visitor's number is masked
// as they type, so what is stored matches what the dashboard forms produce.
// (No blur canonicalisation here: a public visitor has no institution context
// to corroborate a bare number against.)
export function withPhoneFormat(reg: UseFormRegisterReturn) {
  const { onChange, ...rest } = reg;
  return {
    ...rest,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      event.target.value = formatPhone(event.target.value);
      return onChange(event);
    },
  };
}
