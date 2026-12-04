import type { RegistrationDirectoryEntry } from "@/types/registration";

// Each institution's forgot-password switch lives on its public registration_directory entry, which the sign-in page
// already loads, so checking it costs no read. Closed unless set to true (decision D7).
export function isForgotPasswordOpen(
  entry:
    | Pick<RegistrationDirectoryEntry, "forgotPasswordOpen">
    | null
    | undefined,
): boolean {
  return entry?.forgotPasswordOpen === true;
}
