// Why a column dialog's button waits while offline, and, with a write already sent, that closing is safe but the
// change may still be saved (hooks/useDialogWrite.ts).
export function ColumnOfflineNote({
  offline,
  saving,
  waiting,
}: {
  offline: boolean;
  saving: boolean;
  /** What waits for the connection, when nothing has been sent yet. */
  waiting: string;
}) {
  if (!offline) return null;
  return (
    <p className="text-xs text-amber-700 dark:text-amber-300" role="status">
      {saving
        ? "You're offline. You can close this; the change may still be saved when you're back online, so check the gradebook before trying again."
        : waiting}
    </p>
  );
}
