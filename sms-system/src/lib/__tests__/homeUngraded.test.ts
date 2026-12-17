import { describe, expect, it } from "vitest";
import {
  endingTerms,
  homeBannerText,
  topAssignments,
  UNGRADED_LIST_URL,
} from "@/lib/ungradedReminder";
import homeHookRaw from "@/hooks/useHomeUngraded.ts?raw";
import countsRaw from "@/hooks/useUngradedCounts.ts?raw";
import reminderRaw from "@/components/HomeUngradedReminder.tsx?raw";
import listHookRaw from "@/hooks/useAssignmentUngraded.ts?raw";
import listRaw from "@/scenes/(dashboard)/list/assignments/index.tsx?raw";
import teacherHomeRaw from "@/scenes/(dashboard)/regular-teacher/index.tsx?raw";
import seniorHomeRaw from "@/scenes/(dashboard)/senior-teacher/index.tsx?raw";
import adminHomeRaw from "@/scenes/(dashboard)/admin/index.tsx?raw";
import superAdminHomeRaw from "@/scenes/(dashboard)/super-admin/index.tsx?raw";
import indexes from "../../../firestore.indexes.json";
import { flat } from "./sourceText";

// The ungraded-work reminder on Home (SUBMISSION_FILES_SPEC.md S28, section 8.1, PR E4b).

const DAY = 24 * 60 * 60 * 1000;
// 31 March 2027 ends at 23:59:59 in Jamaica (UTC-5), 04:59:59 UTC on 1 April.
const END = Date.UTC(2027, 3, 1, 4, 59, 59);
const term = (id: string, endDate: string, name = `Term ${id}`) => ({
  id,
  name,
  endDate,
});

describe("which terms are ending", () => {
  it("takes terms in their last 14 days, warning from 3, soonest first", () => {
    const terms = [
      term("a", "2027-03-31"),
      term("b", "2027-03-20"),
      term("c", "2027-06-30"),
    ];
    const now = END - 5 * DAY;
    const out = endingTerms(terms, now);
    expect(out.map((t) => [t.id, t.stage])).toEqual([["a", "info"]]);
    expect(out[0].endMs).toBe(END);
    expect(endingTerms(terms, END - 2 * DAY).map((t) => t.stage)).toEqual([
      "warning",
    ]);
    expect(endingTerms(terms, END - 15 * DAY).map((t) => t.id)).toEqual(["b"]);
    expect(endingTerms(terms, END + 1)).toEqual([]);
  });

  it("lists every ending term, and skips terms without a proper end date", () => {
    const terms = [
      term("a", "2027-03-31"),
      term("b", "2027-03-30"),
      { id: "x", name: "X" },
      term("y", "soon"),
    ];
    expect(endingTerms(terms, END - 3 * DAY).map((t) => t.id)).toEqual([
      "b",
      "a",
    ]);
    expect(endingTerms(undefined, END)).toEqual([]);
  });
});

describe("the Home banner's words", () => {
  const info = { id: "a", name: "Term 2", endMs: END, stage: "info" as const };
  const warning = { ...info, stage: "warning" as const };

  it("counts work and assignments for teachers", () => {
    expect(homeBannerText(5, 2, info)).toEqual({
      heading: "Work still to grade in Term 2",
      body: "5 pieces of work in 2 assignments are not graded. Term 2 ends on March 31, 2027.",
    });
    expect(homeBannerText(1, 1, info).body).toBe(
      "1 piece of work in 1 assignment is not graded. Term 2 ends on March 31, 2027.",
    );
  });

  it("says 'this term' when the term has no name", () => {
    const unnamed = endingTerms(
      [{ id: "u", endDate: "2027-03-31" }],
      END - 2 * DAY,
    )[0];
    expect(unnamed.name).toBe("");
    expect(homeBannerText(2, null, unnamed).heading).toBe(
      "Grade before this term ends",
    );
    expect(homeBannerText(2, null, { ...unnamed, stage: "info" })).toEqual({
      heading: "Work still to grade this term",
      body: "2 pieces of work are not graded. The term ends on March 31, 2027.",
    });
  });

  it("counts only work for admins, and warns of the removal date", () => {
    expect(homeBannerText(12, null, warning)).toEqual({
      heading: "Grade before Term 2 ends",
      body: "12 pieces of work are not graded. Term 2 ends on March 31, 2027. Files will be removed on March 31, 2027.",
    });
  });

  it("links the most ungraded assignments first, at most five", () => {
    const list = ["a", "b", "c", "d", "e", "f", "g"].map((id) => ({
      id,
      title: id.toUpperCase(),
    }));
    const counts = { a: 1, b: 4, c: 2, d: 4, e: 0, f: 3, g: 1 };
    expect(topAssignments(list, counts, 5).map((a) => a.id)).toEqual([
      "b",
      "d",
      "f",
      "c",
      "a",
    ]);
    expect(UNGRADED_LIST_URL).toBe("/dashboard/list/assignments?ungraded=1");
  });
});

