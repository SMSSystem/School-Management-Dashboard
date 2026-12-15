import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { useGroupActor, useGroupViewCounts } from "@/hooks/useStudentGroups";
import { needsRebuild, rebuildGroupSet } from "@/lib/groupSets/rebuildViews";
import { GroupSetConflictError } from "@/lib/groupSets/saveGroupSet";
import type { GroupSetRecord, RosterStudent } from "@/lib/groupSets/types";

const QUIET =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-4 text-sm font-medium text-gray-700 ring-1 ring-gray-300 hover:bg-gray-50 active:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-200 dark:ring-gray-600 dark:hover:bg-gray-700";

// Rebuild group details (GROUP_WORK_SPEC.md 7.4, PR W1b): the editor counts the set's views (two reads) and, when they
// don't match the set or a member has left the class, offers to rewrite them. Staff only, and only with nothing unsaved,
// so the rebuild works from the set as stored.
export default function RebuildNote({
  set,
  roster,
  enabled,
}: {
  /** The set as stored (the editor's baseline). */
  set: GroupSetRecord;
  roster: readonly RosterStudent[];
  /** Staff, nothing unsaved, and the roster loaded. */
  enabled: boolean;
}) {
  const { institutionId } = useAuth();
  const actor = useGroupActor();
  const queryClient = useQueryClient();
  const counts = useGroupViewCounts(set.id, enabled);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const run = async () => {
    if (!institutionId) return;
    setBusy(true);
    setMessage("");
    try {
      const failed = await rebuildGroupSet({
        institutionId,
        set,
        roster,
        actor,
      });
      setMessage(
        failed.length > 0
          ? "Some group details still weren't updated. Try again."
          : "Group details rebuilt.",
      );
    } catch (err) {
      setMessage(
        err instanceof GroupSetConflictError
          ? err.message
          : "The group details weren't rebuilt. Check your connection and try again.",
      );
    } finally {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["groupSet", institutionId, set.id],
        }),
        queryClient.invalidateQueries({
          queryKey: ["groupViewCounts", institutionId, set.id],
        }),
      ]);
      setBusy(false);
    }
  };

  const show = enabled && counts.data && needsRebuild(set, roster, counts.data);
  return (
    <>
      <p aria-live="polite" className="sr-only">
        {message}
      </p>
      {show ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-100"
        >
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          <span>
            Some group details don&rsquo;t match this set, so students may see
            an old group.
            {message && ` ${message}`}
          </span>
          <button type="button" className={QUIET} onClick={run} disabled={busy}>
            {busy ? "Rebuilding…" : "Rebuild group details"}
          </button>
        </div>
      ) : (
        message && (
          <p className="text-sm text-gray-700 dark:text-gray-200">{message}</p>
        )
      )}
    </>
  );
}
