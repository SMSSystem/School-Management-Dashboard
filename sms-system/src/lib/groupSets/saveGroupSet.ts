import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import { buildAuditEntry } from "@/lib/auditEntry";
import { chunkOperations } from "@/lib/deleteUserData";
import { cleanBody, movedCount } from "./setPlanner";
import { planViews, withParents, type ViewPlan } from "./views";
import {
  GroupSetsInUseError,
  ONE_OFF_CANT_CHECK_MESSAGE,
  ONE_OFF_IN_USE_MESSAGE,
  setInUseMessage,
} from "./setUseLogic";
import type {
  GroupSetBody,
  GroupSetRecord,
  GroupView,
  MemberView,
  RosterStudent,
} from "./types";

// Saving a group set (GROUP_WORK_SPEC.md section 7.3). The set is written in a transaction that first re-reads it, so
// two people editing the same set can't undo each other's work. The views follow in batches of 8 writes: each view
// write's rule reads the set and the subject, and a batch may make at most 20 such reads. A view batch that fails is
// reported and can be tried again; the set stays saved.

/** Writes per view batch: two rule lookups each keeps a batch well inside Firestore's limit of 20. */
export const VIEW_BATCH_SIZE = 8;

export type Actor = { uid: string; name: string };

/** Someone else saved the set after this editor loaded it. */
export class GroupSetConflictError extends Error {
  constructor(readonly byName: string) {
    super(
      `${byName || "Someone"} changed this set. Reload to see their changes.`,
    );
    this.name = "GroupSetConflictError";
  }
}

const setsOf = (institutionId: string) =>
  institutionCollection(institutionId, "groupSets");
const setRef = (institutionId: string, setId: string) =>
  institutionDoc(institutionId, "groupSets", setId);
const viewRef = (
  institutionId: string,
  setId: string,
  kind: "groupViews" | "memberViews",
  id: string,
) => doc(setRef(institutionId, setId), kind, id);

export type ViewOp =
  | { kind: "groupViews"; id: string; view: GroupView }
  | { kind: "memberViews"; id: string; view: MemberView }
  | { kind: "groupViews" | "memberViews"; id: string; view: null };

/** The view writes and deletes as batches of at most 8. */
export function viewBatches(
  plan: Pick<ViewPlan, "groupViews" | "memberViews">,
): ViewOp[][] {
  const ops: ViewOp[] = [
    ...plan.groupViews.write.map(
      ([id, view]): ViewOp => ({ kind: "groupViews", id, view }),
    ),
    ...plan.memberViews.write.map(
      ([id, view]): ViewOp => ({ kind: "memberViews", id, view }),
    ),
    ...plan.groupViews.remove.map(
      (id): ViewOp => ({ kind: "groupViews", id, view: null }),
    ),
    ...plan.memberViews.remove.map(
      (id): ViewOp => ({ kind: "memberViews", id, view: null }),
    ),
  ];
  return chunkOperations(ops, VIEW_BATCH_SIZE);
}

/** The audit entry's text (the rules cap it at 300 characters). */
export function groupSetAuditDetail(
  action: "created" | "saved" | "deleted",
  setName: string,
  moved: number,
  groups: number,
): string {
  const students = moved === 1 ? "1 student moved" : `${moved} students moved`;
  if (action === "created") return `Group set "${setName}" created`;
  if (action === "deleted")
    return `Group set "${setName}" deleted (${groups} groups)`;
  return `Group set "${setName}" saved: ${groups} groups, ${students}`;
}

/** Who made a new set and when, also its first change (setUse.ts makes the set for one assignment the same way). */
export const newSetStamps = (actor: Actor) => ({
  createdBy: actor.uid,
  createdAt: serverTimestamp(),
  updatedBy: actor.uid,
  updatedByName: actor.name,
  updatedAt: serverTimestamp(),
});

export const auditFor = (
  institutionId: string,
  setId: string,
  setName: string,
  actor: Actor,
  detail: string,
) =>
  buildAuditEntry({
    institutionId,
    eventType: "group_set_edit",
    detail,
    targetUid: setId,
    targetName: setName,
    performedBy: actor.uid,
    performedByName: actor.name,
  });

/** The parent links of these students, read in groups of 30 (the most an `in` filter takes). */
export async function parentLinks(
  institutionId: string,
  uids: readonly string[],
): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  for (const part of chunkOperations([...new Set(uids)], 30)) {
    const snap = await getDocs(
      query(
        collection(db, "student_parents"),
        where("institutionId", "==", institutionId),
        where("studentId", "in", part),
      ),
    );
    snap.forEach((d) => {
      const { studentId, parentId } = d.data() as {
        studentId: string;
        parentId: string;
      };
      out.set(studentId, [...(out.get(studentId) ?? []), parentId]);
    });
  }
  return out;
}

