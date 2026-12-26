import { describe, expect, it } from "vitest";
import linkedScopeRaw from "@/hooks/useLinkedScope.ts?raw";
import registerBlockRaw from "@/hooks/useRegisterBlock.ts?raw";
import generalRaw from "@/hooks/useGeneralAttendanceScope.ts?raw";
import subjectRaw from "@/hooks/useSubjectAttendanceScope.ts?raw";
import subjectPageRaw from "@/scenes/(dashboard)/attendance/subject/index.tsx?raw";
import gridsheetRaw from "@/scenes/(dashboard)/attendance/gridsheet/index.tsx?raw";
import scopeModalRaw from "@/components/attendance/AttendanceScopeModal.tsx?raw";
import generalPageRaw from "@/scenes/(dashboard)/attendance/general/index.tsx?raw";
import { flat } from "./sourceText";

// The attendance registers' linked Term, Subject and Class dropdowns (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL10, TL11;
// PR 2a). The rules themselves are tested in scopeLinking.test.ts; these pin how the pages use them.

describe("useLinkedScope", () => {
  const hook = flat(linkedScopeRaw);

  it("works the options out with linkScope over the cached terms and the calendar mode", () => {
    expect(hook).toContain(flat(`useInstitutionTerms()`));
    expect(hook).toContain(
      flat(`const isCustomMode = institution?.calendarMode === "custom";`),
    );
    expect(hook).toContain(flat(`linkScope({`));
  });

  it("replaces a choice only once the page says its lists have loaded", () => {
    expect(hook).toContain(flat(`if (!ready) return;`));
    expect(hook).toContain(
      flat(`if (linked.classId !== classId) setClassId(linked.classId);`),
    );
  });
});

describe("useRegisterBlock", () => {
  const hook = flat(registerBlockRaw);

  it("starts on the pick, then the preferred block, then the current term, and never writes the current term", () => {
    expect(hook).toContain(flat(`pickedTermId || preferredTermId,`));
    expect(hook).toContain(flat(`const { currentTermId } = useCurrentTerm();`));
    expect(hook).not.toContain("setCurrentTermId");
    expect(hook).not.toContain("PersistedFilter");
  });
});

describe("General Register", () => {
  const scope = flat(generalRaw);

  it("takes its block from useRegisterBlock and no longer remembers one", () => {
    expect(scope).toContain(flat(`useRegisterBlock(activeTimeBlocks)`));
    expect(scope).not.toContain("selectedBlockTermId'");
  });

  it("links the Class list to the block, or the active term's year, once the classes and calendar have loaded", () => {
    expect(scope).toContain(
      flat(
        `termId: (isCustomMode ? selectedBlock?.term.id : activeTerm?.id) ?? '',`,
      ),
    );
    expect(scope).toContain(
      flat(`ready: role !== 'senior_teacher' && classesLoaded && !calLoading`),
    );
  });
});

describe("Subject Register", () => {
  const scope = flat(subjectRaw);
  const page = flat(subjectPageRaw);

  it("links both Subject and Class to the term", () => {
    expect(scope).toContain(flat(`setSubjectId: setSelectedSubjectId,`));
    expect(scope).toContain(flat(`lead: 'subject'`));
    expect(scope).toContain(flat(`termId: effectiveTerm?.id ?? '',`));
    expect(page).toContain(flat(`subjects={subjectOptions}`));
  });

  it("asks for a class only when the term offers more than one, and says when it offers none", () => {
    expect(scope).toContain(
      flat(
        `const showClassSelector = !!selectedSubject && classesForDropdown.length > 1;`,
      ),
    );
    expect(subjectPageRaw).toContain(
      "No class takes this subject in this term.",
    );
    expect(page).toContain(
      flat(
        `subjectPickNotice(subjects.length, subjectOptions.length, !!selectedSubjectId)`,
      ),
    );
  });

  it("holds back its notes until the subjects, classes and calendar have loaded", () => {
    expect(scope).toContain(
      flat(
        `const noClassForSubject = listsLoaded && !!selectedSubject && classesForDropdown.length === 0;`,
      ),
    );
    expect(page).toContain(flat(`const subjectNotice = listsLoaded`));
  });

  it("no longer remembers its block", () => {
    expect(scope).not.toContain(
      flat(`setPersistedFilter(FILTER_PAGE, 'selectedBlockTermId'`),
    );
  });
});

describe("Summary Register", () => {
  const page = flat(gridsheetRaw);

  it("starts on the current term and never writes it", () => {
    expect(page).toContain(flat(`const { currentTermId } = useCurrentTerm();`));
    expect(page).toContain(
      flat(`const selectedTermId = pickedTermId || currentTermId;`),
    );
    expect(page).not.toContain("setCurrentTermId");
  });

  it("lists every term in the calendar's order and links the Class list to the term", () => {
    expect(page).not.toContain("b.startDate.localeCompare(a.startDate)");
    expect(page).toContain(flat(`termId: selectedTermId,`));
    expect(page).toContain(flat(`{classOptions.map((c) =>`));
  });
});

describe("Attendance PDF dialog", () => {
  const modal = flat(scopeModalRaw);

  it("is mounted only while open, so it starts from the page's class every time", () => {
    expect(flat(generalPageRaw)).toContain(
      flat(`{exportModalOpen && (<AttendanceScopeModal open`),
    );
  });

  it("starts on the default class's block, then the current term, and links the Class list to the term", () => {
    expect(modal).toContain(
      flat(`useRegisterBlock(activeTimeBlocks, defaultClass?.termId)`),
    );
    expect(modal).toContain(flat(`termId: effectiveTerm?.id ?? '',`));
    expect(modal).toContain(
      flat(`ready: open && classesLoaded && !calLoading`),
    );
  });
});
