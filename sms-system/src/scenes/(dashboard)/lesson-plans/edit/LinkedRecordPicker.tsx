import { useId, useState } from "react";
import DialogShell from "@/components/DialogShell";
import SearchBox from "@/components/SearchBox";
import {
  KIND_PLURAL,
  isLinked,
  pickableFor,
  type LinkKind,
  type PickableRecord,
} from "@/lib/lessonPlanLinks";
import type { LessonPlanLinkedRecord } from "@/types/lessonPlans";
import {
  useAssignmentRecords,
  useExamRecords,
  useNoteRecords,
  useRubricRecords,
} from "./linkSources";

// Picking existing records to link to a plan (LESSON_PLANS_FEATURE_SPEC.md L7): choose a kind, then tick records, which
// are filtered to the plan's subject and classes where the record names them, and searched by title. Each kind's list
// reads only once it is chosen. The homework's assignment uses the same dialog, limited to one assignment.

const SOURCES: Record<
  LinkKind,
  () => { records: PickableRecord[]; loading: boolean }
> = {
  lessonNote: useNoteRecords,
  assignment: useAssignmentRecords,
  rubric: useRubricRecords,
  exam: useExamRecords,
};

type Scope = { subjectId: string; classIds: readonly string[] };

function KindRecords({
  kind,
  scope,
  search,
  linked,
  full,
  onPick,
}: {
  kind: LinkKind;
  scope: Scope;
  search: string;
  linked: readonly LessonPlanLinkedRecord[];
  full: boolean;
  onPick: (record: LessonPlanLinkedRecord) => void;
}) {
  // The hook is fixed for this component: the parent remounts it (by key) when the kind changes.
  const { records, loading } = SOURCES[kind]();
  if (loading)
    return <p className="text-sm text-gray-600 dark:text-gray-300">Loading…</p>;
  const shown = pickableFor(records, scope, search).slice(0, 50);
  if (shown.length === 0)
    return (
      <p className="text-sm text-gray-600 dark:text-gray-300">
        No {KIND_PLURAL[kind].toLowerCase()} for this subject and these classes.
      </p>
    );
  return (
    <ul className="flex max-h-72 flex-col divide-y divide-gray-200 overflow-y-auto dark:divide-gray-700">
      {shown.map((r) => {
        const already = isLinked(linked, { kind, id: r.id });
        return (
          <li
            key={r.id}
            className="flex items-center justify-between gap-3 py-2"
          >
            <span className="min-w-0 break-words text-sm">{r.title}</span>
            <button
              type="button"
              disabled={already || full}
              onClick={() => onPick({ kind, id: r.id, title: r.title })}
              className="inline-flex min-h-11 shrink-0 items-center rounded-md border border-gray-300 px-3 text-sm font-medium hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:hover:bg-gray-700"
              aria-label={already ? `${r.title} is linked` : `Link ${r.title}`}
            >
              {already ? "Linked" : "Link"}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default function LinkedRecordPicker({
  kinds,
  scope,
  linked,
  full,
  title,
  onPick,
  onClose,
}: {
  kinds: readonly LinkKind[];
  scope: Scope;
  linked: readonly LessonPlanLinkedRecord[];
  /** No more links fit (20). */
  full: boolean;
  title: string;
  onPick: (record: LessonPlanLinkedRecord) => void;
  onClose: () => void;
}) {
  const kindId = useId();
  const [kind, setKind] = useState<LinkKind | null>(
    kinds.length === 1 ? kinds[0] : null,
  );
  const [search, setSearch] = useState("");
  return (
    <DialogShell title={title} onClose={onClose}>
      {kinds.length > 1 && (
        <div className="flex flex-col gap-1">
          <label htmlFor={kindId} className="text-sm font-medium">
            Kind of record
          </label>
          <select
            id={kindId}
            value={kind ?? ""}
            onChange={(e) =>
              setKind((e.target.value || null) as LinkKind | null)
            }
            className="min-h-11 rounded-md border border-gray-300 bg-white px-3 text-sm dark:border-gray-600 dark:bg-gray-700"
          >
            <option value="">Choose…</option>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {KIND_PLURAL[k]}
              </option>
            ))}
          </select>
        </div>
      )}
      {kind && (
        <>
          <SearchBox
            label={`Search ${KIND_PLURAL[kind].toLowerCase()}`}
            placeholder="Search by title…"
            value={search}
            onChange={setSearch}
            className="w-full"
          />
          {full && (
            <p
              className="text-sm text-amber-800 dark:text-amber-200"
              role="status"
            >
              This plan already has 20 links. Remove one to add another.
            </p>
          )}
          <KindRecords
            key={kind}
            kind={kind}
            scope={scope}
            search={search}
            linked={linked}
            full={full}
            onPick={onPick}
          />
        </>
      )}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-11 items-center rounded-md border border-gray-300 px-4 text-sm font-medium hover:bg-gray-50 dark:border-gray-600 dark:hover:bg-gray-700"
        >
          Done
        </button>
      </div>
    </DialogShell>
  );
}
