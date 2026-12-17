import {
  collectionGroup,
  getDocs,
  limit,
  query,
  Timestamp,
  updateDoc,
  where,
  type DocumentReference,
  type Firestore,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { dueForRemoval, type DueRemoval } from "./fileRemoval";
import { removeDueFiles } from "./uploadCleanup";

// The space meters and Free space now (SUBMISSION_FILES_SPEC.md S6, S11, S31, sections 3, 4.5, 4.7 and 8, PR E2).
// The meters read one counter each; Free space now finds the school's submissions past their removal date with one
// collection-group query (the admins-only rule and the institutionId, filesRemoved, filesDeleteAt index) and removes
// at most FREE_SPACE_BATCH of them per click (owner, 2026-12-14), so one click can't run far into the daily quota.

/** How full a meter is: under 80%, from 80%, or past the budget (small work still goes through there, S11). */
export type MeterLevel = "ok" | "warn" | "over";

export type MeterState = {
  /** Whole percent, not capped at 100. */
  percent: number;
  level: MeterLevel;
  /** Bytes past the budget, 0 when under it. */
  overBy: number;
};

const WARN_AT = 0.8;

export function meterState(bytes: number, budget: number): MeterState {
  const used = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  const ratio = budget > 0 ? used / budget : 0;
  return {
    percent: Math.floor(ratio * 100),
    level: ratio > 1 ? "over" : ratio >= WARN_AT ? "warn" : "ok",
    overBy: Math.max(0, used - budget),
  };
}

/**
 * A size in decimal units, as the budgets are set (75,000,000 bytes is "75 MB", S8): "340 B", "12.3 KB", "4.81 MB"
 * below 10 MB, "71.5 MB" from there.
 */
export function formatSpace(bytes: number): string {
  const b = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (b < 1_000) return `${Math.round(b)} B`;
  if (b < 1_000_000) return `${(b / 1_000).toFixed(1)} KB`;
  const mb = b / 1_000_000;
  return `${mb < 10 ? mb.toFixed(2) : mb.toFixed(1)} MB`.replace(
    /\.0+ MB$/,
    " MB",
  );
}

/** Submissions handled per click of Free space now. */
export const FREE_SPACE_BATCH = 50;

type DueByAssignment = Record<string, DueRemoval[]>;

type DueGroups = {
  due: DueByAssignment;
  /** Due submissions with no upload to remove: marked filesRemoved, so they stop taking a slot in the query. */
  noFiles: DocumentReference[];
  count: number;
  more: boolean;
};

/**
 * Groups the found submissions by assignment (the document's parent's parent), keeping only those still due, at most
 * `max` of them. A due one with no `uploadId` goes in `noFiles`. `more` is true when the query found more than `max`.
 */
export function groupDue(
  docs: readonly Pick<QueryDocumentSnapshot, "id" | "ref" | "data">[],
  nowMs: number,
  max: number = FREE_SPACE_BATCH,
): DueGroups {
  const due: DueByAssignment = {};
  const noFiles: DocumentReference[] = [];
  let count = 0;
  for (const d of docs.slice(0, max)) {
    const assignmentId = d.ref.parent.parent?.id;
    if (!assignmentId) continue;
    const data = d.data();
    // A group's submission (PR W2a) keeps its files under groupSubmissions/{groupId}.
    const groupId = d.ref.parent.id === "groupSubmissions" ? d.id : undefined;
    const found = dueForRemoval({ [d.id]: data }, nowMs).map((item) =>
      groupId ? { ...item, groupId } : item,
    );
    if (found.length > 0) {
      (due[assignmentId] ??= []).push(...found);
      count += found.length;
    } else if (
      !data.uploadId &&
      data.filesRemoved === false &&
      (data.filesDeleteAt?.toMillis() ?? Infinity) <= nowMs
    ) {
      noFiles.push(d.ref);
    }
  }
  return { due, noFiles, count, more: docs.length > max };
}

/**
 * Two queries, students' submissions and groups' (PR W2a): the school's work whose files are past their date and not
 * yet removed, one more than a batch of each.
 */
async function findDueSchoolFiles(
  db: Firestore,
  institutionId: string,
  nowMs: number,
): Promise<DueGroups> {
  const dueIn = (collectionId: string) =>
    getDocs(
      query(
        collectionGroup(db, collectionId),
        where("institutionId", "==", institutionId),
        where("filesRemoved", "==", false),
        where("filesDeleteAt", "<=", Timestamp.fromMillis(nowMs)),
        limit(FREE_SPACE_BATCH + 1),
      ),
    );
  // A failed group query (say, its index still building) finds no groups rather than stopping the students' clean-up.
  const [students, groups] = await Promise.all([
    dueIn("submissions"),
    dueIn("groupSubmissions").catch((err) => {
      console.warn("Group submissions query failed; finding none", err);
      return { docs: [] };
    }),
  ]);
  return groupDue([...students.docs, ...groups.docs], nowMs);
}

/** Free space now: removes the files of up to FREE_SPACE_BATCH due submissions. Says how many went, and if more wait. */
export async function freeSpaceNow(
  db: Firestore,
  institutionId: string,
): Promise<{ removed: number; failed: number; more: boolean }> {
  const { due, noFiles, count, more } = await findDueSchoolFiles(
    db,
    institutionId,
    Date.now(),
  );
  let removed = 0;
  for (const [assignmentId, items] of Object.entries(due)) {
    removed += await removeDueFiles(db, { institutionId, assignmentId }, items);
  }
  // One write each, not one batch: the rules read the admin's own record for every write in a batch, and a batch of
  // 50 could pass the 20-call limit. E1's filesRemovedNow() allows the flag once the date has passed.
  let marked = 0;
  for (const ref of noFiles) {
    try {
      await updateDoc(ref, { filesRemoved: true });
      marked += 1;
    } catch {
      // Tried again on the next click.
    }
  }
  return {
    removed: removed + marked,
    failed: count + noFiles.length - removed - marked,
    more,
  };
}
