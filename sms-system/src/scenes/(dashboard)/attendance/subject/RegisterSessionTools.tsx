import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { PostponedText } from "@/components/sessions/TbdText";
import { formatDateLabel, formatDayLabel } from "@/lib/generalAttendanceLogic";
import { DAYS_PAST_END } from "@/lib/sessions/plan";
import type { RegisterSessions } from "./useRegisterSessions";

// Above the subject register (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 7): what the last session
// change did, Add a session, and the subject and class's TBD sessions, each with Change session (teachers can't open
// the Academic Calendar, where the admins' list is). The Change session dialog loads only when opened. Once a block is
// more than 120 days past its end, a line says its sessions can no longer be changed (SMS-157).

const ChangeSessionDialog = lazy(
  () => import("@/components/sessions/ChangeSessionDialog"),
);

const BTN_CLS =
  "inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-gray-300 px-3 text-sm text-gray-700 hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700";

const label = (iso: string) => `${formatDayLabel(iso)} ${formatDateLabel(iso)}`;

export function RegisterSessionTools({
  sessions,
}: {
  sessions: RegisterSessions;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const { tbd, openAdd, openChange, ctx, target, notice, changesClosed } =
    sessions;
  const count = tbd.length;
  const noticeRef = useRef<HTMLParagraphElement>(null);
  // After a save, focus goes to what it did: the column whose button opened the dialog may have become another column.
  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);
  return (
    <>
      {notice && (
        <p
          ref={noticeRef}
          role="status"
          tabIndex={-1}
          className="mb-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700 focus-visible:outline focus-visible:outline-2 dark:bg-green-950/40 dark:text-green-300"
        >
          {notice}
        </p>
      )}
      {changesClosed && (
        <p className="mb-3 text-sm text-gray-600 dark:text-gray-300">
          This time block ended more than {DAYS_PAST_END} days ago, so its
          sessions can no longer be added, changed or undone.
        </p>
      )}
      {(openAdd || count > 0) && (
        <div className="mb-3 flex flex-wrap items-start gap-2">
          {openAdd && (
            <button
              type="button"
              className={BTN_CLS}
              onClick={openAdd}
              title="Add a session for this subject and class"
            >
              <CalendarPlus aria-hidden="true" className="h-4 w-4" />
              Add a session
            </button>
          )}
          {count > 0 && (
            <div>
              <button
                type="button"
                className={BTN_CLS}
                aria-expanded={open}
                aria-controls={listId}
                onClick={() => setOpen((v) => !v)}
                title="Show the sessions postponed with no new date yet"
              >
                {count} {count === 1 ? "session" : "sessions"} with new date to
                be determined
              </button>
              {open && (
                <ul
                  id={listId}
                  className="mt-2 space-y-2 rounded-md border border-gray-200 p-3 text-sm dark:border-gray-700"
                >
                  {tbd.map((change) => (
                    <li
                      key={change.id}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>
                        {label(change.originalDate as string)}:{" "}
                        <PostponedText movedTo={null} />.{" "}
                        <span className="text-gray-600 dark:text-gray-400">
                          {change.reason}
                        </span>
                      </span>
                      {openChange && (
                        <button
                          type="button"
                          className={BTN_CLS}
                          onClick={() =>
                            openChange({
                              date: change.originalDate as string,
                              change,
                            })
                          }
                          title={`Change the session postponed from ${label(change.originalDate as string)}`}
                          aria-label={`Change the session postponed from ${label(change.originalDate as string)}`}
                        >
                          Change session
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
      {ctx && target && (
        <Suspense fallback={null}>
          <ChangeSessionDialog
            ctx={ctx}
            target={target}
            onClose={sessions.close}
            onSaved={sessions.saved}
          />
        </Suspense>
      )}
    </>
  );
}
