// Guards on the holiday manager's screen (PUBLIC_HOLIDAYS_SPEC.md 7.4) that a unit test of the logic can't see.
import { describe, expect, it } from "vitest";
import sectionSrc from "../../scenes/(dashboard)/academic-calendar/NonSchoolDaysSection.tsx?raw";
import { flat } from "./sourceText";

describe("the holiday manager", () => {
  it("offers Refresh only once the list has loaded, so a failed read can't make it add every holiday again", () => {
    expect(flat(sectionSrc)).toContain(
      flat("disabled={refreshing || guard.checking || !daysQuery.isSuccess}"),
    );
  });
});
