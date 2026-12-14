import { useEffect, useId, useState, type ReactNode } from "react";
import { Info, TriangleAlert } from "lucide-react";
import type { ReminderStage } from "@/lib/ungradedReminder";

// The ungraded-work reminder's banner (SUBMISSION_FILES_SPEC.md S28, section 8.1): a region with a heading, the
// information style from 14 days before the term's end and the warning style, with an icon and words as well as
// colour, from 3 days before. It has no Dismiss button. Screen readers hear it once per page load: the polite live
// region is filled once, just after the banner appears (a region filled before it is in the page is often not read),
// so a live count that changes later is shown but not announced again.
export function UngradedWorkBanner({
  stage,
  heading,
  body,
  children,
  className = "",
  headingLevel = 2,
}: {
  stage: ReminderStage;
  heading: string;
  body: string;
  children?: ReactNode;
  className?: string;
  /** 2 on its own (Home), 3 inside a card that already has an h2 (the assignment page's roster). */
  headingLevel?: 2 | 3;
}) {
  const headingId = useId();
  const [announced, setAnnounced] = useState("");
  const first = `${heading}. ${body}`;
  useEffect(() => {
    setAnnounced((said) => said || first);
  }, [first]);
  const warning = stage === "warning";
  const Icon = warning ? TriangleAlert : Info;
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return (
    <section
      aria-labelledby={headingId}
      className={`flex items-start gap-2 rounded-md border p-3 text-sm ${
        warning
          ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200"
          : "border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-700 dark:bg-sky-900/20 dark:text-sky-200"
      } ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="flex flex-col gap-1">
        <Heading id={headingId} className="font-semibold">
          {warning ? "Warning: " : ""}
          {heading}
        </Heading>
        <p>{body}</p>
        {children}
      </div>
      <span className="sr-only" aria-live="polite">
        {announced}
      </span>
    </section>
  );
}