/** Writes the view batches. Returns the batches that failed, so the editor can try them again. */
export async function writeViewBatches(
  institutionId: string,
  setId: string,
  batches: readonly ViewOp[][],
): Promise<ViewOp[][]> {
  const failed: ViewOp[][] = [];
  for (const ops of batches) {
    const batch = writeBatch(db);
    for (const op of ops) {
      const ref = viewRef(institutionId, setId, op.kind, op.id);
      if (op.view) batch.set(ref, op.view);
      else batch.delete(ref);
    }
    try {
      await batch.commit();
    } catch {
      failed.push([...ops]);
    }
  }
  return failed;
}

export type GroupSetScope = {
  classId: string;
  subjectId: string;
  termId: string;
  departmentId: string;
};

/** A copy's source and what it carries over (Copy to next term, copySet.ts). */
export type CopyFrom = {
  fromId: string;
  fromName: string;
  groups: GroupSetBody["groups"];
  memberGroup: GroupSetBody["memberGroup"];
  dropped: number;
};

/**
 * Creates a reusable set, empty or (for Copy to next term) with the groups it was copied with, and records it in the
 * audit log. Returns its id. A copy's views are written after it (copySet.ts), since their rules read the set.
 */
export async function createGroupSet(p: {
  institutionId: string;
  scope: GroupSetScope;
  name: string;
  actor: Actor;
  copy?: CopyFrom;
}): Promise<string> {
  const ref = doc(setsOf(p.institutionId));
  const name = p.name.trim();
  const { copy } = p;
  const batch = writeBatch(db);
  batch.set(ref, {
    institutionId: p.institutionId,
    ...p.scope,
    kind: "reusable",
    name,
    groups: copy?.groups ?? [],
    memberGroup: copy?.memberGroup ?? {},
    ...(copy ? { copiedFromSetId: copy.fromId } : {}),
    ...newSetStamps(p.actor),
  });
  batch.set(
    doc(institutionCollection(p.institutionId, "audit_log")),
    auditFor(
      p.institutionId,
      ref.id,
      name,
      p.actor,
      copy
        ? copiedAuditDetail(
            name,
            copy.fromName,
            copy.groups.length,
            copy.dropped,
          )
        : groupSetAuditDetail("created", name, 0, 0),
    ),
  );
  await batch.commit();
  return ref.id;
}

/** The audit entry for Copy to next term. */
export function copiedAuditDetail(
  setName: string,
  fromName: string,
  groups: number,
  dropped: number,
): string {
  const left =
    dropped === 0
      ? "no students dropped"
      : dropped === 1
        ? "1 student dropped"
        : `${dropped} students dropped`;
  return `Group set "${setName}" copied from "${fromName}": ${groups} groups, ${left}`;
}

/** Writes the views a plan needs, with the parent links of the groups it writes. Returns the failed batches. */
export async function writePlannedViews(
  institutionId: string,
  setId: string,
  plan: ViewPlan,
): Promise<ViewOp[][]> {
  const parents = await parentLinks(institutionId, plan.needParentsFor);
  const full = {
    ...plan,
    groupViews: {
      ...plan.groupViews,
      write: withParents(plan.groupViews.write, parents),
    },
  };
  return writeViewBatches(institutionId, setId, viewBatches(full));
}

/** The set as stored now, or null when it is gone. */
export async function readSet(
  institutionId: string,
  setId: string,
): Promise<GroupSetRecord | null> {
  const snap = await getDoc(setRef(institutionId, setId));
  return snap.exists()
    ? ({ id: snap.id, ...snap.data() } as GroupSetRecord)
    : null;
}

/** What a save did: the view batches that failed, and the set read back (null if that read failed). */
export type SaveResult = { failed: ViewOp[][]; saved: GroupSetRecord | null };

/** Same `updatedAt` as when the editor loaded the set. */
const sameTime = (a: unknown, b: Timestamp) =>
  a instanceof Timestamp && a.isEqual(b);

/**
 * Saves the edited set, then its views. Throws GroupSetConflictError when someone else saved first (nothing is
 * written). Resolves with the view batches that failed (empty when all went through) and the set read back once, so the
 * editor's next save compares against the stored time without waiting for a refetch.
 */
