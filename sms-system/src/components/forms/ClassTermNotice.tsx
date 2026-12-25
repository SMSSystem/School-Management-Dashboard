import { CLASS_TERM_CLEAN_UP_FAILED } from "./classTermChangeText";

/** The Class form's line under Term for a class moved to another term (SC29), or the message when its clean-up failed. */
export function ClassTermWarning({ warning }: { warning: string | null }) {
  if (!warning) return null;
  return (
    <p role="status" className="text-xs text-amber-700 dark:text-amber-300">
      {warning}
    </p>
  );
}

export function ClassTermFailure({ failed }: { failed: boolean }) {
  if (!failed) return null;
  return (
    <p role="alert" className="text-sm text-red-600 dark:text-red-400">
      {CLASS_TERM_CLEAN_UP_FAILED}
    </p>
  );
}
