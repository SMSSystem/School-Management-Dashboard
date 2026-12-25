import {
  collection,
  deleteField,
  doc,
  runTransaction,
  serverTimestamp,
  type DocumentReference,
  type Firestore,
  type Transaction,
} from "firebase/firestore";
import { buildAuditEntry } from "@/lib/auditEntry";
import { subjectRegisterId } from "@/lib/attendanceRegisters";
import { shortDate } from "@/lib/blockDates";
import { sessionChangeAuditDetail } from "@/lib/sessionChangeAudit";
import {
  subjectEndId,
  type ChangeFields,
  type PlanInput,
  type PlannedWrite,
  type SessionChange,
  type SessionPlan,
  type SessionRef,
  type SubjectEnd,
} from "@/lib/sessions";

// The transaction of a session-change save (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 5.4): it reads
// every change doc the plan touches, the subject-end doc and the registers the rules check, by id, so two editors
// can't overwrite each other unseen and a register saved a moment earlier is seen; then it writes the plan and one
// audit entry per session. It takes the Firestore instance, so the rules tests run this same code against the emulator.

export const SESSION_RACE_MESSAGE =
  "This session was changed by someone else. Reload to see it.";

/** A save that was refused, with a message the dialog shows as it is. */
export class SessionSaveError extends Error {}

export type SaveSessionInput = Omit<PlanInput, "changes" | "ends"> & {
  institutionId: string;
  subjectName: string;
  className: string;
  uid: string;
  name: string;
  /** The saver may read every assignment of the class (an admin), not only their own (SC7, subjectEndAssignments.ts). */
  allAssignments?: boolean;
};

const SAME_FIELDS = [
  "kind",
  "originalDate",
  "newDate",
  "reason",
  "startTime",
  "duration",
] as const;

/** Whether a stored doc still is what the plan was made from. */
function unchanged(
  data: Record<string, unknown> | undefined,
  before: SessionChange,
): boolean {
  return (
    !!data &&
    SAME_FIELDS.every((k) => (data[k] ?? null) === (before[k] ?? null))
  );
}

function withoutUndefined<T extends Record<string, unknown>>(o: T): T {
  return Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined),
  ) as T;
}

/** The dates whose saved registers block the save: an original date took place (SC19); a new date locks (SC23). */
function registerChecks(
  sessions: SessionRef[],
): { date: string; locked: boolean }[] {
  return sessions.flatMap((ref) => {
    const c = ref.change;
    const original = c
      ? c.kind === "added"
        ? undefined
        : c.originalDate
      : ref.date;
    return [
      ...(original ? [{ date: original, locked: false }] : []),
      ...(c?.newDate ? [{ date: c.newDate, locked: true }] : []),
    ];
  });
}

async function checkRegisters(
  tx: Transaction,
  fs: Firestore,
  input: SaveSessionInput,
): Promise<void> {
  for (const { date, locked } of registerChecks(input.sessions)) {
    const id = subjectRegisterId(input.subject.id, input.classId, date);
    const snap = await tx.get(
      doc(fs, "institutions", input.institutionId, "subjectAttendance", id),
    );
    if (!snap.exists()) continue;
    throw new SessionSaveError(
      locked
        ? `A register is saved for ${shortDate(date)}, this session's new date. An admin must delete that register before the change can be edited.`
        : `A register is saved for ${shortDate(date)}, so that session took place and can't be changed.`,
    );
  }
}

async function checkDocs(
  tx: Transaction,
  plan: SessionPlan,
  ref: (id: string) => DocumentReference,
  endBefore: SubjectEnd | undefined,
  endId: string,
): Promise<void> {
  for (const w of plan.writes) {
    const snap = await tx.get(ref(w.id));
    const ok =
      w.op === "create" ? !snap.exists() : unchanged(snap.data(), w.before);
    if (!ok) throw new SessionSaveError(SESSION_RACE_MESSAGE);
  }
  const end = await tx.get(ref(endId));
  const data = end.data();
  const same = endBefore
    ? !!data &&
      data.endDate === endBefore.endDate &&
      data.changeId === endBefore.changeId
    : !end.exists();
  if (!same) throw new SessionSaveError(SESSION_RACE_MESSAGE);
}

function writeChange(
  tx: Transaction,
  ref: DocumentReference,
  w: PlannedWrite,
  input: SaveSessionInput,
): void {
  const who = { updatedBy: input.uid, updatedAt: serverTimestamp() };
  if (w.op === "delete") {
    tx.delete(ref);
    return;
  }
  const f: ChangeFields = w.fields;
  if (w.op === "update") {
    tx.update(ref, {
      kind: f.kind,
      newDate: f.newDate,
      reason: f.reason,
      startTime: f.startTime ?? deleteField(),
      duration: f.duration ?? deleteField(),
      ...who,
    });
    return;
  }
  tx.set(
    ref,
    withoutUndefined({
      institutionId: input.institutionId,
      ...f,
      createdBy: input.uid,
      createdByName: input.name,
      createdAt: serverTimestamp(),
      ...who,
    }),
  );
}

/** Runs a plan in one transaction. Throws SessionSaveError with the message to show when it is refused. */
export async function runSessionPlan(
  fs: Firestore,
  input: SaveSessionInput,
  plan: SessionPlan,
  endBefore: SubjectEnd | undefined,
): Promise<void> {
  const ref = (id: string) =>
    doc(fs, "institutions", input.institutionId, "sessionChanges", id);
  const endId = subjectEndId(input.subject.id, input.classId, input.termId);
  await runTransaction(fs, async (tx) => {
    await checkDocs(tx, plan, ref, endBefore, endId);
    await checkRegisters(tx, fs, input);
    for (const w of plan.writes) writeChange(tx, ref(w.id), w, input);
    if (plan.end?.op === "set") {
      tx.set(ref(plan.end.id), {
        institutionId: input.institutionId,
        kind: "end",
        subjectId: input.subject.id,
        classId: input.classId,
        termId: input.termId,
        endDate: plan.end.endDate,
        changeId: plan.end.changeId,
        updatedBy: input.uid,
        updatedAt: serverTimestamp(),
      });
    } else if (plan.end?.op === "delete") tx.delete(ref(plan.end.id));
    for (const audit of plan.audits) {
      tx.set(
        doc(collection(fs, "institutions", input.institutionId, "audit_log")),
        buildAuditEntry({
          institutionId: input.institutionId,
          eventType: "session_change",
          detail: sessionChangeAuditDetail(input.subjectName, audit),
          targetUid: input.classId,
          targetName: input.className,
          performedBy: input.uid,
          performedByName: input.name,
        }),
      );
    }
  });
}
