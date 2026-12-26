import { describe, expect, it } from "vitest";
import {
  classesForSubject,
  classesInTerm,
  keepSaved,
  linkScope,
  startingChoice,
  subjectCoversClass,
  subjectIsWholeInstitution,
  subjectsForClassId,
  subjectsInClasses,
  termsForClass,
} from "../scopeLinking";

// The rules every linked Term / Subject / Class dropdown group follows (lib/scopeLinking.ts).

const ids = (list: { id: string }[]) => list.map((x) => x.id);

// Academic years Y1 (terms t1, t2) and Y2 (term t3); a term made on the Terms page has no year (tx).
const terms = [
  { id: "t1", academicYearId: "Y1" },
  { id: "t2", academicYearId: "Y1" },
  { id: "t3", academicYearId: "Y2" },
  { id: "tx" },
];
// 7A and 7B were made under term 1, 8A under term 2, 9A under next year's term 3.
const classes = [
  { id: "7A", termId: "t1" },
  { id: "7B", termId: "t1" },
  { id: "8A", termId: "t2" },
  { id: "9A", termId: "t3" },
];
const subjects = [
  { id: "pe", classScope: "institution", classIds: [] },
  { id: "maths", classScope: "class", classIds: ["7A", "8A"] },
  { id: "art", classScope: "class", classIds: ["7B"] },
  { id: "music", classScope: "class", classIds: ["9A"] },
  { id: "empty", classScope: "class", classIds: [] },
];
const base = {
  terms,
  classes,
  subjects,
  termId: "",
  classId: "",
  subjectId: "",
  autoPick: false,
};

describe("subjectCoversClass", () => {
  it("covers every class for a whole-institution subject, the listed classes otherwise, and none for an empty list", () => {
    expect(subjectCoversClass(subjects[0], "9A")).toBe(true);
    expect(subjectCoversClass(subjects[1], "8A")).toBe(true);
    expect(subjectCoversClass(subjects[1], "7B")).toBe(false);
    expect(subjectCoversClass(subjects[4], "7A")).toBe(false);
  });

  it("reads a subject with no classScope as whole-institution, as firestore.rules does", () => {
    expect(subjectCoversClass({}, "7A")).toBe(true);
    expect(subjectCoversClass({ classIds: ["8A"] }, "7A")).toBe(true);
  });
});

describe("classesInTerm", () => {
  it("custom calendar: only the classes of that exact time block", () => {
    expect(
      ids(
        classesInTerm(classes, {
          selectedTermId: "t1",
          terms,
          isCustomMode: true,
        }),
      ),
    ).toEqual(["7A", "7B"]);
  });

  it("academic year: every class of the term's year, none of another year", () => {
    expect(
      ids(
        classesInTerm(classes, {
          selectedTermId: "t2",
          terms,
          isCustomMode: false,
        }),
      ),
    ).toEqual(["7A", "7B", "8A"]);
    expect(
      ids(
        classesInTerm(classes, {
          selectedTermId: "t3",
          terms,
          isCustomMode: false,
        }),
      ),
    ).toEqual(["9A"]);
  });

  it("hides nothing with no term chosen, or a term that has no academic year", () => {
    expect(
      classesInTerm(classes, { selectedTermId: "", terms, isCustomMode: true }),
    ).toHaveLength(4);
    expect(
      classesInTerm(classes, {
        selectedTermId: "tx",
        terms,
        isCustomMode: false,
      }),
    ).toHaveLength(4);
  });
});

describe("termsForClass", () => {
  it("lists the class's own time block in a custom calendar", () => {
    expect(ids(termsForClass(terms, "t1", true))).toEqual(["t1"]);
  });

  it("lists every term of the class's year in an academic-year school, and a term with no year", () => {
    expect(ids(termsForClass(terms, "t1", false))).toEqual(["t1", "t2", "tx"]);
    expect(ids(termsForClass(terms, "t3", false))).toEqual(["t3", "tx"]);
  });

  it("keeps every term with no class, or for a class whose term the lists do not know", () => {
    expect(ids(termsForClass(terms, undefined, true))).toEqual(ids(terms));
    expect(ids(termsForClass(terms, "gone", true))).toEqual(ids(terms));
  });
});

