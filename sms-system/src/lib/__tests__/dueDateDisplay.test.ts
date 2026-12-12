import { describe, expect, it } from "vitest";

// SUBMISSION_FILES_SPEC.md section 7.5: since PR B1 an assignment's dueDateTimestamp is 23:59:59 in Jamaica, which is
// 04:59:59 UTC the next day, so formatting it in the device's own time zone shows the wrong day outside Jamaica.
// Screens show the due day from the dueDate string instead (formatDueDate in assignmentDetailLogic.ts). This reads
// every source file as text and fails if one turns dueDateTimestamp into a Date to show it.

const files = import.meta.glob(["../../**/*.{ts,tsx}", "!../../**/__tests__/**"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

describe("due-date display (section 7.5)", () => {
  it("reads every source file", () => {
    expect(Object.keys(files).length).toBeGreaterThan(200);
  });

  it("never formats dueDateTimestamp in the device's time zone", () => {
    const offenders = Object.entries(files)
      .filter(([, text]) => /dueDateTimestamp\??\.(toDate|toLocale\w*)\s*\(/.test(text))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});
