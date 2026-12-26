import { useLinkedScope } from "@/hooks/useLinkedScope";
import type { ReportConfig } from "@/lib/reportBuilder";

type Named = { id: string; name: string };

// The Report Builder's Term, population Class and Subject menus, linked (TERM_SUBJECT_CLASS_LINKING_SPEC.md, PR 2b).
// The Term narrows the Class list (a class population) and the Subject list (whole-institution subjects plus those of
// the term's classes). The Class leads (TL16): with a class population, the Subject list keeps only that class's
// subjects, and a subject that does not fit is the one cleared. Nothing is picked for the person (autoPick off): a
// report's settings are only what they chose. Lives apart from the page, which is near its line limit.
export function useReportBuilderScope<
  C extends Named & { termId?: string },
  S extends Named,
>({
  classes,
  subjects,
  termId,
  config,
  patch,
  ready,
}: {
  classes: readonly C[];
  subjects: readonly (S & { classScope?: string; classIds?: string[] })[];
  termId: string;
  config: ReportConfig;
  patch: (p: Partial<ReportConfig>) => void;
  ready: boolean;
}) {
  const population = config.population;
  return useLinkedScope({
    classes,
    subjects,
    termId,
    classId: population.type === "class" ? (population.classId ?? "") : "",
    setClassId: (classId) => patch({ population: { type: "class", classId } }),
    subjectId: config.focusSubjectId ?? "",
    setSubjectId: (id) =>
      patch({
        focusSubjectId: id || undefined,
        focusSubjectName: subjects.find((s) => s.id === id)?.name,
      }),
    ready,
    lead: "class",
    autoPick: false,
  });
}
