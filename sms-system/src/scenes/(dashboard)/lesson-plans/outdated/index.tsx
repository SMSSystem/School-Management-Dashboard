import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ConfirmDialog from "@/components/ConfirmDialog";
import FilterSelect from "@/components/FilterSelect";
import { useAuth } from "@/lib/AuthContext";
import { useDeviceOnline } from "@/hooks/useDeviceOnline";
import { useInstitutionTerms } from "@/hooks/useInstitutionTerms";
import { useLessonPlanOutdated } from "@/hooks/useLessonPlanOutdated";
import type { LessonPlan } from "@/hooks/useLessonPlans";
import { calendarTermLabel } from "@/lib/lessonPlanWeek";
import { confirmLessonPlansCurrent } from "@/lib/lessonPlanSave";
import {
  OUTDATED_REASON_LABEL,
  defaultOutdatedTerm,
  type OutdatedReason,
} from "@/lib/lessonPlanOutdated";
import { planActorFrom } from "../planActor";
import { classList, shortDate } from "../lessonPlansView";
import { useTermPlans } from "./useTermPlans";
import { todayIso } from "@/lib/isoDate";

// The admin's outdated check (LESSON_PLANS_FEATURE_SPEC.md section 6.4, O5), one term or time block at a time: that
// term's possibly outdated plans, filtered by teacher, subject and reason, ticked and confirmed as still current.
// Confirming changes only the confirmation stamp: never the content or the status. Confirming isn't reviewing.

const PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-sky-700 px-4 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-50";
const BTN =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-gray-300 px-4 text-sm font-medium hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:hover:bg-gray-700";

type Row = { plan: LessonPlan; reasons: OutdatedReason[] };
type RowFilters = { teacherId: string; subjectId: string; reason: string };
const NO_ROW_FILTERS: RowFilters = { teacherId: "", subjectId: "", reason: "" };

// Teacher and Subject narrow each other to the plans shown (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL22): each menu
// lists the values of the rows that match the other one.
const optionsOf = (
  rows: readonly Row[],
  keep: (p: LessonPlan) => boolean,
  pick: (p: LessonPlan) => [string, string],
) =>
  [
    ...new Map(
      rows.filter((r) => keep(r.plan)).map((r) => pick(r.plan)),
    ).entries(),
  ]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));

const REASON_OPTIONS = (
  Object.keys(OUTDATED_REASON_LABEL) as OutdatedReason[]
).map((r) => ({
  value: r,
  label: OUTDATED_REASON_LABEL[r],
}));

function useOutdatedRows(termId: string, pages: number) {
  const term = useTermPlans(termId, pages);
  const outdated = useLessonPlanOutdated();
  const rows = useMemo(
    () =>
      term.plans
        .map((plan) => ({ plan, reasons: outdated(plan) }))
        .filter((r) => r.reasons.length > 0),
    [term.plans, outdated],
  );
  return { ...term, rows };
}

function RowFiltersBar({
  rows,
  filters,
  onChange,
}: {
  rows: readonly Row[];
  filters: RowFilters;
  onChange: (next: Partial<RowFilters>) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <FilterSelect
        label="Teacher"
        allLabel="All teachers"
        options={optionsOf(
          rows,
          (p) => !filters.subjectId || p.subjectId === filters.subjectId,
          (p) => [p.teacherId, p.teacherName],
        )}
        value={filters.teacherId}
        onChange={(teacherId) => onChange({ teacherId })}
      />
      <FilterSelect
        label="Subject"
        allLabel="All subjects"
        options={optionsOf(
          rows,
          (p) => !filters.teacherId || p.teacherId === filters.teacherId,
          (p) => [p.subjectId, p.subjectName],
        )}
        value={filters.subjectId}
        onChange={(subjectId) => onChange({ subjectId })}
      />
      <FilterSelect
        label="Reason"
        allLabel="All reasons"
        options={REASON_OPTIONS}
        value={filters.reason}
        onChange={(reason) => onChange({ reason })}
      />
    </div>
  );
}

function PlanChecklist({
  rows,
  ticked,
  onToggle,
}: {
  rows: readonly Row[];
  ticked: ReadonlySet<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <ul className="flex flex-col divide-y divide-gray-200 dark:divide-gray-700">
      {rows.map(({ plan, reasons }) => (
        <li key={plan.id} className="flex items-start gap-3 py-3">
          <input
            id={`outdated-${plan.id}`}
            type="checkbox"
            checked={ticked.has(plan.id)}
            onChange={() => onToggle(plan.id)}
            className="mt-1 h-5 w-5 shrink-0"
          />
          <label
            htmlFor={`outdated-${plan.id}`}
            className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm"
          >
            <span className="font-medium">{plan.title}</span>
            <span className="text-gray-600 dark:text-gray-300">
              {plan.subjectName} · {classList(plan.classNames)} ·{" "}
              {plan.teacherName} · {shortDate(plan.firstLessonDate)}
            </span>
            <span className="text-amber-800 dark:text-amber-200">
              {reasons.map((r) => OUTDATED_REASON_LABEL[r]).join("; ")}
            </span>
          </label>
          <Link
            to={`/dashboard/lesson-plans/${plan.id}`}
            className="shrink-0 text-sm text-sky-700 underline dark:text-sky-300"
          >
            Open
          </Link>
        </li>
      ))}
    </ul>
  );
}

