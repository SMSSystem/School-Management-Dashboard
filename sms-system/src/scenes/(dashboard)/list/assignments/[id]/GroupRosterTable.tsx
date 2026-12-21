import { useState } from "react";
import { Link } from "react-router-dom";
import { StatusBadge } from "./StatusBadge";
import { RosterTable } from "./RosterTable";
import { SubmissionFiles } from "./SubmissionFiles";
import { asSubmission } from "@/lib/groupWorkPanel";
import {
  canEditAssignment,
  type RosterStudent,
  type Submission,
} from "@/lib/assignmentDetailLogic";
import {
  buildGroupRoster,
  type GroupRow,
  type GroupSubmission,
} from "@/lib/groupRoster";
import type { GroupSetRecord } from "@/lib/groupSets/types";
import { groupGradeLine, type MemberGradesRead } from "@/lib/groupGradeForm";

const BTN =
  "text-xs font-medium min-h-11 px-3 rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50";

// The staff roster of a group assignment (GROUP_WORK_SPEC.md section 8, PR W2b1): one row per group with its members
// (frozen once it has handed in, GW7), its status and who sent it, then the students in no group, who hand in alone
// (GW13) in the usual roster. A spectator sees the rows and no buttons. Since PR W2b2 each group that handed in lists
// its files, which staff may download; the spectator sees only their names (GW16). Since PR W3b1 staff grade a group
// that handed in (Grade, or Re-grade once graded), and the row shows its grade; since PR W3b2, for a group graded
// Individually, each member's own grade, which the spectator sees too (GW16).
export function GroupRosterTable(p: {
  set: GroupSetRecord | null;
  setLoading: boolean;
  roster: RosterStudent[];
  rosterLoading: boolean;
  groupSubmissions: Record<string, GroupSubmission>;
  /** The members' own grades of each group graded Individually, by group. */
  memberGrades: Readonly<Record<string, MemberGradesRead>>;
  submissionsByStudent: Record<string, Submission>;
  role: string | null;
  openGradingModal: (student: RosterStudent) => void;
  openGroupGrading: (row: GroupRow) => void;
  updateParents: (groupId: string) => Promise<boolean>;
  /** For Download all's file name: "{group} - {title}". */
  assignmentTitle: string;
}) {
  const editor = canEditAssignment(p.role);
  if (p.setLoading || p.rosterLoading)
    return (
      <p className="text-sm text-gray-500 dark:text-gray-300">
        Loading groups…
      </p>
    );
  if (!p.set)
    return (
      <p className="text-sm text-red-700 dark:text-red-300">
        This assignment's group set didn't load.
      </p>
    );
  const { groups, alone } = buildGroupRoster(
    p.set,
    p.roster,
    p.groupSubmissions,
  );
  const setLink = `/dashboard/list/student-groups/${p.set.id}`;
  return (
    <div className="flex flex-col gap-4">
      {groups.length === 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-gray-700 dark:text-gray-300">
            This assignment's set has no groups yet.
          </p>
          {editor && (
            <Link to={setLink} className={`${BTN} inline-flex items-center`}>
              Set up groups
            </Link>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {groups.map((g) => (
            <GroupRowItem
              key={g.groupId}
              row={g}
              own={p.memberGrades[g.groupId] ?? null}
              editor={editor}
              openGroupGrading={p.openGroupGrading}
              updateParents={p.updateParents}
              assignmentTitle={p.assignmentTitle}
            />
          ))}
        </ul>
      )}
      {alone.length > 0 && (
        <section
          className="flex flex-col gap-2"
          aria-labelledby="not-in-group-heading"
        >
          <h3 id="not-in-group-heading" className="text-base font-semibold">
            Not in any group ({alone.length})
          </h3>
          <p className="text-xs text-gray-600 dark:text-gray-300">
            These students hand in their own work.
          </p>
          <RosterTable
            roster={alone}
            rosterLoading={false}
            submissionsByStudent={p.submissionsByStudent}
            role={p.role}
            openGradingModal={p.openGradingModal}
          />
        </section>
      )}
    </div>
  );
}

function GroupRowItem({
  row,
  own,
  editor,
  openGroupGrading,
  updateParents,
  assignmentTitle,
}: {
  row: GroupRow;
  own: MemberGradesRead | null;
  editor: boolean;
  openGroupGrading: (row: GroupRow) => void;
  updateParents: (groupId: string) => Promise<boolean>;
  assignmentTitle: string;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const s = row.submission;
  const update = async () => {
    setBusy(true);
    setNote("");
    try {
      setNote(
        (await updateParents(row.groupId))
          ? "Parents updated."
          : "Parents are already up to date.",
      );
    } catch {
      setNote("The parents didn't update. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="flex flex-col gap-1.5 rounded-md p-3 ring-1 ring-gray-200 dark:ring-gray-700 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{row.name}</span>
        {s ? (
          <StatusBadge status={s.status} />
        ) : (
          <span className="text-xs text-gray-400">Not submitted</span>
        )}
        {s && (
          <span className="text-xs text-gray-600 dark:text-gray-300">
            {groupGradeLine(s, row.members, own)}
          </span>
        )}
      </div>
      <p className="text-gray-700 dark:text-gray-300">
        {row.members.length > 0
          ? row.members.map((m) => m.name).join(", ")
          : "No members yet"}
      </p>
      {row.submittedByName && (
        <p className="text-xs text-gray-600 dark:text-gray-300">
          Submitted by {row.submittedByName}
        </p>
      )}
      {row.joinedAfter.length > 0 && (
        <p className="text-xs text-amber-800 dark:text-amber-200">
          Joined after the group submitted:{" "}
          {row.joinedAfter.map((m) => m.name).join(", ")}. They hand in their
          own work.
        </p>
      )}
      {s && (
        <SubmissionFiles
          submission={asSubmission(s)}
          canDownload={editor}
          downloadAllName={`${row.name} - ${assignmentTitle}`}
        />
      )}
      {s && editor && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={BTN}
            onClick={() => openGroupGrading(row)}
          >
            {s.status === "graded" ? "Re-grade" : "Grade"}
          </button>
          <button
            type="button"
            className={BTN}
            disabled={busy}
            onClick={update}
          >
            {busy ? "Updating…" : "Update parents"}
          </button>
          <span
            role="status"
            className="text-xs text-gray-600 dark:text-gray-300"
          >
            {note}
          </span>
        </div>
      )}
    </li>
  );
}
