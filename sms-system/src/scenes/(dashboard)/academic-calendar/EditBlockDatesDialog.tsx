import { useState } from "react";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
} from "@/components/dialogStyles";
import { useAuth } from "@/lib/AuthContext";
import { actorName } from "@/lib/auditEntry";
import { validateHolidaysReviewed } from "@/lib/academicCalendarLogic";
import type { DateRange } from "@/lib/blockDates";
import { useBlockDatesSave } from "@/hooks/useBlockDatesSave";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { useAllInstitutionSubjects } from "@/hooks/useInstitutionSubjects";
import type { ActiveTimeBlock } from "@/hooks/useInstitutionAcademicCalendar";
import { BlockHolidays } from "./HolidayReviewList";
import { useBlockDatesDays } from "./useBlockDatesDays";
import { BlockDatesRefusals } from "@/components/terms/BlockDatesRefusals";
import { DaysOffOutside } from "./DaysOffOutside";
import { TermEditNotice } from "@/components/terms/TermEditNotice";

const DATE_CLS =
  "rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-sky-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100";

function saveLabel(busy: boolean, confirming: boolean): string {
  if (busy) return "Checking…";
  return confirming ? "Confirm and save" : "Save";
}

/**
 * Edit dates on a time block card (SESSION_CHANGES_SPEC.md 6.1), also opened by "Make them match" with the range the
 * admin chose. The year doc and the term doc get the same dates in one save (lib/blockDatesSave.ts).
 */
export function EditBlockDatesDialog({
  block,
  institutionId,
  initial,
  onClose,
}: {
  block: ActiveTimeBlock;
  institutionId: string;
  /** The range to start from: the term's by default, or the one chosen under "Dates differ". */
  initial?: DateRange;
  onClose: () => void;
}) {
  const { user, displayName } = useAuth();
  const [range, setRange] = useState<DateRange>(
    initial ?? { startDate: block.term.startDate, endDate: block.term.endDate },
  );
  const [deleteIds, setDeleteIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const blockSave = useBlockDatesSave(institutionId);
  const classes = useInstitutionClasses().data ?? [];
  const subjects = useAllInstitutionSubjects().data ?? [];
  const { loading, added, addedReview, ready, outside } = useBlockDatesDays(
    institutionId,
    block,
    range,
  );

  // Only the public holidays of the added days that aren't stored yet; none, no list.
  const listHolidays = added.length > 0;

  function change(next: Partial<DateRange>) {
    setRange((r) => ({ ...r, ...next }));
    blockSave.reset();
    setReviewError(null);
  }

  async function save() {
    const notReviewed = validateHolidaysReviewed(added);
    setReviewError(notReviewed);
    if (notReviewed || !user) return;
    setBusy(true);
    const saved = await blockSave.save({
      actor: { uid: user.uid, name: actorName(displayName, user.email) },
      block,
      next: range,
      deleteDayIds: deleteIds.filter((id) =>
        outside.deletable.some((d) => d.id === id),
      ),
      holidays: added,
      classes,
      subjects,
    });
    setBusy(false);
    if (saved) onClose();
  }

  const problems = [reviewError, blockSave.error].filter(Boolean) as string[];
  return (
    // Wide while the holiday list, with its Add a holiday form, shows.
    <DialogShell
      title="Edit Dates"
      onClose={onClose}
      busy={busy}
      wide={listHolidays}
    >
      <p className="text-xs text-gray-600 dark:text-gray-400">
        {block.year.name}
      </p>
      <p className="text-xs text-gray-600 dark:text-gray-400">
        Registers, the Schedule, days off and holidays all use these dates.
      </p>

      {problems.map((p) => (
        <div
          key={p}
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300"
        >
          {p}
        </div>
      ))}
      <BlockDatesRefusals lines={blockSave.refusals} />
      {blockSave.notice && <TermEditNotice lines={blockSave.notice} />}

      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium text-gray-700 dark:text-gray-200">
          Start date
          <input
            type="date"
            title="The block's first day"
            value={range.startDate}
            onChange={(e) => change({ startDate: e.target.value })}
            className={DATE_CLS}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-gray-700 dark:text-gray-200">
          End date
          <input
            type="date"
            title="The block's last day"
            value={range.endDate}
            min={range.startDate || undefined}
            onChange={(e) => change({ endDate: e.target.value })}
            className={DATE_CLS}
          />
        </label>
      </div>

      {listHolidays && (
        <BlockHolidays
          review={addedReview}
          ready={ready}
          startDate={range.startDate}
          endDate={range.endDate}
        />
      )}

      <DaysOffOutside
        deletable={outside.deletable}
        kept={outside.kept}
        deleteIds={deleteIds}
        onDeleteIds={setDeleteIds}
      />

      <div className={DIALOG_ACTIONS_CLS}>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          title="Close without saving"
          className={DIALOG_SECONDARY_CLS}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={save}
          disabled={busy || loading}
          title="Save the block's dates"
          className={DIALOG_PRIMARY_CLS}
          style={DIALOG_PRIMARY_STYLE}
        >
          {saveLabel(busy, blockSave.confirming)}
        </button>
      </div>
    </DialogShell>
  );
}
