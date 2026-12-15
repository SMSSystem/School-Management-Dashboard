import {
  createGroupSet,
  readSet,
  writePlannedViews,
  type Actor,
  type GroupSetScope,
  type ViewOp,
} from "./saveGroupSet";
import { cleanBody } from "./setPlanner";
import { planViews } from "./views";
import type { GroupSetBody, GroupSetRecord, RosterStudent } from "./types";

// Copy to next term (GROUP_WORK_SPEC.md 7.1 and 7.2, GW3; PR W1b). The groups go to a set for a later term and a class
// of that term that takes the subject (owner, 2026-12-15: across a year's end, or on a custom calendar, the class
// changes). Only students on that class's roster for the subject are kept; the copy lists those dropped. The new set
// records the set it came from (copiedFromSetId) and the audit entry names it.

type TermLike = { id: string; startDate?: string };

/** The terms that start after this one, earliest first (terms without a start date keep their list order). */
export function laterTerms<T extends TermLike>(
  terms: readonly T[],
  termId: string,
): T[] {
  const at = terms.findIndex((t) => t.id === termId);
  if (at < 0) return [];
  const start = terms[at].startDate;
  if (!start) return terms.slice(at + 1);
  return terms
    .filter((t) => t.id !== termId && !!t.startDate && t.startDate > start)
    .sort((a, b) =>
      (a.startDate as string).localeCompare(b.startDate as string),
    );
}

/** The term right after this one, or "" when there is none yet. */
export function nextTermId(terms: readonly TermLike[], termId: string): string {
  return laterTerms(terms, termId)[0]?.id ?? "";
}

export type CopyPlan = {
  /** The groups, and the members still on the new roster. */
  body: Pick<GroupSetBody, "groups" | "memberGroup">;
  /** How many students the copy keeps, of how many in the set. */
  kept: number;
  /** The students in the set who aren't on the new roster (left the class or stopped taking the subject). */
  dropped: string[];
};

/** What the copy keeps: the same groups (renumbered), and the members on the target roster. */
export function copyPlan(
  source: GroupSetBody,
  targetRoster: readonly RosterStudent[],
): CopyPlan {
  const clean = cleanBody(source, targetRoster);
  const dropped = Object.keys(source.memberGroup).filter(
    (uid) => !(uid in clean.memberGroup),
  );
  return {
    body: { groups: clean.groups, memberGroup: clean.memberGroup },
    kept: Object.keys(clean.memberGroup).length,
    dropped,
  };
}

/** The copy stops with this when its source set was deleted after the list loaded. */
export const SOURCE_GONE = "This set was deleted. Reload the list.";

/**
 * Makes the copy and its views. The source is read fresh first, so a save made since the list loaded is what gets
 * copied. Returns the new set's id and any view batches that failed (Rebuild repairs them).
 */
export async function copyGroupSet(p: {
  institutionId: string;
  source: GroupSetRecord;
  scope: GroupSetScope;
  roster: readonly RosterStudent[];
  name: string;
  actor: Actor;
}): Promise<{ id: string; failed: ViewOp[][] }> {
  const source = await readSet(p.institutionId, p.source.id);
  if (!source) throw new Error(SOURCE_GONE);
  const plan = copyPlan(source, p.roster);
  const id = await createGroupSet({
    institutionId: p.institutionId,
    scope: p.scope,
    name: p.name,
    actor: p.actor,
    copy: {
      fromId: source.id,
      fromName: source.name,
      groups: plan.body.groups,
      memberGroup: plan.body.memberGroup,
      dropped: plan.dropped.length,
    },
  });
  const body: GroupSetBody = { name: p.name.trim(), ...plan.body };
  const failed = await writePlannedViews(
    p.institutionId,
    id,
    planViews(null, body, p.roster),
  );
  return { id, failed };
}
