import { describe, expect, it } from "vitest";
import deleteRecordSource from "../deleteRecord.ts?raw";
import calendarSource from "../academicCalendarSave.ts?raw";
import removeScopeSource from "../groupSets/removeScope.ts?raw";
import wizardSource from "../../scenes/(dashboard)/academic-calendar/AcademicYearWizard.tsx?raw";
import { flat } from "./sourceText";

// A deleted class, subject or term takes its group sets with it (GROUP_WORK_SPEC.md section 12, PR W1b).

describe("removing the group sets of a deleted class, subject or term", () => {
  it("finds the sets by the scope field and deletes each one the list page's way, views first", () => {
    const src = flat(removeScopeSource);
    expect(src).toContain(flat('where(p.field, "==", p.id)'));
    expect(src).toContain(flat("await deleteGroupSet({"));
  });

  it("deletes a class's, subject's or term's sets before the record, while its id still finds them", () => {
    const src = flat(deleteRecordSource);
    expect(src).toContain(
      flat('class: "classId", subject: "subjectId", term: "termId"'),
    );
    const removal = src.indexOf(
      flat(
        "await removeGroupSetsOf({ institutionId, field: groupField, id, actor });",
      ),
    );
    expect(removal).toBeGreaterThan(-1);
    expect(removal).toBeLessThan(
      src.indexOf(flat('if (table === "subject") {')),
    );
    expect(removal).toBeLessThan(src.indexOf(flat('if (table === "class") {')));
    expect(removal).toBeLessThan(src.indexOf(flat("await deleteDoc(ref);")));
  });

  it("removes the sets of a term the calendar wizard drops, after the terms are saved, without failing the save", () => {
    const src = flat(calendarSource);
    const commit = src.indexOf(
      flat("await batch.commit();"),
      src.indexOf(flat("export async function saveDraftYear(")),
    );
    const removal = src.indexOf(
      flat(
        "await removeGroupSetsOf({ institutionId, field: 'termId', id: d.id, actor })",
      ),
    );
    expect(commit).toBeGreaterThan(-1);
    expect(removal).toBeGreaterThan(commit);
    expect(src).toContain(
      flat(
        "const keptTermIds = new Set(terms.map((t) => `${yearId}_${t.number}`));",
      ),
    );
    expect(src).toContain(
      flat("reportError(err, { what: 'the group sets of a removed term' })"),
    );
    expect(flat(wizardSource)).toContain(
      flat("actor: { uid: user.uid, name: displayName ?? '' }"),
    );
  });
});