describe("the Home reminder's reads", () => {
  it("reads nothing unless a term is ending, and never for spectators or a super_admin", () => {
    expect(flat(homeHookRaw)).toContain(
      flat("const ending = live ? endingTerms(terms, nowMs) : [];"),
    );
    expect(homeHookRaw).toContain('institutionId !== "*"');
    expect(homeHookRaw).toContain(
      'if (role === "institution_admin") return "admin";',
    );
    expect(homeHookRaw).not.toContain('spectator"');
    expect(homeHookRaw).toContain("staleTime: COUNT_STALE_MS");
  });

  it("leaves drafts out, since they have no submissions to count", () => {
    expect(flat(homeHookRaw)).toContain(
      flat('if (d.data().status === "published")'),
    );
  });

  it("lists a teacher's assignments with equality filters only", () => {
    expect(homeHookRaw).not.toMatch(
      /where\([^)]*"(<|<=|>|>=|!=|not-in|array-contains)"/,
    );
    expect(flat(homeHookRaw)).toContain(flat('where("termId", "==", termId)'));
  });

  it("counts the school with one collection-group count per term for students' and groups' work, on indexes that exist", () => {
    expect(flat(homeHookRaw)).toContain(
      flat("collectionGroup(db, collectionId)"),
    );
    expect(flat(homeHookRaw)).toContain(flat('count("submissions")'));
    // A failed group count (an index still building) counts no groups, never hiding the students' count.
    expect(flat(homeHookRaw)).toContain(
      flat('count("groupSubmissions").catch((err) => {'),
    );
    expect(flat(homeHookRaw)).toContain(
      flat(
        'console.warn("Group submissions count failed; counting none", err); return 0;',
      ),
    );
    expect(flat(homeHookRaw)).toContain(
      flat('where("institutionId", "==", institutionId)'),
    );
    for (const group of ["submissions", "groupSubmissions"]) {
      const index = indexes.indexes.find(
        (i) =>
          i.collectionGroup === group &&
          i.queryScope === "COLLECTION_GROUP" &&
          i.fields.map((f) => f.fieldPath).join(",") ===
            "institutionId,termId,status",
      );
      expect(index).toBeDefined();
    }
  });

  it("is refreshed with the list's counts after a grade or a Return", () => {
    expect(flat(countsRaw)).toContain(
      flat(
        "client.invalidateQueries({ queryKey: [UNGRADED_SCHOOL_COUNT_ROOT] });",
      ),
    );
  });
});

describe("the Home reminder in the pages", () => {
  it("sits at the top of the teacher, senior teacher and admin Home, not the super_admin's", () => {
    for (const page of [teacherHomeRaw, seniorHomeRaw, adminHomeRaw]) {
      expect(page).toContain("<HomeUngradedReminder />");
    }
    expect(superAdminHomeRaw).not.toContain("HomeUngradedReminder");
    expect(adminHomeRaw.indexOf("<HomeUngradedReminder />")).toBeLessThan(
      adminHomeRaw.indexOf("<MetricCardsRow"),
    );
  });

  it("has no Dismiss button, and links to the list filtered", () => {
    expect(reminderRaw).not.toMatch(/onDismiss|onClose|<button/);
    expect(reminderRaw).toContain("UNGRADED_LIST_URL");
    expect(listRaw).toContain(
      'initialFilterOn: searchParams.get("ungraded") === "1"',
    );
    expect(listHookRaw).toContain("useState(initialFilterOn)");
  });
});