describe("subjectsInClasses, classesForSubject, subjectsForClassId", () => {
  it("keeps whole-institution subjects and those listing one of the classes", () => {
    expect(ids(subjectsInClasses(subjects, [{ id: "7B" }]))).toEqual([
      "pe",
      "art",
    ]);
    expect(subjectsInClasses(subjects, [])).toEqual([]);
  });

  it("narrows classes to a subject's, and keeps them all with no subject", () => {
    expect(ids(classesForSubject(subjects[1], classes))).toEqual(["7A", "8A"]);
    expect(ids(classesForSubject(subjects[0], classes))).toEqual([
      "7A",
      "7B",
      "8A",
      "9A",
    ]);
    expect(classesForSubject(subjects[4], classes)).toEqual([]);
    expect(classesForSubject(undefined, classes)).toHaveLength(4);
  });

  it("narrows subjects to a class's, and keeps them all with no class", () => {
    expect(ids(subjectsForClassId(subjects, "7A"))).toEqual(["pe", "maths"]);
    expect(subjectsForClassId(subjects, "")).toHaveLength(5);
  });
});

describe("startingChoice", () => {
  const options = [{ id: "b1" }, { id: "b2" }, { id: "b3" }];

  it("shows the pick, else the current term, else the first option", () => {
    expect(startingChoice(options, "b3", "b2")?.id).toBe("b3");
    expect(startingChoice(options, "", "b2")?.id).toBe("b2");
    expect(startingChoice(options, "", "")?.id).toBe("b1");
  });

  it("skips a pick or a current term that is not offered (an ended block)", () => {
    expect(startingChoice(options, "gone", "b2")?.id).toBe("b2");
    expect(startingChoice(options, "gone", "ended")?.id).toBe("b1");
    expect(startingChoice([], "b1", "b2")).toBeUndefined();
  });
});

describe("subjectIsWholeInstitution", () => {
  it("is true for a whole-institution subject and one with no classScope, false for a class-scoped one", () => {
    expect(subjectIsWholeInstitution({ classScope: "institution" })).toBe(true);
    expect(subjectIsWholeInstitution({})).toBe(true);
    expect(
      subjectIsWholeInstitution({ classScope: "class", classIds: [] }),
    ).toBe(false);
  });
});

describe("keepSaved", () => {
  it("adds a record's own choice the narrowing dropped, and nothing when it is listed or gone", () => {
    const all = [{ id: "a" }, { id: "b" }];
    expect(ids(keepSaved([{ id: "a" }], "b", all))).toEqual(["a", "b"]);
    expect(ids(keepSaved([{ id: "a" }], "a", all))).toEqual(["a"]);
    expect(ids(keepSaved([{ id: "a" }], "gone", all))).toEqual(["a"]);
    expect(ids(keepSaved([{ id: "a" }], undefined, all))).toEqual(["a"]);
  });
});

