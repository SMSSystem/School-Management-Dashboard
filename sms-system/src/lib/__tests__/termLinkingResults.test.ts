import { describe, expect, it } from "vitest";
import linkedScopeRaw from "@/hooks/useLinkedScope.ts?raw";
import builderScopeRaw from "@/hooks/useReportBuilderScope.ts?raw";
import resultsRaw from "@/scenes/(dashboard)/list/results/index.tsx?raw";
import commentsRaw from "@/scenes/(dashboard)/report-card-comments/index.tsx?raw";
import builderRaw from "@/scenes/(dashboard)/reports/builder/index.tsx?raw";
import trackingRaw from "@/scenes/(dashboard)/admin/grade-entry-tracking/index.tsx?raw";
import { flat } from "./sourceText";

// Results, Report Card Comments, the Report Builder and Grade-Entry Tracking (TERM_SUBJECT_CLASS_LINKING_SPEC.md,
// PR 2b). The rules themselves are tested in scopeLinking.test.ts and gradebookLogic.test.ts; these pin how the pages
// use them.

describe("Results", () => {
  const page = flat(resultsRaw);

  it("uses the Gradebook's role filter instead of its own copy", () => {
    expect(page).toContain(
      flat(`subjectsForRole(rawSubjects, role, user?.uid ?? "")`),
    );
    expect(page).toContain(
      flat(
        `visibleClassesFor({ classes, subjects, role, uid: user?.uid ?? "", assignedClassId })`,
      ),
    );
    expect(page).toContain(
      flat(
        `visibleSubjectsFor({ subjects, selectedClassId, role, uid: user?.uid ?? "" })`,
      ),
    );
    expect(page).not.toContain(
      flat(`const teacherClassIds = new Set<string>();`),
    );
  });

  it("lists only the chosen class's terms, keeps All Terms as the start and clears a term that no longer fits", () => {
    expect(page).toContain(
      flat(`termsForClass(terms, selectedClassTermId, isCustomMode)`),
    );
    expect(page).toContain(
      flat(`placeholder="All Terms" options={termOptions}`),
    );
    expect(page).toContain(
      flat(
        `if (selectedTermId && terms.length > 0 && !termOptions.some((t) => t.id === selectedTermId)) { setSelectedTermId(""); }`,
      ),
    );
    expect(page).toContain(
      flat(`const [selectedTermId, setSelectedTermId] = useState("");`),
    );
  });

  it("limits a regular teacher's All my subjects to their subjects, on screen and in the export", () => {
    expect(page).toContain(
      flat(
        `resultsSubjectIds(role, selectedSubjectId, visibleSubjects.map((s) => s.id))`,
      ),
    );
    expect(page).toContain(
      flat(
        `placeholder={role === "regular_teacher" ? "All my subjects" : "All Subjects"}`,
      ),
    );
    // The list and the export share one fetch, so the export can never ask for more than the screen shows.
    const fetchCall = flat(
      `fetchClassResults(institutionId, { classId: selectedClassId, termId: selectedTermId, subjectIds: querySubjectIds })`,
    );
    expect(page.split(fetchCall).length - 1).toBe(2);
    expect(page).toContain(flat(`if (subjectIds?.length === 0) return [];`));
    expect(page).not.toContain(
      flat(`clauses.push(where("subjectId", "==", selectedSubjectId))`),
    );
  });
});

describe("Report Card Comments", () => {
  const page = flat(commentsRaw);

  it("links its Class list to the shared current term, once the lists have loaded", () => {
    expect(page).toContain(
      flat(`useLinkedScope({ classes, termId: selectedTermId,`),
    );
    expect(page).toContain(flat(`ready: classesLoaded && termsLoaded`));
    expect(page).toContain(flat(`{classOptions.map((c) => (<option`));
  });

  it("still reads and writes the app-wide current term (TL10's exception)", () => {
    expect(page).toContain(
      flat(
        `const { currentTermId: selectedTermId, setCurrentTermId: setSelectedTermId } = useCurrentTerm();`,
      ),
    );
  });
});

describe("Report Builder", () => {
  const page = flat(builderRaw);
  const hook = flat(builderScopeRaw);

  it("lets the class population lead the subject, and picks nothing for the person", () => {
    expect(hook).toContain(flat(`lead: "class",`));
    expect(hook).toContain(flat(`autoPick: false`));
    expect(hook).toContain(
      flat(
        `classId: population.type === "class" ? (population.classId ?? "") : "",`,
      ),
    );
  });

  it("offers the linked options once the term, class and subject lists have loaded", () => {
    expect(page).toContain(flat(`useReportBuilderScope({`));
    expect(page).toContain(
      flat(`ready: termsLoaded && classesLoaded && subjectsLoaded`),
    );
    expect(page).toContain(flat(`{classOptions.map((c) => (<option`));
    expect(page).toContain(flat(`{subjectOptions.map((s) => (<option`));
  });

  it("still seeds its term from the current term without writing it", () => {
    expect(page).toContain(
      flat(`if (!termId && currentTermId) setTermId(currentTermId);`),
    );
    expect(page).not.toContain(flat(`setCurrentTermId`));
  });
});

describe("useLinkedScope", () => {
  it("passes autoPick through to linkScope", () => {
    const hook = flat(linkedScopeRaw);
    expect(hook).toContain(flat(`autoPick?: boolean;`));
    expect(hook).toContain(flat(`lead, autoPick, }),`));
  });
});

describe("Grade-Entry Tracking", () => {
  it("clears the Teacher filter and goes back to page 1 when the term changes", () => {
    expect(flat(trackingRaw)).toContain(
      flat(
        `setPeriodKey(''); setIsEditingLabel(false); setTeacherFilter(''); setPage(1); }, [termId]);`,
      ),
    );
  });
});
