import { useCallback, useEffect, useMemo, type ReactNode } from "react";
import { useAuth } from "@/lib/AuthContext";
import { gradebookStepOptions, type GradebookScopeOption } from "@/lib/importGradebookScope";
import { fitChoice } from "@/lib/scopeLinking";
import { SELECT_CLS, BTN_CLS } from "./importStyles";

type Option = GradebookScopeOption;

type Choices = {
  classes: Option[];
  subjects: Option[];
  terms: Option[];
  classId: string;
  subjectId: string;
  termId: string;
  setClassId: (id: string) => void;
  setSubjectId: (id: string) => void;
  setTermId: (id: string) => void;
};

/** The linked menus' options, and the class change that fits the subject and term to it (TL21). */
function useLinkedChoices(c: Choices) {
  const { institution } = useAuth();
  const isCustomMode = institution?.calendarMode === "custom";
  const { classes, subjects, terms, classId, subjectId, termId, setClassId, setSubjectId, setTermId } = c;
  const lists = useMemo(
    () => ({ classes, subjects, terms, isCustomMode }),
    [classes, subjects, terms, isCustomMode],
  );
  const options = useMemo(() => gradebookStepOptions(lists, classId), [lists, classId]);
  const chooseClass = useCallback(
    (id: string) => {
      const next = gradebookStepOptions(lists, id);
      setClassId(id);
      setSubjectId(fitChoice(subjectId, next.subjects));
      setTermId(fitChoice(termId, next.terms));
    },
    [lists, subjectId, termId, setClassId, setSubjectId, setTermId],
  );
  // A lone class is picked once the lists arrive, with its subject and term when each is the only one.
  const loneClassId = options.classes.length === 1 ? options.classes[0].id : "";
  useEffect(() => {
    if (loneClassId && !classId) chooseClass(loneClassId);
  }, [loneClassId, classId, chooseClass]);
  return { options, chooseClass };
}

// The Gradebook target's extra step: the one class, subject and term the file belongs to. The class leads
// (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL21): the Subject and Term menus follow it, and a lone option is picked.
export function GradebookSetupStep({
  resetAll,
  gbClassId,
  setGbClassId,
  gbClasses,
  gbSubjectId,
  setGbSubjectId,
  gbSubjects,
  gbTermId,
  setGbTermId,
  gbTerms,
  gbSetupError,
  busy,
  confirmGradebookSetup,
}: {
  resetAll: () => void;
  gbClassId: string;
  setGbClassId: (id: string) => void;
  gbClasses: Option[];
  gbSubjectId: string;
  setGbSubjectId: (id: string) => void;
  gbSubjects: Option[];
  gbTermId: string;
  setGbTermId: (id: string) => void;
  gbTerms: Option[];
  gbSetupError: ReactNode;
  busy: boolean;
  confirmGradebookSetup: () => Promise<void>;
}) {
  const { options, chooseClass } = useLinkedChoices({
    classes: gbClasses,
    subjects: gbSubjects,
    terms: gbTerms,
    classId: gbClassId,
    subjectId: gbSubjectId,
    termId: gbTermId,
    setClassId: setGbClassId,
    setSubjectId: setGbSubjectId,
    setTermId: setGbTermId,
  });
  return (
    <div>
      <button type="button" className="text-sm text-sky-600 dark:text-sky-400 underline mb-3" onClick={resetAll}>
        &larr; Change target
      </button>
      <p className="text-base mb-2">
        Pick the gradebook this import will fill in — the same Class, Subject, and Term you'd pick to open it on
        the Gradebook page. Every row in the file must belong to this one gradebook.
      </p>
      <div className="flex flex-col gap-2">
        <select className={SELECT_CLS} value={gbClassId} onChange={(e) => chooseClass(e.target.value)}>
          <option value="">Select a class…</option>
          {options.classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select className={SELECT_CLS} value={gbSubjectId} onChange={(e) => setGbSubjectId(e.target.value)}>
          <option value="">Select a subject…</option>
          {options.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select className={SELECT_CLS} value={gbTermId} onChange={(e) => setGbTermId(e.target.value)}>
          <option value="">Select a term…</option>
          {options.terms.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      {gbSetupError && <p className="text-sm text-red-500 mt-2">{gbSetupError}</p>}
      <button
        type="button"
        className={`${BTN_CLS} mt-3`}
        disabled={!gbClassId || !gbSubjectId || !gbTermId || busy}
        onClick={() => void confirmGradebookSetup()}
      >
        {busy ? "Checking…" : "Continue"}
      </button>
    </div>
  );
}
