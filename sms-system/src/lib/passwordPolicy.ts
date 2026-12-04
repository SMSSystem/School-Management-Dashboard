// The one password rule for every place a person chooses a password: Create Account (createUserSchema.ts),
// the first-sign-in Set a new password page, and the forgot-password change page.
//
// This is a client-side check only. Firebase's own server-side password policy may not be available on the
// Spark plan (unverified); a NIST-style rule (length over complexity, breached-password check) is a BACKLOG item.

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 64;

export const PASSWORD_HINT =
  "At least 8 characters, with an uppercase letter, a lowercase letter, and a number.";

/** The first thing wrong with a password, or null when it meets the rule. An empty value gets the length message. */
export function passwordProblem(value: string): string | null {
  if (value.length < PASSWORD_MIN)
    return `Password must be at least ${PASSWORD_MIN} characters.`;
  if (value.length > PASSWORD_MAX)
    return `Password must be ${PASSWORD_MAX} characters or less.`;
  if (!/[a-z]/.test(value))
    return "Password needs at least one lowercase letter.";
  if (!/[A-Z]/.test(value))
    return "Password needs at least one uppercase letter.";
  if (!/[0-9]/.test(value)) return "Password needs at least one number.";
  return null;
}