function useConfirmer(onDone: () => void) {
  const auth = useAuth();
  const actor = planActorFrom(auth);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const confirm = async (ids: string[]) => {
    if (!actor) return;
    setBusy(true);
    setStatus(null);
    try {
      const n = await confirmLessonPlansCurrent(actor, ids);
      setStatus(`Confirmed ${n} plan${n === 1 ? "" : "s"} as current.`);
      onDone();
    } catch {
      setStatus("That didn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };
  return { busy, status, confirm };
}

const matches = (r: Row, f: RowFilters) =>
  (!f.teacherId || r.plan.teacherId === f.teacherId) &&
  (!f.subjectId || r.plan.subjectId === f.subjectId) &&
  (!f.reason || r.reasons.includes(f.reason as OutdatedReason));

/** The ticked plans, cleared when the term changes or after confirming. */
function useTicked() {
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setTicked((t) => {
      const next = new Set(t);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return { ticked, setTicked, toggle, clear: () => setTicked(new Set()) };
}

function OutdatedList({
  loading,
  shown,
  ticks,
}: {
  loading: boolean;
  shown: readonly Row[];
  ticks: ReturnType<typeof useTicked>;
}) {
  if (loading)
    return <p className="text-sm text-gray-600 dark:text-gray-300">Loading…</p>;
  if (shown.length === 0)
    return (
      <p className="py-6 text-center text-sm text-gray-600 dark:text-gray-300">
        No possibly outdated plans here.
      </p>
    );
  const allTicked = shown.every((r) => ticks.ticked.has(r.plan.id));
  return (
    <>
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={allTicked}
          onChange={() =>
            ticks.setTicked(
              allTicked ? new Set() : new Set(shown.map((r) => r.plan.id)),
            )
          }
          className="h-5 w-5"
        />
        Select all shown ({shown.length})
      </label>
      <PlanChecklist
        rows={shown}
        ticked={ticks.ticked}
        onToggle={ticks.toggle}
      />
    </>
  );
}

function ConfirmBar({
  chosen,
  online,
  confirmer,
}: {
  chosen: string[];
  online: boolean;
  confirmer: ReturnType<typeof useConfirmer>;
}) {
  const [asking, setAsking] = useState(false);
  const plans = `${chosen.length} plan${chosen.length === 1 ? "" : "s"}`;
  return (
    <div className="sticky bottom-0 -mx-3 flex flex-wrap items-center gap-3 border-t border-gray-200 bg-white px-3 py-3 sm:-mx-6 sm:px-6 dark:border-gray-700 dark:bg-gray-800">
      <button
        type="button"
        className={PRIMARY}
        disabled={chosen.length === 0 || !online || confirmer.busy}
        onClick={() => setAsking(true)}
      >
        Confirm {plans} still current
      </button>
      <p className="text-sm" aria-live="polite">
        {online
          ? confirmer.status
          : "You're offline. Confirming needs the internet."}
      </p>
      {asking && (
        <ConfirmDialog
          title={`Confirm ${plans}?`}
          message="Each plan is marked as still current by you, today. Its content and status don't change."
          confirmLabel="Confirm"
          busy={confirmer.busy}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            void confirmer.confirm(chosen);
          }}
        />
      )}
    </div>
  );
}

const OutdatedPlansPage = () => {
  const { institution } = useAuth();
  const termLabel = calendarTermLabel(institution?.calendarMode);
  const online = useDeviceOnline();
  const { data: terms = [] } = useInstitutionTerms();
  const [chosenTerm, setChosenTerm] = useState("");
  const termId = chosenTerm || defaultOutdatedTerm(terms, todayIso()) || "";
  const [pages, setPages] = useState(1);
  const { rows, loading, failed, capped, reload } = useOutdatedRows(
    termId,
    pages,
  );
  const [filters, setFilters] = useState<RowFilters>(NO_ROW_FILTERS);
  const ticks = useTicked();
  const confirmer = useConfirmer(() => {
    ticks.clear();
    reload();
  });
  const shown = rows.filter((r) => matches(r, filters));
  const chosen = shown
    .filter((r) => ticks.ticked.has(r.plan.id))
    .map((r) => r.plan.id);

  return (
    <div className="m-2 sm:m-4 flex flex-col gap-4 rounded-md bg-white p-3 sm:p-6 dark:bg-gray-800">
      <Link
        to="/dashboard/lesson-plans"
        className="self-start text-sm text-sky-700 underline dark:text-sky-300"
      >
        ← Back to lesson plans
      </Link>
      <h1 className="text-xl font-semibold">Possibly outdated plans</h1>
      <p className="text-sm text-gray-600 dark:text-gray-300">
        Plans whose {termLabel.toLowerCase()} has ended, that were written with
        an older school template, or that haven't been updated for a year.
        Confirm the ones that are still current; nothing else about them
        changes.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <FilterSelect
          label={termLabel}
          allLabel={`Choose a ${termLabel.toLowerCase()}`}
          options={terms.map((t) => ({ value: t.id, label: t.name }))}
          value={termId}
          onChange={(id) => {
            setChosenTerm(id);
            setPages(1);
            ticks.clear();
            // Another term's plans have other teachers and subjects (TL22); the reason still applies.
            setFilters((f) => ({ ...f, teacherId: "", subjectId: "" }));
          }}
        />
      </div>
      <RowFiltersBar
        rows={rows}
        filters={filters}
        onChange={(next) => setFilters((f) => ({ ...f, ...next }))}
      />
      {failed && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          Could not load this {termLabel.toLowerCase()}'s plans. Please try
          again.
        </p>
      )}
      <OutdatedList loading={loading} shown={shown} ticks={ticks} />
      {capped && (
        <button
          type="button"
          className={`${BTN} self-start`}
          onClick={() => setPages((n) => n + 1)}
        >
          Load more
        </button>
      )}
      <ConfirmBar chosen={chosen} online={online} confirmer={confirmer} />
    </div>
  );
};

export default OutdatedPlansPage;
