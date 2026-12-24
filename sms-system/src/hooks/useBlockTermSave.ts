import { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { termFormRefusal } from "@/lib/blockDates";
import { actorName } from "@/lib/auditEntry";
import { useBlockDatesSave } from "@/hooks/useBlockDatesSave";
import { useInstitutionAcademicCalendar } from "@/hooks/useInstitutionAcademicCalendar";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { useAllInstitutionSubjects } from "@/hooks/useInstitutionSubjects";

/**
 * The Terms list's Edit for a custom time block's term (SESSION_CHANGES_SPEC.md 6.1): the name and dates save to the
 * block's year doc too, through the same save as Edit dates, so the pair can't drift. `block` is undefined when the
 * term is not a block's, or the user is not an institution admin (only they write years, SC25); TermForm then saves
 * the term alone, as before. In custom mode the Terms list shows Edit to institution admins only (SC25, SC-B2). Dates
 * that add days are sent to Edit dates, which lists their public holidays (termFormRefusal).
 */
export function useBlockTermSave(termId: string | undefined) {
  const { institutionId, institution, role, user, displayName } = useAuth();
  const { activeTimeBlocks } = useInstitutionAcademicCalendar();
  const mayUse =
    !!termId &&
    institution?.calendarMode === "custom" &&
    role === "institution_admin";
  const block = mayUse
    ? activeTimeBlocks.find((b) => b.term.id === termId)
    : undefined;
  const blockSave = useBlockDatesSave(institutionId);
  const classes = useInstitutionClasses({ enabled: !!block }).data ?? [];
  const subjects = useAllInstitutionSubjects({ enabled: !!block }).data ?? [];
  const [addsDays, setAddsDays] = useState<string | null>(null);

  /** Resolves true once saved; false while refused or waiting for the second Save. */
  async function save(form: {
    name: string;
    startDate: string;
    endDate: string;
  }): Promise<boolean> {
    if (!block || !user) return false;
    const next = { startDate: form.startDate, endDate: form.endDate };
    const refusal = termFormRefusal(block.year, next);
    setAddsDays(refusal);
    if (refusal) return false;
    return blockSave.save({
      actor: { uid: user.uid, name: actorName(displayName, user.email) },
      block,
      next,
      name: form.name,
      deleteDayIds: [],
      holidays: [],
      classes,
      subjects,
    });
  }

  const refusals = addsDays ? [addsDays] : blockSave.refusals;
  return { ...blockSave, refusals, block, save };
}
