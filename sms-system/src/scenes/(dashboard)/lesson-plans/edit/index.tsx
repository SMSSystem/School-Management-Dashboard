import { Link, useParams, useSearchParams } from "react-router-dom";
import RouteFallback from "@/components/RouteFallback";
import NoDepartmentNotice from "@/components/NoDepartmentNotice";
import { useAuth } from "@/lib/AuthContext";
import { useDeviceOnline } from "@/hooks/useDeviceOnline";
import { useNavigationGuard } from "@/hooks/useNavigationGuard";
import { calendarTermLabel } from "@/lib/lessonPlanWeek";
import ScopeFields from "./ScopeFields";
import SectionFields from "./SectionFields";
import { useLessonPlanEditor } from "./useLessonPlanEditor";
import ReviewNote from "../ReviewNote";
import PlanResources, { HomeworkAssignment } from "./PlanResources";
import TourButton from "@/components/TourButton";

// The lesson plan editor, a full page for a new plan or an edit (LESSON_PLANS_FEATURE_SPEC.md section 11.4). Saving needs
// the internet and waits while offline; unsaved typing is kept on this tab and offered back after a reload or a lock, and
// leaving with unsaved changes asks first.

const UNSAVED_MESSAGE = "This lesson plan has unsaved changes.";
const BTN =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-gray-300 px-4 text-sm font-medium hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:hover:bg-gray-700";
const PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-medium text-white bg-sky-700 hover:bg-sky-800 disabled:opacity-50";

function DraftPrompt({
  savedAt,
  onRestore,
  onDiscard,
}: {
  savedAt: number;
  onRestore: () => void;
  onDiscard: () => void;
}) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 rounded-md border border-sky-300 bg-sky-50 p-3 text-sm dark:border-sky-700 dark:bg-sky-900/30"
    >
      <span>
        You have unsaved changes from{" "}
        {new Date(savedAt).toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
        })}
        .
      </span>
      <button type="button" className={BTN} onClick={onRestore}>
        Restore
      </button>
      <button type="button" className={BTN} onClick={onDiscard}>
        Discard
      </button>
    </div>
  );
}

function SaveBar({
  editor,
  isAdmin,
  online,
}: {
  editor: ReturnType<typeof useLessonPlanEditor>;
  isAdmin: boolean;
  online: boolean;
}) {
  const disabled = editor.saving || !online;
  return (
    <div
      id="tour-plan-editor-save"
      className="sticky bottom-0 -mx-3 flex flex-col gap-2 border-t border-gray-200 bg-white px-3 py-3 sm:-mx-6 sm:px-6 dark:border-gray-700 dark:bg-gray-800"
    >
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={BTN}
          disabled={disabled}
          onClick={() => editor.save(null)}
        >
          {editor.saving ? (editor.upload ?? "Saving…") : "Save draft"}
        </button>
        <button
          type="button"
          className={PRIMARY}
          disabled={disabled}
          onClick={() => editor.save(isAdmin ? "ready" : "submitted")}
        >
          {isAdmin ? "Save and mark ready" : "Save and submit for review"}
        </button>
      </div>
      <p className="min-h-5 text-sm" aria-live="polite">
        {!online ? (
          <span className="text-amber-800 dark:text-amber-200">
            You're offline. Your typing stays on this tab; save when you're back
            online.
          </span>
        ) : editor.saveError ? (
          <span className="text-red-600 dark:text-red-400">
            {editor.saveError}
          </span>
        ) : editor.dirty ? (
          <span className="text-gray-600 dark:text-gray-300">
            Unsaved changes.
          </span>
        ) : null}
      </p>
    </div>
  );
}

const backTo = (id: string | undefined) =>
  id ? `/dashboard/lesson-plans/${id}` : "/dashboard/lesson-plans";

function CantEdit({
  planId,
  missing,
}: {
  planId: string | undefined;
  missing: boolean;
}) {
  return (
    <div
      className="m-2 sm:m-4 rounded-md bg-white p-4 dark:bg-gray-800"
      role="alert"
    >
      <p className="text-sm">
        {missing
          ? "This plan doesn't exist, or you can't see it."
          : "This plan can't be edited now: only its author can edit it, while it is a draft or returned."}
      </p>
      <Link
        to={backTo(planId)}
        className="mt-3 inline-block text-sm text-sky-700 underline dark:text-sky-300"
      >
        ← Back
      </Link>
    </div>
  );
}

const pageTitle = (editor: { editing: boolean; copying: boolean }) => {
  if (editor.editing) return "Edit lesson plan";
  return editor.copying ? "Copy of a lesson plan" : "New lesson plan";
};

// The page's heading with Take a tour (shown only once the form is drawn, so every part the tour spotlights is there),
// a note on a copy, and a returned plan's review comment above the form.
function EditorIntro({
  editor,
}: {
  editor: ReturnType<typeof useLessonPlanEditor>;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{pageTitle(editor)}</h1>
        <TourButton tour="lessonPlanEditor" />
      </div>
      {editor.copying && (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          A copy of another plan. Add the lesson dates, check the classes, and
          save it as a new plan.
        </p>
      )}
      {editor.plan && <ReviewNote plan={editor.plan} />}
    </>
  );
}

const LessonPlanEditorPage = () => {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const { role, institution } = useAuth();
  const editor = useLessonPlanEditor(id, params.get("from") ?? undefined);
  const online = useDeviceOnline();
  useNavigationGuard(editor.dirty && !editor.saving, UNSAVED_MESSAGE);
  const termLabel = calendarTermLabel(institution?.calendarMode);

  if (editor.loading && !editor.missing) return <RouteFallback />;
  if (editor.missing || !editor.allowed)
    return <CantEdit planId={id} missing={editor.missing} />;

  return (
    <form
      className="m-2 sm:m-4 flex flex-col gap-4 rounded-md bg-white p-3 sm:p-6 dark:bg-gray-800"
      onSubmit={(e) => e.preventDefault()}
      noValidate
    >
      <Link
        to={backTo(id)}
        className="self-start text-sm text-sky-700 underline dark:text-sky-300"
      >
        ← {id ? "Back to the plan" : "Back to lesson plans"}
      </Link>
      <EditorIntro editor={editor} />
      {role !== "institution_admin" && <NoDepartmentNotice />}
      {editor.pendingDraft && (
        <DraftPrompt
          savedAt={editor.pendingDraft.savedAt}
          onRestore={editor.restoreDraft}
          onDiscard={editor.discardDraft}
        />
      )}
      <ScopeFields
        values={editor.values}
        errors={editor.errors}
        set={editor.set}
        subjects={editor.options.subjects}
        classes={editor.options.classes}
        terms={editor.options.terms}
        termLabel={termLabel}
        week={editor.week}
        timing={editor.timing}
      />
      <SectionFields
        values={editor.values}
        errors={editor.errors}
        set={editor.set}
        template={editor.template}
        minutesNote={editor.timing.minutesNote}
        resourcesExtra={
          <PlanResources
            values={editor.values}
            set={editor.set}
            files={editor.files}
          />
        }
        homeworkExtra={
          <HomeworkAssignment values={editor.values} set={editor.set} />
        }
      />
      <SaveBar
        editor={editor}
        isAdmin={role === "institution_admin"}
        online={online}
      />
    </form>
  );
};

export default LessonPlanEditorPage;
