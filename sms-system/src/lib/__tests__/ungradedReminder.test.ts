import { describe, expect, it } from "vitest";
import {
  REMINDER_START_MS,
  WARNING_START_MS,
  inReminderWindow,
  isUngraded,
  reminderStage,
  termEndMs,
  ungradedBadgeText,
  ungradedBannerText,
  ungradedCountScope,
  ungradedFirst,
} from "@/lib/ungradedReminder";
import bannerRaw from "@/components/UngradedWorkBanner.tsx?raw";
import pageBannerRaw from "@/scenes/(dashboard)/list/assignments/[id]/AssignmentUngradedBanner.tsx?raw";
import countsRaw from "@/hooks/useUngradedCounts.ts?raw";
import listHookRaw from "@/hooks/useAssignmentUngraded.ts?raw";
import detailRaw from "@/scenes/(dashboard)/list/assignments/[id]/index.tsx?raw";
import listRaw from "@/scenes/(dashboard)/list/assignments/index.tsx?raw";
import { flat } from "./sourceText";

// The ungraded-work reminder (SUBMISSION_FILES_SPEC.md S28, section 8.1, PR E4a).

const DAY = 24 * 60 * 60 * 1000;
const END = Date.UTC(2027, 3, 1, 4, 59, 59); // 23:59:59 in Jamaica on 31 March 2027
const ts = (ms: number) => ({ toMillis: () => ms });

describe("the reminder's stages", () => {
  it("starts 14 days before the term's end and warns from 3 days before", () => {
    expect(REMINDER_START_MS).toBe(14 * DAY);
    expect(WARNING_START_MS).toBe(3 * DAY);
    expect(reminderStage(END, END - 15 * DAY)).toBeNull();
    expect(reminderStage(END, END - 14 * DAY)).toBe("info");
    expect(reminderStage(END, END - 4 * DAY)).toBe("info");
    expect(reminderStage(END, END - 3 * DAY)).toBe("warning");
    expect(reminderStage(END, END)).toBe("warning");
  });

  it("stops once the term has ended, and needs a term end", () => {
    expect(reminderStage(END, END + 1)).toBeNull();
    expect(reminderStage(undefined, END)).toBeNull();
    expect(reminderStage(Number.NaN, END)).toBeNull();
  });

  it("reads the assignment's termEndAt", () => {
    expect(termEndMs({ termEndAt: ts(END) })).toBe(END);
    expect(termEndMs({})).toBeNull();
    expect(termEndMs({ termEndAt: "2027-03-31" })).toBeNull();
    expect(termEndMs(null)).toBeNull();
    expect(inReminderWindow({ termEndAt: ts(END) }, END - DAY)).toBe(true);
    expect(inReminderWindow({ termEndAt: ts(END) }, END - 20 * DAY)).toBe(
      false,
    );
  });
});

describe("what counts as ungraded", () => {
  it("is submitted or late work, not graded or returned work", () => {
    expect(isUngraded("submitted")).toBe(true);
    expect(isUngraded("late")).toBe(true);
    expect(isUngraded("graded")).toBe(false);
    expect(isUngraded("returned")).toBe(false);
    expect(isUngraded(undefined)).toBe(false);
  });

  it("puts ungraded students first, keeping the order within each group", () => {
    const roster = [{ uid: "a" }, { uid: "b" }, { uid: "c" }, { uid: "d" }];
    const status: Record<string, string> = {
      b: "graded",
      c: "late",
      d: "submitted",
    };
    expect(
      ungradedFirst(roster, (uid) => status[uid]).map((s) => s.uid),
    ).toEqual(["c", "d", "a", "b"]);
    const none = [{ uid: "a" }];
    expect(ungradedFirst(none, () => "graded")).toBe(none);
  });
});

describe("who counts on the Assignments list", () => {
  it("counts nothing for people who don't grade, spectators included", () => {
    for (const role of ["spectator", "student", "parent", null]) {
      expect(ungradedCountScope(role, false)).toBe("none");
      expect(ungradedCountScope(role, true)).toBe("none");
    }
  });

  it("counts every assignment in the window for teachers, and only the page for admins until they filter", () => {
    expect(ungradedCountScope("regular_teacher", false)).toBe("all");
    expect(ungradedCountScope("senior_teacher", false)).toBe("all");
    expect(ungradedCountScope("institution_admin", false)).toBe("page");
    expect(ungradedCountScope("super_admin", false)).toBe("page");
    expect(ungradedCountScope("institution_admin", true)).toBe("all");
  });
});

describe("the words", () => {
  it("names the count and the term's end, and the removal date in the warning", () => {
    expect(ungradedBannerText(1, END, "info")).toEqual({
      heading: "Work still to grade",
      body: "1 piece of work is not graded. Term ends on March 31, 2027.",
    });
    expect(ungradedBannerText(3, END, "warning").body).toBe(
      "3 pieces of work are not graded. Term ends on March 31, 2027. Files will be removed on March 31, 2027.",
    );
    expect(ungradedBadgeText(2)).toBe("2 ungraded");
  });
});

describe("the reminder in the pages", () => {
  it("has no Dismiss button, and is a labelled region announced once", () => {
    expect(bannerRaw).not.toMatch(/onDismiss|onClose|<button|Dismiss</);
    expect(bannerRaw).toContain("aria-labelledby={headingId}");
    expect(bannerRaw).toContain('aria-live="polite"');
    expect(flat(bannerRaw)).toContain(
      flat("setAnnounced((said) => said || first);"),
    );
    expect(bannerRaw).toContain('aria-hidden="true"');
  });

  it("reads nothing on the assignment page: the banner works from the submissions already loaded", () => {
    expect(pageBannerRaw).not.toMatch(/firebase\/firestore|useUngradedCounts/);
    expect(pageBannerRaw).toContain("canEditAssignment(role)");
    expect(pageBannerRaw).toContain("headingLevel={3}");
  });

  it("counts with one cached count() per assignment, only inside the window", () => {
    expect(flat(countsRaw)).toContain(
      flat('where("status", "in", [...UNGRADED_STATUSES])'),
    );
    expect(countsRaw).toContain("getCountFromServer");
    expect(countsRaw).toContain("staleTime: COUNT_STALE_MS");
    expect(flat(listHookRaw)).toContain(
      flat("rows.filter((a) => inReminderWindow(a, nowMs))"),
    );
    expect(listHookRaw).toContain("ungradedCountScope(role, active)");
    expect(listHookRaw).toContain('ungradedCountScope(role, false) !== "none"');
    expect(flat(listHookRaw)).toContain(flat("const active = filterOn && inWindow.length > 0;"));
  });

  it("refreshes the counts after a grade and after a Return", () => {
    expect(detailRaw.match(/refreshUngradedCounts\(\);/g)).toHaveLength(2);
    expect(flat(detailRaw)).toContain(
      flat("ungradedFirst(roster, (uid) => submissionsByStudent[uid]?.status)"),
    );
  });

  it("shows the badge in the table and on phone cards, and pages through the filtered rows", () => {
    expect(
      listRaw.match(
        /<UngradedBadge count=\{ungraded\.counts\[item\.id\]\} \/>/g,
      ),
    ).toHaveLength(2);
    expect(listRaw).toContain("const paginatedData = pageOf(ungraded.shown);");
    expect(listRaw).toContain("total={ungraded.shown.length}");
    expect(listRaw).toContain("loading={loading || ungraded.countsLoading}");
  });
});
