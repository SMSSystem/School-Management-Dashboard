import {
  getCountFromServer,
  getDocs,
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { queryClient } from "@/lib/queryClient";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import { termsQueryKey } from "@/lib/termsQuery";
import { deleteSessionDocs, sessionDocsWhere } from "@/lib/sessionChangesData";
import { dropBlockFromDirectory } from "@/lib/registrationDirectorySync";
import {
  BLOCK_USE_KINDS,
  blockDeleteRefusal,
  blockUseLines,
  type BlockUseCounts,
} from "@/lib/blockUse";

// Deleting a custom time block's term (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md SC21, SC24, SC27): the term,
// its year doc and the year's days off go in one batch, so no termless year is left behind, and only when nothing
// points to the block. Only institution admins write years and days off (firestore.rules), so only they get here.

/** Thrown when something still points to the block; the message lists what, by kind and count. */
export class BlockInUseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BlockInUseError";
  }
}

/** One count read per kind that can point to the block (blockUse.ts), run together. */
export async function countBlockUses(
  institutionId: string,
  termId: string,
  yearId: string,
): Promise<BlockUseCounts> {
  const entries = await Promise.all(
    BLOCK_USE_KINDS.map(async (kind) => {
      const id = kind.field === "termId" ? termId : yearId;
      const snap = await getCountFromServer(
        query(
          institutionCollection(institutionId, kind.collection),
          where(kind.field, "==", id),
        ),
      );
      return [kind.collection, snap.data().count] as const;
    }),
  );
  return Object.fromEntries(entries);
}

/**
 * How many terms name the year. A custom block has one; a year from before the school chose custom mode may hold
 * several, and deleting one of those terms must not take the shared year (the plain delete, as in standard mode).
 */
export async function countYearTerms(
  institutionId: string,
  yearId: string,
): Promise<number> {
  const snap = await getCountFromServer(
    query(
      institutionCollection(institutionId, "terms"),
      where("academicYearId", "==", yearId),
    ),
  );
  return snap.data().count;
}

/**
 * Deletes a custom block's term with its year and days off, after checking nothing uses the block. A term whose year
 * holds other terms goes alone, as a standard term delete does, with no in-use check. When the year goes too, the
 * block leaves the public registration list (lib/registrationDirectorySync.ts).
 */
export async function deleteBlockTerm(p: {
  institutionId: string;
  termId: string;
  yearId: string;
}): Promise<void> {
  // The term's session changes and subject-end docs go after the term's batch (the rules allow it once the term is gone).
  const [yearTerms, sessions] = await Promise.all([
    countYearTerms(p.institutionId, p.yearId),
    sessionDocsWhere(p.institutionId, "termId", p.termId),
  ]);
  if (yearTerms > 1) {
    const batch = writeBatch(db);
    batch.delete(institutionDoc(p.institutionId, "terms", p.termId));
    await batch.commit();
    await deleteSessionDocs(sessions.refs);
    void queryClient.invalidateQueries({
      queryKey: termsQueryKey(p.institutionId),
    });
    return;
  }
  // Checked again here: the dialog's counts may be minutes old.
  const counts = await countBlockUses(p.institutionId, p.termId, p.yearId);
  const refusal = blockDeleteRefusal(blockUseLines(counts));
  if (refusal) throw new BlockInUseError(refusal);

  const days = await getDocs(
    query(
      institutionCollection(p.institutionId, "nonSchoolDays"),
      where("academicYearId", "==", p.yearId),
    ),
  );
  const batch = writeBatch(db);
  batch.delete(institutionDoc(p.institutionId, "terms", p.termId));
  batch.delete(institutionDoc(p.institutionId, "academicYears", p.yearId));
  // Holidays from the rules too: the rules allow them once the year is gone in the same batch (SC24).
  days.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
  await deleteSessionDocs(sessions.refs);

  void queryClient.invalidateQueries({
    queryKey: ["academicYears", p.institutionId],
  });
  void queryClient.invalidateQueries({
    queryKey: termsQueryKey(p.institutionId),
  });
  void queryClient.invalidateQueries({
    queryKey: ["nonSchoolDays", p.institutionId],
  });
  // The block leaves the public registration list too (ISSUES_AND_GAPS item 97). Never throws.
  await dropBlockFromDirectory(p.institutionId, p.yearId);
}
