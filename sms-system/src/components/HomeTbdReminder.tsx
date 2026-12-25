import { Link } from "react-router-dom";
import { UngradedWorkBanner } from "@/components/UngradedWorkBanner";
import { useTbdSessions } from "@/hooks/useTbdSessions";
import { bannerHeading, bannerRowText } from "@/lib/sessions/blockList";
import { registerLink } from "@/lib/sessions/registerLink";

// The TBD reminder at the top of Home (SESSION_CHANGES_SPEC.md SC5, PR SC-D2): while postponed sessions still wait
// for a date, up to 5 of them as links to the Subject Register at that subject and class (its TBD panel gives each a
// date), oldest first, then "and N more". Admins see every subject, teachers theirs. No Dismiss; it goes once every
// session has a date or is cancelled.

const MAX_LINKS = 5;
const TBD_BANNER_BODY =
  "Give each one a date, or cancel it, from the Subject Register.";
const linkCls = "font-medium underline underline-offset-2 hover:no-underline";

export function HomeTbdReminder({
  className = "col-span-12",
}: {
  className?: string;
}) {
  const { changes, subjects, classes } = useTbdSessions();
  if (changes.length === 0) return null;
  const shown = changes.slice(0, MAX_LINKS);
  const more = changes.length - shown.length;
  const link = (c: (typeof changes)[number]) =>
    registerLink({
      subjectId: c.subjectId,
      classId: c.classId,
      termId: c.termId,
      date: c.originalDate,
    });
  return (
    <UngradedWorkBanner
      stage="info"
      heading={bannerHeading(changes.length)}
      body={TBD_BANNER_BODY}
      className={className}
    >
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {shown.map((c) => {
          const text = bannerRowText(c, subjects, classes);
          return (
            <li key={c.id}>
              <Link
                to={link(c)}
                className={linkCls}
                title={`Open the Subject Register: ${text}`}
              >
                {text}
              </Link>
            </li>
          );
        })}
        {more > 0 && (
          <li>
            <Link
              to={link(changes[MAX_LINKS])}
              className={linkCls}
              title="Open the Subject Register at the next session waiting for a date"
            >
              and {more} more
            </Link>
          </li>
        )}
      </ul>
    </UngradedWorkBanner>
  );
}
