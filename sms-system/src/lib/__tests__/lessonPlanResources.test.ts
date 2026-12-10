import { describe, expect, it } from "vitest";
import {
  LESSON_PLAN_FILE_LIMITS,
  fileEditChanged,
  fileEditFrom,
  planFileWrite,
  planFilesAfter,
  validatePlanFile,
  type AddedPlanFile,
} from "../lessonPlanFiles";
import {
  addLink,
  isLinked,
  linkHref,
  pickableFor,
  removeLink,
} from "../lessonPlanLinks";
import {
  dateWarnings,
  dateWarningText,
  minutesWarning,
  slotChoiceRows,
  slotLabel,
  type PlanTermDays,
} from "../lessonPlanDates";
import { duplicateFormFrom } from "../lessonPlanDuplicate";
import {
  emptyPlanForm,
  planBodyFields,
  planFormFrom,
  withFormDefaults,
} from "../lessonPlanForm";
import type {
  LessonPlanBodyDocument,
  LessonPlanDocument,
  LessonPlanFile,
} from "@/types/lessonPlans";

// Lesson plans LP3's pure rules (LESSON_PLANS_FEATURE_SPEC.md sections 3, 5, 7.2 and 7.4): files at the lesson-note
// limits, links to existing records, the homework assignment, timetable slots, and the date and timing warnings.

const saved: LessonPlanFile[] = [
  { id: "a", fileName: "a.pdf", mimeType: "application/pdf", size: 100 },
  { id: "b", fileName: "b.png", mimeType: "image/png", size: 200 },
];
const added: AddedPlanFile = {
  id: "c",
  fileName: "c.pdf",
  mimeType: "application/pdf",
  size: 300,
  dataUrl: "data:application/pdf;base64,AA==",
};

describe("a plan's files", () => {
  it("keep the lesson-note limits", () => {
    expect(LESSON_PLAN_FILE_LIMITS.maxFiles).toBe(12);
    expect(LESSON_PLAN_FILE_LIMITS.maxTotalBytes).toBe(15 * 1024 * 1024);
    const twelve = Array.from({ length: 12 }, () => ({ size: 1 }));
    expect(validatePlanFile(twelve, { size: 1 })).toMatch(/12/);
    expect(validatePlanFile([], { size: 1 })).toBeNull();
  });

  it("start unchanged, and say what a save writes and deletes", () => {
    const start = fileEditFrom(saved);
    expect(fileEditChanged(start)).toBe(false);
    const edit = { ...start, keptIds: ["b"], added: [added] };
    expect(fileEditChanged(edit)).toBe(true);
    expect(planFilesAfter(edit).map((f) => f.id)).toEqual(["b", "c"]);
    const write = planFileWrite(edit);
    expect(write.attachmentIds).toEqual(["b", "c"]);
    expect(write.deleteIds).toEqual(["a"]);
    expect(write.attachments[1]).toEqual({
      id: "c",
      fileName: "c.pdf",
      mimeType: "application/pdf",
      size: 300,
    });
  });
});

describe("links to existing records", () => {
  const note = {
    kind: "lessonNote" as const,
    id: "n1",
    title: "Fractions notes",
  };

  it("are added once, up to 20, and removed", () => {
    const one = addLink([], note);
    expect(one).toHaveLength(1);
    expect(addLink(one, note)).toBe(one);
    const full = Array.from({ length: 20 }, (_, i) => ({
      ...note,
      id: `n${i + 10}`,
    }));
    expect(addLink(full, note)).toBe(full);
    expect(isLinked(one, note)).toBe(true);
    expect(removeLink(one, note)).toEqual([]);
  });

  it("open an assignment's page, or the list for the other kinds", () => {
    expect(linkHref("assignment", "x")).toBe("/dashboard/list/assignments/x");
    expect(linkHref("exam", "e")).toBe("/dashboard/list/exams");
    expect(linkHref("lessonNote", "n")).toBe("/dashboard/list/lesson-notes");
    expect(linkHref("rubric", "r")).toBe("/dashboard/list/rubrics");
  });

  it("offer the records for the plan's subject and classes, by title", () => {
    const records = [
      { id: "1", title: "Fractions", subjectIds: ["s1"], classIds: ["c1"] },
      { id: "2", title: "Decimals", subjectIds: ["s2"], classIds: ["c1"] },
      { id: "3", title: "Rubric", subjectIds: [], classIds: [] },
      { id: "4", title: "Other class", subjectIds: ["s1"], classIds: ["c9"] },
    ];
    const scope = { subjectId: "s1", classIds: ["c1"] };
    expect(pickableFor(records, scope, "").map((r) => r.id)).toEqual([
      "1",
      "3",
    ]);
    expect(pickableFor(records, scope, "rub").map((r) => r.id)).toEqual(["3"]);
  });
});

