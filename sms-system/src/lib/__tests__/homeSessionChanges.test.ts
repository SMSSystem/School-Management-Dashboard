import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  classDatesInRange,
  upcomingClasses,
  type DateRange,
  type SlotLite,
} from "../nextClass";
import { currentTermChanges, slotChanges } from "../sessions/slotChanges";
import type { SessionChange } from "../sessions";
import { todaysSubjectClasses } from "../offline/todaysRegisters";
import {
  CLASS_TERM_CLEAN_UP_FAILED,
  classTermWarning,
} from "../../components/forms/classTermChangeText";
import classFormRaw from "../../components/forms/ClassForm.tsx?raw";
import termChangeRaw from "../../components/forms/useClassTermChange.ts?raw";
import {
  ClassTermFailure,
  ClassTermWarning,
} from "../../components/forms/ClassTermNotice";
import homeHookRaw from "../../hooks/useHomeSessionChanges.ts?raw";
import scheduleHookRaw from "../../scenes/(dashboard)/schedule/useScheduleChanges.ts?raw";
import attendanceTermRaw from "../../hooks/useAttendanceTerm.ts?raw";
import classTermsRaw from "../../hooks/useClassTerms.ts?raw";
import dataRaw from "../sessionChangesData.ts?raw";
import { flat } from "./sourceText";

// SC-C3b (SESSION_CHANGES_SPEC.md, section 7): Home's next class and month marks, the offline prefetch's pairs, and
// the class term change (SC29). The overdue count's cases are in overdueRegisterLogic.test.ts.

const SLOT: SlotLite = {
  id: "a",
  termId: "t1",
  subjectName: "Maths",
  subjectId: "sub1",
  classId: "c1",
  days: ["mon", "wed"],
  startTime: "09:00",
  duration: 60,
};
const TERMS: Record<string, DateRange> = {
  t1: { start: "2026-11-02", end: "2026-12-18" },
};
// Monday 23 November 2026, 07:00 (local).
const NOW = new Date(2026, 10, 23, 7, 0);

function change(over: Partial<SessionChange>): SessionChange {
  return {
    id: "x",
    subjectId: "sub1",
    classId: "c1",
    termId: "t1",
    kind: "postponed",
    newDate: null,
    reason: "Trip",
    ...over,
  };
}

const laid = (changes: SessionChange[], slots = [SLOT]) =>
  slotChanges(slots, changes, "2026-11-01", "2027-01-31");
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const next = (changes: SessionChange[], slots = [SLOT]) =>
  upcomingClasses(slots, TERMS, [], NOW, 4, 14, laid(changes, slots)).map(
    (c) =>
      `${iso(c.start)} ${c.start.getHours()}:${String(c.start.getMinutes()).padStart(2, "0")}`,
  );

describe("Home's next class with session changes", () => {
  it("drops a cancelled lesson and shows a moved one on its new date with the slot's time", () => {
    expect(next([])).toEqual([
      "2026-11-23 9:00",
      "2026-11-25 9:00",
      "2026-11-30 9:00",
      "2026-12-02 9:00",
    ]);
    expect(
      next([
        change({ id: "c", kind: "cancelled", originalDate: "2026-11-23" }),
        change({ id: "m", originalDate: "2026-11-25", newDate: "2026-11-28" }),
      ]),
    ).toEqual([
      "2026-11-28 9:00",
      "2026-11-30 9:00",
      "2026-12-02 9:00",
      "2026-12-07 9:00",
    ]);
  });

  it("gives an added session its own time", () => {
    const added = change({
      id: "n",
      kind: "added",
      newDate: "2026-11-24",
      startTime: "14:30",
      duration: 45,
    });
    expect(next([added])[1]).toBe("2026-11-24 14:30");
  });

  it("leaves slots without subject and class ids as they were", () => {
    const old: SlotLite = { ...SLOT, subjectId: undefined, classId: undefined };
    const cancelled = change({ kind: "cancelled", originalDate: "2026-11-23" });
    expect(next([cancelled], [old])[0]).toBe("2026-11-23 9:00");
  });
});

describe("Home's month marks with session changes", () => {
  it("unmarks a taken-away day and marks a moved day, past the term's end too", () => {
    const changes = [
      change({ id: "c", kind: "cancelled", originalDate: "2026-11-23" }),
      change({ id: "m", originalDate: "2026-11-25", newDate: "2027-01-06" }),
    ];
    const days = classDatesInRange(
      [SLOT],
      TERMS,
      [],
      "2026-11-02",
      "2027-01-06",
      laid(changes),
    );
    expect(days.has("2026-11-23")).toBe(false);
    expect(days.has("2026-11-25")).toBe(false);
    expect(days.has("2026-11-30")).toBe(true);
    expect(days.has("2027-01-06")).toBe(true);
  });
});

