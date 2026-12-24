import {
  doc,
  getDocs,
  limit,
  query,
  where,
  writeBatch,
  type DocumentData,
  type Query,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { queryClient } from "@/lib/queryClient";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import { todayIso } from "@/lib/isoDate";
import { termStatusFor, type WizardHoliday } from "@/lib/academicCalendarLogic";
import { setYearDays } from "@/lib/academicCalendarSave";
import { applyTermEdit } from "@/lib/termEditSave";
import { buildAuditEntry } from "@/lib/auditLog";
import { termsQueryKey } from "@/lib/termsQuery";
import type { TermEditPlan } from "@/lib/assignmentDates";
import type { SubjectDocument } from "@/types/institution";
import type { SessionDocs } from "@/lib/sessionChangesData";
import {
  blockDatesAuditDetail,
  blockDatesRefusals,
  removedRanges,
  subjectEndsReached,
  type DateRange,
  type RegisterOutside,
} from "@/lib/blockDates";

// Saving a custom time block's dates (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 6.1): the year doc and
// the term doc together, so the pair can't drift apart again (ISSUES_AND_GAPS item 96). Used by Edit dates, "Make them
// match" and TermForm in custom mode. Only institution admins write years and days off (firestore.rules).

type BlockRef = {
  year: DateRange & { id: string; name: string };
  term: DateRange & { id: string };
};

/**
 * The saved registers a new range would leave outside: one `limit(1)` query per class of the block and per span the
 * new dates take away, and one per subject of that class, on the register indexes the week views already use. The
 * spans are measured from the term's dates, which the registers follow.
 */
export async function findRegistersOutside(
  institutionId: string,
  block: BlockRef,
  next: DateRange,
  classes: { id: string; name: string; termId?: string }[],
  subjects: (Pick<SubjectDocument, "name" | "classScope" | "classIds"> & {
    id: string;
  })[],
): Promise<RegisterOutside[]> {
  const spans = removedRanges(block.term, next);
  if (spans.length === 0) return [];
  const blockClasses = classes.filter((c) => c.termId === block.term.id);
  const checks: Promise<RegisterOutside | null>[] = [];
  for (const cls of blockClasses) {
    for (const span of spans) {
      checks.push(
        firstDate(
          query(
            institutionCollection(institutionId, "generalAttendance"),
            where("classId", "==", cls.id),
            where("date", ">=", span.startDate),
            where("date", "<=", span.endDate),
            limit(1),
          ),
          "date",
        ).then((date) => (date ? { className: cls.name, date } : null)),
      );
      const classSubjects = subjects.filter(
        (s) => s.classScope === "institution" || s.classIds.includes(cls.id),
      );
      for (const subject of classSubjects) {
        checks.push(
          firstDate(
            query(
              institutionCollection(institutionId, "subjectAttendance"),
              where("subjectId", "==", subject.id),
              where("classId", "==", cls.id),
              where("sessionDate", ">=", span.startDate),
              where("sessionDate", "<=", span.endDate),
              limit(1),
            ),
            "sessionDate",
          ).then((date) =>
            date
              ? { className: cls.name, subjectName: subject.name, date }
              : null,
          ),
        );
      }
    }
  }
  return (await Promise.all(checks)).filter(
    (r): r is RegisterOutside => r !== null,
  );
}

async function firstDate(
  q: Query<DocumentData>,
  field: string,
): Promise<string | null> {
  const snap = await getDocs(q);
  return snap.empty ? null : (snap.docs[0].data()[field] as string);
}

/** Whether the block has any general register, so new holidays need the attendance rebuild notice (H11). */
async function hasGeneralRegisters(
  institutionId: string,
  yearId: string,
): Promise<boolean> {
  const snap = await getDocs(
    query(
      institutionCollection(institutionId, "generalAttendance"),
      where("academicYearId", "==", yearId),
      limit(1),
    ),
  );
  return !snap.empty;
}

export type BlockDatesSave = {
  institutionId: string;
  actor: { uid: string; name: string };
  block: BlockRef;
  next: DateRange;
  /** A new name for both docs (TermForm); omitted, the name stays. */
  name?: string;
  /** What the new dates do to the term's assignments (planTermEdit), already shown to the admin. */
  assignmentPlan: TermEditPlan;
  /** The registers outside the new dates, from findRegistersOutside just before the save. */
  registersOutside: RegisterOutside[];
  /** Days off the admin added, outside the new dates, that the admin chose to delete. */
  deleteDayIds: string[];
  /** The reviewed public holidays of the days the new dates add. */
  holidays: WizardHoliday[];
  /** The block's session changes and subject-end docs, from sessionDocsWhere just before the save. */
  sessions: SessionDocs;
};

/**
 * Saves new dates for a block: the assignments first (applyTermEdit, a few per batch), then one batch with the year
 * and term docs, the reviewed holidays, the chosen deletions, the subject-end docs the new end reaches, the rebuild
 * flag and the Audit Log entry. Refuses, before writing anything, while a register or a session change would fall
 * outside the new dates.
 */
export async function saveBlockDates(p: BlockDatesSave): Promise<void> {
  const refusals = blockDatesRefusals({
    registersOutside: p.registersOutside,
    sessionChanges: p.sessions.changes,
    next: p.next,
  });
  if (refusals.length > 0) throw new Error(refusals[0]);
  const endsReached = subjectEndsReached(p.sessions.ends, p.next.endDate);

  const newHolidays = p.holidays.filter((h) => h.confirmed);
  const flagRebuild =
    newHolidays.length > 0 &&
    (await hasGeneralRegisters(p.institutionId, p.block.year.id));
  const name = p.name?.trim();
  // The range the Audit Log shows as before: the term's (what registers used), or the year's when only it moves.
  const same = (r: DateRange) =>
    r.startDate === p.next.startDate && r.endDate === p.next.endDate;
  const before = same(p.block.term) ? p.block.year : p.block.term;

  await applyTermEdit(p.institutionId, p.assignmentPlan, async () => {
    const batch = writeBatch(db);
    batch.update(
      institutionDoc(p.institutionId, "academicYears", p.block.year.id),
      {
        startDate: p.next.startDate,
        endDate: p.next.endDate,
        ...(name ? { name } : {}),
      },
    );
    batch.update(institutionDoc(p.institutionId, "terms", p.block.term.id), {
      startDate: p.next.startDate,
      endDate: p.next.endDate,
      status: termStatusFor(p.next.startDate, p.next.endDate, todayIso()),
      ...(name ? { name } : {}),
      ...(flagRebuild ? { holidayRebuildPending: true } : {}),
    });
    setYearDays(batch, p.institutionId, p.block.year.id, p.holidays, []);
    for (const id of p.deleteDayIds)
      batch.delete(institutionDoc(p.institutionId, "nonSchoolDays", id));
    for (const end of endsReached)
      batch.delete(institutionDoc(p.institutionId, "sessionChanges", end.id));
    // A rename alone (TermForm) changes no dates: nothing for the Audit Log.
    if (!same(before))
      batch.set(
        doc(institutionCollection(p.institutionId, "audit_log")),
        buildAuditEntry({
          institutionId: p.institutionId,
          eventType: "time_block_dates_edit",
          detail: blockDatesAuditDetail(
            name || p.block.year.name,
            before,
            p.next,
          ),
          targetUid: p.block.term.id,
          targetName: name || p.block.year.name,
          performedBy: p.actor.uid,
          performedByName: p.actor.name,
        }),
      );
    await batch.commit();
  });

  void queryClient.invalidateQueries({
    queryKey: ["academicYears", p.institutionId],
  });
  void queryClient.invalidateQueries({
    queryKey: termsQueryKey(p.institutionId),
  });
  void queryClient.invalidateQueries({
    queryKey: ["nonSchoolDays", p.institutionId],
  });
}
