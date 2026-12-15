import { useId, useState, type FormEvent } from "react";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
} from "@/components/dialogStyles";
import { useAuth } from "@/lib/AuthContext";
import {
  copyGroupSet,
  copyPlan,
  laterTerms,
  SOURCE_GONE,
} from "@/lib/groupSets/copySet";
import {
  GROUP_SET_LIMITS,
  type GroupSetRecord,
  type RosterStudent,
} from "@/lib/groupSets/types";
import { useGroupActor, useGroupRoster } from "@/hooks/useStudentGroups";

type Term = { id: string; name: string; startDate?: string };
type ClassOption = { id: string; name: string };

const FIELD_CLS =
  "min-h-11 rounded-md px-3 text-sm ring-[1.5px] ring-gray-300 focus-visible:outline-2 focus-visible:outline-offset-2 dark:bg-gray-900 dark:text-gray-100 dark:ring-gray-600";
const LABEL_CLS = "text-sm font-medium text-gray-700 dark:text-gray-200";

// Copy to next term (GROUP_WORK_SPEC.md 7.1, PR W1b): choose a later term and a class of it that takes the subject,
// see who the copy keeps and who it drops, then Copy. The new set opens in the editor.
export default function CopySetDialog({
  set,
  terms,
  classesFor,
  departmentId,
  sourceRoster,
  onCopied,
  onClose,
}: {
  set: GroupSetRecord;
  /** The set's own class roster, for the names of the students the copy drops. */
  sourceRoster: readonly RosterStudent[];
  terms: readonly Term[];
  /** The classes of a term this set can be copied to. */
  classesFor: (termId: string) => ClassOption[];
  departmentId: string;
  onCopied: (id: string) => Promise<void> | void;
  onClose: () => void;
}) {
  const id = useId();
  const { institutionId } = useAuth();
  const actor = useGroupActor();
  const later = laterTerms(terms, set.termId);
  const [termId, setTermId] = useState(later[0]?.id ?? "");
  const classes = termId ? classesFor(termId) : [];
  const [classId, setClassId] = useState(() => {
    const first = later[0] ? classesFor(later[0].id) : [];
    return first.some((c) => c.id === set.classId)
      ? set.classId
      : (first[0]?.id ?? "");
  });
  const [name, setName] = useState(set.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const roster = useGroupRoster(classId || undefined, set.subjectId);
  const plan = roster.data ? copyPlan(set, roster.data) : null;
  const total = Object.keys(set.memberGroup).length;
  const names = new Map(sourceRoster.map((s) => [s.uid, s.name]));
  const droppedNames = (plan?.dropped ?? [])
    .map((uid) => names.get(uid))
    .filter((n): n is string => !!n);
  const unnamed = (plan?.dropped.length ?? 0) - droppedNames.length;

  const pickTerm = (next: string) => {
    setTermId(next);
    const options = classesFor(next);
    setClassId(
      options.some((c) => c.id === classId) ? classId : (options[0]?.id ?? ""),
    );
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!plan || !roster.data || !institutionId || !classId || !name.trim())
      return;
    setBusy(true);
    setError("");
    try {
      const { id: newId } = await copyGroupSet({
        institutionId,
        source: set,
        scope: { classId, subjectId: set.subjectId, termId, departmentId },
        roster: roster.data,
        name,
        actor,
      });
      await onCopied(newId);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message === SOURCE_GONE
          ? SOURCE_GONE
          : "The set wasn't copied. Check your connection and try again.",
      );
      setBusy(false);
    }
  };

  return (
    <DialogShell title={`Copy ${set.name}`} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        {later.length === 0 ? (
          <p className="text-sm text-gray-700 dark:text-gray-200">
            There&rsquo;s no later term yet. Add the next term first.
          </p>
        ) : (
          <>
            <label htmlFor={`${id}-term`} className={LABEL_CLS}>
              Term
            </label>
            <select
              id={`${id}-term`}
              data-autofocus
              value={termId}
              onChange={(e) => pickTerm(e.target.value)}
              className={FIELD_CLS}
            >
              {later.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <label htmlFor={`${id}-class`} className={LABEL_CLS}>
              Class
            </label>
            {classes.length === 0 ? (
              <p className="text-sm text-gray-700 dark:text-gray-200">
                No class in this term takes the subject.
              </p>
            ) : (
              <select
                id={`${id}-class`}
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className={FIELD_CLS}
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <label htmlFor={`${id}-name`} className={LABEL_CLS}>
              Name of the copy
            </label>
            <input
              id={`${id}-name`}
              value={name}
              maxLength={GROUP_SET_LIMITS.setName}
              onChange={(e) => setName(e.target.value)}
              className={FIELD_CLS}
            />
            <div
              aria-live="polite"
              className="text-sm text-gray-700 dark:text-gray-200"
            >
              {roster.isLoading && classId && "Checking the class…"}
              {roster.isError && (
                <span className="text-red-700 dark:text-red-300">
                  The class&rsquo;s students didn&rsquo;t load.
                </span>
              )}
              {plan && (
                <>
                  <p>
                    {set.groups.length === 1
                      ? "1 group"
                      : `${set.groups.length} groups`}
                    , with {plan.kept} of {total}{" "}
                    {total === 1 ? "student" : "students"} copied.
                  </p>
                  {plan.dropped.length > 0 && (
                    <p className="mt-1">
                      Not copied, as they aren&rsquo;t in that class or
                      don&rsquo;t take the subject there:{" "}
                      {[
                        ...droppedNames,
                        ...(unnamed > 0
                          ? [
                              unnamed === 1
                                ? "1 student who has left the class"
                                : `${unnamed} students who have left the class`,
                            ]
                          : []),
                      ].join(", ")}
                      .
                    </p>
                  )}
                </>
              )}
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        <div className={DIALOG_ACTIONS_CLS}>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className={DIALOG_SECONDARY_CLS}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !plan || !classId || !name.trim()}
            className={DIALOG_PRIMARY_CLS}
            style={DIALOG_PRIMARY_STYLE}
          >
            {busy ? "Copying…" : "Copy"}
          </button>
        </div>
      </form>
    </DialogShell>
  );
}