describe("the offline prefetch's pairs", () => {
  const subject = {
    id: "sub1",
    classScope: "class",
    frequency: "weekly",
    sessionDayOfWeek: [2],
    classIds: ["c1", "c2"],
  };
  it("adds a pair moved or added to today for the teacher's own subjects, once", () => {
    const moved = [
      change({ originalDate: "2026-11-24", newDate: "2026-11-23" }),
      change({ id: "y", kind: "added", classId: "c1", newDate: "2026-11-23" }),
      change({ id: "z", subjectId: "other", newDate: "2026-11-23" }),
      change({ id: "w", classId: "c9", newDate: "2026-11-23" }),
    ];
    expect(
      todaysSubjectClasses(
        [subject] as unknown as Parameters<typeof todaysSubjectClasses>[0],
        "2026-11-23",
        moved,
      ),
    ).toEqual([{ subjectId: "sub1", classId: "c1" }]);
  });
});

describe("a class moved to another term (SC29)", () => {
  it("words the warning and the failure plainly", () => {
    expect(classTermWarning(1)).toBe(
      "This class has 1 session change in its old term; saving deletes them.",
    );
    expect(classTermWarning(3)).toContain("3 session changes");
    expect(CLASS_TERM_CLEAN_UP_FAILED).toContain("Save again");
  });

  it("deletes the old term's docs only after the class is saved, read afresh", () => {
    const form = flat(classFormRaw);
    const save = form.indexOf(flat("await updateDoc("));
    const clean = form.indexOf(flat("termChange.cleanUp(formData.termId"));
    expect(save).toBeGreaterThan(-1);
    expect(clean).toBeGreaterThan(save);
    const hook = flat(termChangeRaw);
    expect(hook).toContain(
      flat("const { refs } = await classTermSessionDocs("),
    );
    expect(hook).toContain(flat("await deleteSessionDocs(refs);"));
  });

  it("keeps only the old term's docs, subject ends included, and counts only the changes", () => {
    const data = flat(dataRaw);
    expect(data).toContain(
      flat("snap.docs.filter((d) => d.data().termId === termId)"),
    );
    expect(data).toContain(
      flat('inTerm.filter((d) => d.data().kind !== "end").length'),
    );
  });

  it("shows the warning as a status line under Term, and a failed clean-up as an alert", () => {
    const warning = renderToStaticMarkup(
      createElement(ClassTermWarning, { warning: classTermWarning(2) }),
    );
    expect(warning).toContain('role="status"');
    expect(warning).toContain("2 session changes");
    expect(
      renderToStaticMarkup(createElement(ClassTermWarning, { warning: null })),
    ).toBe("");
    const failure = renderToStaticMarkup(
      createElement(ClassTermFailure, { failed: true }),
    );
    expect(failure).toContain('role="alert"');
    expect(failure).toContain("Save again");
    expect(
      renderToStaticMarkup(createElement(ClassTermFailure, { failed: false })),
    ).toBe("");
    expect(flat(classFormRaw)).toContain(
      flat("<ClassTermWarning warning={termChange.warning} />"),
    );
  });
});

describe("only the changes of each class's current term (SC29 leftovers)", () => {
  const terms: Record<string, string | null> = { c1: "t2", gone: null };
  const termOf = (classId: string) =>
    classId in terms ? terms[classId] : undefined;

  it("drops another term's and a deleted class's changes, and keeps the rest while a class loads", () => {
    const kept = currentTermChanges(
      [
        change({ id: "a", classId: "c1", termId: "t2" }),
        change({ id: "b", classId: "c1", termId: "t1" }),
        change({ id: "c", classId: "gone", termId: "t2" }),
        change({ id: "d", classId: "loading", termId: "t1" }),
      ],
      termOf,
    );
    expect(kept.map((c) => c.id)).toEqual(["a", "d"]);
  });

  it("asks for the terms of the classes with changes only, on Home and the Schedule", () => {
    expect(flat(homeHookRaw)).toContain(
      flat("useShownChanges(read, Object.keys(termRanges))"),
    );
    expect(flat(scheduleHookRaw)).toContain(
      flat("useShownChanges(read, termIds)"),
    );
    const shared = flat(classTermsRaw);
    expect(shared).toContain(flat("inTerms.map((c) => c.classId)"));
    expect(shared).toContain(flat("useClassTerms(changedClasses)"));
    expect(shared).toContain(flat("currentTermChanges(inTerms, termOf)"));
  });

  it("shares the class read with the attendance term", () => {
    expect(flat(attendanceTermRaw)).toContain(
      flat("queryKey: classTermKey(institutionId, classId!)"),
    );
    expect(flat(attendanceTermRaw)).toContain(flat("fetchClassTermId("));
    expect(flat(classTermsRaw)).toContain(
      flat('return ["class", institutionId, classId] as const;'),
    );
    expect(flat(termChangeRaw)).toContain(
      flat("queryKey: classTermKey(institutionId, classId)"),
    );
  });
});