describe("the homework assignment, links and slots in the form", () => {
  it("round-trip through the plan and body", () => {
    const values = {
      ...emptyPlanForm(),
      homework: "Worksheet",
      homeworkAssignment: { id: "a1", title: "Fractions worksheet" },
      linked: [{ kind: "exam" as const, id: "e1", title: "Unit test" }],
      slotIds: ["s1"],
    };
    const body = planBodyFields(values);
    expect(body.homework).toEqual({
      text: "Worksheet",
      assignmentId: "a1",
      assignmentTitle: "Fractions worksheet",
    });
    expect(body.linked).toEqual(values.linked);
    const back = planFormFrom(
      {
        slotIds: ["s1"],
        classIds: [],
        lessonDates: [],
      } as unknown as LessonPlanDocument,
      body as LessonPlanBodyDocument,
    );
    expect(back.homeworkAssignment).toEqual(values.homeworkAssignment);
    expect(back.slotIds).toEqual(["s1"]);
    expect(planBodyFields(emptyPlanForm()).homework).toEqual({ text: "" });
  });

  it("drop the slots, dates and homework assignment on a copy, but keep the links", () => {
    const body = {
      ...planBodyFields(emptyPlanForm()),
      homework: { text: "Worksheet", assignmentId: "a1", assignmentTitle: "A" },
      linked: [{ kind: "rubric" as const, id: "r", title: "R" }],
    } as LessonPlanBodyDocument;
    const copy = duplicateFormFrom(
      {
        slotIds: ["s1"],
        classIds: [],
        lessonDates: ["2026-09-14"],
      } as unknown as LessonPlanDocument,
      body,
    );
    expect(copy.slotIds).toEqual([]);
    expect(copy.lessonDates).toEqual([""]);
    expect(copy.homework).toBe("Worksheet");
    expect(copy.homeworkAssignment).toBeNull();
    expect(copy.linked).toHaveLength(1);
  });

  it("fills fields an older tab draft lacks", () => {
    const old = { title: "Kept" } as never;
    expect(withFormDefaults(old)).toMatchObject({
      title: "Kept",
      linked: [],
      slotIds: [],
    });
  });
});

describe("date and timing warnings", () => {
  // Mon–Fri, 7 Sep to 18 Dec 2026, with a mid-term break.
  const term: PlanTermDays = {
    start: "2026-09-07",
    end: "2026-12-18",
    schoolWeekDays: [1, 2, 3, 4, 5],
    nonSchool: [
      { start: "2026-10-19", end: "2026-10-23", reason: "Mid-term break" },
    ],
  };
  // A custom time block that meets Tuesdays and Thursdays only.
  const block: PlanTermDays = {
    ...term,
    schoolWeekDays: [2, 4],
    nonSchool: [],
  };
  const mondaySlot = { days: ["mon" as const], duration: 45 };

  it("say when a date is outside the term, on a day off, or on a break", () => {
    expect(dateWarnings("2026-09-14", term, [])).toEqual([]);
    expect(dateWarnings("2027-01-04", term, [])).toEqual([{ kind: "outside" }]);
    expect(dateWarnings("2026-09-12", term, [])).toEqual([
      { kind: "notMeeting" },
    ]);
    expect(dateWarnings("2026-10-20", term, [])).toEqual([
      {
        kind: "nonSchool",
        range: expect.objectContaining({ reason: "Mid-term break" }),
      },
    ]);
  });

  it("follow a time block's own days, and the chosen slots", () => {
    expect(dateWarnings("2026-09-14", block, [])).toEqual([
      { kind: "notMeeting" },
    ]);
    expect(dateWarnings("2026-09-15", block, [])).toEqual([]);
    expect(dateWarnings("2026-09-15", term, [mondaySlot])).toEqual([
      { kind: "notSlotDay" },
    ]);
    expect(dateWarnings("2026-09-14", undefined, [mondaySlot])).toEqual([]);
  });

  it("read as words, by the school's calendar", () => {
    expect(dateWarningText({ kind: "outside" }, "Time block")).toBe(
      "This date is outside the chosen time block.",
    );
    const heroes = {
      start: "2026-10-19",
      end: "2026-10-19",
      reason: "National Heroes' Day",
      kind: "public" as const,
    };
    expect(dateWarningText({ kind: "nonSchool", range: heroes }, "Term")).toBe(
      "Not a school day. Public holiday: National Heroes' Day.",
    );
    expect(
      dateWarningText(
        {
          kind: "nonSchool",
          range: { ...heroes, reason: "", kind: "closure" },
        },
        "Term",
      ),
    ).toBe("Not a school day. School closed.");
  });

  it("compare the activities' minutes with the slot", () => {
    expect(minutesWarning(50, [mondaySlot])).toMatch(/50 minutes.*45 minutes/);
    expect(minutesWarning(40, [mondaySlot])).toBeNull();
    expect(minutesWarning(50, [])).toBeNull();
  });

  it("label a slot as the editor lists it", () => {
    expect(
      slotLabel({
        days: ["mon", "wed"],
        startTime: "09:00",
        duration: 45,
        className: "5A",
      }),
    ).toBe("Mon, Wed 09:00–09:45 · 5A");
    expect(slotLabel({ days: ["fri"], startTime: "11:30", duration: 60 })).toBe(
      "Fri 11:30–12:30",
    );
  });

  it("keep a chosen slot the timetable no longer offers, so it can be unticked", () => {
    const rows = slotChoiceRows(
      [{ id: "a", label: "Mon 09:00–09:45 · 5A" }],
      ["a", "gone", "unknown"],
      { gone: "Tue 10:00–10:45 · 5B" },
    );
    expect(rows).toEqual([
      { id: "a", label: "Mon 09:00–09:45 · 5A", missing: false },
      { id: "gone", label: "Tue 10:00–10:45 · 5B", missing: true },
      { id: "unknown", label: "Timetable slot", missing: true },
    ]);
    expect(slotChoiceRows([], [], {})).toEqual([]);
  });
});
