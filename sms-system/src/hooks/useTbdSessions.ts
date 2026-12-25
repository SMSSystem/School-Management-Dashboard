import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getDocs, query, where } from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { DATA_MODE } from "@/lib/data";
import { institutionCollection } from "@/lib/paths";
import { REFERENCE_STALE_MS } from "@/lib/queryPolicies";
import { splitSessionDocs } from "@/lib/sessions";
import { bannerChanges, bannerTermIds } from "@/lib/sessions/blockList";
import { todayIso } from "@/lib/isoDate";
import { useInstitutionAcademicCalendar } from "@/hooks/useInstitutionAcademicCalendar";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { useInstitutionSubjects } from "@/hooks/useInstitutionSubjects";

// Home's TBD reminder (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, SC5, PR SC-D2): the school's postponed
// sessions still waiting for a date, one query on two equality filters (no index), cached 10 minutes under the
// session changes' key, so a save on this device refreshes it. Institution admins see every subject; regular and
// senior teachers only theirs. Changes that every page skips (a leftover, lib/sessions/blockList.ts) are left out, and
// so are those in a term the Subject Register can't open now (an ended term, a break), whose links would lead nowhere,
// or in a time block more than 120 days past its end, when no new date can be set (bannerTermIds); the calendar comes
// from the cache Home already reads.

const BANNER_ROLES = new Set([
  "institution_admin",
  "regular_teacher",
  "senior_teacher",
]);

export function useTbdSessions() {
  const { institutionId, role, user, institution } = useAuth();
  const uid = user?.uid;
  const enabled =
    DATA_MODE === "live" &&
    BANNER_ROLES.has(role ?? "") &&
    !!institutionId &&
    institutionId !== "*";
  const { data: rawSubjects = [] } = useInstitutionSubjects({ enabled });
  const { data: classes = [] } = useInstitutionClasses({ enabled });
  const { data } = useQuery({
    queryKey: ["sessionChanges", institutionId ?? "", "tbd"],
    queryFn: async () => {
      const snap = await getDocs(
        query(
          institutionCollection(institutionId as string, "sessionChanges"),
          where("kind", "==", "postponed"),
          where("newDate", "==", null),
        ),
      );
      return splitSessionDocs(
        snap.docs.map((d) => ({ id: d.id, data: d.data() })),
      ).changes;
    },
    enabled,
    staleTime: REFERENCE_STALE_MS,
  });
  // A senior teacher's subjects query isn't filtered to their own (lib/subjectsQuery.ts).
  const subjects = useMemo(
    () =>
      role === "institution_admin"
        ? rawSubjects
        : rawSubjects.filter(
            (s) => !!uid && (s.teacherIds ?? []).includes(uid),
          ),
    [rawSubjects, role, uid],
  );
  const { activeTerm, activeTimeBlocks } = useInstitutionAcademicCalendar();
  const calendarMode = institution?.calendarMode;
  const openTermIds = useMemo(
    () => bannerTermIds(activeTerm, activeTimeBlocks, todayIso(), calendarMode),
    [activeTerm, activeTimeBlocks, calendarMode],
  );
  const changes = useMemo(
    () =>
      enabled ? bannerChanges(data ?? [], subjects, classes, openTermIds) : [],
    [enabled, data, subjects, classes, openTermIds],
  );
  return { changes, subjects, classes };
}
