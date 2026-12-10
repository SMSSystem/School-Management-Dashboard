import { useState } from "react";
import {
  fetchInstitutionTerms,
  useInstitutionTerms,
} from "@/hooks/useInstitutionTerms";
import { todayIso } from "@/lib/isoDate";
import {
  addedDates,
  registerWarning,
  sameSpan,
  spanOf,
  termsTouched,
  type DateSpan,
} from "@/lib/holidayAttendanceLogic";
import type { RefreshPlan } from "@/lib/holidayRefresh";
import {
  datesWithRegisters,
  termsNeedingRebuild,
} from "@/lib/holidayAttendanceChecks";

// The checks the holiday manager runs before each save (docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md 7.4):
//   - H6: a change that makes a day a holiday, on a past or present date with saved registers, asks first.
//   - H5/H11: the scope's terms the change falls in that have general registers are returned, so the save can mark
//     them in its own batch.
// The terms come from the shared terms cache, so the only reads are the limit(1) checks.

type Day = Parameters<typeof spanOf>[0] & { isActive?: boolean };

const spansOf = (...days: Day[]) =>
  days.map(spanOf).filter((s): s is DateSpan => s !== null);
const oneDay = (date: string) => ({ start: date, end: date });

type Question = { message: string; resolve: (ok: boolean) => void };

type HolidayChange = {
  /** Dates that become holidays: checked for registers (H6). */
  makes: DateSpan[];
  /** Every date the change touches, old and new: matched to terms (H5). */
  touches: DateSpan[];
  /** The edited day's old dates, already holidays: not asked about again. */
  except?: DateSpan | null;
};

export function useHolidayChangeGuard(
  institutionId: string,
  academicYearId: string,
) {
  const { data: terms = [] } = useInstitutionTerms();
  const [question, setQuestion] = useState<Question | null>(null);
  const [checking, setChecking] = useState(false);

  /** The term ids to flag with the save, or null when the admin cancels at the warning. */
  async function prepare(change: HolidayChange): Promise<string[] | null> {
    setChecking(true);
    try {
      const dates = addedDates(change.makes, change.except ?? null, todayIso());
      const withRegisters =
        dates.length > 0 ? await datesWithRegisters(institutionId, dates) : [];
      if (withRegisters.length > 0) {
        const ok = await new Promise<boolean>((resolve) =>
          setQuestion({ message: registerWarning(withRegisters), resolve }),
        );
        setQuestion(null);
        if (!ok) return null;
      }
      // From the shared cache (usually no read), so a save made before the list loaded still marks its terms.
      const allTerms =
        change.touches.length > 0
          ? await fetchInstitutionTerms(institutionId)
          : [];
      const touched = termsTouched(allTerms, academicYearId, change.touches);
      return touched.length > 0
        ? await termsNeedingRebuild(
            institutionId,
            touched.map((t) => t.id),
          )
        : [];
    } finally {
      setChecking(false);
    }
  }

  return {
    /**
     * Add (no `was`) or Edit: the new dates become a holiday, unless the day is turned off. An edit that keeps the
     * dates (a new name only) changes no count, so it neither asks nor marks a term.
     */
    forSave: (input: Day, was: Day | null) => {
      const old = was ? spanOf(was) : null;
      if ((was && !was.isActive) || sameSpan(spanOf(input), old))
        return Promise.resolve<string[] | null>([]);
      return prepare({
        makes: spansOf(input),
        touches: spansOf(input, ...(was ? [was] : [])),
        except: old,
      });
    },
    /** Turn on makes a holiday; turn off only changes the terms. */
    forToggle: (day: Day) =>
      prepare({
        makes: day.isActive ? [] : spansOf(day),
        touches: spansOf(day),
      }),
    /** Deleting an active day makes it a school day again: never a warning. */
    forDelete: async (day: Day): Promise<string[]> =>
      (await prepare({
        makes: [],
        touches: day.isActive ? spansOf(day) : [],
      })) ?? [],
    /** Refresh's additions become holidays; the old weekend entries it turns off change the terms too. */
    forRefresh: (plan: RefreshPlan) => {
      const makes = plan.add.map((h) => oneDay(h.observedDate));
      return prepare({
        makes,
        touches: [...makes, ...plan.turnOff.map((t) => oneDay(t.date))],
      });
    },
    checking,
    question,
    flagged: terms.filter(
      (t) => t.academicYearId === academicYearId && t.holidayRebuildPending,
    ),
  };
}
