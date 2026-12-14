import { Link } from "react-router-dom";
import { UngradedWorkBanner } from "@/components/UngradedWorkBanner";
import { useHomeUngraded } from "@/hooks/useHomeUngraded";
import {
  homeBannerText,
  topAssignments,
  UNGRADED_LIST_URL,
} from "@/lib/ungradedReminder";

// The ungraded-work reminder at the top of Home (SUBMISSION_FILES_SPEC.md S28, section 8.1, PR E4b): one banner per
// term in its last 14 days with ungraded work. A teacher sees up to 5 assignments as links, the most ungraded first,
// then "and N more"; a senior teacher and an admin see a summary with a link to the Assignments list filtered to
// "Has ungraded work". It renders nothing otherwise, and has no Dismiss button.

const MAX_LINKS = 5;
const linkCls = "font-medium underline underline-offset-2 hover:no-underline";

export function HomeUngradedReminder({
  className = "col-span-12",
}: {
  className?: string;
}) {
  const { kind, terms } = useHomeUngraded();
  if (terms.length === 0) return null;
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      {terms.map(({ term, total, assignments, counts }) => {
        const teacher = kind === "teacher" && assignments !== null;
        const { heading, body } = homeBannerText(
          total,
          assignments ? assignments.length : null,
          term,
        );
        const shown = teacher
          ? topAssignments(assignments, counts, MAX_LINKS)
          : [];
        const more = teacher ? assignments.length - shown.length : 0;
        return (
          <UngradedWorkBanner
            key={term.id}
            stage={term.stage}
            heading={heading}
            body={body}
          >
            {teacher ? (
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {shown.map((a) => (
                  <li key={a.id}>
                    <Link
                      to={`/dashboard/list/assignments/${a.id}`}
                      className={linkCls}
                    >
                      {a.title}
                    </Link>{" "}
                    ({counts[a.id]})
                  </li>
                ))}
                {more > 0 && (
                  <li>
                    <Link to={UNGRADED_LIST_URL} className={linkCls}>
                      and {more} more
                    </Link>
                  </li>
                )}
              </ul>
            ) : (
              <Link to={UNGRADED_LIST_URL} className={linkCls}>
                See assignments with ungraded work
              </Link>
            )}
          </UngradedWorkBanner>
        );
      })}
    </div>
  );
}