export async function saveGroupSet(p: {
  institutionId: string;
  loaded: GroupSetRecord;
  next: GroupSetBody;
  roster: readonly RosterStudent[];
  actor: Actor;
}): Promise<SaveResult> {
  const { institutionId, loaded, actor } = p;
  const before: GroupSetBody = {
    name: loaded.name,
    groups: loaded.groups,
    memberGroup: loaded.memberGroup,
  };
  const next = cleanBody(p.next, p.roster);
  const ref = setRef(institutionId, loaded.id);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.data();
    if (!snap.exists() || !sameTime(current?.updatedAt, loaded.updatedAt))
      throw new GroupSetConflictError(String(current?.updatedByName ?? ""));
    tx.update(ref, {
      name: next.name,
      groups: next.groups,
      memberGroup: next.memberGroup,
      updatedBy: actor.uid,
      updatedByName: actor.name,
      updatedAt: serverTimestamp(),
    });
    tx.set(
      doc(institutionCollection(institutionId, "audit_log")),
      auditFor(
        institutionId,
        loaded.id,
        next.name,
        actor,
        groupSetAuditDetail(
          "saved",
          next.name,
          movedCount(before, next),
          next.groups.length,
        ),
      ),
    );
  });
  // The save is done; if this read fails, the editor asks for a reload before more changes.
  const saved = await readSet(institutionId, loaded.id).catch(() => null);
  return {
    failed: await writePlannedViews(
      institutionId,
      loaded.id,
      planViews(before, next, p.roster),
    ),
    saved,
  };
}

/**
 * Deletes a set: its views first (while the set still proves who may delete them), then the set and the audit entry.
 * The set is read again first, so groups and members added since the list loaded lose their views too.
 */
/**
 * Whether a set made for one assignment is still that assignment's set (PR W2b1): one read of the assignment. The
 * rules refuse deleting it until then.
 */
export async function oneOffSetInUse(
  institutionId: string,
  set: Pick<GroupSetRecord, "id" | "kind" | "assignmentId">,
): Promise<boolean> {
  if (set.kind !== "assignment" || !set.assignmentId) return false;
  try {
    const a = await getDoc(institutionDoc(institutionId, "assignments", set.assignmentId));
    return a.exists() && a.get("groupWork.setId") === set.id;
  } catch (err) {
    // A teacher can't read an assignment that is gone or another teacher's; an admin always can. Any other failure is
    // a lost connection, and the delete says so.
    if ((err as { code?: string } | null)?.code === "permission-denied")
      throw new GroupSetsInUseError(ONE_OFF_CANT_CHECK_MESSAGE);
    throw err;
  }
}

export async function deleteGroupSet(p: {
  institutionId: string;
  set: GroupSetRecord;
  actor: Actor;
}): Promise<void> {
  const { institutionId, actor } = p;
  const fresh = await readSet(institutionId, p.set.id).catch(() => {
    throw new Error(
      "The set couldn't be read. Check your connection and try again.",
    );
  });
  if (!fresh) return; // someone already deleted it
  // A reusable set in use can't go (GW24, PR W2b1): checked before any view is removed, so nothing is left half done.
  const using =
    fresh.kind === "reusable" ? (fresh.assignmentIds ?? []).length : 0;
  if (using > 0) throw new GroupSetsInUseError(setInUseMessage(using));
  if (await oneOffSetInUse(institutionId, fresh)) throw new GroupSetsInUseError(ONE_OFF_IN_USE_MESSAGE);
  const set = fresh;
  const groupIds = new Set([
    ...p.set.groups.map((g) => g.id),
    ...set.groups.map((g) => g.id),
  ]);
  const memberIds = new Set([
    ...Object.keys(p.set.memberGroup),
    ...Object.keys(set.memberGroup),
  ]);
  const failed = await writeViewBatches(
    institutionId,
    set.id,
    viewBatches({
      groupViews: { write: [], remove: [...groupIds] },
      memberViews: { write: [], remove: [...memberIds] },
    }),
  );
  if (failed.length > 0)
    throw new Error("Some group details couldn't be deleted. Try again.");
  const batch = writeBatch(db);
  batch.delete(setRef(institutionId, set.id));
  batch.set(
    doc(institutionCollection(institutionId, "audit_log")),
    auditFor(
      institutionId,
      set.id,
      set.name,
      actor,
      groupSetAuditDetail("deleted", set.name, 0, set.groups.length),
    ),
  );
  await batch.commit();
}

/** Renames a set from its card: the name only, with the same conflict check as a save. */
export async function renameGroupSet(p: {
  institutionId: string;
  set: GroupSetRecord;
  name: string;
  actor: Actor;
}): Promise<void> {
  const { institutionId, set, actor } = p;
  const name = p.name.trim();
  const ref = setRef(institutionId, set.id);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.data();
    if (!snap.exists() || !sameTime(current?.updatedAt, set.updatedAt))
      throw new GroupSetConflictError(String(current?.updatedByName ?? ""));
    tx.update(ref, {
      name,
      updatedBy: actor.uid,
      updatedByName: actor.name,
      updatedAt: serverTimestamp(),
    });
    tx.set(
      doc(institutionCollection(institutionId, "audit_log")),
      auditFor(
        institutionId,
        set.id,
        name,
        actor,
        `Group set "${set.name}" renamed to "${name}"`,
      ),
    );
  });
}
