import { useState } from "react";
import DownloadProgress from "@/components/DownloadProgress";
import { uploadLimitLabel } from "@/lib/documentUpload";
import { formatBytes } from "@/lib/fileLimits";
import {
  LESSON_PLAN_FILE_LIMITS as FILES,
  planFileMeterLabel,
} from "@/lib/lessonPlanFiles";
import {
  KIND_LABEL,
  LINK_KINDS,
  addLink,
  removeLink,
} from "@/lib/lessonPlanLinks";
import { LESSON_PLAN_LIMITS as L } from "@/lib/lessonPlanLimits";
import type { PlanFormValues } from "@/lib/lessonPlanForm";
import LinkedRecordPicker from "./LinkedRecordPicker";
import type { usePlanFiles } from "./usePlanFiles";

// The Resources section's files and links to existing records (LESSON_PLANS_FEATURE_SPEC.md L7): files at the
// lesson-note limits, kept on this page until Save, and up to 20 lesson notes, assignments, rubrics and exams.

const BTN =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-gray-300 px-3 text-sm font-medium hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:hover:bg-gray-700";
const MB = FILES.maxTotalBytes / (1024 * 1024);

/** The plan's subject and classes, which the picker offers records for. */
const pickerScope = (v: PlanFormValues) => ({
  subjectId: v.subjectId,
  classIds: [...v.classIds],
});

function ItemRow({
  text,
  remove,
  onRemove,
}: {
  text: string;
  remove: string;
  onRemove: () => void;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-gray-200 px-3 py-1 dark:border-gray-700">
      <span className="min-w-0 break-all text-sm">{text}</span>
      <button
        type="button"
        onClick={onRemove}
        className={`${BTN} text-red-700 dark:text-red-300`}
        aria-label={remove}
      >
        Remove
      </button>
    </li>
  );
}

function PlanFilesField({ files }: { files: ReturnType<typeof usePlanFiles> }) {
  const used = files.files.reduce((sum, f) => sum + f.size, 0);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">
        Files (up to {FILES.maxFiles})
      </span>
      {files.files.length > 0 && (
        <>
          <DownloadProgress
            value={Math.min(used, FILES.maxTotalBytes)}
            max={FILES.maxTotalBytes}
            label={planFileMeterLabel(files.files.length, used)}
            ariaLabel="Share of this plan's file allowance used"
          />
          <ul className="flex flex-col gap-2">
            {files.files.map((f) => (
              <ItemRow
                key={f.id}
                text={`${f.fileName} (${formatBytes(f.size)})`}
                remove={`Remove ${f.fileName}`}
                onRemove={() => files.remove(f.id)}
              />
            ))}
          </ul>
        </>
      )}
      {files.files.length < FILES.maxFiles && (
        <label
          className={`${BTN} cursor-pointer self-start ${files.processing ? "pointer-events-none opacity-50" : ""}`}
        >
          {files.files.length > 0 ? "Add another file" : "Add a file"}
          <input
            type="file"
            multiple
            disabled={files.processing}
            accept="application/pdf,.pdf,.docx,.pptx,.jpg,.jpeg,.png,.webp"
            className="sr-only"
            onChange={(e) => {
              const chosen = Array.from(e.target.files ?? []);
              e.target.value = "";
              void files.add(chosen);
            }}
          />
        </label>
      )}
      <p className="text-xs text-gray-600 dark:text-gray-300">
        PDF, Word (.docx), PowerPoint (.pptx), JPEG, PNG or WEBP:{" "}
        {uploadLimitLabel(files.policy)} each, {MB} MB in all. Files are added
        when you save the plan.
      </p>
      <p className="text-sm" aria-live="polite">
        {files.processing ? "Processing file…" : files.message}
      </p>
      {files.budgetWarning && (
        <p className="text-sm text-amber-800 dark:text-amber-200">
          {files.budgetWarning}
        </p>
      )}
    </div>
  );
}

function LinkedRecords({
  values,
  set,
}: {
  values: PlanFormValues;
  set: (patch: Partial<PlanFormValues>) => void;
}) {
  const [picking, setPicking] = useState(false);
  const full = values.linked.length >= L.linked;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">
        Linked records (up to {L.linked})
      </span>
      {values.linked.length > 0 && (
        <ul className="flex flex-col gap-2">
          {values.linked.map((l) => (
            <ItemRow
              key={`${l.kind}-${l.id}`}
              text={`${KIND_LABEL[l.kind]}: ${l.title}`}
              remove={`Remove the link to ${l.title}`}
              onRemove={() =>
                set({ linked: [...removeLink(values.linked, l)] })
              }
            />
          ))}
        </ul>
      )}
      <button
        type="button"
        className={`${BTN} self-start`}
        onClick={() => setPicking(true)}
        disabled={full}
      >
        Link a lesson note, assignment, rubric or exam
      </button>
      {picking && (
        <LinkedRecordPicker
          title="Link a record"
          kinds={LINK_KINDS}
          scope={pickerScope(values)}
          linked={values.linked}
          full={full}
          onPick={(record) =>
            set({ linked: [...addLink(values.linked, record)] })
          }
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}

/** The files and linked records, shown inside the Resources section. */
export default function PlanResources({
  values,
  set,
  files,
}: {
  values: PlanFormValues;
  set: (patch: Partial<PlanFormValues>) => void;
  files: ReturnType<typeof usePlanFiles>;
}) {
  return (
    <>
      <PlanFilesField files={files} />
      <LinkedRecords values={values} set={set} />
    </>
  );
}

/** The assignment the homework is, if any: one assignment, chosen with the same picker. */
export function HomeworkAssignment({
  values,
  set,
}: {
  values: PlanFormValues;
  set: (patch: Partial<PlanFormValues>) => void;
}) {
  const [picking, setPicking] = useState(false);
  const chosen = values.homeworkAssignment;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">
        Homework assignment (optional)
      </span>
      {chosen ? (
        <ul>
          <ItemRow
            text={chosen.title || "Assignment"}
            remove={`Remove the homework assignment ${chosen.title}`}
            onRemove={() => set({ homeworkAssignment: null })}
          />
        </ul>
      ) : (
        <button
          type="button"
          className={`${BTN} self-start`}
          onClick={() => setPicking(true)}
        >
          Choose an assignment
        </button>
      )}
      {picking && (
        <LinkedRecordPicker
          title="Choose the homework assignment"
          kinds={["assignment"]}
          scope={pickerScope(values)}
          linked={[]}
          full={false}
          onPick={(record) => {
            set({ homeworkAssignment: { id: record.id, title: record.title } });
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}
