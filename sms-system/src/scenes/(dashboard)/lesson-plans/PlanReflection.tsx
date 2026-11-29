import { useId, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useDeviceOnline } from "@/hooks/useDeviceOnline";
import { useNavigationGuard } from "@/hooks/useNavigationGuard";
import { toISO } from "@/lib/academicCalendarLogic";
import { LESSON_PLAN_LIMITS as L } from "@/lib/lessonPlanLimits";
import { saveLessonPlanReflection, type PlanActor } from "@/lib/lessonPlanSave";
import type { PlanTemplate } from "@/lib/lessonPlanTemplate";
import type { LessonPlan } from "@/hooks/useLessonPlans";
import type { LessonPlanReflectionDocument } from "@/types/lessonPlans";
import { shortDate } from "./lessonPlansView";

// The author's reflection after teaching (LESSON_PLANS_FEATURE_SPEC.md O2), at the end of the plan's page: written
// from the first lesson date, at any status, without touching the reviewed sections; read by everyone who can read
// the plan. The date is checked here only (an accepted gap: the rules check the author).

const BTN =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-gray-300 px-4 text-sm font-medium hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:hover:bg-gray-700";
const PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-sky-700 px-4 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-50";
const AREA_CLS =
  "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-sky-400 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100";

type Text = { whatWorked: string; whatToChange: string };

function ReflectionForm({
  start,
  busy,
  error,
  online,
  onSave,
  onCancel,
}: {
  start: Text;
  busy: boolean;
  error: string | null;
  online: boolean;
  onSave: (text: Text) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [text, setText] = useState<Text>(start);
  const dirty =
    text.whatWorked !== start.whatWorked ||
    text.whatToChange !== start.whatToChange;
  useNavigationGuard(dirty && !busy, "Your reflection isn't saved yet.");
  const field = (key: keyof Text, label: string) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${id}-${key}`} className="text-sm font-medium">
        {label}
      </label>
      <textarea
        id={`${id}-${key}`}
        rows={4}
        maxLength={L.longText}
        value={text[key]}
        onChange={(e) => setText((t) => ({ ...t, [key]: e.target.value }))}
        className={AREA_CLS}
      />
    </div>
  );
  return (
    <form
      className="flex flex-col gap-3 print:hidden"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(text);
      }}
    >
      {field("whatWorked", "What worked")}
      {field("whatToChange", "What to change next time")}
      <p className="min-h-5 text-sm" aria-live="polite">
        {!online ? "You're offline. Saving needs the internet." : error}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className={PRIMARY}
          disabled={busy || !online || !dirty}
        >
          {busy ? "Saving…" : "Save reflection"}
        </button>
        <button
          type="button"
          className={BTN}
          onClick={onCancel}
          disabled={busy}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function ReflectionText({
  reflection,
}: {
  reflection: LessonPlanReflectionDocument;
}) {
  return (
    <dl className="flex flex-col gap-2 text-sm">
      {reflection.whatWorked && (
        <div>
          <dt className="font-medium">What worked</dt>
          <dd className="whitespace-pre-line">{reflection.whatWorked}</dd>
        </div>
      )}
      {reflection.whatToChange && (
        <div>
          <dt className="font-medium">What to change next time</dt>
          <dd className="whitespace-pre-line">{reflection.whatToChange}</dd>
        </div>
      )}
    </dl>
  );
}

/** Saves the reflection (lessonPlanSave.ts), then closes the form and reads the plan again. */
function useReflectionSaver(
  actor: PlanActor | null,
  plan: LessonPlan,
  onDone: () => void,
) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (text: Text) => {
    if (!actor) return;
    setBusy(true);
    setError(null);
    try {
      await saveLessonPlanReflection(
        actor,
        plan.id,
        {
          title: plan.title,
          classNames: plan.classNames,
          subjectName: plan.subjectName,
          hasReflection: plan.hasReflection,
        },
        text,
      );
      onDone();
    } catch {
      setError(
        "The reflection didn't save. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, save };
}

/** A reflection that exists but didn't load: never offered as blank to write over. */
function ReflectionLoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" role="alert">
      <span>The reflection didn't load.</span>
      <button type="button" className={`${BTN} print:hidden`} onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

/** The reflection as read, and for its author, when it can be written and the button to write or edit it. */
function ReflectionView({
  plan,
  reflection,
  isAuthor,
  onWrite,
}: {
  plan: LessonPlan;
  reflection: LessonPlanReflectionDocument | null;
  isAuthor: boolean;
  onWrite: () => void;
}) {
  const opensOn = plan.firstLessonDate;
  const open = !!opensOn && opensOn <= toISO(new Date());
  return (
    <>
      {reflection && <ReflectionText reflection={reflection} />}
      {isAuthor && !open && (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          You can write a reflection from {shortDate(opensOn)}.
        </p>
      )}
      {isAuthor && open && (
        <button
          type="button"
          className={`${BTN} self-start print:hidden`}
          onClick={onWrite}
        >
          {plan.hasReflection ? "Edit reflection" : "Write reflection"}
        </button>
      )}
    </>
  );
}

export default function PlanReflection({
  plan,
  reflection,
  reflectionFailed,
  template,
  actor,
  onSaved,
}: {
  plan: LessonPlan;
  reflection: LessonPlanReflectionDocument | null;
  /** The plan has a reflection that didn't load. */
  reflectionFailed: boolean;
  template: PlanTemplate;
  actor: PlanActor | null;
  onSaved: () => void;
}) {
  const { user } = useAuth();
  const online = useDeviceOnline();
  const [editing, setEditing] = useState(false);
  const saver = useReflectionSaver(actor, plan, () => {
    setEditing(false);
    onSaved();
  });
  const isAuthor = !!actor && plan.teacherId === user?.uid;
  // Shown when the school shows reflections (to the author, to write one) or when one exists (to everyone).
  const shown =
    plan.hasReflection || (isAuthor && template.sections.reflection.shown);
  if (!shown) return null;
  return (
    <section className="flex flex-col gap-2 break-inside-avoid">
      <h2 className="text-base font-semibold">
        {template.sections.reflection.heading}
      </h2>
      {reflectionFailed ? (
        <ReflectionLoadFailed onRetry={onSaved} />
      ) : editing ? (
        <ReflectionForm
          start={{
            whatWorked: reflection?.whatWorked ?? "",
            whatToChange: reflection?.whatToChange ?? "",
          }}
          busy={saver.busy}
          error={saver.error}
          online={online}
          onSave={(text) => void saver.save(text)}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <ReflectionView
          plan={plan}
          reflection={reflection}
          isAuthor={isAuthor}
          onWrite={() => setEditing(true)}
        />
      )}
    </section>
  );
}
