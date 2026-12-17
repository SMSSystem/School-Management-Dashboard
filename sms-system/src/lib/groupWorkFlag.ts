// The Group assignment option on the assignment form (GROUP_WORK_SPEC.md section 8, PR W2b1) stays hidden until PR W3
// adds grading (owner, 2026-12-16). VITE_GROUP_ASSIGNMENTS="true" shows it: set on a local preview build for browser
// checks, never on Vercel. W3 removes the switch.

/** Whether the assignment form offers Group assignment. */
export function groupAssignmentsEnabled(): boolean {
  return import.meta.env.VITE_GROUP_ASSIGNMENTS === "true";
}
