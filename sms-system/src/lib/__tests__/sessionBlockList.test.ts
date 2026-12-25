import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase", () => ({ db: {} }));

import {
  bannerChanges,
  bannerHeading,
  bannerRowText,
  changeText,
  leftoverReason,
  listOrder,
  savedCheckDate,
} from "@/lib/sessions/blockList";
import { registerLink, registerStartWeek } from "@/lib/sessions/registerLink";
import { toISO } from "@/lib/generalAttendanceLogic";
import { sessionChangeAuditDetail } from "@/lib/sessionChangeAudit";
import { listRows } from "@/scenes/(dashboard)/academic-calendar/sessionChangesListRows";
import type { SessionChange } from "@/lib/sessions";

// Home's TBD banner, the block's Session changes list and the register link (SESSION_CHANGES_SPEC.md SC5 and
// section 7, PR SC-D2).

const change = (over: Partial<SessionChange> = {}): SessionChange => ({
  id: "sc_s1_c1_2026-12-01",
  subjectId: "s1",
  classId: "c1",
  termId: "t1",
  kind: "postponed",
  originalDate: "2026-12-01",
  newDate: null,
  reason: "Trip",
  ...over,
});
const subjects = [
  {
    id: "s1",
    name: "Maths",
    classScope: "class" as const,
    classIds: ["c1", "c2"],
  },
  { id: "s2", name: "Art", classScope: "institution" as const, classIds: [] },
];
const classes = [
  { id: "c1", name: "1A", termId: "t1" },
  { id: "c2", name: "1B", termId: "t2" },
];

describe("leftoverReason", () => {
  it("names why a change no longer applies, and null while it does", () => {
    expect(leftoverReason(change(), subjects, classes)).toBeNull();
    expect(
      leftoverReason(change({ subjectId: "gone" }), subjects, classes),
    ).toBe("subject-gone");
    expect(leftoverReason(change({ classId: "gone" }), subjects, classes)).toBe(
      "class-gone",
    );
    expect(leftoverReason(change({ classId: "c2" }), subjects, classes)).toBe(
      "class-moved",
    );
    const unlinked = [{ ...subjects[0], classIds: ["c2"] }];
    expect(leftoverReason(change(), unlinked, classes)).toBe("class-unlinked");
  });

  it("treats a school-wide subject, or one without class fields, as covering every class", () => {
    expect(
      leftoverReason(change({ subjectId: "s2" }), subjects, classes),
    ).toBeNull();
    expect(
      leftoverReason(change(), [{ id: "s1", name: "Maths" }], classes),
    ).toBeNull();
  });
});

describe("list order and words", () => {
  it("puts TBD first, then by date", () => {
    const a = change({ id: "a", newDate: "2027-01-05" });
    const b = change({
      id: "b",
      originalDate: "2026-11-01",
      kind: "cancelled",
    });
    const c = change({ id: "c", originalDate: "2026-12-10" });
    const d = change({
      id: "d",
      kind: "added",
      originalDate: undefined,
      newDate: "2026-10-20",
    });
    expect(listOrder([a, b, c, d]).map((x) => x.id)).toEqual([
      "c",
      "d",
      "b",
      "a",
    ]);
  });

  it("says what happened to the session", () => {
    expect(changeText(change())).toBe("1 Dec 2026: Postponed · new date TBD");
    expect(changeText(change({ newDate: "2027-01-12" }))).toBe(
      "1 Dec 2026: Postponed · moved to 12 Jan 2027",
    );
    expect(changeText(change({ kind: "cancelled" }))).toBe(
      "1 Dec 2026: Cancelled",
    );
    expect(
      changeText(
        change({
          kind: "added",
          originalDate: undefined,
          newDate: "2026-12-03",
        }),
      ),
    ).toBe("Added on 3 Dec 2026");
  });

  it("checks the original date's register for postponed and cancelled changes only", () => {
    expect(savedCheckDate(change())).toBe("2026-12-01");
    expect(
      savedCheckDate(
        change({
          kind: "added",
          originalDate: undefined,
          newDate: "2026-12-03",
        }),
      ),
    ).toBeNull();
  });

  it("builds rows with names, the saved flag and the leftover reason", () => {
    const rows = listRows(
      [
        change({ createdByName: "Ms Lee" } as Partial<SessionChange>),
        change({ id: "x", classId: "c2" }),
      ],
      subjects,
      classes,
      ["x"],
    );
    expect(
      rows.map((r) => [
        r.subjectName,
        r.className,
        r.by,
        r.savedAfter,
        r.leftover,
      ]),
    ).toEqual([
      ["Maths", "1A", "Ms Lee", false, null],
      ["Maths", "1B", null, true, "Its class moved to another term."],
    ]);
  });

  it("marks nothing as a leftover while the subjects or classes are loading", () => {
    const rows = listRows([change({ subjectId: "gone" })], [], [], [], false);
    expect(rows[0].leftover).toBeNull();
    expect(rows[0].subjectName).toBe("…");
  });
});