describe("linkScope", () => {
  it("narrows Class to the term, and Subject to the term's classes", () => {
    const r = linkScope({ ...base, isCustomMode: true, termId: "t1" });
    expect(ids(r.classOptions)).toEqual(["7A", "7B"]);
    expect(ids(r.subjectOptions)).toEqual(["pe", "maths", "art"]);
  });

  it("narrows Subject by Class and Class by Subject, both ways", () => {
    expect(
      ids(
        linkScope({ ...base, isCustomMode: true, termId: "t1", classId: "7B" })
          .subjectOptions,
      ),
    ).toEqual(["pe", "art"]);
    expect(
      ids(
        linkScope({
          ...base,
          isCustomMode: true,
          termId: "t1",
          subjectId: "maths",
        }).classOptions,
      ),
    ).toEqual(["7A"]);
  });

  it("clears a class and a subject that no longer fit a new term", () => {
    const r = linkScope({
      ...base,
      isCustomMode: true,
      termId: "t3",
      classId: "7A",
      subjectId: "maths",
    });
    expect(r.classId).toBe("");
    expect(r.subjectId).toBe("");
  });

  it("clears the class, not the subject, when both fit the term but not each other", () => {
    const r = linkScope({
      ...base,
      isCustomMode: true,
      termId: "t1",
      classId: "7B",
      subjectId: "maths",
    });
    expect(r).toMatchObject({ classId: "", subjectId: "maths" });
    expect(ids(r.classOptions)).toEqual(["7A"]);
  });

  it("picks a lone remaining option, and the other one it then leaves alone", () => {
    const r = linkScope({
      ...base,
      autoPick: true,
      isCustomMode: true,
      termId: "t3",
    });
    expect(r).toMatchObject({ classId: "9A" });
    expect(ids(r.subjectOptions)).toEqual(["pe", "music"]);
    const s = linkScope({
      ...base,
      autoPick: true,
      isCustomMode: true,
      termId: "t1",
      subjectId: "art",
    });
    expect(s).toMatchObject({ classId: "7B", subjectId: "art" });
  });

  it("never picks with autoPick off", () => {
    expect(
      linkScope({ ...base, isCustomMode: true, termId: "t3" }),
    ).toMatchObject({ classId: "", subjectId: "" });
  });

  it("keeps a saved record's own class and subject, even outside the term", () => {
    const r = linkScope({
      ...base,
      isCustomMode: true,
      termId: "t3",
      classId: "7A",
      subjectId: "maths",
      saved: { classId: "7A", subjectId: "maths" },
    });
    expect(r).toMatchObject({ classId: "7A", subjectId: "maths" });
    expect(ids(r.classOptions)).toContain("7A");
    expect(ids(r.subjectOptions)).toContain("maths");
  });

  it("with no term chosen, links only Subject and Class", () => {
    const r = linkScope({ ...base, isCustomMode: false, subjectId: "music" });
    expect(ids(r.classOptions)).toEqual(["9A"]);
    expect(r.subjectOptions).toHaveLength(5);
  });
});

describe("linkScope with a leading menu (TL16)", () => {
  // Term 1 without the whole-institution subject: art is 7B's only subject, and 7B is art's only class.
  const noPe = {
    ...base,
    subjects: subjects.filter((s) => s.id !== "pe"),
    isCustomMode: true,
    termId: "t1",
    autoPick: true,
  };

  it("without a lead, a lone class and its lone subject pick each other back (why a lead exists)", () => {
    const picked = linkScope({ ...noPe, subjectId: "art" });
    expect(picked.classId).toBe("7B");
    expect(ids(picked.subjectOptions)).toEqual(["art"]);
    expect(linkScope({ ...noPe, classId: "7B" }).subjectId).toBe("art");
  });

  it("a leading Subject lists the term's subjects whatever the class, so it can always be changed", () => {
    const picked = linkScope({ ...noPe, subjectId: "art", lead: "subject" });
    expect(picked.classId).toBe("7B");
    expect(ids(picked.subjectOptions)).toEqual(["maths", "art"]);

    const cleared = linkScope({ ...noPe, classId: "7B", lead: "subject" });
    expect(cleared.subjectId).toBe("");

    const switched = linkScope({
      ...noPe,
      classId: "7B",
      subjectId: "maths",
      lead: "subject",
    });
    expect(switched).toMatchObject({ subjectId: "maths", classId: "7A" });
  });

  it("a leading Class lists the term's classes, and the subject gives way when they don't fit", () => {
    const r = linkScope({
      ...base,
      isCustomMode: true,
      termId: "t1",
      classId: "7A",
      subjectId: "art",
      lead: "class",
    });
    expect(r).toMatchObject({ classId: "7A", subjectId: "" });
    expect(ids(r.classOptions)).toEqual(["7A", "7B"]);
    expect(ids(r.subjectOptions)).toEqual(["pe", "maths"]);
  });

  it("a leading Class with nothing picked lists the term's subjects and, without autoPick, picks nothing", () => {
    const r = linkScope({
      ...base,
      isCustomMode: true,
      termId: "t1",
      lead: "class",
    });
    expect(r).toMatchObject({ classId: "", subjectId: "" });
    expect(ids(r.subjectOptions)).toEqual(["pe", "maths", "art"]);
  });
});