describe("Home's TBD banner", () => {
  it("keeps TBD sessions that still apply, oldest first", () => {
    const kept = bannerChanges(
      [
        change({ id: "late", originalDate: "2026-12-09" }),
        change({ id: "moved", newDate: "2027-01-05" }),
        change({ id: "cancelled", kind: "cancelled" }),
        change({ id: "leftover", classId: "c2" }),
        change({ id: "early", originalDate: "2026-10-05" }),
      ],
      subjects,
      classes,
      ["t1"],
    );
    expect(kept.map((c) => c.id)).toEqual(["early", "late"]);
  });

  it("drops a teacher's sessions of subjects not given (their own only)", () => {
    expect(bannerChanges([change()], [subjects[1]], classes, ["t1"])).toEqual(
      [],
    );
  });

  it("keeps only terms the register can open now, so nothing shows between terms", () => {
    expect(bannerChanges([change()], subjects, classes, ["t1"])).toHaveLength(
      1,
    );
    expect(bannerChanges([change()], subjects, classes, ["t9"])).toEqual([]);
    expect(bannerChanges([change()], subjects, classes, [])).toEqual([]);
  });

  it("words the heading and each link", () => {
    expect(bannerHeading(1)).toBe("1 session is waiting for a new date");
    expect(bannerHeading(7)).toBe("7 sessions are waiting for a new date");
    expect(bannerRowText(change(), subjects, classes)).toBe(
      "Maths · 1A · postponed from 1 Dec 2026",
    );
  });
});

describe("register link", () => {
  it("opens the Subject Register at the subject, class, block and week", () => {
    expect(
      registerLink({
        subjectId: "s1",
        classId: "c1",
        termId: "t1",
        date: "2026-12-01",
      }),
    ).toBe(
      "/dashboard/attendance/subject?subject=s1&class=c1&block=t1&week=2026-12-01",
    );
    expect(
      registerLink({
        subjectId: "s 1",
        classId: "c1",
        termId: "t1",
        date: "bad",
      }),
    ).toBe("/dashboard/attendance/subject?subject=s+1&class=c1&block=t1");
  });

  it("starts on the link's week, never later than this week", () => {
    const now = new Date("2026-12-24T12:00:00Z"); // a Thursday
    expect(toISO(registerStartWeek("2026-12-02", now))).toBe("2026-11-30");
    expect(toISO(registerStartWeek("2027-01-12", now))).toBe("2026-12-21");
    expect(toISO(registerStartWeek(null, now))).toBe("2026-12-21");
    expect(toISO(registerStartWeek("nope", now))).toBe("2026-12-21");
  });
});

describe("the leftover delete's Audit Log detail", () => {
  it("says the change was deleted and why", () => {
    expect(
      sessionChangeAuditDetail(
        "Maths",
        { before: change({ kind: "cancelled" }), after: null },
        "Its class moved to another term.",
      ),
    ).toBe(
      "Maths: 1 Dec 2026 cancelled. Deleted: its class moved to another term.",
    );
    expect(
      sessionChangeAuditDetail("Maths", {
        before: change({ kind: "cancelled" }),
        after: null,
      }),
    ).toBe("Maths: 1 Dec 2026 cancelled undone.");
  });
});
